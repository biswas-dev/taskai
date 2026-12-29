import HubMailbox from './HubMailbox'
import ProjectMemories from './ProjectMemories'
import ConnectHub from './ConnectHub'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import Icon from '../components/BrainHubIcons'
import { api, type Project, type TeamSummary } from '../lib/api'
import { useAuth } from '../state/AuthContext'
import ProjectHubs from './ProjectHubs'
import HubSettings from './HubSettings'
import { controls, type Preferences } from './hubPreferences'

type Checkin = Awaited<ReturnType<typeof api.getMyHubs>>[number]
const defaults: Preferences = { refresh: '60', layout: 'Cards', time: 'Local', order: 'Recent', offline: 'Show' }
const button = 'flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 text-sm hover:bg-dark-bg-tertiary'
const storageKey = 'brain-hub-view-v1'

function readPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}')
    const prefs = { ...defaults }
    for (const { key, options } of controls) {
      if (options.some(value => value === saved[key])) prefs[key] = saved[key]
    }
    return prefs
  } catch { return defaults }
}

export default function HubPortal() {
  const { user, logout } = useAuth()
  const [params, setParams] = useSearchParams()
  const project = params.get('project')
  const location = useLocation()
  const settings = useRef<HTMLDialogElement>(null)
  const [prefs, setPrefs] = useState(readPreferences)
  const [saved, setSaved] = useState(true)
  function change(next: Preferences) {
    setPrefs(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setSaved(true)
    } catch { setSaved(false) }
  }
  return (
    <div className="min-h-screen bg-dark-bg-base text-dark-text-primary">
      <header className="border-b border-dark-border-medium bg-dark-bg-primary">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-3 sm:gap-4 sm:px-8">
          <Link to="?" className="mr-auto flex items-center gap-2 font-semibold">
            <Icon name="server" className="h-8 w-8 rounded-lg bg-[var(--bh-server-soft)] p-1.5 text-[var(--bh-server)]" />
            Brain Hub
          </Link>
          <nav className="order-last flex w-full rounded-xl bg-dark-bg-base p-1 sm:order-none sm:mr-auto sm:w-auto" aria-label="Directory">
            {['My Hubs', 'Project memory'].map((label, index) => {
              const active = index === Number(project !== null)
              return <button key={label} aria-current={active ? 'page' : undefined}
                className={button + ' flex-1 whitespace-nowrap ' + (active ? 'bg-dark-bg-tertiary font-medium shadow-sm' : 'text-dark-text-tertiary')}
                onClick={() => setParams(index ? { project: '' } : {})}>{label}</button>
            })}
          </nav>
          <button className={button} aria-label="Settings" title="Settings" onClick={() => settings.current?.showModal()}>
            <Icon name="settings" className="h-5 w-5" /><span className="hidden sm:inline">Settings</span>
          </button>
          <button className={button} onClick={logout}>Sign out</button>
        </div>
      </header>
      <main key={user?.id} className="mx-auto max-w-6xl px-4 py-7 sm:px-8 sm:py-12">
        <p className="truncate text-sm text-dark-text-tertiary">{user?.email}</p>
        {project === null
          ? <Directory prefs={prefs} />
          : <Projects key={location.key} initial={location.state?.parent} selected={Number(project || location.state?.child)} />}
      </main>
      <HubSettings dialog={settings} prefs={prefs} change={change} reset={() => change({ ...defaults, layout: prefs.layout })} saved={saved} />
    </div>
  )
}

