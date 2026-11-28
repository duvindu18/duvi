import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { parseGithubUrl, parseSkillMd } from '@shared/skills'
import { openDatabase } from '../../src/main/db/database'
import { SkillsRepo } from '../../src/main/db/skills-repo'
import { BUNDLED_SKILLS, keywordCandidates, parsePick, SkillsService, withSkills } from '../../src/main/features/skills'
import { extractZip, sevenZipPath } from '../../src/main/services/win-tools'
import { startFake, type FakeServer } from '../fakes/http-fake'

const servers: FakeServer[] = []
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => s.close()))
})
const tmp = () => mkdtempSync(join(tmpdir(), 'archai-skills-'))

function makeSkill(dir: string, name: string, extra: Record<string, string> = {}) {
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'SKILL.md'), `---\nname: ${name}\ndescription: Area schedules for apartments, totals by floor in m2.\n---\n\n# ${name}\nUse tables.`)
  for (const [p, t] of Object.entries(extra)) {
    mkdirSync(join(dir, p, '..'), { recursive: true })
    writeFileSync(join(dir, p), t)
  }
}

function service(over: Partial<ConstructorParameters<typeof SkillsService>[0]> = {}) {
  const data = tmp()
  const repo = new SkillsRepo(openDatabase(':memory:'))
  const svc = new SkillsService({ repo: () => repo, skillsDir: () => join(data, 'Skills'), quarantineDir: () => join(data, 'q'), fetch, extractZip, ...over })
  return { svc, data, repo }
}

describe('SKILL.md and links', () => {
  it('reads frontmatter, including folded descriptions', () => {
    expect(parseSkillMd('---\nname: a-b\ndescription: "Does x"\n---\nBody')).toEqual({ name: 'a-b', description: 'Does x', body: 'Body' })
    expect(parseSkillMd('---\nname: x\ndescription: >\n  line one\n  line two\n---\n').description).toBe('line one line two')
    expect(parseSkillMd('no frontmatter').name).toBeNull()
  })
  it('understands GitHub folder and file links, and nothing else', () => {
    expect(parseGithubUrl('https://github.com/anthropics/skills/tree/main/skills/docx')).toEqual({ owner: 'anthropics', repo: 'skills', ref: 'main', path: 'skills/docx' })
    expect(parseGithubUrl('https://github.com/o/r/blob/main/a/SKILL.md')?.path).toBe('a')
    expect(parseGithubUrl('https://github.com/o/r')).toEqual({ owner: 'o', repo: 'r', ref: null, path: '' })
    expect(parseGithubUrl('http://github.com/o/r')).toBeNull()
    expect(parseGithubUrl('https://gitlab.com/o/r')).toBeNull()
    expect(parseGithubUrl('https://github.com/o/r/issues/1')).toBeNull()
  })
})

describe('bundled starter skills', () => {
  it('ships the four requested skills with names and pushy descriptions', () => {
    expect(BUNDLED_SKILLS.map((s) => s.name).sort()).toEqual(['architectural-render-prompts', 'design-statement-writing', 'dynamo-pyrevit-scripting', 'grasshopper-scripting'])
    for (const s of BUNDLED_SKILLS) {
      expect(s.description.length).toBeGreaterThan(80)
      expect(s.body.length).toBeGreaterThan(500)
    }
    expect(service().svc.list().filter((s) => s.source === 'bundled').every((s) => s.enabled)).toBe(true)
  })
})

