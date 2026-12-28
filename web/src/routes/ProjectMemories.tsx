import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../lib/api'

type Page = Awaited<ReturnType<typeof api.getProjectMemories>>
const field = 'w-full min-w-0 rounded-lg border border-dark-border-medium bg-dark-bg-base p-2'

export default function ProjectMemories({ id, name, retry }: { id: number, name: string, retry: number }) {
  const [page, setPage] = useState<Page>()
  const [before, setBefore] = useState<number>()
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState({ title: '', body: '' })
  const [posting, setPosting] = useState(false)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let active = true
    let timer: number
    async function load() {
      try {
        const result = await api.getProjectMemories(id, before)
        if (active) { setPage(result); setError('') }
      } catch (cause) {
        if (active) {
          setPage(undefined)
          if (cause instanceof Error && 'status' in cause && cause.status === 403) {
            setError('forbidden')
            return
          }
          setError('Cannot load memories. Check your project membership and connection.')
        }
      }
      if (active) timer = window.setTimeout(load, 60000)
    }
    void load()
    return () => { active = false; window.clearTimeout(timer) }
  }, [id, before, retry, revision])

  async function withdraw(memory: number) {
    if (!window.confirm('Remove this copy from project memory?')) return
    try {
      await api.withdrawProjectMemory(id, memory)
      setRevision(n => n + 1)
    } catch { setError('Could not confirm removal.') }
  }

  async function share(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (posting) return
    const title = draft.title.trim()
    const body = draft.body.trim()
    if (!title || !body || new Blob([title]).size > 512 || new Blob([body]).size > 16384) {
      setNotice('Enter a title up to 512 bytes and text up to 16 KB.')
      return
    }
    setPosting(true)
    setNotice('')
    try {
      await api.shareProjectMemory(id, { title, body })
      setDraft({ title: '', body: '' })
      setNotice('Shared a copy in ' + name + '.')
      setBefore(undefined)
      setRevision(n => n + 1)
    } catch {
      setNotice('Could not confirm sharing. Refresh before you try again.')
    } finally { setPosting(false) }
  }

  if (error === 'forbidden') return <p>Only project members can read shared memories.</p>
  if (error && !page) return <p role="alert">{error} <button onClick={() => setRevision(n => n + 1)}>Retry</button></p>
  if (!page) return <p role="status">Loading memories…</p>
  return <section className="space-y-3 rounded-xl border border-dark-border-medium bg-dark-bg-primary p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold">Shared memories</h2>
      <span className="text-xs text-dark-text-tertiary">{name}</span>
    </div>
    {error && <p role="alert">{error} <button onClick={() => setRevision(n => n + 1)}>Retry</button></p>}
    <details>
      <summary className="cursor-pointer text-sm font-medium text-primary-400">Share a memory</summary>
      <form onSubmit={share} className="mt-3 space-y-3 text-sm">
        <p>Mapped Hub categories contribute automatically. You can also add a memory here.</p>
        <fieldset disabled={posting} className="min-w-0 space-y-3">
          <p>All project members can read this, including people added later. Active members · {page.members}</p>
          <input className={field} name="title" value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} aria-label="Memory title" placeholder="Title" maxLength={512} required />
          <textarea className={field} rows={4} name="body" value={draft.body} onChange={e => setDraft({ ...draft, body: e.target.value })} aria-label="Memory text" placeholder="Write only what you want to share" maxLength={16384} required />
          <button className="rounded-lg bg-primary-600 px-4 py-2 text-white">Share in {name}</button>
        </fieldset>
      </form>
    </details>
    {notice && <p role="status">{notice}</p>}
    {page.memories.map(m => <details key={m.id} className="border-t border-dark-border-subtle pt-3">
      <summary className="cursor-pointer break-words">{m.title}
        <span className="ml-2 text-xs text-dark-text-tertiary">{m.mine ? 'You' : m.author} · {new Date(m.sent * 1000).toLocaleString()}</span>
      </summary>
      <p className="mt-3 whitespace-pre-wrap break-words text-sm">{m.body}</p>
      {m.can_remove && <button className="mt-2 text-sm text-primary-400" onClick={() => withdraw(m.id)}>Remove shared copy</button>}
    </details>)}
    {!page.memories.length && <p className="text-sm text-dark-text-tertiary">{before ? 'No older memories.' : 'No shared memories yet. Map a category in Hub settings to contribute automatically.'}</p>}
    {before && <button onClick={() => setBefore(undefined)}>Latest</button>}
    {page.memories.length === 25 && <button className="ml-3" onClick={() => setBefore(page.memories[24].id)}>Older memories</button>}
  </section>
}
