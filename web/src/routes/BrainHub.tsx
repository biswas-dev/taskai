import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import BrainHubConnect from '../components/BrainHubConnect'
import BrainHubDiagram from '../components/BrainHubDiagram'
import BrainHubDownloads from '../components/BrainHubDownloads'
import BrainHubHeroArt from '../components/BrainHubHeroArt'
import BrainHubStoryboard from '../components/BrainHubStoryboard'
import BrainHubTiles from '../components/BrainHubTiles'
import { BRAIN_HUB_REPO, useBrainHubRelease } from '../components/brainHubRelease'

const REPO = BRAIN_HUB_REPO
const linkClass = 'text-primary-400 hover:text-primary-300 underline underline-offset-2 rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500'
const AGENTS = [
  { name: 'Claude Code', dot: 'var(--bh-neon-coral)' },
  { name: 'Codex', dot: 'var(--bh-neon-server)' },
  { name: 'Gemini', dot: 'var(--bh-neon-client)' },
]
const shell = 'max-w-6xl mx-auto px-4 sm:px-6'

function Heading({ id, eyebrow, children, sub }: { id: string; eyebrow: string; children: ReactNode; sub?: string }) {
  return (
    <div className="mb-8 md:mb-10">
      <p className="inline-block -rotate-1 rounded-md border-2 border-[var(--bh-ink)] bg-[var(--bh-neon-sync)] px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-widest text-[#1b1204]">{eyebrow}</p>
      <h2 id={id} className="mt-3 text-3xl font-black tracking-tight sm:text-4xl md:text-5xl">{children}</h2>
      {sub && <p className="mt-3 max-w-2xl text-lg text-dark-text-secondary">{sub}</p>}
    </div>
  )
}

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
          <div className={`relative ${shell} pt-10 pb-6 md:pt-16 md:pb-8`}>
            <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)] lg:gap-10">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full border-2 border-[var(--bh-ink)] bg-dark-bg-primary px-3 py-1 text-sm font-bold">
                    Brain Hub <span aria-hidden="true">·</span> add-on for TaskAI
                  </span>
                  {release && (
                    <span className="inline-flex items-center gap-2 rounded-full border border-dark-border-strong bg-dark-bg-primary px-3 py-1 text-sm font-medium text-dark-text-secondary">
                      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-success-500" />
                      Version {release.version}
                    </span>
                  )}
                </div>
                <h1 className="mt-6 text-[2.5rem] font-black leading-[1] tracking-[-0.04em] sm:text-6xl lg:text-[3.5rem] xl:text-[4rem]">
                  <span className="block">Your agents live</span>{' '}
                  <span className="block whitespace-nowrap text-[var(--bh-server)] underline decoration-[0.08em] underline-offset-[0.14em]">on your computers.</span>{' '}
                  <span className="mt-2 block">Your phone is</span>{' '}
                  <span className="block whitespace-nowrap text-[var(--bh-client)] underline decoration-[0.08em] underline-offset-[0.14em]">just a window.</span>
                </h1>
                <p className="mt-6 max-w-xl text-lg leading-relaxed text-dark-text-secondary md:text-xl">
                  Brain Hub runs Claude Code, Codex and Gemini on machines you own. The apps just show them.
                </p>
                <ul aria-label="Agents it runs" className="mt-5 flex flex-wrap gap-2.5">
                  {AGENTS.map(a => (
                    <li key={a.name} className="inline-flex min-h-[44px] items-center gap-2 rounded-full border-[3px] border-[var(--bh-ink)] bg-dark-bg-primary px-4 text-sm font-bold shadow-[3px_3px_0_var(--bh-shade)]">
                      <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ background: a.dot }} />
                      {a.name}
                    </li>
                  ))}
                </ul>
              </div>
              <BrainHubHeroArt />
            </div>

            <section aria-labelledby="brain-hub-download" className="mt-8 rounded-[28px] border-[3px] border-[var(--bh-ink)] bg-dark-bg-secondary/80 p-4 shadow-[7px_7px_0_var(--bh-shade)] backdrop-blur sm:p-5">
              <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                <h2 id="brain-hub-download" className="text-xl font-extrabold">Download the apps</h2>
                <p className="text-sm text-dark-text-tertiary">
                  The app connects to your hub. To install the hub itself, read{' '}
                  <a className={linkClass} href={`${REPO}/blob/main/docs/getting-started.md`} target="_blank" rel="noopener noreferrer">Getting started</a>.
                </p>
              </div>
              <BrainHubDownloads showVersion={false} />
            </section>
          </div>
        </header>

        <section aria-labelledby="brain-hub-how" className={`${shell} pt-16 md:pt-24`}>
          <Heading id="brain-hub-how" eyebrow="The idea">How it works</Heading>
          <BrainHubStoryboard />
        </section>

        <section aria-labelledby="brain-hub-watch" className="mt-16 border-y border-dark-border-subtle bg-dark-bg-secondary py-14 md:mt-24 md:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="mx-auto max-w-6xl">
              <Heading id="brain-hub-watch" eyebrow="Deep dive" sub="Pick an idea, then press Play. A dot shows the data on its way.">Watch the data move</Heading>
            </div>
            <BrainHubDiagram />
          </div>
        </section>

        <section aria-labelledby="brain-hub-why" className={`${shell} mt-16 md:mt-24`}>
          <Heading id="brain-hub-why" eyebrow="What you get">One brain, five superpowers</Heading>
          <BrainHubTiles />
        </section>

        <section aria-labelledby="brain-hub-connect" className={`${shell} mt-16 md:mt-24`}>
          <Heading id="brain-hub-connect" eyebrow="Set up">Connect Brain Hub to TaskAI</Heading>
          <BrainHubConnect />
        </section>

        <section aria-labelledby="brain-hub-license" className={`${shell} mt-16 pb-16 md:mt-24 md:pb-24`}>
          <div className="rounded-2xl border-2 border-dark-border-strong bg-dark-bg-primary p-5 sm:p-6">
            <h2 id="brain-hub-license" className="text-xl font-extrabold">License</h2>
            <p className="mt-2 text-dark-text-secondary leading-relaxed">
              Brain Hub (llm-brain) is open source under the MIT license. Read the{' '}
              <a className={linkClass} href={REPO} target="_blank" rel="noopener noreferrer">source code</a> and the{' '}
              <a className={linkClass} href={`${REPO}/blob/main/LICENSE`} target="_blank" rel="noopener noreferrer">MIT license</a>.
            </p>
            <p className="mt-2 text-dark-text-secondary leading-relaxed">
              TaskAI is a proprietary service. It is not open source.
            </p>
          </div>
        </section>
      </main>
    </div>
  )
}
