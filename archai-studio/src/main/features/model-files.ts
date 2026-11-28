/**
 * Finds and removes Flux model files in a ComfyUI models folder. Only files found
 * by the latest search can be removed, and only inside that models folder.
 */
import { randomUUID } from 'node:crypto'
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join, relative, isAbsolute } from 'node:path'
import { FLUX_FOLDERS, fluxKind, type FoundModelFile, type RemoveResult } from '@shared/models'

export class ModelFiles {
  private found = new Map<string, FoundModelFile>()
  private root: string | null = null

  constructor(private readonly trash: (path: string) => Promise<void>) {}

  findFlux(modelsDir: string): FoundModelFile[] {
    this.found.clear()
    this.root = modelsDir
    const out: FoundModelFile[] = []
    for (const folder of FLUX_FOLDERS) {
      const dir = join(modelsDir, folder)
      if (!existsSync(dir)) continue
      // The folder itself and one level of subfolders (people often group models).
      const walk = (d: string, depth: number) => {
        for (const e of readdirSync(d, { withFileTypes: true })) {
          const p = join(d, e.name)
          if (e.isDirectory() && depth < 1) walk(p, depth + 1)
          else if (e.isFile()) {
            const kind = fluxKind(folder, e.name)
            if (!kind) continue
            const f: FoundModelFile = { id: randomUUID(), name: e.name, folder: relative(modelsDir, d).replace(/\\/g, '/'), path: p, bytes: statSync(p).size, kind }
            this.found.set(f.id, f)
            out.push(f)
          }
        }
      }
      walk(dir, 0)
    }
    return out.sort((a, b) => b.bytes - a.bytes)
  }

  async remove(ids: string[], permanent: boolean): Promise<RemoveResult> {
    const result: RemoveResult = { removed: 0, freedBytes: 0, failed: [], toRecycleBin: !permanent }
    for (const id of ids) {
      const f = this.found.get(id)
      if (!f || !this.root) {
        result.failed.push({ name: id, reason: 'Search again first; the list is out of date.' })
        continue
      }
      const rel = relative(this.root, f.path)
      if (rel.startsWith('..') || isAbsolute(rel) || !existsSync(f.path)) {
        result.failed.push({ name: f.name, reason: 'It is no longer in the models folder.' })
        continue
      }
      try {
        if (permanent) rmSync(f.path)
        else await this.trash(f.path)
        result.removed++
        result.freedBytes += f.bytes
        this.found.delete(id)
      } catch (e) {
        result.failed.push({
          name: f.name,
          reason: permanent
            ? `Windows refused (${e instanceof Error ? e.message : 'unknown error'}). Close ComfyUI and try again.`
            : "Windows could not move it to the Recycle Bin (large files often don't fit). Use Delete permanently instead, or close ComfyUI and try again."
        })
      }
    }
    return result
  }
}
