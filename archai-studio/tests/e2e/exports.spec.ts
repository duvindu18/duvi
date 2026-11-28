import { expect, test } from '@playwright/test'
import ExcelJS from 'exceljs'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launchApp, makeDirs } from './launch'

test('area schedule to Excel, and project report to Word and PDF', async () => {
  const d = makeDirs()
  const app = await launchApp({ dirs: d })
  const page = await app.firstWindow()
  await page.getByTestId('project-name').fill('Kandy Courtyard House')
  await page.getByTestId('project-create').click()
  await page.getByTestId('nav-documents').click()
  await page.getByTestId('docs-tab-areas').click()

  const fill = async (i: number, level: string, room: string, area: string) => {
    const row = page.getByTestId(`area-row-${i}`)
    await row.getByLabel('Level').fill(level)
    await row.getByLabel('Room').fill(room)
    await row.getByLabel('Use').fill('Residential')
    await row.getByLabel('Area in square metres').fill(area)
  }
  await page.getByTestId('area-add').click()
  await fill(0, 'Ground floor', 'Living and dining', '42.5')
  await page.getByTestId('area-add').click()
  await fill(1, 'First floor', 'Bedroom 1', '16.4')
  await expect(page.getByTestId('area-total')).toHaveText('58.90')

  const stubSave = (f: string) =>
    app.evaluate(({ dialog }, file) => {
      dialog.showSaveDialog = (async () => ({ canceled: false, filePath: file })) as typeof dialog.showSaveDialog
    }, f)
  const xlsx = join(d.root, 'areas.xlsx')
  await stubSave(xlsx)
  await page.getByTestId('area-export').click()
  await expect(page.getByTestId('toast')).toContainText('Saved areas.xlsx')
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(xlsx)
  const ws = wb.getWorksheet('Area schedule')!
  expect(ws.getCell('B8').value).toBe('Bedroom 1')
  expect((ws.getCell('D10').value as { formula: string }).formula).toBe('SUM(D7:D8)')

  // The schedule is remembered.
  await page.getByTestId('docs-tab-ask').click()
  await page.getByTestId('docs-tab-areas').click()
  await expect(page.getByTestId('area-total')).toHaveText('58.90')

  await page.getByTestId('docs-tab-report').click()
  await page.getByTestId('report-intro').fill('A house wrapped around a mango tree.')
  const docx = join(d.root, 'report.docx')
  await stubSave(docx)
  await page.getByTestId('report-docx').click()
  await expect(page.getByTestId('toast')).toContainText('Saved report.docx')
  expect(readFileSync(docx).subarray(0, 2).toString()).toBe('PK')

  const pdf = join(d.root, 'report.pdf')
  await stubSave(pdf)
  await page.getByTestId('report-pdf').click()
  await expect(page.getByTestId('toast')).toContainText('Saved report.pdf', { timeout: 20_000 })
  expect(existsSync(pdf)).toBe(true)
  expect(readFileSync(pdf).subarray(0, 4).toString()).toBe('%PDF')
  await app.close()
})
