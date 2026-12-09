"""HTTP API and static UI. Binds to 127.0.0.1 only."""
from __future__ import annotations

import os
from contextlib import asynccontextmanager
import hmac
import subprocess
import sys
import threading
import time
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import __version__, comfy, config, enhancer, imaging, installer, remote
from .engine import STYLES, Engine, UserError
from .store import IMAGE_EXT, Gallery, Presets

MAX_UPLOAD = 40 * 1024 * 1024


class ImageReq(BaseModel):
    prompt: str = Field("", max_length=4000)
    negative: str = Field("", max_length=2000)
    style: str = "none"
    aspect: str = "1:1"
    detail: int = Field(50, ge=0, le=100)
    quality: str = "standard"
    seed: int = -1
    count: int = Field(1, ge=1, le=4)
    enhance: bool = False
    steps: int = Field(0, ge=0, le=150)
    cfg: float = Field(0, ge=0, le=20)


class EditReq(BaseModel):
    image_id: str
    ref_id: str = ""
    prompt: str = Field("", max_length=4000)
    negative: str = Field("", max_length=2000)
    mask: str = ""
    feather: int = Field(12, ge=0, le=64)
    quality: str = "standard"
    detail: int = Field(50, ge=0, le=100)
    seed: int = -1
    enhance: bool = False


class VideoReq(BaseModel):
    prompt: str = Field("", max_length=4000)
    negative: str = Field("", max_length=2000)
    image_id: str = ""
    duration: int = Field(3, ge=1, le=5)
    orientation: str = "landscape"
    steps: int = Field(20, ge=4, le=60)
    seed: int = -1
    style: str = "none"
    enhance: bool = False


class UpscaleReq(BaseModel):
    image_id: str
    scale: int = 2
    method: str = "fast"


class EnhanceReq(BaseModel):
    prompt: str = Field(..., max_length=4000)
    mode: str = "image"
    style: str = ""


class DataUrlReq(BaseModel):
    data: str
    parent: str = ""
    prompt: str = Field("", max_length=4000)


class PresetReq(BaseModel):
    name: str = Field("", max_length=60)
    mode: str
    values: dict


class FavReq(BaseModel):
    favorite: bool


class RemoteReq(BaseModel):
    enabled: bool | None = None
    reset: bool = False


PHONE_LOCKED = """<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ember Studio</title><style>body{background:#121212;color:#f4f1ee;font-family:system-ui,sans-serif;
display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;box-sizing:border-box;text-align:center}
p{color:#8f8a85;max-width:340px}</style></head><body><div><h1>Ember Studio</h1>
<p>__MSG__</p></div></body></html>"""


class InstallReq(BaseModel):
    components: list[str]
    quant: str = ""
    package: str = ""
    comfy_dir: str = Field("", max_length=400)
    enhancer_model: str = ""


