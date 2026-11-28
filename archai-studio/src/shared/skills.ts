/** Agent Skills format: a folder with SKILL.md (YAML frontmatter name + description) and optional files. */

export interface SkillScript {
  /** Path inside the skill folder, with forward slashes. */
  path: string
  /** Only Python and PowerShell scripts can be run, and only after approval. */
  runnable: boolean
}

export interface SkillInfo {
  name: string
  description: string
  source: 'bundled' | 'github' | 'local'
  sourceUrl: string | null
  enabled: boolean
  scripts: SkillScript[]
}

export interface SkillFileEntry {
  path: string
  bytes: number
  script: boolean
}

export interface SkillPreview {
  token: string
  name: string
  description: string
  /** SKILL.md text, shown before import. */
  body: string
  files: SkillFileEntry[]
  /** Plain-language reasons it can't be imported (empty = OK). */
  problems: string[]
  exists: boolean
}

export interface ScriptView {
  skill: string
  path: string
  code: string
  sha256: string
  approved: boolean
}

export interface ScriptRun {
  exitCode: number | null
  stdout: string
  stderr: string
  timedOut: boolean
}

export const SCRIPT_EXT = /\.(py|ps1|sh|bat|cmd|js|mjs|vbs|exe|com|msi|jar)$/i
export const RUNNABLE_EXT = /\.(py|ps1)$/i
export const SKILL_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/

/** Minimal YAML frontmatter reader for name/description (single-line, quoted or folded with > or |). */
export function parseSkillMd(text: string): { name: string | null; description: string | null; body: string } {
  const m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text)
  if (!m) return { name: null, description: null, body: text }
  const fm = m[1]!
  const read = (key: string): string | null => {
    const lines = fm.split(/\r?\n/)
    const i = lines.findIndex((l) => new RegExp(`^${key}\\s*:`).test(l))
    if (i < 0) return null
    let v = lines[i]!.replace(new RegExp(`^${key}\\s*:\\s*`), '')
    if (v === '>' || v === '|' || v === '>-' || v === '|-' || v === '') {
      const more: string[] = []
      for (let j = i + 1; j < lines.length && /^\s+\S/.test(lines[j]!); j++) more.push(lines[j]!.trim())
      v = more.join(v.startsWith('|') ? '\n' : ' ')
    }
    v = v.trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    return v || null
  }
  return { name: read('name'), description: read('description'), body: m[2]!.trim() }
}

/** Parses github.com links to a skill folder. */
export function parseGithubUrl(raw: string): { owner: string; repo: string; ref: string | null; path: string } | null {
  let u: URL
  try {
    u = new URL(raw.trim())
  } catch {
    return null
  }
  if (u.protocol !== 'https:' || u.hostname !== 'github.com') return null
  const parts = u.pathname.split('/').filter(Boolean)
  if (parts.length < 2) return null
  const [owner, repoRaw, kind, ref, ...rest] = parts
  const repo = repoRaw!.replace(/\.git$/, '')
  if (!/^[\w.-]+$/.test(owner!) || !/^[\w.-]+$/.test(repo)) return null
  if (!kind) return { owner: owner!, repo, ref: null, path: '' }
  if ((kind === 'tree' || kind === 'blob') && ref) {
    let path = rest.join('/')
    if (kind === 'blob' && /(^|\/)SKILL\.md$/i.test(path)) path = path.replace(/\/?SKILL\.md$/i, '')
    return { owner: owner!, repo, ref, path }
  }
  return null
}
