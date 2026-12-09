"""API and engine tests. Run from the studio folder:  python -m pytest -q"""
from __future__ import annotations

import base64
import io
import sys
import time
from pathlib import Path

import pytest
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import comfy, enhancer, imaging  # noqa: E402

from fake_comfy import FakeComfy  # noqa: E402


def png(w=64, h=48, color=(10, 120, 200), mode="RGB") -> bytes:
    buf = io.BytesIO()
    Image.new(mode, (w, h), color).save(buf, "PNG")
    return buf.getvalue()


def data_url(raw: bytes) -> str:
    return "data:image/png;base64," + base64.b64encode(raw).decode()


@pytest.fixture()
def make_client(tmp_path, monkeypatch):
    from fastapi.testclient import TestClient
    clients = []

    def make(engine="demo", comfy_url="http://127.0.0.1:9"):
        monkeypatch.setenv("EMBER_DATA_DIR", str(tmp_path / f"data{len(clients)}"))
        import importlib
        from app import config, server
        importlib.reload(config)
        importlib.reload(server)
        c = TestClient(server.create_app())
        c.post("/api/settings", json={"engine": engine, "comfy_url": comfy_url, "llm_url": "http://127.0.0.1:9/v1"})
        clients.append(c)
        return c

    yield make
    for c in clients:
        c.app.state.engine.shutdown()


def wait(client, job_id, timeout=20):
    end = time.time() + timeout
    while time.time() < end:
        j = client.get(f"/api/jobs/{job_id}").json()
        if j["status"] not in ("queued", "running"):
            return j
        time.sleep(0.1)
    raise AssertionError(f"job {job_id} did not finish: {j}")


def upload(client, raw=None, name="in.png"):
    r = client.post("/api/upload", files={"file": (name, raw or png(), "image/png")})
    assert r.status_code == 200, r.text
    return r.json()


# --------------------------------------------------------------------------- unit

def test_edit_size_matches_official_formula():
    assert comfy.edit_size(1024, 1024) == (1024, 1024)
    w, h = comfy.edit_size(1920, 1080)
    assert w % 32 == 0 and h % 32 == 0 and w > h
    assert comfy.edit_size(100, 10000)[1] <= 2048  # ratio clamped to 1:4


def test_steps_for_detail_and_turbo():
    assert comfy.steps_for_detail(0, False) == 20
    assert comfy.steps_for_detail(50, False) == 35
    assert comfy.steps_for_detail(100, False) == 50
    assert comfy.steps_for_detail(50, True, "chatrlabs-omni-turbo-4step-fp32.safetensors") == 4
    assert comfy.steps_for_detail(50, True, "qwen21_dmd_v2.safetensors") == 8


def test_widgets_resolved_by_position():
    fake = FakeComfy()
    g = comfy.qwen_graph(prompt="p", negative="n", width=64, height=64, seed=1, steps=4, cfg=1,
                         batch=1, models={"image_model": "x.gguf", "text_encoder": "t", "vae": "v"},
                         turbo_lora="l.safetensors")
    prompt = comfy.resolve_widgets(g, fake.info)
    enc = prompt["5"]["inputs"]
    assert enc["text"] == "p" and enc["negative_text"] == "n" and enc["ref_max_side"] == 1024
    assert prompt["11"]["inputs"] == {"model": ["10", 0], "lora_file": "l.safetensors", "strength_model": 1.0}
    assert prompt["12"]["inputs"]["cache_mode"] == "auto"
    assert prompt["10"]["class_type"] == "UnetLoaderGGUF"
    assert "_widgets" not in prompt["5"]


def test_upscale_graph_scales_down_4x_model_for_2x():
    g = comfy.upscale_graph(image="a.png", model="4x-UltraSharp.pth", scale=2)
    assert g.nodes["4"]["inputs"]["scale_by"] == 0.5
    g = comfy.upscale_graph(image="a.png", model="4x-UltraSharp.pth", scale=4)
    assert "4" not in g.nodes
    g = comfy.upscale_graph(image="a.png", model="RealESRGAN_x2plus.pth", scale=4)
    assert g.nodes["4"]["inputs"]["scale_by"] == 2.0


