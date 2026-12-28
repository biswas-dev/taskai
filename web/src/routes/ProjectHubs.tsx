import ProjectMemories from './ProjectMemories'
import { useEffect, useState } from 'react'
import HubMailbox from './HubMailbox'
import { Link } from 'react-router-dom'
import { api, type Project } from '../lib/api'

type Rows = Awaited<ReturnType<typeof api.getProjectHubs>>

export default function ProjectHubs({ project, showMemory = true }: { project: Project, showMemory?: boolean }) {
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
    <section className={showMemory ? 'flex-1 overflow-auto p-6' : 'py-5'}>
      <div className="mx-auto max-w-4xl space-y-5">
        {showMemory && !!project.team_id && <ProjectMemories key={project.team_id} id={project.team_id} name={project.team_name ?? 'Project'} retry={retry} />}
        <details open={!showMemory} className="rounded-xl border border-dark-border-subtle p-4">
        <summary className="cursor-pointer font-medium">Subproject activity and mailbox</summary>
        <div className="mt-4 flex items-center justify-between gap-3">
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
          ) : <p role="status" className="p-4 text-dark-text-secondary">{rows === undefined ? 'Loading Hubs…' : rows === null ? 'Could not load Hubs. Check your project access and refresh.' : 'No Hubs checked in to this subproject in the last five minutes. Find your private Hubs in My Hubs.'}</p>}
        </div>
        {id && team && rows ? <HubMailbox key={`${id}:${team}`} id={id} team={team} hubs={rows} /> : null}
        <Link className="mt-4 inline-block text-sm text-primary-400" to={`/app/projects/${id}?tab=wiki`}>Open shared lessons in the project wiki →</Link>
        </details>
      </div>
    </section>
  )
}
