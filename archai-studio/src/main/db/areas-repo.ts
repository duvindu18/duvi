import type { AreaRow } from '@shared/exports'
import type { Db } from './database'

export class AreasRepo {
  constructor(private readonly db: Db) {}

  list(projectId: number): AreaRow[] {
    return this.db.prepare('SELECT level, room, use, area FROM area_rows WHERE project_id = ? ORDER BY sort').all(projectId) as AreaRow[]
  }

  /** Replaces the project's schedule in one step. */
  save(projectId: number, rows: AreaRow[]): void {
    const ins = this.db.prepare('INSERT INTO area_rows (project_id, sort, level, room, use, area) VALUES (?, ?, ?, ?, ?, ?)')
    this.db.transaction(() => {
      this.db.prepare('DELETE FROM area_rows WHERE project_id = ?').run(projectId)
      rows.forEach((r, i) => ins.run(projectId, i, r.level, r.room, r.use, r.area))
    })()
  }
}
