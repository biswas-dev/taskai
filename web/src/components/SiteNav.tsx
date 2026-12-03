import { Link, useLocation } from 'react-router-dom'

// The top menu of the public pages. Landing and Brain Hub use this one component, so the bar is the same on both.
const SECTIONS = [
  { id: 'memories', label: 'Memories' },
  { id: 'features', label: 'Features' },
  { id: 'ai', label: 'AI agents' },
  { id: 'integrations', label: 'Integrations' },
]
const linkClass = 'hover:text-dark-text-primary transition-colors'

export default function SiteNav() {
  const { pathname } = useLocation()
  // The sections are on the landing page. From another page, the same links go there.
  const prefix = pathname === '/' ? '' : '/'
  const onBrainHub = pathname.replace(/\/+$/, '') === '/brain-hub'

  return (
    <nav aria-label="Main" className="fixed top-0 left-0 right-0 z-50 bg-dark-bg-base/80 backdrop-blur-lg border-b border-dark-border-subtle">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <img src="/logo.svg" alt="" className="w-7 h-7" />
          <span className="text-base font-semibold tracking-tight">TaskAI</span>
        </Link>
        <div className="hidden md:flex items-center gap-8 text-sm text-dark-text-tertiary">
          {SECTIONS.map(s => (
            <a key={s.id} href={`${prefix}#${s.id}`} className={linkClass}>{s.label}</a>
          ))}
          <Link to="/brain-hub" aria-current={onBrainHub ? 'page' : undefined} className={onBrainHub ? 'text-dark-text-primary' : linkClass}>Brain Hub</Link>
          <a href="/blog/" className={linkClass}>Blog</a>
          <a href="/docs/" className={linkClass}>Docs</a>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/login" className="text-sm text-dark-text-tertiary hover:text-dark-text-primary transition-colors">
            Sign in
          </Link>
          <Link
            to="/signup"
            className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-primary-500 hover:bg-primary-600 rounded-md shadow-linear-sm transition-all duration-150"
          >
            Get started free
          </Link>
        </div>
      </div>
    </nav>
  )
}
