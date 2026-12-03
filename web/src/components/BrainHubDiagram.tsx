import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import BrainHubPacket from './BrainHubPacket'
import BrainHubPanel from './BrainHubPanel'
import Icon from './BrainHubIcons'
import type { IconName } from './BrainHubIcons'
import { CHIPS, CLIENTS, HUBS, NODES, TOPICS } from './brainHubDiagramData'
import type { Group, Kind } from './brainHubDiagramData'
import { makeFlows } from './brainHubFlows'
import { NARROW, WIDE } from './brainHubLayout'
import type { ChipId, Layout } from './brainHubLayout'

const prefersReducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// The phone drawing has bigger text and stacked hubs. The query is the same one that Tailwind calls "below sm".
const PHONE = '(max-width: 639px)'
function usePhone(): boolean {
  const [phone, setPhone] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia(PHONE).matches === true)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const query = window.matchMedia(PHONE)
    if (typeof query.addEventListener !== 'function') return
    const change = () => setPhone(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])
  return phone
}

const TOPIC_ICON: Record<string, IconName> = { overview: 'server', terminals: 'terminal', memory: 'memory', skills: 'skills', rules: 'rules', sync: 'cloud' }
const FLOWS = { wide: makeFlows(WIDE), narrow: makeFlows(NARROW) }

const swatchClass: Record<Kind, string> = {
  server: 'bg-[var(--bh-server-soft)] border-[var(--bh-server)]',
  client: 'bg-[var(--bh-client-soft)] border-[var(--bh-client)]',
  sync: 'bg-[var(--bh-sync-soft)] border-[var(--bh-sync)]',
}
const focusClass = 'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-primary-500'
const buttonClass = `min-h-[44px] px-4 py-2 text-sm font-semibold rounded-lg border transition-colors ${focusClass}`
const idle = 'bg-dark-bg-primary text-dark-text-primary border-dark-border-strong hover:border-primary-500/60'
const pressed = 'bg-primary-600 text-white border-primary-600'
const cardClass = 'rounded-2xl bg-dark-bg-primary border border-dark-border-medium'

const rowStart = (start: number, size: number, n: number, gap: number) => start - (n * size + (n - 1) * gap) / 2 // left edge of a row of icons that is centred on `start`

