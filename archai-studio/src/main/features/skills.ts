/**
 * The Skills library. Imports go through a holding area (quarantine) so you see
 * SKILL.md and every file before anything enters your library. Scripts inside
 * a skill never run unless you approve that exact script (by its SHA-256).
 */
import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, relative } from 'node:path'
import { parseGithubUrl, parseSkillMd, RUNNABLE_EXT, SCRIPT_EXT, SKILL_NAME, type ScriptRun, type ScriptView, type SkillFileEntry, type SkillInfo, type SkillPreview } from '@shared/skills'
import type { SkillsRepo } from '../db/skills-repo'
import { log } from '../log'
import type { FetchLike } from '../services/downloader'

/* Bundled starter skills (text only, no scripts), included at build time. */
const bundledFiles = import.meta.glob('../../../resources/skills/*/SKILL.md', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>
export const BUNDLED_SKILLS = Object.entries(bundledFiles).map(([p, text]) => {
  const parsed = parseSkillMd(text)
  const folder = p.split('/').at(-2)!
  return { name: parsed.name ?? folder, description: parsed.description ?? '', body: parsed.body }
})

const LIMITS = { files: 300, bytes: 25_000_000, skillMd: 200_000, archive: 60_000_000 }

export interface SkillsDeps {
  repo: () => SkillsRepo
  skillsDir: () => string
  quarantineDir: () => string
  /** Network for purpose "github-import" (button click only). */
  fetch: FetchLike
  extractZip: (archive: string, dest: string) => Promise<void>
  bases?: { api: string; codeload: string }
  /** How scripts are launched (tests replace this). */
  launch?: (cmd: string, args: string[], cwd: string, timeoutMs: number) => Promise<ScriptRun>
  platform?: NodeJS.Platform
}

interface Pending {
  dir: string
  name: string
  source: 'github' | 'local'
  sourceUrl: string | null
}

const sha256 = (b: Buffer | string) => createHash('sha256').update(b).digest('hex')

export class SkillsService {
  private readonly pending = new Map<string, Pending>()

  constructor(private readonly d: SkillsDeps) {}

  /* ---------- library ---------- */

  private userSkillDirs(): string[] {
    const root = this.d.skillsDir()
    if (!existsSync(root)) return []
    return readdirSync(root, { withFileTypes: true })
      .filter((e) => e.isDirectory() && existsSync(join(root, e.name, 'SKILL.md')))
      .map((e) => join(root, e.name))
  }

  list(): SkillInfo[] {
    const state = this.d.repo().state()
    const out: SkillInfo[] = BUNDLED_SKILLS.map((b) => ({
      name: b.name,
      description: b.description,
      source: 'bundled' as const,
      sourceUrl: null,
      enabled: state.get(b.name)?.enabled ?? true,
      scripts: []
    }))
    for (const dir of this.userSkillDirs()) {
      const parsed = parseSkillMd(readFileSync(join(dir, 'SKILL.md'), 'utf8'))
      const name = dir.split(/[\\/]/).pop()!
      if (out.some((s) => s.name === name)) continue
      const st = state.get(name)
      out.push({
        name,
        description: parsed.description ?? '',
        source: st?.source === 'github' ? 'github' : 'local',
        sourceUrl: st?.sourceUrl ?? null,
        enabled: st?.enabled ?? true,
        scripts: listFiles(dir)
          .filter((f) => f.script)
          .map((f) => ({ path: f.path, runnable: RUNNABLE_EXT.test(f.path) }))
      })
    }
    return out.sort((a, b) => a.name.localeCompare(b.name))
  }

  /** Full SKILL.md text (without frontmatter) of an enabled skill, for the system prompt. */
  body(name: string): string | null {
    const b = BUNDLED_SKILLS.find((s) => s.name === name)
    if (b) return b.body
    const p = join(this.d.skillsDir(), name, 'SKILL.md')
    return existsSync(p) ? parseSkillMd(readFileSync(p, 'utf8')).body : null
  }

  readSkillMd(name: string): string {
    const b = BUNDLED_SKILLS.find((s) => s.name === name)
    if (b) return bundledFiles[Object.keys(bundledFiles).find((k) => k.split('/').at(-2) === name) ?? ''] ?? b.body
    const p = this.userPath(name, 'SKILL.md')
    return readFileSync(p, 'utf8')
  }

  setEnabled(name: string, enabled: boolean): void {
    const s = this.list().find((x) => x.name === name)
    if (!s) throw new Error('That skill is no longer in your library.')
    this.d.repo().setEnabled(name, enabled, s.source)
  }

  /** Removes an imported skill's folder (bundled skills can only be switched off). */
  remove(name: string): void {
    if (BUNDLED_SKILLS.some((s) => s.name === name)) throw new Error('Built-in skills can be switched off, but not removed.')
    const dir = this.userPath(name)
    if (!existsSync(join(dir, 'SKILL.md'))) throw new Error('That skill is no longer in your library.')
    rmSync(dir, { recursive: true, force: true })
    this.d.repo().forget(name)
  }

  private userPath(name: string, file = ''): string {
    if (!SKILL_NAME.test(name)) throw new Error('Not a valid skill name.')
    const root = this.d.skillsDir()
    const p = join(root, name, file)
    const rel = relative(root, p)
    if (rel.startsWith('..') || isAbsolute(rel)) throw new Error('That path is outside the skills folder.')
    return p
  }

  /* ---------- import (preview first) ---------- */

  async previewGithub(url: string): Promise<SkillPreview> {
    const g = parseGithubUrl(url)
    if (!g) throw new Error('Paste a GitHub link to a skill folder, for example https://github.com/owner/repo/tree/main/skills/my-skill')
    const bases = this.d.bases ?? { api: 'https://api.github.com', codeload: 'https://codeload.github.com' }
    let ref = g.ref
    if (!ref) {
      const r = await this.d.fetch(`${bases.api}/repos/${g.owner}/${g.repo}`, { headers: { accept: 'application/vnd.github+json' } })
      if (r.status === 404) throw new Error("That repository doesn't exist, or it's private. ArchAI Studio can only import from public repositories.")
      if (!r.ok) throw new Error(`GitHub replied ${r.status}. Check your internet connection.`)
      ref = ((await r.json()) as { default_branch?: string }).default_branch ?? 'main'
    }
    const res = await this.d.fetch(`${bases.codeload}/${g.owner}/${g.repo}/zip/${encodeURIComponent(ref).replace(/%2F/g, '/')}`)
    if (res.status === 404) throw new Error(`Couldn't find the branch or tag "${ref}" in ${g.owner}/${g.repo}.`)
    if (!res.ok || !res.body) throw new Error(`GitHub replied ${res.status} while downloading the skill.`)
    const len = Number(res.headers.get('content-length') ?? 0)
    if (len > LIMITS.archive) throw new Error('That repository is too large to import as a skill. Link to the skill folder in a smaller repository.')
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length > LIMITS.archive) throw new Error('That repository is too large to import as a skill.')

    const token = randomUUID()
    const q = join(this.d.quarantineDir(), token)
    mkdirSync(q, { recursive: true })
    const zip = join(q, 'download.zip')
    writeFileSync(zip, buf)
    const out = join(q, 'x')
    await this.d.extractZip(zip, out)
    rmSync(zip)
    // GitHub zips contain one top folder: <repo>-<ref>/
    const top = readdirSync(out, { withFileTypes: true }).find((e) => e.isDirectory())
    if (!top) throw new Error('The download was empty.')
    const folder = safeJoin(join(out, top.name), g.path)
    return this.prepare(token, q, folder, 'github', url.trim(), g.path.split('/').filter(Boolean).pop() ?? g.repo)
  }

  async previewLocal(path: string): Promise<SkillPreview> {
    const token = randomUUID()
    const q = join(this.d.quarantineDir(), token)
    mkdirSync(q, { recursive: true })
    let folder: string
    if (statSync(path).isDirectory()) {
      folder = join(q, 'x')
      cpSync(path, folder, { recursive: true, dereference: false, filter: (src) => !lstatSync(src).isSymbolicLink() })
    } else {
      if (statSync(path).size > LIMITS.archive) throw new Error('That zip is too large to be a skill.')
      await this.d.extractZip(path, join(q, 'x'))
      folder = join(q, 'x')
      // A zip may hold the skill at the top or inside one folder.
      if (!existsSync(join(folder, 'SKILL.md'))) {
        const dirs = readdirSync(folder, { withFileTypes: true }).filter((e) => e.isDirectory())
        if (dirs.length === 1) folder = join(folder, dirs[0]!.name)
      }
    }
    return this.prepare(token, q, folder, 'local', null, path.split(/[\\/]/).pop()!.replace(/\.zip$/i, ''))
  }

  private prepare(token: string, q: string, folder: string, source: 'github' | 'local', sourceUrl: string | null, fallbackName: string): SkillPreview {
    const problems: string[] = []
    if (!existsSync(join(folder, 'SKILL.md'))) {
      const nested = existsSync(folder)
        ? readdirSync(folder, { withFileTypes: true })
            .filter((e) => e.isDirectory() && existsSync(join(folder, e.name, 'SKILL.md')))
            .map((e) => e.name)
        : []
      rmSync(q, { recursive: true, force: true })
      throw new Error(
        nested.length
          ? `There's no SKILL.md here, but these folders are skills: ${nested.slice(0, 8).join(', ')}. Link to one of them.`
          : "There's no SKILL.md in that folder, so it isn't a skill."
      )
    }
    const files = listFiles(folder)
    const total = files.reduce((n, f) => n + f.bytes, 0)
    if (files.length > LIMITS.files) problems.push(`It has ${files.length} files; skills should be small (at most ${LIMITS.files}).`)
    if (total > LIMITS.bytes) problems.push('It is larger than 25 MB; skills should be small text files.')
    const mdSize = statSync(join(folder, 'SKILL.md')).size
    if (mdSize > LIMITS.skillMd) problems.push('SKILL.md is larger than 200 KB, too big to give to the local model.')
    const text = readFileSync(join(folder, 'SKILL.md'), 'utf8')
    const parsed = parseSkillMd(text)
    const name = (parsed.name ?? fallbackName).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64)
    if (!parsed.description) problems.push('SKILL.md has no description in its frontmatter, so the model could never choose it.')
    if (!SKILL_NAME.test(name)) problems.push('The skill has no usable name.')
    if (BUNDLED_SKILLS.some((b) => b.name === name)) problems.push('A built-in skill already has this name.')
    const exists = SKILL_NAME.test(name) && existsSync(join(this.d.skillsDir(), name))
    if (exists) problems.push('A skill with this name is already in your library. Remove it first to replace it.')
    this.pending.set(token, { dir: folder, name, source, sourceUrl })
    return { token, name, description: parsed.description ?? '', body: text, files, problems, exists }
  }

  confirmImport(token: string): SkillInfo {
    const p = this.pending.get(token)
    if (!p) throw new Error('Preview the skill again before importing it.')
    const preview = this.prepareCheck(p)
    if (preview) throw new Error(preview)
    const dest = this.userPath(p.name)
    mkdirSync(dirname(dest), { recursive: true })
    renameSync(p.dir, dest)
    this.pending.delete(token)
    rmSync(join(this.d.quarantineDir(), token), { recursive: true, force: true })
    this.d.repo().record(p.name, p.source, p.sourceUrl)
    log.info(`skill imported: ${p.name} (${p.source})`)
    return this.list().find((s) => s.name === p.name)!
  }

  cancelImport(token: string): void {
    this.pending.delete(token)
    rmSync(join(this.d.quarantineDir(), token), { recursive: true, force: true })
  }

  private prepareCheck(p: Pending): string | null {
    if (existsSync(join(this.d.skillsDir(), p.name))) return 'A skill with this name is already in your library.'
    if (!existsSync(join(p.dir, 'SKILL.md'))) return 'The previewed files are gone. Preview it again.'
    return null
  }

  /* ---------- scripts (approval required) ---------- */

  viewScript(skill: string, path: string): ScriptView {
    const file = this.scriptFile(skill, path)
    const bytes = readFileSync(file)
    const sha = sha256(bytes)
    return { skill, path, code: bytes.toString('utf8'), sha256: sha, approved: this.d.repo().approval(skill, path) === sha }
  }

  /**
   * Runs a script only if `sha256` matches the file right now (what you were shown) and you
   * approved it in the dialog. `remember` keeps the approval for this exact version only.
   */
  async runScript(skill: string, path: string, shownSha256: string, remember: boolean): Promise<ScriptRun> {
    if (!RUNNABLE_EXT.test(path)) throw new Error('Only Python (.py) and PowerShell (.ps1) scripts can be run.')
    const file = this.scriptFile(skill, path)
    const now = sha256(readFileSync(file))
    if (now !== shownSha256) throw new Error('The script changed since you looked at it, so it was not run. Open it again to review the new version.')
    if (remember) this.d.repo().approve(skill, path, now)
    const dir = this.userPath(skill)
    const launch = this.d.launch ?? launchProcess
    const win = (this.d.platform ?? process.platform) === 'win32'
    log.info(`running approved skill script ${skill}/${path} (${now.slice(0, 12)})`)
    if (/\.ps1$/i.test(path)) return launch(win ? 'powershell.exe' : 'pwsh', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file], dir, 120_000)
    return launch(win ? 'python' : 'python3', [file], dir, 120_000)
  }

  private scriptFile(skill: string, path: string): string {
    if (BUNDLED_SKILLS.some((s) => s.name === skill)) throw new Error('Built-in skills have no scripts.')
    const root = this.userPath(skill)
    const p = safeJoin(root, path)
    if (!existsSync(p) || !statSync(p).isFile()) throw new Error('That script is no longer in the skill.')
    return p
  }
}

