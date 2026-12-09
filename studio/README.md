# Ember Studio

A fully local, offline studio for **Qwen-Image-2.1** (the
`chatrlabs/Qwen-Image-2.1-Uncensored-Omni-Quantized` builds): text-to-image,
instruction-based image editing (with an optional painted mask and a second
reference image), text/image-to-video, AI and fast upscaling, a manual photo
editor, and a local prompt enhancer. One portable `EmberStudio.exe`; nothing
leaves your PC.

```
EmberStudio.exe  (Rust launcher, ~36 MB, no install)
 ├─ embedded Python engine (FastAPI) ── unpacked once to %LOCALAPPDATA%\EmberStudio\engine
 ├─ UI in a chromeless Edge window ──── http://127.0.0.1:7860 (local only)
 ├─ ComfyUI (you run it) ────────────── runs the models on your GPU
 └─ Ollama / LM Studio (optional) ───── prompt enhancer
```

## What runs where

| Feature | Runs on | Model |
| --- | --- | --- |
| Text to image | ComfyUI | Qwen-Image-2.1 Omni (GGUF / FP8 / BF16) |
| Turbo mode | ComfyUI | Omni Turbo LoRA (4 or 8 steps, CFG 1) |
| AI edit, 2nd reference | ComfyUI | Qwen-Image-2.1 (same model) |
| Masked edit | ComfyUI + Ember | Qwen edit, then blended into the original inside your mask |
| Text/image to video | ComfyUI | Wan 2.2 TI2V 5B (Qwen-Image cannot make video) |
| AI upscale | ComfyUI | any ESRGAN model (4x-UltraSharp, RealESRGAN x4plus ...) |
| Fast upscale, editor | Ember itself | none (Lanczos + sharpen, canvas editor) |
| Prompt enhancer | Ollama / LM Studio / llama.cpp | any local chat model; offline rule-based fallback |

**Demo mode** (Settings > Engine) draws placeholder art without a GPU so you can
try every screen.

## Setup (once)

1. **ComfyUI 0.39 or newer.** The portable Windows build works well. Start it
   with `run_nvidia_gpu.bat`; it listens on `http://127.0.0.1:8188`.
2. **For .gguf models**, install the *ComfyUI-GGUF* custom node
   (ComfyUI Manager, or `git clone https://github.com/city96/ComfyUI-GGUF`
   into `ComfyUI/custom_nodes`).
3. **Download the models** into `ComfyUI/models/...`:

   | File | From | Folder |
   | --- | --- | --- |
   | one of `qwen-image-2.1-step90000-Q4_K_M.gguf` / `Q5_K_M` / `Q8_0` / `FP8-comfy.safetensors` | chatrlabs/Qwen-Image-2.1-Uncensored-Omni-Quantized | `diffusion_models` |
   | `qwen3vl_8b_int8_convrot.safetensors` | Comfy-Org/Qwen-Image-2.1 (`text_encoders/`) | `text_encoders` |
   | `qwen_image_2.1_vae_bf16.safetensors` | Comfy-Org/Qwen-Image-2.1 (`vae/`) | `vae` |
   | `chatrlabs-omni-turbo-4step-fp32.safetensors` (optional, Turbo) | chatrlabs/Qwen-Image-2.1-Uncensored-Omni-Quantized | `loras` |
   | `wan2.2_ti2v_5B_fp16.safetensors` (optional, video) | Comfy-Org/Wan_2.2_ComfyUI_Repackaged | `diffusion_models` |
   | `umt5_xxl_fp8_e4m3fn_scaled.safetensors` (optional, video) | Comfy-Org/Wan_2.1_ComfyUI_repackaged | `text_encoders` |
   | `wan2.2_vae.safetensors` (optional, video) | Comfy-Org/Wan_2.2_ComfyUI_Repackaged | `vae` |
   | `4x-UltraSharp.pth` or `RealESRGAN_x4plus.pth` (optional) | any ESRGAN model | `upscale_models` |

   Which image model to choose: up to 8 GB VRAM: Q4_K_M; 8-12 GB: Q5_K_M or Q6_K;
   12-16 GB: Q8_0 or FP8; 24 GB+: BF16. When several are present, Ember picks
   by your GPU's VRAM (set one explicitly in Settings > Models).
4. **Prompt enhancer (optional).** Install Ollama and pull a chat model, for
   example an "abliterated" (uncensored) Qwen or Llama model, or load one in
   LM Studio and start its local server. Ember uses the first loaded model
   unless you name one. Without a server, an offline enhancer is used.
5. Start **EmberStudio.exe**, open **Settings > Check setup**: it lists any missing
   node or model file and says where it goes.

Everything is then offline. Ember never contacts the internet; the UI, fonts and
icons are bundled and the server only accepts requests addressed to
`127.0.0.1`/`localhost`.

## Using it

- **Image**: prompt, style (15 presets), model (Standard 20-50 steps / Turbo),
  format (8 aspect ratios, 1-4 images), image detail (= steps), negative
  prompt, seed, CFG. `Ctrl+Enter` generates; jobs queue.
- **AI prompt** toggle enhances the prompt before each run; the sparkle button
  rewrites it in place (with *Undo enhance*).
- **AI tools > AI Edit**: pick or drop an image, describe the change. Turn on
  *Only change a painted area* and paint on the preview to protect the rest.
  Results open in a before/after slider; *Continue from this result* chains edits.
- **AI tools > Upscale**: 2x or 4x, AI model or fast.
- **Video**: prompt, optional start image (animates it), 2/3/5 s, 16:9 / 9:16 / 1:1.
- **Library**: search, filter, favorites, lightbox (arrow keys), delete, import
  (drag and drop or paste images anywhere).
- **Editor**: crop (free/1:1/4:5/16:9/9:16), rotate, flip, brightness, contrast,
  saturation, warmth, hue, blur, vignette, 8 filters, undo/redo; saves a copy.
- **Collections**: saved presets (`+` next to Style) and favorites.

Files are saved in `StudioData` next to the exe (or in
`%LOCALAPPDATA%\EmberStudio\StudioData` if that folder is read-only).

Content: the model has no safety filter and neither does Ember. The prompt
enhancer keeps whatever you write but refuses to sexualize minors. The
Qwen-Image-2.1 weights are under the Qwen Research License (non-commercial
research and evaluation).

## Development

```
cd studio
pip install -r requirements.txt pytest
python -m pytest -q tests          # API + engine tests, incl. a fake ComfyUI
python launcher.py                 # run from source (opens an Edge/Chrome app window)
python build_exe.py                # build dist/EmberStudio(.exe); needs pyinstaller + Rust
cd launcher-rs && cargo test       # launcher tests
```

The ComfyUI graphs follow the official example workflows shipped in the
model repo (`ComfyUI_workflows/`). Inputs whose names ComfyUI does not
document (TextEncodeQwenImage21, QwenImage21Cache, the bypass LoRA loader)
are filled by position from ComfyUI's `/object_info`, the way the ComfyUI
front end itself exports workflows.

The Windows exe is built by `.github/workflows/studio-exe.yml` on a Windows
runner (tests, build, smoke test of the frozen engine) and uploaded as the
`EmberStudio-windows-x64` artifact.
