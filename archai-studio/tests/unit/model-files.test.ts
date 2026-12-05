import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { fluxKind } from '@shared/models'
import { ModelFiles } from '../../src/main/features/model-files'

function comfyModels() {
  const root = mkdtempSync(join(tmpdir(), 'archai-models-'))
  const put = (rel: string, bytes = 10) => {
    const p = join(root, rel)
    mkdirSync(join(p, '..'), { recursive: true })
    writeFileSync(p, Buffer.alloc(bytes))
    return p
  }
  return {
    root,
    flux: [
      put('checkpoints/flux1-schnell-fp8.safetensors', 300),
      put('diffusion_models/flux1-dev.safetensors', 200),
      put('diffusion_models/BFL/flux1-canny-dev.safetensors', 150),
      put('text_encoders/t5xxl_fp8_e4m3fn.safetensors', 100),
      put('clip/clip_l.safetensors', 20),
      put('vae/ae.safetensors', 30)
    ],
    keep: [
      put('checkpoints/sd_xl_base_1.0.safetensors'),
      put('checkpoints/juggernautXL_v9.safetensors'),
      put('controlnet/xinsir-controlnet-canny-sdxl-1.0.safetensors'),
      put('vae/sdxl_vae.safetensors'),
      put('upscale_models/RealESRGAN_x4plus.pth'),
      put('checkpoints/flux-notes.txt')
    ]
  }
}

describe('Flux removal', () => {
  it('recognises Flux models, text encoders and VAE only', () => {
    expect(fluxKind('checkpoints', 'flux1-schnell-fp8.safetensors')).toBe('model')
    expect(fluxKind('unet', 'flux1-dev-Q8_0.gguf')).toBe('model')
    // FLUX 3 Klein is kept: "Remove Flux" is for Flux.1.
    expect(fluxKind('diffusion_models', 'flux3-image-klein-nvfp4.safetensors')).toBeNull()
    expect(fluxKind('text_encoders', 'qwen3vl_4b_int8_convrot.safetensors')).toBeNull()
    expect(fluxKind('vae', 'flux2-vae.safetensors')).toBeNull()
    expect(fluxKind('text_encoders', 't5xxl_fp16.safetensors')).toBe('text-encoder')
    expect(fluxKind('vae', 'ae.safetensors')).toBe('vae')
    expect(fluxKind('checkpoints', 'sd_xl_base_1.0.safetensors')).toBeNull()
    expect(fluxKind('vae', 'sdxl_vae.safetensors')).toBeNull()
    expect(fluxKind('checkpoints', 'flux-notes.txt')).toBeNull()
  })

  it('finds every Flux file (including one subfolder deep), biggest first', () => {
    const m = comfyModels()
    const found = new ModelFiles(async () => {}).findFlux(m.root)
    expect(found.map((f) => f.path).sort()).toEqual([...m.flux].sort())
    expect(found[0]!.name).toBe('flux1-schnell-fp8.safetensors')
    expect(found.find((f) => f.name === 'flux1-canny-dev.safetensors')?.folder).toBe('diffusion_models/BFL')
  })

  it('deletes only the ticked Flux files, and never anything else', async () => {
    const m = comfyModels()
    const mf = new ModelFiles(async () => {})
    const found = mf.findFlux(m.root)
    const r = await mf.remove(found.map((f) => f.id), true)
    expect(r).toMatchObject({ removed: 6, freedBytes: 800, failed: [], toRecycleBin: false })
    for (const p of m.flux) expect(existsSync(p)).toBe(false)
    for (const p of m.keep) expect(existsSync(p)).toBe(true)
  })

  it('moves to the Recycle Bin when asked, and reports files Windows refuses', async () => {
    const m = comfyModels()
    const trashed: string[] = []
    const mf = new ModelFiles(async (p) => {
      if (p.includes('schnell')) throw new Error('too big')
      trashed.push(p)
    })
    const found = mf.findFlux(m.root)
    const r = await mf.remove(found.map((f) => f.id), false)
    expect(r.removed).toBe(5)
    expect(r.toRecycleBin).toBe(true)
    expect(r.failed[0]?.name).toBe('flux1-schnell-fp8.safetensors')
    expect(r.failed[0]?.reason).toMatch(/Delete permanently/)
    expect(trashed).toHaveLength(5)
  })

  it('refuses ids that are not from the latest search', async () => {
    const m = comfyModels()
    const mf = new ModelFiles(async () => {})
    const old = mf.findFlux(m.root)
    mf.findFlux(m.root) // a new search invalidates the old ids
    const r = await mf.remove([old[0]!.id], true)
    expect(r.removed).toBe(0)
    expect(r.failed[0]?.reason).toMatch(/Search again/)
    expect(existsSync(old[0]!.path)).toBe(true)
  })
})
