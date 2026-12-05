/** Model files found on this PC (for removing Flux). */
export type FluxFileKind = 'model' | 'text-encoder' | 'vae'

export interface FoundModelFile {
  /** Opaque id from the latest search; the screen never sends file paths. */
  id: string
  name: string
  /** Folder inside ComfyUI's models folder, e.g. "checkpoints". */
  folder: string
  path: string
  bytes: number
  kind: FluxFileKind
}

export interface RemoveResult {
  removed: number
  freedBytes: number
  /** Files that couldn't be removed, with the reason in plain words. */
  failed: { name: string; reason: string }[]
  /** True if files went to the Recycle Bin (space is freed when it is emptied). */
  toRecycleBin: boolean
}

const MODEL_EXT = /\.(safetensors|sft|gguf|ckpt|pt|pth|bin)$/i

/** FLUX 3 Image Klein files (kept by "Remove Flux", which is for Flux.1). */
const KLEIN = /flux-?3|klein|flux2-vae|qwen3.?vl/i

/** Which files in a ComfyUI models folder belong to Flux.1. */
export function fluxKind(folder: string, name: string): FluxFileKind | null {
  if (!MODEL_EXT.test(name) || KLEIN.test(name)) return null
  const f = folder.toLowerCase()
  if (['checkpoints', 'diffusion_models', 'unet', 'loras', 'controlnet'].includes(f) && /flux/i.test(name)) return 'model'
  if (['text_encoders', 'clip'].includes(f) && /^(t5xxl|clip_l)/i.test(name)) return 'text-encoder'
  if (f === 'vae' && (/^ae\.(safetensors|sft)$/i.test(name) || /flux/i.test(name))) return 'vae'
  return null
}

export const FLUX_FOLDERS = ['checkpoints', 'diffusion_models', 'unet', 'loras', 'controlnet', 'text_encoders', 'clip', 'vae'] as const
