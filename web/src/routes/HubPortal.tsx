import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type Project } from '../lib/api'
import { useAuth } from '../state/AuthContext'
import ProjectHubs from './ProjectHubs'

export default function HubPortal() {
  const { user, logout } = useAuth()
  const [projects, setProjects] = useState<Project[] | null>()
  const [selected, setSelected] = useState<number>()
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    api.getProjects().then(rows => {
      if (active) setProjects(rows ?? [])
    }).catch(() => {
      if (active) setProjects(null)
    })
    return () => { active = false }
  }, [retry])

  const project = projects?.find(p => p.id === selected) ?? projects?.[0]
  return (
    <main className="min-h-screen bg-dark-bg-base text-dark-text-primary">
      <header className="border-b border-dark-border-subtle bg-dark-bg-primary">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-4 px-6 py-4">
          <img src="/logo.svg" width="32" height="32" alt="" />
          <h1 className="mr-auto text-lg font-semibold">Brain Hub</h1>
          <a href="https://taskai.cc/brain-hub" className="text-sm text-primary-400">Setup guide</a>
          <button onClick={logout} className="text-sm">Sign out</button>
        </div>
      </header>
      <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-3 px-6 pt-6 text-sm">
        {project ? (
          <label className="flex min-w-0 items-center gap-3">
            Project
            <select className="min-w-0 rounded-lg border border-dark-border-medium bg-dark-bg-primary p-2"
              value={project.id} onChange={event => setSelected(Number(event.target.value))}>
              {projects?.map(p => <option key={p.id} value={p.id}>{p.name} (#{p.id})</option>)}
            </select>
          </label>
        ) : projects === undefined ? <p role="status">Loading projects…</p>
          : projects === null ? <p role="alert">Could not load projects. <button className="text-primary-400" onClick={() => { setProjects(undefined); setRetry(n => n + 1) }}>Try again</button></p>
          : <Link className="text-primary-400" to="/app">Create a project in TaskAI to connect a Hub</Link>}
        <span className="ml-auto truncate text-dark-text-secondary">{user?.email}</span>
      </div>
      {project && <ProjectHubs key={project.id} project={project} />}
    </main>
  )
}