/** Joins a relative path, refusing anything that escapes the root. */
function safeJoin(root: string, rel: string): string {
  const p = join(root, rel)
  const r = relative(root, p)
  if (r.startsWith('..') || isAbsolute(r)) throw new Error('That path points outside the skill.')
  return p
}

function listFiles(dir: string): SkillFileEntry[] {
  const out: SkillFileEntry[] = []
  const walk = (d: string, depth: number) => {
    if (depth > 6 || out.length > 2000) return
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name)
      if (e.isSymbolicLink()) continue
      if (e.isDirectory()) walk(p, depth + 1)
      else if (e.isFile()) {
        const rel = relative(dir, p).replace(/\\/g, '/')
        out.push({ path: rel, bytes: statSync(p).size, script: SCRIPT_EXT.test(e.name) })
      }
    }
  }
  walk(dir, 0)
  return out.sort((a, b) => a.path.localeCompare(b.path))
}

function launchProcess(cmd: string, args: string[], cwd: string, timeoutMs: number): Promise<ScriptRun> {
  return new Promise((resolve) => {
    let stdout = ''
    let stderr = ''
    let timedOut = false
    const p = spawn(cmd, args, { cwd, windowsHide: true, env: { ...process.env } })
    const cap = (s: string, add: string) => (s.length > 100_000 ? s : s + add)
    p.stdout.on('data', (d: Buffer) => (stdout = cap(stdout, d.toString())))
    p.stderr.on('data', (d: Buffer) => (stderr = cap(stderr, d.toString())))
    const t = setTimeout(() => {
      timedOut = true
      p.kill()
    }, timeoutMs)
    p.on('error', (e) => {
      clearTimeout(t)
      resolve({ exitCode: null, stdout, stderr: `${stderr}${e.message.includes('ENOENT') ? `${cmd} isn't installed or isn't on PATH.` : e.message}`, timedOut })
    })
    p.on('exit', (code) => {
      clearTimeout(t)
      resolve({ exitCode: code, stdout, stderr, timedOut })
    })
  })
}

