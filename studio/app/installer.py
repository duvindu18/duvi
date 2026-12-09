"""One-click setup: download ComfyUI, the Qwen-Image-2.1 Omni model, the
encoders, optional video / upscaler / prompt-enhancer models, then run them.

Everything goes into StudioData next to the exe unless the user points at a
ComfyUI they already have. Downloads resume (.part files + HTTP Range) and are
checked against the SHA-256 published on Hugging Face.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import zipfile
from pathlib import Path

import httpx

from . import config

WINDOWS = os.name == "nt"
NO_WINDOW = 0x08000000 if WINDOWS else 0  # CREATE_NO_WINDOW

HF = "https://huggingface.co"
CHATR = f"{HF}/chatrlabs/Qwen-Image-2.1-Uncensored-Omni-Quantized/resolve/main"
QWEN = f"{HF}/Comfy-Org/Qwen-Image-2.1/resolve/main"
WAN = f"{HF}/Comfy-Org/Wan-2.2/resolve/main/split_files"
GH = "https://github.com"

# name -> (size, sha256). Values from the Hugging Face file API.
QUANTS = {
    "Q4_K_M": (4474346272, "05be65dea694885d0e81e783b172e68cf8d6a36a1143f778138df31f0cc81c3d"),
    "Q5_K_M": (5212543776, "5f577a47d0c53f524e4bc379aa12dc7dc85c8746379e95e0b6b71bf18f09b62e"),
    "Q6_K": (5996878624, "8502230f8b8d2a4cdb2946f7454778267c1f57827db875abade580b9b49bbc12"),
    "Q8_0": (7687183136, "58ab4d7baaa58ad7bdda18e6aafc22eebce1f494932d08c34667b88ab4fee5ca"),
    "BF16": (14230297376, "027501fd6abb571a2415e9728c128e96acdf3271222ea4fbf69f9efad4f136d3"),
}
QUANT_NOTES = {
    "Q4_K_M": "smallest good quality, 8 GB cards",
    "Q5_K_M": "10-12 GB cards",
    "Q6_K": "12-16 GB cards",
    "Q8_0": "16 GB+ cards, near full quality",
    "BF16": "24 GB cards, full quality",
}

ENHANCER_MODELS = {
    "huihui_ai/llama3.2-abliterate:3b": "2.1 GB, fast",
    "huihui_ai/qwen2.5-abliterate:7b": "4.4 GB, better wording",
    "huihui_ai/qwen3-abliterated:8b": "4.7 GB, best, slower",
}
ENHANCER_SIZES = {"huihui_ai/llama3.2-abliterate:3b": 2244000000,
                  "huihui_ai/qwen2.5-abliterate:7b": 4683000000,
                  "huihui_ai/qwen3-abliterated:8b": 5025000000}
DEFAULT_ENHANCER = "huihui_ai/llama3.2-abliterate:3b"


def f(url: str, dest: str, size: int, sha: str = "") -> dict:
    return {"url": url, "dest": dest, "size": size, "sha256": sha}


def catalog(quant: str = "Q5_K_M", package: str = "nvidia", enhancer_model: str = DEFAULT_ENHANCER) -> list[dict]:
    """The installable components. ``dest`` is relative to ComfyUI/models."""
    q_size, q_sha = QUANTS.get(quant, QUANTS["Q5_K_M"])
    pkg = "amd" if package == "amd" else "nvidia"
    return [
        {"id": "comfyui", "name": "ComfyUI (portable)", "group": "Engine", "required": True,
         "desc": f"The local engine that runs the models. Windows portable build for {pkg.upper() if pkg == 'amd' else 'NVIDIA'} "
                 "GPUs, with its own Python.",
         "files": [f(f"{GH}/Comfy-Org/ComfyUI/releases/latest/download/ComfyUI_windows_portable_{pkg}.7z",
                     "@archive", 2107960067 if pkg == "nvidia" else 1725322377),
                   f(f"{GH}/ip7z/7zip/releases/latest/download/7zr.exe", "@tool/7zr.exe", 600064)]},
        {"id": "gguf_node", "name": "ComfyUI-GGUF node", "group": "Engine", "required": True,
         "desc": "Loads the quantized .gguf model files.",
         "files": [f(f"{GH}/city96/ComfyUI-GGUF/archive/refs/heads/main.zip", "@node/ComfyUI-GGUF", 0)]},
        {"id": "image_model", "name": f"Qwen-Image-2.1 Omni Uncensored ({quant})", "group": "Image", "required": True,
         "desc": "Text to image and image editing. " + QUANT_NOTES.get(quant, ""),
         "files": [f(f"{CHATR}/qwen-image-2.1-step90000-{quant}.gguf",
                     f"diffusion_models/qwen-image-2.1-step90000-{quant}.gguf", q_size, q_sha)]},
        {"id": "text_encoder", "name": "Qwen3-VL 8B text encoder (INT8)", "group": "Image", "required": True,
         "desc": "Reads the prompt and the input images.",
         "files": [f(f"{QWEN}/text_encoders/qwen3vl_8b_int8_convrot.safetensors",
                     "text_encoders/qwen3vl_8b_int8_convrot.safetensors", 9350798360,
                     "8bfd0f6e12abf2d2d697ecc888e5e90b0d6741d6708f05799f53afa560452e8f")]},
        {"id": "vae", "name": "Qwen-Image-2.1 VAE", "group": "Image", "required": True,
         "desc": "Turns the result into pixels.",
         "files": [f(f"{QWEN}/vae/qwen_image_2.1_vae_bf16.safetensors", "vae/qwen_image_2.1_vae_bf16.safetensors",
                     675509688, "bb21f7473051e1ac368515dd3f2e15cd44d7a11748ee8823e1ddca3e4876b7c9")]},
        {"id": "turbo_lora", "name": "Turbo LoRA (4-8 steps)", "group": "Image", "required": False, "default": True,
         "desc": "Makes Fast quality about 5x quicker.",
         "files": [f(f"{CHATR}/chatrlabs-omni-turbo-4step-fp32.safetensors",
                     "loras/chatrlabs-omni-turbo-4step-fp32.safetensors", 671148320,
                     "9d46f2cfcf01d6980017b72e2ea11ab6ca937cd9495cb9185665e352fba543fc")]},
        {"id": "upscaler", "name": "4x-UltraSharp upscaler", "group": "Tools", "required": False, "default": True,
         "desc": "AI upscaling (the fast upscaler works without it).",
         "files": [f(f"{HF}/Kim2091/UltraSharp/resolve/main/4x-UltraSharp.pth", "upscale_models/4x-UltraSharp.pth",
                     66961958, "a5812231fc936b42af08a5edba784195495d303d5b3248c24489ef0c4021fe01")]},
        {"id": "video", "name": "Wan 2.2 TI2V 5B (video)", "group": "Video", "required": False, "default": False,
         "desc": "Text to video and image to video, 720p. Needs 12 GB+ VRAM to be practical.",
         "files": [f(f"{WAN}/diffusion_models/wan2.2_ti2v_5B_fp16.safetensors",
                     "diffusion_models/wan2.2_ti2v_5B_fp16.safetensors", 9999658848,
                     "456f901338bd9eadbded3828b819109a9b68e8a525ca5cf8d0049a69fcfeca1e"),
                   f(f"{WAN}/text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors",
                     "text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors", 6735906897,
                     "c3355d30191f1f066b26d93fba017ae9809dce6c627dda5f6a66eaa651204f68"),
                   f(f"{WAN}/vae/wan2.2_vae.safetensors", "vae/wan2.2_vae.safetensors", 1409400960,
                     "e40321bd36b9709991dae2530eb4ac303dd168276980d3e9bc4b6e2b75fed156")]},
        {"id": "enhancer", "name": "Uncensored prompt enhancer (Ollama)", "group": "Tools", "required": False,
         "default": True,
         "desc": f"Local LLM that rewrites rough ideas into detailed prompts: {enhancer_model} "
                 f"({ENHANCER_MODELS.get(enhancer_model, '')}).",
         "files": [f(f"{GH}/ollama/ollama/releases/latest/download/ollama-windows-amd64.zip", "@ollama", 1742541101),
                   f("ollama://" + enhancer_model, "@pull", ENHANCER_SIZES.get(enhancer_model, 3_000_000_000))]},
    ]


# --------------------------------------------------------------------------- #
# Hardware


_gpu_cache: dict | None = None


def detect_gpu(refresh: bool = False) -> dict:
    """Best effort: NVIDIA via nvidia-smi, other vendors by name on Windows."""
    global _gpu_cache
    if _gpu_cache is not None and not refresh:
        return _gpu_cache
    info = {"vendor": "none", "name": "", "vram_gb": 0.0}
    smi = shutil.which("nvidia-smi")
    if smi:
        try:
            out = subprocess.run([smi, "--query-gpu=name,memory.total", "--format=csv,noheader,nounits"],
                                 capture_output=True, text=True, timeout=10, creationflags=NO_WINDOW).stdout
            line = out.strip().splitlines()[0]
            name, mem = [p.strip() for p in line.rsplit(",", 1)]
            info = {"vendor": "nvidia", "name": name, "vram_gb": round(float(mem) / 1024, 1)}
        except (OSError, IndexError, ValueError, subprocess.SubprocessError):
            pass
    if info["vendor"] == "none" and WINDOWS:
        try:
            out = subprocess.run(["powershell", "-NoProfile", "-Command",
                                  "(Get-CimInstance Win32_VideoController).Name"],
                                 capture_output=True, text=True, timeout=15, creationflags=NO_WINDOW).stdout
            names = [n.strip() for n in out.splitlines() if n.strip()]
            for name in names:
                if re.search(r"radeon|amd", name, re.I):
                    info = {"vendor": "amd", "name": name, "vram_gb": 0.0}
                    break
                if re.search(r"nvidia|geforce|rtx", name, re.I):
                    info = {"vendor": "nvidia", "name": name, "vram_gb": 0.0}
            if info["vendor"] == "none" and names:
                info["name"] = names[0]
        except (OSError, subprocess.SubprocessError):
            pass
    _gpu_cache = info
    return info


def recommend_quant(vram_gb: float) -> str:
    if vram_gb >= 24:
        return "Q8_0"  # BF16 is twice the download for ~no visible gain
    if vram_gb >= 14:
        return "Q8_0"
    if vram_gb >= 12:
        return "Q6_K"
    if vram_gb >= 10:
        return "Q5_K_M"
    return "Q4_K_M"


# --------------------------------------------------------------------------- #
# Locations


def default_root() -> Path:
    return config.data_dir() / "ComfyUI_windows_portable"


def find_comfy(root: Path) -> Path | None:
    """The folder holding ComfyUI's main.py, given a portable root or the folder itself."""
    root = Path(root)
    for cand in (root, root / "ComfyUI"):
        if (cand / "main.py").is_file() and (cand / "comfy").is_dir():
            return cand
    if root.is_dir():
        for cand in root.glob("*/ComfyUI"):
            if (cand / "main.py").is_file():
                return cand
    return None


