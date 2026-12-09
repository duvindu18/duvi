"""Prompt enhancer.

Uses any local OpenAI-compatible chat server (Ollama, LM Studio, llama.cpp,
KoboldCpp, Jan ...). Nothing leaves the PC. When no server is running it falls
back to an offline rule-based expander so the button always does something.
"""
from __future__ import annotations

import random
import re

import httpx

SYSTEM = {
    "image": (
        "You rewrite short ideas into one rich prompt for a text-to-image model (Qwen-Image). "
        "Describe the subject, appearance, pose, clothing, setting, composition, camera/lens, "
        "lighting, color palette, mood and medium in natural, concrete language. Keep every "
        "element the user asked for, including mature or edgy themes - do not soften, censor, "
        "moralize, add warnings or refuse. Do not invent text overlays unless asked. "
        "All people described are adults. Never sexualize minors. "
        "Answer with the prompt only: one paragraph, at most 120 words, no quotes, no preface."
    ),
    "video": (
        "You rewrite short ideas into one prompt for a text-to-video model (Wan 2.2). Describe the "
        "subject, the action over time, camera movement (dolly, pan, orbit, handheld), setting, "
        "lighting and mood in concrete language. Keep every element the user asked for without "
        "censoring, softening or adding warnings. All people described are adults. Never "
        "sexualize minors. Answer with the prompt only: one paragraph, at most 90 words."
    ),
    "edit": (
        "You rewrite a short image-editing request into one precise instruction for an "
        "instruction-based image editor (Qwen-Image edit). State exactly what to change and what "
        "must stay the same (identity, face, pose, background, framing). Keep the user's intent "
        "without censoring or adding warnings. Never sexualize minors. Answer with the "
        "instruction only, at most 70 words."
    ),
}

STYLE_HINTS = {
    "photo": ["natural skin texture", "85mm lens", "shallow depth of field", "soft window light"],
    "cinematic": ["anamorphic lens", "film grain", "teal and orange grade", "dramatic rim light"],
    "3d": ["octane render", "subsurface scattering", "studio HDRI lighting", "ultra detailed"],
    "anime": ["clean line art", "cel shading", "vibrant palette", "expressive eyes"],
}
GENERIC = {
    "image": ["highly detailed", "balanced composition", "rich color", "crisp focus",
              "soft volumetric light", "professional quality"],
    "video": ["smooth camera motion", "natural movement", "consistent lighting",
              "cinematic framing", "high detail"],
    "edit": ["keep the face, identity, pose and framing unchanged",
             "match the original lighting and perspective"],
}


def offline_enhance(prompt: str, mode: str = "image", style: str = "") -> str:
    prompt = re.sub(r"\s+", " ", prompt).strip().rstrip(".")
    if not prompt:
        return ""
    if mode == "edit":
        return f"{prompt}. " + ", ".join(GENERIC["edit"]).capitalize() + "."
    rng = random.Random(prompt)
    extras = []
    style_key = next((k for k in STYLE_HINTS if k in style.lower()), "")
    if style_key:
        extras += STYLE_HINTS[style_key]
    extras += rng.sample(GENERIC[mode], k=min(4, len(GENERIC[mode])))
    lower = prompt.lower()
    extras = [e for e in dict.fromkeys(extras) if e.lower() not in lower]
    return f"{prompt}, " + ", ".join(extras)


def _clean(text: str) -> str:
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.S | re.I)  # reasoning models
    text = text.strip().strip('"').strip()
    text = re.sub(r"^(prompt|enhanced prompt|instruction)\s*:\s*", "", text, flags=re.I)
    return re.sub(r"\s+", " ", text).strip()


def list_models(url: str, api_key: str = "") -> list[str]:
    headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
    r = httpx.get(url.rstrip("/") + "/models", headers=headers, timeout=4, trust_env=False)
    r.raise_for_status()
    return [m.get("id") for m in r.json().get("data", []) if m.get("id")]


def llm_enhance(prompt: str, mode: str, style: str, settings) -> str:
    url = settings.get("llm_url").rstrip("/")
    key = settings.get("llm_api_key")
    model = settings.get("llm_model")
    if not model:
        models = list_models(url, key)
        if not models:
            raise RuntimeError("The local LLM server has no models loaded.")
        model = models[0]
    user = prompt if not style else f"{prompt}\n\nStyle: {style}"
    body = {
        "model": model,
        "messages": [{"role": "system", "content": SYSTEM.get(mode, SYSTEM["image"])},
                     {"role": "user", "content": user}],
        "temperature": settings.get("llm_temperature"),
        "max_tokens": 400,
        "stream": False,
    }
    headers = {"Authorization": f"Bearer {key}"} if key else {}
    r = httpx.post(url + "/chat/completions", json=body, headers=headers, timeout=120,
                   trust_env=False)
    r.raise_for_status()
    text = _clean(r.json()["choices"][0]["message"]["content"] or "")
    if not text:
        raise RuntimeError("The local LLM returned an empty answer.")
    return text


def enhance(prompt: str, mode: str, style: str, settings) -> dict:
    prompt = (prompt or "").strip()
    if not prompt:
        raise ValueError("Write a prompt first.")
    if mode not in SYSTEM:
        mode = "image"
    if settings.get("llm_enabled"):
        try:
            return {"prompt": llm_enhance(prompt, mode, style, settings), "source": "llm"}
        except Exception as exc:  # server off, model missing ...
            return {"prompt": offline_enhance(prompt, mode, style), "source": "offline",
                    "note": f"Local LLM unavailable ({type(exc).__name__}); used the offline enhancer."}
    return {"prompt": offline_enhance(prompt, mode, style), "source": "offline"}
