import type { DocumentInfo } from '@shared/documents'
import type { Db } from './database'

interface Row {
  id: number
  project_id: number
  name: string
  path: string
  pages: number
  status: DocumentInfo['status']
  error: string | null
  model: string | null
  created_at: string
}

const to = (r: Row): DocumentInfo => ({ id: r.id, projectId: r.project_id, name: r.name, pages: r.pages, status: r.status, error: r.error, createdAt: r.created_at })

export interface ChunkHit {
  documentId: number
  name: string
  page: number
  text: string
  score: number
}

export const toBlob = (v: number[]) => Buffer.from(new Float32Array(v).buffer)
const fromBlob = (b: Buffer) => new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4)

export class DocumentsRepo {
  constructor(private readonly db: Db) {}

  list(projectId: number): DocumentInfo[] {
    return (this.db.prepare('SELECT * FROM documents WHERE project_id = ? ORDER BY created_at DESC, id DESC').all(projectId) as Row[]).map(to)
  }

  get(id: number): (DocumentInfo & { path: string; model: string | null }) | null {
    const r = this.db.prepare('SELECT * FROM documents WHERE id = ?').get(id) as Row | undefined
    return r ? { ...to(r), path: r.path, model: r.model } : null
  }

  add(projectId: number, name: string, path: string): DocumentInfo {
    const info = this.db.prepare('INSERT INTO documents (project_id, name, path) VALUES (?, ?, ?)').run(projectId, name, path)
    return this.get(Number(info.lastInsertRowid))!
  }

  setStatus(id: number, status: DocumentInfo['status'], extra: { pages?: number; error?: string | null; model?: string } = {}): void {
    const cur = this.get(id)
    if (!cur) return
    this.db
      .prepare('UPDATE documents SET status = ?, pages = ?, error = ?, model = ? WHERE id = ?')
      .run(status, extra.pages ?? cur.pages, extra.error === undefined ? cur.error : extra.error, extra.model ?? cur.model, id)
  }

  addChunks(documentId: number, chunks: { page: number; text: string; embedding: number[] }[]): void {
    const ins = this.db.prepare('INSERT INTO chunks (document_id, page, text, embedding) VALUES (?, ?, ?, ?)')
    this.db.transaction(() => {
      for (const c of chunks) ins.run(documentId, c.page, c.text, toBlob(c.embedding))
    })()
  }

  clearChunks(documentId: number): void {
    this.db.prepare('DELETE FROM chunks WHERE document_id = ?').run(documentId)
  }

  remove(id: number): void {
    this.db.prepare('DELETE FROM chunks WHERE document_id = ?').run(id)
    this.db.prepare('DELETE FROM documents WHERE id = ?').run(id)
  }

  /** Cosine similarity over every ready chunk in the project. Fast enough for thousands of pages. */
  search(projectId: number, query: number[], k: number, docIds?: number[]): ChunkHit[] {
    const q = new Float32Array(query)
    let qn = 0
    for (const x of q) qn += x * x
    qn = Math.sqrt(qn) || 1
    const rows = this.db
      .prepare(
        `SELECT c.document_id, c.page, c.text, c.embedding, d.name FROM chunks c JOIN documents d ON d.id = c.document_id WHERE d.project_id = ? AND d.status = 'ready'`
      )
      .all(projectId) as { document_id: number; page: number; text: string; embedding: Buffer; name: string }[]
    const hits: ChunkHit[] = []
    for (const r of rows) {
      if (docIds && !docIds.includes(r.document_id)) continue
      const v = fromBlob(r.embedding)
      if (v.length !== q.length) continue
      let dot = 0
      let vn = 0
      for (let i = 0; i < v.length; i++) {
        dot += v[i]! * q[i]!
        vn += v[i]! * v[i]!
      }
      hits.push({ documentId: r.document_id, name: r.name, page: r.page, text: r.text, score: dot / (qn * (Math.sqrt(vn) || 1)) })
    }
    return hits.sort((a, b) => b.score - a.score).slice(0, k)
  }
}
