/**
 * Typed IPC contract: for every channel, the request schema (checked in the
 * main process before any handler runs) and the response type.
 */
import { z } from 'zod'
import type { InvokeChannel } from './channels'
import type { ChatChunk, ChatDone, ChatError, ChatMessage, ChatStarted, ModelInfo, Thread } from './chat'
import { ChatSendSchema, type ChatSend } from './chat'
import type { CheckResult, ServicePing } from './checks'
import type { ComponentId, ComponentStatus, DownloadProgress, DownloadRunDone } from './downloads'
import type { FoundModelFile, RemoveResult } from './models'
import type { ScriptRun, ScriptView, SkillInfo, SkillPreview } from './skills'
import type { DocProgress, DocumentInfo } from './documents'
import { AreaRowSchema, ReportOptionsSchema, type AreaRow, type ReportOptions } from './exports'
import { BINDING_KEYS, GenerateSchema, IMAGE_FAMILIES } from './images'
import type { Bindings, ComfyModels, GalleryImage, GenerateRequest, ImageDone, ImageError, ImageFamily, ImageMode, ImageProgress, PickedInput, WorkflowInfo } from './images'
import { ScriptExplainSchema, ScriptFixSchema, ScriptGenerateSchema, ScriptSaveSchema } from './scripts'
import type { SavedScript, ScriptExplain, ScriptFix, ScriptGenerate, ScriptSave } from './scripts'
import type { Project } from './projects'
import { ProjectName } from './projects'
import type { Settings, SettingsPatch } from './settings'
import { SettingsPatchSchema } from './settings'

export const AppInfoSchema = z.object({
  name: z.string(),
  version: z.string(),
  buildType: z.enum(['dev', 'exe', 'store']),
  platform: z.string(),
  electron: z.string(),
  userData: z.string()
})
export type AppInfo = z.infer<typeof AppInfoSchema>

export interface NetProbeResult {
  url: string
  allowed: boolean
  reason: string
}

/** Result of a user-cancellable file operation. */
export type FileOpResult = { done: true; path: string } | { done: false }

const Id = z.number().int().positive()
const SkillName = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/)
const ComponentIdSchema = z.enum(['ollama-app', 'gpt-oss-20b', 'nomic-embed', 'comfyui', 'sdxl-base', 'realvisxl', 'sdxl-canny', 'realesrgan', 'flux-schnell'])

