/**
 * Opens a project PDF at a page in Chromium's built-in PDF viewer, in its own
 * window and session. That window can show this one file and nothing else.
 */
import { BrowserWindow, session } from 'electron'
import { pathToFileURL } from 'node:url'

export function openPdfViewer(path: string, page: number, title: string): BrowserWindow {
  const ses = session.fromPartition('archai-pdf-viewer')
  const allowed = pathToFileURL(path).href
  ses.webRequest.onBeforeRequest((d, cb) => {
    const u = d.url
    // The PDF itself plus Chromium's internal viewer resources; no network.
    const ok = u.startsWith(allowed) || u.startsWith('chrome-extension://') || u.startsWith('chrome://') || u.startsWith('blob:') || u.startsWith('data:')
    cb({ cancel: !ok })
  })
  ses.setPermissionRequestHandler((_w, _p, cb) => cb(false))
  const win = new BrowserWindow({
    width: 1000,
    height: 1100,
    title: `${title}, page ${page}`,
    autoHideMenuBar: true,
    webPreferences: { session: ses, plugins: true, contextIsolation: true, nodeIntegration: false, sandbox: true, javascript: true }
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(allowed)) e.preventDefault()
  })
  void win.loadURL(`${allowed}#page=${page}`)
  return win
}
