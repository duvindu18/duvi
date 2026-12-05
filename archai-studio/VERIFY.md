# Checks for you on your PC

Each milestone adds a short section. Tick them off on your Windows 11 machine.

## M0: Scaffold (optional, no features yet)
1. On GitHub, open **Actions → ArchAI Studio CI** and open the latest run on branch
   `ccr-84c90378-nzfc96`. Both jobs should be green.
2. At the bottom of the run, download **ArchAI-Studio-unsigned-windows** and unzip it.
3. Run `ArchAI-Studio-Setup-0.1.0.exe`. Windows SmartScreen will warn, because it isn't signed yet:
   click *More info → Run anyway*. The installer should ask for a folder.
4. Start **ArchAI Studio** from the Start menu. You should see a dark window that
   says "ArchAI Studio" with a version line. That's all M0 does.
5. Uninstall it from *Settings → Apps*. (The "keep my data?" question comes in M7.)

## M1: Look and feel, projects, settings
Install the new Setup.exe from the latest CI run (same steps as M0).
1. On first start you see **Start a project**. Type `Kandy Residence` and click **Create project**.
   The bottom strip (the "title block") shows Project: Kandy Residence.
2. Try creating `kandy residence` again from the project menu (top left). You should get "already exists".
3. Open **Settings**, switch the theme to Light, then close and reopen the app. It should still be light.
4. Change the Ollama address to `http://192.168.1.10:11434` and press Enter. It should refuse
   (addresses on this computer only). Set it back to `http://127.0.0.1:11434`.
5. Type `32768` in Context length. You should see the 16 GB video memory warning. Set it back to `8192`.
6. Check that the folder `C:\Users\<you>\ArchAI Studio` now exists and contains `archai.db`.

## M2: First-run wizard
To see the wizard again on a PC that has already run it, delete
`%APPDATA%\ArchAI Studio\settings.json` first (or test on a fresh Windows user account).
1. **Quit Ollama** (right-click its tray icon → Quit). Start ArchAI Studio. In *Check your setup*,
   "Ollama isn't running" should be red, with a fix and an `ollama serve` command. Click **Copy**
   and paste into Notepad to check.
2. Start Ollama again and click **Check again**. Ollama and gpt-oss:20b should turn green.
3. With ComfyUI closed, it should say "ComfyUI isn't running" and note that chat still works.
   Start ComfyUI and check again.
4. Your RTX 5080 should be listed with 16 GB, plus the free space on C:.
5. In *Where to keep your work*, turn on "Keep image galleries on another drive" and pick a folder on D:.
6. Finish. The bottom strip should show Ollama and ComfyUI as Running. Quit Ollama, and within
   about 20 seconds it should change to Not running.

## M3: Chat
1. Open a project and ask: *What roof pitch should I use for clay tiles on a house in Kandy?*
   The answer should appear word by word. The first reply can take 10–30 seconds while
   gpt-oss loads into video memory. Later replies are faster.
2. The answer should use metric units, UK spelling, and end with a short "check this against the
   source documents" note.
3. Click **Reasoning** above the answer to see how the model thought it through.
4. Ask a long question, then click **Stop** part-way. The partial answer stays, marked "Stopped before the end".
5. The **Model** list should show the models from `ollama list` (embedding models hidden).
6. Close and reopen the app. The chat is in the list on the left, inside the same project.
7. Create a second project. Its chat list should be empty.
8. Quit Ollama and send a message. You should see "Ollama isn't running. Start it from the Start menu, then try again."
9. Optional: watch video memory in Task Manager → Performance → GPU. Chat should use about 13–14 GB.

## M4: Script Studio
1. Open **Script Studio**. The yellow banner should say scripts are never run by the app.
2. Pick **Dynamo Python** and ask: *List all doors with their level, width in mm and fire rating.*
   The script appears in the editor and the Notes below it.
3. Copy it into a Dynamo Python node in a **copy** of a Revit model and run it. If it fails, paste the
   red error text into **Fix this error** and click **Fix the script**.
4. Try **Explain this script** on a script of your own (paste it into the editor first).
5. Pick **AutoLISP**, generate a command, then **Save as .lsp**. Load it in AutoCAD with APPLOAD.
6. Repeat once for Grasshopper (Rhino 8 Script component, Python 3), pyRevit, Blender and Excel.
   Tell me which targets give poor results, so I can tune their prompts.

## M5: Visual Studio (needs ComfyUI with an SDXL checkpoint)
Before you start: put an SDXL checkpoint (for example `sd_xl_base_1.0.safetensors` or JuggernautXL) in
`ComfyUI\models\checkpoints`. For sketch to render, also add an SDXL Canny ControlNet
(for example `controlnet-canny-sdxl-1.0`) to `ComfyUI\models\controlnet`. Restart ComfyUI.
1. **From text:** type *Two-storey courtyard house on a sloping site in Kandy, clay tile roof, verandah facing
   the garden, late afternoon*, pick **Bawa-inspired courtyard**, then click **Generate image**. Progress shows
   "Rendering, step x of 30". The bottom strip shows GPU: Image models loaded.
2. Click **Improve with prompt helper** first, and compare the prompt it writes (open "Prompt sent to ComfyUI").
3. Open **Advanced** and check that the checkpoint list matches your ComfyUI models folder.
4. **From sketch:** choose a hand sketch photo or a SketchUp/Revit massing screenshot, describe materials and
   light, then generate. Try the "How closely to follow the sketch" slider.
5. Click a gallery image, then **Vary this image**, and generate again.
6. **Show in folder:** the PNG is in your gallery folder (on D: if you chose that). Drag it onto the ComfyUI
   window. ComfyUI should load the workflow from it, proving the metadata is inside.
