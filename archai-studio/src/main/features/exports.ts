/**
 * Exports: area schedule to .xlsx (live Excel formulas), project report to .docx
 * and to HTML (printed to PDF by Chromium). Everything is built on this computer.
 */
import ExcelJS from 'exceljs'
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType
} from 'docx'
import { levelTotals, type AreaRow } from '@shared/exports'

export interface ReportImage {
  png: Buffer
  width: number
  height: number
  caption: string
}

export interface ReportData {
  title: string
  project: string
  publisher: string
  date: Date
  intro: string
  areas: AreaRow[] | null
  images: ReportImage[]
  documents: { name: string; pages: number }[] | null
}

const dateText = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
const m2 = (n: number) => n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/* ---------- area schedule (.xlsx) ---------- */

export async function buildAreaXlsx(project: string, rows: AreaRow[], date = new Date()): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'ArchAI Studio'
  wb.created = date
  const ws = wb.addWorksheet('Area schedule', { views: [{ state: 'frozen', ySplit: 6 }], pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } })
  const font = { name: 'Arial', size: 10 }
  const input = { ...font, color: { argb: 'FF0000FF' } } // blue = values you typed
  const example = rows.length === 0
  const data: AreaRow[] = example ? [{ level: 'Ground floor', room: 'Living and dining', use: 'Residential', area: 32.5 }] : rows

  ws.columns = [{ width: 18 }, { width: 30 }, { width: 18 }, { width: 14 }, { width: 3 }, { width: 18 }, { width: 14 }]
  ws.getCell('A1').value = 'Area schedule'
  ws.getCell('A1').font = { ...font, size: 14, bold: true }
  ws.getCell('A2').value = project
  ws.getCell('A2').font = { ...font, size: 11, bold: true }
  ws.getCell('A3').value = `Exported ${dateText(date)} from ArchAI Studio`
  ws.getCell('A3').font = { ...font, color: { argb: 'FF666666' } }
  ws.getCell('A4').value = example
    ? 'Example row (replace it): type levels, rooms, uses and areas in the blue cells. Totals update automatically.'
    : 'Blue cells are the values entered. Totals are formulas and update when you edit them. Check areas against measured drawings.'
  ws.getCell('A4').font = { ...font, italic: true, color: { argb: 'FF666666' } }

  const head = ['Level', 'Room', 'Use', 'Area (m²)']
  head.forEach((h, i) => {
    const c = ws.getCell(6, i + 1)
    c.value = h
    c.font = { ...font, bold: true }
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE7E7E2' } }
    c.border = { bottom: { style: 'thin' } }
  })
  const first = 7
  data.forEach((r, i) => {
    const row = first + i
    ws.getCell(row, 1).value = r.level
    ws.getCell(row, 2).value = r.room
    ws.getCell(row, 3).value = r.use
    ws.getCell(row, 4).value = r.area
    for (let c = 1; c <= 4; c++) ws.getCell(row, c).font = input
    ws.getCell(row, 4).numFmt = '#,##0.00'
  })
  const last = first + data.length - 1
  const totalRow = last + 2
  ws.getCell(totalRow, 3).value = 'Total'
  ws.getCell(totalRow, 3).font = { ...font, bold: true }
  ws.getCell(totalRow, 4).value = { formula: `SUM(D${first}:D${last})` }
  ws.getCell(totalRow, 4).font = { ...font, bold: true }
  ws.getCell(totalRow, 4).numFmt = '#,##0.00'
  ws.getCell(totalRow, 4).border = { top: { style: 'thin' } }

  // Totals by level: SUMIFS keeps them live.
  ws.getCell(6, 6).value = 'Level'
  ws.getCell(6, 7).value = 'Area (m²)'
  for (const c of [6, 7]) {
    ws.getCell(6, c).font = { ...font, bold: true }
    ws.getCell(6, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE7E7E2' } }
    ws.getCell(6, c).border = { bottom: { style: 'thin' } }
  }
  const levels = levelTotals(data).map((l) => l.level)
  levels.forEach((lv, i) => {
    const row = first + i
    ws.getCell(row, 6).value = lv
    ws.getCell(row, 6).font = font
    ws.getCell(row, 7).value = { formula: `SUMIFS($D$${first}:$D$${last},$A$${first}:$A$${last},F${row})` }
    ws.getCell(row, 7).font = font
    ws.getCell(row, 7).numFmt = '#,##0.00'
  })
  const lvTotal = first + levels.length + 1
  ws.getCell(lvTotal, 6).value = 'All levels'
  ws.getCell(lvTotal, 6).font = { ...font, bold: true }
  ws.getCell(lvTotal, 7).value = { formula: `SUM(G${first}:G${first + levels.length - 1})` }
  ws.getCell(lvTotal, 7).font = { ...font, bold: true }
  ws.getCell(lvTotal, 7).numFmt = '#,##0.00'
  ws.getCell(lvTotal, 7).border = { top: { style: 'thin' } }

  // Every other cell in Arial too.
  ws.eachRow((row) => row.eachCell((c) => (c.font = { ...font, ...c.font, name: 'Arial' })))
  return Buffer.from(await wb.xlsx.writeBuffer())
}

