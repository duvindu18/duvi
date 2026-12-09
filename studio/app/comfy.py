"""ComfyUI client and the workflows Ember Studio runs.

The Qwen-Image-2.1 graphs follow the official ComfyUI examples shipped in
chatrlabs/Qwen-Image-2.1-Uncensored-Omni-Quantized (ComfyUI_workflows/):
CLIPLoader(qwen_image) -> TextEncodeQwenImage21 -> UNETLoader -> [Turbo LoRA]
-> QwenImage21Cache -> ModelSamplingFlux -> KSampler -> VAEDecode.

Nodes whose input names are not public (TextEncodeQwenImage21,
QwenImage21Cache, LoraLoaderBypassModelOnly) are written as ordered widget
values, exactly as the example workflows store them, and mapped to input
names at run time from ComfyUI's /object_info - the same thing the ComfyUI
front end does when it exports an API workflow.
"""
from __future__ import annotations

import json
import math
import re
import struct
import threading
import time
import uuid
from dataclasses import dataclass, field
from typing import Callable

import httpx

WIDGET_TYPES = {"INT", "FLOAT", "STRING", "BOOLEAN", "COMBO"}

QWEN_NODES = ["CLIPLoader", "VAELoader", "UNETLoader", "TextEncodeQwenImage21",
              "QwenImage21Cache", "ModelSamplingFlux", "EmptyLatentImage", "KSampler",
              "VAEDecode", "SaveImage", "LoadImage", "JoinImageWithAlpha"]
VIDEO_NODES = ["Wan22ImageToVideoLatent", "ModelSamplingSD3", "CLIPTextEncode",
               "CreateVideo", "SaveVideo"]
UPSCALE_NODES = ["UpscaleModelLoader", "ImageUpscaleWithModel", "ImageScaleBy"]
OPTIONAL_NODES = {"UnetLoaderGGUF": "ComfyUI-GGUF (needed for .gguf models)",
                  "LoraLoaderBypassModelOnly": "Turbo LoRA loader (ComfyUI 0.39+)"}

ASPECTS = {
    "1:1": (1024, 1024), "3:4": (896, 1184), "4:3": (1184, 896),
    "2:3": (832, 1248), "3:2": (1248, 832), "9:16": (768, 1344),
    "16:9": (1344, 768), "4:5": (896, 1120),
}
VIDEO_SIZES = {"landscape": (1280, 704), "portrait": (704, 1280), "square": (960, 960)}
VIDEO_NEGATIVE = ("blurry, low quality, static, still image, jpeg artifacts, deformed, "
                  "extra limbs, bad hands, overexposed, subtitles, watermark")


class ComfyError(RuntimeError):
    pass


class Cancelled(RuntimeError):
    pass


def edit_size(width: int, height: int) -> tuple[int, int]:
    """Output size used by the official i2i example (about 1 megapixel)."""
    ratio = min(4.0, max(0.25, width / height))
    w = max(256, 32 * round(math.sqrt(1048576 * ratio) / 32))
    h = max(256, 32 * round(math.sqrt(1048576 / ratio) / 32))
    return int(w), int(h)


def turbo_steps(lora_name: str) -> int:
    match = re.search(r"(\d+)\s*-?step", lora_name.lower())
    return int(match.group(1)) if match else 8


def steps_for_detail(detail: int, turbo: bool, lora_name: str = "") -> int:
    if turbo:
        return turbo_steps(lora_name)
    detail = max(0, min(100, int(detail)))
    return int(round(20 + (50 - 20) * detail / 100))  # 20 .. 50, 35 at 50%


# --------------------------------------------------------------------------- #
# Graph building

@dataclass
class Graph:
    nodes: dict = field(default_factory=dict)

    def add(self, node_id: str, class_type: str, inputs: dict | None = None,
            widgets: list | None = None) -> str:
        node = {"class_type": class_type, "inputs": dict(inputs or {})}
        if widgets is not None:
            node["_widgets"] = list(widgets)
        self.nodes[node_id] = node
        return node_id


