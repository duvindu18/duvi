"""A tiny stand-in for ComfyUI's HTTP + websocket API, for tests.

It describes the nodes Ember uses in /object_info, validates every submitted
prompt (unknown node, missing required input, value not in a model list,
dangling link), streams progress + a preview over /ws and serves a PNG or an
"mp4" result from /view.
"""
from __future__ import annotations

import asyncio
import io
import struct
import threading
import time
import uuid

import uvicorn
from fastapi import FastAPI, File, Form, Request, UploadFile, WebSocket
from fastapi.responses import JSONResponse, Response
from PIL import Image

MODELS = {
    "unet": ["qwen-image-2.1-step90000-Q5_K_M.gguf", "wan2.2_ti2v_5B_fp16.safetensors",
             "chatrlabs_qwen_image21_step90000_bf16.safetensors"],
    "clip": ["qwen3vl_8b_int8_convrot.safetensors", "umt5_xxl_fp8_e4m3fn_scaled.safetensors"],
    "vae": ["qwen_image_2.1_vae_bf16.safetensors", "wan2.2_vae.safetensors", "pixel_space"],
    "lora": ["chatrlabs-omni-turbo-4step-fp32.safetensors"],
    "upscale": ["4x-UltraSharp.pth"],
}


def node_defs(gguf_unet: list[str]) -> dict:
    unet = [m for m in MODELS["unet"] if not m.endswith(".gguf")]
    S, I, F = ["STRING", {}], ["INT", {}], ["FLOAT", {}]
    return {
        "CLIPLoader": {"required": {"clip_name": [MODELS["clip"]], "type": [["qwen_image", "wan", "sd3"]]},
                       "optional": {"device": [["default", "cpu"]]}},
        "VAELoader": {"required": {"vae_name": [MODELS["vae"]]}},
        "UNETLoader": {"required": {"unet_name": [unet], "weight_dtype": [["default", "fp8_e4m3fn"]]}},
        "UnetLoaderGGUF": {"required": {"unet_name": [gguf_unet]}},
        # Names are deliberately not the ones Ember would guess: they must be
        # resolved from this description, by position.
        "TextEncodeQwenImage21": {
            "required": {"clip": ["CLIP"], "text": ["STRING", {"multiline": True}],
                         "negative_text": ["STRING", {"multiline": True}],
                         "ref_max_side": ["INT", {"default": 1024}]},
            "optional": {"vae": ["VAE"], "images": ["COMFY_AUTOGROW_V3", {}]},
            "_order": {"required": ["clip", "text", "negative_text", "ref_max_side"], "optional": ["vae", "images"]},
        },
        "QwenImage21Cache": {"required": {"model": ["MODEL"], "cache_mode": [["auto", "off"]],
                                          "cache_device": [["default", "cpu"]]}},
        "LoraLoaderBypassModelOnly": {"required": {"model": ["MODEL"], "lora_file": [MODELS["lora"]],
                                                   "strength_model": F}},
        "ModelSamplingFlux": {"required": {"model": ["MODEL"], "max_shift": F, "base_shift": F, "width": I, "height": I}},
        "EmptyLatentImage": {"required": {"width": I, "height": I, "batch_size": I}},
        "KSampler": {"required": {"model": ["MODEL"], "seed": ["INT", {"control_after_generate": True}],
                                  "steps": I, "cfg": F, "sampler_name": [["euler", "er_sde", "uni_pc"]],
                                  "scheduler": [["simple", "beta"]], "positive": ["CONDITIONING"],
                                  "negative": ["CONDITIONING"], "latent_image": ["LATENT"], "denoise": F}},
        "VAEDecode": {"required": {"samples": ["LATENT"], "vae": ["VAE"]}},
        "SaveImage": {"required": {"images": ["IMAGE"], "filename_prefix": S}},
        "LoadImage": {"required": {"image": [["placeholder.png"], {"image_upload": True}]}},
        "JoinImageWithAlpha": {"required": {"image": ["IMAGE"], "alpha": ["MASK"]}},
        "Wan22ImageToVideoLatent": {"required": {"vae": ["VAE"], "width": I, "height": I, "length": I, "batch_size": I},
                                    "optional": {"start_image": ["IMAGE"]}},
        "ModelSamplingSD3": {"required": {"model": ["MODEL"], "shift": F}},
        "CLIPTextEncode": {"required": {"text": S, "clip": ["CLIP"]}},
        "CreateVideo": {"required": {"images": ["IMAGE"], "fps": F}, "optional": {"audio": ["AUDIO"]}},
        "SaveVideo": {"required": {"video": ["VIDEO"], "filename_prefix": S, "format": [["auto", "mp4"]], "codec": [["auto", "h264"]]}},
        "UpscaleModelLoader": {"required": {"model_name": [MODELS["upscale"]]}},
        "ImageUpscaleWithModel": {"required": {"upscale_model": ["UPSCALE_MODEL"], "image": ["IMAGE"]}},
        "ImageScaleBy": {"required": {"image": ["IMAGE"], "upscale_method": [["lanczos", "bicubic"]], "scale_by": F}},
    }


