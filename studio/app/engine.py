"""Job queue and the four tasks: image, edit, video, upscale."""
from __future__ import annotations

import random
import re
import threading
import time
import traceback
import uuid
from collections import OrderedDict
from dataclasses import dataclass, field

from . import comfy, imaging
from .comfy import Cancelled, ComfyError
from .enhancer import enhance

STYLES = [
    {"id": "none", "name": "No style", "suffix": "", "colors": ["#3a3a3a", "#1f1f1f"]},
    {"id": "photo", "name": "Photo", "suffix": "photorealistic photograph, natural light, 50mm lens, sharp focus, realistic skin texture", "colors": ["#c9a27e", "#5b4636"]},
    {"id": "cinematic", "name": "Cinematic", "suffix": "cinematic film still, anamorphic lens, dramatic lighting, film grain, color graded", "colors": ["#e0782f", "#1c3b4a"]},
    {"id": "fashion", "name": "Fashion editorial", "suffix": "high fashion editorial photograph, studio lighting, vogue style, styled wardrobe", "colors": ["#f2a65a", "#7a2e1b"]},
    {"id": "3d", "name": "3D Render", "suffix": "3D render, octane, physically based materials, global illumination, ultra detailed", "colors": ["#ff7a1a", "#2b1306"]},
    {"id": "anime", "name": "Anime", "suffix": "anime illustration, clean line art, cel shading, vibrant colors", "colors": ["#ff8fb1", "#4c3fa3"]},
    {"id": "illustration", "name": "Illustration", "suffix": "digital illustration, painterly, detailed brushwork, concept art", "colors": ["#7ec8a5", "#23405a"]},
    {"id": "oil", "name": "Oil painting", "suffix": "oil painting on canvas, visible brush strokes, classical composition, rich pigments", "colors": ["#c48f3e", "#3d2a14"]},
    {"id": "watercolor", "name": "Watercolor", "suffix": "watercolor painting, soft washes, paper texture, delicate edges", "colors": ["#9cc3e6", "#e7d1b5"]},
    {"id": "cyberpunk", "name": "Neon cyberpunk", "suffix": "cyberpunk, neon lights, rain-slick streets, glowing signs, night", "colors": ["#ff2fa0", "#1c1a5e"]},
    {"id": "product", "name": "Product shot", "suffix": "commercial product photography, seamless backdrop, softbox lighting, reflections", "colors": ["#e8e8e8", "#8d8d8d"]},
    {"id": "film", "name": "Analog film", "suffix": "35mm analog film photo, Kodak Portra 400, grain, light leaks", "colors": ["#e9b872", "#6b4b3e"]},
    {"id": "bw", "name": "Black & white", "suffix": "black and white photograph, high contrast, fine grain, monochrome", "colors": ["#dddddd", "#111111"]},
    {"id": "fantasy", "name": "Fantasy art", "suffix": "epic fantasy art, magical atmosphere, intricate details, volumetric light", "colors": ["#8f6bff", "#152a3d"]},
    {"id": "pixel", "name": "Pixel art", "suffix": "pixel art, 16-bit, limited palette, crisp pixels", "colors": ["#5ad1ff", "#2d2a6e"]},
]
STYLE_BY_ID = {s["id"]: s for s in STYLES}