/* ---------- project report (.docx) ---------- */

const PAGE_W = 11906 // A4 in DXA
const MARGIN = 1440
const CONTENT_W = PAGE_W - 2 * MARGIN

function cell(text: string, w: number, opts: { bold?: boolean; head?: boolean; right?: boolean } = {}) {
  return new TableCell({
    width: { size: w, type: WidthType.DXA },
    shading: opts.head ? { type: ShadingType.CLEAR, fill: 'E7E7E2', color: 'auto' } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [new Paragraph({ alignment: opts.right ? AlignmentType.RIGHT : AlignmentType.LEFT, children: [new TextRun({ text, bold: opts.bold || opts.head })] })]
  })
}

export async function buildReportDocx(r: ReportData): Promise<Buffer> {
  const body: (Paragraph | Table)[] = []
  body.push(new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(r.title)] }))
  body.push(
    new Paragraph({
      spacing: { after: 240 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '999999', space: 6 } },
      children: [new TextRun({ text: `${r.project} · ${r.publisher} · ${dateText(r.date)}`, color: '555555' })]
    })
  )
  for (const para of r.intro.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)) {
    body.push(new Paragraph({ spacing: { after: 160 }, children: [new TextRun(para.replace(/\s*\n\s*/g, ' '))] }))
  }

  if (r.areas && r.areas.length) {
    body.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun('Area schedule')] }))
    const w = [2200, 3200, 2000, CONTENT_W - 7400]
    const rows = [
      new TableRow({ tableHeader: true, children: ['Level', 'Room', 'Use', 'Area (m²)'].map((h, i) => cell(h, w[i]!, { head: true, right: i === 3 })) }),
      ...r.areas.map((a) => new TableRow({ children: [cell(a.level, w[0]!), cell(a.room, w[1]!), cell(a.use, w[2]!), cell(m2(a.area), w[3]!, { right: true })] }))
    ]
    for (const lt of levelTotals(r.areas)) {
      rows.push(new TableRow({ children: [cell(`${lt.level} total`, w[0]!, { bold: true }), cell('', w[1]!), cell('', w[2]!), cell(m2(lt.area), w[3]!, { bold: true, right: true })] }))
    }
    const total = r.areas.reduce((n, a) => n + a.area, 0)
    rows.push(new TableRow({ children: [cell('Total', w[0]!, { head: true }), cell('', w[1]!, { head: true }), cell('', w[2]!, { head: true }), cell(m2(total), w[3]!, { head: true, right: true })] }))
    body.push(new Table({ width: { size: CONTENT_W, type: WidthType.DXA }, columnWidths: w, rows }))
    body.push(new Paragraph({ spacing: { before: 120 }, children: [new TextRun({ text: 'Areas as entered in ArchAI Studio. Check against measured drawings.', italics: true, color: '666666', size: 18 })] }))
  }

  if (r.images.length) {
    body.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun('Renders')] }))
    const maxW = 600 // px at 96 dpi, about 159mm
    for (const img of r.images) {
      const scale = Math.min(1, maxW / img.width)
      body.push(
        new Paragraph({
          keepNext: true,
          spacing: { before: 120 },
          children: [new ImageRun({ type: 'png', data: img.png, transformation: { width: Math.round(img.width * scale), height: Math.round(img.height * scale) } })]
        })
      )
      body.push(new Paragraph({ spacing: { after: 200 }, children: [new TextRun({ text: img.caption, italics: true, size: 18, color: '555555' })] }))
    }
  }

  if (r.documents && r.documents.length) {
    body.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun('Documents consulted')] }))
    for (const d of r.documents) {
      body.push(new Paragraph({ numbering: { reference: 'bullets', level: 0 }, children: [new TextRun(`${d.name} (${d.pages} page${d.pages === 1 ? '' : 's'})`)] }))
    }
  }

  const doc = new Document({
    creator: r.publisher,
    title: r.title,
    styles: {
      default: { document: { run: { font: 'Arial', size: 22 } } },
      paragraphStyles: [
        { id: 'Title', name: 'Title', basedOn: 'Normal', next: 'Normal', run: { font: 'Arial', size: 44, bold: true }, paragraph: { spacing: { before: 0, after: 120 }, keepNext: true } },
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: 'Arial', size: 30, bold: true }, paragraph: { spacing: { before: 360, after: 160 }, keepNext: true, outlineLevel: 0 } }
      ]
    },
    numbering: { config: [{ reference: 'bullets', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] }] },
    sections: [
      {
        properties: { page: { size: { width: PAGE_W, height: 16838 }, margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN } } },
        footers: {
          default: new Footer({ children: [new Paragraph({ children: [new TextRun({ text: `${r.project}. Prepared with ArchAI Studio. Check regulatory and structural figures against source documents.`, size: 16, color: '777777' })] })] })
        },
        children: body
      }
    ]
  })
  return Buffer.from(await Packer.toBuffer(doc))
}