def test_model_pick_depends_on_vram():
    from app.engine import quant_rank
    names = ["qwen-image-2.1-step90000-BF16.gguf", "qwen-image-2.1-step90000-Q8_0.gguf",
             "qwen-image-2.1-step90000-Q5_K_M.gguf", "qwen-image-2.1-step90000-Q4_K_M.gguf"]
    pick = lambda vram: sorted(names, key=lambda n: quant_rank(n, vram))[0]
    assert pick(24).endswith("BF16.gguf")
    assert pick(12).endswith("Q8_0.gguf")
    assert pick(8).endswith("Q5_K_M.gguf")


def test_offline_enhancer_keeps_prompt_and_adds_detail():
    out = enhancer.offline_enhance("a fox in snow", "image", "Photo")
    assert out.startswith("a fox in snow, ") and "85mm lens" in out
    assert enhancer.offline_enhance("   ", "image") == ""
    assert "keep the face" in enhancer.offline_enhance("make the shirt red", "edit").lower()


def test_llm_answer_cleanup():
    assert enhancer._clean('<think>hmm</think>\n"Prompt: a red fox"') == "a red fox"


def test_composite_keeps_unmasked_area():
    original, edited = png(40, 40, (0, 0, 255)), png(80, 80, (255, 0, 0))
    mask = Image.new("RGBA", (40, 40), (0, 0, 0, 0))
    for x in range(20, 40):
        for y in range(40):
            mask.putpixel((x, y), (255, 255, 255, 255))
    buf = io.BytesIO(); mask.save(buf, "PNG")
    out = Image.open(io.BytesIO(imaging.composite_masked(original, edited, buf.getvalue(), feather=0)))
    assert out.size == (40, 40)
    assert out.getpixel((2, 20)) == (0, 0, 255)
    assert out.getpixel((38, 20)) == (255, 0, 0)


def test_fast_upscale_keeps_alpha_and_limits_size():
    out = Image.open(io.BytesIO(imaging.fast_upscale(png(10, 8, (1, 2, 3, 128), "RGBA"), 4)))
    assert out.size == (40, 32) and out.mode == "RGBA"
    with pytest.raises(ValueError):
        imaging.fast_upscale(png(5000, 10), 2)


# --------------------------------------------------------------------------- API, demo engine

def test_demo_image_flow_and_gallery(make_client):
    c = make_client()
    assert c.get("/").status_code == 200
    meta = c.get("/api/meta").json()
    assert any(s["id"] == "cinematic" for s in meta["styles"]) and "16:9" in meta["aspects"]
    job = c.post("/api/generate/image", json={"prompt": "a lighthouse", "style": "cinematic", "aspect": "16:9", "count": 2, "seed": 7}).json()
    j = wait(c, job["id"])
    assert j["status"] == "done", j
    assert len(j["results"]) == 2
    first = j["results"][0]
    assert first["width"] == 1344 and first["height"] == 768 and first["seed"] == 7
    assert "cinematic film still" in first["prompt"]
    assert c.get(f"/media/{first['file']}").status_code == 200
    assert c.get(f"/thumbs/{first['thumb']}").status_code == 200
    assert len(c.get("/api/gallery").json()) == 2
    assert c.patch(f"/api/gallery/{first['id']}", json={"favorite": True}).json()["favorite"] is True
    assert len(c.get("/api/gallery?favorites=true").json()) == 1
    assert c.delete(f"/api/gallery/{first['id']}").status_code == 200
    assert c.get(f"/media/{first['file']}").status_code == 404
    assert len(c.get("/api/gallery").json()) == 1


def test_validation_errors(make_client):
    c = make_client()
    assert c.post("/api/generate/image", json={"prompt": "  "}).status_code == 400
    assert c.post("/api/generate/image", json={"prompt": "x", "aspect": "7:3"}).status_code == 400
    assert c.post("/api/generate/image", json={"prompt": "x", "count": 9}).status_code == 422
    assert c.post("/api/edit", json={"image_id": "nope", "prompt": "x"}).status_code == 400
    assert c.post("/api/upscale", json={"image_id": "nope"}).status_code == 400
    item = upload(c)
    assert c.post("/api/edit", json={"image_id": item["id"], "prompt": ""}).status_code == 400
    assert c.post("/api/edit", json={"image_id": item["id"], "prompt": "x", "mask": "garbage"}).status_code == 400
    assert c.post("/api/upscale", json={"image_id": item["id"], "scale": 3}).status_code == 400
    assert c.post("/api/generate/video", json={"prompt": "x", "orientation": "diagonal"}).status_code == 400
    assert c.get("/api/jobs/doesnotexist").status_code == 404
    assert c.get("/api/whatever").status_code == 404
    r = c.post("/api/upload", files={"file": ("x.png", b"not an image", "image/png")})
    assert r.status_code == 400 and "not a readable image" in r.json()["detail"]


