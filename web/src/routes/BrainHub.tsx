import { Link, useLocation } from 'react-router-dom'
import BrainHubDiagram from '../components/BrainHubDiagram'
import BrainHubDownloads from '../components/BrainHubDownloads'
import BrainHubFeatures from '../components/BrainHubFeatures'
import Icon from '../components/BrainHubIcons'
import { BRAIN_HUB_REPO, useBrainHubRelease } from '../components/brainHubRelease'

const REPO = BRAIN_HUB_REPO
const linkClass = 'text-primary-400 hover:text-primary-300 underline underline-offset-2 rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500'
const eyebrow = 'text-sm font-semibold uppercase tracking-wider text-primary-400'
const h2Class = 'mt-2 text-2xl md:text-3xl font-bold tracking-tight'

const sides = [
  {
    kind: 'server',
    icon: 'server',
    title: 'Server: the hub',
    body: 'A hub runs the terminals, the sessions, memory, skills and rules. It runs on a computer you own.',
    tint: 'bg-[var(--bh-server-soft)] text-[var(--bh-server)] ring-[var(--bh-server)]',
  },
  {
    kind: 'client',
    icon: 'desktop',
    title: 'Client: the app',
    body: 'An app shows the work and sends your input. Closing the app does not stop the agents.',
    tint: 'bg-[var(--bh-client-soft)] text-[var(--bh-client)] ring-[var(--bh-client)]',
  },
] as const

const connectSteps = [
  'Install the hub and the desktop app.',
  'In TaskAI, open Settings and make an API key.',
  <>In the hub, open Settings and add the key. You can also run <code className="px-1.5 py-0.5 rounded bg-dark-bg-tertiary text-sm font-mono">hub memory key set</code>.</>,
]

export default function BrainHub() {
  const inApp = useLocation().pathname.startsWith('/app')
  const { release } = useBrainHubRelease()

  return (
    <div className={inApp ? 'text-dark-text-primary' : 'min-h-screen bg-dark-bg-base text-dark-text-primary'}>
      {!inApp && (
        <nav className="sticky top-0 z-20 border-b border-dark-border-subtle bg-dark-bg-base/85 backdrop-blur">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
            <Link to="/" className="flex items-center gap-2.5 min-h-[44px] rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500">
              <img src="/logo.svg" alt="" className="w-7 h-7" />
              <span className="text-base font-semibold tracking-tight">TaskAI</span>
            </Link>
            <Link to="/signup" className="inline-flex min-h-[44px] items-center rounded-lg border border-dark-border-strong px-4 text-sm font-medium text-dark-text-secondary transition-colors hover:border-primary-500/60 hover:text-dark-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500">
              Get started free
            </Link>
          </div>
        </nav>
      )}

      <main>
        <header className="relative overflow-hidden">
          <div aria-hidden="true" className="bh-hero-bg pointer-events-none absolute inset-0" />
          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-10 md:pt-20 md:pb-14">
            <div className="max-w-4xl mx-auto text-center">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-primary-500/40 bg-primary-500/10 px-3 py-1 text-sm font-medium text-primary-400">
                  Brain Hub <span aria-hidden="true">·</span> add-on for TaskAI
                </span>
                {release && (
                  <span className="inline-flex items-center gap-2 rounded-full border border-dark-border-strong bg-dark-bg-primary px-3 py-1 text-sm font-medium text-dark-text-secondary">
                    <span aria-hidden="true" className="h-2 w-2 rounded-full bg-success-500" />
                    Version {release.version}
                  </span>
                )}
              </div>
              <h1 className="mt-5 text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight leading-[1.08]">
                One brain for <span className="text-primary-400">every coding agent</span>
              </h1>
              <p className="mt-5 text-lg md:text-xl text-dark-text-secondary leading-relaxed">
                Brain Hub runs Claude Code, Codex and Gemini on every computer you own. They share one memory, one set of skills and one set of rules. TaskAI keeps the record of the work.
              </p>
            </div>

            <section aria-labelledby="brain-hub-download" className="mt-10 md:mt-12 rounded-3xl border border-dark-border-medium bg-dark-bg-secondary/70 p-4 sm:p-6 shadow-linear backdrop-blur">
              <div className="mb-4 sm:mb-5 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                <h2 id="brain-hub-download" className="text-lg font-semibold">Download the apps</h2>
                <p className="text-sm text-dark-text-tertiary">
                  The app connects to your hub. To install the hub itself, read{' '}
                  <a className={linkClass} href={`${REPO}/blob/main/docs/getting-started.md`} target="_blank" rel="noopener noreferrer">Getting started</a>.
                </p>
              </div>
              <BrainHubDownloads showVersion={false} />
            </section>
          </div>
        </header>

        <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-16 md:pb-24">
          <section aria-labelledby="brain-hub-how" className="pt-6 md:pt-10">
            <p className={eyebrow}>How it works</p>
            <h2 id="brain-hub-how" className={h2Class}>How the server and the apps fit together</h2>
            <div className="mt-5 mb-6 grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
              {sides.map(s => (
                <div key={s.kind} className="flex gap-4 rounded-2xl border border-dark-border-medium bg-dark-bg-primary p-4 sm:p-5">
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${s.tint}`}>
                    <Icon name={s.icon} className="h-6 w-6" />
                  </span>
                  <div>
                    <h3 className="font-semibold">{s.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-dark-text-secondary">{s.body}</p>
                  </div>
                </div>
              ))}
            </div>
            <BrainHubDiagram />
          </section>

          <section aria-labelledby="brain-hub-why" className="mt-16 md:mt-24">
            <p className={eyebrow}>What it does</p>
            <h2 id="brain-hub-why" className={`${h2Class} mb-6`}>How Brain Hub and TaskAI make development faster</h2>
            <BrainHubFeatures />
          </section>

          <section aria-labelledby="brain-hub-connect" className="mt-16 md:mt-24">
            <p className={eyebrow}>Set up</p>
            <h2 id="brain-hub-connect" className={h2Class}>Connect Brain Hub to TaskAI</h2>
            <ol role="list" className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-4">
              {connectSteps.map((step, i) => (
                <li key={i} className="flex gap-4 rounded-2xl border border-dark-border-medium bg-dark-bg-primary p-4 sm:p-5">
                  <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-600 text-sm font-semibold text-white">{i + 1}</span>
                  <span className="text-dark-text-secondary leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="brain-hub-license" className="mt-16 md:mt-24 rounded-2xl border border-dark-border-medium bg-dark-bg-primary p-5 sm:p-6">
            <h2 id="brain-hub-license" className="text-xl font-semibold">License</h2>
            <p className="mt-2 text-dark-text-secondary leading-relaxed">
              Brain Hub (llm-brain) is open source under the MIT license. Read the{' '}
              <a className={linkClass} href={REPO} target="_blank" rel="noopener noreferrer">source code</a> and the{' '}
              <a className={linkClass} href={`${REPO}/blob/main/LICENSE`} target="_blank" rel="noopener noreferrer">MIT license</a>.
            </p>
            <p className="mt-2 text-dark-text-secondary leading-relaxed">
              TaskAI is a proprietary service. It is not open source.
            </p>
          </section>
        </div>
      </main>
    </div>
  )
}
