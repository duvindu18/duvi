import { app, BrowserWindow, clipboard, dialog, nativeImage, nativeTheme, shell } from 'electron'
import { randomUUID } from 'node:crypto'
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import type { IpcMainInvokeEvent } from 'electron'
import { join } from 'node:path'
import { checkUrl } from '@shared/net-policy'
import type { Settings } from '@shared/settings'
import type { DataStore } from './db/store'
import { ChatService, type ChatSink } from './features/chat'
import { explainMessage, fixMessage, generateMessage, scriptSystemPrompt } from './features/scripts'
import { TARGETS, scriptFileName } from '@shared/scripts'
import { checkBindings, describeWorkflow, detectBindings, guessMode, parseApiWorkflow, type ApiWorkflow } from '@shared/images'
import { ImagesService, toGallery, type InputImage } from './features/images'
import { handleImageProtocol } from './protocol'
import { SetupService } from './features/setup'
import { guardedFetch } from './net-guard'
import { ComfyProcess, isPortableComfy } from './services/comfy-process'
import { extract7z, runInstaller, verifySignature } from './services/win-tools'
import { defaultOllamaDir, inspectOllama } from './services/ollama-install'
import { ModelFiles } from './features/model-files'
import { keywordCandidates, parsePick, SkillsService, withSkills } from './features/skills'
import { extractZip } from './services/win-tools'
import { DOCUMENTS_PROMPT, DocumentsService } from './features/documents'
import { openPdfViewer } from './pdf-viewer'
import { buildAreaXlsx, buildReportDocx, buildReportHtml, type ReportData } from './features/exports'
import { htmlToPdf } from './pdf-print'
import type { ReportOptions } from '@shared/exports'
import { pngSize } from './services/png'
import { existsSync } from 'node:fs'
import { GpuCoordinator } from './services/gpu'
import type { Handlers } from './ipc'
import { freeBytesFor, runChecks, runNvidiaSmi } from './services/checks'
import { ComfyClient } from './services/comfy'
import { OllamaClient } from './services/ollama'
import { getNetPolicy } from './net-guard'
import type { SettingsStore } from './settings-store'

export interface Context {
  settings: SettingsStore
  data: DataStore
  comfyProcess: ComfyProcess
  /** Test builds only: a fake server standing in for GitHub and Hugging Face. */
  testDownloadOrigin?: string
}

const parentWindow = () => BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]

export function applyTheme(s: Settings): void {
  // Window frame and native dialogs follow the theme; Phthalo is a dark theme.
  nativeTheme.themeSource = s.theme === 'phthalo' ? 'dark' : s.theme
}

