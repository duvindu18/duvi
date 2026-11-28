import { z } from 'zod'

export interface AreaRow {
  level: string
  room: string
  use: string
  area: number
}

export const AreaRowSchema = z
  .object({
    level: z.string().trim().max(60),
    room: z.string().trim().max(120),
    use: z.string().trim().max(60),
    area: z.number().min(0).max(1_000_000)
  })
  .strict()

export const ReportOptionsSchema = z
  .object({
    projectId: z.number().int().positive(),
    title: z.string().trim().min(1, 'Give the report a title.').max(150),
    intro: z.string().max(20_000),
    includeAreas: z.boolean(),
    imageIds: z.array(z.number().int().positive()).max(40),
    includeDocuments: z.boolean()
  })
  .strict()
export type ReportOptions = z.input<typeof ReportOptionsSchema>

/** Level totals in the order levels first appear (for previews; the spreadsheet uses formulas). */
export function levelTotals(rows: AreaRow[]): { level: string; area: number }[] {
  const out = new Map<string, number>()
  for (const r of rows) out.set(r.level || '(no level)', (out.get(r.level || '(no level)') ?? 0) + r.area)
  return [...out].map(([level, area]) => ({ level, area }))
}
