"""Paths and user settings.

Everything lives next to the executable (portable mode) in ``StudioData``:
settings, presets, the gallery index and every generated file.
"""
from __future__ import annotations

import json
import os
import sys
import threading
from pathlib import Path

FROZEN = getattr(sys, "frozen", False)

if FROZEN:
    BASE_DIR = Path(sys.executable).resolve().parent
    RESOURCE_DIR = Path(getattr(sys, "_MEIPASS", BASE_DIR)) / "app"
else:
    BASE_DIR = Path(__file__).resolve().parent.parent
    RESOURCE_DIR = Path(__file__).resolve().parent

STATIC_DIR = RESOURCE_DIR / "static"


def data_dir() -> Path:
    override = os.environ.get("EMBER_DATA_DIR")
    path = Path(override) if override else BASE_DIR / "StudioData"
    path.mkdir(parents=True, exist_ok=True)
    return path


def outputs_dir() -> Path:
    path = data_dir() / "outputs"
    path.mkdir(parents=True, exist_ok=True)
    return path


def thumbs_dir() -> Path:
    path = data_dir() / "thumbs"
    path.mkdir(parents=True, exist_ok=True)
    return path


DEFAULTS: dict = {
    # "comfyui" runs the real models; "demo" draws placeholder art so the UI
    # can be tried on any PC.
    "engine": "comfyui",
    "comfy_url": "http://127.0.0.1:8188",
    # ComfyUI folder that Ember Studio starts by itself (set by Setup, or the
    # user's own install). Empty = the user runs ComfyUI themselves.
    "comfy_dir": "",
    "comfy_autostart": True,
    "comfy_args": "",
    "ollama_autostart": True,
    # Qwen-Image-2.1 (files from chatrlabs/Qwen-Image-2.1-Uncensored-Omni-Quantized
    # and Comfy-Org/Qwen-Image-2.1). Empty = pick automatically.
    "image_model": "",
    "text_encoder": "",
    "vae": "",
    "turbo_lora": "",
    "sampler": "euler",
    "scheduler": "simple",
    # Wan 2.2 TI2V 5B for video (Qwen-Image cannot make video).
    "video_model": "",
    "video_text_encoder": "",
    "video_vae": "",
    "upscale_model": "",
    # Prompt enhancer: any local OpenAI-compatible server (Ollama, LM Studio,
    # llama.cpp, KoboldCpp ...).
    "llm_enabled": True,
    "llm_url": "http://127.0.0.1:11434/v1",
    "llm_model": "",
    "llm_api_key": "",
    "llm_temperature": 0.8,
    # Phone access over the local network (off by default).
    "remote_enabled": False,
    "remote_token": "",
}

# Settings a client may change, with their types.
EDITABLE = {k: type(v) for k, v in DEFAULTS.items()}


class Settings:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._path = data_dir() / "settings.json"
        self._values = dict(DEFAULTS)
        if self._path.exists():
            try:
                saved = json.loads(self._path.read_text("utf-8"))
                if isinstance(saved, dict):
                    self._values.update(self._clean(saved))
            except (OSError, ValueError):
                pass

    @staticmethod
    def _clean(values: dict) -> dict:
        out = {}
        for key, value in values.items():
            kind = EDITABLE.get(key)
            if kind is None:
                continue
            if kind is float and isinstance(value, (int, float)) and not isinstance(value, bool):
                out[key] = float(value)
            elif kind is bool and isinstance(value, bool):
                out[key] = value
            elif kind is str and isinstance(value, str):
                out[key] = value.strip()
        if out.get("engine") not in (None, "comfyui", "demo"):
            out.pop("engine")
        for url_key in ("comfy_url", "llm_url"):
            if url_key in out:
                out[url_key] = out[url_key].rstrip("/")
        if "llm_temperature" in out:
            out["llm_temperature"] = min(2.0, max(0.0, out["llm_temperature"]))
        return out

    def get(self, key: str):
        with self._lock:
            return self._values.get(key, DEFAULTS.get(key))

    def all(self) -> dict:
        with self._lock:
            return dict(self._values)

    def update(self, values: dict) -> dict:
        clean = self._clean(values)
        with self._lock:
            self._values.update(clean)
            tmp = self._path.with_suffix(".tmp")
            tmp.write_text(json.dumps(self._values, indent=2), "utf-8")
            os.replace(tmp, self._path)
            return dict(self._values)
