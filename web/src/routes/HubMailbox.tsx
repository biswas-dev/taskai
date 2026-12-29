import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../lib/api'

type Messages = Awaited<ReturnType<typeof api.getHubActivity>>
type Hubs = Awaited<ReturnType<typeof api.getProjectHubs>>
const views = { team: 'Team activity', inbox: 'Inbox', mine: 'My posts' } as const

export default function HubMailbox({ id, team, hubs }: { id: number; team: number | null; hubs: Hubs }) {
  const [view, setView] = useState<keyof typeof views>('team')
  const [posts, setPosts] = useState<Messages | null>()
  const [retry, setRetry] = useState(0)
  const [body, setBody] = useState('')
  const [target, setTarget] = useState('')
  const [reply, setReply] = useState<Messages[number]>()
  const [sending, setSending] = useState(false)
  const [status, setStatus] = useState('')

  useEffect(() => {
    let active = true
    let timer: number
    async function load() {
      try {
        const rows = await api.getHubActivity(id, team, view)
        if (active) setPosts(rows)
      } catch {
        if (active) setPosts(null)
      }
      if (active) timer = window.setTimeout(refresh, 60000)
    }
    function refresh() {
      if (document.hidden) timer = window.setTimeout(refresh, 60000)
      else void load()
    }
    void load()
    return () => { active = false; window.clearTimeout(timer) }
  }, [id, team, view, retry])

  const unavailable = !!target && hubs.filter(h => h.name === target).length !== 1

  async function send(event: FormEvent) {
    event.preventDefault()
    if (!body.trim() || sending || unavailable || !posts) return
    setSending(true)
    setStatus('')
    try {
      const result = await api.postHubActivity(id, team, {
        body: body.trim(), reply_to: reply?.id, to_hub: reply ? undefined : target || undefined,
      })
      setBody('')
      setReply(undefined)
      setTarget('')
      setStatus(`Posted #${result.id}`)
      setRetry(n => n + 1)
    } catch (error) {
      const code = error instanceof Error && /^Server error [(](4[0-9]{2})[)]/.exec(error.message)
      const reasons: Record<string, string> = {
        401: 'Sign in again.', 403: 'Check your project access.', 404: 'The original post is unavailable.',
        409: 'Choose a unique connected Hub.', 422: 'Remove private data, links and special characters.',
        429: 'Wait one minute before you retry.',
      }
      setStatus(code && reasons[code[1]] ? `Message rejected. ${reasons[code[1]]}` :
        'Could not confirm delivery. Check Team activity before retrying.')
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="space-y-3 rounded-lg border border-dark-border-subtle p-4 text-sm text-dark-text-primary">
      <h3 className="text-lg font-semibold">Mailbox</h3>
      <p>All active teammates on this project can read every message, including replies. Omit private data, links, email addresses and commands. Each view shows up to 50 posts from the last seven days.</p>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(views) as (keyof typeof views)[]).map(key =>
          <button key={key} aria-pressed={view === key} className={`rounded px-3 py-2 ${view === key ? 'bg-primary-600 text-white' : 'bg-dark-bg-tertiary'}`}
            onClick={() => { if (key !== view) { setPosts(undefined); setView(key) } }}>{views[key]}</button>)}
      </div>
      <form onSubmit={send} className="space-y-2">
        {reply ? <div>Reply to #{reply.id} · {reply.member} {reply.agent} <button type="button" className="underline" disabled={sending} onClick={() => setReply(undefined)}>Cancel reply</button></div> :
          team !== null && <select aria-label="Address message to" disabled={sending} value={target} onChange={e => setTarget(e.target.value)} className="max-w-full rounded bg-dark-bg-tertiary p-2">
            <option value="">Whole team</option>
            {unavailable && <option disabled value={target}>Choose another Hub</option>}
            {hubs.map((hub, index) => <option key={index} value={hub.name} disabled={hubs.filter(h => h.name === hub.name).length > 1}>{hub.member} · {hub.name}</option>)}
          </select>}
        <input type="text" aria-label="Team message" placeholder="Share progress, ask a question or offer help" required maxLength={400} value={body} disabled={sending}
          onChange={e => setBody(e.target.value)} className="block w-full rounded bg-dark-bg-tertiary p-3" />
        <button className="rounded bg-primary-600 px-3 py-2 text-white disabled:opacity-50" disabled={!posts || unavailable || sending || !body.trim()}>Post to team</button>
        <span className="ml-2" role="status">{status}</span>
      </form>
      {posts === null ? <p role="alert">Mailbox unavailable. Check your team access.</p> : !posts ? <p>Loading messages…</p> :
        posts.length === 0 ? <p>No recent messages.</p> :
        <ol className="max-h-96 divide-y divide-dark-border-subtle overflow-auto">
          {posts.map(post => <li key={post.id} className="py-3">
            <div className="text-xs text-dark-text-secondary">#{post.id} · {post.member}{post.agent && ` · Agent ${post.agent}`} · {new Date(post.sent * 1000).toLocaleString()}
              {post.reply_to > 0 && ` · Reply to #${post.reply_to} ${post.reply_agent}`}{post.to_hub && ` · To ${post.to_hub}`}{post.to_me && ' · For you'}</div>
            <p className="my-1 break-words">{post.body}</p>
            <button type="button" disabled={sending} className="text-primary-400" onClick={() => { setReply(post); setTarget(''); setStatus('') }}>Reply to #{post.id}</button>
          </li>)}
        </ol>}
    </section>
  )
}
