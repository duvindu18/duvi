"""Gallery index and saved presets, stored as JSON in StudioData."""
from __future__ import annotations

import io
import json
import os
import threading
import time
import uuid
from pathlib import Path

from PIL import Image

from . import config

VIDEO_EXT = {".mp4", ".webm", ".mov"}
IMAGE_EXT = {".png", ".jpg", ".jpeg", ".webp"}
THUMB_SIZE = 512


def _atomic_write(path: Path, data) -> None:
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=1), "utf-8")
    os.replace(tmp, path)


class Gallery:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._path = config.data_dir() / "gallery.json"
        self._items: list[dict] = []
        if self._path.exists():
            try:
                loaded = json.loads(self._path.read_text("utf-8"))
                if isinstance(loaded, list):
                    self._items = [i for i in loaded if isinstance(i, dict) and "id" in i]
            except (OSError, ValueError):
                self._items = []
        # Drop entries whose file was deleted by hand.
        out = config.outputs_dir()
        self._items = [i for i in self._items if (out / i.get("file", "")).is_file()]

    def _save(self) -> None:
        _atomic_write(self._path, self._items)

    def add_bytes(self, data: bytes, ext: str, meta: dict) -> dict:
        ext = ext.lower()
        if ext not in VIDEO_EXT | IMAGE_EXT:
            raise ValueError(f"unsupported file type {ext}")
        item_id = time.strftime("%Y%m%d-%H%M%S") + "-" + uuid.uuid4().hex[:6]
        name = item_id + ext
        (config.outputs_dir() / name).write_bytes(data)
        kind = "video" if ext in VIDEO_EXT else "image"
        width = height = None
        thumb = None
        try:
            with Image.open(io.BytesIO(data)) as img:
                width, height = img.size
                if getattr(img, "is_animated", False):
                    kind = "video"
                frame = img.convert("RGB")
                frame.thumbnail((THUMB_SIZE, THUMB_SIZE))
                thumb = item_id + ".webp"
                frame.save(config.thumbs_dir() / thumb, "WEBP", quality=82)
        except Exception:  # not an image (mp4) or unreadable
            pass
        item = {
            "id": item_id,
            "file": name,
            "thumb": thumb,
            "kind": kind,
            "width": width,
            "height": height,
            "created": time.time(),
            "favorite": False,
            **{k: v for k, v in meta.items() if k not in ("id", "file", "thumb", "kind")},
        }
        with self._lock:
            self._items.insert(0, item)
            self._save()
        return item

    def list(self, kind: str | None = None, favorites: bool = False, query: str = "") -> list[dict]:
        query = query.lower().strip()
        with self._lock:
            items = list(self._items)
        if kind in ("image", "video"):
            items = [i for i in items if i["kind"] == kind]
        elif kind in ("t2i", "edit", "upscale", "edited", "upload", "video"):
            items = [i for i in items if i.get("source") == kind]
        if favorites:
            items = [i for i in items if i.get("favorite")]
        if query:
            items = [i for i in items if query in (i.get("prompt") or "").lower()]
        return items

    def get(self, item_id: str) -> dict | None:
        with self._lock:
            for item in self._items:
                if item["id"] == item_id:
                    return dict(item)
        return None

    def path(self, item_id: str) -> Path | None:
        item = self.get(item_id)
        if not item:
            return None
        return config.outputs_dir() / item["file"]

    def update(self, item_id: str, values: dict) -> dict | None:
        with self._lock:
            for item in self._items:
                if item["id"] == item_id:
                    if "favorite" in values:
                        item["favorite"] = bool(values["favorite"])
                    self._save()
                    return dict(item)
        return None

    def delete(self, item_id: str) -> bool:
        with self._lock:
            for idx, item in enumerate(self._items):
                if item["id"] == item_id:
                    self._items.pop(idx)
                    self._save()
                    break
            else:
                return False
        for name, folder in ((item["file"], config.outputs_dir()), (item.get("thumb"), config.thumbs_dir())):
            if name:
                try:
                    (folder / name).unlink()
                except OSError:
                    pass
        return True


class Presets:
    MAX = 200

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._path = config.data_dir() / "presets.json"
        self._items: list[dict] = []
        if self._path.exists():
            try:
                loaded = json.loads(self._path.read_text("utf-8"))
                if isinstance(loaded, list):
                    self._items = [p for p in loaded if isinstance(p, dict) and "id" in p]
            except (OSError, ValueError):
                pass

    def list(self) -> list[dict]:
        with self._lock:
            return list(self._items)

    def add(self, name: str, mode: str, values: dict) -> dict:
        name = (name or "").strip()[:60] or "Untitled preset"
        if mode not in ("image", "video", "edit"):
            raise ValueError("mode must be image, video or edit")
        blob = json.dumps(values)
        if len(blob) > 20_000:
            raise ValueError("preset is too large")
        preset = {"id": uuid.uuid4().hex[:10], "name": name, "mode": mode,
                  "values": json.loads(blob), "created": time.time()}
        with self._lock:
            if len(self._items) >= self.MAX:
                raise ValueError(f"at most {self.MAX} presets")
            self._items.insert(0, preset)
            _atomic_write(self._path, self._items)
        return preset

    def delete(self, preset_id: str) -> bool:
        with self._lock:
            before = len(self._items)
            self._items = [p for p in self._items if p["id"] != preset_id]
            if len(self._items) == before:
                return False
            _atomic_write(self._path, self._items)
            return True