def _unet(g: Graph, node_id: str, model: str) -> str:
    if model.lower().endswith(".gguf"):
        return g.add(node_id, "UnetLoaderGGUF", {"unet_name": model})
    return g.add(node_id, "UNETLoader", {"unet_name": model, "weight_dtype": "default"})


def qwen_graph(*, prompt: str, negative: str, width: int, height: int, seed: int,
               steps: int, cfg: float, batch: int, models: dict, sampler: str = "euler",
               scheduler: str = "simple", turbo_lora: str = "", images: list[str] | None = None,
               prefix: str = "ember/t2i") -> Graph:
    """Text-to-image, or instruction edit when ``images`` (uploaded names) is given."""
    g = Graph()
    g.add("3", "CLIPLoader", {"clip_name": models["text_encoder"], "type": "qwen_image",
                              "device": "default"})
    g.add("4", "VAELoader", {"vae_name": models["vae"]})
    links: dict = {"clip": ["3", 0]}
    if images:
        links["vae"] = ["4", 0]
        for idx, name in enumerate(images[:2], start=1):
            load_id, join_id = f"{20 + idx * 2}", f"{21 + idx * 2}"
            g.add(load_id, "LoadImage", {"image": name})
            g.add(join_id, "JoinImageWithAlpha", {"image": [load_id, 0], "alpha": [load_id, 1]})
            links[f"images.image_{idx}"] = [join_id, 0]
    # Widgets in the order of the example workflow: prompt, negative, 1024.
    g.add("5", "TextEncodeQwenImage21", links, widgets=[prompt, negative or " ", 1024])
    g.add("9", "EmptyLatentImage", {"width": width, "height": height, "batch_size": batch})
    model = [_unet(g, "10", models["image_model"]), 0]
    if turbo_lora:
        g.add("11", "LoraLoaderBypassModelOnly", {"model": model}, widgets=[turbo_lora, 1.0])
        model = ["11", 0]
    g.add("12", "QwenImage21Cache", {"model": model}, widgets=["auto", "default"])
    g.add("13", "ModelSamplingFlux", {"model": ["12", 0], "max_shift": 0.6935483870967742,
                                       "base_shift": 0.5, "width": width, "height": height})
    g.add("14", "KSampler", {"model": ["13", 0], "positive": ["5", 0], "negative": ["5", 1],
                             "latent_image": ["9", 0], "seed": seed, "steps": steps,
                             "cfg": cfg, "sampler_name": sampler, "scheduler": scheduler,
                             "denoise": 1.0})
    g.add("15", "VAEDecode", {"samples": ["14", 0], "vae": ["4", 0]})
    g.add("16", "SaveImage", {"images": ["15", 0], "filename_prefix": prefix})
    return g


def video_graph(*, prompt: str, negative: str, width: int, height: int, frames: int,
                fps: int, seed: int, steps: int, cfg: float, models: dict,
                start_image: str | None = None) -> Graph:
    """Wan 2.2 TI2V 5B (ComfyUI native template)."""
    g = Graph()
    g.add("37", "UNETLoader", {"unet_name": models["video_model"], "weight_dtype": "default"})
    g.add("38", "CLIPLoader", {"clip_name": models["video_text_encoder"], "type": "wan",
                               "device": "default"})
    g.add("39", "VAELoader", {"vae_name": models["video_vae"]})
    g.add("48", "ModelSamplingSD3", {"model": ["37", 0], "shift": 8.0})
    g.add("6", "CLIPTextEncode", {"clip": ["38", 0], "text": prompt})
    g.add("7", "CLIPTextEncode", {"clip": ["38", 0], "text": negative or VIDEO_NEGATIVE})
    latent = {"vae": ["39", 0], "width": width, "height": height, "length": frames,
              "batch_size": 1}
    if start_image:
        g.add("56", "LoadImage", {"image": start_image})
        latent["start_image"] = ["56", 0]
    g.add("55", "Wan22ImageToVideoLatent", latent)
    g.add("3", "KSampler", {"model": ["48", 0], "positive": ["6", 0], "negative": ["7", 0],
                            "latent_image": ["55", 0], "seed": seed, "steps": steps, "cfg": cfg,
                            "sampler_name": "uni_pc", "scheduler": "simple", "denoise": 1.0})
    g.add("8", "VAEDecode", {"samples": ["3", 0], "vae": ["39", 0]})
    g.add("57", "CreateVideo", {"images": ["8", 0], "fps": float(fps)})
    g.add("58", "SaveVideo", {"video": ["57", 0], "filename_prefix": "ember/video",
                              "format": "auto", "codec": "auto"})
    return g