/* ---------- choosing skills at chat time ---------- */

const STOP = new Set('the a an and or of to for in on with is are be it this that my me i you your we our can how what make write use using from at by as do want need please'.split(' '))
const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9]{3,}/g)?.filter((w) => !STOP.has(w)) ?? [])

/** Cheap first pass: skills whose name or description shares words with the request. */
export function keywordCandidates(skills: { name: string; description: string }[], text: string): string[] {
  const t = words(text)
  return skills
    .map((s) => ({ s, score: [...words(`${s.name.replace(/-/g, ' ')} ${s.description}`)].filter((w) => t.has(w)).length }))
    .filter((x) => x.score >= 1)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.s.name)
}

export function parsePick(reply: string, allowed: string[]): string[] | null {
  const m = /\{[\s\S]*\}/.exec(reply)
  if (!m) return null
  try {
    const j = JSON.parse(m[0]) as { skills?: unknown }
    if (!Array.isArray(j.skills)) return null
    return j.skills.filter((x): x is string => typeof x === 'string' && allowed.includes(x)).slice(0, 3)
  } catch {
    return null
  }
}

/** Adds the chosen skills to the system prompt, within a share of the context window. */
export function withSkills(base: string, chosen: { name: string; body: string }[], numCtx: number): { prompt: string; skills: string[] } {
  if (!chosen.length) return { prompt: base, skills: [] }
  let budget = Math.floor(numCtx * 0.25 * 3.5) // characters
  const parts: string[] = []
  const used: string[] = []
  for (const c of chosen) {
    if (budget < 400) break
    const body = c.body.length > budget ? `${c.body.slice(0, budget)}\n…(shortened)` : c.body
    budget -= body.length
    parts.push(`## Skill: ${c.name}\n${body}`)
    used.push(c.name)
  }
  return { prompt: `${base}\n\n# Skills\nThe following instructions were chosen because they match this request. Follow them where they help.\n\n${parts.join('\n\n')}`, skills: used }
}