def test_upload_edit_mask_upscale_video_demo(make_client):
    c = make_client()
    src = upload(c, png(64, 64, (0, 0, 255)))
    mask = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    for x in range(32, 64):
        for y in range(64):
            mask.putpixel((x, y), (245, 134, 42, 255))
    buf = io.BytesIO(); mask.save(buf, "PNG")
    j = wait(c, c.post("/api/edit", json={"image_id": src["id"], "prompt": "make it red", "mask": data_url(buf.getvalue()), "feather": 0}).json()["id"])
    assert j["status"] == "done", j
    edit = j["results"][0]
    assert edit["parent"] == src["id"] and edit["masked"] is True
    out = Image.open(io.BytesIO(c.get(f"/media/{edit['file']}").content)).convert("RGB")
    assert out.getpixel((5, 30)) == (0, 0, 255)  # unmasked half untouched

    j = wait(c, c.post("/api/upscale", json={"image_id": src["id"], "scale": 4, "method": "ai"}).json()["id"])
    assert j["status"] == "done" and j["results"][0]["width"] == 256
    assert "Demo mode" in j["note"]

    j = wait(c, c.post("/api/generate/video", json={"prompt": "waves", "image_id": src["id"], "duration": 2}).json()["id"])
    assert j["status"] == "done", j
    assert j["results"][0]["kind"] == "video" and j["results"][0]["file"].endswith(".webp")

    r = c.post("/api/upload/dataurl", json={"data": data_url(png(20, 20)), "parent": src["id"]})
    assert r.status_code == 200 and r.json()["source"] == "edited" and r.json()["parent"] == src["id"]


def test_enhance_falls_back_offline(make_client):
    c = make_client()
    r = c.post("/api/enhance", json={"prompt": "castle at dusk", "mode": "image"}).json()
    assert r["source"] == "offline" and r["prompt"].startswith("castle at dusk")
    assert "note" in r
    assert c.post("/api/enhance", json={"prompt": "", "mode": "image"}).status_code == 400
    j = wait(c, c.post("/api/generate/image", json={"prompt": "castle", "enhance": True}).json()["id"])
    assert j["status"] == "done" and j["results"][0]["user_prompt"] == "castle"
    assert j["results"][0]["prompt"].startswith("castle, ")


def test_enhance_with_local_llm(make_client, monkeypatch):
    c = make_client()
    calls = {}

    class Resp:
        def __init__(self, payload): self.payload = payload
        def raise_for_status(self): pass
        def json(self): return self.payload

    def fake_post(url, json=None, headers=None, timeout=None, trust_env=None):
        calls["body"] = json
        return Resp({"choices": [{"message": {"content": "<think>x</think> A detailed castle at dusk"}}]})

    monkeypatch.setattr(enhancer.httpx, "post", fake_post)
    monkeypatch.setattr(enhancer.httpx, "get", lambda *a, **k: Resp({"data": [{"id": "local-model"}]}))
    r = c.post("/api/enhance", json={"prompt": "castle", "mode": "video"}).json()
    assert r == {"prompt": "A detailed castle at dusk", "source": "llm"}
    assert calls["body"]["model"] == "local-model"
    assert "text-to-video" in calls["body"]["messages"][0]["content"]


def test_cancel_queued_and_running(make_client):
    c = make_client()
    a = c.post("/api/generate/image", json={"prompt": "one", "count": 4}).json()
    b = c.post("/api/generate/image", json={"prompt": "two"}).json()
    assert c.post(f"/api/jobs/{b['id']}/cancel").status_code == 200
    assert c.get(f"/api/jobs/{b['id']}").json()["status"] == "cancelled"
    time.sleep(0.4)
    assert c.post(f"/api/jobs/{a['id']}/cancel").status_code == 200
    assert wait(c, a["id"])["status"] == "cancelled"
    assert c.post(f"/api/jobs/{a['id']}/cancel").status_code == 409


