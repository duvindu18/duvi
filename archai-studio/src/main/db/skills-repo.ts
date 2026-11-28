import type { Db } from './database'

export class SkillsRepo {
  constructor(private readonly db: Db) {}

  state(): Map<string, { enabled: boolean; source: string; sourceUrl: string | null }> {
    const rows = this.db.prepare('SELECT * FROM skills_state').all() as { name: string; enabled: number; source: string; source_url: string | null }[]
    return new Map(rows.map((r) => [r.name, { enabled: r.enabled === 1, source: r.source, sourceUrl: r.source_url }]))
  }

  record(name: string, source: string, sourceUrl: string | null): void {
    this.db
      .prepare('INSERT INTO skills_state (name, source, source_url) VALUES (?, ?, ?) ON CONFLICT(name) DO UPDATE SET source = excluded.source, source_url = excluded.source_url')
      .run(name, source, sourceUrl)
  }

  setEnabled(name: string, enabled: boolean, source: string): void {
    this.db
      .prepare('INSERT INTO skills_state (name, enabled, source) VALUES (?, ?, ?) ON CONFLICT(name) DO UPDATE SET enabled = excluded.enabled')
      .run(name, enabled ? 1 : 0, source)
  }

  forget(name: string): void {
    this.db.prepare('DELETE FROM skills_state WHERE name = ?').run(name)
    this.db.prepare('DELETE FROM skill_script_approvals WHERE skill = ?').run(name)
  }

  approval(skill: string, path: string): string | null {
    const r = this.db.prepare('SELECT sha256 FROM skill_script_approvals WHERE skill = ? AND path = ?').get(skill, path) as { sha256: string } | undefined
    return r?.sha256 ?? null
  }

  approve(skill: string, path: string, sha256: string): void {
    this.db
      .prepare('INSERT INTO skill_script_approvals (skill, path, sha256) VALUES (?, ?, ?) ON CONFLICT(skill, path) DO UPDATE SET sha256 = excluded.sha256, approved_at = excluded.approved_at')
      .run(skill, path, sha256)
  }
}
