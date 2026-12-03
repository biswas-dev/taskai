import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import {
  BUS_Y, CHIPS, CHIP_H, CHIP_STEP, CHIP_Y, CLIENTS, CLIENT_GAP, CLIENT_H, CLIENT_W, CLIENT_X, CLIENT_Y, FLOWS, HUBS,
  HUB_H, HUB_W, HUB_X, HUB_Y, NODES, SIDE_LABEL, SIDE_TEXT, TASKAI_Y, TOPICS,
} from './brainHubDiagramData'
import type { Group, Kind, Part, Point, Step } from './brainHubDiagramData'

const prefersReducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

const clientCentre = (i: number) => CLIENT_X + i * (CLIENT_W + CLIENT_GAP) + CLIENT_W / 2

const pillClass: Record<Kind | 'both', string> = {
  server: 'bg-[var(--bh-server-soft)] text-[var(--bh-server)]',
  client: 'bg-[var(--bh-client-soft)] text-[var(--bh-client)]',
  sync: 'bg-[var(--bh-sync-soft)] text-[var(--bh-sync)]',
  both: 'bg-dark-bg-tertiary text-dark-text-primary',
}
const swatchClass: Record<Kind, string> = {
  server: 'bg-[var(--bh-server-soft)] border-[var(--bh-server)]',
  client: 'bg-[var(--bh-client-soft)] border-[var(--bh-client)]',
  sync: 'bg-[var(--bh-sync-soft)] border-[var(--bh-sync)]',
}
const focusClass = 'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-primary-500'
const buttonClass = `min-h-[44px] px-4 py-2 text-sm font-semibold rounded-md border border-dark-border-strong transition-colors ${focusClass}`
const pressed = 'bg-dark-text-primary text-dark-bg-base border-dark-text-primary'
const idle = 'bg-dark-bg-primary text-dark-text-primary'
const cardClass = 'rounded-xl bg-dark-bg-primary border border-dark-border-subtle'

function Paragraph({ parts }: { parts: Part[] }) {
  return (
    <p className="mb-3 max-w-[60ch]">
      {parts.map((part, i) => (typeof part === 'string' ? part : <b key={i}>{part.b}</b>))}
    </p>
  )
}

// Moves one packet along the lines of the current step, then calls onDone. The parent changes runId for each step.
function Packet({ step, active, runId, reduce, onDone }: { step: Step | undefined; active: boolean; runId: number; reduce: boolean; onDone: () => void }) {
  const [pos, setPos] = useState<Point | null>(null)
  const done = useRef(onDone)
  done.current = onDone

  useEffect(() => {
    setPos(null)
    if (!active || !step) return
    const path = step.p
    if (!path) {
      const wait = setTimeout(() => done.current(), reduce ? 200 : 1300)
      return () => clearTimeout(wait)
    }
    const lengths = [0]
    for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
    const total = lengths[lengths.length - 1]
    const duration = reduce ? 150 : Math.max(900, total * 4.2)
    const pointAt = (d: number): Point => {
      for (let i = 1; i < path.length; i++) {
        if (d <= lengths[i]) {
          const t = (d - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1)
          return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * t, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * t]
        }
      }
      return path[path.length - 1]
    }
    let frame = 0
    let wait: ReturnType<typeof setTimeout> | undefined
    let start: number | null = null
    setPos(path[0])
    const tick = (now: number) => {
      start ??= now
      const k = Math.min(1, (now - start) / duration)
      const eased = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
      setPos(pointAt(eased * total))
      if (k < 1) frame = requestAnimationFrame(tick)
      else wait = setTimeout(() => { setPos(null); done.current() }, reduce ? 100 : 450)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(wait)
    }
  }, [active, runId, step, reduce])

  if (!pos || !step) return null
  return (
    <g transform={`translate(${pos[0]},${pos[1]})`} aria-hidden="true" data-testid="packet">
      <circle r="9" className={`bh-pkt bh-pkt-${step.kind ?? 'client'}`} />
      <text className="bh-pkt-tag" y="-15" textAnchor="middle">{step.tag}</text>
    </g>
  )
}