def find_python(comfy_dir: Path) -> list[str] | None:
    """The Python that runs this ComfyUI: portable, a venv, or the system one."""
    exe = "python.exe" if WINDOWS else "python"
    for cand in (comfy_dir.parent / "python_embeded" / exe, comfy_dir / "venv" / ("Scripts" if WINDOWS else "bin") / exe,
                 comfy_dir / ".venv" / ("Scripts" if WINDOWS else "bin") / exe):
        if cand.is_file():
            return [str(cand)]
    if os.environ.get("EMBER_COMFY_PYTHON"):
        return [os.environ["EMBER_COMFY_PYTHON"]]
    if not config.FROZEN:
        return [sys.executable]
    for name in ("python", "python3"):
        found = shutil.which(name)
        if found:
            return [found]
    return None


def human(n: float) -> str:
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if abs(n) < 1000 or unit == "TB":
            return f"{n:.1f} {unit}" if unit not in ("B", "KB") else f"{n:.0f} {unit}"
        n /= 1000
    return f"{n:.1f} TB"


class Cancelled(Exception):
    pass


class SetupError(Exception):
    pass


# --------------------------------------------------------------------------- #
# Downloads


def download(url: str, dest: Path, size: int, sha256: str, on_bytes, cancel: threading.Event,
             client: httpx.Client, retries: int = 6) -> None:
    """Resumable download to ``dest`` via ``dest.part``; checks size and SHA-256."""
    if dest.is_file() and (not size or dest.stat().st_size == size):
        on_bytes(dest.stat().st_size, done=True)
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_name(dest.name + ".part")
    hasher = hashlib.sha256()
    offset = part.stat().st_size if part.is_file() else 0
    if size and offset > size:
        part.unlink()
        offset = 0
    if offset and sha256:
        with part.open("rb") as fh:
            read = 0
            while chunk := fh.read(4 << 20):
                if cancel.is_set():
                    raise Cancelled()
                hasher.update(chunk)
                read += len(chunk)
                on_bytes(read, verifying=True)
    attempt = 0
    while True:
        if cancel.is_set():
            raise Cancelled()
        if size and offset >= size:
            break
        headers = {"Range": f"bytes={offset}-"} if offset else {}
        try:
            with client.stream("GET", url, headers=headers) as resp:
                if resp.status_code == 416 and size and offset == size:
                    break
                if resp.status_code not in (200, 206):
                    if resp.status_code in (401, 403, 404, 410):
                        raise SetupError(f"Download refused ({resp.status_code}) for {url}")
                    raise httpx.HTTPStatusError(f"HTTP {resp.status_code}", request=resp.request, response=resp)
                if offset and resp.status_code == 200:  # server ignored Range: start over
                    offset, hasher = 0, hashlib.sha256()
                    mode = "wb"
                else:
                    mode = "ab" if offset else "wb"
                if not size:
                    total = resp.headers.get("content-length")
                    if total and resp.status_code == 200:
                        on_bytes(0, total=int(total))
                with part.open(mode) as fh:
                    for chunk in resp.iter_bytes(1 << 20):
                        if cancel.is_set():
                            raise Cancelled()
                        fh.write(chunk)
                        hasher.update(chunk)
                        offset += len(chunk)
                        on_bytes(offset)
            if not size:
                break
            attempt = 0
        except (httpx.TransportError, httpx.HTTPStatusError) as exc:
            attempt += 1
            if attempt > retries:
                raise SetupError(f"Download failed after {retries} retries: {url} ({type(exc).__name__}). "
                                 "Press Install again to resume.") from exc
            for _ in range(int(min(30, 2 ** attempt) * 10)):
                if cancel.is_set():
                    raise Cancelled()
                time.sleep(0.1)
    got = part.stat().st_size
    if size and got != size:
        raise SetupError(f"{dest.name}: got {got} bytes, expected {size}. Press Install again to resume.")
    if sha256 and hasher.hexdigest() != sha256:
        part.unlink()
        raise SetupError(f"{dest.name} failed its checksum and was deleted. Press Install again to re-download it.")
    os.replace(part, dest)
    on_bytes(got, done=True)