def test_presets_and_settings(make_client):
    c = make_client()
    p = c.post("/api/presets", json={"name": "Neon", "mode": "image", "values": {"prompt": "neon", "style": "cyberpunk"}}).json()
    assert c.get("/api/presets").json()[0]["id"] == p["id"]
    assert c.post("/api/presets", json={"name": "x", "mode": "bogus", "values": {}}).status_code == 400
    assert c.delete(f"/api/presets/{p['id']}").status_code == 200
    assert c.delete(f"/api/presets/{p['id']}").status_code == 404
    s = c.post("/api/settings", json={"engine": "nonsense", "llm_temperature": 9, "unknown": 1, "comfy_url": "http://x:1/"}).json()
    assert s["engine"] == "demo" and s["llm_temperature"] == 2.0 and "unknown" not in s and s["comfy_url"] == "http://x:1"


def test_host_and_origin_guard(make_client):
    c = make_client()
    assert c.get("/api/status", headers={"host": "evil.example"}).status_code == 403
    assert c.post("/api/settings", json={}, headers={"origin": "http://evil.example"}).status_code == 403
    assert c.post("/api/settings", json={}, headers={"origin": "http://127.0.0.1:7860"}).status_code == 200


def test_media_path_traversal_blocked(make_client):
    c = make_client()
    assert c.get("/media/..%2Fsettings.json").status_code == 404
    assert c.get("/media/../settings.json").status_code == 404


def test_comfy_offline_gives_clear_error(make_client):
    c = make_client(engine="comfyui", comfy_url="http://127.0.0.1:9")
    assert c.get("/api/status").json()["comfy"]["ok"] is False
    j = wait(c, c.post("/api/generate/image", json={"prompt": "x"}).json()["id"])
    assert j["status"] == "error" and "not reachable" in j["error"] and "Demo mode" in j["error"]


# --------------------------------------------------------------------------- API, fake ComfyUI

@pytest.fixture()
def fake():
    f = FakeComfy().start()
    yield f
    f.stop()


def test_comfy_text_to_image_standard_and_turbo(make_client, fake):
    c = make_client(engine="comfyui", comfy_url=fake.url)
    st = c.get("/api/status").json()["comfy"]
    assert st["ok"] and st["version"] == "0.39.0"
    j = wait(c, c.post("/api/generate/image", json={"prompt": "a fox", "detail": 100, "seed": 5}).json()["id"])
    assert j["status"] == "done", j
    p = fake.prompts[-1]
    assert p["10"]["class_type"] == "UnetLoaderGGUF"
    assert p["10"]["inputs"]["unet_name"] == "qwen-image-2.1-step90000-Q5_K_M.gguf"
    assert p["3"]["inputs"]["clip_name"] == "qwen3vl_8b_int8_convrot.safetensors"
    assert p["4"]["inputs"]["vae_name"] == "qwen_image_2.1_vae_bf16.safetensors"
    assert p["14"]["inputs"]["steps"] == 50 and p["14"]["inputs"]["cfg"] == 5.0 and p["14"]["inputs"]["seed"] == 5
    assert p["5"]["inputs"]["text"] == "a fox" and p["5"]["inputs"]["negative_text"] == " "
    assert "11" not in p
    item = j["results"][0]
    assert item["steps"] == 50 and item["model"].endswith(".gguf")

    j = wait(c, c.post("/api/generate/image", json={"prompt": "a fox", "quality": "turbo"}).json()["id"])
    assert j["status"] == "done", j
    p = fake.prompts[-1]
    assert p["11"]["inputs"]["lora_file"] == "chatrlabs-omni-turbo-4step-fp32.safetensors"
    assert p["12"]["inputs"]["model"] == ["11", 0]
    assert p["14"]["inputs"]["steps"] == 4 and p["14"]["inputs"]["cfg"] == 1.0


