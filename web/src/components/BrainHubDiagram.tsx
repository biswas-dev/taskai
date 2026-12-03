import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import DeviceIcon from './BrainHubDeviceIcon'
import { DEVICES, SIZE } from './brainHubDevices'
import type { DeviceKind } from './brainHubDevices'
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

// The phone drawing has bigger text and stacked hubs. The query is the same one that Tailwind calls "below md".
const PHONE = '(max-width: 767px)'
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
function Machine({ device, x, y, w }: { device: DeviceKind; x: number; y: number; w: number }) {
  const Shape = DEVICES[device]
  return <Shape detail={false} className="bh-mini" x={x} y={y} s={w / SIZE[device][0]} />
}

const FLOWS = { wide: makeFlows(WIDE), narrow: makeFlows(NARROW) }

const LEGEND = [
  { kind: 'client', device: 'phone', label: 'App: shows it, takes your input' },
  { kind: 'server', device: 'server', label: 'Hub: runs the work' },
  { kind: 'sync', device: 'cloud', label: 'TaskAI: keeps the encrypted sync' },
] as const
const legendClass: Record<Kind, string> = {
  server: 'bg-[var(--bh-server-soft)] border-[var(--bh-server)]',
  client: 'bg-[var(--bh-client-soft)] border-[var(--bh-client)]',
  sync: 'bg-[var(--bh-sync-soft)] border-[var(--bh-sync)]',
}
const focusClass = 'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-primary-500'
const buttonClass = `min-h-[44px] px-4 py-2 text-sm font-semibold rounded-lg border transition-colors ${focusClass}`
const idle = 'bg-dark-bg-primary text-dark-text-primary border-dark-border-strong hover:border-primary-500/60'
const pressed = 'bg-primary-600 text-white border-primary-600'
const cardClass = 'rounded-2xl bg-dark-bg-primary border border-dark-border-medium'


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
  const cloudK = phone ? 0.24 : 0.5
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

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-5 lg:gap-6 items-start">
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
            className={`bh-svg bh-${L.id} block w-full h-auto mx-auto ${phone ? 'max-w-[520px]' : ''} ${live ? 'bh-live' : ''}`}
          >
            <title id={titleId}>Five apps connect over a private network to three hubs. Each hub syncs with TaskAI.</title>

            <text className="bh-band bh-band-client" x={L.clientBand[0]} y={L.clientBand[1]}>Apps (clients)</text>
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
              const [dw, dh] = SIZE[c.device]
              const k = ci.dev / dh
              const Device = DEVICES[c.device]
              return (
                <g key={c.id} {...nodeProps(c.id, 'clients', 'client')}>
                  <rect key={rectKey(c.id)} x={r.x} y={r.y} width={r.w} height={r.h} rx="14" />
                  <Device detail={false} className="bh-mini" x={cx - (dw * k) / 2} y={r.y + ci.devY} s={k} />
                  {ci.brand > 0 && c.icons.map((name, j) => <Icon key={name} name={name} className="bh-ico" x={r.x + r.w - 10 - (c.icons.length - j) * (ci.brand + 3) + 3} y={r.y + 9} width={ci.brand} height={ci.brand} />)}
                  <text className="bh-head" x={cx} y={r.y + ci.l1} textAnchor="middle">{c.l1}</text>
                  <text className="bh-sub" x={cx} y={r.y + ci.l2} textAnchor="middle">{c.l2}</text>
                </g>
              )
            })}

            <text className="bh-band bh-band-server" x={L.serverBand[0]} y={L.serverBand[1]}>Hubs (servers){phone ? '' : ': one on each machine'}</text>
            {HUBS.map((h, i) => {
              const r = L.hubs[i]
              const hi = L.hubIcon
              return (
                <g key={h.id}>
                  <g {...nodeProps(h.id, 'hubs', 'server')}>
                    <rect key={rectKey(h.id)} x={r.x} y={r.y} width={r.w} height={r.h} rx="14" />
                    <Machine device={h.device} x={r.x + hi.x} y={r.y + hi.y} w={hi.w} />
                    <text className="bh-head" x={r.x + hi.textX} y={r.y + hi.textY}>{h.label}</text>
                  </g>
                  {CHIPS.map(c => {
                    const key = `${c.id}@${h.id}`
                    const cr = L.chip(c.id as ChipId, i)
                    const cx = cr.x + cr.w / 2
                    const label = L.chipText === 'label' ? c.label : c.short
                    return (
                      <g key={key} {...nodeProps(key, c.id, 'server', 'bh-chip')}>
                        <rect key={rectKey(key)} x={cr.x} y={cr.y} width={cr.w} height={cr.h} rx="8" />
                        <text className="bh-lab" x={cx} y={cr.y + cr.h / 2 + 5} textAnchor="middle">{label}</text>
                      </g>
                    )
                  })}
                </g>
              )
            })}

            {L.syncBand && <text className="bh-band bh-band-sync" x={L.syncBand[0]} y={L.syncBand[1]}>Sync store</text>}
            <g {...nodeProps('taskai', 'taskai', 'sync')}>
              <rect key={rectKey('taskai')} x={L.taskai.x} y={L.taskai.y} width={L.taskai.w} height={L.taskai.h} rx="14" />
              <DEVICES.cloud label="" className="bh-mini" x={L.taskai.x + (phone ? 10 : 28)} y={L.taskai.y + (L.taskai.h - SIZE.cloud[1] * cloudK) / 2} s={cloudK} />
              <text className="bh-head" x={L.taskai.x + (phone ? 84 : L.taskai.w / 2)} y={L.taskai.y + L.taskai.h / 2 - 3} textAnchor={phone ? 'start' : 'middle'}>TaskAI</text>
              <text className="bh-sub" x={L.taskai.x + (phone ? 84 : L.taskai.w / 2)} y={L.taskai.y + L.taskai.h / 2 + 15} textAnchor={phone ? 'start' : 'middle'}>encrypted sync store (not a hub)</text>
            </g>

            <BrainHubPacket step={stepNo >= 0 ? steps[stepNo] : undefined} active={running} runId={runId} reduce={reduce} width={L.w} onDone={onStepDone} />
          </svg>

          <p aria-hidden="true" className="lg:hidden mt-3 rounded-lg bg-dark-bg-secondary px-3 py-2 text-sm leading-relaxed text-dark-text-secondary">{caption}</p>

          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm text-dark-text-secondary" aria-label="Colour key" role="group">
            {LEGEND.map(l => (
              <span key={l.kind} className="flex items-center gap-2">
                <i className={`flex h-9 w-9 items-center justify-center rounded-lg border-2 ${legendClass[l.kind]}`}><DeviceIcon kind={l.device} height={l.device === 'phone' ? 26 : 20} /></i>
                {l.label}
              </span>
            ))}
          </div>
        </div>

        <div className={`${cardClass} p-4 sm:p-5`} aria-live="polite">
          <BrainHubPanel topic={topic} steps={steps} stepNo={stepNo} selected={selected} />
        </div>
      </div>

      <p className="mt-4 text-sm text-dark-text-tertiary">
        One example setup. Hubs and apps are separate programs. An app does not need to run on a hub machine.
      </p>
    </div>
  )
}
