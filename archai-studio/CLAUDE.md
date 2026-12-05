# ArchAI Studio: notes for Claude

Offline Electron desktop app for an architect (Windows 11). Read PLAN.md for the full design.
The owner is an architect, not a developer: explain decisions in plain language.

## Commands (run inside `archai-studio/`)
- `npm run dev`: app with hot reload
- `npm run lint` / `npm run typecheck` / `npm test` (Vitest) / `npm run e2e` (builds, then Playwright)
- On Linux containers: `xvfb-run -a npm run e2e`. Root needs `--no-sandbox` (handled in tests/e2e/launch.ts).
- `npm run check`: everything above in order. Must pass before every commit.
- `npm run dist:exe` / `dist:msix` / `dist`: Windows packaging (MSIX only on Windows; CI does this).

## Rules that must not be broken
- No telemetry or analytics, and no network except loopback AI services. GitHub only on an explicit click
  (purposes `github-import` / `update-check` in `src/shared/net-policy.ts`).
- Main process: all requests go through `guardedFetch` (src/main/net-guard.ts); ESLint bans `fetch`/`http` elsewhere.
- Screen (renderer): no network (CSP `connect-src 'self'`), no Node. ESLint bans fetch/WebSocket/electron imports.
- New IPC channel = add to `src/shared/channels.ts` + zod schema and type in `src/shared/ipc.ts` + handler in main.
  A unit test enforces that the schemas match the channel list.
- Downloads happen ONLY from the setup Downloads panel, on an explicit click, for ticked items (owner changed the
  original "never auto-download" rule). Every file needs a published SHA-256, or it isn't downloaded. Never replace an
  existing file. Never run skill scripts without a per-script approval (hash-bound).
- Never commit certificates or keys (.gitignore). Ask the owner before deleting user files.

## Owner decisions
- Publisher: **Seedform** (the owner's architecture studio, Colombo). Licence: **proprietary** (package.json
  "UNLICENSED", LICENSE.md). So there is no SignPath workflow: the Store MSIX is re-signed free by Microsoft, and the
  direct Setup.exe ships unsigned (SmartScreen warns other people). The self-signed script is for local sideload tests only.

## Decisions log
- M0: The app lives in `archai-studio/` because the repo root holds a separate project (Veil).
- M0: Screen served from `app://archai/` (custom privileged scheme), not file://, so CSP headers apply
  and path traversal is blocked (`resolveInside`). Node reports origin "null" for custom schemes, so
  sender checks compare protocol and host (`isAppUrl`).