/* ---------- project report (HTML for PDF) ---------- */

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export function buildReportHtml(r: ReportData): string {
  const parts: string[] = []
  parts.push(`<h1>${esc(r.title)}</h1><p class="meta">${esc(r.project)} · ${esc(r.publisher)} · ${esc(dateText(r.date))}</p>`)
  for (const para of r.intro.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)) parts.push(`<p>${esc(para)}</p>`)
  if (r.areas && r.areas.length) {
    const total = r.areas.reduce((n, a) => n + a.area, 0)
    parts.push(
      `<h2>Area schedule</h2><table><thead><tr><th>Level</th><th>Room</th><th>Use</th><th class="n">Area (m²)</th></tr></thead><tbody>${r.areas
        .map((a) => `<tr><td>${esc(a.level)}</td><td>${esc(a.room)}</td><td>${esc(a.use)}</td><td class="n">${m2(a.area)}</td></tr>`)
        .join('')}${levelTotals(r.areas)
        .map((l) => `<tr class="sub"><td>${esc(l.level)} total</td><td></td><td></td><td class="n">${m2(l.area)}</td></tr>`)
        .join('')}<tr class="tot"><td>Total</td><td></td><td></td><td class="n">${m2(total)}</td></tr></tbody></table><p class="note">Areas as entered in ArchAI Studio. Check against measured drawings.</p>`
    )
  }
  if (r.images.length) {
    parts.push('<h2>Renders</h2>')
    for (const img of r.images) parts.push(`<figure><img src="data:image/png;base64,${img.png.toString('base64')}" alt=""><figcaption>${esc(img.caption)}</figcaption></figure>`)
  }
  if (r.documents && r.documents.length) {
    parts.push(`<h2>Documents consulted</h2><ul>${r.documents.map((d) => `<li>${esc(d.name)} (${d.pages} page${d.pages === 1 ? '' : 's'})</li>`).join('')}</ul>`)
  }
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>${esc(r.title)}</title><style>
@page { size: A4; margin: 25mm 25mm 22mm; }
body { font-family: Arial, Helvetica, sans-serif; font-size: 11pt; line-height: 1.45; color: #1e1e1e; }
h1 { font-size: 22pt; margin: 0 0 4pt; }
h2 { font-size: 15pt; margin: 20pt 0 8pt; break-after: avoid; }
.meta { color: #555; border-bottom: 0.75pt solid #999; padding-bottom: 6pt; margin-bottom: 14pt; }
table { width: 100%; border-collapse: collapse; font-size: 10pt; }
th, td { text-align: left; padding: 4pt 6pt; border-bottom: 0.5pt solid #ccc; }
th { background: #e7e7e2; }
.n { text-align: right; font-variant-numeric: tabular-nums; }
tr.sub td { font-weight: bold; }
tr.tot td { font-weight: bold; background: #e7e7e2; }
.note, figcaption { color: #555; font-size: 9pt; font-style: italic; }
figure { margin: 10pt 0 16pt; break-inside: avoid; }
figure img { width: 100%; display: block; }
footer { position: fixed; bottom: 0; font-size: 8pt; color: #777; }
</style></head><body>${parts.join('\n')}<footer>${esc(r.project)}. Prepared with ArchAI Studio. Check regulatory and structural figures against source documents.</footer></body></html>`
}