function Directory({ prefs }: { prefs: Preferences }) {
  const [rows, setRows] = useState<Checkin[] | null>()
  const [retry, setRetry] = useState(0)
  const [busy, setBusy] = useState(false)
  const [updated, setUpdated] = useState<Date>()
  const [stale, setStale] = useState(false)
  useEffect(() => {
    let active = true
    let timer: number
    let pending = false
    async function load() {
      window.clearTimeout(timer)
      if (document.hidden || pending) return
      pending = true
      setBusy(true)
      try {
        const result = await api.getMyHubs()
        if (active) {
          setRows(result)
          setUpdated(new Date())
          setStale(false)
        }
      } catch (error) {
        if (active) {
          // Retain the last snapshot only for network failures, never on access errors.
          setRows(previous => error instanceof TypeError && previous ? previous : null)
          setStale(true)
        }
      } finally {
        pending = false
        if (active) {
          setBusy(false)
          if (['30', '60', '300'].includes(prefs.refresh)) timer = window.setTimeout(load, Number(prefs.refresh) * 1000)
        }
      }
    }
    void load()
    if (prefs.refresh !== 'Manual' || document.hidden) document.addEventListener('visibilitychange', load, { once: prefs.refresh === 'Manual' })
    return () => {
      active = false
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', load)
    }
  }, [prefs.refresh, retry])

  // Aliases differ by project. Group equal names across projects, never within one project.
  const groups = new Map<string, Checkin[][]>()
  for (const row of rows ?? []) {
    const sameName = groups.get(row.name) ?? []
    const group = sameName.find(items => !items.some(item => item.project_id === row.project_id))
    if (group) group.push(row)
    else sameName.push([row])
    groups.set(row.name, sameName)
  }
  const hubs = Array.from(groups.values()).flat()
  const recent = ([hub]: Checkin[]) => hub.online
  const online = hubs.filter(recent)
  const visible = prefs.offline === 'Hide' ? online : hubs
  visible.sort(([a], [b]) => prefs.order === 'Name' ? a.name.localeCompare(b.name) : b.last_seen - a.last_seen)
  return <>
    <div className="mb-6 mt-2 flex flex-wrap items-center gap-3">
      <h1 className="text-3xl font-semibold tracking-tight">My Hubs</h1>
      {rows && <span className="rounded-full bg-[var(--bh-server-soft)] px-3 py-1 text-xs font-medium text-[var(--bh-server)]">{online.length} of {hubs.length} online</span>}
      <ConnectHub />
      <button className={button + ' border border-dark-border-medium'} disabled={busy} onClick={() => setRetry(n => n + 1)}>
        <Icon name="refresh" className={'h-4 w-4 ' + (busy ? 'motion-safe:animate-spin' : '')} />Refresh
      </button>
    </div>
    <p className="mb-5 text-sm text-dark-text-secondary">Your paired Hubs sync private memories. Only mapped categories contribute to a project.</p>
    {rows && stale && <p role="alert">Connection lost. These are the last known results.</p>}
    {rows && updated && <p className="mb-3 text-xs text-dark-text-tertiary">Status as of {prefs.time === 'UTC' ? updated.toUTCString() : updated.toLocaleString()}</p>}
    {rows === undefined ? <p role="status">Loading Hubs…</p> : rows === null ? <p role="alert">Could not load your Hubs. Select Refresh to retry.</p> :
      <div className={prefs.layout === 'Compact' ? 'space-y-2' : 'grid gap-4 md:grid-cols-2'}>
        {visible.map((items, index) => {
          const hub = items[0]
          const active = recent(items)
          const seen = new Date(hub.last_seen * 1000)
          return <article key={index} className={'min-w-0 rounded-2xl border border-dark-border-medium bg-dark-bg-primary ' + (prefs.layout === 'Compact' ? 'flex flex-wrap items-center gap-3 p-3' : 'space-y-5 p-5')}>
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Icon name="desktop" className="h-10 w-10 shrink-0 rounded-xl bg-dark-bg-tertiary p-2 text-[var(--bh-client)]" />
              <div className="min-w-0">
                <h2 className="break-words font-semibold">{hub.name}</h2>
                <p className={'flex items-center gap-1.5 text-xs ' + (active ? 'text-[var(--bh-server)]' : 'text-dark-text-tertiary')}>
                  <span className="h-2 w-2 rounded-full bg-current" />{active ? 'Online' : 'Offline'}
                </p>
              </div>
            </div>
            <p className="text-xs text-dark-text-tertiary">Last check-in · <time dateTime={seen.toISOString()}>{prefs.time === 'UTC' ? seen.toUTCString() : seen.toLocaleString()}</time></p>
            <div className="flex flex-wrap gap-2">
              {items.filter(item => item.project_id > 0).map(item => <Link key={item.project_id} to={`?project=&subproject=${encodeURIComponent(item.project)}`} state={{ child: item.project_id }} className="flex min-w-0 items-center gap-2 rounded-lg bg-dark-bg-tertiary px-3 py-2 text-sm hover:underline">
                <span className="truncate">{item.project}</span>
                {!item.online && active && <span className="shrink-0 text-dark-text-tertiary">· Offline</span>}<span aria-hidden="true">→</span>
              </Link>)}
            </div>
          </article>
        })}
        {!visible.length && <p className="col-span-full rounded-xl border border-dark-border-medium p-6">
          {hubs.length ? 'All Hubs are offline. Show offline Hubs in Settings.' : 'Use Hub locally without an account, or select Connect a Hub to sync.'}
        </p>}
      </div>}
    <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm text-dark-text-tertiary">
      <p>Online within 5 minutes · Up to 30 days of history</p>
      <a className="text-primary-400 hover:underline" href="https://taskai.cc/brain-hub">Setup guide ↗</a>
    </footer>
  </>
}

