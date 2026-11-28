---
name: architectural-render-prompts
description: Writing image-generation prompts (SDXL, Flux, Stable Diffusion, ComfyUI) for architectural renders, interiors, site views and sketch-to-render. Use this whenever the user wants a render, visualisation, mood image, "make this look real", a prompt or negative prompt, or describes a building they want to see, even without saying "prompt".
---

# Prompts for architectural renders

Image models respond to concrete, visual nouns and to photography language. They don't understand plans, regulations or intent, so translate design ideas into what a camera would see.

## Order of ideas
1. Building type and main subject ("two-storey courtyard house").
2. Form and massing (roof form, cantilevers, openings, verandah).
3. Materials, named precisely: laterite, lime plaster, clay tile, teak, terrazzo, off-form concrete, rubble wall.
4. Setting and planting: frangipani, coconut palms, araliya, jak trees, a reflecting pool.
5. Light and weather: early morning or late afternoon, monsoon clouds, wet paving, deep shade.
6. Camera: eye level, 24–35mm architectural lens, corrected verticals (or aerial, interior, or detail when asked).
7. Style: architectural photography, natural colour, realistic materials.

## SDXL compared with Flux
- **SDXL:** comma-separated phrases, 40–90 words, with a real negative prompt (distorted perspective, warped lines, extra floors, blurry, oversaturated, cartoon, text, watermark).
- **Flux:** 2–4 natural sentences. Flux ignores negative prompts, so describe what you want instead of what to avoid.

## Getting buildings right
- Models invent impossible structure. Ask for "clear structural logic, visible columns supporting the roof" and "straight vertical lines".
- For accurate geometry, recommend **From sketch** (ControlNet) with a massing screenshot, rather than more words.
- For sharper detail, recommend **Enlarge and refine** at 0.30–0.40 after a good composition.
- Keep a prompt to one scene. Several buildings or views in one prompt produce muddled images.

## Example
Input: "small villa near Galle, Bawa feeling".
SDXL prompt: "single-storey tropical villa near Galle, deep clay tile roof on slender timber columns, white lime-plastered walls, open verandah to a courtyard with a frangipani tree, reflecting pool, coconut palms, late afternoon light with long soft shadows, eye-level 28mm lens, corrected verticals, architectural photography, natural colour, realistic materials".