MODEL_PATTERNS = {
    "image_model": (["UNETLoader", "UnetLoaderGGUF"], "unet_name",
                    r"qwen.?image.?2\.?1|qwen_?image_?21|chatrlabs"),
    "text_encoder": (["CLIPLoader"], "clip_name", r"qwen3.?vl"),
    "vae": (["VAELoader"], "vae_name", r"qwen.?image.?2\.?1.*vae|qwen.?image.*2\.1"),
    "turbo_lora": (["LoraLoaderBypassModelOnly", "LoraLoaderModelOnly"], "lora_name",
                   r"turbo|dmd|\dstep"),
    "video_model": (["UNETLoader", "UnetLoaderGGUF"], "unet_name", r"wan2\.?2.*(ti2v|5b)"),
    "video_text_encoder": (["CLIPLoader"], "clip_name", r"umt5"),
    "video_vae": (["VAELoader"], "vae_name", r"wan2\.?2.*vae"),
    "upscale_model": (["UpscaleModelLoader"], "model_name", r"."),
}
MODEL_HELP = {
    "image_model": "Qwen-Image-2.1 Omni (e.g. qwen-image-2.1-step90000-Q5_K_M.gguf) in ComfyUI/models/diffusion_models",
    "text_encoder": "qwen3vl_8b_int8_convrot.safetensors (Comfy-Org/Qwen-Image-2.1) in ComfyUI/models/text_encoders",
    "vae": "qwen_image_2.1_vae_bf16.safetensors in ComfyUI/models/vae",
    "turbo_lora": "chatrlabs-omni-turbo-4step-fp32.safetensors in ComfyUI/models/loras (optional, for Turbo)",
    "video_model": "wan2.2_ti2v_5B_fp16.safetensors in ComfyUI/models/diffusion_models (for video)",
    "video_text_encoder": "umt5_xxl_fp8_e4m3fn_scaled.safetensors in ComfyUI/models/text_encoders (for video)",
    "video_vae": "wan2.2_vae.safetensors in ComfyUI/models/vae (for video)",
    "upscale_model": "4x-UltraSharp.pth or RealESRGAN_x4plus.pth in ComfyUI/models/upscale_models (optional)",
}


# Best first. Full BF16 needs ~14 GB for the transformer alone, so it only
# wins on 20 GB+ cards; otherwise the best quantization that fits is preferred.
QUANT_LADDER = ["q8_0", "fp8", "int8", "q6_k", "q5_k_m", "q5", "q4_k_m", "q4", "nvfp4", "nf4"]


def quant_rank(name: str, vram_gb: float) -> int:
    low = name.lower()
    if "bf16" in low or "fp16" in low:
        return 0 if vram_gb >= 20 else len(QUANT_LADDER) + 1
    for idx, tag in enumerate(QUANT_LADDER):
        if tag in low:
            if vram_gb and vram_gb < 10 and tag in ("q8_0", "fp8", "int8", "q6_k"):
                return idx + len(QUANT_LADDER)  # too big for small cards: after Q5/Q4
            return idx + 1
    return len(QUANT_LADDER)


class UserError(ValueError):
    """A problem the user can fix; shown as-is."""


# --------------------------------------------------------------------------- #
# Jobs

@dataclass
class Job:
    kind: str
    params: dict
    id: str = field(default_factory=lambda: uuid.uuid4().hex[:12])
    status: str = "queued"           # queued, running, done, error, cancelled
    progress: float = 0.0
    stage: str = "Waiting in queue"
    error: str = ""
    note: str = ""
    results: list = field(default_factory=list)
    preview: bytes | None = None
    preview_rev: int = 0
    created: float = field(default_factory=time.time)
    started: float | None = None
    finished: float | None = None
    cancel: threading.Event = field(default_factory=threading.Event)
    prompt_id: str | None = None

    def public(self) -> dict:
        return {
            "id": self.id, "kind": self.kind, "status": self.status,
            "progress": round(self.progress, 4), "stage": self.stage, "error": self.error,
            "note": self.note, "results": self.results, "created": self.created,
            "started": self.started, "finished": self.finished,
            "preview": self.preview_rev if self.preview else 0,
            "prompt": self.params.get("prompt", ""),
        }


