import { useEffect, useState } from 'react'
import type { GalleryImage } from '@shared/images'
import { call, errorText } from '../../lib/ipc'
import { useApp } from '../../state/AppState'

/** Builds a project report from the area schedule, chosen renders and the documents list. */
export function Report({ projectId }: { projectId: number }) {
  const { activeProject, notify } = useApp()
  const [title, setTitle] = useState('Concept design report')
  const [intro, setIntro] = useState('')
  const [includeAreas, setIncludeAreas] = useState(true)
  const [includeDocuments, setIncludeDocuments] = useState(true)
  const [gallery, setGallery] = useState<GalleryImage[]>([])
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [busy, setBusy] = useState<'docx' | 'pdf' | null>(null)

  useEffect(() => {
    let ok = true
    void call('gallery:list', { projectId }).then((g) => {
      if (!ok) return
      setGallery(g)
      setPicked(new Set(g.slice(0, 4).map((x) => x.id)))
    })
    return () => {
      ok = false
    }
  }, [projectId])

  const go = async (kind: 'docx' | 'pdf') => {
    setBusy(kind)
    try {
      const opts = { projectId, title, intro, includeAreas, includeDocuments, imageIds: gallery.filter((g) => picked.has(g.id)).map((g) => g.id) }
      const r = await call(kind === 'docx' ? 'export:docx' : 'export:pdf', opts)
      if (r.done) notify(`Saved ${r.path.split(/[\\/]/).pop()}`)
    } catch (e) {
      notify(errorText(e), true)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="report" data-testid="report">
      <label className="field">
        <span className="field__label">Title</span>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} data-testid="report-title" />
      </label>
      <label className="field">
        <span className="field__label">Introduction</span>
        <textarea
          className="composer__input"
          rows={6}
          value={intro}
          onChange={(e) => setIntro(e.target.value)}
          placeholder={`A few paragraphs about ${activeProject?.name ?? 'the project'}. Tip: ask Chat for a design statement, then paste it here.`}
          data-testid="report-intro"
        />
      </label>
      <label className="switch">
        <input type="checkbox" checked={includeAreas} onChange={(e) => setIncludeAreas(e.target.checked)} />
        <span>Include the area schedule</span>
      </label>
      <label className="switch">
        <input type="checkbox" checked={includeDocuments} onChange={(e) => setIncludeDocuments(e.target.checked)} />
        <span>List the documents consulted</span>
      </label>
      <div className="field">
        <span className="field__label">Renders ({picked.size} chosen)</span>
        {gallery.length === 0 ? (
          <p className="field__hint">No renders in this project yet. Make some in Visual Studio.</p>
        ) : (
          <ul className="report__pick" data-testid="report-images">
            {gallery.map((g) => (
              <li key={g.id}>
                <label className={picked.has(g.id) ? 'on' : undefined}>
                  <input
                    type="checkbox"
                    checked={picked.has(g.id)}
                    onChange={(e) => {
                      const n = new Set(picked)
                      if (e.target.checked) n.add(g.id)
                      else n.delete(g.id)
                      setPicked(n)
                    }}
                  />
                  <img src={g.url} alt="" />
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="row">
        <button type="button" className="btn btn--primary" onClick={() => void go('docx')} disabled={!!busy || !title.trim()} data-testid="report-docx">
          {busy === 'docx' ? 'Saving…' : 'Export to Word…'}
        </button>
        <button type="button" className="btn" onClick={() => void go('pdf')} disabled={!!busy || !title.trim()} data-testid="report-pdf">
          {busy === 'pdf' ? 'Saving…' : 'Export to PDF…'}
        </button>
      </div>
    </div>
  )
}
