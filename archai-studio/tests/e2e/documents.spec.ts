import { expect, test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { startFakeOllama } from '../fakes/fake-ollama'
import { makePdf } from '../fakes/make-pdf'
import { launchApp, makeDirs } from './launch'

test('documents: add a PDF, ask, get page citations, open the page', async () => {
  const ollama = await startFakeOllama({
    replyFor: (user) =>
      user.includes('Extracts from the project') ? ['The road setback is "not less than 3 metres" [UDA Regulations, p. 2].\n\n> Check this against the full, current document.'] : ['?']
  })
  const d = makeDirs()
  const pdf = join(d.root, 'UDA Regulations.pdf')
  writeFileSync(
    pdf,
    makePdf([
      'Part one. General provisions and definitions of plot, building and floor area.',
      'Setback from the road boundary shall be not less than 3 metres for residential buildings.',
      'Parking for apartments: one parking space for every dwelling unit.'
    ])
  )
  const app = await launchApp({ dirs: d, seed: { firstRunComplete: true, endpoints: { ollama: ollama.url, comfy: 'http://127.0.0.1:9' } } })
  const page = await app.firstWindow()
  await page.getByTestId('project-name').fill('Colombo Apartments')
  await page.getByTestId('project-create').click()
  await page.getByTestId('nav-documents').click()
  await expect(page.getByTestId('docs-ask')).toBeDisabled()

  await app.evaluate(({ dialog }, f) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [f] })) as typeof dialog.showOpenDialog
  }, pdf)
  await page.getByTestId('docs-add').click()
  const row = page.getByTestId('docs-files').locator('li').first()
  await expect(row).toHaveAttribute('data-status', 'ready', { timeout: 15_000 })
  await expect(row).toContainText('Ready, 3 pages')

  await page.getByTestId('docs-question').fill('What is the setback from the road for residential buildings?')
  await page.getByTestId('docs-ask').click()
  const answer = page.getByTestId('doc-answer')
  await expect(answer).toContainText('not less than 3 metres')
  await expect(answer.getByTestId('source-1')).toHaveText('[1] UDA Regulations, p. 2')

  // The model got the right extract, and the stored question is just the question.
  const req = JSON.parse(ollama.requests.filter((r) => r.path === '/api/chat').at(-1)!.body) as { messages: { role: string; content: string }[] }
  expect(req.messages[0]!.content).toContain('Answer **only** from the numbered extracts')
  expect(req.messages.at(-1)!.content).toContain('[1] UDA Regulations, p. 2')
  await expect(page.locator('.msg--user').first()).toHaveText('What is the setback from the road for residential buildings?')

  // Clicking a source opens the PDF at that page in its own window.
  const viewer = app.waitForEvent('window')
  await answer.getByTestId('source-1').click()
  const w = await viewer
  expect(w.url()).toMatch(/UDA%20Regulations\.pdf#page=2$/)
  await app.close()
  await ollama.close()
})
