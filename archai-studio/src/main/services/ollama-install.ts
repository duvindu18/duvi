/**
 * Health of a per-user Ollama install on Windows. Newer Ollama (0.40 and later)
 * runs models through llama-server.exe; if that file is missing (for example
 * quarantined by antivirus, or a half-finished install) Ollama starts but can't
 * load any model.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

export interface OllamaInstall {
  dir: string
  exe: boolean
  runner: boolean
}

/** The places Ollama itself looks for llama-server.exe (from its own error message). */
export function runnerPaths(dir: string): string[] {
  return [join(dir, 'llama-server.exe'), join(dir, 'lib', 'ollama', 'llama-server.exe'), join(dir, 'build', 'lib', 'ollama', 'llama-server.exe')]
}

export function defaultOllamaDir(env: NodeJS.ProcessEnv = process.env): string | null {
  return env.LOCALAPPDATA ? join(env.LOCALAPPDATA, 'Programs', 'Ollama') : null
}

export function inspectOllama(dir: string | null, exists: (p: string) => boolean = existsSync): OllamaInstall | null {
  if (!dir) return null
  return { dir, exe: exists(join(dir, 'ollama.exe')), runner: runnerPaths(dir).some((p) => exists(p)) }
}

/** True for Ollama versions that need llama-server.exe (0.40 and later). */
export function needsRunner(version: string): boolean {
  const m = /^(\d+)\.(\d+)/.exec(version)
  if (!m) return false
  const major = Number(m[1])
  const minor = Number(m[2])
  return major > 0 || minor >= 40
}

export const BROKEN_OLLAMA_TEXT =
  "Ollama is installed but incomplete: llama-server.exe, which it needs to run any model, is missing. Quit Ollama from the tray, then check Windows Security → Virus & threat protection → Protection history and restore llama-server.exe if it was quarantined. Otherwise reinstall Ollama (Settings → Downloads, or ollama.com)."