def upscale_graph(*, image: str, model: str, scale: int) -> Graph:
    native = 2 if re.search(r"(^|[^0-9])2x|x2([^0-9]|$)", model.lower()) else 4
    g = Graph()
    g.add("1", "LoadImage", {"image": image})
    g.add("2", "UpscaleModelLoader", {"model_name": model})
    g.add("3", "ImageUpscaleWithModel", {"upscale_model": ["2", 0], "image": ["1", 0]})
    out = ["3", 0]
    if scale != native:
        g.add("4", "ImageScaleBy", {"image": out, "upscale_method": "lanczos",
                                    "scale_by": round(scale / native, 4)})
        out = ["4", 0]
    g.add("5", "SaveImage", {"images": out, "filename_prefix": "ember/upscale"})
    return g


def widget_names(info: dict) -> list[tuple[str, bool]]:
    """Ordered widget input names of a node from /object_info.

    Returns (name, has_control_after_generate) pairs.
    """
    spec = info.get("input", {})
    order = info.get("input_order") or {}
    names: list[tuple[str, bool]] = []
    for section in ("required", "optional"):
        inputs = spec.get(section) or {}
        keys = order.get(section) or list(inputs.keys())
        for key in keys:
            definition = inputs.get(key)
            if not definition:
                continue
            kind = definition[0]
            opts = definition[1] if len(definition) > 1 and isinstance(definition[1], dict) else {}
            if isinstance(kind, list) or kind in WIDGET_TYPES:
                if opts.get("forceInput"):
                    continue
                names.append((key, bool(opts.get("control_after_generate"))))
    return names


def resolve_widgets(graph: Graph, object_info: Callable[[str], dict]) -> dict:
    """Turn the graph into an API prompt, naming the ordered widget values."""
    prompt = {}
    for node_id, node in graph.nodes.items():
        inputs = dict(node["inputs"])
        widgets = node.get("_widgets")
        if widgets is not None:
            info = object_info(node["class_type"])
            names = widget_names(info)
            if not names:
                raise ComfyError(f"ComfyUI did not describe the inputs of {node['class_type']}.")
            values = list(widgets)
            for name, control in names:
                if not values:
                    break
                inputs.setdefault(name, values.pop(0))
                if control and values and values[0] in ("fixed", "randomize", "increment", "decrement"):
                    values.pop(0)
        prompt[node_id] = {"class_type": node["class_type"], "inputs": inputs}
    return prompt


# --------------------------------------------------------------------------- #
# HTTP / websocket client

