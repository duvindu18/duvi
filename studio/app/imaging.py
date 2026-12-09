"""Local image processing with Pillow: fast upscale, masked composite, demo art."""
from __future__ import annotations

import base64
import hashlib
import io
import math
import random

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

MAX_SIDE = 8192
MAX_PIXELS = MAX_SIDE * MAX_SIDE
Image.MAX_IMAGE_PIXELS = MAX_PIXELS


def open_image(data: bytes) -> Image.Image:
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except Exception as exc:
        raise ValueError("That file is not a readable image.") from exc
    return ImageOps.exif_transpose(img)


def to_png(img: Image.Image) -> bytes:
    buf = io.BytesIO()
    img.save(buf, "PNG", optimize=False)
    return buf.getvalue()


def decode_data_url(value: str, limit: int = 40 * 1024 * 1024) -> bytes:
    if not isinstance(value, str) or "," not in value or not value.startswith("data:"):
        raise ValueError("Expected an image data URL.")
    head, b64 = value.split(",", 1)
    if ";base64" not in head:
        raise ValueError("Expected a base64 data URL.")
    if len(b64) * 3 // 4 > limit:
        raise ValueError("Image is too large.")
    try:
        return base64.b64decode(b64, validate=False)
    except Exception as exc:
        raise ValueError("Image data is corrupt.") from exc


def fast_upscale(data: bytes, scale: int) -> bytes:
    """Lanczos resize with a light unsharp mask - no model needed."""
    img = open_image(data)
    has_alpha = img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info)
    mode = "RGBA" if has_alpha else "RGB"
    img = img.convert(mode)
    w, h = img.size
    if max(w, h) * scale > MAX_SIDE:
        raise ValueError(f"{w}x{h} at {scale}x would exceed the 8192x8192 limit.")
    big = img.resize((w * scale, h * scale), Image.LANCZOS)
    big = big.filter(ImageFilter.UnsharpMask(radius=1.6, percent=70, threshold=2))
    return to_png(big)


def composite_masked(original: bytes, edited: bytes, mask: bytes, feather: int = 12) -> bytes:
    """Keep the original outside the painted mask, the edit inside it."""
    base = open_image(original).convert("RGB")
    top = open_image(edited).convert("RGB").resize(base.size, Image.LANCZOS)
    m = open_image(mask)
    if m.mode in ("RGBA", "LA"):
        m = m.getchannel("A")
    else:
        m = m.convert("L")
    m = m.resize(base.size, Image.LANCZOS)
    if m.getextrema()[1] == 0:
        return to_png(top)  # empty mask = apply edit everywhere
    if feather:
        m = m.filter(ImageFilter.GaussianBlur(feather))
    return to_png(Image.composite(top, base, m))


# --------------------------------------------------------------------------- #
# Demo engine art

def _palette(seed_text: str) -> list[tuple[int, int, int]]:
    digest = hashlib.sha256(seed_text.encode("utf-8")).digest()
    rng = random.Random(digest)
    base_hue = rng.random()
    cols = []
    for i in range(4):
        hue = (base_hue + i * rng.uniform(0.05, 0.18)) % 1.0
        sat = rng.uniform(0.6, 0.95)
        val = rng.uniform(0.75, 1.0) if i else rng.uniform(0.12, 0.25)
        cols.append(_hsv(hue, sat, val))
    return cols


def _hsv(h, s, v):
    i = int(h * 6) % 6
    f = h * 6 - int(h * 6)
    p, q, t = v * (1 - s), v * (1 - f * s), v * (1 - (1 - f) * s)
    r, g, b = [(v, t, p), (q, v, p), (p, v, t), (p, q, v), (t, p, v), (v, p, q)][i]
    return int(r * 255), int(g * 255), int(b * 255)


def _font(size: int):
    try:
        from PIL import ImageFont
        return ImageFont.load_default(size=size)
    except Exception:  # Pillow < 10.1
        from PIL import ImageFont
        return ImageFont.load_default()


def demo_image(prompt: str, width: int, height: int, seed: int, phase: float = 0.0,
               label: str = "DEMO") -> Image.Image:
    cols = _palette(f"{prompt}|{seed}")
    rng = random.Random(seed)
    scale = 4  # draw small, upscale smoothly
    w, h = max(64, width // scale), max(64, height // scale)
    top, bottom = cols[1], cols[0]
    grad = Image.linear_gradient("L").resize((w, h))
    img = Image.composite(Image.new("RGB", (w, h), bottom), Image.new("RGB", (w, h), top), grad)
    draw = ImageDraw.Draw(img, "RGBA")
    for i in range(6):
        cx = (0.15 + 0.7 * rng.random() + 0.12 * math.sin(phase * 2 * math.pi + i)) * w
        cy = (0.15 + 0.7 * rng.random() + 0.12 * math.cos(phase * 2 * math.pi + i * 1.3)) * h
        rad = rng.uniform(0.14, 0.34) * min(w, h)
        col = cols[1 + i % 3] + (rng.randint(170, 235),)
        draw.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=col)
    img = img.filter(ImageFilter.GaussianBlur(min(w, h) / 22)).resize((width, height), Image.BICUBIC)
    noise = Image.effect_noise((width, height), 14).convert("RGB")
    img = Image.blend(img, ImageChops.multiply(img, noise.point(lambda v: 200 + v // 5)), 0.35)
    draw = ImageDraw.Draw(img, "RGBA")
    size = max(14, width // 60)
    font = _font(size)
    pad = max(14, width // 50)
    tw = draw.textlength(label, font=font)
    draw.rounded_rectangle([pad, pad, pad + tw + size * 1.4, pad + size * 2], radius=size // 2,
                           fill=(0, 0, 0, 120))
    draw.text((pad + size * 0.7, pad + size * 0.45), label, fill=(255, 255, 255, 235), font=font)
    return img


def demo_edit(source: bytes, prompt: str, seed: int) -> Image.Image:
    img = open_image(source).convert("RGB")
    tint = _palette(f"{prompt}|{seed}")[2]
    overlay = Image.new("RGB", img.size, tint)
    graded = Image.blend(ImageOps.autocontrast(img, cutoff=1), overlay, 0.22)
    draw = ImageDraw.Draw(graded, "RGBA")
    size = max(14, img.width // 60)
    font = _font(size)
    tw = draw.textlength("DEMO EDIT", font=font)
    draw.rounded_rectangle([16, 16, 16 + tw + size * 1.4, 16 + size * 2], radius=size // 2, fill=(0, 0, 0, 120))
    draw.text((16 + size * 0.7, 16 + size * 0.45), "DEMO EDIT", fill=(255, 255, 255, 235), font=font)
    return graded


def demo_video(prompt: str, width: int, height: int, seed: int, frames: int, fps: int) -> bytes:
    """Animated WebP (no ffmpeg needed)."""
    frames = max(8, min(frames, 48))
    shots = [demo_image(prompt, width, height, seed, phase=i / frames, label="DEMO VIDEO")
             for i in range(frames)]
    buf = io.BytesIO()
    shots[0].save(buf, "WEBP", save_all=True, append_images=shots[1:], duration=int(1000 / fps),
                  loop=0, quality=70)
    return buf.getvalue()
