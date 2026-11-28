import { useEffect, useRef, useState } from 'react'
import { formatBytes } from '@shared/downloads'
import type { ScriptRun, ScriptView, SkillInfo, SkillPreview } from '@shared/skills'
import { Markdown } from '../../components/Markdown'
import { call, errorText } from '../../lib/ipc'
import { useApp } from '../../state/AppState'

const SOURCE = { bundled: 'Built in', github: 'From GitHub', local: 'From this PC' } as const

export function SkillsPage() {
  const { notify, settings, updateSettings } = useApp()
  const [skills, setSkills] = useState<SkillInfo[]>([])
  const [url, setUrl] = useState('')
  const [preview, setPreview] = useState<SkillPreview | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<{ name: string; text: string } | null>(null)
  const [script, setScript] = useState<ScriptView | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)

  useEffect(() => {
    let ok = true
    void call('skills:list').then((s) => ok && setSkills(s))
    return () => {
      ok = false
    }
  }, [])

  const run = async <T,>(f: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true)
    setError(null)
    try {
      return await f()
    } catch (e) {
      setError(errorText(e))
      return undefined
    } finally {
      setBusy(false)
    }
  }

  const previewGithub = () => run(async () => setPreview(await call('skills:previewGithub', { url })))
  const previewLocal = (kind: 'folder' | 'zip') =>
    run(async () => {
      const p = await call('skills:previewLocal', { kind })
      if (p) setPreview(p)
    })
  const confirm = () =>
    run(async () => {
      if (!preview) return
      const s = await call('skills:confirmImport', { token: preview.token })
      setPreview(null)
      setUrl('')
      setSkills(await call('skills:list'))
      notify(`Added ${s.name} to your skills`)
    })
  const cancel = () => {
    if (preview) void call('skills:cancelImport', { token: preview.token })
    setPreview(null)
  }

  return (
    <div className="skills" data-testid="skills">
      <header className="page-head">
        <h1 className="page-title">Skills</h1>
        <p className="page-lede">
          Instruction packs that make the local model better at particular tasks. When you chat or write scripts, ArchAI Studio picks the skills that match
          your message and shows which it used.
        </p>
      </header>

      <label className="switch" style={{ marginBottom: 24 }}>
        <input type="checkbox" checked={settings?.skills.autoPick ?? true} onChange={(e) => void updateSettings({ skills: { autoPick: e.target.checked } })} data-testid="skills-autopick" />
        <span>
          Use skills automatically
          <span className="field__hint" style={{ display: 'block' }}>Adds a second or two before each reply while the model chooses.</span>
        </span>
      </label>

      <section className="skills__section">
        <h2 className="group__title">Your skills</h2>
        <ul className="dl-list" data-testid="skill-list">
          {skills.map((s) => (
            <li key={s.name} className="dl-item" data-testid={`skill-${s.name}`}>
              <div className="skill-row">
                <label className="switch">
                  <input
                    type="checkbox"
                    checked={s.enabled}
                    onChange={(e) => void run(async () => setSkills(await call('skills:toggle', { name: s.name, enabled: e.target.checked })))}
                    aria-label={`Use ${s.name}`}
                    data-testid={`skill-toggle-${s.name}`}
                  />
                </label>
                <div className="skill-row__text">
                  <span className="dl-item__name">{s.name}</span>
                  <span className="dl-item__what">{s.description}</span>
                  <span className="dl-item__meta">
                    {SOURCE[s.source]}
                    {s.scripts.length > 0 && ` · ${s.scripts.length} script${s.scripts.length > 1 ? 's' : ''} (never run without your approval)`}
                  </span>
                  {s.scripts.length > 0 && (
                    <div className="row" style={{ flexWrap: 'wrap', marginTop: 4 }}>
                      {s.scripts.map((sc) => (
                        <button
                          key={sc.path}
                          type="button"
                          className="btn btn--quiet"
                          onClick={() => void run(async () => setScript(await call('skills:viewScript', { name: s.name, path: sc.path })))}
                          data-testid={`script-${s.name}-${sc.path}`}
                        >
                          {sc.runnable ? `Review and run ${sc.path}…` : `View ${sc.path}`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="skill-row__actions">
                  <button type="button" className="btn btn--quiet" onClick={() => void run(async () => setOpen({ name: s.name, text: await call('skills:read', { name: s.name }) }))}>
                    Read
                  </button>
                  {s.source !== 'bundled' && (
                    <button type="button" className="btn btn--quiet btn--danger" onClick={() => setRemoving(s.name)} data-testid={`skill-remove-${s.name}`}>
                      Remove…
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="skills__section">
        <h2 className="group__title">Add a skill</h2>
        <p className="field__hint">
          A skill is a folder with a SKILL.md file. Only add skills from sources you trust. You'll see every file before it's added, and scripts never run
          unless you approve them.
        </p>
        <div className="row" style={{ marginTop: 12 }}>
          <input
            className="input"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://github.com/owner/repo/tree/main/skills/skill-name"
            aria-label="GitHub link to a skill folder"
            data-testid="skill-url"
          />
          <button type="button" className="btn" onClick={() => void previewGithub()} disabled={busy || !url.trim()} data-testid="skill-preview-github">
            {busy ? 'Getting it…' : 'Preview from GitHub'}
          </button>
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button type="button" className="btn btn--quiet" onClick={() => void previewLocal('folder')} disabled={busy} data-testid="skill-preview-folder">From a folder…</button>
          <button type="button" className="btn btn--quiet" onClick={() => void previewLocal('zip')} disabled={busy} data-testid="skill-preview-zip">From a .zip…</button>
        </div>
        {error && <p className="msg__error" role="alert" data-testid="skill-error">{error}</p>}
      </section>

      {preview && <PreviewPanel preview={preview} busy={busy} onConfirm={() => void confirm()} onCancel={cancel} />}
      {open && <ReadDialog name={open.name} text={open.text} onClose={() => setOpen(null)} />}
      {script && <ScriptDialog view={script} onClose={() => setScript(null)} />}
      {removing && (
        <RemoveDialog
          name={removing}
          onClose={() => setRemoving(null)}
          onConfirm={() =>
            void run(async () => {
              setSkills(await call('skills:remove', { name: removing }))
              notify(`Removed ${removing}`)
              setRemoving(null)
            })
          }
        />
      )}
    </div>
  )
}

function PreviewPanel({ preview, busy, onConfirm, onCancel }: { preview: SkillPreview; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  const scripts = preview.files.filter((f) => f.script)
  return (
    <section className="skill-preview" data-testid="skill-preview">
      <h2 className="dialog__title">Preview: {preview.name}</h2>
      <p className="dl-item__what">{preview.description || 'No description.'}</p>
      {preview.problems.length > 0 && (
        <ul className="field__warn" data-testid="skill-problems">
          {preview.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {scripts.length > 0 && (
        <p className="banner" data-testid="skill-has-scripts">
          This skill contains {scripts.length} script{scripts.length > 1 ? 's' : ''} ({scripts.map((s) => s.path).join(', ')}). Importing never runs them. You
          can review and approve each one later.
        </p>
      )}
      <h3 className="saved__title" style={{ marginTop: 16 }}>SKILL.md</h3>
      <div className="skill-preview__md">
        <pre className="skill-preview__raw">{preview.body}</pre>
      </div>
      <h3 className="saved__title" style={{ marginTop: 16 }}>All files ({preview.files.length})</h3>
      <ul className="confirm-list" data-testid="skill-files">
        {preview.files.map((f) => (
          <li key={f.path}>
            {f.path} <span className="field__hint">({formatBytes(f.bytes)}{f.script ? ', script' : ''})</span>
          </li>
        ))}
      </ul>
      <div className="dialog__actions">
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        <button type="button" className="btn btn--primary" onClick={onConfirm} disabled={busy || preview.problems.length > 0} data-testid="skill-import">
          Add to my skills
        </button>
      </div>
    </section>
  )
}

function useModal() {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return ref
}

function ReadDialog({ name, text, onClose }: { name: string; text: string; onClose: () => void }) {
  const ref = useModal()
  return (
    <dialog ref={ref} className="dialog skill-read" onClose={onClose} aria-label={name}>
      <h2 className="dialog__title">{name}</h2>
      <div className="skill-read__body">
        <Markdown text={text.replace(/^---[\s\S]*?---\s*/, '')} />
      </div>
      <div className="dialog__actions">
        <button type="button" className="btn" onClick={() => ref.current?.close()}>Close</button>
      </div>
    </dialog>
  )
}

function RemoveDialog({ name, onClose, onConfirm }: { name: string; onClose: () => void; onConfirm: () => void }) {
  const ref = useModal()
  return (
    <dialog ref={ref} className="dialog" onClose={onClose} data-testid="skill-remove-dialog">
      <h2 className="dialog__title">Remove {name}?</h2>
      <p className="field__hint">This deletes the skill's folder from your ArchAI Studio data folder. You can import it again later.</p>
      <div className="dialog__actions">
        <button type="button" className="btn" onClick={() => ref.current?.close()}>Keep it</button>
        <button type="button" className="btn btn--danger" onClick={onConfirm} data-testid="skill-remove-confirm">Remove</button>
      </div>
    </dialog>
  )
}

/** Shows the full code and its fingerprint. Nothing runs until you click Run. */
function ScriptDialog({ view, onClose }: { view: ScriptView; onClose: () => void }) {
  const ref = useModal()
  const [remember, setRemember] = useState(view.approved)
  const [result, setResult] = useState<ScriptRun | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const runnable = /\.(py|ps1)$/i.test(view.path)
  const go = async () => {
    setBusy(true)
    setError(null)
    try {
      setResult(await call('skills:runScript', { name: view.skill, path: view.path, sha256: view.sha256, remember }))
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <dialog ref={ref} className="dialog script-dialog" onClose={onClose} aria-labelledby="sd-title" data-testid="script-dialog">
      <h2 className="dialog__title" id="sd-title">
        {runnable ? 'Review before running' : 'Script'}: {view.skill}/{view.path}
      </h2>
      <p className="banner">
        Scripts can change files on this computer. Read the whole script and run it only if you understand what it does and trust where the skill came
        from. It runs in the skill's folder and is stopped after 2 minutes.
      </p>
      <p className="field__hint">Fingerprint (SHA-256): <code className="md-code">{view.sha256}</code>{view.approved ? '. You approved this exact version before.' : ''}</p>
      <pre className="script-dialog__code" data-testid="script-code">{view.code}</pre>
      {runnable ? (
        <label className="switch">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          <span>Remember my approval for this exact version (if the script changes, you'll be asked again)</span>
        </label>
      ) : (
        <p className="field__hint">ArchAI Studio only runs Python (.py) and PowerShell (.ps1) scripts.</p>
      )}
      {error && <p className="msg__error" role="alert" data-testid="script-error">{error}</p>}
      {result && (
        <div className="script-dialog__out" data-testid="script-output">
          <p className="field__hint">
            {result.timedOut ? 'Stopped after 2 minutes.' : `Finished with exit code ${result.exitCode ?? 'unknown'}.`}
          </p>
          {result.stdout && <pre>{result.stdout}</pre>}
          {result.stderr && <pre className="script-dialog__err">{result.stderr}</pre>}
        </div>
      )}
      <div className="dialog__actions">
        <button type="button" className="btn" onClick={() => ref.current?.close()}>{result ? 'Close' : 'Cancel'}</button>
        {runnable && (
          <button type="button" className="btn btn--danger" onClick={() => void go()} disabled={busy} data-testid="script-run">
            {busy ? 'Running…' : 'I approve, run it'}
          </button>
        )}
      </div>
    </dialog>
  )
}
