/** Prints report HTML to PDF with Chromium, offline, in a hidden window with scripts off. */
import { app, BrowserWindow, session } from 'electron'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export async function htmlToPdf(html: string): Promise<Buffer> {
  const dir = join(app.getPath('userData'), 'tmp')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, `report-${Date.now()}.html`)
  writeFileSync(file, html, 'utf8')
  const ses = session.fromPartition('archai-print')
  const allowed = pathToFileURL(file).href
  ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !(d.url === allowed || d.url.startsWith('data:')) }))
  const win = new BrowserWindow({ show: false, webPreferences: { session: ses, javascript: false, sandbox: true, contextIsolation: true } })
  try {
    await win.loadURL(allowed)
    return Buffer.from(await win.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true }))
  } finally {
    win.destroy()
    rmSync(file, { force: true })
  }
}