class FakeComfy:
    def __init__(self, *, missing: set[str] | None = None, fail_node: str | None = None,
                 fail_message: str = "CUDA out of memory.") -> None:
        self.missing = missing or set()
        self.fail_node = fail_node
        self.fail_message = fail_message
        self.prompts: list[dict] = []
        self.uploads: dict[str, bytes] = {}
        self.history: dict[str, dict] = {}
        self.sockets: dict[str, WebSocket] = {}
        self.interrupted = 0
        self.defs = node_defs(["qwen-image-2.1-step90000-Q5_K_M.gguf"])
        self.app = self._make_app()
        self.port = 0
        self._server = None

    # ---- object_info ---------------------------------------------------- #
    def info(self, name: str) -> dict:
        d = self.defs[name]
        order = d.get("_order") or {k: list(d.get(k, {}).keys()) for k in ("required", "optional")}
        inputs = {k: d[k] for k in ("required", "optional") if k in d}
        if name == "LoadImage":
            inputs = {"required": {"image": [sorted(self.uploads) or ["placeholder.png"], {"image_upload": True}]}}
        return {"input": inputs, "input_order": order, "name": name, "output": []}

    def validate(self, prompt: dict) -> dict:
        errors = {}
        for nid, node in prompt.items():
            cls = node.get("class_type")
            if cls in self.missing or cls not in self.defs:
                return {"error": {"message": f"Cannot execute because node {cls} does not exist."}, "node_errors": {}}
            spec = self.info(cls)["input"]
            errs = []
            for key, definition in (spec.get("required") or {}).items():
                if key not in node["inputs"]:
                    errs.append({"message": "Required input is missing", "details": key})
                    continue
                value = node["inputs"][key]
                if isinstance(definition[0], list) and value not in definition[0]:
                    errs.append({"message": "Value not in list", "details": f"{key}: '{value}' not in list"})
            for key, value in node["inputs"].items():
                if isinstance(value, list) and len(value) == 2 and isinstance(value[0], str):
                    if value[0] not in prompt:
                        errs.append({"message": "Bad link", "details": f"{key} -> {value[0]}"})
            known = set((spec.get("required") or {})) | set((spec.get("optional") or {}))
            for key in node["inputs"]:
                base = key.split(".")[0]
                if base not in known:
                    errs.append({"message": "Unknown input", "details": key})
            if errs:
                errors[nid] = {"errors": errs, "class_type": cls}
        if errors:
            return {"error": {"message": "Prompt outputs failed validation"}, "node_errors": errors}
        return {}

    # ---- app ------------------------------------------------------------ #
    def _make_app(self) -> FastAPI:
        app = FastAPI()

        @app.get("/system_stats")
        def stats():
            return {"system": {"comfyui_version": "0.39.0"},
                    "devices": [{"name": "cuda:0 NVIDIA GeForce RTX 4070 : cudaMallocAsync",
                                 "vram_total": 12 * 2**30, "vram_free": 10 * 2**30}]}

        @app.get("/object_info/{name}")
        def object_info(name: str):
            if name in self.missing or name not in self.defs:
                return {}
            return {name: self.info(name)}

        @app.post("/upload/image")
        async def upload(image: UploadFile = File(...), overwrite: str = Form("false"), type: str = Form("input")):
            data = await image.read()
            Image.open(io.BytesIO(data)).verify()
            self.uploads[image.filename] = data
            return {"name": image.filename, "subfolder": "", "type": "input"}

        @app.post("/prompt")
        async def queue(request: Request):
            body = await request.json()
            problem = self.validate(body["prompt"])
            if problem:
                return JSONResponse(problem, status_code=400)
            pid = uuid.uuid4().hex
            self.prompts.append(body["prompt"])
            asyncio.get_running_loop().create_task(self._execute(pid, body["prompt"], body.get("client_id")))
            return {"prompt_id": pid, "number": len(self.prompts), "node_errors": {}}

        @app.get("/history/{pid}")
        def history(pid: str):
            return {pid: self.history[pid]} if pid in self.history else {}

        @app.get("/view")
        def view(filename: str, subfolder: str = "", type: str = "output"):
            if filename.endswith(".mp4"):
                return Response(b"\x00\x00\x00\x18ftypmp42fake-video", media_type="video/mp4")
            img = Image.new("RGB", (64, 48), (200, 100, 40))
            buf = io.BytesIO()
            img.save(buf, "PNG")
            return Response(buf.getvalue(), media_type="image/png")

        @app.post("/interrupt")
        def interrupt():
            self.interrupted += 1
            return {}

        @app.post("/queue")
        def queue_edit():
            return {}

        @app.websocket("/ws")
        async def ws(socket: WebSocket, clientId: str = ""):
            await socket.accept()
            self.sockets[clientId] = socket
            try:
                while True:
                    await socket.receive_text()
            except Exception:
                self.sockets.pop(clientId, None)

        return app

    async def _execute(self, pid: str, prompt: dict, client_id: str | None) -> None:
        sock = self.sockets.get(client_id or "")

        async def send(kind, data):
            if sock:
                try:
                    await sock.send_json({"type": kind, "data": {**data, "prompt_id": pid}})
                except Exception:
                    pass

        await asyncio.sleep(0.05)
        await send("execution_start", {})
        for nid in prompt:
            await send("executing", {"node": nid})
            if self.fail_node and prompt[nid]["class_type"] == self.fail_node:
                err = {"node_id": nid, "node_type": self.fail_node,
                       "exception_message": self.fail_message,
                       "exception_type": "torch.OutOfMemoryError", "prompt_id": pid}
                self.history[pid] = {"outputs": {}, "status": {"status_str": "error", "completed": False,
                                                               "messages": [["execution_error", err]]}}
                await send("execution_error", err)
                return
        for step in range(1, 4):
            await send("progress", {"value": step, "max": 3, "node": "14"})
            if sock and step == 2:
                buf = io.BytesIO()
                Image.new("RGB", (16, 16), (90, 90, 90)).save(buf, "JPEG")
                await sock.send_bytes(struct.pack(">II", 1, 1) + buf.getvalue())
            await asyncio.sleep(0.02)
        outputs = {}
        for nid, node in prompt.items():
            if node["class_type"] == "SaveImage":
                outputs[nid] = {"images": [{"filename": f"ComfyUI_{pid[:6]}_00001_.png", "subfolder": "ember", "type": "output"}]}
            if node["class_type"] == "SaveVideo":
                outputs[nid] = {"images": [{"filename": f"video_{pid[:6]}.mp4", "subfolder": "ember", "type": "output"}],
                                "animated": [True]}
        self.history[pid] = {"outputs": outputs, "status": {"status_str": "success", "completed": True, "messages": []}}
        await send("executing", {"node": None})

    # ---- lifecycle ------------------------------------------------------- #
    def start(self) -> "FakeComfy":
        import socket
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            self.port = s.getsockname()[1]
        config = uvicorn.Config(self.app, host="127.0.0.1", port=self.port, log_level="error")
        self._server = uvicorn.Server(config)
        threading.Thread(target=self._server.run, daemon=True).start()
        for _ in range(100):
            if self._server.started:
                break
            time.sleep(0.05)
        return self

    def stop(self) -> None:
        if self._server:
            self._server.should_exit = True

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.port}"


if __name__ == "__main__":  # used as a stand-in ComfyUI main.py by the setup tests
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8188)
    ap.add_argument("--listen", default="127.0.0.1")
    args, _unknown = ap.parse_known_args()
    uvicorn.run(FakeComfy().app, host=args.listen, port=args.port, log_level="error")
