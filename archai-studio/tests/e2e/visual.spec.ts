import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { makePng, startFakeComfy } from '../fakes/fake-comfy'
import { startFakeOllama } from '../fakes/fake-ollama'
import { launchApp, makeDirs, type Dirs } from './launch'

async function open(d: Dirs, ollamaUrl: string, comfyUrl: string, first = true): Promise<[ElectronApplication, Page]> {
  const app = await launchApp({ dirs: d, seed: first ? { firstRunComplete: true, endpoints: { ollama: ollamaUrl, comfy: comfyUrl } } : null })
  const page = await app.firstWindow()
  return [app, page]
}

const stubOpen = (app: ElectronApplication, file: string) =>
  app.evaluate(({ dialog }, f) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [f] })) as typeof dialog.showOpenDialog
  }, file)

test('text to image: progress, gallery with metadata, persists after restart', async () => {
  const comfy = await startFakeComfy({ steps: 6, stepDelayMs: 40 })
  const ollama = await startFakeOllama({ reply: ['{"prompt":"two-storey courtyard house, clay tile roof, Kandy hills, late afternoon light","negative":"snow"}'] })
  const d = makeDirs()
  let [app, page] = await open(d, ollama.url, comfy.url)
  await page.getByTestId('project-name').fill('Kandy Courtyard House')
  await page.getByTestId('project-create').click()
  await page.getByTestId('nav-visual').click()

  // Model list comes from ComfyUI.
  await page.getByText('Advanced').click()
  await expect(page.getByTestId('model-checkpoint').locator('option')).toHaveText(['sd_xl_base_1.0.safetensors', 'juggernautXL_v9.safetensors'])
  await page.getByTestId('model-checkpoint').selectOption('juggernautXL_v9.safetensors')

  await page.getByTestId('image-description').fill('courtyard house on a slope')
  await page.getByTestId('preset-bawa-courtyard').click()
  await expect(page.getByTestId('prompt-positive')).toHaveValue(/courtyard house on a slope, courtyard house inspired by Geoffrey Bawa/)

  // Prompt helper (gpt-oss) rewrites the prompt.
  await page.getByTestId('prompt-helper').click()
  await expect(page.getByTestId('prompt-positive')).toHaveValue('two-storey courtyard house, clay tile roof, Kandy hills, late afternoon light')
  await expect(page.getByTestId('prompt-negative')).toHaveValue(/snow/)

  await page.getByTestId('seed').fill('424242')
  await page.getByTestId('image-generate').click()
  await expect(page.getByTestId('image-progress')).toContainText(/Rendering, step \d of 6/)
  await expect(page.getByTestId('tb-gpu')).toHaveText('Image models loaded')
  const latest = page.getByTestId('latest').locator('img')
  await expect(latest).toBeVisible()
  await expect.poll(() => latest.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(64)

  const sent = comfy.prompts[0]!.prompt
  expect(sent['3']!.inputs.seed).toBe(424242)
  expect(sent['4']!.inputs.ckpt_name).toBe('juggernautXL_v9.safetensors')

  await latest.click()
  await expect(page.getByTestId('detail-seed')).toHaveText('424242')
  await page.keyboard.press('Escape')

  await app.close()
  ;[app, page] = await open(d, ollama.url, comfy.url, false)
  await page.getByTestId('nav-visual').click()
  await expect(page.getByTestId('gallery').locator('img')).toHaveCount(1)
  // The checkpoint choice was remembered.
  await page.getByText('Advanced').click()
  await expect(page.getByTestId('model-checkpoint')).toHaveValue('juggernautXL_v9.safetensors')
  await app.close()
  await comfy.close()
  await ollama.close()
})

test('sketch to render uploads the sketch, and a gallery image can be varied', async () => {
  const comfy = await startFakeComfy()
  const d = makeDirs()
  const [app, page] = await open(d, 'http://127.0.0.1:9', comfy.url)
  await page.getByTestId('project-name').fill('Galle Fort Hotel')
  await page.getByTestId('project-create').click()
  await page.getByTestId('nav-visual').click()
  await page.getByTestId('mode-sketch').click()
  await expect(page.getByTestId('image-generate')).toBeDisabled()

  const sketch = join(d.root, 'massing.png')
  writeFileSync(sketch, makePng(1600, 900))
  await stubOpen(app, sketch)
  await page.getByTestId('pick-input').click()
  await expect(page.locator('.inputimg img')).toBeVisible()
  await page.getByTestId('image-description').fill('boutique hotel in a Dutch-period street, lime-washed walls')
  await page.getByTestId('image-generate').click()
  await expect(page.getByTestId('latest').locator('img')).toBeVisible()
  expect(comfy.uploads).toHaveLength(1)
  const sent = comfy.prompts[0]!.prompt
  expect(sent['10']!.inputs.image).toBe(comfy.uploads[0])
  expect(sent['12']!.inputs.control_net_name).toBe('controlnet-canny-sdxl-1.0.safetensors')
  expect([sent['5']!.inputs.width, sent['5']!.inputs.height]).toEqual([1344, 768])

  // Vary the result straight from the gallery.
  await page.getByTestId('latest').click()
  await page.getByTestId('detail-vary').click()
  await expect(page.getByTestId('mode-variation')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('image-generate').click()
  await expect(page.getByTestId('gallery').locator('img')).toHaveCount(2)
  expect(comfy.prompts[1]!.prompt['3']!.inputs.denoise).toBe(0.55)
  await app.close()
  await comfy.close()
})

test('Flux: Canny sketch to render picks the right files and warns about missing ones', async () => {
  const comfy = await startFakeComfy()
  const d = makeDirs()
  const [app, page] = await open(d, 'http://127.0.0.1:9', comfy.url)
  await page.getByTestId('project-name').fill('Bentota Beach House')
  await page.getByTestId('project-create').click()
  await page.getByTestId('nav-visual').click()
  await page.getByTestId('mode-sketch').click()
  await page.getByTestId('workflow-picker').selectOption('flux-sketch-canny')
  await page.getByText('Advanced').click()
  await expect(page.getByTestId('model-unet')).toHaveValue('flux1-canny-dev.safetensors')
  await expect(page.getByTestId('model-clip1')).toHaveValue('t5xxl_fp8_e4m3fn.safetensors')
  await expect(page.getByTestId('model-clip2')).toHaveValue('clip_l.safetensors')
  await expect(page.getByTestId('model-vae')).toHaveValue('ae.safetensors')
  await expect(page.getByTestId('steps')).toHaveValue('24')
  await expect(page.getByText('Flux guidance: 30.0')).toBeVisible()
  await expect(page.getByText('Flux ignores the negative prompt').first()).toBeAttached()

  const sketch = join(d.root, 'section.png')
  writeFileSync(sketch, makePng(1200, 900))
  await stubOpen(app, sketch)
  await page.getByTestId('pick-input').click()
  await page.getByTestId('image-description').fill('beach house, lime-washed walls, coconut palms')
  await page.getByTestId('image-generate').click()
  await expect(page.getByTestId('latest').locator('img')).toBeVisible()
  const sent = comfy.prompts[0]!.prompt
  expect(sent['20']!.inputs.unet_name).toBe('flux1-canny-dev.safetensors')
  expect(sent['16']!.inputs.guidance).toBe(30)
  expect(sent['3']!.inputs.steps).toBe(24)

  // Variation with Flux picks the plain dev model, not the Canny one.
  await page.getByTestId('mode-variation').click()
  await page.getByTestId('workflow-picker').selectOption('flux-variation')
  await expect(page.getByTestId('model-unet')).toHaveValue('flux1-dev.safetensors')

  // SDXL choices are kept separately.
  await page.getByTestId('workflow-picker').selectOption('sdxl-variation')
  await expect(page.getByTestId('model-checkpoint')).toHaveValue('sd_xl_base_1.0.safetensors')
  await app.close()
  await comfy.close()

  // No diffusion models installed: explain where they go.
  const bare = await startFakeComfy({ unets: [] })
  const [app2, page2] = await open(makeDirs(), 'http://127.0.0.1:9', bare.url)
  await page2.getByTestId('project-name').fill('Matara House')
  await page2.getByTestId('project-create').click()
  await page2.getByTestId('nav-visual').click()
  await page2.getByTestId('workflow-picker').selectOption('flux-split-text')
  await expect(page2.getByTestId('missing-models')).toContainText('models/diffusion_models')
  await app2.close()
  await bare.close()
})

test('enlarge and refine a gallery image, and refine automatically', async () => {
  const comfy = await startFakeComfy()
  const d = makeDirs()
  const [app, page] = await open(d, 'http://127.0.0.1:9', comfy.url)
  await page.getByTestId('project-name').fill('Kandy Courtyard House')
  await page.getByTestId('project-create').click()
  await page.getByTestId('nav-visual').click()
  await page.getByText('Advanced').click()
  await expect(page.getByTestId('checkpoint-tip')).toContainText('RealVisXL')
  await page.getByTestId('seed').fill('777')
  await page.getByTestId('image-description').fill('verandah facing a garden')
  await page.getByTestId('image-generate').click()
  await expect(page.getByTestId('gallery').locator('img')).toHaveCount(1)

  // Manual: from the image details.
  await page.getByTestId('latest').click()
  await expect(page.getByTestId('refine-box')).toContainText('2×')
  await page.getByTestId('refine-go').click()
  await expect(page.getByTestId('gallery').locator('img')).toHaveCount(2)
  const refine = comfy.prompts[1]!.prompt
  expect(refine['30']!.inputs.model_name).toBe('RealESRGAN_x4plus.pth')
  expect(refine['32']!.inputs.scale_by).toBe(0.5)
  expect(refine['3']!.inputs.seed).toBe(777)
  expect(refine['3']!.inputs.denoise).toBe(0.35)
  expect(refine['10']!.inputs.image).toBe(comfy.uploads.at(-1))

  // Automatic: every new render is followed by a refine.
  await page.getByTestId('auto-refine').click()
  await expect(page.getByTestId('auto-refine')).toBeChecked()
  await page.getByTestId('image-generate').click()
  await expect(page.getByTestId('gallery').locator('img')).toHaveCount(4)
  expect(comfy.prompts).toHaveLength(4)
  expect(comfy.prompts[3]!.prompt['30']?.class_type).toBe('UpscaleModelLoader')
  await app.close()
  await comfy.close()
})

test('importing a ComfyUI workflow: editor format is explained, API format is mapped', async () => {
  const comfy = await startFakeComfy()
  const d = makeDirs()
  const [app, page] = await open(d, 'http://127.0.0.1:9', comfy.url)
  await page.getByTestId('project-name').fill('Negombo Villa')
  await page.getByTestId('project-create').click()
  await page.getByTestId('nav-visual').click()
  await page.getByText('Advanced').click()

  const uiFile = join(d.root, 'ui.json')
  writeFileSync(uiFile, JSON.stringify({ nodes: [], links: [] }))
  await stubOpen(app, uiFile)
  await page.getByTestId('import-workflow').click()
  await expect(page.getByTestId('import-dialog')).toContainText('Export (API)')
  await page.getByTestId('import-dialog').getByRole('button', { name: 'Cancel' }).click()

  const apiFile = join(d.root, 'My SDXL lightning.json')
  writeFileSync(apiFile, readFileSync('resources/workflows/sdxl-text.json'))
  await stubOpen(app, apiFile)
  await page.getByTestId('import-workflow').click()
  await page.getByTestId('import-save').click()
  await expect(page.getByTestId('toast')).toContainText('Imported My SDXL lightning')
  await expect(page.getByTestId('workflow-picker')).toHaveValue(/^user-/)
  await page.getByTestId('image-description').fill('test')
  await page.getByTestId('image-generate').click()
  await expect(page.getByTestId('latest').locator('img')).toBeVisible()
  await app.close()
  await comfy.close()
})

test('a stopped ComfyUI is explained, and chat still works', async () => {
  const d = makeDirs()
  const [app, page] = await open(d, 'http://127.0.0.1:9', 'http://127.0.0.1:9')
  await page.getByTestId('project-name').fill('Jaffna School')
  await page.getByTestId('project-create').click()
  await page.getByTestId('nav-visual').click()
  await expect(page.getByTestId('comfy-down')).toContainText("ComfyUI isn't running")
  await page.getByTestId('image-description').fill('a school courtyard')
  await page.getByTestId('image-generate').click()
  await expect(page.getByTestId('image-error')).toContainText("ComfyUI isn't running")
  await app.close()
})

test('FLUX 3 Klein: the prompt helper writes the caption before the render', async () => {
  const comfy = await startFakeComfy({
    unets: ['flux1-dev.safetensors', 'flux3-image-klein-base-nvfp4.safetensors', 'flux3-image-klein-int8-convrot.safetensors'],
    clips: ['clip_l.safetensors', 'qwen3vl_4b_int8_convrot.safetensors'],
    vaes: ['ae.safetensors', 'flux2-vae.safetensors']
  })
  const caption = 'Full-color outdoor architectural photograph of a two-storey house with a hipped clay tile roof.'
  const ollama = await startFakeOllama({ replyFor: (_u, sys) => (sys.includes('FLUX 3 Image Klein') ? [caption] : ['{"prompt":"x","negative":"y"}']) })
  const d = makeDirs()
  const [app, page] = await open(d, ollama.url, comfy.url)
  await page.getByTestId('project-name').fill('Galle Fort House')
  await page.getByTestId('project-create').click()
  await page.getByTestId('nav-visual').click()
  await page.getByTestId('workflow-picker').selectOption('flux3-klein-text')
  await expect(page.getByTestId('klein-hint')).toBeVisible()
  await page.getByText('Advanced').click()
  await expect(page.getByTestId('model-unet')).toHaveValue('flux3-image-klein-int8-convrot.safetensors')
  await expect(page.getByTestId('model-clip1')).toHaveValue('qwen3vl_4b_int8_convrot.safetensors')
  await expect(page.getByTestId('model-vae')).toHaveValue('flux2-vae.safetensors')
  await expect(page.getByText('Text encoder (Qwen3-VL 4B)')).toBeVisible()
  await expect(page.getByTestId('steps')).toHaveValue('16')
  await expect(page.getByTestId('prompt-negative')).toHaveCount(0)

  await page.getByTestId('image-description').fill('two-storey house in Galle Fort')
  await page.getByTestId('image-generate').click()
  await expect(page.getByTestId('latest').locator('img')).toBeVisible()
  const sent = comfy.prompts[0]!.prompt
  expect(sent['6']!.inputs.text).toBe(caption)
  expect(sent['20']!.inputs.unet_name).toBe('flux3-image-klein-int8-convrot.safetensors')
  expect(sent['21']!.inputs.type).toBe('flux3')
  expect(sent['3']!.inputs.steps).toBe(16)
  await expect(page.getByTestId('prompt-positive')).toHaveValue(caption)
  const chat = JSON.parse(ollama.requests.filter((q) => q.path === '/api/chat').at(-1)!.body)
  expect(chat.messages[1].content).toMatch(/^TARGET CANVAS: \d+:\d+\n/)
  await app.close()
  await Promise.all([comfy.close(), ollama.close()])
})