export function createHandlers(ctx: Context): Handlers {
  const projects = () => ctx.data.projects()
  const ollama = new OllamaClient(() => ctx.settings.get().endpoints.ollama)
  const comfy = new ComfyClient(() => ctx.settings.get().endpoints.comfy)
  const alive = (p: Promise<unknown>) => p.then(() => true, () => false)
  const broadcast = <T>(channel: string, payload: T) => {
    for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(channel, payload)
  }
  const gpu = new GpuCoordinator(() => ctx.settings.get().gpu.turnTaking, ollama, comfy, (o) => broadcast('gpu:state', o))
  const sinkFor = (event: IpcMainInvokeEvent): ChatSink => {
    const send = <T>(ch: string, p: T) => {
      if (!event.sender.isDestroyed()) event.sender.send(ch, p)
    }
    return { chunk: (c) => send('chat:chunk', c), done: (d) => send('chat:done', d), error: (e) => send('chat:error', e) }
  }
  // Input images the user picked this session (token -> file). The screen only ever sees tokens.
  const inputs = new Map<string, InputImage>()
  const pendingImports = new Map<string, ApiWorkflow>()
  const dataFolder = () => ctx.data.openFolder() ?? ctx.settings.get().folders.data
  const images = new ImagesService({
    comfy,
    ollama,
    gpu,
    repo: () => ctx.data.images(),
    projects,
    galleryDir: () => ctx.settings.get().folders.gallery ?? join(dataFolder(), 'Gallery'),
    input: (ref) => {
      if ('token' in ref) return inputs.get(ref.token) ?? null
      const row = ctx.data.images().get(ref.imageId)
      return row ? { path: row.path, name: row.path.split(/[\\/]/).pop() ?? 'image.png', width: row.width ?? 1024, height: row.height ?? 1024 } : null
    },
    helperModel: () => ctx.settings.get().models.chat,
    numCtx: () => ctx.settings.get().chat.contextLength
  })
  handleImageProtocol((kind, key) => {
    if (kind === 'gallery') return ctx.data.images().get(Number(key))?.path ?? null
    if (kind === 'input') return inputs.get(key)?.path ?? null
    return null
  })
  const imageSink = (event: IpcMainInvokeEvent) => {
    const send = <T>(ch: string, p: T) => {
      if (!event.sender.isDestroyed()) event.sender.send(ch, p)
    }
    return { progress: (p: unknown) => send('images:progress', p), done: (d: unknown) => send('images:done', d), error: (e: unknown) => send('images:error', e) }
  }

  const s0 = () => ctx.settings.get()
  const modelsDir = () => s0().comfy.modelsDir ?? (s0().comfy.managedDir ? join(s0().comfy.managedDir!, 'ComfyUI', 'models') : null)
  const comfyPort = () => Number(new URL(s0().endpoints.comfy).port || 8188)
  const t = ctx.testDownloadOrigin
  const setup = new SetupService({
    fetch: (url, init) => guardedFetch(url, 'setup-download', init),
    fetchNoRedirect: (url, init) => guardedFetch(url, 'setup-download', init, { followRedirects: false }),
    bases: t ? { githubApi: t, github: t, hf: t } : { githubApi: 'https://api.github.com', github: 'https://github.com', hf: 'https://huggingface.co' },
    ollama,
    comfy,
    dataDir: dataFolder,
    modelsDir,
    managedComfyDir: () => s0().comfy.managedDir,
    setManagedComfyDir: (dir) => void ctx.settings.set({ comfy: { managedDir: dir } }),
    platform: process.platform,
    storeBuild: Boolean(process.windowsStore),
    verifySignature,
    runInstaller,
    extract7z,
    startComfy: async (dir) => ctx.comfyProcess.start(dir, comfyPort()),
    freeBytes: freeBytesFor,
    ollamaOnDisk: () => Boolean(process.env.LOCALAPPDATA) && existsSync(join(process.env.LOCALAPPDATA!, 'Programs', 'Ollama', 'ollama.exe')),
    ollamaInstall: () => (process.platform === 'win32' ? inspectOllama(defaultOllamaDir()) : null),
    isPortableComfy
  })
  const modelFiles = new ModelFiles((p) => shell.trashItem(p))

  const setupSink = (event: IpcMainInvokeEvent) => {
    const send = <T>(ch: string, p: T) => {
      if (!event.sender.isDestroyed()) event.sender.send(ch, p)
    }
    return { progress: (p: unknown) => send('setup:progress', p), done: (d: unknown) => send('setup:done', d) }
  }

  const skills = new SkillsService({
    repo: () => ctx.data.skills(),
    skillsDir: () => join(dataFolder(), 'Skills'),
    quarantineDir: () => join(app.getPath('userData'), 'quarantine'),
    fetch: (url, init) => guardedFetch(url, 'github-import', init),
    extractZip
  })

  /**
   * Chooses up to 3 enabled skills for a message: a quick word match first, then the
   * local model confirms which actually help. Their instructions go into the system prompt.
   */
  const pickSkills = async (base: string, userText: string): Promise<{ prompt: string; skills: string[] }> => {
    const cfg = ctx.settings.get()
    if (!cfg.skills.autoPick) return { prompt: base, skills: [] }
    const enabled = skills.list().filter((s) => s.enabled && s.description)
    const candidates = keywordCandidates(enabled, userText).slice(0, 8)
    if (!candidates.length) return { prompt: base, skills: [] }
    let chosen: string[] = candidates.slice(0, 2)
    try {
      const list = enabled.filter((s) => candidates.includes(s.name)).map((s) => `- ${s.name}: ${s.description}`).join('\n')
      let reply = ''
      for await (const c of ollama.chat({
        model: cfg.models.chat,
        numCtx: 4096,
        think: cfg.models.chat.startsWith('gpt-oss') ? 'low' : undefined,
        messages: [
          { role: 'system', content: `Choose which of these skills would help answer the user's message. Reply with JSON only: {"skills": ["name", ...]} with 0 to 3 names from this list.\n${list}` },
          { role: 'user', content: userText.slice(0, 4000) }
        ]
      })) {
        reply += c.message?.content ?? ''
      }
      chosen = parsePick(reply, candidates) ?? chosen
    } catch {
      /* keep the word-match choice */
    }
    const bodies = chosen.map((name) => ({ name, body: skills.body(name) ?? '' })).filter((b) => b.body)
    return withSkills(base, bodies, cfg.chat.contextLength)
  }

  const documents = new DocumentsService({
    repo: () => ctx.data.documents(),
    projects,
    ollama,
    embedModel: () => ctx.settings.get().models.embed,
    docsDir: () => join(dataFolder(), 'Documents'),
    progress: (p) => broadcast('docs:progress', p)
  })

  /** Asks where to save, then writes the file. */
  const saveAs = async (defaultName: string, ext: string, label: string, bytes: () => Promise<Buffer>) => {
    const win = parentWindow()
    const opts = { title: `Save ${label}`, defaultPath: join(app.getPath('documents'), defaultName), filters: [{ name: label, extensions: [ext] }] }
    const r = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
    if (r.canceled || !r.filePath) return { done: false as const }
    writeFileSync(r.filePath, await bytes())
    return { done: true as const, path: r.filePath }
  }
  const fileSlug = (s: string) => s.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'Project'

  const reportData = (o: ReportOptions): ReportData => {
    const project = projects().get(o.projectId)
    if (!project) throw new Error('That project no longer exists.')
    const imgRepo = ctx.data.images()
    const images = o.imageIds.flatMap((id) => {
      const row = imgRepo.get(id)
      if (!row || row.project_id !== project.id || !existsSync(row.path)) return []
      const png = readFileSync(row.path)
      const size = pngSize(png) ?? { width: row.width ?? 1216, height: row.height ?? 832 }
      return [{ png, ...size, caption: `${row.description || row.positive.slice(0, 140)}. Seed ${row.seed}${row.model ? `, ${row.model}` : ''}.` }]
    })
    return {
      title: o.title,
      project: project.name,
      publisher: 'Seedform',
      date: new Date(),
      intro: o.intro,
      areas: o.includeAreas ? ctx.data.areas().list(project.id) : null,
      images,
      documents: o.includeDocuments ? ctx.data.documents().list(project.id).filter((d) => d.status === 'ready').map((d) => ({ name: d.name, pages: d.pages })) : null
    }
  }

  const chat = new ChatService({
    ollama,
    chats: () => ctx.data.chats(),
    projects,
    gpu,
    numCtx: () => ctx.settings.get().chat.contextLength,
    systemPrompt: pickSkills
  })

  return {
    'app:info': () => ({
      name: app.getName(),
      version: app.getVersion(),
      buildType: !app.isPackaged ? 'dev' : process.windowsStore ? 'store' : 'exe',
      platform: process.platform,
      electron: process.versions.electron,
      userData: app.getPath('userData')
    }),

    'net:probe': ({ url }) => {
      const v = checkUrl(url, 'local-ai', getNetPolicy())
      return { url, allowed: v.allowed, reason: v.reason }
    },

    'settings:get': () => ctx.settings.get(),
    'settings:set': (patch) => {
      if (patch.activeProjectId != null && !projects().get(patch.activeProjectId)) throw new Error('That project no longer exists.')
      return ctx.settings.set(patch)
    },

    'settings:export': async () => {
      const win = parentWindow()
      const opts = { title: 'Export settings', defaultPath: join(app.getPath('documents'), 'ArchAI Studio settings.json'), filters: [{ name: 'Settings', extensions: ['json'] }] }
      const r = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
      if (r.canceled || !r.filePath) return { done: false }
      const { activeProjectId: _a, ...portable } = ctx.settings.get()
      writeFileSync(r.filePath, JSON.stringify({ ...portable, exportedBy: 'ArchAI Studio' }, null, 2), 'utf8')
      return { done: true, path: r.filePath }
    },

    'settings:import': async () => {
      const win = parentWindow()
      const opts = { title: 'Import settings', properties: ['openFile' as const], filters: [{ name: 'Settings', extensions: ['json'] }] }
      const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
      const file = r.filePaths[0]
      if (r.canceled || !file) return { done: false }
      if (statSync(file).size > 1_000_000) throw new Error('That file is too large to be a settings file.')
      let raw: unknown
      try {
        raw = JSON.parse(readFileSync(file, 'utf8'))
      } catch {
        throw new Error('That file is not valid JSON. Choose a file exported from ArchAI Studio.')
      }
      // Folders are specific to each PC, so this PC's folders are kept.
      const settings = ctx.settings.importFrom(raw, true)
      return { done: true, path: file, settings }
    },

    'dialog:pickFolder': async ({ title, defaultPath }) => {
      const win = parentWindow()
      const opts = { title, defaultPath, properties: ['openDirectory' as const, 'createDirectory' as const] }
      const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
      const dir = r.filePaths[0]
      return r.canceled || !dir ? { done: false } : { done: true, path: dir }
    },

    'projects:list': (req) => projects().list(req?.includeArchived ?? false),
    'projects:create': ({ name }) => {
      const p = projects().create(name)
      ctx.settings.set({ activeProjectId: p.id })
      return p
    },
    'projects:rename': ({ id, name }) => projects().rename(id, name),
    'projects:archive': ({ id, archived }) => {
      const p = projects().setArchived(id, archived)
      if (archived && ctx.settings.get().activeProjectId === id) {
        ctx.settings.set({ activeProjectId: projects().list()[0]?.id ?? null })
      }
      return p
    },

    'checks:run': () =>
      runChecks(ctx.settings.get(), {
        ollama,
        comfy,
        nvidiaSmi: runNvidiaSmi,
        electronGpus: async () => {
          const info = (await app.getGPUInfo('basic')) as { gpuDevice?: { vendorId: number; deviceString?: string }[] }
          return (info.gpuDevice ?? []).map((g) => ({ vendorId: g.vendorId, name: g.deviceString }))
        },
        freeBytes: freeBytesFor,
        ollamaInstall: () => (process.platform === 'win32' ? inspectOllama(defaultOllamaDir()) : null)
      }),

    'services:ping': async () => {
      const [o, c] = await Promise.all([alive(ollama.version(1500)), alive(comfy.systemStats(1500))])
      return { ollama: o, comfy: c }
    },

    'disk:free': async ({ path }) => ({ bytes: await freeBytesFor(path) }),

    'clipboard:writeText': ({ text }) => {
      clipboard.writeText(text)
      return true
    },

    'chat:models': async () => {
      let models
      try {
        models = await ollama.tags(4000)
      } catch {
        throw new Error("Ollama isn't running, so the model list is empty. Start Ollama, then try again.")
      }
      return models
        .filter((m) => !/embed/i.test(m.name))
        .map((m) => ({
          name: m.name,
          sizeGb: m.size ? Math.round((m.size / 1024 ** 3) * 10) / 10 : null,
          parameters: m.details?.parameter_size ?? null,
          quantization: m.details?.quantization_level ?? null
        }))
        .sort((a, b) => a.name.localeCompare(b.name))
    },
    'chat:threads': ({ projectId, kind }) => ctx.data.chats().threads(projectId, kind ?? 'chat'),
    'chat:history': ({ threadId }) => ctx.data.chats().messages(threadId),
    'chat:send': (req, event) => chat.send(req, sinkFor(event)),
    'chat:cancel': ({ streamId }) => chat.cancel(streamId),
    'chat:renameThread': ({ threadId, title }) => ctx.data.chats().rename(threadId, title),
    'gpu:get': () => gpu.current(),

    'scripts:generate': (r, event) =>
      chat.send({ projectId: r.projectId, threadId: r.threadId, model: r.model, text: generateMessage(r.target, r.task) }, sinkFor(event), {
        base: scriptSystemPrompt(r.target),
        kind: 'script',
        title: r.task
      }),
    'scripts:explain': (r, event) =>
      chat.send({ projectId: r.projectId, threadId: r.threadId, model: r.model, text: explainMessage(r.target, r.code) }, sinkFor(event), {
        base: scriptSystemPrompt(r.target),
        kind: 'script',
        title: `Explain ${TARGETS[r.target].name} script`
      }),
    'scripts:fix': (r, event) =>
      chat.send({ projectId: r.projectId, threadId: r.threadId, model: r.model, text: fixMessage(r.target, r.code, r.error) }, sinkFor(event), {
        base: scriptSystemPrompt(r.target),
        kind: 'script',
        title: `Fix ${TARGETS[r.target].name} script`
      }),
    'scripts:save': async ({ projectId, target, title, code }) => {
      const t = TARGETS[target]
      const win = parentWindow()
      const opts = {
        title: 'Save script',
        defaultPath: join(app.getPath('documents'), scriptFileName(title, t.ext)),
        filters: [{ name: `${t.name} script`, extensions: [t.ext] }]
      }
      const r = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
      if (r.canceled || !r.filePath) return { done: false }
      // Scripts are saved as UTF-8 with Windows line endings; AutoLISP and Revit both read this fine.
      writeFileSync(r.filePath, code.replace(/\r?\n/g, '\r\n'), 'utf8')
      return { done: true, script: ctx.data.scripts().add(projectId, target, title, code, r.filePath) }
    },
    'scripts:list': ({ projectId }) => ctx.data.scripts().list(projectId),

    'images:workflows': () => images.workflows().map(({ json: _j, ...w }) => w),
    'images:importWorkflow': async () => {
      const win = parentWindow()
      const opts = { title: 'Import a ComfyUI workflow (API format)', properties: ['openFile' as const], filters: [{ name: 'ComfyUI workflow', extensions: ['json'] }] }
      const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
      const file = r.filePaths[0]
      if (r.canceled || !file) return null
      if (statSync(file).size > 5_000_000) throw new Error('That file is too large to be a workflow.')
      let raw: unknown
      try {
        raw = JSON.parse(readFileSync(file, 'utf8'))
      } catch {
        throw new Error('That file is not valid JSON.')
      }
      const wf = parseApiWorkflow(raw) // explains the editor-vs-API format problem
      const bindings = detectBindings(wf)
      const mode = guessMode(bindings, wf)
      const token = randomUUID()
      pendingImports.set(token, wf)
      return {
        token,
        name: (file.split(/[\\/]/).pop() ?? 'Workflow').replace(/\.json$/i, ''),
        mode,
        bindings,
        nodes: Object.entries(wf).map(([id, n]) => ({ id, classType: n.class_type, inputs: Object.keys(n.inputs) })),
        problems: checkBindings(wf, bindings, mode)
      }
    },
    'images:saveWorkflow': ({ token, name, mode, bindings }) => {
      const wf = pendingImports.get(token)
      if (!wf) throw new Error('Import the workflow again.')
      const problems = checkBindings(wf, bindings, mode)
      if (problems.length) throw new Error(problems[0])
      const id = `user-${randomUUID().slice(0, 8)}`
      ctx.data.images().addWorkflow(id, name, mode, 'Imported from ComfyUI', wf, bindings)
      pendingImports.delete(token)
      return { id, name, mode, description: 'Imported from ComfyUI', builtIn: false, bindings, ...describeWorkflow(wf, bindings) }
    },
    'images:models': () => comfy.models(),
    'images:promptHelp': ({ description, preset, mode, family, canvas }) => images.promptHelp(description, preset, mode, family, canvas),
    'images:pickInput': async () => {
      const win = parentWindow()
      const opts = { title: 'Choose a sketch, screenshot or image', properties: ['openFile' as const], filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg'] }] }
      const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
      const file = r.filePaths[0]
      if (r.canceled || !file) return null
      if (statSync(file).size > 40_000_000) throw new Error('That image is larger than 40 MB. Save a smaller copy first.')
      const size = nativeImage.createFromPath(file).getSize()
      if (!size.width) throw new Error("That file couldn't be read as an image. Use a PNG or JPEG.")
      const token = randomUUID()
      const name = file.split(/[\\/]/).pop() ?? 'image'
      inputs.set(token, { path: file, name, width: size.width, height: size.height })
      return { token, name, width: size.width, height: size.height, url: `archai-img://input/${token}` }
    },
    'images:generate': (req, event) => images.generate(req, imageSink(event) as never),
    'images:cancel': ({ jobId }) => images.cancel(jobId),
    'gallery:list': ({ projectId }) => ctx.data.images().list(projectId).map(toGallery),
    'gallery:reveal': ({ id }) => {
      const row = ctx.data.images().get(id)
      if (!row) throw new Error('That image is no longer in the gallery.')
      shell.showItemInFolder(row.path)
      return true as const
    },
    'setup:components': async () => ({
      statuses: await setup.status(),
      storeBuild: Boolean(process.windowsStore),
      modelsDir: modelsDir(),
      managed: Boolean(s0().comfy.managedDir)
    }),
    'setup:plan': ({ ids }) => setup.plan(ids),
    'setup:download': (req, event) => setup.start(req.ids, setupSink(event) as never),
    'setup:cancel': ({ runId }) => setup.cancel(runId),
    'setup:pickComfyFolder': async () => {
      const win = parentWindow()
      const opts = { title: 'Choose your ComfyUI folder', properties: ['openDirectory' as const] }
      const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
      const dir = r.filePaths[0]
      if (r.canceled || !dir) return { done: false }
      const candidates = [join(dir, 'models'), join(dir, 'ComfyUI', 'models')]
      const found = candidates.find((m) => existsSync(join(m, 'checkpoints')))
      if (!found) throw new Error("That folder doesn't look like ComfyUI: there's no models\\checkpoints folder inside it. Choose the folder that contains ComfyUI's models folder.")
      ctx.settings.set({ comfy: { modelsDir: found } })
      return { done: true, modelsDir: found }
    },
    'comfy:start': () => {
      const dir = s0().comfy.managedDir
      if (!dir) throw new Error('ArchAI Studio only starts a ComfyUI it installed. Start yours as usual.')
      ctx.comfyProcess.start(dir, comfyPort())
      return true as const
    },
    'comfy:stop': () => {
      ctx.comfyProcess.stop()
      return true as const
    },
    'models:findFlux': () => {
      const dir = modelsDir()
      return { modelsDir: dir, files: dir && existsSync(dir) ? modelFiles.findFlux(dir) : [] }
    },
    'models:remove': ({ ids, permanent }) => modelFiles.remove(ids, permanent),

    'skills:list': () => skills.list(),
    'skills:read': ({ name }) => skills.readSkillMd(name),
    'skills:toggle': ({ name, enabled }) => {
      skills.setEnabled(name, enabled)
      return skills.list()
    },
    'skills:remove': ({ name }) => {
      skills.remove(name)
      return skills.list()
    },
    'skills:previewGithub': ({ url }) => skills.previewGithub(url),
    'skills:previewLocal': async ({ kind }) => {
      const win = parentWindow()
      const opts =
        kind === 'folder'
          ? { title: 'Choose a skill folder (it contains SKILL.md)', properties: ['openDirectory' as const] }
          : { title: 'Choose a skill .zip', properties: ['openFile' as const], filters: [{ name: 'Zip', extensions: ['zip'] }] }
      const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
      const p = r.filePaths[0]
      if (r.canceled || !p) return null
      return skills.previewLocal(p)
    },
    'skills:confirmImport': ({ token }) => skills.confirmImport(token),
    'skills:cancelImport': ({ token }) => {
      skills.cancelImport(token)
      return true as const
    },
    'skills:viewScript': ({ name, path }) => skills.viewScript(name, path),
    'skills:runScript': ({ name, path, sha256, remember }) => skills.runScript(name, path, sha256, remember),

    'docs:list': ({ projectId }) => ctx.data.documents().list(projectId),
    'docs:add': async ({ projectId }) => {
      const win = parentWindow()
      const opts = { title: 'Add PDFs to this project', properties: ['openFile' as const, 'multiSelections' as const], filters: [{ name: 'PDF', extensions: ['pdf'] }] }
      const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
      if (!r.canceled) for (const f of r.filePaths) documents.add(projectId, f)
      return ctx.data.documents().list(projectId)
    },
    'docs:remove': ({ id }) => {
      documents.remove(id)
      return true as const
    },
    'docs:retry': ({ id }) => {
      documents.retry(id)
      return true as const
    },
    'docs:ask': async (req, event) => {
      const { augment, citations } = await documents.sources(req.projectId, req.text)
      return chat.send(req, sinkFor(event), { base: DOCUMENTS_PROMPT, kind: 'docs', augment, meta: { citations }, noSkills: true })
    },
    'areas:get': ({ projectId }) => ctx.data.areas().list(projectId),
    'areas:save': ({ projectId, rows }) => {
      ctx.data.areas().save(projectId, rows)
      return true as const
    },
    'export:xlsx': async ({ projectId }) => {
      const project = projects().get(projectId)
      if (!project) throw new Error('That project no longer exists.')
      return saveAs(`${fileSlug(project.name)} area schedule.xlsx`, 'xlsx', 'Excel workbook', () => buildAreaXlsx(project.name, ctx.data.areas().list(projectId)))
    },
    'export:docx': async (o) => {
      const data = reportData(o)
      return saveAs(`${fileSlug(data.project)} ${fileSlug(o.title)}.docx`, 'docx', 'Word document', () => buildReportDocx(data))
    },
    'export:pdf': async (o) => {
      const data = reportData(o)
      return saveAs(`${fileSlug(data.project)} ${fileSlug(o.title)}.pdf`, 'pdf', 'PDF', () => htmlToPdf(buildReportHtml(data)))
    },
    'docs:open': ({ id, page }) => {
      const doc = ctx.data.documents().get(id)
      if (!doc || !existsSync(doc.path)) throw new Error('That document is no longer in the project folder.')
      openPdfViewer(doc.path, page, doc.name)
      return true as const
    },
    'gallery:trash': async ({ id }) => {
      const row = ctx.data.images().get(id)
      if (!row) throw new Error('That image is no longer in the gallery.')
      // Recycle Bin, not permanent deletion, so it can be restored.
      await shell.trashItem(row.path).catch(() => undefined)
      ctx.data.images().markTrashed(id)
      return true as const
    }
  }
}
