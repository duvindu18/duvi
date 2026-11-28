/**
 * Documents: PDFs added to a project are read on this computer, split into
 * page-sized pieces, and indexed with a local embedding model. Questions are
 * answered from the closest pieces, with document and page citations.
 */
import { copyFileSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import documentsPrompt from '../../../resources/prompts/documents.md?raw'
import type { Citation, DocProgress, DocumentInfo } from '@shared/documents'
import type { DocumentsRepo } from '../db/documents-repo'
import type { ProjectsRepo } from '../db/projects-repo'
import { log } from '../log'
import type { OllamaClient } from '../services/ollama'
import { readPdfText } from '../services/pdf-text'

export const DOCUMENTS_PROMPT = documentsPrompt

/** About 800 tokens per piece; pieces never cross pages, so citations stay exact. */
export function chunkPage(text: string, size = 2800, overlap = 300): string[] {
  const t = text.replace(/\s+\n/g, '\n').trim()
  if (t.length <= size) return t ? [t] : []
  const out: string[] = []
  let start = 0
  while (start < t.length) {
    let end = Math.min(t.length, start + size)
    if (end < t.length) {
      // Prefer to break at a paragraph or sentence end.
      const slice = t.slice(start, end)
      const cut = Math.max(slice.lastIndexOf('\n\n'), slice.lastIndexOf('. '))
      if (cut > size * 0.5) end = start + cut + 1
    }
    out.push(t.slice(start, end).trim())
    if (end >= t.length) break
    start = Math.max(end - overlap, start + 1)
  }
  return out.filter(Boolean)
}

export interface DocumentsDeps {
  repo: () => DocumentsRepo
  projects: () => ProjectsRepo
  ollama: OllamaClient
  embedModel: () => string
  docsDir: () => string
  progress: (p: DocProgress) => void
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'project'

export class DocumentsService {
  private queue: Promise<void> = Promise.resolve()

  constructor(private readonly d: DocumentsDeps) {}

  /** Copies the PDF into the project's Documents folder (so it stays available), then indexes it in the background. */
  add(projectId: number, sourcePath: string): DocumentInfo {
    const project = this.d.projects().get(projectId)
    if (!project) throw new Error('That project no longer exists.')
    if (!/\.pdf$/i.test(sourcePath)) throw new Error('Only PDF files can be added.')
    if (statSync(sourcePath).size > 200_000_000) throw new Error('That PDF is larger than 200 MB.')
    const dir = join(this.d.docsDir(), `${slug(project.name)}-${project.id}`)
    mkdirSync(dir, { recursive: true })
    let name = basename(sourcePath)
    let dest = join(dir, name)
    for (let i = 2; existsSync(dest); i++) {
      name = basename(sourcePath).replace(/\.pdf$/i, ` (${i}).pdf`)
      dest = join(dir, name)
    }
    copyFileSync(sourcePath, dest)
    const doc = this.d.repo().add(projectId, name.replace(/\.pdf$/i, ''), dest)
    this.queue = this.queue.then(() => this.index(doc.id)).catch(() => undefined)
    return doc
  }

  /** Reads and indexes one document; one at a time, so the GPU isn't overloaded. */
  async index(docId: number): Promise<void> {
    const repo = this.d.repo()
    const doc = repo.get(docId)
    if (!doc) return
    const model = this.d.embedModel()
    try {
      this.d.progress({ docId, done: 0, total: 1, stage: 'reading' })
      const { pages, scanned } = await readPdfText(doc.path)
      if (scanned) {
        throw new Error("This PDF is a scan with no text in it, so it can't be searched. Save a text version of it (or run it through OCR in Acrobat), then add it again.")
      }
      const pieces = pages.flatMap((text, i) => chunkPage(text).map((t) => ({ page: i + 1, text: t })))
      repo.clearChunks(docId)
      const batch = 16
      for (let i = 0; i < pieces.length; i += batch) {
        const part = pieces.slice(i, i + batch)
        // nomic-embed-text works best with these prefixes; other models ignore them.
        const vecs = await this.d.ollama.embed(model, part.map((p) => `search_document: ${p.text}`))
        repo.addChunks(
          docId,
          part.map((p, j) => ({ ...p, embedding: vecs[j]! }))
        )
        this.d.progress({ docId, done: Math.min(i + batch, pieces.length), total: pieces.length, stage: 'embedding' })
      }
      repo.setStatus(docId, 'ready', { pages: pages.length, error: null, model })
      this.d.progress({ docId, done: pieces.length, total: pieces.length, stage: 'ready' })
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Unknown error'
      log.error(`indexing document ${docId} failed`, e)
      repo.setStatus(docId, 'failed', { error: msg })
      this.d.progress({ docId, done: 0, total: 0, stage: 'failed', message: msg })
    }
  }

  retry(docId: number): void {
    this.d.repo().setStatus(docId, 'indexing', { error: null })
    this.queue = this.queue.then(() => this.index(docId)).catch(() => undefined)
  }

  /** Removes the document from the project, and its copy in the Documents folder. The original you added is untouched. */
  remove(docId: number): void {
    const doc = this.d.repo().get(docId)
    if (!doc) return
    this.d.repo().remove(docId)
    if (doc.path.startsWith(this.d.docsDir())) rmSync(doc.path, { force: true })
  }

  /** Finds the closest pieces and builds the numbered sources for the model. */
  async sources(projectId: number, question: string, k = 6): Promise<{ augment: string; citations: Citation[] }> {
    const docs = this.d.repo().list(projectId)
    if (!docs.some((d) => d.status === 'ready')) throw new Error('Add a PDF to this project first, and wait until it shows Ready.')
    const [q] = await this.d.ollama.embed(this.d.embedModel(), [`search_query: ${question}`])
    const hits = this.d.repo().search(projectId, q!, k)
    if (!hits.length) throw new Error("The documents were indexed with a different embedding model. Click Re-read on each document, then ask again.")
    const citations: Citation[] = hits.map((h, i) => ({ n: i + 1, docId: h.documentId, name: h.name, page: h.page, quote: h.text.slice(0, 240) }))
    const augment = `Extracts from the project's documents:\n\n${hits
      .map((h, i) => `[${i + 1}] ${h.name}, p. ${h.page}\n"""\n${h.text}\n"""`)
      .join('\n\n')}\n\nAnswer from these extracts only, citing them as [Document name, p. N].`
    return { augment, citations }
  }
}