7. GPU turn-taking: after rendering, ask something in Chat. The first reply takes a little longer (the model
   reloads), but nothing should run out of video memory. Watch Task Manager → Performance → GPU.
8. Quit ComfyUI and open Visual Studio. It should say "ComfyUI isn't running", and Chat still works.
9. Optional: in ComfyUI, export one of your own workflows with **Workflow → Export (API)**, then use
   **Advanced → Import a ComfyUI workflow…** to import it.

## Flux (optional)
Files (from the official Flux.1 releases, which you download yourself):
- `ComfyUI\models\diffusion_models\flux1-dev.safetensors` (or an fp8 version), and `flux1-canny-dev.safetensors` for sketches
- `ComfyUI\models\text_encoders\t5xxl_fp8_e4m3fn.safetensors` and `clip_l.safetensors`
- `ComfyUI\models\vae\ae.safetensors`
1. In Visual Studio, set **Workflow** to *Flux.1 dev text to image (separate files)*. Under **Advanced**, check that
   the diffusion model, both text encoders and the VAE are picked correctly.
2. **From sketch** with *Flux.1 Canny dev sketch to render*: try a clean line drawing. It follows lines closely.
3. **Variation** with *Flux.1 dev image variation*.
4. Expect about 30–60 seconds per image on the RTX 5080, against about 10 for SDXL. Video memory is close to full,
   so keep "Take turns on the GPU" on in Settings.
5. Switch back to an SDXL workflow. Its checkpoint choice should be unchanged.

## FLUX 3 Image Klein (optional, free for Seedform's client work)
1. Sign in at huggingface.co, open black-forest-labs/flux-3-image-klein-comfy, read the licence and click Agree.
2. From its Files tab download these 3 files (about 10.5 GB) into your ComfyUI models folder:
   - `diffusion_models/flux3-image-klein-nvfp4.safetensors` (5.3 GB; NVFP4 suits the RTX 5080) into models/diffusion_models
   - `text_encoders/qwen3vl_4b_int8_convrot.safetensors` (4.9 GB) into models/text_encoders
   - `vae/flux2-vae.safetensors` (0.3 GB) into models/vae
   You don't need the 9.8 GB prompt upsampler: gpt-oss writes the caption instead.
3. Restart ComfyUI (Settings, or close and reopen ArchAI Studio).
4. Visual Studio → Text to image → workflow "FLUX 3 Klein text to image". Advanced shows the three files.
5. Describe the image and Generate: the button reads "Writing the caption…" first, then renders. Open "Prompt sent to
   ComfyUI" to read or edit the caption.
6. From a sketch: mode Sketch → "FLUX 3 Klein sketch to render". Say what the drawing shows ("pencil perspective of a
   two-storey house with a verandah") and the materials and light you want.
7. If ComfyUI says the nvfp4 file can't load, use `flux3-image-klein-int8-convrot.safetensors` (5.8 GB) instead.
8. Before sending Klein images to clients, look them over, and label them as AI-generated where the law requires.
9. Settings → "Remove Flux" no longer lists Klein files.

## RealVisXL (photoreal SDXL)
1. Settings → Downloads → tick "RealVisXL V5.0" (6.94 GB) → Start.
2. Visual Studio → Advanced: the checkpoint now reads RealVisXL_V5.0_fp16.safetensors for every SDXL workflow (unless you
   chose another file there before).
3. Render the same description and seed with SDXL base and RealVisXL, and compare materials and faces.

## Setup downloads (Setup.exe build)
Best tried on a PC or Windows user account without Ollama and ComfyUI, or untick what you already have.
1. In setup, step 3 **Download what you need**: Ollama and ComfyUI show as Installed if they're already running.
   Flux schnell (17 GB) is unticked by default.
2. Click **Download and install**. Watch Ollama install (a short installer window may flash), then gpt-oss:20b
   download (about 14 GB, the longest step), then ComfyUI unpack and start, then SDXL and the ControlNet.
3. Turn Wi-Fi off half-way through an image model, wait for the error, turn it back on, then click Download
   again. It should resume, not start over.
4. Afterwards: Settings → ComfyUI shows the folder, with Start/Stop buttons and "Start ComfyUI when ArchAI Studio
   opens". Visual Studio should list sd_xl_base_1.0 and the xinsir ControlNet.
5. If you have your own ComfyUI, use "Choose your ComfyUI folder" so image models go into its models folder.

## M6: Skills
1. Open **Skills**. You should see four built-in skills, all on.
2. In Chat, ask *Write a design statement for a courtyard house on a sloping site in Kandy*. Under the answer you
   should see "Skills used: design-statement-writing".
3. Import a skill from GitHub: paste a link to a skill folder, for example from
   https://github.com/anthropics/skills (a folder under `skills/`), and click **Preview from GitHub**. Read the
   preview, then add it.
4. If a skill has scripts, click **Review and run…**. You'll see the whole script first. Only approve it if you
   understand it.
5. Switch a skill off and check it's no longer used in chat.

## M8: Documents
Needs `nomic-embed-text` (Settings → Downloads, or `ollama pull nomic-embed-text`).
1. Open **Documents** and add a text PDF, for example the UDA regulations. It shows "Indexing…" and then
   "Ready, N pages". A 200-page PDF takes a minute or two.
2. Ask *What is the minimum setback from the road for a residential building?* The answer should quote the
   text and cite [Document, p. N].
3. Click a source under the answer. The PDF opens at that page. Check the answer against it.
4. Add a scanned PDF (a photo-scan with no selectable text). It should say it can't be read, and why.
5. **Area schedule** tab: add a few rooms on two levels and check the totals. **Export to Excel…**, open it, change an
   area, and the level totals and grand total should update (they're formulas).
6. **Report** tab: write a short introduction, pick a few renders, then export to Word and to PDF. Open both.
