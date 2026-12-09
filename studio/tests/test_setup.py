"""Automatic setup: resumable downloads, installing into ComfyUI, starting it."""
from __future__ import annotations

import hashlib
import io
import os
import socket
import sys
import threading
import time
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import httpx
import pytest

TESTS = Path(__file__).resolve().parent
sys.path.insert(0, str(TESTS.parent))

from app import installer  # noqa: E402


class Files:
    """Tiny HTTP file server with Range support and optional failures."""

    def __init__(self, files: dict[str, bytes]):
        self.files = files
        self.cut_after: dict[str, int] = {}   # path -> drop connection after N bytes (once)
        self.requests: list[tuple[str, str]] = []
        outer = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_GET(self):
                rng = self.headers.get("Range", "")
                outer.requests.append((self.path, rng))
                data = outer.files.get(self.path)
                if data is None:
                    self.send_response(404)
                    self.end_headers()
                    return
                start = int(rng.split("=")[1].split("-")[0]) if rng else 0
                if start >= len(data):
                    self.send_response(416)
                    self.end_headers()
                    return
                body = data[start:]
                self.send_response(206 if rng else 200)
                self.send_header("Content-Length", str(len(body)))
                if rng:
                    self.send_header("Content-Range", f"bytes {start}-{len(data) - 1}/{len(data)}")
                self.end_headers()
                cut = outer.cut_after.pop(self.path, None)
                if cut is not None:
                    self.wfile.write(body[:cut])
                    self.wfile.flush()
                    self.connection.shutdown(socket.SHUT_RDWR)
                    return
                self.wfile.write(body)

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), H)
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def url(self, path: str) -> str:
        return f"http://127.0.0.1:{self.httpd.server_port}{path}"

    def close(self):
        self.httpd.shutdown()