function Projects({ selected, initial }: { selected: number, initial?: number }) {
  const [params] = useSearchParams()
  const [data, setData] = useState<{ parents: TeamSummary[], children: Project[] } | null>()
  const [retry, setRetry] = useState(0)
  const [chosen, setChosen] = useState<number>()
  const [child, setChild] = useState(selected)
  useEffect(() => {
    let active = true
    Promise.all([api.listTeams(), api.getProjects()]).then(([parents, children]) => {
      if (active) setData({ parents: parents ?? [], children: children ?? [] })
    }).catch(() => { if (active) setData(null) })
    return () => { active = false }
  }, [retry])
  if (data === undefined) return <p role="status">Loading projects…</p>
  if (!data) return <p role="alert">Could not load projects. <button className="text-primary-400" onClick={() => { setData(undefined); setRetry(n => n + 1) }}>Try again</button></p>
  if (!data.parents.length && !data.children.length) return <Link to="/app/settings">Create a TaskAI project to share with a team</Link>
  const named = data.children.filter(p => p.name === params.get('subproject'))
  const legacy = data.children.find(p => p.id === selected) ?? (named.length === 1 ? named[0] : undefined)
  const linked = data.parents.filter(p => p.name === params.get('parent'))
  const target = chosen ?? initial ?? legacy?.team_id ?? (linked.length === 1 ? linked[0].id : undefined)
  const parent = data.parents.find(p => p.id === target) ?? (!target && !selected && !params.has('subproject') && !params.has('parent') ? data.parents[0] : undefined)
  const children = data.children.filter(p => parent && p.team_id === parent.id)
  const guests = data.children.filter(p => !data.parents.some(t => t.id === p.team_id))
  const current = data.children.find(p => p.id === (child || (chosen === undefined ? legacy?.id : undefined)))
  return <div className="mt-2 space-y-5">
    <h1 className="text-3xl font-semibold">Project memory</h1>
    {!!data.parents.length && <label className="flex items-center gap-3">Project
      <select aria-label="Project" className="min-w-0 rounded-lg border border-dark-border-medium bg-dark-bg-primary p-2" value={parent?.id ?? ''} onChange={event => { setChosen(Number(event.target.value)); setChild(0) }}>
        {!parent && <option value="">Choose a project</option>}
        {data.parents.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </label>}
    {parent && <>
      <p className="text-sm text-dark-text-secondary">Everyone in {parent.name} shares one memory across its subprojects. Unmapped categories stay private.</p>
      <ProjectMemories key={parent.id} id={parent.id} name={parent.name} retry={0} />
      <ProjectMailbox key={`mail-${parent.id}`} id={parent.id} />
      {!!children.length && <section className="space-y-2">
        <h2 className="font-semibold">Subprojects</h2>
        <div className="flex flex-wrap gap-2">{children.map(p => <button key={p.id} aria-pressed={current === p} className={button + ' border border-dark-border-medium aria-pressed:bg-dark-bg-tertiary'} onClick={() => setChild(p.id ?? 0)}>{p.name}</button>)}</div>

      </section>}
    </>}
    {!!guests.length && <section><h2>Guest subprojects</h2>
      {guests.map(p => <button className={button} key={p.id} onClick={() => { setChosen(-1); setChild(p.id ?? 0) }}>{p.name}</button>)}
    </section>}
    {current && <ProjectHubs key={current.id} project={current} showMemory={false} />}
  </div>
}

function ProjectMailbox({ id }: { id: number }) {
  const [open, setOpen] = useState(false)
  return <section>
    <button className={button} aria-expanded={open} onClick={() => setOpen(!open)}>Project mailbox {open ? '−' : '+'}</button>
    {open && <HubMailbox id={id} team={null} hubs={[]} />}
  </section>
}
