import { expect, test } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { startFakeOllama } from '../fakes/fake-ollama'
import { launchApp, makeDirs } from './launch'

test('skills: built-ins, import from a folder, approve a script, and use skills in chat', async () => {
  const ollama = await startFakeOllama({
    replyFor: (user, system) =>
      system.startsWith('Choose which of these skills') ? ['{"skills": ["design-statement-writing"]}'] : [`Here is a statement for: ${user.slice(0, 20)}`]
  })
  const d = makeDirs()
  const app = await launchApp({ dirs: d, seed: { firstRunComplete: true, endpoints: { ollama: ollama.url, comfy: 'http://127.0.0.1:9' } } })
  const page = await app.firstWindow()
  await page.getByTestId('project-name').fill('Kandy Courtyard House')
  await page.getByTestId('project-create').click()

  await page.getByTestId('nav-skills').click()
  for (const n of ['architectural-render-prompts', 'design-statement-writing', 'dynamo-pyrevit-scripting', 'grasshopper-scripting']) {
    await expect(page.getByTestId(`skill-${n}`)).toContainText('Built in')
  }

  // Import from a folder: preview first, scripts flagged, nothing runs.
  const src = join(d.root, 'site-notes')
  mkdirSync(join(src, 'scripts'), { recursive: true })
  writeFileSync(join(src, 'SKILL.md'), '---\nname: site-notes\ndescription: Site visit notes, checklists and snag lists for Sri Lankan sites.\n---\n\n# Site notes\nUse checklists.')
  writeFileSync(join(src, 'scripts', 'hello.py'), 'print("hello from the skill")\n')
  await app.evaluate(({ dialog }, f) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [f] })) as typeof dialog.showOpenDialog
  }, src)
  await page.getByTestId('skill-preview-folder').click()
  await expect(page.getByTestId('skill-preview')).toContainText('site-notes')
  await expect(page.getByTestId('skill-has-scripts')).toContainText('scripts/hello.py')
  await expect(page.getByTestId('skill-files')).toContainText('SKILL.md')
  await page.getByTestId('skill-import').click()
  await expect(page.getByTestId('skill-site-notes')).toContainText('From this PC')

  // Review the script: full code and fingerprint shown before running.
  await page.getByTestId('script-site-notes-scripts/hello.py').click()
  await expect(page.getByTestId('script-code')).toHaveText('print("hello from the skill")\n')
  await page.getByTestId('script-run').click()
  await expect(page.getByTestId('script-output').or(page.getByTestId('script-error'))).toBeVisible({ timeout: 20_000 })
  await page.keyboard.press('Escape')

  // Switch one off.
  await page.getByTestId('skill-toggle-grasshopper-scripting').click()
  await expect(page.getByTestId('skill-toggle-grasshopper-scripting')).not.toBeChecked()

  // Chat: the model picks a skill; its instructions are added and the reply says which was used.
  await page.getByTestId('nav-chat').click()
  await page.getByTestId('composer').fill('Write a design statement for a courtyard house in Kandy')
  await page.getByTestId('chat-send').click()
  await expect(page.getByTestId('msg-assistant')).toContainText('Skills used: design-statement-writing.')
  const chatReq = ollama.requests.filter((r) => r.path === '/api/chat').map((r) => JSON.parse(r.body) as { messages: { content: string }[] }).at(-1)!
  expect(chatReq.messages[0]!.content).toContain('## Skill: design-statement-writing')

  // Remove the imported skill.
  await page.getByTestId('nav-skills').click()
  await page.getByTestId('skill-remove-site-notes').click()
  await page.getByTestId('skill-remove-confirm').click()
  await expect(page.getByTestId('skill-site-notes')).toHaveCount(0)
  await app.close()
  await ollama.close()
})