export const requestSchemas = {
  'app:info': z.undefined(),
  /** Asks the network guard whether a URL would be allowed. Never fetches. */
  'net:probe': z.object({ url: z.string().max(2048) }).strict(),
  'settings:get': z.undefined(),
  'settings:set': SettingsPatchSchema,
  'settings:export': z.undefined(),
  'settings:import': z.undefined(),
  'dialog:pickFolder': z.object({ title: z.string().max(200), defaultPath: z.string().max(1000).optional() }).strict(),
  'projects:list': z.object({ includeArchived: z.boolean() }).strict().optional(),
  'projects:create': z.object({ name: ProjectName }).strict(),
  'projects:rename': z.object({ id: Id, name: ProjectName }).strict(),
  'projects:archive': z.object({ id: Id, archived: z.boolean() }).strict(),
  'checks:run': z.undefined(),
  'services:ping': z.undefined(),
  'disk:free': z.object({ path: z.string().min(1).max(1000) }).strict(),
  'clipboard:writeText': z.object({ text: z.string().max(100_000) }).strict(),
  'chat:models': z.undefined(),
  'chat:threads': z.object({ projectId: Id, kind: z.enum(['chat', 'docs']).optional() }).strict(),
  'chat:history': z.object({ threadId: Id }).strict(),
  'chat:send': ChatSendSchema,
  'chat:cancel': z.object({ streamId: z.string().uuid() }).strict(),
  'chat:renameThread': z.object({ threadId: Id, title: z.string().trim().min(1).max(120) }).strict(),
  'gpu:get': z.undefined(),
  'scripts:generate': ScriptGenerateSchema,
  'scripts:explain': ScriptExplainSchema,
  'scripts:fix': ScriptFixSchema,
  'scripts:save': ScriptSaveSchema,
  'scripts:list': z.object({ projectId: Id }).strict(),
  'images:workflows': z.undefined(),
  'images:importWorkflow': z.undefined(),
  'images:saveWorkflow': z
    .object({
      token: z.string().uuid(),
      name: z.string().trim().min(1).max(80),
      mode: z.enum(['text', 'sketch', 'variation']),
      bindings: z.partialRecord(z.enum(BINDING_KEYS), z.object({ node: z.string().max(20), input: z.string().max(80) }))
    })
    .strict(),
  'images:models': z.undefined(),
  'images:promptHelp': z
    .object({
      description: z.string().trim().min(1, 'Describe the image first.').max(4000),
      preset: z.string().max(60).nullable(),
      mode: z.enum(['text', 'sketch', 'variation']),
      family: z.enum(IMAGE_FAMILIES).optional(),
      /** Output shape for text to image, so the caption composes for the canvas. */
      canvas: z.object({ width: z.number().int().min(64).max(8192), height: z.number().int().min(64).max(8192) }).strict().optional()
    })
    .strict(),
  'images:pickInput': z.undefined(),
  'images:generate': GenerateSchema,
  'images:cancel': z.object({ jobId: z.string().uuid() }).strict(),
  'gallery:list': z.object({ projectId: Id }).strict(),
  'gallery:reveal': z.object({ id: Id }).strict(),
  'gallery:trash': z.object({ id: Id }).strict(),
  'setup:components': z.undefined(),
  'setup:plan': z.object({ ids: z.array(ComponentIdSchema).max(20) }).strict(),
  'setup:download': z.object({ ids: z.array(ComponentIdSchema).min(1, 'Tick at least one item.').max(20) }).strict(),
  'setup:cancel': z.object({ runId: z.string().uuid() }).strict(),
  'setup:pickComfyFolder': z.undefined(),
  'comfy:start': z.undefined(),
  'comfy:stop': z.undefined(),
  'models:findFlux': z.undefined(),
  /** Ids from the latest models:findFlux search only. */
  'models:remove': z.object({ ids: z.array(z.string().uuid()).min(1).max(200), permanent: z.boolean() }).strict(),
  'skills:list': z.undefined(),
  'skills:read': z.object({ name: SkillName }).strict(),
  'skills:toggle': z.object({ name: SkillName, enabled: z.boolean() }).strict(),
  'skills:remove': z.object({ name: SkillName }).strict(),
  /** Downloads only when you click Preview (purpose github-import). */
  'skills:previewGithub': z.object({ url: z.string().trim().url('Paste a GitHub link.').max(500) }).strict(),
  'skills:previewLocal': z.object({ kind: z.enum(['folder', 'zip']) }).strict(),
  'skills:confirmImport': z.object({ token: z.string().uuid() }).strict(),
  'skills:cancelImport': z.object({ token: z.string().uuid() }).strict(),
  'skills:viewScript': z.object({ name: SkillName, path: z.string().min(1).max(300) }).strict(),
  /** sha256 is the fingerprint of the code you were shown; it must still match. */
  'skills:runScript': z.object({ name: SkillName, path: z.string().min(1).max(300), sha256: z.string().regex(/^[0-9a-f]{64}$/), remember: z.boolean() }).strict(),
  'docs:list': z.object({ projectId: Id }).strict(),
  'docs:add': z.object({ projectId: Id }).strict(),
  'docs:remove': z.object({ id: Id }).strict(),
  'docs:retry': z.object({ id: Id }).strict(),
  'docs:ask': ChatSendSchema,
  'docs:open': z.object({ id: Id, page: z.number().int().min(1).max(100_000) }).strict(),
  'areas:get': z.object({ projectId: Id }).strict(),
  'areas:save': z.object({ projectId: Id, rows: z.array(AreaRowSchema).max(2000) }).strict(),
  'export:xlsx': z.object({ projectId: Id }).strict(),
  'export:docx': ReportOptionsSchema,
  'export:pdf': ReportOptionsSchema
} satisfies Record<InvokeChannel, z.ZodType>