describe('importing', () => {
  it('previews a local folder, flags scripts, imports, and refuses duplicates', async () => {
    const { svc } = service()
    const src = join(tmp(), 'area-schedules')
    makeSkill(src, 'area-schedules', { 'scripts/total.py': 'print("hi")', 'notes/readme.txt': 'x' })
    const p = await svc.previewLocal(src)
    expect(p.name).toBe('area-schedules')
    expect(p.problems).toEqual([])
    expect(p.files.filter((f) => f.script).map((f) => f.path)).toEqual(['scripts/total.py'])
    const s = svc.confirmImport(p.token)
    expect(s.scripts).toEqual([{ path: 'scripts/total.py', runnable: true }])
    const again = await svc.previewLocal(src)
    expect(again.problems.join(' ')).toMatch(/already in your library/)
    expect(() => svc.confirmImport(again.token)).toThrow(/already/)
  })

  it('explains folders without SKILL.md, or with several skills inside', async () => {
    const { svc } = service()
    const repo = tmp()
    makeSkill(join(repo, 'one'), 'one')
    makeSkill(join(repo, 'two'), 'two')
    await expect(svc.previewLocal(repo)).rejects.toThrow(/these folders are skills: one, two/)
    await expect(svc.previewLocal(tmp())).rejects.toThrow(/no SKILL.md/)
  })

  it('imports from a zip', async () => {
    const { svc } = service()
    const dir = tmp()
    makeSkill(join(dir, 'zipped-skill'), 'zipped-skill')
    execFileSync(sevenZipPath(), ['a', '-tzip', join(dir, 's.zip'), 'zipped-skill'], { cwd: dir })
    const p = await svc.previewLocal(join(dir, 's.zip'))
    expect(p.name).toBe('zipped-skill')
    svc.confirmImport(p.token)
    expect(svc.list().some((s) => s.name === 'zipped-skill')).toBe(true)
  })

  it('downloads a folder from a GitHub repository zip (only that folder)', async () => {
    const dir = tmp()
    makeSkill(join(dir, 'skills-main', 'skills', 'site-analysis'), 'site-analysis', { 'reference.md': 'ref' })
    makeSkill(join(dir, 'skills-main', 'skills', 'other'), 'other')
    execFileSync(sevenZipPath(), ['a', '-tzip', join(dir, 'repo.zip'), 'skills-main'], { cwd: dir })
    const zip = readFileSync(join(dir, 'repo.zip'))
    const gh = await startFake({
      'GET /repos/o/skills': (_q, res) => res.writeHead(200, { 'content-type': 'application/json' }).end('{"default_branch":"main"}'),
      'GET /o/skills/zip/main': (_q, res) => res.writeHead(200, { 'content-type': 'application/zip' }).end(zip)
    })
    servers.push(gh)
    const { svc } = service({ bases: { api: gh.url, codeload: gh.url } })
    const p = await svc.previewGithub('https://github.com/o/skills/tree/main/skills/site-analysis')
    expect(p.name).toBe('site-analysis')
    expect(p.files.map((f) => f.path)).toEqual(['reference.md', 'SKILL.md'])
    await expect(svc.previewGithub('https://github.com/o/skills/tree/main/../../etc')).rejects.toThrow()
    const root = await svc.previewGithub('https://github.com/o/skills/tree/main/skills').catch((e: Error) => e.message)
    expect(root).toMatch(/other, site-analysis|site-analysis, other/)
  })

  it('removes imported skills but never built-in ones', async () => {
    const { svc, data } = service()
    const src = join(tmp(), 'x-skill')
    makeSkill(src, 'x-skill')
    svc.confirmImport((await svc.previewLocal(src)).token)
    svc.remove('x-skill')
    expect(existsSync(join(data, 'Skills', 'x-skill'))).toBe(false)
    expect(() => svc.remove('design-statement-writing')).toThrow(/switched off/)
  })
})

describe('skill scripts need approval', () => {
  async function withScript() {
    const calls: string[][] = []
    const env = service({ launch: async (cmd, args) => (calls.push([cmd, ...args]), { exitCode: 0, stdout: 'ok', stderr: '', timedOut: false }), platform: 'win32' })
    const src = join(tmp(), 'tool')
    makeSkill(src, 'tool', { 'run.py': 'print(1)', 'tool.exe': 'MZ' })
    env.svc.confirmImport((await env.svc.previewLocal(src)).token)
    return { ...env, calls }
  }

  it('runs only the exact code you were shown', async () => {
    const env = await withScript()
    const view = env.svc.viewScript('tool', 'run.py')
    expect(view.code).toBe('print(1)')
    expect(view.approved).toBe(false)
    // The file changes after you looked at it: refused.
    writeFileSync(join(env.data, 'Skills', 'tool', 'run.py'), 'import os; os.remove("x")')
    await expect(env.svc.runScript('tool', 'run.py', view.sha256, false)).rejects.toThrow(/changed since you looked/)
    expect(env.calls).toHaveLength(0)
    const fresh = env.svc.viewScript('tool', 'run.py')
    const r = await env.svc.runScript('tool', 'run.py', fresh.sha256, true)
    expect(r.stdout).toBe('ok')
    expect(env.calls[0]![0]).toBe('python')
    expect(env.svc.viewScript('tool', 'run.py').approved).toBe(true)
  })

  it('never runs other file types, and refuses paths outside the skill', async () => {
    const env = await withScript()
    await expect(env.svc.runScript('tool', 'tool.exe', 'a'.repeat(64), false)).rejects.toThrow(/Only Python/)
    expect(() => env.svc.viewScript('tool', '../../settings.json')).toThrow(/outside/)
    expect(() => env.svc.viewScript('../x', 'run.py')).toThrow()
  })
})

describe('choosing skills at chat time', () => {
  const skills = BUNDLED_SKILLS.map((s) => ({ name: s.name, description: s.description }))
  it("shortlists by words, then reads the model's choice safely", () => {
    expect(keywordCandidates(skills, 'Write a design statement for a courtyard house in Kandy')[0]).toBe('design-statement-writing')
    expect(keywordCandidates(skills, 'Dynamo script to list doors in Revit')[0]).toBe('dynamo-pyrevit-scripting')
    expect(keywordCandidates(skills, 'hello')).toEqual([])
    expect(parsePick('Sure {"skills": ["design-statement-writing", "made-up"]}', ['design-statement-writing'])).toEqual(['design-statement-writing'])
    expect(parsePick('no json', ['a'])).toBeNull()
  })
  it('adds chosen skills to the system prompt within a quarter of the context', () => {
    const r = withSkills('BASE', [{ name: 'a', body: 'x'.repeat(50_000) }, { name: 'b', body: 'short' }], 8192)
    expect(r.prompt.startsWith('BASE')).toBe(true)
    expect(r.prompt).toContain('## Skill: a')
    expect(r.prompt.length).toBeLessThan(8192 * 0.25 * 3.5 + 500)
    expect(r.skills).toContain('a')
    expect(withSkills('BASE', [], 8192)).toEqual({ prompt: 'BASE', skills: [] })
  })
})
