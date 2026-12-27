import { useState, type RefObject } from 'react'
import { Link } from 'react-router-dom'
import { useTheme } from '../state/ThemeContext'
import { useAuth } from '../state/AuthContext'
import Icon from '../components/BrainHubIcons'

const sections = [
  { name: 'Appearance', icon: 'desktop' },
  { name: 'Directory', icon: 'server' },
  { name: 'Account', icon: 'key' },
] as const

const controls = [
  { key: 'layout', label: 'Layout', help: 'Choose cards or a compact list.', options: ['Cards', 'Compact'] },
  { key: 'order', label: 'Sort by', help: 'Show recent check-ins first or sort by Hub name.', options: ['Recent', 'Name'] },
  { key: 'time', label: 'Time zone', help: 'Show check-ins in local time or UTC.', options: ['Local', 'UTC'] },
  { key: 'offline', label: 'Offline Hubs', help: 'A Hub appears offline after five minutes without a check-in.', options: ['Show', 'Hide'] },
  { key: 'refresh', label: 'Auto-refresh', help: 'My Hubs refreshes only while this tab is visible.', options: ['30', '60', '300', 'Manual'] },
] as const
export type Preferences = Record<typeof controls[number]['key'], string>
const row = 'flex flex-wrap items-center justify-between gap-3 border-b border-dark-border-subtle py-4 text-sm'
const field = 'rounded-lg border border-dark-border-medium bg-dark-bg-secondary px-3 py-2 text-sm'

export default function HubSettings({ dialog, prefs, change, reset, saved }: {
  dialog: RefObject<HTMLDialogElement>
  prefs: Preferences
  change: (next: Preferences) => void
  reset: () => void
  saved: boolean
}) {
  const { theme, toggleTheme } = useTheme()
  const { user } = useAuth()
  const [section, setSection] = useState<string>('Appearance')
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  const matches = (group: string, text: string) => query ? (group + ' ' + text).toLowerCase().includes(query) : group === section
  const appearance = matches('Appearance', 'theme light dark')
  const account = matches('Account', 'taskai security api keys sign in connection privacy')
  const visible = controls.filter(c => matches(c.key === 'layout' ? 'Appearance' : 'Directory', c.label + ' ' + c.help + ' ' + c.options.join(' ')))
  return <dialog ref={dialog} aria-labelledby="hub-settings-title" onClose={() => setSearch('')}
    className="m-auto max-h-[90dvh] w-[94vw] max-w-3xl rounded-2xl border border-dark-border-medium bg-dark-bg-primary text-dark-text-primary shadow-2xl backdrop:bg-black/60">
    <header className="sticky top-0 z-10 space-y-3 border-b border-dark-border-medium bg-dark-bg-primary p-5">
      <div className="flex items-center gap-3">
        <Icon name="settings" className="h-5 w-5" />
        <h2 id="hub-settings-title" className="mr-auto text-lg font-semibold">Settings</h2>
        <button aria-label="Close settings" className="h-9 w-9 rounded-lg text-xl hover:bg-dark-bg-tertiary" onClick={() => dialog.current?.close()}>×</button>
      </div>
      <input type="search" value={search} onChange={event => setSearch(event.target.value)} className={field + ' w-full'} placeholder="Find a setting…" aria-label="Find a setting" />
    </header>
    <div className="sm:grid sm:min-h-[360px] sm:grid-cols-[180px_1fr]">
      <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto bg-dark-bg-base p-2 sm:flex-col sm:p-3">
        {sections.map(({ name, icon }) => <button key={name} aria-current={!query && section === name ? 'page' : undefined}
          onClick={() => { setSection(name); setSearch('') }}
          className="flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm hover:bg-dark-bg-secondary aria-[current=page]:bg-dark-bg-tertiary">
          <Icon name={icon} className="hidden h-4 w-4 sm:block" />{name}
        </button>)}
      </nav>
      <div className="min-w-0 p-5">
      {(visible.length > 0 || appearance) && <h3 className="text-xs font-semibold uppercase tracking-widest text-[var(--bh-client)]">This browser</h3>}
      {appearance && <label className={row}>Theme
        <select aria-label="Theme" className={field} value={theme} onChange={toggleTheme}>
          <option value="light">Light</option><option value="dark">Dark</option>
        </select>
      </label>}
      {visible.map(c => <label className={row} key={c.key}>
        <span className="min-w-[9rem] flex-1">{c.label}<span className="mt-1 block text-xs text-dark-text-tertiary">{c.help}</span></span>
        <select aria-label={c.label} className={field} value={prefs[c.key]} onChange={event => change({ ...prefs, [c.key]: event.target.value })}>
          {c.options.map(option => <option key={option} value={option}>{c.key === 'refresh' && option !== 'Manual' ? option + ' seconds' : option}</option>)}
        </select>
      </label>)}
      {visible.some(c => c.key !== 'layout') && <button className="mt-4 text-sm text-primary-400" onClick={reset}>Reset directory preferences</button>}
      {!saved && <p role="alert">This browser could not save your preferences.</p>}
      {account && <section className="mt-6 space-y-3 text-sm">
        <h3 className="text-xs font-semibold uppercase tracking-widest text-[var(--bh-client)]">TaskAI account</h3>
        <p className="break-words">{user?.email}</p>
        <p>TaskAI user ID · {user?.id}</p>
        <p className="text-dark-text-tertiary">Your account shows your Hubs. Each Hub server uses an API key to check in. Project members can see the name and last check-in of a shared Hub. They cannot open your terminals here.</p>
        <div className="flex flex-wrap gap-4 text-primary-400">
          <Link to="/app/settings">Account settings →</Link>
          <Link to="/app/settings#api-keys">Manage API keys →</Link>
        </div>
      </section>}
      {!visible.length && !appearance && !account && <p role="status">No matching settings.</p>}
      </div>
    </div>
  </dialog>
}
