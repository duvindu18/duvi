import { mkdtempSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { DocProgress } from '@shared/documents'
import { openDatabase } from '../../src/main/db/database'
import { DocumentsRepo } from '../../src/main/db/documents-repo'
import { ProjectsRepo } from '../../src/main/db/projects-repo'
import { chunkPage, DOCUMENTS_PROMPT, DocumentsService } from '../../src/main/features/documents'
import { setNetPolicy } from '../../src/main/net-guard'
import { OllamaClient } from '../../src/main/services/ollama'
import { startFakeOllama } from '../fakes/fake-ollama'
import type { FakeServer } from '../fakes/http-fake'
import { makePdf } from '../fakes/make-pdf'

const servers: FakeServer[] = []
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => s.close()))
})

describe('chunking', () => {
  it('keeps short pages whole and splits long ones with overlap, at sentence ends', () => {
    expect(chunkPage('Short page.')).toEqual(['Short page.'])
    expect(chunkPage('   ')).toEqual([])
    const long = Array.from({ length: 200 }, (_, i) => `Sentence number ${i} about setbacks.`).join(' ')
    const parts = chunkPage(long)
    expect(parts.length).toBeGreaterThan(2)
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(2800)
    expect(parts[0]!.endsWith('.')).toBe(true)
  })
})

async function setup(models = ['gpt-oss:20b', 'nomic-embed-text:latest']) {
  const ollama = await startFakeOllama({ models })
  servers.push(ollama)
  setNetPolicy({ loopbackPorts: [ollama.port] })
  const db = openDatabase(':memory:')
  const projects = new ProjectsRepo(db)
  const repo = new DocumentsRepo(db)
  const project = projects.create('Colombo Apartments')
  const dir = mkdtempSync(join(tmpdir(), 'archai-docs-'))
  const progress: DocProgress[] = []
  const svc = new DocumentsService({
    repo: () => repo,
    projects: () => projects,
    ollama: new OllamaClient(() => ollama.url),
    embedModel: () => 'nomic-embed-text',
    docsDir: () => join(dir, 'Documents'),
    progress: (p) => progress.push(p)
  })
  const pdf = (name: string, pages: string[]) => {
    const f = join(dir, name)
    writeFileSync(f, makePdf(pages))
    return f
  }
  return { svc, repo, project, progress, pdf, ollama, dir }
}

describe('documents', () => {
  it('copies, reads and indexes a PDF, then finds the right page with a citation', async () => {
    const env = await setup()
    const src = env.pdf('UDA Regulations.pdf', [
      'Part one. General provisions and definitions of plot, building and floor area.',
      'Setback from the road boundary shall be not less than 3 metres for residential buildings.',
      'Parking for apartments: one parking space for every dwelling unit.'
    ])
    const doc = env.svc.add(env.project.id, src)
    await expect.poll(() => env.repo.get(doc.id)?.status, { timeout: 15_000 }).toBe('ready')
    expect(env.repo.get(doc.id)!.pages).toBe(3)
    expect(existsSync(env.repo.get(doc.id)!.path)).toBe(true)
    expect(env.progress.at(-1)?.stage).toBe('ready')
    const { augment, citations } = await env.svc.sources(env.project.id, 'What is the setback from the road for residential buildings?')
    expect(citations[0]).toMatchObject({ n: 1, name: 'UDA Regulations', page: 2 })
    expect(augment).toContain('[1] UDA Regulations, p. 2')
    expect(augment).toContain('not less than 3 metres')
    const embedCalls = env.ollama.requests.filter((r) => r.path === '/api/embed').map((r) => JSON.parse(r.body) as { input: string[] })
    expect(embedCalls[0]!.input[0]).toMatch(/^search_document: /)
    expect(embedCalls.at(-1)!.input[0]).toMatch(/^search_query: /)
  })

  it('explains scanned PDFs and a missing embedding model', async () => {
    const env = await setup(['gpt-oss:20b'])
    const scanned = env.svc.add(env.project.id, env.pdf('scan.pdf', ['', '', '']))
    await expect.poll(() => env.repo.get(scanned.id)?.status, { timeout: 15_000 }).toBe('failed')
    expect(env.repo.get(scanned.id)!.error).toMatch(/scan with no text/)
    const real = env.svc.add(env.project.id, env.pdf('brief.pdf', ['The client wants four bedrooms and a courtyard garden facing east.']))
    await expect.poll(() => env.repo.get(real.id)?.status, { timeout: 15_000 }).toBe('failed')
    expect(env.repo.get(real.id)!.error).toMatch(/ollama pull nomic-embed-text/)
  })

  it('asks for a ready document first, and never answers from nothing', async () => {
    const env = await setup()
    await expect(env.svc.sources(env.project.id, 'anything')).rejects.toThrow(/Add a PDF/)
  })

  it('removing a document deletes only its copy, never your original', async () => {
    const env = await setup()
    const src = env.pdf('brief.pdf', ['Brief with enough words to count as a real text page for the reader.'])
    const doc = env.svc.add(env.project.id, src)
    await expect.poll(() => env.repo.get(doc.id)?.status, { timeout: 15_000 }).toBe('ready')
    const copy = env.repo.get(doc.id)!.path
    env.svc.remove(doc.id)
    expect(existsSync(copy)).toBe(false)
    expect(existsSync(src)).toBe(true)
  })

  it('the answer rules require page citations and a verification note', () => {
    expect(DOCUMENTS_PROMPT).toContain('[Document name, p. N]')
    expect(DOCUMENTS_PROMPT).toContain("don't cover this")
    expect(DOCUMENTS_PROMPT).toMatch(/Check this against the full, current document/)
  })
})