def sha(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


@pytest.fixture()
def server():
    s = Files({})
    yield s
    s.close()


def noop(*a, **k):
    pass


def test_download_full_resume_and_checksum(tmp_path, server):
    data = os.urandom(3_000_000)
    server.files["/m.bin"] = data
    dest = tmp_path / "models" / "m.bin"
    client = httpx.Client(trust_env=False)
    cancel = threading.Event()
    # Connection drops after 2 MB: the retry resumes with a Range request.
    server.cut_after["/m.bin"] = 2_000_000
    installer.download(server.url("/m.bin"), dest, len(data), sha(data), noop, cancel, client, retries=3)
    assert dest.read_bytes() == data
    assert any(r[1].startswith("bytes=") for r in server.requests)
    assert not dest.with_name("m.bin.part").exists()

    # A leftover partial file is resumed, not restarted.
    dest2 = tmp_path / "m2.bin"
    dest2.with_name("m2.bin.part").write_bytes(data[:2_000_000])
    server.requests.clear()
    installer.download(server.url("/m.bin"), dest2, len(data), sha(data), noop, cancel, client)
    assert dest2.read_bytes() == data
    assert server.requests == [("/m.bin", "bytes=2000000-")]

    # Wrong checksum: the file is thrown away with a clear error.
    with pytest.raises(installer.SetupError, match="checksum"):
        installer.download(server.url("/m.bin"), tmp_path / "bad.bin", len(data), "0" * 64, noop, cancel, client)
    assert not (tmp_path / "bad.bin").exists() and not (tmp_path / "bad.bin.part").exists()

    # Missing file: no endless retries.
    with pytest.raises(installer.SetupError, match="404"):
        installer.download(server.url("/nope"), tmp_path / "x.bin", 10, "", noop, cancel, client)

    cancel.set()
    with pytest.raises(installer.Cancelled):
        installer.download(server.url("/m.bin"), tmp_path / "c.bin", len(data), "", noop, cancel, client)


def test_recommend_quant():
    assert installer.recommend_quant(0) == "Q4_K_M"
    assert installer.recommend_quant(8) == "Q4_K_M"
    assert installer.recommend_quant(10) == "Q5_K_M"
    assert installer.recommend_quant(12) == "Q6_K"
    assert installer.recommend_quant(16) == "Q8_0"
    assert installer.recommend_quant(24) == "Q8_0"
    comps = {c["id"]: c for c in installer.catalog("Q6_K")}
    assert comps["image_model"]["files"][0]["url"].endswith("qwen-image-2.1-step90000-Q6_K.gguf")
    assert comps["image_model"]["files"][0]["sha256"] == installer.QUANTS["Q6_K"][1]


def fake_comfy_dir(root: Path) -> Path:
    comfy = root / "ComfyUI"
    (comfy / "comfy").mkdir(parents=True)
    (comfy / "custom_nodes").mkdir()
    (comfy / "main.py").write_text(
        "import runpy, sys\n"
        f"sys.path.insert(0, {str(TESTS)!r})\n"
        f"runpy.run_path({str(TESTS / 'fake_comfy.py')!r}, run_name='__main__')\n", "utf-8")
    return comfy


def zip_bytes(files: dict[str, str]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        for name, text in files.items():
            zf.writestr(name, text)
    return buf.getvalue()


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def point_catalog(monkeypatch, server, blobs):
    real = installer.catalog

    def fake(*a, **k):
        comps = real(*a, **k)
        for comp in comps:
            for fl in comp["files"]:
                key = "/" + fl["url"].rsplit("/", 1)[-1]
                if fl["url"].startswith("ollama://"):
                    continue
                if key not in blobs:
                    blobs[key] = os.urandom(1000 + len(key))
                server.files[key] = blobs[key]
                fl["url"] = server.url(key)
                if fl["size"]:
                    fl["size"] = len(blobs[key])
                    fl["sha256"] = sha(blobs[key])
        return comps

    monkeypatch.setattr(installer, "catalog", fake)


def test_setup_into_existing_comfyui_then_autostart(make_setup_client, tmp_path, server, monkeypatch):
    blobs = {"/main.zip": zip_bytes({"ComfyUI-GGUF-main/nodes.py": "# gguf\n",
                                    "ComfyUI-GGUF-main/requirements.txt": ""})}
    point_catalog(monkeypatch, server, blobs)
    monkeypatch.setattr(installer, "detect_gpu", lambda refresh=False: {"vendor": "nvidia", "name": "RTX Test", "vram_gb": 12.0})
    c = make_setup_client()
    own = tmp_path / "MyComfy"
    comfy_dir = fake_comfy_dir(own)

    plan = c.get("/api/install").json()
    assert plan["recommended_quant"] == "Q6_K" and plan["quant"] == "Q6_K"
    assert {x["id"] for x in plan["components"]} >= {"comfyui", "image_model", "text_encoder", "vae", "video"}
    assert not plan["comfy_found"]

    # Bad requests are refused with a reason.
    assert c.post("/api/install", json={"components": []}).status_code == 400
    r = c.post("/api/install", json={"components": ["vae"], "comfy_dir": "relative/path"})
    assert r.status_code == 400 and "full folder path" in r.json()["detail"]

    port = free_port()
    c.post("/api/settings", json={"comfy_url": f"http://127.0.0.1:{port}"})
    pick = ["comfyui", "gguf_node", "image_model", "text_encoder", "vae", "turbo_lora", "upscaler"]
    r = c.post("/api/install", json={"components": pick, "quant": "Q4_K_M", "comfy_dir": str(own)})
    assert r.status_code == 200, r.text
    setup = c.app.state.setup
    setup.wait(60)
    state = c.get("/api/install/state").json()
    assert state["status"] == "done", (state["error"], state["log"])
    assert state["components"]["comfyui"] == "installed"  # the user's own ComfyUI counts
    assert all(v == "installed" for v in state["components"].values())
    models = comfy_dir / "models"
    assert (models / "diffusion_models/qwen-image-2.1-step90000-Q4_K_M.gguf").read_bytes() == \
        blobs["/qwen-image-2.1-step90000-Q4_K_M.gguf"]
    assert (models / "vae/qwen_image_2.1_vae_bf16.safetensors").is_file()
    assert (models / "loras/chatrlabs-omni-turbo-4step-fp32.safetensors").is_file()
    assert (models / "upscale_models/4x-UltraSharp.pth").is_file()
    assert (comfy_dir / "custom_nodes/ComfyUI-GGUF/nodes.py").is_file()

    s = c.get("/api/settings").json()
    assert s["comfy_dir"] == str(own) and s["engine"] == "comfyui"
    assert s["image_model"] == "qwen-image-2.1-step90000-Q4_K_M.gguf"

    # Setup starts ComfyUI from that folder.
    services = c.app.state.services
    try:
        end = time.time() + 30
        while time.time() < end and services.public()["comfy"] != "running":
            time.sleep(0.3)
        assert services.public()["comfy"] == "running", services.public()
        assert c.get("/api/status").json()["comfy"]["ok"] is True
        plan = c.get("/api/install").json()
        assert plan["comfy_found"] == str(comfy_dir)
        done = {x["id"]: x["installed"] for x in plan["components"]}
        assert done["image_model"] and done["vae"] and done["gguf_node"] and not done["video"]
        # Running again skips what is installed and downloads nothing.
        server.requests.clear()
        c.post("/api/install", json={"components": ["vae", "upscaler"]})
        setup.wait(20)
        assert c.get("/api/install/state").json()["status"] == "done"
        assert server.requests == []
        r = c.post("/api/services/comfy/stop")
        assert r.json()["services"]["comfy"] == "stopped"
    finally:
        services.shutdown()


def test_portable_comfyui_unpacks(make_setup_client, tmp_path, server, monkeypatch):
    portable = {"ComfyUI_windows_portable/ComfyUI/main.py": "print('hi')\n",
                "ComfyUI_windows_portable/ComfyUI/comfy/__init__.py": "",
                "ComfyUI_windows_portable/ComfyUI/custom_nodes/.keep": "",
                "ComfyUI_windows_portable/python_embeded/python.txt": "x",
                "ComfyUI_windows_portable/run_nvidia_gpu.bat": "x"}
    blobs = {"/ComfyUI_windows_portable_nvidia.7z": b""}
    point_catalog(monkeypatch, server, blobs)
    # Serve a zip under the release name; the extractor picks the format by suffix.
    real = installer.catalog

    def as_zip(*a, **k):
        comps = real(*a, **k)
        for comp in comps:
            for fl in comp["files"]:
                if fl["url"].endswith(".7z"):
                    fl["url"] = fl["url"][:-3] + ".zip"
        return comps

    server.files["/ComfyUI_windows_portable_nvidia.zip"] = zip_bytes(portable)
    monkeypatch.setattr(installer, "catalog", as_zip)
    monkeypatch.setattr(installer, "WINDOWS", True)
    c = make_setup_client()
    c.post("/api/settings", json={"comfy_autostart": False})
    setup = c.app.state.setup
    setup.on_finished = None
    r = c.post("/api/install", json={"components": ["comfyui"]})
    assert r.status_code == 200, r.text
    setup.wait(30)
    state = setup.public()
    assert state["status"] == "done", (state["error"], state["log"])
    root = installer.default_root()
    assert (root / "ComfyUI" / "main.py").is_file()
    assert (root / "python_embeded").is_dir()
    assert not list((root.parent / "downloads").glob("*.zip"))  # archive removed
    assert installer.find_comfy(root) == root / "ComfyUI"


def test_cancel_and_disk_space(make_setup_client, tmp_path, server, monkeypatch):
    big = os.urandom(20_000_000)
    blobs = {"/qwen_image_2.1_vae_bf16.safetensors": big}
    point_catalog(monkeypatch, server, blobs)
    c = make_setup_client()
    own = tmp_path / "C"
    fake_comfy_dir(own)

    # Slow the stream so cancel lands mid-file.
    real_download = installer.download

    def slow(url, dest, size, sha256, on_bytes, cancel, client, retries=6):
        def cb(n, **k):
            time.sleep(0.05)
            on_bytes(n, **k)
        return real_download(url, dest, size, sha256, cb, cancel, client, retries)

    monkeypatch.setattr(installer, "download", slow)
    c.post("/api/install", json={"components": ["vae"], "comfy_dir": str(own)})
    time.sleep(0.3)
    assert c.post("/api/install/cancel").json()["ok"] is True
    c.app.state.setup.wait(10)
    st = c.get("/api/install/state").json()
    assert st["status"] == "cancelled" and st["components"]["vae"] == "paused"
    part = own / "ComfyUI/models/vae/qwen_image_2.1_vae_bf16.safetensors.part"
    assert part.is_file() and 0 < part.stat().st_size < len(big)
    plan = c.get("/api/install").json()
    vae = next(x for x in plan["components"] if x["id"] == "vae")
    assert vae["partial"] == part.stat().st_size and not vae["installed"]

    # Resume finishes the same file.
    monkeypatch.setattr(installer, "download", real_download)
    c.post("/api/install", json={"components": ["vae"]})
    c.app.state.setup.wait(20)
    assert c.get("/api/install/state").json()["status"] == "done"
    assert (own / "ComfyUI/models/vae/qwen_image_2.1_vae_bf16.safetensors").read_bytes() == big

    # Not enough space: refused before downloading.
    monkeypatch.setattr(installer.shutil, "disk_usage", lambda p: type("U", (), {"free": 1000})())
    r = c.post("/api/install", json={"components": ["text_encoder"]})
    assert r.status_code == 400 and "disk space" in r.json()["detail"]


# The IMG_ARCH_LIST line exactly as in ComfyUI-GGUF main (loader.py), which
# does not know the 'qwen_image21' arch the chatrlabs GGUF files declare.
GGUF_LOADER = '''import gguf
IMG_ARCH_LIST = {"flux", "sd1", "sdxl", "sd3", "aura", "hidream", "cosmos", "ltxv", "hyvid", "wan", "lumina2", "qwen_image"}
TXT_ARCH_LIST = {"t5", "t5encoder", "llama", "qwen2vl", "qwen3", "qwen3vl", "gemma3"}
'''


def test_patch_gguf_node(tmp_path):
    comfy = fake_comfy_dir(tmp_path / "P")
    assert installer.patch_gguf_node(comfy) == "missing"
    node = comfy / "custom_nodes" / "ComfyUI-GGUF"
    node.mkdir()
    (node / "loader.py").write_bytes(GGUF_LOADER.replace("\n", "\r\n").encode())
    assert installer.patch_gguf_node(comfy) == "patched"
    text = (node / "loader.py").read_bytes().decode()
    assert '"lumina2", "qwen_image", "qwen_image21"}\r\n' in text   # line endings kept
    assert text.count("qwen_image21") == 1 and "TXT_ARCH_LIST" in text
    ns: dict = {}
    exec(text.replace("import gguf", ""), ns)
    assert "qwen_image21" in ns["IMG_ARCH_LIST"] and "qwen_image" in ns["IMG_ARCH_LIST"]
    assert installer.patch_gguf_node(comfy) == "ok"   # idempotent


def test_gguf_arch_error_is_fixed_automatically(make_setup_client, tmp_path):
    from fake_comfy import FakeComfy
    fake = FakeComfy(fail_node="UnetLoaderGGUF",
                     fail_message="Unexpected architecture type in GGUF file: 'qwen_image21'").start()
    try:
        c = make_setup_client()
        own = tmp_path / "Own"
        comfy = fake_comfy_dir(own)
        node = comfy / "custom_nodes" / "ComfyUI-GGUF"
        node.mkdir()
        (node / "loader.py").write_text(GGUF_LOADER, "utf-8")
        c.post("/api/settings", json={"engine": "comfyui", "comfy_url": fake.url, "comfy_dir": str(own)})
        job = c.post("/api/generate/image", json={"prompt": "a lighthouse"}).json()
        end = time.time() + 20
        while time.time() < end:
            j = c.get(f"/api/jobs/{job['id']}").json()
            if j["status"] not in ("queued", "running"):
                break
            time.sleep(0.1)
        assert j["status"] == "error"
        assert "fixed it" in j["error"] and "restart ComfyUI" in j["error"]
        assert "qwen_image21" in (node / "loader.py").read_text("utf-8")
    finally:
        fake.stop()
