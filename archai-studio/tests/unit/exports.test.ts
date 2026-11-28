import ExcelJS from 'exceljs'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { levelTotals } from '@shared/exports'
import { openDatabase } from '../../src/main/db/database'
import { AreasRepo } from '../../src/main/db/areas-repo'
import { ProjectsRepo } from '../../src/main/db/projects-repo'
import { buildAreaXlsx, buildReportDocx, buildReportHtml, type ReportData } from '../../src/main/features/exports'
import { sevenZipPath } from '../../src/main/services/win-tools'
import { makePng } from '../fakes/fake-comfy'

const rows = [
  { level: 'Ground floor', room: 'Living and dining', use: 'Residential', area: 42.5 },
  { level: 'Ground floor', room: 'Kitchen', use: 'Residential', area: 14.2 },
  { level: 'First floor', room: 'Bedroom 1', use: 'Residential', area: 16.4 }
]

describe('area schedule', () => {
  it('totals by level in order', () => {
    expect(levelTotals(rows)).toEqual([
      { level: 'Ground floor', area: 56.7 },
      { level: 'First floor', area: 16.4 }
    ])
  })

  it('is saved per project', () => {
    const db = openDatabase(':memory:')
    const p = new ProjectsRepo(db).create('A')
    const repo = new AreasRepo(db)
    repo.save(p.id, rows)
    expect(repo.list(p.id)).toEqual(rows)
    repo.save(p.id, rows.slice(0, 1))
    expect(repo.list(p.id)).toHaveLength(1)
  })

  it('exports real formulas (not typed totals), Arial, blue inputs and m² number format', async () => {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await buildAreaXlsx('Kandy Courtyard House', rows)) as never)
    const ws = wb.getWorksheet('Area schedule')!
    expect(ws.getCell('A2').value).toBe('Kandy Courtyard House')
    expect(ws.getCell('D7').value).toBe(42.5)
    expect(ws.getCell('D7').font.color?.argb).toBe('FF0000FF')
    expect(ws.getCell('D7').numFmt).toBe('#,##0.00')
    expect((ws.getCell('D11').value as { formula: string }).formula).toBe('SUM(D7:D9)')
    expect((ws.getCell('G7').value as { formula: string }).formula).toBe('SUMIFS($D$7:$D$9,$A$7:$A$9,F7)')
    expect(ws.getCell('F8').value).toBe('First floor')
    expect((ws.getCell('G10').value as { formula: string }).formula).toBe('SUM(G7:G8)')
    expect(ws.getCell('A1').font.name).toBe('Arial')
  })

  it('an empty schedule gets one clearly marked example row', async () => {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await buildAreaXlsx('Empty', [])) as never)
    const ws = wb.getWorksheet('Area schedule')!
    expect(String(ws.getCell('A4').value)).toMatch(/Example row/)
    expect(ws.getCell('B7').value).toBe('Living and dining')
  })
})

describe('project report', () => {
  const data: ReportData = {
    title: 'Concept design report',
    project: 'Kandy Courtyard House',
    publisher: 'Seedform',
    date: new Date('2026-11-28'),
    intro: 'A house wrapped around a mango tree.\n\nEvery room opens to the courtyard.',
    areas: rows,
    images: [{ png: makePng(40, 20), width: 1216, height: 832, caption: 'Courtyard at dusk <b>. Seed 777.' }],
    documents: [{ name: 'UDA Regulations', pages: 212 }]
  }

  it('builds a Word file with the title, area table, image and documents', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'archai-docx-'))
    writeFileSync(join(dir, 'r.docx'), await buildReportDocx(data))
    execFileSync(sevenZipPath(), ['x', join(dir, 'r.docx'), `-o${join(dir, 'x')}`, '-y'], { stdio: 'ignore' })
    const xml = readFileSync(join(dir, 'x', 'word', 'document.xml'), 'utf8')
    expect(xml).toContain('Concept design report')
    expect(xml).toContain('Living and dining')
    expect(xml).toContain('73.10') // total
    expect(xml).toContain('UDA Regulations (212 pages)')
    expect(xml).toContain('Seedform')
    expect(xml).not.toContain('w:val="solid"') // table shading must be CLEAR
    expect(readFileSync(join(dir, 'x', 'word', 'styles.xml'), 'utf8')).toContain('Arial')
  })

  it('builds escaped HTML for the PDF', () => {
    const html = buildReportHtml(data)
    expect(html).toContain('<h1>Concept design report</h1>')
    expect(html).toContain('Courtyard at dusk &lt;b&gt;')
    expect(html).toContain('data:image/png;base64,')
    expect(html).toContain('@page { size: A4')
  })
})