export interface InvokeMap {
  'app:info': { req: undefined; res: AppInfo }
  'net:probe': { req: { url: string }; res: NetProbeResult }
  'settings:get': { req: undefined; res: Settings }
  'settings:set': { req: SettingsPatch; res: Settings }
  'settings:export': { req: undefined; res: FileOpResult }
  'settings:import': { req: undefined; res: FileOpResult & { settings?: Settings } }
  'dialog:pickFolder': { req: { title: string; defaultPath?: string }; res: FileOpResult }
  'projects:list': { req: { includeArchived: boolean } | undefined; res: Project[] }
  'projects:create': { req: { name: string }; res: Project }
  'projects:rename': { req: { id: number; name: string }; res: Project }
  'projects:archive': { req: { id: number; archived: boolean }; res: Project }
  'checks:run': { req: undefined; res: CheckResult[] }
  'services:ping': { req: undefined; res: ServicePing }
  'disk:free': { req: { path: string }; res: { bytes: number | null } }
  'clipboard:writeText': { req: { text: string }; res: true }
  'chat:models': { req: undefined; res: ModelInfo[] }
  'chat:threads': { req: { projectId: number; kind?: 'chat' | 'docs' }; res: Thread[] }
  'chat:history': { req: { threadId: number }; res: ChatMessage[] }
  'chat:send': { req: ChatSend; res: ChatStarted }
  'chat:cancel': { req: { streamId: string }; res: boolean }
  'chat:renameThread': { req: { threadId: number; title: string }; res: Thread }
  'gpu:get': { req: undefined; res: GpuOwner }
  'scripts:generate': { req: ScriptGenerate; res: ChatStarted }
  'scripts:explain': { req: ScriptExplain; res: ChatStarted }
  'scripts:fix': { req: ScriptFix; res: ChatStarted }
  'scripts:save': { req: ScriptSave; res: { done: true; script: SavedScript } | { done: false } }
  'scripts:list': { req: { projectId: number }; res: SavedScript[] }
  'images:workflows': { req: undefined; res: WorkflowInfo[] }
  'images:importWorkflow': { req: undefined; res: WorkflowImportPreview | null }
  'images:saveWorkflow': { req: { token: string; name: string; mode: ImageMode; bindings: Bindings }; res: WorkflowInfo }
  'images:models': { req: undefined; res: ComfyModels }
  'images:promptHelp': { req: { description: string; preset: string | null; mode: ImageMode; family?: ImageFamily; canvas?: { width: number; height: number } }; res: { positive: string; negative: string } }
  'images:pickInput': { req: undefined; res: PickedInput | null }
  'images:generate': { req: GenerateRequest; res: { jobId: string } }
  'images:cancel': { req: { jobId: string }; res: boolean }
  'gallery:list': { req: { projectId: number }; res: GalleryImage[] }
  'gallery:reveal': { req: { id: number }; res: true }
  'gallery:trash': { req: { id: number }; res: true }
  'setup:components': { req: undefined; res: { statuses: ComponentStatus[]; storeBuild: boolean; modelsDir: string | null; managed: boolean } }
  'setup:plan': { req: { ids: ComponentId[] }; res: { need: number; free: number | null } }
  'setup:download': { req: { ids: ComponentId[] }; res: { runId: string } }
  'setup:cancel': { req: { runId: string }; res: boolean }
  'setup:pickComfyFolder': { req: undefined; res: { done: boolean; modelsDir?: string } }
  'comfy:start': { req: undefined; res: true }
  'comfy:stop': { req: undefined; res: true }
  'models:findFlux': { req: undefined; res: { modelsDir: string | null; files: FoundModelFile[] } }
  'models:remove': { req: { ids: string[]; permanent: boolean }; res: RemoveResult }
  'skills:list': { req: undefined; res: SkillInfo[] }
  'skills:read': { req: { name: string }; res: string }
  'skills:toggle': { req: { name: string; enabled: boolean }; res: SkillInfo[] }
  'skills:remove': { req: { name: string }; res: SkillInfo[] }
  'skills:previewGithub': { req: { url: string }; res: SkillPreview }
  'skills:previewLocal': { req: { kind: 'folder' | 'zip' }; res: SkillPreview | null }
  'skills:confirmImport': { req: { token: string }; res: SkillInfo }
  'skills:cancelImport': { req: { token: string }; res: true }
  'skills:viewScript': { req: { name: string; path: string }; res: ScriptView }
  'skills:runScript': { req: { name: string; path: string; sha256: string; remember: boolean }; res: ScriptRun }
  'docs:list': { req: { projectId: number }; res: DocumentInfo[] }
  'docs:add': { req: { projectId: number }; res: DocumentInfo[] }
  'docs:remove': { req: { id: number }; res: true }
  'docs:retry': { req: { id: number }; res: true }
  'docs:ask': { req: ChatSend; res: ChatStarted }
  'docs:open': { req: { id: number; page: number }; res: true }
  'areas:get': { req: { projectId: number }; res: AreaRow[] }
  'areas:save': { req: { projectId: number; rows: AreaRow[] }; res: true }
  'export:xlsx': { req: { projectId: number }; res: FileOpResult }
  'export:docx': { req: ReportOptions; res: FileOpResult }
  'export:pdf': { req: ReportOptions; res: FileOpResult }
}

export interface WorkflowImportPreview {
  token: string
  name: string
  mode: ImageMode
  bindings: Bindings
  nodes: { id: string; classType: string; inputs: string[] }[]
  problems: string[]
}

export type GpuOwner = 'chat' | 'images' | null

// Compile-time check that InvokeMap and the channel list stay in sync.
type _MissingInMap = Exclude<InvokeChannel, keyof InvokeMap>
type _ExtraInMap = Exclude<keyof InvokeMap, InvokeChannel>
const _sync: [_MissingInMap, _ExtraInMap] extends [never, never] ? true : never = true
void _sync

export interface EventMap {
  'chat:chunk': ChatChunk
  'chat:done': ChatDone
  'chat:error': ChatError
  'gpu:state': GpuOwner
  'images:progress': ImageProgress
  'images:done': ImageDone
  'images:error': ImageError
  'setup:progress': DownloadProgress
  'setup:done': DownloadRunDone
  'docs:progress': DocProgress
}

/** Error shape returned across IPC (never a raw stack trace). */
export interface IpcError {
  code: 'INVALID_REQUEST' | 'NOT_ALLOWED' | 'NOT_FOUND' | 'INTERNAL'
  message: string
}