export default function BrainHubDiagram() {
  const titleId = useId()
  const stageRef = useRef<HTMLDivElement>(null)
  const phone = usePhone()
  const L: Layout = phone ? NARROW : WIDE
  const [reduce] = useState(prefersReducedMotion)
  const [topicId, setTopicId] = useState(TOPICS[0].id)
  const [selected, setSelected] = useState<string | null>(null) // key of a box that was tapped
  const [stepNo, setStepNo] = useState(-1)
  const [auto, setAuto] = useState(false)
  const [running, setRunning] = useState(false)
  const [runId, setRunId] = useState(0)
  const [live, setLive] = useState(!reduce)

  const topic = TOPICS.find(t => t.id === topicId) ?? TOPICS[0]
  const steps = FLOWS[L.id][topic.id]
  const lastStep = stepNo >= steps.length - 1
  const pulsing = stepNo >= 0 ? steps[stepNo].pulse ?? [] : []

  const stop = () => {
    setAuto(false)
    setRunning(false)
  }
  const go = (i: number, continuous: boolean) => {
    setStepNo(i)
    setAuto(continuous)
    setRunId(n => n + 1)
    setRunning(true)
  }
  const onStepDone = () => {
    if (auto && !lastStep) go(stepNo + 1, true)
    else stop()
  }
  const choose = (id: string) => {
    stop()
    setStepNo(-1)
    setSelected(null)
    setTopicId(id)
  }
  const pick = (key: string) => {
    stop()
    setStepNo(-1)
    setSelected(key)
  }
  const play = () => {
    if (auto) stop()
    else go(0, true)
  }
  const next = () => {
    if (!auto && !lastStep) go(stepNo + 1, false)
  }

  // When the drawing scrolls into view, play the first topic once. Not for a visitor who asks for less motion,
  // and not after the visitor has used the controls.
  const autoplay = useRef<() => void>()
  autoplay.current = () => {
    if (stepNo < 0 && !selected && topicId === TOPICS[0].id) go(0, true)
  }
  useEffect(() => {
    const stage = stageRef.current
    if (reduce || !stage || typeof IntersectionObserver === 'undefined') return
    const watcher = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) {
        watcher.disconnect()
        autoplay.current?.()
      }
    }, { threshold: 0.3 })
    watcher.observe(stage)
    return () => watcher.disconnect()
  }, [reduce])

  // Dim the boxes that the topic does not use. A tapped box shows everything.
  const dim = (group: Group) => !selected && !topic.show.includes('all') && !topic.show.includes(group)
  const nodeProps = (key: string, group: Group, kind: Kind, extra = '') => {
    const [id, hubId] = key.split('@')
    const hub = HUBS.find(h => h.id === hubId)
    return {
      className: `bh-node bh-${kind} ${extra} ${selected === key ? 'bh-sel' : ''} ${pulsing.includes(key) ? 'bh-pulse' : ''} ${dim(group) ? 'bh-dim' : ''}`,
      tabIndex: 0,
      role: 'button',
      'aria-label': `${NODES[id].title}${hub ? ` on ${hub.label}` : ''}, ${kind}`,
      onClick: () => pick(key),
      onKeyDown: (e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          pick(key)
        }
      },
    }
  }
  // A new key restarts the glow animation on each step.
  const rectKey = (key: string) => (pulsing.includes(key) ? `pulse-${runId}` : 'still')
  const ci = L.clientIcon
  const caption = stepNo >= 0 ? steps[stepNo].c : 'Press Play to follow the data, or tap a box.'

  return (
    <div>
      <div role="group" aria-label="Choose an idea" className="grid grid-cols-2 sm:flex sm:flex-wrap sm:justify-center gap-2 mb-5">
        {TOPICS.map(t => {
          const on = !selected && t.id === topic.id
          return (
            <button key={t.id} type="button" aria-pressed={on} onClick={() => choose(t.id)} className={`${buttonClass} flex items-center justify-center sm:justify-start gap-2 text-left ${on ? pressed : idle}`}>
              <Icon name={TOPIC_ICON[t.id]} className="h-4 w-4 shrink-0" />
              {t.tab}
            </button>
          )
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,660px)_minmax(0,1fr)] gap-5 lg:gap-6 items-start">
        <div ref={stageRef} className={`${cardClass} bh-stage p-3 sm:p-4 shadow-linear`}>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <button type="button" onClick={play} className={`${buttonClass} ${auto ? idle : 'bg-primary-600 hover:bg-primary-700 text-white border-transparent'}`}>
              {auto ? 'Stop' : lastStep ? 'Play again' : 'Play'}
            </button>
            <button type="button" onClick={next} disabled={auto || lastStep} className={`${buttonClass} ${idle} disabled:opacity-50 disabled:cursor-default`}>
              {stepNo < 0 ? 'Step 1' : 'Next step'}
            </button>
            <button type="button" onClick={() => setLive(v => !v)} aria-pressed={live} className={`${buttonClass} ml-auto ${live ? pressed : idle}`}>
              Live traffic lines
            </button>
          </div>

          <svg
            viewBox={`0 0 ${L.w} ${L.h}`}
            role="group"
            aria-labelledby={titleId}
            className={`bh-svg bh-${L.id} block w-full h-auto mx-auto ${phone ? 'max-w-[430px]' : ''} ${live ? 'bh-live' : ''}`}
          >
            <title id={titleId}>Five clients connect over a private network to three hubs. Each hub syncs with TaskAI.</title>

            <text className="bh-band bh-band-client" x={L.clientBand[0]} y={L.clientBand[1]}>Clients (apps)</text>
            <g className={dim('links') ? 'bh-dim' : ''}>
              {L.links.map(d => <path key={d} className="bh-link" d={d} />)}
            </g>
            <g className={dim('synclinks') ? 'bh-dim' : ''}>
              {L.syncLinks.map(d => <path key={d} className="bh-link bh-link-sync" d={d} />)}
            </g>
            <rect className="bh-bus" x={L.bus.x} y={L.bus.y} width={L.bus.w} height={L.bus.h} rx={L.bus.h / 2} />
            <text className="bh-lab" x={L.bus.x + L.bus.w / 2} y={L.bus.y + L.bus.h / 2 + 4.5} textAnchor="middle">Your private network (Tailscale)</text>

            {CLIENTS.map((c, i) => {
              const r = L.clients[i]
              const cx = r.x + r.w / 2
              const x0 = rowStart(cx, ci.size, c.icons.length, 4)
              return (
                <g key={c.id} {...nodeProps(c.id, 'clients', 'client')}>
                  <rect key={rectKey(c.id)} x={r.x} y={r.y} width={r.w} height={r.h} rx="12" />
                  {c.icons.map((name, k) => <Icon key={name} name={name} className="bh-ico" x={x0 + k * (ci.size + 4)} y={r.y + ci.y} width={ci.size} height={ci.size} />)}
                  <text className="bh-head" x={cx} y={r.y + ci.l1} textAnchor="middle">{c.l1}</text>
                  <text className="bh-sub" x={cx} y={r.y + ci.l2} textAnchor="middle">{c.l2}</text>
                </g>
              )
            })}

            <text className="bh-band bh-band-server" x={L.serverBand[0]} y={L.serverBand[1]}>Servers (hubs){phone ? '' : ': one on each machine'}</text>
            {HUBS.map((h, i) => {
              const r = L.hubs[i]
              const hi = L.hubIcon
              return (
                <g key={h.id}>
                  <g {...nodeProps(h.id, 'hubs', 'server')}>
                    <rect key={rectKey(h.id)} x={r.x} y={r.y} width={r.w} height={r.h} rx="14" />
                    <Icon name="server" className="bh-ico" x={r.x + hi.x} y={r.y + hi.y} width={hi.size} height={hi.size} />
                    <text className="bh-head" x={r.x + hi.textX} y={r.y + hi.textY}>{h.label}</text>
                  </g>
                  {CHIPS.map(c => {
                    const key = `${c.id}@${h.id}`
                    const cr = L.chip(c.id as ChipId, i)
                    const cx = cr.x + cr.w / 2
                    const lines = L.chipText === 'label' ? c.label.split(' and ') : [c.short]
                    return (
                      <g key={key} {...nodeProps(key, c.id, 'server', 'bh-chip')}>
                        <rect key={rectKey(key)} x={cr.x} y={cr.y} width={cr.w} height={cr.h} rx="8" />
                        {lines.length === 2 ? (
                          <>
                            <text className="bh-lab" x={cx} y={cr.y + 21} textAnchor="middle">{lines[0]} and</text>
                            <text className="bh-lab" x={cx} y={cr.y + 39} textAnchor="middle">{lines[1]}</text>
                          </>
                        ) : (
                          <text className="bh-lab" x={cx} y={cr.y + cr.h / 2 + 4.5} textAnchor="middle">{lines[0]}</text>
                        )}
                      </g>
                    )
                  })}
                </g>
              )
            })}

            {L.syncBand && <text className="bh-band bh-band-sync" x={L.syncBand[0]} y={L.syncBand[1]}>Sync store</text>}
            <g {...nodeProps('taskai', 'taskai', 'sync')}>
              <rect key={rectKey('taskai')} x={L.taskai.x} y={L.taskai.y} width={L.taskai.w} height={L.taskai.h} rx="14" />
              <Icon name="cloud" className="bh-ico" x={L.taskai.x + (phone ? 14 : 24)} y={L.taskai.y + (L.taskai.h - (phone ? 22 : 28)) / 2} width={phone ? 22 : 28} height={phone ? 22 : 28} />
              <text className="bh-head" x={L.taskai.x + L.taskai.w / 2} y={L.taskai.y + L.taskai.h / 2 - 3} textAnchor="middle">TaskAI</text>
              <text className="bh-sub" x={L.taskai.x + L.taskai.w / 2} y={L.taskai.y + L.taskai.h / 2 + 15} textAnchor="middle">encrypted sync store (not a hub)</text>
            </g>

            <BrainHubPacket step={stepNo >= 0 ? steps[stepNo] : undefined} active={running} runId={runId} reduce={reduce} width={L.w} onDone={onStepDone} />
          </svg>

          <p aria-hidden="true" className="lg:hidden mt-3 rounded-lg bg-dark-bg-secondary px-3 py-2 text-sm leading-relaxed text-dark-text-secondary">{caption}</p>

          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-dark-text-tertiary" aria-label="Colour key" role="group">
            {([['server', 'Server: runs the work'], ['client', 'Client: shows it, takes your input'], ['sync', 'TaskAI: stores the encrypted sync']] as const).map(([kind, label]) => (
              <span key={kind} className="flex items-center gap-2">
                <i className={`w-3.5 h-3.5 rounded-[4px] border-[1.5px] ${swatchClass[kind]}`} />
                {label}
              </span>
            ))}
          </div>
        </div>

        <div className={`${cardClass} p-4 sm:p-5`} aria-live="polite">
          <BrainHubPanel topic={topic} steps={steps} stepNo={stepNo} selected={selected} />
        </div>
      </div>

      <p className="mt-4 text-sm text-dark-text-tertiary">
        This map shows one example setup. Hubs are separate releases (hub-v...). The phone, Mac and desktop apps are client releases (client-v...). A client app does not need to run on the same machine as a hub.
      </p>
    </div>
  )
}