- M0: TypeScript 6.0 (typescript-eslint doesn't support TS 7 yet). Electron 45, Vite 8 (rolldown), electron-vite 6.
- M0: Preload is built as a single CJS file (`index.cjs`), required for sandboxed preloads.
- M1: SQLite via better-sqlite3 13. It ships N-API prebuilds (including win32-x64) that load in both
  Node (Vitest) and Electron, so no native rebuild step is needed.
- M1: settings.json lives in userData (%APPDATA%\ArchAI Studio). The DB lives in the data folder
  (default ~/ArchAI Studio, override with ARCHAI_DATA_DIR). Changing the data folder applies on next start.
- M1: Design system: Archivo variable (wdth axis) with wide titles, graphite + paper palette, single accent
  "Lunuganga moss" #93B37E (light theme #4B763B). The bottom status strip is drawn as a drawing-sheet
  title block, and it's the only element drawn with linework. No all-caps labels, no card grids.
  Tokens live in src/renderer/src/theme/tokens.css.
- M1: Projects are archived, never deleted (unique names among active projects, case-insensitive).
- E2E tests launch the app folder ('.') so package.json supplies the name and version; dialogs are stubbed via app.evaluate.
- M2: First-run wizard (Welcome, Checks, Folders, Ready). Checks never download anything; each failure has
  plain text, an optional PowerShell command (copied via the `clipboard:writeText` IPC; renderer permissions
  stay fully denied) and an optional https link that opens in the browser on click.
- M2: GPU detection order: nvidia-smi, then ComfyUI /system_stats, then Electron getGPUInfo (vendor 0x10de).
- M2: DB opens lazily (src/main/db/store.ts), so nothing is written until setup confirms the data folder.
- M2: The title block pings Ollama /api/version and ComfyUI /system_stats every 20 s (loopback only).
- E2E: `launchApp({ dirs, seed })` writes settings.json before launch. By default it seeds firstRunComplete=true;
  pass `seed: null` on relaunches to read what the app saved.
- Theme input: the owner's **Seedform** design system (claude.ai artifact b9ae09c9-…). The owner said the current UI
  is fine, so only these were taken: square-cut 2px corners (circles only for status dots), hairlines instead of
  shadows, square-cap mitred icons, laterite (#E07A55 / #A84E33) for errors, Cloud Dancer #F0EEE9 light ground,
  and an optional "Phthalo" theme (#123524 ground, sand #D4B786 accent). Archivo stays; Seedform's fonts and logo are
  NOT used for the app (they are the studio's identity, not the product's).
- Writing style (UI copy AND model system prompts, from Seedform's voice guide): UK / Sri Lankan English (colour,
  centre, metres, programme), areas in m², numerals for all measurements, sentence case, no exclamation marks, plain
  words, short sentences. Local words (midula, pila) are fine; explain them the first time.
- M3: Chat streams Ollama /api/chat (NDJSON) through ChatService (src/main/features/chat.ts). Chunks are batched
  every 40 ms into `chat:chunk` events; `chat:done` carries the saved message. Stop aborts the request and saves the
  partial reply with meta.stopped. History is trimmed to fit num_ctx (about 3.5 chars per token, 2048 tokens kept for the reply).
  gpt-oss gets `think: "medium"`; its reasoning is stored and shown in a collapsed "Reasoning" section.
- M3: System prompt: resources/prompts/chat.md, bundled into main via `?raw`. Sri Lankan practice context, metric,
  Seedform voice, and a mandatory "check against source documents" note for regulations and structural figures.
- M3: GPU turn-taking: GpuCoordinator frees ComfyUI (/free) before chat if images last used the GPU, and unloads the
  chat model (keep_alive 0) before images (wired in M5).
- M3: Model replies are rendered with react-markdown + remark-gfm. No raw HTML, images are shown as text, and only
  https links are live (they open in the browser).
- M4: Script Studio reuses ChatService with `kind: 'script'` threads and a per-target system prompt
  (resources/prompts/scripts/_common.md + <target>.md, each with conventions and a known-good example).
  The first fenced block of the reply goes into Monaco (`extractCode`), and the rest shows as Notes.
  Saved scripts are written as UTF-8 with CRLF and recorded in the `scripts` table. The app has no code path that executes scripts.
- M4: Monaco 0.52.2 (ESM, bundled), core editor plus Python/TypeScript tokenizers and a small AutoLISP Monarch grammar.
  No language workers except the base editor worker; links, hovers and suggestions are off. Script Studio is lazy-loaded
  (startup bundle about 0.5 MB, editor chunk about 3 MB). Renderer build is minified.
- M5: Visual Studio. Templates live in resources/workflows/<id>.json (ComfyUI API format) + <id>.meta.json (name, mode,
  bindings: which node/input takes prompt, seed, checkpoint, image, …), bundled via import.meta.glob. Model file names
  are never hard-coded: pickers come from /object_info, and the last choice is stored in settings.images.
  Imported workflows go through parseApiWorkflow (rejects the editor format and explains Export (API)), then
  detectBindings, then the user confirms, then they're stored in the `workflows` table.
- M5: Job flow: upload input (/upload/image), then gpu.beforeImages() (unloads the Ollama model), then POST /prompt,
  then progress over /ws (falls back to polling /history), then /view, then PNG saved with iTXt chunks (parameters,
  archai:*), keeping ComfyUI's own prompt/workflow chunks. Files: <gallery>/<project-slug>-<id>/<date>/<date>_<time>_<seed>.png.
- M5: The screen shows images only via archai-img://gallery/<id> or archai-img://input/<token> (known files only, never a
  path from the screen). "Remove" moves the file to the Recycle Bin (shell.trashItem), never a permanent delete.
- M5: Fake ComfyUI (tests/fakes/fake-comfy.ts) uses the `ws` dev dependency for the progress websocket. The app itself
  uses Node's built-in WebSocket through guardedWebSocket.
- Flux: templates flux-text (all-in-one checkpoint), flux-split-text, flux-variation (UNETLoader + DualCLIPLoader type
  flux + VAELoader + FluxGuidance, cfg 1) and flux-sketch-canny (official Flux.1 Canny dev: Canny, then
  InstructPixToPixConditioning, guidance 30). Model bindings: checkpoint, controlnet, unet, clip1, clip2, vae; lists from
  /object_info (UNETLoader, DualCLIPLoader, VAELoader). Choices are stored per workflow in settings.images.byWorkflow, and
  `pickModel` falls back from your last choice to the template file, then the meta `prefer` regex, then the first listed.
  The prompt helper writes natural sentences for Flux (family from describeWorkflow).
- Setup downloads (src/main/features/setup.ts, catalogue in src/shared/downloads.ts): purpose `setup-download` allows
  github.com, api.github.com, release-assets/objects.githubusercontent.com, huggingface.co and *.huggingface.co / *.hf.co
  (HF serves from us.aws.cdn.hf.co). GitHub assets: size+digest from the releases API (Ollama also via sha256sum.txt).
  HF: HEAD resolve, then x-linked-size + x-linked-etag (sha256). Downloads resume from .part with Range and are renamed only
  after verification. Ollama installer: Authenticode must be Valid and signed by Ollama, then run with
  /VERYSILENT /SUPPRESSMSGBOXES /NORESTART. ComfyUI: Comfy-Org/ComfyUI ComfyUI_windows_portable_nvidia.7z, unpacked with the
  bundled 7zip-bin (asarUnpack) into <data>/Tools, then started by ComfyProcess on 127.0.0.1 only. Store build: programs not offered.
  Flux: only Comfy-Org/Flux-1-Schnell (ungated, Apache 2.0). Owner declined gated Flux dev / HF tokens.
- Verified from the cloud box (25 Nov 2026): HF sizes and checksums for SDXL base (6.94 GB), xinsir canny (2.50 GB) and
  Flux schnell fp8 (17.24 GB); a real resume and verify on HF; Ollama v0.40.18 OllamaSetup.exe (1.95 GB, sha256sum.txt) and
  ComfyUI v0.46.0 portable nvidia (2.09 GB). The GitHub releases API was blocked from the cloud box, so it's untested there.
- Node fetch in the cloud box needs NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt for real network tests.
- Removing Flux (owner request): Settings → "Models on this PC". ModelFiles (src/main/features/model-files.ts) lists
  Flux files in the ComfyUI models folder (fluxKind in src/shared/models.ts: *flux* in checkpoints/diffusion_models/unet/
  loras/controlnet, t5xxl/clip_l text encoders, ae VAE). The screen gets opaque ids only. A new search invalidates old
  ids. Recycle Bin or permanent delete, always after a confirm dialog listing every file. Afterwards
  settings.images.showFlux=false hides Flux workflows.
- Enlarge and refine: templates sdxl-refine-esrgan (UpscaleModelLoader + ImageUpscaleWithModel 4x, then ImageScaleBy
  scale/4) and sdxl-refine-basic (ImageScaleBy scale), then VAEEncode, KSampler denoise ~0.35 with the original prompt
  and seed. Mode 'refine' (not a tab). From the image detail panel, or automatically after each render
  (settings.images.autoRefine). Real-ESRGAN x4plus comes from lllyasviel/Annotators (byte-identical to the official
  GitHub v0.1.0 file, sha256 4fa0d389…), BSD-3. The SDXL text template uses CFG 5.5.
- M6 Skills (src/main/features/skills.ts): 4 bundled skills in resources/skills/*/SKILL.md (bundled via import.meta.glob raw),
  user skills in <data>/Skills/<name>/, state in skills_state, approvals in skill_script_approvals (sha256-bound).
  Import: GitHub link (api.github.com for the default branch, then codeload zip; purpose github-import, on click only), a
  folder or a zip, always into userData/quarantine/<token> first, then preview (SKILL.md + every file, scripts flagged),
  then confirm moves it into Skills. Limits: 300 files, 25 MB, SKILL.md 200 KB; symlinks skipped; paths can't escape.
  Chat/scripts: ChatService systemPrompt = pickSkills: keyword shortlist, then the local model picks 0–3 (JSON), and
  bodies are injected within 25% of num_ctx; meta.skills is shown as "Skills used". Scripts: only .py/.ps1, only from the
  Skills page dialog that shows the full code + SHA-256; refused if the file changed since viewing; 2-minute timeout.
  The model can never run scripts.
- M8 Documents (src/main/features/documents.ts): PDFs are copied to <data>/Documents/<project-slug>-<id>/, text is read
  with pdfjs-dist 4.10 legacy build (main process, no network), and pages are chunked (about 2800 chars, never across pages).
  nomic-embed-text embeddings ("search_document:" / "search_query:" prefixes) are stored as Float32 blobs in `chunks`.
  Search is cosine over the project's chunks (top 6). docs:ask sends the extracts as `augment` (not saved) with the
  resources/prompts/documents.md rules; citations are saved in meta.citations. Scanned PDFs (no text layer) are refused
  with advice. Citations open the PDF at #page=N in its own window/session (src/main/pdf-viewer.ts), which can load only that file.
- M8 exports (src/main/features/exports.ts): area schedule rows per project (area_rows table, edited in Documents → Area
  schedule) go to .xlsx via exceljs: Arial, blue input cells, #,##0.00, SUM + SUMIFS formulas (never typed totals),
  verified with the xlsx skill's recalc.py (0 errors). The project report goes to .docx via the docx library (A4, DXA
  table widths, CLEAR shading, styled Title/Heading1, bullet numbering) and to PDF through Chromium printToPDF of the
  same content as HTML, in a hidden window with scripts off (src/main/pdf-print.ts). Publisher line: Seedform.
- FLUX 3 Image Klein (Dec 2026, owner chose "free ones"): FLUX Kommunity License v1.0 allows commercial use of OUTPUTS for
  Qualifying Users (under US$5M gross annual revenue with affiliates), with output review before distribution and AI
  disclosure where law requires. Weights are gated on HF (account + licence click), so they are NOT in the Downloads
  catalogue: the owner downloads them by hand (no HF token handling in the app). Templates flux3-klein-text/-sketch/-variation:
  UNETLoader + CLIPLoader type "flux3" (Qwen3-VL 4B) + VAELoader flux2-vae, EmptyFlux2LatentImage, KSampler euler/simple,
  16 steps, cfg 1, ConditioningZeroOut negative; edits use VAEEncode + ReferenceLatent with the picture as the latent.
  Family 'flux3' (describeWorkflow), single-CLIPLoader binding = clip1 with input clip_name, picker labels from meta `labels`.
  Klein needs a full scene caption: gpt-oss is its prompt upsampler (resources/prompts/image-helper-klein*.md, adapted from
  BFL's Apache-2.0 system_prompts.json, see resources/prompts/NOTICE.md), run automatically before each Klein render unless
  you edited the prompt; text mode sends "TARGET CANVAS: W:H". This saves the 9.8 GB BFL upsampler. "Remove Flux" and
  showFlux cover Flux.1 only (fluxKind skips flux3/klein/flux2-vae/qwen3vl).
- RealVisXL V5.0 (SG161222/RealVisXL_V5.0, fp16, 6.94 GB, sha256 6a35a785…, CreativeML Open RAIL++-M, ungated) is in the
  Downloads catalogue (recommended). The SDXL templates name it as their default file, so pickModel uses it when ComfyUI
  lists it and falls back to SDXL base otherwise; a manual choice in Advanced still wins. Juggernaut XI is CC BY-NC-ND: not used.
