import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, Company as CompanyData, CompanyMember } from '../lib/api'

const roleLabel: Record<string, string> = { owner: 'Owner', admin: 'Admin', member: 'Member' }
const statusLabel: Record<string, string> = { active: 'Active', not_signed_in: 'Not signed in yet', disabled: 'Disabled in SSO' }

function Avatar({ member }: { member: CompanyMember }) {
  if (member.avatar_url) {
    return <img src={member.avatar_url} alt="" referrerPolicy="no-referrer" className="w-9 h-9 rounded-full object-cover flex-shrink-0" />
  }
  const initial = (member.name || member.email).charAt(0).toUpperCase()
  return (
    <div className="w-9 h-9 rounded-full bg-primary-500/15 border border-primary-500/25 flex items-center justify-center flex-shrink-0">
      <span className="text-sm font-semibold text-primary-400">{initial}</span>
    </div>
  )
}

/** Company page: everyone in the company and the projects they all share. */
export default function Company() {
  const [company, setCompany] = useState<CompanyData | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'outside' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    setState('loading')
    api.getCompany()
      .then(c => { if (!live) return; setCompany(c); setState(c ? 'ready' : 'outside') })
      .catch(() => { if (live) setState('error') })
    return () => { live = false }
  }, [attempt])

  if (state === 'outside') {
    return <div className="p-6 text-sm text-dark-text-tertiary">This page is for members of the company only.</div>
  }
  if (state === 'error') {
    return (
      <div className="p-6 text-sm text-dark-text-tertiary">
        The company could not be loaded.{' '}
        <button type="button" className="underline" onClick={() => setAttempt(a => a + 1)}>Try again</button>
      </div>
    )
  }
  if (state === 'loading' || !company) {
    return <div className="p-6 text-sm text-dark-text-tertiary">Loading…</div>
  }

  return (
    <div className="p-6 max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-dark-text-primary">{company.name}</h1>
        <p className="mt-1 text-sm text-dark-text-tertiary">Project team and shared subprojects</p>
      </div>

      <div className="rounded-lg border border-primary-500/30 bg-primary-500/10 px-4 py-3 text-sm text-dark-text-secondary" role="note">
        All {company.name} project members can access its shared subprojects. Membership comes from company SSO
        ({company.domain}): people join when they are added there, and lose access when they are disabled there.
      </div>

      <section aria-labelledby="company-members">
        <h2 id="company-members" className="text-sm font-semibold text-dark-text-primary mb-2">Members ({company.members.length})</h2>
        <ul className="divide-y divide-dark-border-subtle rounded-lg border border-dark-border-subtle">
          {company.members.map(m => (
            <li key={m.id} className="flex items-center gap-3 px-4 py-3">
              <Avatar member={m} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-dark-text-primary truncate">{m.name || m.email}</p>
                <p className="text-xs text-dark-text-tertiary truncate">{m.email}{m.via_sso ? ' · company SSO' : ''}</p>
              </div>
              <span className="text-xs text-dark-text-secondary">{roleLabel[m.role] ?? m.role}</span>
              <span className={`text-xs rounded-full px-2 py-0.5 ${m.status === 'active' ? 'bg-green-500/15 text-green-400' : m.status === 'disabled' ? 'bg-red-500/15 text-red-400' : 'bg-dark-bg-tertiary text-dark-text-tertiary'}`}>
                {statusLabel[m.status] ?? m.status}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="company-projects">
        <h2 id="company-projects" className="text-sm font-semibold text-dark-text-primary mb-2">Shared subprojects ({company.projects.length})</h2>
        <ul className="flex flex-wrap gap-2">
          {company.projects.map(p => (
            <li key={p.id}>
              <Link to={`/app/projects/${p.id}`} className="inline-block rounded-md border border-dark-border-subtle px-3 py-1.5 text-sm text-dark-text-secondary hover:bg-dark-bg-tertiary">
                {p.name}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
