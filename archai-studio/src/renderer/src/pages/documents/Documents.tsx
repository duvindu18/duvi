import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { ChatMessage, Thread } from '@shared/chat'
import type { DocProgress, DocumentInfo } from '@shared/documents'
import { Markdown } from '../../components/Markdown'
import { call, errorText } from '../../lib/ipc'
import { useApp } from '../../state/AppState'
import { AreaSchedule } from './AreaSchedule'
import { Report } from './Report'

const EXAMPLES = ['What is the minimum setback from the road for a residential building?', 'What does the client brief say about the number of bedrooms and parking?']

export function DocumentsPage() {
  const { activeProject, settings, notify } = useApp()
  const projectId = activeProject?.id ?? 0
  const [docs, setDocs] = useState<DocumentInfo[]>([])
  const [progress, setProgress] = useState<Record<number, DocProgress>>({})
  const [threads, setThreads] = useState<Thread[]>([])
  const [threadId, setThreadId] = useState<number | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [live, setLive] = useState<{ streamId: string; content: string } | null>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [removing, setRemoving] = useState<DocumentInfo | null>(null)
  const [tab, setTab] = useState<'ask' | 'areas' | 'report'>('ask')
  const streamRef = useRef<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)

  const reload = () => void call('docs:list', { projectId }).then(setDocs)
  useEffect(() => {
    let ok = true
    void call('docs:list', { projectId }).then((d) => ok && setDocs(d))
    void call('chat:threads', { projectId, kind: 'docs' }).then((t) => ok && setThreads(t))
    return () => {
      ok = false
    }
  }, [projectId])

  useEffect(() => {
    const offP = window.archai.on('docs:progress', (p) => {
      setProgress((all) => ({ ...all, [p.docId]: p }))
      if (p.stage === 'ready' || p.stage === 'failed') void call('docs:list', { projectId }).then(setDocs)
    })
    const offC = window.archai.on('chat:chunk', (c) => {
      if (streamRef.current === c.streamId) setLive((l) => (l ? { ...l, content: l.content + (c.content ?? '') } : l))
    })
    const offD = window.archai.on('chat:done', (d) => {
      if (streamRef.current !== d.streamId) return
      streamRef.current = null
      setMessages((m) => [...m, d.message])
      setLive(null)
    })
    const offE = window.archai.on('chat:error', (e) => {
      if (streamRef.current !== e.streamId) return
      streamRef.current = null
      setError(e.message)
      setLive(null)
    })
    return () => {
      offP()
      offC()
      offD()
      offE()
    }
  }, [projectId])

  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight
  }, [messages, live])

  const add = async () => {
    try {
      setDocs(await call('docs:add', { projectId }))
    } catch (e) {
      notify(errorText(e), true)
    }
  }

  const ask = async (q = text) => {
    if (!q.trim() || live) return
    setError(null)
    try {
      const r = await call('docs:ask', { projectId, threadId, text: q.trim(), model: settings?.models.chat ?? 'gpt-oss:20b' })
      streamRef.current = r.streamId
      setText('')
      setMessages((m) => [...m, r.userMessage])
      setLive({ streamId: r.streamId, content: '' })
      if (threadId !== r.threadId) {
        setThreadId(r.threadId)
        void call('chat:threads', { projectId, kind: 'docs' }).then(setThreads)
      }
    } catch (e) {
      setError(errorText(e))
    }
  }

  const openThread = async (t: Thread | null) => {
    if (live) return
    setThreadId(t?.id ?? null)
    setMessages(t ? await call('chat:history', { threadId: t.id }) : [])
    setError(null)
  }

  const ready = docs.filter((d) => d.status === 'ready').length

  return (
    <div className="docs" data-testid="documents">
      <aside className="docs__list">
        <h1 className="page-title docs__title">Documents</h1>
        <p className="field__hint">PDFs for {activeProject?.name}: regulations, briefs, reports. They're read on this computer and never uploaded.</p>
        <button type="button" className="btn btn--primary" onClick={() => void add()} data-testid="docs-add">Add PDFs…</button>
        <ul className="docs__files" data-testid="docs-files">
          {docs.map((d) => {
            const p = progress[d.id]
            return (
              <li key={d.id} data-testid={`doc-${d.id}`} data-status={d.status}>
                <span className="docs__name">{d.name}</span>
                <span className={`docs__status docs__status--${d.status}`}>
                  {d.status === 'ready'
                    ? `Ready, ${d.pages} page${d.pages === 1 ? '' : 's'}`
                    : d.status === 'failed'
                      ? 'Could not be read'
                      : p?.stage === 'embedding'
                        ? `Indexing ${p.done} of ${p.total} pieces…`
                        : 'Reading…'}
                </span>
                {d.status === 'failed' && d.error && <span className="field__hint docs__err">{d.error}</span>}
                <span className="row">
                  {d.status !== 'indexing' && (
                    <button type="button" className="btn btn--quiet" onClick={() => void call('docs:retry', { id: d.id }).then(reload)}>Re-read</button>
                  )}
                  <button type="button" className="btn btn--quiet btn--danger" onClick={() => setRemoving(d)}>Remove…</button>
                </span>
              </li>
            )
          })}
        </ul>
        {docs.length === 0 && <p className="chat__none">No documents yet.</p>}
        {threads.length > 0 && (
          <div className="saved">
            <h2 className="saved__title">Earlier questions</h2>
            <ul>
              <li>
                <button type="button" onClick={() => void openThread(null)}>
                  <span>New question</span>
                </button>
              </li>
              {threads.map((t) => (
                <li key={t.id}>
                  <button type="button" onClick={() => void openThread(t)} aria-current={t.id === threadId ? 'true' : undefined}>
                    <span>{t.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>

      <section className="chat__main docs__main">
        <div className="docs__tabs segmented" role="tablist" aria-label="Documents">
          {(
            [
              ['ask', 'Ask your documents'],
              ['areas', 'Area schedule'],
              ['report', 'Report']
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} aria-pressed={tab === id} onClick={() => setTab(id)} data-testid={`docs-tab-${id}`}>
              {label}
            </button>
          ))}
        </div>
        {tab === 'areas' && <div className="docs__pane"><AreaSchedule projectId={projectId} /></div>}
        {tab === 'report' && <div className="docs__pane"><Report projectId={projectId} /></div>}
        {tab === 'ask' && (<>
        <div className="chat__scroll" ref={scroller}>
          <div className="transcript">
            {messages.length === 0 && !live && (
              <div className="chat__empty">
                <h2>Ask your documents</h2>
                <p>
                  {ready
                    ? `Answers come only from the ${ready} ready document${ready === 1 ? '' : 's'}, with the page for every point.`
                    : 'Add a PDF first. When it shows Ready, ask a question here.'}
                </p>
                {ready > 0 && (
                  <div className="chat__examples">
                    {EXAMPLES.map((ex) => (
                      <button key={ex} type="button" className="example" onClick={() => setText(ex)}>{ex}</button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {messages.map((m) =>
              m.role === 'user' ? (
                <article key={m.id} className="msg msg--user"><p>{m.content}</p></article>
              ) : (
                <article key={m.id} className="msg msg--assistant" data-testid="doc-answer">
                  <Markdown text={m.content} />
                  {m.meta?.citations && m.meta.citations.length > 0 && (
                    <div className="sources" data-testid="sources">
                      <p className="saved__title">Sources searched</p>
                      <ul>
                        {m.meta.citations.map((c) => (
                          <li key={c.n}>
                            <button type="button" className="linkbtn" title={c.quote} onClick={() => void call('docs:open', { id: c.docId, page: c.page }).catch((e: unknown) => notify(errorText(e), true))} data-testid={`source-${c.n}`}>
                              [{c.n}] {c.name}, p. {c.page}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </article>
              )
            )}
            {live && (
              <article className="msg msg--assistant" data-testid="doc-live">
                {live.content ? <Markdown text={live.content} /> : <p className="msg__waiting">Searching the documents…</p>}
              </article>
            )}
            {error && <p className="msg__error" role="alert" data-testid="docs-error">{error}</p>}
          </div>
        </div>
        <div className="composer">
          <textarea
            className="composer__input"
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e: KeyboardEvent<HTMLTextAreaElement>) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                void ask()
              }
            }}
            placeholder="Ask about the documents in this project"
            aria-label="Question"
            data-testid="docs-question"
          />
          <button type="button" className="btn btn--primary" onClick={() => void ask()} disabled={!text.trim() || !!live || ready === 0} data-testid="docs-ask">Ask</button>
        </div>
        <p className="composer__note">Answers quote your documents but can still miss conditions on other pages. Check the cited page before relying on it.</p>
        </>)}
      </section>
      {removing && <RemoveDoc doc={removing} onClose={() => setRemoving(null)} onDone={() => { setRemoving(null); reload() }} />}
    </div>
  )
}

function RemoveDoc({ doc, onClose, onDone }: { doc: DocumentInfo; onClose: () => void; onDone: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} className="dialog" onClose={onClose}>
      <h2 className="dialog__title">Remove {doc.name}?</h2>
      <p className="field__hint">It's removed from this project and its copy in the ArchAI Studio Documents folder is deleted. The original file you added is not touched.</p>
      <div className="dialog__actions">
        <button type="button" className="btn" onClick={() => ref.current?.close()}>Keep it</button>
        <button type="button" className="btn btn--danger" onClick={() => void call('docs:remove', { id: doc.id }).then(onDone)} data-testid="doc-remove-confirm">Remove</button>
      </div>
    </dialog>
  )
}
