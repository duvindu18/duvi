import { useEffect, useRef, useState } from 'react'
import { levelTotals, type AreaRow } from '@shared/exports'
import { call, errorText } from '../../lib/ipc'
import { useApp } from '../../state/AppState'

const blank = (level = ''): AreaRow => ({ level, room: '', use: '', area: 0 })
const fmt = (n: number) => n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** A simple area schedule per project; saved as you type, exported to Excel with live totals. */
export function AreaSchedule({ projectId }: { projectId: number }) {
  const { notify } = useApp()
  const [rows, setRows] = useState<AreaRow[]>([])
  const [areaText, setAreaText] = useState<string[]>([])
  const saveTimer = useRef<number | null>(null)

  useEffect(() => {
    let ok = true
    void call('areas:get', { projectId }).then((r) => {
      if (!ok) return
      setRows(r)
      setAreaText(r.map((x) => String(x.area)))
    })
    return () => {
      ok = false
    }
  }, [projectId])

  const persist = (next: AreaRow[]) => {
    setRows(next)
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => void call('areas:save', { projectId, rows: next }).catch((e: unknown) => notify(errorText(e), true)), 400)
  }
  const update = (i: number, patch: Partial<AreaRow>) => persist(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const add = () => {
    persist([...rows, blank(rows.at(-1)?.level ?? 'Ground floor')])
    setAreaText((t) => [...t, ''])
  }
  const remove = (i: number) => {
    persist(rows.filter((_, j) => j !== i))
    setAreaText((t) => t.filter((_, j) => j !== i))
  }
  const total = rows.reduce((n, r) => n + r.area, 0)

  const exportXlsx = async () => {
    try {
      if (saveTimer.current) {
        window.clearTimeout(saveTimer.current)
        await call('areas:save', { projectId, rows })
      }
      const r = await call('export:xlsx', { projectId })
      if (r.done) notify(`Saved ${r.path.split(/[\\/]/).pop()}`)
    } catch (e) {
      notify(errorText(e), true)
    }
  }

  return (
    <div className="areas" data-testid="area-schedule">
      <p className="field__hint">Areas in m². Saved as you type. The Excel file has live formulas for level totals and the grand total.</p>
      <table className="areas__table">
        <thead>
          <tr>
            <th>Level</th>
            <th>Room</th>
            <th>Use</th>
            <th className="n">Area (m²)</th>
            <th aria-label="Remove" />
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} data-testid={`area-row-${i}`}>
              <td><input className="input" value={r.level} onChange={(e) => update(i, { level: e.target.value })} aria-label="Level" /></td>
              <td><input className="input" value={r.room} onChange={(e) => update(i, { room: e.target.value })} aria-label="Room" /></td>
              <td><input className="input" value={r.use} onChange={(e) => update(i, { use: e.target.value })} aria-label="Use" /></td>
              <td>
                <input
                  className="input n"
                  inputMode="decimal"
                  value={areaText[i] ?? ''}
                  aria-label="Area in square metres"
                  onChange={(e) => {
                    const t = e.target.value
                    setAreaText((all) => all.map((x, j) => (j === i ? t : x)))
                    const v = Number(t.replace(/,/g, ''))
                    if (Number.isFinite(v) && v >= 0) update(i, { area: v })
                  }}
                />
              </td>
              <td><button type="button" className="btn btn--quiet" onClick={() => remove(i)} aria-label={`Remove row ${i + 1}`}>×</button></td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          {levelTotals(rows).map((l) => (
            <tr key={l.level} className="areas__sub">
              <td colSpan={3}>{l.level} total</td>
              <td className="n">{fmt(l.area)}</td>
              <td />
            </tr>
          ))}
          <tr className="areas__tot">
            <td colSpan={3}>Total</td>
            <td className="n" data-testid="area-total">{fmt(total)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
      <div className="row" style={{ marginTop: 12 }}>
        <button type="button" className="btn" onClick={add} data-testid="area-add">Add a room</button>
        <button type="button" className="btn btn--primary" onClick={() => void exportXlsx()} data-testid="area-export">Export to Excel…</button>
      </div>
    </div>
  )
}
