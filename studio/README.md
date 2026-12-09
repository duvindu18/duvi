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

### Automatic (recommended)

Start **EmberStudio.exe** and open **Setup** (the download icon in the left rail).
It detects your GPU and free disk space, recommends a model size, and installs:

| Component | What | Size |
| --- | --- | --- |
| ComfyUI portable (NVIDIA or AMD build, latest release) + 7-Zip extractor | the local engine | 2.1 GB download |
| ComfyUI-GGUF custom node + `gguf` Python package | loads .gguf models | small |
| Qwen-Image-2.1 Omni Uncensored GGUF (Q4_K_M / Q5_K_M / Q6_K / Q8_0 / BF16) | text to image, editing | 4.5-14.2 GB |
| `qwen3vl_8b_int8_convrot.safetensors` | text encoder | 9.4 GB |
| `qwen_image_2.1_vae_bf16.safetensors` | VAE | 0.7 GB |
| `chatrlabs-omni-turbo-4step-fp32.safetensors` | Turbo LoRA (optional) | 0.7 GB |
| `4x-UltraSharp.pth` | AI upscaler (optional) | 67 MB |
| Wan 2.2 TI2V 5B + umt5 encoder + Wan VAE | video (optional, off by default) | 18 GB |
| Ollama + an abliterated (uncensored) chat model | prompt enhancer (optional) | 1.7 GB + 2-5 GB |

Model sizes by VRAM: under 10 GB Q4_K_M, 10-12 GB Q5_K_M, 12-14 GB Q6_K, 14 GB+ Q8_0.

- Downloads **resume**: Pause, close the app or lose the connection, then press
  Resume. Every model file is checked against the SHA-256 published on Hugging Face.
- Choose **My ComfyUI folder** to add the models to a ComfyUI you already have
  (any OS); the portable download is Windows only.
- When setup finishes, Ember Studio starts ComfyUI (and Ollama) in the background
  and stops them when you close it. Turn that off under Setup > Running services.
  ComfyUI's log is in `StudioData/logs/comfy.log`.
- With no supported GPU, ComfyUI is started with `--cpu` (works, but very slow).

After setup everything is offline.

### Manual

1. **ComfyUI 0.39 or newer** (the portable Windows build works well); it listens on
   `http://127.0.0.1:8188`.
2. **For .gguf models**, install the *ComfyUI-GGUF* custom node into `ComfyUI/custom_nodes`.
3. **Put the files from the table above** into `ComfyUI/models/diffusion_models`,
   `text_encoders`, `vae`, `loras` and `upscale_models`. Sources:
   chatrlabs/Qwen-Image-2.1-Uncensored-Omni-Quantized (image model, Turbo LoRA),
   Comfy-Org/Qwen-Image-2.1 (`text_encoders/`, `vae/`), Comfy-Org/Wan-2.2
   (`split_files/...`, video), Kim2091/UltraSharp (upscaler).
4. **Prompt enhancer (optional):** any local OpenAI-compatible server (Ollama,
   LM Studio, llama.cpp). Without one, an offline enhancer is used.
5. Open **Settings > Check setup**: it lists any missing node or model file.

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