export default function BrainHubDiagram() {
  const titleId = useId()
  const [reduce] = useState(prefersReducedMotion)
  const [topicId, setTopicId] = useState(TOPICS[0].id)
  const [selected, setSelected] = useState<string | null>(null) // key of a box that was tapped
  const [stepNo, setStepNo] = useState(-1)
  const [auto, setAuto] = useState(false)
  const [running, setRunning] = useState(false)
  const [runId, setRunId] = useState(0)
  const [live, setLive] = useState(!reduce)

  const topic = TOPICS.find(t => t.id === topicId) ?? TOPICS[0]
  const steps = FLOWS[topic.id]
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

  // Dim the boxes that the topic does not use. A tapped box shows everything.
  const dim = (group: Group) => !selected && !topic.show.includes('all') && !topic.show.includes(group)
  const nodeProps = (key: string, group: Group, kind: Kind, extra: string) => {
    const [id, hubId] = key.split('@')
    const hub = HUBS.find(h => h.id === hubId)
    return {
      className: `bh-node ${extra} ${selected === key ? 'bh-sel' : ''} ${pulsing.includes(key) ? 'bh-pulse' : ''} ${dim(group) ? 'bh-dim' : ''}`,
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
  // A new key restarts the pulse animation on each step.
  const rectKey = (key: string) => (pulsing.includes(key) ? `pulse-${runId}` : 'still')

  const info = selected ? NODES[selected.split('@')[0]] : null

  return (
    <div>
      <p className="max-w-[62ch] text-dark-text-secondary mb-6">
        Brain Hub has two kinds of parts. A <b>server</b> (a hub) does the work on a computer you own. A <b>client</b> (an app) only shows you the work. Pick an idea, press Play, and watch the data move. You can also tap any box.
      </p>

      <div className="flex flex-wrap gap-x-5 gap-y-3 mb-4 text-sm text-dark-text-tertiary" aria-label="Colour key" role="group">
        {([['server', 'Server: runs the work'], ['client', 'Client: shows it, takes your input'], ['sync', 'TaskAI: stores the encrypted sync']] as const).map(([kind, label]) => (
          <span key={kind} className="flex items-center gap-2">
            <i className={`w-3.5 h-3.5 rounded-[3px] border-[1.5px] ${swatchClass[kind]}`} />
            {label}
          </span>
        ))}
      </div>

      <div role="group" aria-label="Choose an idea" className="flex flex-wrap gap-2 mb-4">
        {TOPICS.map(t => (
          <button
            key={t.id}
            type="button"
            aria-pressed={!selected && t.id === topic.id}
            onClick={() => choose(t.id)}
            className={`${buttonClass} font-normal ${!selected && t.id === topic.id ? pressed : idle}`}
          >
            {t.tab}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] gap-6 items-start">
        <div className={`${cardClass} p-2 sm:p-4`}>
          <svg viewBox="0 0 560 800" role="group" aria-labelledby={titleId} className={`bh-svg block w-full h-auto ${live ? 'bh-live' : ''}`}>
            <title id={titleId}>Five clients connect over a private network to three hubs. Each hub syncs with TaskAI.</title>

            <text className="bh-band bh-band-client" x="10" y="20">Clients (apps)</text>
            {CLIENTS.map((c, i) => (
              <g key={c.id} {...nodeProps(c.id, 'clients', 'client', 'bh-client')}>
                <rect key={rectKey(c.id)} x={CLIENT_X + i * (CLIENT_W + CLIENT_GAP)} y={CLIENT_Y} width={CLIENT_W} height={CLIENT_H} rx="8" />
                <text className="bh-head" x={clientCentre(i)} y={CLIENT_Y + CLIENT_H / 2 - 3} textAnchor="middle">{c.l1}</text>
                <text className="bh-sub" x={clientCentre(i)} y={CLIENT_Y + CLIENT_H / 2 + 14} textAnchor="middle">{c.l2}</text>
              </g>
            ))}

            <g className={dim('links') ? 'bh-dim' : ''}>
              {CLIENTS.map((c, i) => <path key={c.id} className="bh-link" d={`M${clientCentre(i)} ${CLIENT_Y + CLIENT_H} V190`} />)}
              {HUB_X.map(x => <path key={x} className="bh-link" d={`M${x + HUB_W / 2} 224 V${HUB_Y}`} />)}
            </g>
            <rect className="bh-bus" x="10" y="190" width="540" height="34" rx="17" />
            <text className="bh-lab" x="280" y={BUS_Y + 5} textAnchor="middle">Your private network (Tailscale)</text>

            <text className="bh-band bh-band-server" x="10" y="266">Servers (hubs): one on each machine</text>
            {HUBS.map((h, i) => (
              <g key={h.id}>
                <g {...nodeProps(h.id, 'hubs', 'server', 'bh-server')}>
                  <rect key={rectKey(h.id)} x={HUB_X[i]} y={HUB_Y} width={HUB_W} height={HUB_H} rx="8" />
                  <text className="bh-head" x={HUB_X[i] + HUB_W / 2} y={HUB_Y + 28} textAnchor="middle">{h.label}</text>
                </g>
                {CHIPS.map((c, j) => {
                  const key = `${c.id}@${h.id}`
                  const y = CHIP_Y + j * CHIP_STEP
                  const cx = HUB_X[i] + HUB_W / 2
                  const lines = c.label.split(' and ')
                  return (
                    <g key={key} {...nodeProps(key, c.id, 'server', 'bh-chip')}>
                      <rect key={rectKey(key)} x={HUB_X[i] + 12} y={y} width={HUB_W - 24} height={CHIP_H} rx="6" />
                      {lines.length === 2 ? (
                        <>
                          <text className="bh-lab" x={cx} y={y + 24} textAnchor="middle">{lines[0]} and</text>
                          <text className="bh-lab" x={cx} y={y + 42} textAnchor="middle">{lines[1]}</text>
                        </>
                      ) : (
                        <text className="bh-lab" x={cx} y={y + 33} textAnchor="middle">{c.label}</text>
                      )}
                    </g>
                  )
                })}
              </g>
            ))}

            <g className={dim('synclinks') ? 'bh-dim' : ''}>
              {HUB_X.map(x => <path key={x} className="bh-link bh-link-sync" d={`M${x + HUB_W / 2} ${HUB_Y + HUB_H} V${TASKAI_Y}`} />)}
            </g>
            <text className="bh-band bh-band-sync" x="10" y="672">Sync store</text>
            <g {...nodeProps('taskai', 'taskai', 'sync', 'bh-sync')}>
              <rect key={rectKey('taskai')} x="10" y={TASKAI_Y} width="540" height="90" rx="8" />
              <text className="bh-head" x="280" y={TASKAI_Y + 42} textAnchor="middle">TaskAI</text>
              <text className="bh-sub" x="280" y={TASKAI_Y + 59} textAnchor="middle">encrypted sync store (not a hub)</text>
            </g>

            <Packet step={stepNo >= 0 ? steps[stepNo] : undefined} active={running} runId={runId} reduce={reduce} onDone={onStepDone} />
          </svg>
        </div>

        <div className={`${cardClass} p-4`} aria-live="polite">
          {info && selected ? (
            <>
              <span className={`inline-block px-2.5 py-0.5 rounded text-xs font-semibold uppercase tracking-wide ${pillClass[info.kind]}`}>{SIDE_LABEL[info.kind]}</span>
              <h3 className="mt-2 mb-2 text-xl font-semibold">{info.title}</h3>
              <p className="mb-3 max-w-[60ch]">{info.text}</p>
              <p className="mb-3 max-w-[60ch]">{SIDE_TEXT[info.kind]}</p>
              <p className="text-sm text-dark-text-tertiary">Pick an idea above and press Play to see how it fits.</p>
            </>
          ) : (
            <>
              <span className={`inline-block px-2.5 py-0.5 rounded text-xs font-semibold uppercase tracking-wide ${pillClass[topic.kind]}`}>{SIDE_LABEL[topic.kind]}</span>
              <h3 className="mt-2 mb-2 text-xl font-semibold">{topic.head}</h3>
              {topic.intro.map((parts, i) => <Paragraph key={i} parts={parts} />)}
              <div className="flex flex-wrap gap-2.5 mb-3.5">
                <button type="button" onClick={play} className={`${buttonClass} bg-primary-500 hover:bg-primary-600 text-white border-transparent`}>
                  {auto ? 'Stop' : lastStep ? 'Play again' : 'Play'}
                </button>
                <button type="button" onClick={next} disabled={auto || lastStep} className={`${buttonClass} ${idle} disabled:opacity-50 disabled:cursor-default`}>
                  {stepNo < 0 ? 'Step 1' : 'Next step'}
                </button>
                <button type="button" onClick={() => setLive(v => !v)} aria-pressed={live} className={`${buttonClass} ${live ? pressed : idle}`}>
                  Live traffic lines
                </button>
              </div>
              <ol className="pl-[22px] list-decimal">
                {steps.map((s, i) => (
                  <li
                    key={s.c}
                    aria-current={i === stepNo ? 'step' : undefined}
                    className={`mb-2 px-2.5 py-1.5 rounded-md border ${i === stepNo ? 'border-dark-border-strong bg-dark-bg-base text-dark-text-primary' : `border-transparent ${i < stepNo ? 'text-dark-text-primary' : 'text-dark-text-tertiary'}`}`}
                  >
                    {s.c}
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      </div>

      <p className="mt-4 text-sm text-dark-text-tertiary">
        This map shows one example setup. Hubs are separate releases (hub-v...). The phone, Mac and desktop apps are client releases (client-v...). A client app does not need to run on the same machine as a hub.
      </p>
    </div>
  )
}