class Engine:
    def __init__(self, settings, gallery) -> None:
        self.settings = settings
        self.gallery = gallery
        self.jobs: "OrderedDict[str, Job]" = OrderedDict()
        self._lock = threading.Lock()
        self._wake = threading.Condition(self._lock)
        self._client: comfy.ComfyClient | None = None
        self._client_url = ""
        self._stop = False
        self.on_gguf_arch_error = None  # callback(message) -> message; set by the server
        self._thread = threading.Thread(target=self._worker, name="ember-worker", daemon=True)
        self._thread.start()

    # -- ComfyUI connection ------------------------------------------------ #

    def client(self) -> comfy.ComfyClient:
        url = self.settings.get("comfy_url")
        if self._client is None or self._client_url != url:
            if self._client:
                self._client.close()
            self._client = comfy.ComfyClient(url)
            self._client_url = url
        return self._client

    def forget_comfy_cache(self) -> None:
        if self._client is not None:
            self._client._info.clear()

    def comfy_status(self) -> dict:
        try:
            stats = self.client().ping()
        except Exception as exc:
            return {"ok": False, "error": f"ComfyUI is not reachable at {self.settings.get('comfy_url')} ({type(exc).__name__})."}
        system = stats.get("system", {})
        devices = stats.get("devices") or []
        dev = devices[0] if devices else {}
        return {"ok": True, "version": system.get("comfyui_version", ""),
                "device": dev.get("name", ""), "vram_total": dev.get("vram_total"),
                "vram_free": dev.get("vram_free")}

    def resolve_model(self, key: str, required: bool = True) -> str:
        configured = self.settings.get(key)
        classes, input_name, pattern = MODEL_PATTERNS[key]
        client = self.client()
        options: list[str] = []
        for cls in classes:
            options += client.file_choices(cls, input_name)
        if configured:
            if configured in options or not options:
                return configured
            raise UserError(f"Model '{configured}' is not in ComfyUI. Put {MODEL_HELP[key]}, "
                            "or set it back to Auto in Settings.")
        rx = re.compile(pattern, re.I)
        matches = [o for o in options if rx.search(o)]
        if key == "image_model":
            matches = [m for m in matches if "lora" not in m.lower() and "vae" not in m.lower()]
            matches.sort(key=lambda name: quant_rank(name, self._vram_gb()))
        if matches:
            return matches[0]
        if required:
            raise UserError(f"No {key.replace('_', ' ')} found. Open Setup (download icon) to install it automatically, "
                            f"or put {MODEL_HELP[key]} and restart ComfyUI.")
        return ""

    def _vram_gb(self) -> float:
        status = self.comfy_status()
        total = status.get("vram_total") or 0
        return total / 2**30 if total else 0.0

    def setup_report(self) -> dict:
        status = self.comfy_status()
        report = {"comfy": status, "nodes": [], "models": [], "engine": self.settings.get("engine")}
        if not status["ok"]:
            return report
        client = self.client()
        client._info.clear()
        for group, names in (("image", comfy.QWEN_NODES), ("video", comfy.VIDEO_NODES),
                             ("upscale", comfy.UPSCALE_NODES)):
            for name in names:
                report["nodes"].append({"name": name, "group": group, "ok": client.has_node(name)})
        for name, hint in comfy.OPTIONAL_NODES.items():
            report["nodes"].append({"name": name, "group": "optional", "ok": client.has_node(name),
                                    "hint": hint})
        for key in MODEL_PATTERNS:
            classes, input_name, _ = MODEL_PATTERNS[key]
            options = []
            for cls in classes:
                options += client.file_choices(cls, input_name)
            try:
                picked = self.resolve_model(key, required=False)
                error = ""
            except UserError as exc:
                picked, error = "", str(exc)
            report["models"].append({"key": key, "picked": picked, "options": sorted(set(options)),
                                     "ok": bool(picked), "help": MODEL_HELP[key], "error": error})
        return report

    # -- queue -------------------------------------------------------------- #

    def submit(self, kind: str, params: dict) -> Job:
        job = Job(kind=kind, params=params)
        with self._wake:
            self.jobs[job.id] = job
            while len(self.jobs) > 100:  # forget old finished jobs
                oldest = next(iter(self.jobs.values()))
                if oldest.status in ("queued", "running"):
                    break
                self.jobs.popitem(last=False)
            self._wake.notify()
        return job

    def get(self, job_id: str) -> Job | None:
        return self.jobs.get(job_id)

    def list(self) -> list[dict]:
        return [j.public() for j in reversed(self.jobs.values())]

    def cancel(self, job_id: str) -> bool:
        job = self.jobs.get(job_id)
        if not job or job.status not in ("queued", "running"):
            return False
        job.cancel.set()
        if job.status == "queued":
            job.status, job.stage, job.finished = "cancelled", "Cancelled", time.time()
        elif job.prompt_id and self.settings.get("engine") == "comfyui":
            self.client().interrupt(job.prompt_id)
        return True

    def shutdown(self) -> None:
        with self._wake:
            self._stop = True
            self._wake.notify_all()

    def _worker(self) -> None:
        while True:
            with self._wake:
                job = None
                while job is None and not self._stop:
                    job = next((j for j in self.jobs.values() if j.status == "queued"), None)
                    if job is None:
                        self._wake.wait(1.0)
                if self._stop:
                    return
                job.status, job.started, job.stage = "running", time.time(), "Starting"
            try:
                {"image": self._run_image, "edit": self._run_edit, "video": self._run_video,
                 "upscale": self._run_upscale}[job.kind](job)
                job.status, job.progress, job.stage = "done", 1.0, "Done"
            except Cancelled:
                job.status, job.stage = "cancelled", "Cancelled"
            except (UserError, ComfyError, ValueError) as exc:
                job.status, job.error, job.stage = "error", str(exc), "Failed"
                if "Unexpected architecture type in GGUF" in job.error and self.on_gguf_arch_error:
                    try:
                        job.error = self.on_gguf_arch_error(job.error)
                    except Exception:
                        pass
            except Exception as exc:  # unexpected - keep the worker alive
                traceback.print_exc()
                job.status, job.stage = "error", "Failed"
                job.error = f"Unexpected error: {type(exc).__name__}: {exc}"
            job.finished = time.time()
            job.preview = None if job.status == "done" else job.preview

    # -- helpers ------------------------------------------------------------ #

    def _demo(self) -> bool:
        return self.settings.get("engine") == "demo"

    def _check(self, job: Job) -> None:
        if job.cancel.is_set():
            raise Cancelled()

    def _fake_progress(self, job: Job, seconds: float, lo: float, hi: float, stage: str) -> None:
        steps = max(1, int(seconds / 0.1))
        for i in range(steps):
            self._check(job)
            job.progress = lo + (hi - lo) * (i + 1) / steps
            job.stage = stage
            time.sleep(seconds / steps)

    def _prompt(self, job: Job, mode: str) -> str:
        p = job.params
        prompt = (p.get("prompt") or "").strip()
        style = STYLE_BY_ID.get(p.get("style") or "none", STYLE_BY_ID["none"])
        if p.get("enhance") and prompt:
            job.stage = "Enhancing prompt"
            result = enhance(prompt, mode, style["name"] if style["suffix"] else "", self.settings)
            if result.get("note"):
                job.note = result["note"]
            p["original_prompt"] = prompt
            prompt = result["prompt"]
            p["enhanced_prompt"] = prompt
            self._check(job)
        if style["suffix"] and mode != "edit":
            prompt = f"{prompt}, {style['suffix']}" if prompt else style["suffix"]
        return prompt

    def _seed(self, job: Job) -> int:
        seed = job.params.get("seed", -1)
        if not isinstance(seed, int) or seed < 0:
            seed = random.randint(0, 2**31 - 1)
            job.params["seed_used"] = seed
        return seed

    def _source(self, item_id: str, label: str = "image") -> tuple[bytes, dict]:
        item = self.gallery.get(item_id) if item_id else None
        path = self.gallery.path(item_id) if item else None
        if not item or not path or not path.is_file():
            raise UserError(f"Choose a source {label} first.")
        if item["kind"] != "image":
            raise UserError(f"The source {label} must be a still image.")
        return path.read_bytes(), item

    def _save(self, job: Job, data: bytes, filename: str, meta: dict) -> dict:
        ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ".png"
        item = self.gallery.add_bytes(data, ext, meta)
        job.results.append(item)
        return item

    def _comfy_progress(self, job: Job, lo: float, hi: float):
        def cb(frac: float, stage: str) -> None:
            job.progress = lo + (hi - lo) * max(0.0, min(1.0, frac))
            job.stage = stage
        return cb

    def _comfy_preview(self, job: Job):
        def cb(data: bytes) -> None:
            job.preview = data
            job.preview_rev += 1
        return cb

    def _run_comfy(self, job: Job, graph, lo=0.0, hi=1.0):
        def queued(pid):
            job.prompt_id = pid
        return self.client().run(graph, on_progress=self._comfy_progress(job, lo, hi),
                                 on_preview=self._comfy_preview(job), cancelled=job.cancel.is_set,
                                 on_queued=queued)

    def _require_comfy(self) -> None:
        status = self.comfy_status()
        if not status["ok"]:
            raise UserError(status["error"] + " Start ComfyUI, or switch to Demo mode in Settings.")

    def _qwen_models(self, turbo: bool) -> tuple[dict, str]:
        models = {k: self.resolve_model(k) for k in ("image_model", "text_encoder", "vae")}
        lora = ""
        if turbo:
            lora = self.resolve_model("turbo_lora", required=False)
            if not lora:
                raise UserError("Turbo needs the Turbo LoRA. Put " + MODEL_HELP["turbo_lora"]
                                + ", or switch quality to Standard.")
        return models, lora

    # -- tasks -------------------------------------------------------------- #

    def _run_image(self, job: Job) -> None:
        p = job.params
        width, height = comfy.ASPECTS.get(p.get("aspect", "1:1"), comfy.ASPECTS["1:1"])
        count = max(1, min(4, int(p.get("count", 1))))
        turbo = p.get("quality") == "turbo"
        if not self._demo():
            self._require_comfy()
            models, lora = self._qwen_models(turbo)
        prompt = self._prompt(job, "image")
        if not prompt:
            raise UserError("Write a prompt first.")
        seed = self._seed(job)
        negative = (p.get("negative") or "").strip() or " "
        for i in range(count):
            self._check(job)
            lo, hi = i / count, (i + 1) / count
            meta = {"source": "t2i", "prompt": prompt, "user_prompt": p.get("original_prompt", p.get("prompt")),
                    "negative": negative.strip(), "style": p.get("style"), "aspect": p.get("aspect"),
                    "quality": p.get("quality"), "detail": p.get("detail"), "seed": seed + i}
            if self._demo():
                self._fake_progress(job, 1.4, lo, hi, f"Rendering {i + 1}/{count}" if count > 1 else "Rendering")
                img = imaging.demo_image(prompt, width, height, seed + i)
                self._save(job, imaging.to_png(img), "demo.png", meta)
                continue
            steps = int(p.get("steps") or 0) or comfy.steps_for_detail(p.get("detail", 50), turbo, lora)
            cfg = 1.0 if turbo else float(p.get("cfg") or 5.0)
            meta.update(steps=steps, cfg=cfg, model=models["image_model"])
            graph = comfy.qwen_graph(prompt=prompt, negative=negative, width=width, height=height,
                                     seed=seed + i, steps=steps, cfg=cfg, batch=1, models=models,
                                     sampler=self.settings.get("sampler"),
                                     scheduler=self.settings.get("scheduler"), turbo_lora=lora)
            for data, name in self._run_comfy(job, graph, lo, hi):
                self._save(job, data, name, meta)

    def _run_edit(self, job: Job) -> None:
        p = job.params
        source, item = self._source(p.get("image_id"), "image")
        ref2 = self._source(p["ref_id"], "reference image")[0] if p.get("ref_id") else None
        turbo = p.get("quality") == "turbo"
        if not self._demo():
            self._require_comfy()
            models, lora = self._qwen_models(turbo)
        prompt = self._prompt(job, "edit")
        if not prompt:
            raise UserError("Describe the edit first.")
        seed = self._seed(job)
        img = imaging.open_image(source)
        width, height = comfy.edit_size(*img.size)
        meta = {"source": "edit", "prompt": prompt, "user_prompt": p.get("original_prompt", p.get("prompt")),
                "parent": item["id"], "seed": seed, "quality": p.get("quality"), "masked": bool(p.get("mask"))}
        if self._demo():
            self._fake_progress(job, 1.4, 0, 0.95, "Editing")
            result = imaging.to_png(imaging.demo_edit(source, prompt, seed))
        else:
            client = self.client()
            job.stage = "Uploading image"
            names = [client.upload_image(imaging.to_png(img.convert("RGBA")), f"ember_{job.id}_1.png")]
            if ref2:
                names.append(client.upload_image(imaging.to_png(imaging.open_image(ref2).convert("RGBA")),
                                                 f"ember_{job.id}_2.png"))
            steps = int(p.get("steps") or 0) or comfy.steps_for_detail(p.get("detail", 50), turbo, lora)
            cfg = 1.0 if turbo else float(p.get("cfg") or 5.0)
            graph = comfy.qwen_graph(prompt=prompt, negative=(p.get("negative") or " "), width=width,
                                     height=height, seed=seed, steps=steps, cfg=cfg, batch=1,
                                     models=models, sampler=self.settings.get("sampler"),
                                     scheduler=self.settings.get("scheduler"), turbo_lora=lora,
                                     images=names, prefix="ember/edit")
            outputs = self._run_comfy(job, graph, 0.02, 0.95)
            result = outputs[0][0]
            meta.update(steps=steps, cfg=cfg, model=models["image_model"])
        if p.get("mask"):
            job.stage = "Blending masked area"
            mask = imaging.decode_data_url(p["mask"])
            result = imaging.composite_masked(source, result, mask, int(p.get("feather", 12)))
        self._save(job, result, "edit.png", meta)

    def _run_video(self, job: Job) -> None:
        p = job.params
        width, height = comfy.VIDEO_SIZES.get(p.get("orientation", "landscape"), comfy.VIDEO_SIZES["landscape"])
        fps = 24
        seconds = max(1, min(5, int(p.get("duration", 3))))
        frames = seconds * fps + 1  # Wan wants 4n+1 frames
        frames -= (frames - 1) % 4
        start = None
        if p.get("image_id"):
            start = self._source(p["image_id"], "start image")
        if not self._demo():
            self._require_comfy()
            models = {k: self.resolve_model(k) for k in ("video_model", "video_text_encoder", "video_vae")}
        prompt = self._prompt(job, "video")
        if not prompt:
            raise UserError("Describe the video first.")
        seed = self._seed(job)
        meta = {"source": "video", "prompt": prompt, "user_prompt": p.get("original_prompt", p.get("prompt")),
                "seed": seed, "duration": seconds, "orientation": p.get("orientation"),
                "parent": start[1]["id"] if start else None}
        if self._demo():
            self._fake_progress(job, 2.0, 0, 0.9, "Rendering frames")
            data = imaging.demo_video(prompt, width // 2, height // 2, seed, frames=24, fps=12)
            self._save(job, data, "demo.webp", meta)
            return
        start_name = None
        if start:
            img = imaging.open_image(start[0]).convert("RGB").resize((width, height), imaging.Image.LANCZOS)
            start_name = self.client().upload_image(imaging.to_png(img), f"ember_{job.id}_start.png")
        steps = int(p.get("steps") or 20)
        graph = comfy.video_graph(prompt=prompt, negative=p.get("negative") or "", width=width,
                                  height=height, frames=frames, fps=fps, seed=seed, steps=steps,
                                  cfg=float(p.get("cfg") or 5.0), models=models, start_image=start_name)
        meta.update(steps=steps, model=models["video_model"])
        for data, name in self._run_comfy(job, graph):
            self._save(job, data, name, meta)

    def _run_upscale(self, job: Job) -> None:
        p = job.params
        source, item = self._source(p.get("image_id"), "image")
        scale = 4 if int(p.get("scale", 2)) >= 4 else 2
        method = p.get("method", "fast")
        meta = {"source": "upscale", "prompt": item.get("prompt", ""), "parent": item["id"],
                "scale": scale, "method": method}
        if method == "ai" and not self._demo():
            self._require_comfy()
            model = self.resolve_model("upscale_model")
            job.stage = "Uploading image"
            name = self.client().upload_image(imaging.to_png(imaging.open_image(source)),
                                              f"ember_{job.id}_up.png")
            graph = comfy.upscale_graph(image=name, model=model, scale=scale)
            data = self._run_comfy(job, graph)[0][0]
            meta["model"] = model
        else:
            job.stage = "Upscaling"
            job.progress = 0.3
            data = imaging.fast_upscale(source, scale)
            if method == "ai":
                job.note = "Demo mode: used the fast local upscaler."
                meta["method"] = "fast"
        self._save(job, data, "upscale.png", meta)