# --------------------------------------------------------------------------- #
# Installer


class Installer:
    def __init__(self, settings) -> None:
        self.settings = settings
        self._lock = threading.Lock()
        self._thread: threading.Thread | None = None
        self._cancel = threading.Event()
        self.state = self._idle()
        self.on_finished = None  # callback(installed_component_ids)

    @staticmethod
    def _idle() -> dict:
        return {"status": "idle", "step": "", "component": "", "done_bytes": 0, "total_bytes": 0,
                "speed": 0.0, "eta": 0, "error": "", "log": [], "components": {}, "started": None,
                "finished": None}

    # -- planning ---------------------------------------------------------- #

    def root(self) -> Path:
        configured = self.settings.get("comfy_dir")
        return Path(configured) if configured else default_root()

    def models_dir(self, comfy_dir: Path | None = None) -> Path:
        comfy_dir = comfy_dir or find_comfy(self.root()) or (self.root() / "ComfyUI")
        return comfy_dir / "models"

    def ollama_dir(self) -> Path:
        return config.data_dir() / "ollama"

    def _installed(self, comp: dict, comfy_dir: Path | None) -> bool:
        cid = comp["id"]
        if cid == "comfyui":
            return comfy_dir is not None
        if cid == "gguf_node":
            return comfy_dir is not None and (comfy_dir / "custom_nodes" / "ComfyUI-GGUF" / "nodes.py").is_file()
        if cid == "enhancer":
            return bool(self.settings.get("llm_model")) and self._ollama_exe() is not None
        if comfy_dir is None:
            return False
        models = comfy_dir / "models"
        return all((models / fl["dest"]).is_file() and (models / fl["dest"]).stat().st_size == fl["size"]
                   for fl in comp["files"])

    def _ollama_exe(self) -> Path | None:
        exe = self.ollama_dir() / ("ollama.exe" if WINDOWS else "ollama")
        if exe.is_file():
            return exe
        found = shutil.which("ollama")
        return Path(found) if found else None

    def _part_bytes(self, comp: dict, comfy_dir: Path | None) -> int:
        models = (comfy_dir or (self.root() / "ComfyUI")) / "models"
        have = 0
        for fl in comp["files"]:
            if fl["dest"].startswith("@"):
                continue
            path = models / fl["dest"]
            if path.is_file():
                have += path.stat().st_size
            else:
                part = path.with_name(path.name + ".part")
                if part.is_file():
                    have += part.stat().st_size
        return have

    def plan(self, quant: str | None = None, package: str | None = None, enhancer_model: str | None = None) -> dict:
        gpu = detect_gpu()
        rec = recommend_quant(gpu["vram_gb"])
        quant = quant if quant in QUANTS else (self._installed_quant() or rec)
        package = package or ("amd" if gpu["vendor"] == "amd" else "nvidia")
        enhancer_model = enhancer_model if enhancer_model in ENHANCER_MODELS else (
            self.settings.get("llm_model") if self.settings.get("llm_model") in ENHANCER_MODELS else DEFAULT_ENHANCER)
        comfy_dir = find_comfy(self.root())
        comps = []
        for comp in catalog(quant, package, enhancer_model):
            installed = self._installed(comp, comfy_dir)
            size = sum(fl["size"] for fl in comp["files"])
            have = 0 if installed else self._part_bytes(comp, comfy_dir)
            comps.append({k: v for k, v in comp.items() if k != "files"} |
                         {"size": size, "size_h": human(size), "installed": installed, "partial": have,
                          "files": [fl["dest"] for fl in comp["files"] if not fl["dest"].startswith("@")]})
        target = self.root()
        probe = target
        while not probe.exists() and probe.parent != probe:
            probe = probe.parent
        try:
            free = shutil.disk_usage(probe).free
        except OSError:
            free = 0
        return {"gpu": gpu, "recommended_quant": rec, "quant": quant, "package": package,
                "quants": [{"id": k, "size": v[0], "size_h": human(v[0]), "note": QUANT_NOTES[k]} for k, v in QUANTS.items()],
                "enhancers": [{"id": k, "note": v} for k, v in ENHANCER_MODELS.items()],
                "enhancer_model": enhancer_model,
                "root": str(target), "default_root": str(default_root()),
                "comfy_found": str(comfy_dir) if comfy_dir else "", "free": free, "free_h": human(free),
                "windows": WINDOWS, "components": comps, "state": self.public()}

    def _installed_quant(self) -> str:
        comfy_dir = find_comfy(self.root())
        if not comfy_dir:
            return ""
        for quant in QUANTS:
            if (comfy_dir / "models" / "diffusion_models" / f"qwen-image-2.1-step90000-{quant}.gguf").is_file():
                return quant
        return ""

    # -- running ----------------------------------------------------------- #

    def public(self) -> dict:
        with self._lock:
            state = dict(self.state)
            state["log"] = list(state["log"][-60:])
            state["components"] = dict(state["components"])
            return state

    def busy(self) -> bool:
        return self._thread is not None and self._thread.is_alive()

    def start(self, components: list[str], quant: str = "", package: str = "", comfy_dir: str = "",
              enhancer_model: str = "") -> dict:
        if self.busy():
            raise SetupError("Setup is already running.")
        if comfy_dir:
            path = Path(comfy_dir).expanduser()
            if not path.is_absolute():
                raise SetupError("Use a full folder path, e.g. C:\\AI\\ComfyUI_windows_portable.")
            self.settings.update({"comfy_dir": str(path)})
        plan = self.plan(quant or None, package or None, enhancer_model or None)
        valid = {c["id"] for c in plan["components"]}
        chosen = [c for c in components if c in valid]
        if not chosen:
            raise SetupError("Pick at least one component.")
        if "comfyui" in chosen and not WINDOWS and not plan["comfy_found"]:
            raise SetupError("The portable ComfyUI download is for Windows. On this system install ComfyUI yourself "
                             "and enter its folder above; Ember Studio will add the models to it.")
        need = sum(max(0, c["size"] - c["partial"]) * (3.3 if c["id"] == "comfyui" else 1)
                   for c in plan["components"] if c["id"] in chosen and not c["installed"])
        if plan["free"] and need > plan["free"]:
            raise SetupError(f"Not enough disk space in {plan['root']}: needs about {human(need)}, "
                             f"{plan['free_h']} free. Free some space or choose another folder.")
        self._cancel.clear()
        with self._lock:
            self.state = self._idle() | {"status": "running", "started": time.time(),
                                         "components": {c: "waiting" for c in chosen}}
        self._thread = threading.Thread(target=self._run, args=(chosen, plan), name="ember-setup", daemon=True)
        self._thread.start()
        return self.public()

    def cancel(self) -> bool:
        if not self.busy():
            return False
        self._cancel.set()
        return True

    def wait(self, timeout: float | None = None) -> None:
        if self._thread:
            self._thread.join(timeout)

    def _log(self, text: str) -> None:
        with self._lock:
            self.state["log"].append(time.strftime("%H:%M:%S ") + text)

    def _set(self, **values) -> None:
        with self._lock:
            self.state.update(values)

    def _comp(self, cid: str, status: str) -> None:
        with self._lock:
            self.state["components"][cid] = status

    def _run(self, chosen: list[str], plan: dict) -> None:
        comps = {c["id"]: c for c in catalog(plan["quant"], plan["package"], plan["enhancer_model"])}
        info = {c["id"]: c for c in plan["components"]}
        todo = [cid for cid in chosen if not info[cid]["installed"]]
        for cid in chosen:
            if info[cid]["installed"]:
                self._comp(cid, "installed")
        total = sum(max(0, info[c]["size"] - info[c]["partial"]) for c in todo)
        self._set(total_bytes=total)
        self._base = 0
        self._speed_mark = (time.time(), 0)
        done_ids: list[str] = []
        client = httpx.Client(follow_redirects=True, timeout=httpx.Timeout(30.0, read=120.0),
                              headers={"User-Agent": "EmberStudio-setup"})
        try:
            # ComfyUI first: everything else goes inside it.
            order = ["comfyui", "gguf_node"] + [c for c in todo if c not in ("comfyui", "gguf_node")]
            for cid in [c for c in order if c in todo]:
                self._comp(cid, "running")
                self._set(component=cid, step=f"Installing {comps[cid]['name']}")
                self._log(f"Installing {comps[cid]['name']}")
                getattr(self, f"_install_{cid}", self._install_models)(comps[cid], client)
                self._comp(cid, "installed")
                done_ids.append(cid)
                self._log(f"Done: {comps[cid]['name']}")
            self._finish(done_ids, chosen)
            self._set(status="done", step="Setup complete", finished=time.time(), speed=0.0, eta=0)
            self._log("Setup complete")
        except Cancelled:
            self._mark_rest("paused")
            self._set(status="cancelled", step="Paused - press Install to resume", finished=time.time(), speed=0.0)
            self._log("Paused. Finished files are kept; partial downloads resume next time.")
        except Exception as exc:  # shown to the user
            self._mark_rest("error")
            msg = str(exc) if isinstance(exc, (SetupError,)) else f"{type(exc).__name__}: {exc}"
            self._set(status="error", error=msg, step="Setup stopped", finished=time.time(), speed=0.0)
            self._log("Error: " + msg)
            if done_ids:
                try:
                    self._finish(done_ids, chosen)
                except Exception:
                    pass
        finally:
            client.close()

    def _mark_rest(self, status: str) -> None:
        with self._lock:
            for cid, st in self.state["components"].items():
                if st in ("waiting", "running"):
                    self.state["components"][cid] = status

    def _progress(self, file_size: int):
        """Callback for download(): reports bytes of the current file."""
        base = self._base
        seen = {"n": 0}

        def cb(n: int, done: bool = False, verifying: bool = False, total: int | None = None) -> None:
            if total is not None:
                return
            if verifying:
                self._set(step=self.state["step"].split(" (")[0] + " (checking partial file)")
                return
            seen["n"] = n
            now = time.time()
            with self._lock:
                self.state["done_bytes"] = min(self.state["total_bytes"], base + n) if self.state["total_bytes"] else base + n
                t0, b0 = self._speed_mark
                if now - t0 >= 1.0:
                    speed = (self.state["done_bytes"] - b0) / (now - t0)
                    self.state["speed"] = round(0.6 * speed + 0.4 * self.state["speed"], 1) if self.state["speed"] else speed
                    self._speed_mark = (now, self.state["done_bytes"])
                    left = self.state["total_bytes"] - self.state["done_bytes"]
                    self.state["eta"] = int(left / self.state["speed"]) if self.state["speed"] > 0 else 0
            if done:
                self._base = base + n
        return cb

    def _fetch(self, fl: dict, dest: Path, client: httpx.Client) -> None:
        part = dest.with_name(dest.name + ".part")
        resumed = part.stat().st_size if part.is_file() and not dest.is_file() else 0
        # Bytes already on disk were not counted in total_bytes.
        self._base -= resumed
        download(fl["url"], dest, fl["size"], fl["sha256"], self._progress(fl["size"]), self._cancel, client)

    # Components ------------------------------------------------------------ #

    def _install_models(self, comp: dict, client: httpx.Client) -> None:
        comfy_dir = find_comfy(self.root())
        if comfy_dir is None:
            raise SetupError("ComfyUI is not installed yet. Tick ComfyUI, or enter the folder of your own ComfyUI.")
        for fl in comp["files"]:
            dest = comfy_dir / "models" / fl["dest"]
            self._set(step=f"Downloading {dest.name}")
            self._fetch(fl, dest, client)

    def _install_comfyui(self, comp: dict, client: httpx.Client) -> None:
        root = self.root()
        if find_comfy(root):
            return
        archive_fl, tool_fl = comp["files"]
        tools = config.data_dir() / "tools"
        downloads = config.data_dir() / "downloads"
        archive = downloads / archive_fl["url"].rsplit("/", 1)[-1]
        self._set(step="Downloading 7-Zip extractor")
        self._fetch(tool_fl, tools / "7zr.exe", client)
        self._set(step="Downloading ComfyUI portable")
        # The release is "latest", so its size can change: accept any size.
        self._fetch(archive_fl | {"size": 0, "sha256": ""}, archive, client)
        self._set(step="Unpacking ComfyUI (a few minutes)")
        self._log("Unpacking " + archive.name)
        dest_parent = root.parent
        dest_parent.mkdir(parents=True, exist_ok=True)
        tmp = dest_parent / (root.name + ".unpacking")
        if tmp.exists():
            shutil.rmtree(tmp, ignore_errors=True)
        tmp.mkdir(parents=True)
        self._extract(archive, tmp, tools / "7zr.exe")
        found = find_comfy(tmp)
        if not found:
            raise SetupError("The ComfyUI archive did not contain ComfyUI. Delete StudioData/downloads and try again.")
        # The portable root is the folder holding ComfyUI/ (and python_embeded/).
        portable = found.parent if found.name == "ComfyUI" else found
        if root.exists() and not any(root.iterdir()):
            root.rmdir()
        if root.exists():
            raise SetupError(f"{root} already exists but has no ComfyUI in it. Empty it or choose another folder.")
        os.replace(portable, root)
        if tmp.exists():
            shutil.rmtree(tmp, ignore_errors=True)
        try:
            archive.unlink()
        except OSError:
            pass
        self.settings.update({"comfy_dir": str(root)})

    def _extract(self, archive: Path, dest: Path, seven_zip: Path) -> None:
        if archive.suffix.lower() == ".zip":
            with zipfile.ZipFile(archive) as zf:
                names = zf.infolist()
                for i, member in enumerate(names):
                    if self._cancel.is_set():
                        raise Cancelled()
                    target = (dest / member.filename).resolve()
                    if not str(target).startswith(str(dest.resolve())):
                        raise SetupError("Unsafe path in archive.")
                    zf.extract(member, dest)
                    if i % 200 == 0:
                        self._set(step=f"Unpacking ComfyUI ({int(100 * i / max(1, len(names)))}%)")
            return
        proc = subprocess.Popen([str(seven_zip), "x", str(archive), f"-o{dest}", "-y", "-bsp1", "-bso0"],
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, creationflags=NO_WINDOW)
        buf = b""
        assert proc.stdout is not None
        while True:
            if self._cancel.is_set():
                proc.kill()
                raise Cancelled()
            ch = proc.stdout.read(64)
            if not ch:
                break
            buf = (buf + ch)[-200:]
            m = re.findall(rb"(\d{1,3})%", buf)
            if m:
                self._set(step=f"Unpacking ComfyUI ({int(m[-1])}%)")
        if proc.wait() != 0:
            raise SetupError(f"Unpacking failed (7-Zip exit code {proc.returncode}). Check free disk space.")

    def _install_gguf_node(self, comp: dict, client: httpx.Client) -> None:
        comfy_dir = find_comfy(self.root())
        if comfy_dir is None:
            raise SetupError("ComfyUI is not installed yet.")
        node_dir = comfy_dir / "custom_nodes" / "ComfyUI-GGUF"
        if not (node_dir / "nodes.py").is_file():
            fl = comp["files"][0]
            downloads = config.data_dir() / "downloads"
            archive = downloads / "ComfyUI-GGUF.zip"
            if archive.exists():
                archive.unlink()
            self._set(step="Downloading ComfyUI-GGUF")
            self._fetch(fl, archive, client)
            tmp = node_dir.parent / "ComfyUI-GGUF.unpacking"
            shutil.rmtree(tmp, ignore_errors=True)
            with zipfile.ZipFile(archive) as zf:
                zf.extractall(tmp)
            inner = next((p.parent for p in tmp.rglob("nodes.py")), None)
            if inner is None:
                raise SetupError("The ComfyUI-GGUF download looks broken. Try again.")
            if node_dir.exists():
                shutil.rmtree(node_dir)
            os.replace(inner, node_dir)
            shutil.rmtree(tmp, ignore_errors=True)
            archive.unlink()
        if patch_gguf_node(comfy_dir) == "patched":
            self._log("Added Qwen-Image-2.1 support to ComfyUI-GGUF")
        python = find_python(comfy_dir)
        if python is None:
            self._log("Could not find ComfyUI's Python: run 'pip install gguf' for it yourself.")
            return
        self._set(step="Installing the gguf Python package")
        req = node_dir / "requirements.txt"
        args = python + ["-s", "-m", "pip", "install", "--disable-pip-version-check", "--no-warn-script-location"]
        args += ["-r", str(req)] if req.is_file() else ["gguf>=0.13.0"]
        res = subprocess.run(args, capture_output=True, text=True, timeout=1800, creationflags=NO_WINDOW)
        if res.returncode != 0:
            tail = (res.stderr or res.stdout).strip().splitlines()[-3:]
            raise SetupError("pip could not install the gguf package: " + " ".join(tail))

    def _install_enhancer(self, comp: dict, client: httpx.Client) -> None:
        zip_fl, pull_fl = comp["files"]
        model = pull_fl["url"].split("://", 1)[1]
        url = "http://127.0.0.1:11434"
        client = httpx.Client(trust_env=False, timeout=httpx.Timeout(30.0, read=None))
        running = _ping(client, url + "/api/version")
        if not running:
            if self._ollama_exe() is None:
                if not WINDOWS:
                    raise SetupError("Install Ollama from ollama.com (or start it), then run setup again.")
                archive = config.data_dir() / "downloads" / "ollama-windows-amd64.zip"
                self._set(step="Downloading Ollama")
                with httpx.Client(follow_redirects=True, timeout=httpx.Timeout(30.0, read=120.0)) as web:
                    self._fetch(zip_fl | {"size": 0}, archive, web)
                self._set(step="Unpacking Ollama")
                target = self.ollama_dir()
                target.mkdir(parents=True, exist_ok=True)
                with zipfile.ZipFile(archive) as zf:
                    zf.extractall(target)
                archive.unlink()
            else:
                self._base += zip_fl["size"]
            services = getattr(self, "services", None)
            if services is not None:
                services.start_ollama(wait=True)
            if not _ping(client, url + "/api/version"):
                raise SetupError("Ollama did not start. See StudioData/logs/ollama.log.")
        else:
            self._base += zip_fl["size"]
        self._set(step=f"Downloading {model}")
        self._log(f"Pulling {model} with Ollama")
        base = self._base
        cb = self._progress(pull_fl["size"])
        with client.stream("POST", url + "/api/pull", json={"model": model, "stream": True},
                           timeout=httpx.Timeout(30.0, read=None)) as resp:
            if resp.status_code != 200:
                raise SetupError(f"Ollama could not download {model} (HTTP {resp.status_code}).")
            layers: dict[str, list[int]] = {}
            for line in resp.iter_lines():
                if self._cancel.is_set():
                    raise Cancelled()
                if not line.strip():
                    continue
                try:
                    msg = json.loads(line)
                except ValueError:
                    continue
                if msg.get("error"):
                    raise SetupError("Ollama: " + msg["error"])
                if msg.get("digest") and msg.get("total"):
                    layers[msg["digest"]] = [msg.get("completed", 0), msg["total"]]
                    done = sum(v[0] for v in layers.values())
                    cb(min(done, pull_fl["size"]))
                elif msg.get("status"):
                    self._set(step=f"Enhancer: {msg['status']}")
        self._base = base + pull_fl["size"]
        self.settings.update({"llm_enabled": True, "llm_url": url + "/v1", "llm_model": model})

    def _finish(self, done_ids: list[str], chosen: list[str]) -> None:
        comfy_dir = find_comfy(self.root())
        updates: dict = {}
        if comfy_dir is not None:
            updates.update({"engine": "comfyui", "comfy_dir": str(self.root())})
            quant = self._installed_quant()
            if "image_model" in done_ids and quant:
                updates["image_model"] = f"qwen-image-2.1-step90000-{quant}.gguf"
        if updates:
            self.settings.update(updates)
        if self.on_finished:
            self.on_finished(done_ids)