def create_app() -> FastAPI:
    settings = config.Settings()
    gallery = Gallery()
    presets = Presets()
    engine = Engine(settings, gallery)
    services = installer.Services(settings)
    inst = installer.Installer(settings)
    inst.services = services

    def after_install(done: list[str]) -> None:
        # New custom nodes need a ComfyUI restart; new model files are picked up live.
        engine.forget_comfy_cache()
        if not settings.get("comfy_dir"):
            return
        if services.owns("comfy") and "gguf_node" in done:
            services.restart_comfy()
        else:
            services.start_comfy()

    inst.on_finished = after_install

    def fix_gguf_arch(message: str) -> str:
        # Older ComfyUI-GGUF releases refuse 'qwen_image21' files: patch and restart.
        root = settings.get("comfy_dir")
        comfy_dir = installer.find_comfy(Path(root)) if root else None
        state = installer.patch_gguf_node(comfy_dir) if comfy_dir else "missing"
        if state == "missing":
            return (message + " - Your ComfyUI-GGUF node is too old for Qwen-Image-2.1. Open Setup > My ComfyUI folder "
                    "and pick your ComfyUI so Ember Studio can fix it, or add \"qwen_image21\" to IMG_ARCH_LIST in "
                    "custom_nodes/ComfyUI-GGUF/loader.py and restart ComfyUI.")
        if services.owns("comfy"):
            threading.Thread(target=services.restart_comfy, daemon=True).start()
            return ("ComfyUI-GGUF did not know Qwen-Image-2.1 yet. Ember Studio fixed it and is restarting "
                    "ComfyUI: press Generate again in about a minute.")
        return ("ComfyUI-GGUF did not know Qwen-Image-2.1 yet. Ember Studio fixed it: restart ComfyUI "
                "(close its window and start it again), then press Generate again.")

    engine.on_gguf_arch_error = fix_gguf_arch

    @asynccontextmanager
    async def lifespan(_app):
        if os.environ.get("EMBER_NO_AUTOSTART") != "1":
            services.autostart()
            if settings.get("remote_enabled"):
                start_lan()
        yield
        lan.stop()
        inst.cancel()
        engine.shutdown()
        services.shutdown()

    app = FastAPI(title="Ember Studio", version=__version__, docs_url=None, redoc_url=None,
                  lifespan=lifespan)
    app.state.engine = engine
    app.state.setup = inst
    app.state.services = services

    lan = remote.LanServer(app)
    app.state.lan = lan

    def start_lan() -> bool:
        if not settings.get("remote_token"):
            settings.update({"remote_token": remote.new_token()})
        return lan.start()

    def phone_page(message: str, status: int = 403) -> HTMLResponse:
        return HTMLResponse(PHONE_LOCKED.replace("__MSG__", message), status_code=status)

    @app.middleware("http")
    async def local_only(request: Request, call_next):
        client = request.client.host if request.client else ""
        path = request.url.path
        request.state.phone = False
        if remote.is_loopback(client) or client == "testclient":
            # DNS-rebinding guard: only answer requests addressed to this machine.
            host = (request.headers.get("host") or "").split(":")[0].lower()
            if host not in ("127.0.0.1", "localhost", "testserver", "[::1]"):
                return JSONResponse({"detail": "Forbidden host"}, status_code=403)
            if request.method in ("POST", "PATCH", "PUT", "DELETE"):
                origin = request.headers.get("origin")
                if origin and origin.split("://", 1)[-1].split(":")[0] not in ("127.0.0.1", "localhost"):
                    return JSONResponse({"detail": "Forbidden origin"}, status_code=403)
        else:
            # Another device on the network (phone access).
            token = settings.get("remote_token")
            if not settings.get("remote_enabled") or not token:
                return phone_page("Phone access is turned off. Turn it on in Ember Studio on your PC: Settings > Phone access.")
            key = request.query_params.get("key")
            if key is not None:
                if not hmac.compare_digest(key, token):
                    return phone_page("This link is no longer valid. Scan the QR code in Ember Studio again.", 401)
                resp = RedirectResponse("/", status_code=303)
                resp.set_cookie(remote.COOKIE, token, max_age=365 * 86400, httponly=True, samesite="strict")
                return resp
            if not hmac.compare_digest(request.cookies.get(remote.COOKIE, ""), token):
                if path.startswith("/api/"):
                    return JSONResponse({"detail": "Scan the QR code in Ember Studio on your PC to connect this phone."},
                                        status_code=401)
                return phone_page("Scan the QR code in Ember Studio on your PC (Settings > Phone access) to connect this phone.", 401)
            origin = request.headers.get("origin")
            if request.method in ("POST", "PATCH", "PUT", "DELETE") and origin:
                if origin.split("://", 1)[-1] != (request.headers.get("host") or ""):
                    return JSONResponse({"detail": "Forbidden origin"}, status_code=403)
            if path.startswith(remote.BLOCKED_PREFIXES) or path == "/api/settings":
                return JSONResponse({"detail": "Only available on the PC."}, status_code=403)
            request.state.phone = True
        response = await call_next(request)
        if path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    def submit(kind: str, params: dict) -> dict:
        return engine.submit(kind, params).public()

    def require_image(item_id: str, label: str = "image") -> None:
        item = gallery.get(item_id) if item_id else None
        if not item:
            raise HTTPException(400, f"Choose a source {label} first.")
        if item["kind"] != "image":
            raise HTTPException(400, f"The source {label} must be a still image.")

    # -- info ------------------------------------------------------------- #

    @app.get("/api/ping")
    def ping():
        # Instant liveness check for the launcher (no network calls).
        return {"app": "ember-studio", "engine": settings.get("engine"), "version": __version__}

    @app.get("/api/status")
    def status(request: Request):
        engine_name = settings.get("engine")
        info = {"version": __version__, "engine": engine_name, "data_dir": str(config.data_dir())}
        info["comfy"] = engine.comfy_status() if engine_name == "comfyui" else {"ok": None}
        info["services"] = services.public()
        info["ui_loaded_at"] = getattr(app.state, "ui_loaded_at", None)
        info["phone"] = bool(getattr(request.state, "phone", False))
        info["setup"] = {"status": inst.public()["status"], "configured": bool(settings.get("comfy_dir"))}
        return info

    @app.get("/api/meta")
    def meta():
        return {"styles": STYLES, "aspects": {k: list(v) for k, v in comfy.ASPECTS.items()},
                "video_sizes": {k: list(v) for k, v in comfy.VIDEO_SIZES.items()}}

    @app.get("/api/setup")
    def setup():
        return engine.setup_report()

    @app.get("/api/settings")
    def get_settings():
        return settings.all()

    @app.post("/api/settings")
    def set_settings(values: dict):
        return settings.update(values)

    @app.get("/api/llm/models")
    def llm_models():
        try:
            return {"ok": True, "models": enhancer.list_models(settings.get("llm_url"),
                                                               settings.get("llm_api_key"))}
        except Exception as exc:
            return {"ok": False, "models": [],
                    "error": f"No local LLM server at {settings.get('llm_url')} ({type(exc).__name__})."}

    @app.post("/api/enhance")
    def do_enhance(req: EnhanceReq):
        try:
            return enhancer.enhance(req.prompt, req.mode, req.style, settings)
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    # -- jobs ------------------------------------------------------------- #

    @app.post("/api/generate/image")
    def gen_image(req: ImageReq):
        if not req.prompt.strip() and req.style == "none":
            raise HTTPException(400, "Write a prompt first.")
        if req.aspect not in comfy.ASPECTS:
            raise HTTPException(400, "Unknown aspect ratio.")
        return submit("image", req.model_dump())

    @app.post("/api/edit")
    def do_edit(req: EditReq):
        require_image(req.image_id)
        if req.ref_id:
            require_image(req.ref_id, "reference image")
        if not req.prompt.strip():
            raise HTTPException(400, "Describe the edit first.")
        if req.mask:
            try:
                imaging.decode_data_url(req.mask)
            except ValueError as exc:
                raise HTTPException(400, f"Mask: {exc}")
        return submit("edit", req.model_dump())

    @app.post("/api/generate/video")
    def gen_video(req: VideoReq):
        if req.image_id:
            require_image(req.image_id, "start image")
        if not req.prompt.strip():
            raise HTTPException(400, "Describe the video first.")
        if req.orientation not in comfy.VIDEO_SIZES:
            raise HTTPException(400, "Unknown orientation.")
        return submit("video", req.model_dump())

    @app.post("/api/upscale")
    def do_upscale(req: UpscaleReq):
        require_image(req.image_id)
        if req.scale not in (2, 4):
            raise HTTPException(400, "Scale must be 2 or 4.")
        if req.method not in ("fast", "ai"):
            raise HTTPException(400, "Method must be fast or ai.")
        return submit("upscale", req.model_dump())

    @app.get("/api/jobs")
    def jobs():
        return engine.list()

    @app.get("/api/jobs/{job_id}")
    def job(job_id: str):
        j = engine.get(job_id)
        if not j:
            raise HTTPException(404, "No such job.")
        return j.public()

    @app.get("/api/jobs/{job_id}/preview")
    def job_preview(job_id: str):
        j = engine.get(job_id)
        if not j or not j.preview:
            raise HTTPException(404, "No preview yet.")
        media = "image/png" if j.preview[:4] == b"\x89PNG" else "image/jpeg"
        return Response(j.preview, media_type=media, headers={"Cache-Control": "no-store"})

    @app.post("/api/jobs/{job_id}/cancel")
    def cancel(job_id: str):
        if not engine.cancel(job_id):
            raise HTTPException(409, "That job is not running.")
        return {"ok": True}

    # -- gallery ------------------------------------------------------------ #

    @app.get("/api/gallery")
    def list_gallery(kind: str = "", favorites: bool = False, q: str = "", limit: int = 500):
        return gallery.list(kind or None, favorites, q)[: max(1, min(limit, 2000))]

    @app.get("/api/gallery/{item_id}")
    def get_item(item_id: str):
        item = gallery.get(item_id)
        if not item:
            raise HTTPException(404, "Not found.")
        return item

    @app.patch("/api/gallery/{item_id}")
    def patch_item(item_id: str, req: FavReq):
        item = gallery.update(item_id, {"favorite": req.favorite})
        if not item:
            raise HTTPException(404, "Not found.")
        return item

    @app.delete("/api/gallery/{item_id}")
    def delete_item(item_id: str):
        if not gallery.delete(item_id):
            raise HTTPException(404, "Not found.")
        return {"ok": True}

    def _store_image(data: bytes, meta: dict) -> dict:
        if len(data) > MAX_UPLOAD:
            raise HTTPException(413, "Images up to 40 MB are supported.")
        try:
            img = imaging.open_image(data)
        except ValueError as exc:
            raise HTTPException(400, str(exc))
        if img.width * img.height > imaging.MAX_PIXELS:
            raise HTTPException(400, "Image is larger than 8192x8192.")
        if img.mode not in ("RGB", "RGBA"):
            img = img.convert("RGBA" if "A" in img.getbands() or "transparency" in img.info else "RGB")
        return gallery.add_bytes(imaging.to_png(img), ".png", meta)

    @app.post("/api/upload")
    async def upload(file: UploadFile = File(...)):
        data = await file.read(MAX_UPLOAD + 1)
        name = Path(file.filename or "upload").stem[:60]
        return _store_image(data, {"source": "upload", "prompt": "", "title": name})

    @app.post("/api/upload/dataurl")
    def upload_dataurl(req: DataUrlReq):
        try:
            data = imaging.decode_data_url(req.data)
        except ValueError as exc:
            raise HTTPException(400, str(exc))
        parent = gallery.get(req.parent) if req.parent else None
        return _store_image(data, {"source": "edited", "prompt": req.prompt or (parent or {}).get("prompt", ""),
                                   "parent": parent["id"] if parent else None})

    @app.post("/api/open-folder")
    def open_folder():
        folder = str(config.outputs_dir())
        try:
            if sys.platform.startswith("win"):
                os.startfile(folder)  # type: ignore[attr-defined]
            elif sys.platform == "darwin":
                subprocess.Popen(["open", folder])
            else:
                subprocess.Popen(["xdg-open", folder])
        except Exception as exc:
            raise HTTPException(500, f"Could not open {folder}: {exc}")
        return {"ok": True, "path": folder}

    # -- phone access ------------------------------------------------------- #

    def remote_info() -> dict:
        running = lan.running
        token = settings.get("remote_token")
        urls = [f"http://{ip}:{lan.port}/?key={token}" for ip in remote.lan_addresses()] if running else []
        return {"enabled": settings.get("remote_enabled"), "running": running, "port": lan.port,
                "urls": urls, "qr": remote.qr_svg(urls[0]) if urls else "", "error": lan.error}

    @app.get("/api/remote")
    def remote_get():
        return remote_info()

    @app.post("/api/remote")
    def remote_set(req: RemoteReq):
        if req.reset:
            settings.update({"remote_token": remote.new_token()})  # old links and phones stop working
        if req.enabled is not None:
            settings.update({"remote_enabled": req.enabled})
            if req.enabled:
                start_lan()
            else:
                lan.stop()
        return remote_info()

    # -- automatic setup ------------------------------------------------------ #

    @app.get("/api/install")
    def install_plan(quant: str = "", package: str = "", enhancer_model: str = ""):
        plan = inst.plan(quant or None, package or None, enhancer_model or None)
        plan["services"] = services.public()
        return plan

    @app.get("/api/install/state")
    def install_state():
        return inst.public() | {"services": services.public()}

    @app.post("/api/install")
    def install_start(req: InstallReq):
        try:
            return inst.start(req.components, req.quant, req.package, req.comfy_dir, req.enhancer_model)
        except installer.SetupError as exc:
            raise HTTPException(400, str(exc))

    @app.post("/api/install/cancel")
    def install_cancel():
        return {"ok": inst.cancel()}

    @app.post("/api/services/{name}/{action}")
    def service_action(name: str, action: str):
        if name == "comfy" and action == "start":
            ok = services.start_comfy()
        elif name == "comfy" and action == "restart":
            ok = services.restart_comfy()
        elif name == "comfy" and action == "stop":
            services.stop("comfy")
            ok = True
        elif name == "ollama" and action == "start":
            ok = services.start_ollama()
        else:
            raise HTTPException(404, "Unknown service action.")
        engine.forget_comfy_cache()
        return {"ok": ok, "services": services.public()}

    # -- presets ------------------------------------------------------------ #

    @app.get("/api/presets")
    def list_presets():
        return presets.list()

    @app.post("/api/presets")
    def add_preset(req: PresetReq):
        try:
            return presets.add(req.name, req.mode, req.values)
        except ValueError as exc:
            raise HTTPException(400, str(exc))

    @app.delete("/api/presets/{preset_id}")
    def delete_preset(preset_id: str):
        if not presets.delete(preset_id):
            raise HTTPException(404, "Not found.")
        return {"ok": True}

    # -- files -------------------------------------------------------------- #

    app.mount("/media", StaticFiles(directory=config.outputs_dir()), name="media")
    app.mount("/thumbs", StaticFiles(directory=config.thumbs_dir()), name="thumbs")

    @app.get("/api/{rest:path}")
    def api_404(rest: str):
        raise HTTPException(404, "Unknown API route.")

    @app.exception_handler(UserError)
    async def user_error(_, exc: UserError):
        return JSONResponse({"detail": str(exc)}, status_code=400)

    @app.get("/")
    def index():
        app.state.ui_loaded_at = time.time()
        return FileResponse(config.STATIC_DIR / "index.html", headers={"Cache-Control": "no-cache"})

    app.mount("/static", StaticFiles(directory=config.STATIC_DIR), name="static")
    return app
