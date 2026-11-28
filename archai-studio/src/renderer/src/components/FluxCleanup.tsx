import { useEffect, useRef, useState } from 'react'
import { formatBytes } from '@shared/downloads'
import type { FoundModelFile } from '@shared/models'
import { call, errorText } from '../lib/ipc'
import { useApp } from '../state/AppState'

const KIND: Record<FoundModelFile['kind'], string> = {
  model: 'Flux model',
  'text-encoder': 'Text encoder (used by Flux; also by SD3, if you have it)',
  vae: 'Flux VAE'
}

/** Settings: find Flux files in ComfyUI's models folder and remove the ones you tick. */
export function FluxCleanup() {
  const { notify, updateSettings, settings } = useApp()
  const [files, setFiles] = useState<FoundModelFile[] | null>(null)
  const [modelsDir, setModelsDir] = useState<string | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [confirm, setConfirm] = useState<'trash' | 'delete' | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const search = async () => {
    setMessage(null)
    try {
      const r = await call('models:findFlux')
      setModelsDir(r.modelsDir)
      setFiles(r.files)
      setPicked(new Set(r.files.map((f) => f.id)))
    } catch (e) {
      setMessage(errorText(e))
    }
  }

  const chosen = (files ?? []).filter((f) => picked.has(f.id))
  const total = chosen.reduce((n, f) => n + f.bytes, 0)

  const remove = async (permanent: boolean) => {
    setBusy(true)
    try {
      const r = await call('models:remove', { ids: chosen.map((f) => f.id), permanent })
      setConfirm(null)
      const freed = formatBytes(r.freedBytes)
      if (r.removed > 0) {
        notify(permanent ? `Deleted ${r.removed} files and freed ${freed}.` : `Moved ${r.removed} files (${freed}) to the Recycle Bin. Empty it to free the space.`)
        if (settings?.images.showFlux) await updateSettings({ images: { showFlux: false } })
      }
      setMessage(r.failed.length ? r.failed.map((f) => `${f.name}: ${f.reason}`).join(' ') : null)
      await search()
    } catch (e) {
      setMessage(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flux-clean" data-testid="flux-cleanup">
      <div className="row">
        <button type="button" className="btn" onClick={() => void search()} data-testid="flux-find">
          {files ? 'Search again' : 'Find Flux files'}
        </button>
      </div>
      {files && !modelsDir && (
        <p className="field__warn">
          ArchAI Studio doesn't know where your ComfyUI models folder is. Choose your ComfyUI folder in Settings → Downloads first.
        </p>
      )}
      {files && modelsDir && files.length === 0 && <p className="field__hint" data-testid="flux-none">No Flux files in {modelsDir}.</p>}
      {files && files.length > 0 && (
        <>
          <ul className="dl-list" data-testid="flux-files">
            {files.map((f) => (
              <li key={f.id} className="dl-item">
                <label className="dl-item__main">
                  <input
                    type="checkbox"
                    checked={picked.has(f.id)}
                    onChange={(e) => {
                      const next = new Set(picked)
                      if (e.target.checked) next.add(f.id)
                      else next.delete(f.id)
                      setPicked(next)
                    }}
                  />
                  <span>
                    <span className="dl-item__name">{f.name}</span>
                    <span className="dl-item__meta">
                      {formatBytes(f.bytes)} · {KIND[f.kind]} · models/{f.folder}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <p className="field__hint" data-testid="flux-total">
            {chosen.length} of {files.length} ticked, {formatBytes(total)} in total.
          </p>
          <div className="row">
            <button type="button" className="btn" disabled={!chosen.length || busy} onClick={() => setConfirm('trash')} data-testid="flux-trash">
              Move to Recycle Bin…
            </button>
            <button type="button" className="btn btn--danger" disabled={!chosen.length || busy} onClick={() => setConfirm('delete')} data-testid="flux-delete">
              Delete permanently…
            </button>
          </div>
        </>
      )}
      {message && <p className="msg__error" role="alert">{message}</p>}
      {confirm && <ConfirmRemove files={chosen} total={total} permanent={confirm === 'delete'} busy={busy} onCancel={() => setConfirm(null)} onConfirm={() => void remove(confirm === 'delete')} />}
    </div>
  )
}

function ConfirmRemove(props: { files: FoundModelFile[]; total: number; permanent: boolean; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} className="dialog" onClose={props.onCancel} aria-labelledby="fc-title" data-testid="flux-confirm">
      <h2 className="dialog__title" id="fc-title">
        {props.permanent ? 'Delete these files permanently?' : 'Move these files to the Recycle Bin?'}
      </h2>
      <p className="field__hint">
        {props.permanent
          ? `This frees ${formatBytes(props.total)} now. The files can't be restored, but you can download them again later.`
          : `You can restore them from the Recycle Bin. The ${formatBytes(props.total)} is only freed when you empty it.`}{' '}
        Close ComfyUI first if it is using them.
      </p>
      <ul className="confirm-list">
        {props.files.map((f) => (
          <li key={f.id}>
            {f.name} <span className="field__hint">({formatBytes(f.bytes)})</span>
          </li>
        ))}
      </ul>
      <div className="dialog__actions">
        <button type="button" className="btn" onClick={() => ref.current?.close()}>Keep them</button>
        <button type="button" className={`btn ${props.permanent ? 'btn--danger' : 'btn--primary'}`} onClick={props.onConfirm} disabled={props.busy} data-testid="flux-confirm-go">
          {props.permanent ? `Delete ${props.files.length} files` : `Move ${props.files.length} files`}
        </button>
      </div>
    </dialog>
  )
}