# Model types the chatrlabs GGUF files declare that released ComfyUI-GGUF
# versions may not list yet. ComfyUI itself detects Qwen-Image-2.1 from the
# tensor names, so the node only needs to let the file through.
GGUF_EXTRA_ARCHES = ("qwen_image21",)


def gguf_loaders(comfy_dir: Path) -> list[Path]:
    nodes = Path(comfy_dir) / "custom_nodes"
    if not nodes.is_dir():
        return []
    out = []
    for loader in nodes.glob("*/loader.py"):
        try:
            if "IMG_ARCH_LIST" in loader.read_text("utf-8", errors="replace"):
                out.append(loader)
        except OSError:
            continue
    return out


def patch_gguf_node(comfy_dir: Path) -> str:
    """Let ComfyUI-GGUF load Qwen-Image-2.1 GGUFs.

    Returns "patched" (changed now - ComfyUI must restart), "ok" (already fine)
    or "missing" (no ComfyUI-GGUF found)."""
    loaders = gguf_loaders(comfy_dir)
    if not loaders:
        return "missing"
    result = "ok"
    for loader in loaders:
        with loader.open("r", encoding="utf-8", newline="") as fh:
            text = fh.read()
        m = re.search(r"IMG_ARCH_LIST\s*=\s*\{([^}]*)\}", text)
        if not m:
            continue
        listed = set(re.findall(r"[\"']([^\"']+)[\"']", m.group(1)))
        missing = [a for a in GGUF_EXTRA_ARCHES if a not in listed]
        if not missing:
            continue
        body = m.group(1).rstrip()
        sep = "" if not body.strip() or body.endswith(",") else ", "
        new = m.group(0)[: m.start(1) - m.start(0)] + body + sep + ", ".join(f'"{a}"' for a in missing) + "}"
        text = text[: m.start()] + new + text[m.end():]
        tmp = loader.with_suffix(".py.tmp")
        with tmp.open("w", encoding="utf-8", newline="") as fh:
            fh.write(text)
        os.replace(tmp, loader)
        result = "patched"
    return result