def test_comfy_live_preview_and_progress(make_client, fake):
    c = make_client(engine="comfyui", comfy_url=fake.url)
    job = c.post("/api/generate/image", json={"prompt": "x"}).json()
    seen_preview = False
    end = time.time() + 15
    while time.time() < end:
        j = c.get(f"/api/jobs/{job['id']}").json()
        if j["preview"]:
            seen_preview = c.get(f"/api/jobs/{job['id']}/preview").status_code == 200 or seen_preview
        if j["status"] == "done":
            break
        time.sleep(0.02)
    assert j["status"] == "done"
    eng = c.app.state.engine.get(job["id"])
    assert eng.preview_rev >= 1  # binary preview frame was received
    assert eng.preview is None    # and dropped once done


def test_comfy_edit_with_two_references(make_client, fake):
    c = make_client(engine="comfyui", comfy_url=fake.url)
    a, b = upload(c, png(1920, 1080)), upload(c, png(300, 300))
    j = wait(c, c.post("/api/edit", json={"image_id": a["id"], "ref_id": b["id"], "prompt": "swap the jacket"}).json()["id"])
    assert j["status"] == "done", j
    p = fake.prompts[-1]
    enc = p["5"]["inputs"]
    assert enc["images.image_1"] == ["23", 0] and enc["images.image_2"] == ["25", 0] and enc["vae"] == ["4", 0]
    assert p["22"]["inputs"]["image"].startswith("ember_") and p["23"]["class_type"] == "JoinImageWithAlpha"
    w, h = comfy.edit_size(1920, 1080)
    assert p["9"]["inputs"]["width"] == w and p["9"]["inputs"]["height"] == h
    assert len(fake.uploads) == 2


def test_comfy_video_and_upscale(make_client, fake):
    c = make_client(engine="comfyui", comfy_url=fake.url)
    start = upload(c)
    j = wait(c, c.post("/api/generate/video", json={"prompt": "ocean", "image_id": start["id"], "duration": 5, "orientation": "portrait"}).json()["id"])
    assert j["status"] == "done", j
    p = fake.prompts[-1]
    lat = p["55"]["inputs"]
    assert lat["length"] == 121 and (lat["width"], lat["height"]) == (704, 1280) and lat["start_image"] == ["56", 0]
    assert p["37"]["inputs"]["unet_name"] == "wan2.2_ti2v_5B_fp16.safetensors"
    assert p["38"]["inputs"]["type"] == "wan"
    assert j["results"][0]["kind"] == "video" and j["results"][0]["file"].endswith(".mp4")

    j = wait(c, c.post("/api/upscale", json={"image_id": start["id"], "scale": 2, "method": "ai"}).json()["id"])
    assert j["status"] == "done", j
    assert fake.prompts[-1]["2"]["inputs"]["model_name"] == "4x-UltraSharp.pth"


def test_comfy_setup_report_and_missing_nodes(make_client):
    fake = FakeComfy(missing={"TextEncodeQwenImage21"}).start()
    try:
        c = make_client(engine="comfyui", comfy_url=fake.url)
        rep = c.get("/api/setup").json()
        enc = next(n for n in rep["nodes"] if n["name"] == "TextEncodeQwenImage21")
        assert enc["ok"] is False
        models = {m["key"]: m for m in rep["models"]}
        assert models["image_model"]["picked"].endswith(".gguf")
        assert models["video_vae"]["picked"] == "wan2.2_vae.safetensors"
        j = wait(c, c.post("/api/generate/image", json={"prompt": "x"}).json()["id"])
        assert j["status"] == "error" and "TextEncodeQwenImage21" in j["error"]
    finally:
        fake.stop()


def test_comfy_execution_error_is_explained(make_client):
    fake = FakeComfy(fail_node="KSampler").start()
    try:
        c = make_client(engine="comfyui", comfy_url=fake.url)
        j = wait(c, c.post("/api/generate/image", json={"prompt": "x"}).json()["id"])
        assert j["status"] == "error"
        assert "out of memory" in j["error"].lower() and "GGUF" in j["error"]
    finally:
        fake.stop()


def test_comfy_configured_model_missing(make_client, fake):
    c = make_client(engine="comfyui", comfy_url=fake.url)
    c.post("/api/settings", json={"image_model": "does-not-exist.gguf"})
    j = wait(c, c.post("/api/generate/image", json={"prompt": "x"}).json()["id"])
    assert j["status"] == "error" and "does-not-exist.gguf" in j["error"]
