/** Reads the text of each page of a PDF on this computer (pdf.js, no network). */
import { readFileSync } from 'node:fs'

export interface PdfPages {
  pages: string[]
  /** True if almost no page has text (a scanned PDF without a text layer). */
  scanned: boolean
}

export async function readPdfText(path: string): Promise<PdfPages> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const data = new Uint8Array(readFileSync(path))
  const doc = await pdfjs.getDocument({ data, useSystemFonts: false, isEvalSupported: false, disableFontFace: true, verbosity: 0 }).promise
  const pages: string[] = []
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      let text = ''
      for (const item of content.items) {
        if (!('str' in item)) continue
        text += item.str + (item.hasEOL ? '\n' : ' ')
      }
      pages.push(text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim())
      page.cleanup()
    }
  } finally {
    await doc.destroy()
  }
  const withText = pages.filter((p) => p.length > 30).length
  return { pages, scanned: pages.length > 0 && withText / pages.length < 0.2 }
}