class ComfyClient:
    def __init__(self, base_url: str, timeout: float = 10.0) -> None:
        self.base = base_url.rstrip("/")
        self.http = httpx.Client(base_url=self.base, timeout=timeout, trust_env=False)
        self._info: dict[str, tuple[float, dict]] = {}
        self._lock = threading.Lock()

    def close(self) -> None:
        self.http.close()

    def ping(self) -> dict:
        r = self.http.get("/system_stats", timeout=httpx.Timeout(3.0, connect=0.5))
        r.raise_for_status()
        return r.json()

    def object_info(self, class_type: str) -> dict:
        with self._lock:
            hit = self._info.get(class_type)
            if hit and time.time() - hit[0] < 120:
                return hit[1]
        try:
            r = self.http.get(f"/object_info/{class_type}")
            r.raise_for_status()
            data = r.json().get(class_type) or {}
        except (httpx.HTTPError, ValueError):
            data = {}
        with self._lock:
            self._info[class_type] = (time.time(), data)
        return data

    def has_node(self, class_type: str) -> bool:
        return bool(self.object_info(class_type))

    def choices(self, class_type: str, input_name: str) -> list[str]:
        info = self.object_info(class_type)
        for section in ("required", "optional"):
            definition = (info.get("input", {}).get(section) or {}).get(input_name)
            if definition:
                if isinstance(definition[0], list):
                    return [str(x) for x in definition[0]]
                opts = definition[1] if len(definition) > 1 and isinstance(definition[1], dict) else {}
                if isinstance(opts.get("options"), list):  # COMBO v3 style
                    return [str(x) for x in opts["options"]]
        return []

    def file_choices(self, class_type: str, input_name: str) -> list[str]:
        """Model list of a loader node; if the named input does not exist, use
        the first combo input that lists model files."""
        named = self.choices(class_type, input_name)
        if named:
            return named
        info = self.object_info(class_type)
        for section in ("required", "optional"):
            for key in (info.get("input", {}).get(section) or {}):
                values = self.choices(class_type, key)
                if values and any(re.search(r"\.(safetensors|gguf|pth|pt|bin|ckpt|sft)$", v, re.I) for v in values):
                    return values
        return []

    def upload_image(self, data: bytes, filename: str) -> str:
        files = {"image": (filename, data, "image/png")}
        r = self.http.post("/upload/image", files=files, data={"overwrite": "true", "type": "input"})
        if r.status_code != 200:
            raise ComfyError(f"Upload to ComfyUI failed ({r.status_code}): {r.text[:200]}")
        body = r.json()
        name = body.get("name", filename)
        return f"{body['subfolder']}/{name}" if body.get("subfolder") else name

    def interrupt(self, prompt_id: str | None) -> None:
        try:
            if prompt_id:
                self.http.post("/queue", json={"delete": [prompt_id]})
            self.http.post("/interrupt", json={"prompt_id": prompt_id} if prompt_id else {})
        except httpx.HTTPError:
            pass

    def run(self, graph: Graph, *, on_progress: Callable[[float, str], None] | None = None,
            on_preview: Callable[[bytes], None] | None = None,
            cancelled: Callable[[], bool] = lambda: False,
            on_queued: Callable[[str], None] | None = None,
            timeout: float = 3600) -> list[tuple[bytes, str]]:
        """Queue a graph, wait for it, return [(bytes, filename)] of its outputs."""
        prompt = resolve_widgets(graph, self.object_info)
        client_id = uuid.uuid4().hex
        ws = self._open_ws(client_id)
        try:
            r = self.http.post("/prompt", json={"prompt": prompt, "client_id": client_id})
            if r.status_code != 200:
                raise ComfyError(_describe_prompt_error(r))
            prompt_id = r.json()["prompt_id"]
            if on_queued:
                on_queued(prompt_id)
            self._wait(prompt_id, ws, on_progress, on_preview, cancelled, timeout)
        finally:
            if ws is not None:
                try:
                    ws.close()
                except Exception:
                    pass
        return self._collect(prompt_id)

    # -- internals -------------------------------------------------------- #

    def _open_ws(self, client_id: str):
        try:
            from websockets.sync.client import connect
        except ImportError:
            return None
        url = re.sub(r"^http", "ws", self.base) + f"/ws?clientId={client_id}"
        for kwargs in ({"proxy": None}, {}):  # proxy= exists in websockets 15+
            try:
                return connect(url, open_timeout=3, max_size=None, **kwargs).__enter__()
            except TypeError:
                continue
            except Exception:
                return None
        return None

    def _wait(self, prompt_id, ws, on_progress, on_preview, cancelled, timeout) -> None:
        start = time.time()
        nodes_done = 0
        # With a live websocket, history is only a slow safety net; without
        # one it is how we learn the job finished.
        last_poll = start if ws is not None else 0.0
        while True:
            if cancelled():
                self.interrupt(prompt_id)
                raise Cancelled()
            if time.time() - start > timeout:
                self.interrupt(prompt_id)
                raise ComfyError("Timed out waiting for ComfyUI.")
            message = None
            if ws is not None:
                try:
                    message = ws.recv(timeout=0.5)
                except TimeoutError:
                    message = None
                except Exception:
                    ws = None  # fall back to polling
            else:
                time.sleep(0.5)
            if isinstance(message, (bytes, bytearray)):
                if on_preview and len(message) > 8 and struct.unpack(">I", message[:4])[0] == 1:
                    on_preview(bytes(message[8:]))
                continue
            if isinstance(message, str):
                try:
                    event = json.loads(message)
                except ValueError:
                    continue
                kind, data = event.get("type"), event.get("data") or {}
                if data.get("prompt_id") not in (None, prompt_id):
                    continue
                if kind == "progress" and on_progress and data.get("max"):
                    on_progress(data["value"] / data["max"], "Sampling")
                elif kind == "executing":
                    if data.get("node") is None and data.get("prompt_id") == prompt_id:
                        return
                    nodes_done += 1
                    if on_progress and nodes_done <= 3:
                        on_progress(0.0, "Loading models")
                elif kind == "execution_error":
                    raise ComfyError(_describe_exec_error(data))
                elif kind == "execution_success":
                    return
                elif kind == "execution_interrupted":
                    raise Cancelled()
            if time.time() - last_poll > (5.0 if ws is not None else 1.0):
                last_poll = time.time()
                if self._finished(prompt_id):
                    return

    def _finished(self, prompt_id: str) -> bool:
        try:
            r = self.http.get(f"/history/{prompt_id}")
            entry = r.json().get(prompt_id)
        except (httpx.HTTPError, ValueError):
            return False
        if not entry:
            return False
        status = entry.get("status") or {}
        if status.get("status_str") == "error":
            for msg in status.get("messages") or []:
                if msg and msg[0] == "execution_error":
                    raise ComfyError(_describe_exec_error(msg[1]))
            raise ComfyError("ComfyUI reported an error while running the workflow.")
        return bool(status.get("completed", True)) and bool(entry.get("outputs"))

    def _collect(self, prompt_id: str) -> list[tuple[bytes, str]]:
        entry = None
        for _ in range(20):
            r = self.http.get(f"/history/{prompt_id}")
            entry = r.json().get(prompt_id)
            if entry and entry.get("outputs"):
                break
            time.sleep(0.5)
        if not entry:
            raise ComfyError("ComfyUI finished but returned no history for the job.")
        results = []
        for node_out in entry.get("outputs", {}).values():
            for key in ("images", "gifs", "videos", "video"):
                for f in node_out.get(key) or []:
                    if not isinstance(f, dict) or not f.get("filename") or f.get("type") == "temp":
                        continue
                    params = {"filename": f["filename"], "subfolder": f.get("subfolder", ""),
                              "type": f.get("type", "output")}
                    resp = self.http.get("/view", params=params, timeout=120)
                    resp.raise_for_status()
                    results.append((resp.content, f["filename"]))
        if not results:
            raise ComfyError("The workflow ran but produced no files.")
        return results


def _describe_prompt_error(r: httpx.Response) -> str:
    try:
        body = r.json()
    except ValueError:
        return f"ComfyUI rejected the workflow ({r.status_code})."
    err = body.get("error") or {}
    parts = [err.get("message", "ComfyUI rejected the workflow")]
    for node_id, node_err in (body.get("node_errors") or {}).items():
        for e in node_err.get("errors", [])[:2]:
            detail = e.get("details") or e.get("message")
            parts.append(f"{node_err.get('class_type', node_id)}: {detail}")
    text = ". ".join(p for p in parts if p)
    if "not in list" in text or "Value not in list" in text:
        text += " (a model file is missing - open Settings > Check setup)"
    return text


def _describe_exec_error(data: dict) -> str:
    node = data.get("node_type") or data.get("node_id") or "a node"
    msg = (data.get("exception_message") or "unknown error").strip()
    if "out of memory" in msg.lower() or "OutOfMemory" in (data.get("exception_type") or ""):
        msg += " - try a smaller GGUF (Q4_K_M / Q5_K_M), Turbo mode, or a smaller size."
    return f"{node} failed: {msg}"
