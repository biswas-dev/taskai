import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'

export default function ConnectHub() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [key, setKey] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function create() {
    setBusy(true)
    setMessage('')
    try {
      const result = await api.createAPIKey({ name: 'Brain Hub' })
      setKey(result.key)
    } catch {
      setMessage('Could not confirm key creation. Check Manage keys before you try again.')
    } finally {
      setBusy(false)
    }
  }
  return <>
    <button className="ml-auto rounded-lg bg-primary-600 px-4 py-2 text-sm text-white" onClick={() => dialog.current?.showModal()}>Connect a Hub</button>
    <dialog ref={dialog} aria-labelledby="connect-title" onCancel={event => { if (busy) event.preventDefault() }}
      onClose={() => { setKey(''); setMessage(''); setVisible(false) }}
      className="m-auto w-[min(26rem,94vw)] space-y-4 rounded-xl bg-dark-bg-primary p-5 text-dark-text-primary backdrop:bg-black/60">
      <h2 id="connect-title" className="text-xl font-semibold">Connect a Hub</h2>
      <p>Local use needs no account. Connect your own Hub to sync with TaskAI.</p>
      <p className="text-sm">This key gives access to your TaskAI account. Only paste it into a Hub you trust. Revoke it in <Link className="text-primary-400" to="/app/settings#api-keys">Manage keys</Link>.</p>
      {key ? <>
        <p>In Hub, open <strong>Settings → Shared memory</strong>. Paste the key and select Save.</p>
        <input className="w-full rounded bg-dark-bg-base p-2" type={visible ? 'text' : 'password'} autoComplete="off" readOnly aria-label="Hub key" value={key} onFocus={e => e.currentTarget.select()} />
        <button className="mr-4" onClick={() => setVisible(!visible)}>{visible ? 'Hide key' : 'Show key'}</button>
        <button className="text-primary-400" onClick={async () => {
          try { await navigator.clipboard.writeText(key); setMessage('Key copied. Clear your clipboard after setup.') }
          catch { setMessage('Show the key, select it and copy it manually.') }
        }}>Copy key</button>
      </> : <button disabled={busy} onClick={create} className="text-primary-400">{busy ? 'Creating key…' : 'Create Hub key'}</button>}
      <button className="ml-4" disabled={busy} onClick={() => dialog.current?.close()}>{key ? 'Done' : 'Close'}</button>
      <p role="status">{message}</p>
    </dialog>
  </>
}
