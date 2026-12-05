import { expect, test } from '@playwright/test'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { startFakeComfy } from '../fakes/fake-comfy'
import { launchApp, makeDirs } from './launch'

test('remove Flux from Settings: confirm, delete, and hide Flux workflows', async () => {
  const comfy = await startFakeComfy()
  const d = makeDirs()
  const models = join(d.root, 'ComfyUI', 'models')
  const put = (rel: string) => {
    mkdirSync(join(models, rel, '..'), { recursive: true })
    writeFileSync(join(models, rel), Buffer.alloc(2048))
    return join(models, rel)
  }
  const flux = [put('checkpoints/flux1-schnell-fp8.safetensors'), put('text_encoders/t5xxl_fp8_e4m3fn.safetensors'), put('vae/ae.safetensors')]
  const sdxl = put('checkpoints/sd_xl_base_1.0.safetensors')

  const app = await launchApp({ dirs: d, seed: { firstRunComplete: true, endpoints: { ollama: 'http://127.0.0.1:9', comfy: comfy.url }, comfy: { managedDir: null, modelsDir: models, autoStart: false } } })
  const page = await app.firstWindow()
  await page.getByTestId('project-name').fill('Kandy Courtyard House')
  await page.getByTestId('project-create').click()

  // Flux workflows are listed before.
  await page.getByTestId('nav-visual').click()
  await expect(page.getByTestId('workflow-picker').locator('option', { hasText: 'Flux' })).not.toHaveCount(0)

  await page.getByTestId('nav-settings').click()
  await page.getByTestId('flux-find').click()
  await expect(page.getByTestId('flux-files').locator('li')).toHaveCount(3)
  await expect(page.getByTestId('flux-total')).toContainText('3 of 3 ticked')

  // Cancel changes nothing.
  await page.getByTestId('flux-delete').click()
  await expect(page.getByTestId('flux-confirm')).toContainText('flux1-schnell-fp8.safetensors')
  await page.getByRole('button', { name: 'Keep them' }).click()
  for (const p of flux) expect(existsSync(p)).toBe(true)

  await page.getByTestId('flux-delete').click()
  await page.getByTestId('flux-confirm-go').click()
  await expect(page.getByTestId('toast')).toContainText('Deleted 3 files')
  for (const p of flux) expect(existsSync(p)).toBe(false)
  expect(existsSync(sdxl)).toBe(true)
  await expect(page.getByTestId('flux-none')).toBeVisible()
  await expect(page.getByTestId('show-flux')).not.toBeChecked()

  // Flux workflows are hidden now.
  await page.getByTestId('nav-visual').click()
  await expect(page.getByTestId('workflow-picker').locator('option', { hasText: 'Flux.1' })).toHaveCount(0)
  // FLUX 3 Klein is a separate model and stays.
  await expect(page.getByTestId('workflow-picker').locator('option', { hasText: 'FLUX 3 Klein' })).toHaveCount(1)
  await app.close()
  await comfy.close()
})