def _ping(client: httpx.Client, url: str) -> bool:
    try:
        return client.get(url, timeout=3.0).status_code == 200
    except httpx.HTTPError:
        return False


# --------------------------------------------------------------------------- #
# Background services (ComfyUI and Ollama started by Ember Studio)


class Services:
    def __init__(self, settings) -> None:
        self.settings = settings
        self.procs: dict[str, subprocess.Popen] = {}
        self.state = {"comfy": "stopped", "ollama": "stopped", "comfy_error": "", "ollama_error": ""}
        self._lock = threading.Lock()

    def _log_file(self, name: str):
        logs = config.data_dir() / "logs"
        logs.mkdir(parents=True, exist_ok=True)
        return (logs / f"{name}.log").open("ab")

    def public(self) -> dict:
        now = time.time()
        cached = getattr(self, "_public_cache", None)
        if cached and now - cached[0] < 3.0 and cached[1] == (dict(self.state), tuple(self.procs)):
            return dict(cached[2])
        out = self._public()
        self._public_cache = (now, (dict(self.state), tuple(self.procs)), dict(out))
        return out

    def _public(self) -> dict:
        out = dict(self.state)
        for name, proc in list(self.procs.items()):
            if proc.poll() is not None and out.get(name) in ("running", "starting"):
                out[name] = "exited"
                out[name + "_error"] = f"Exited with code {proc.returncode}. See StudioData/logs/{name}.log."
        # Not started by us: report what is really there.
        if out["comfy"] in ("stopped", "missing", "running") and "comfy" not in self.procs:
            if _ping_url(self.settings.get("comfy_url") + "/system_stats"):
                out["comfy"] = "running"
            else:
                root = self.settings.get("comfy_dir")
                out["comfy"] = "stopped" if root and find_comfy(Path(root)) else "missing"
        if out["ollama"] in ("stopped", "missing", "running") and "ollama" not in self.procs:
            if _ping_url("http://127.0.0.1:11434/api/version"):
                out["ollama"] = "running"
            else:
                exe = config.data_dir() / "ollama" / ("ollama.exe" if WINDOWS else "ollama")
                out["ollama"] = "stopped" if exe.is_file() or shutil.which("ollama") else "missing"
        return out

    def _port(self) -> int:
        m = re.search(r":(\d+)", self.settings.get("comfy_url").split("//", 1)[-1])
        return int(m.group(1)) if m else 8188

    def start_comfy(self, wait: bool = False, timeout: float = 240.0) -> bool:
        """Start ComfyUI from comfy_dir if it is not already answering."""
        with self._lock:
            url = self.settings.get("comfy_url")
            if _ping_url(url + "/system_stats"):
                self.state["comfy"] = "running"
                return True
            proc = self.procs.get("comfy")
            if proc is None or proc.poll() is not None:
                root = self.settings.get("comfy_dir")
                comfy_dir = find_comfy(Path(root)) if root else None
                if comfy_dir is None:
                    self.state["comfy"], self.state["comfy_error"] = "missing", "ComfyUI is not installed."
                    return False
                patch_gguf_node(comfy_dir)
                python = find_python(comfy_dir)
                if python is None:
                    self.state["comfy"], self.state["comfy_error"] = "error", "No Python found for ComfyUI."
                    return False
                args = python + ["-s", str(comfy_dir / "main.py"), "--listen", "127.0.0.1",
                                 "--port", str(self._port()), "--preview-method", "auto",
                                 "--disable-auto-launch"]
                if (comfy_dir.parent / "python_embeded").is_dir():
                    args.append("--windows-standalone-build")
                gpu = detect_gpu()
                if gpu["vendor"] == "none" and "--cpu" not in self.settings.get("comfy_args"):
                    args.append("--cpu")
                args += [a for a in self.settings.get("comfy_args").split() if a]
                env = dict(os.environ, PYTHONUNBUFFERED="1")
                log = self._log_file("comfy")
                log.write(f"\n==== {time.ctime()} {' '.join(args)}\n".encode())
                log.flush()
                self.procs["comfy"] = subprocess.Popen(args, cwd=str(comfy_dir), stdout=log, stderr=log,
                                                       stdin=subprocess.DEVNULL, env=env, creationflags=NO_WINDOW)
                self.state["comfy"], self.state["comfy_error"] = "starting", ""
        if not wait:
            threading.Thread(target=self._await, args=("comfy", url + "/system_stats", timeout), daemon=True).start()
            return True
        return self._await("comfy", url + "/system_stats", timeout)

    def _await(self, name: str, url: str, timeout: float) -> bool:
        deadline = time.time() + timeout
        while time.time() < deadline:
            proc = self.procs.get(name)
            if proc is not None and proc.poll() is not None:
                self.state[name] = "exited"
                self.state[name + "_error"] = f"Exited with code {proc.returncode}. See StudioData/logs/{name}.log."
                return False
            if _ping_url(url):
                self.state[name] = "running"
                return True
            time.sleep(0.5)
        self.state[name], self.state[name + "_error"] = "error", f"No answer after {int(timeout)} s."
        return False

    def stop(self, name: str) -> None:
        proc = self.procs.pop(name, None)
        if proc and proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(10)
            except subprocess.TimeoutExpired:
                proc.kill()
        self.state[name] = "stopped"

    def restart_comfy(self, wait: bool = False) -> bool:
        """Restart ComfyUI if Ember Studio started it (new nodes need a restart)."""
        if "comfy" in self.procs:
            self.stop("comfy")
            time.sleep(1.0)
        return self.start_comfy(wait=wait)

    def owns(self, name: str) -> bool:
        proc = self.procs.get(name)
        return proc is not None and proc.poll() is None

    def start_ollama(self, wait: bool = False) -> bool:
        with self._lock:
            if _ping_url("http://127.0.0.1:11434/api/version"):
                self.state["ollama"] = "running"
                return True
            exe = config.data_dir() / "ollama" / ("ollama.exe" if WINDOWS else "ollama")
            if not exe.is_file():
                found = shutil.which("ollama")
                if not found:
                    self.state["ollama"] = "missing"
                    return False
                exe = Path(found)
            env = dict(os.environ, OLLAMA_HOST="127.0.0.1:11434")
            if exe.parent == config.data_dir() / "ollama":
                env["OLLAMA_MODELS"] = str(exe.parent / "models")
            log = self._log_file("ollama")
            self.procs["ollama"] = subprocess.Popen([str(exe), "serve"], stdout=log, stderr=log,
                                                    stdin=subprocess.DEVNULL, env=env, creationflags=NO_WINDOW)
            self.state["ollama"] = "starting"
        if not wait:
            threading.Thread(target=self._await, args=("ollama", "http://127.0.0.1:11434/api/version", 60),
                             daemon=True).start()
            return True
        return self._await("ollama", "http://127.0.0.1:11434/api/version", 60)

    def autostart(self) -> None:
        if self.settings.get("engine") != "comfyui":
            return
        if self.settings.get("comfy_autostart") and self.settings.get("comfy_dir"):
            self.start_comfy()
        if (self.settings.get("llm_enabled") and self.settings.get("ollama_autostart")
                and "11434" in self.settings.get("llm_url")):
            self.start_ollama()

    def shutdown(self) -> None:
        for name in list(self.procs):
            self.stop(name)


def _ping_url(url: str) -> bool:
    # Short connect timeout: on Windows a refused local connection can
    # otherwise take ~2 s, and status checks run often.
    try:
        return httpx.get(url, timeout=httpx.Timeout(2.0, connect=0.5), trust_env=False).status_code == 200
    except httpx.HTTPError:
        return False
