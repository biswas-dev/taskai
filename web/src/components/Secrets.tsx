import { useState, type FormEvent } from 'react'
import { apiClient } from '../lib/api'
import Card from './ui/Card'
import TextInput from './ui/TextInput'
import Button from './ui/Button'

type Entry = { name: string; version: number }

export default function Secrets() {
  const [items, setItems] = useState<Entry[]>()
  const [selected, select] = useState<Entry>()
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')

  async function refresh() {
    setBusy(true)
    setStatus('')
    select(undefined)
    try {
      setItems(await apiClient.listSecrets())
    } catch {
      setStatus('Cannot load secrets. Check that the vault is available.')
    } finally {
      setBusy(false)
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const name = selected?.name ?? String(data.get('name'))
    const value = String(data.get('value'))
    setBusy(true)
    setStatus('')
    try {
      const saved = await apiClient.saveSecret(name, value, selected?.version ?? 0)
      form.reset()
      setItems(previous => [...(previous ?? []).filter(item => item.name !== name), saved])
      select(undefined)
      setStatus('Secret saved.')
    } catch {
      setStatus('Could not save. Refresh to check the current version before you try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card id="secrets" className="shadow-md">
      <h2 className="text-xl font-semibold text-dark-text-primary">Secrets</h2>
      <p className="my-3 text-sm text-dark-text-secondary">
        Every agent, session and Hub with an API key for your account can read and change these encrypted secrets.
        Use public names. The list hides values.
      </p>
      <Button type="button" variant="secondary" loading={busy} onClick={refresh}>
        {items ? 'Refresh secrets' : 'Manage secrets'}
      </Button>
      {items && <>
        {items.length === 0 && <p className="my-3">No secrets yet.</p>}
        <ul className="my-3 divide-y divide-dark-border-subtle">
          {items.map(item => <li className="flex items-center justify-between gap-3 py-2" key={item.name}>
            <code className="break-all">{item.name} · v{item.version}</code>
            <Button type="button" disabled={busy} size="sm" variant="outline" onClick={() => { select(item); setStatus('') }}>
              Replace {item.name}
            </Button>
          </li>)}
        </ul>
        <form key={selected?.name ?? ''} onSubmit={save} className="space-y-3" autoComplete="off">
          {!selected && <TextInput id="secret-name" label="Secret name" name="name" required disabled={busy}
            pattern="[A-Za-z_][A-Za-z0-9_]{0,127}" helpText="Use letters, numbers and underscores. Start with a letter or underscore." />}
          <TextInput id="secret-value" label={selected ? `New value for ${selected.name}` : 'Secret value'}
            name="value" type="password" autoComplete="new-password" required disabled={busy} maxLength={16384} />
          <Button type="submit" disabled={busy}>{selected ? 'Save replacement' : 'Create secret'}</Button>
          {selected && <Button type="button" variant="ghost" disabled={busy} onClick={() => select(undefined)}>Cancel</Button>}
        </form>
      </>}
      <p role="status" className="mt-2 text-sm">{status}</p>
    </Card>
  )
}
