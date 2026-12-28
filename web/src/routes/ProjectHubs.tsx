import { useEffect, useState } from 'react'
import HubMailbox from './HubMailbox'
import { Link } from 'react-router-dom'
import { api, type Project } from '../lib/api'

type Rows = Awaited<ReturnType<typeof api.getProjectHubs>>

export default function ProjectHubs({ project }: { project: Project }) {
  const [rows, setRows] = useState<Rows | null>()
  const [retry, setRetry] = useState(0)
  const id = project.id
  const team = project.shared_with_team ? project.team_id : 0

  useEffect(() => {
    if (!id || team == null) {
      setRows(null)
      return
    }
    let disposed = false
    let timer: number
    async function refresh(projectId: number, teamId: number) {
      try {
        const hubs = await api.getProjectHubs(projectId, teamId)
        if (!disposed) setRows(hubs)
      } catch {
        if (!disposed) setRows(null)
      }
      if (!disposed) timer = window.setTimeout(() => refresh(projectId, teamId), 60000)
    }
    void refresh(id, team)
    return () => {
      disposed = true
      window.clearTimeout(timer)
    }
  }, [id, team, retry])

  return (
    <section className="flex-1 overflow-auto p-6">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold text-dark-text-primary">Connected Hubs</h2>
          <button className="text-sm text-primary-400" onClick={() => { setRows(undefined); setRetry(n => n + 1) }}>Refresh</button>
        </div>
        <p className="text-sm text-dark-text-secondary">
          {project.team_name && project.shared_with_team && <strong>{project.team_name} · </strong>}
          Hubs that checked in during the last five minutes. This list updates every minute.
        </p>
        <div className="overflow-auto rounded-lg border border-dark-border-subtle">
          {rows?.length ? (
            <table className="w-full text-left text-sm text-dark-text-primary">
              <thead className="bg-dark-bg-tertiary"><tr>
                <th className="p-3">Member</th><th className="p-3">Hub</th><th className="p-3">Last seen</th>
              </tr></thead>
              <tbody>{rows.map((row, index) => (
                <tr className="border-t border-dark-border-subtle" key={index}>
                  <td className="p-3">{row.member}</td><td className="p-3">{row.name}</td>
                  <td className="p-3">{new Date(row.last_seen * 1000).toLocaleString()}</td>
                </tr>
              ))}</tbody>
            </table>
          ) : <p role="status" className="p-4 text-dark-text-secondary">{rows === undefined ? 'Loading Hubs…' : rows === null ? 'Could not load Hubs. Check your project access and refresh.' : 'No Hubs checked in to this project in the last five minutes. Find your private Hubs in My Hubs.'}</p>}
        </div>
        {id && team && rows ? <HubMailbox key={`${id}:${team}`} id={id} team={team} hubs={rows} /> : null}
        <details className="rounded-xl border border-dark-border-medium p-4">
          <summary className="cursor-pointer font-medium">Connect a Hub to {project.name}</summary>
          <div className="mt-4 space-y-4">
        <ol className="list-decimal pl-5 space-y-2 text-sm text-dark-text-secondary">
          <li>Open <strong>Settings → Updates</strong> on your Hub server. Use version 0.1.35 or later.</li>
          <li>Create your own key in <Link to="/app/settings#api-keys" className="text-primary-400 underline">TaskAI → Settings → API Keys</Link>. Never share it.</li>
          <li>Open <strong>Hub → Settings → Shared memory</strong>. Paste the key and select <strong>Save</strong>.</li>
          <li>Open <strong>Settings → Categories</strong>.{' '}
            {project.shared_with_team && project.team_name
              ? <>Wait up to a minute for <strong>{project.team_name}</strong>. If it is missing, select <strong>Join a team category</strong> and choose {project.team_name} · {project.name} (#{id}).</>
              : <>Create or select the same category name your teammates use.</>}
          </li>
          <li>For an existing category, select <strong>Team and memories</strong>. Link <strong>{project.name} (#{id})</strong>. Project members can now see your name, Hub name and last check-in.</li>
          <li>Wait a minute, then select <strong>Refresh</strong> above. Check that your name and Hub appear together.</li>
          <li>Start a new session and choose <strong>{project.shared_with_team && project.team_name ? project.team_name : 'the linked category'}</strong>. Unlocked sessions do not use team lessons.</li>
        </ol>
        {project.shared_with_team && <p className="text-sm text-dark-text-secondary">
          To publish short summaries of tested fixes, enable automatic sharing under <strong>Team and memories</strong> and select <strong>Save fix sharing</strong>. Start a new session with Brain MCP enabled. The directory does not share transcripts.
        </p>}
        <Link className="inline-block text-sm text-primary-400" to={`/app/projects/${id}?tab=wiki`}>Open shared lessons in the project wiki →</Link>
          </div>
        </details>
      </div>
    </section>
  )
}
