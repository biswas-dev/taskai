import type { CSSProperties, ReactNode } from 'react'
import './brainHubArt.css'

// Hand-built devices for the Brain Hub illustrations. Each one is a group in its own units (see SIZE), so a
// drawing places it with x, y and s (scale). The look is a chunky outline, a flat offset shadow and a dark screen.
// Colours come from the --bh-* variables, so both themes work. The art is decoration: callers hide it from
// screen readers and give the same facts as text.

export type Tone = 'server' | 'client' | 'sync' | 'dim'
export interface Place { x?: number; y?: number; s?: number; detail?: boolean; className?: string; children?: ReactNode }

const put = ({ x = 0, y = 0, s = 1 }: Place) => `translate(${x} ${y}) scale(${s})`
const cls = (base: string, extra?: string) => (extra ? `${base} ${extra}` : base)

// Lines of terminal output. A row is [length from 0 to 1, tone].
export type Row = [number, Tone]
export function Term({ x, y, w, h, rows, cursor = true, className }: { x: number; y: number; w: number; h: number; rows: Row[]; cursor?: boolean; className?: string }) {
  const gap = 11
  const fit = rows.slice(0, Math.max(1, Math.floor((h - 8) / gap)))
  const lead = 11
  const last = fit.length - 1
  const end = (i: number) => x + 8 + (i === 0 ? lead : 0) + Math.max(4, (w - 16 - (i === 0 ? lead : 0)) * fit[i][0])
  return (
    <g className={cls('bh-term', className)}>
      <path className="bh-chev" d={`M${x + 8} ${y + 7.5} l4 3.5 -4 3.5`} />
      {fit.map(([, tone], i) => (
        <rect key={i} className={`bh-row bh-row-${tone}`} style={{ '--i': i } as CSSProperties} x={x + 8 + (i === 0 ? lead : 0)} y={y + 8.5 + i * gap} width={end(i) - (x + 8 + (i === 0 ? lead : 0))} height="4.5" rx="2.25" />
      ))}
      {cursor && <rect className="bh-cursor" x={end(last) + 4} y={y + 6.5 + last * gap} width="6" height="9" rx="1" />}
    </g>
  )
}

const CHAT_ROWS: Row[] = [[0.9, 'server'], [0.55, 'dim'], [0.75, 'dim']]

export function Phone({ detail = true, className, ...at }: Place) {
  return (
    <g transform={put(at)} className={cls('bh-dev bh-phone', className)}>
      <rect className="bh-shade" x="7" y="7" width="100" height="200" rx="18" />
      <rect className="bh-body" width="100" height="200" rx="18" />
      <rect className="bh-screen" x="8" y="18" width="84" height="170" rx="9" />
      <rect className="bh-inkfill" x="38" y="8" width="24" height="5" rx="2.5" />
      {detail && (
        <>
          <circle className="bh-led" cx="20" cy="31" r="4" />
          <rect className="bh-row bh-row-dim" x="29" y="29" width="30" height="4" rx="2" />
          <rect className="bh-bubble-client" x="36" y="44" width="48" height="19" rx="6" />
          <rect className="bh-bar" x="42" y="50" width="34" height="3" rx="1.5" />
          <rect className="bh-bar" x="42" y="56" width="21" height="3" rx="1.5" />
          <rect className="bh-bubble" x="14" y="70" width="62" height="46" rx="6" />
          <Term x={14} y={72} w={62} h={42} rows={CHAT_ROWS} cursor={false} />
          <rect className="bh-bubble-client" x="36" y="124" width="48" height="19" rx="6" />
          <rect className="bh-bar" x="42" y="130" width="28" height="3" rx="1.5" />
          <rect className="bh-bar" x="42" y="136" width="16" height="3" rx="1.5" />
          <rect className="bh-input" x="14" y="162" width="72" height="18" rx="9" />
          <Term x={12} y={165} w={70} h={14} rows={[[0.001, 'dim']]} />
        </>
      )}
    </g>
  )
}

const SCREEN_ROWS: Row[] = [[0.7, 'server'], [0.9, 'dim'], [0.5, 'client'], [0.8, 'dim'], [0.4, 'server']]

export function Laptop({ detail = true, className, children, ...at }: Place) {
  return (
    <g transform={put(at)} className={cls('bh-dev bh-laptop', className)}>
      <rect className="bh-shade" x="20" y="6" width="132" height="86" rx="8" />
      <rect className="bh-body" x="14" y="0" width="132" height="86" rx="8" />
      <rect className="bh-screen bh-screen-glow" x="22" y="8" width="116" height="70" rx="4" />
      {detail && (children ?? <Term x={22} y={8} w={116} h={70} rows={SCREEN_ROWS} />)}
      <path className="bh-body" d="M0 90 H160 V93 a9 9 0 0 1 -9 9 H9 a9 9 0 0 1 -9 -9 Z" />
      <rect className="bh-inkfill" x="62" y="90" width="36" height="4" rx="2" />
    </g>
  )
}

export function Desktop({ detail = true, className, ...at }: Place) {
  return (
    <g transform={put(at)} className={cls('bh-dev bh-desktop', className)}>
      <rect className="bh-shade" x="6" y="6" width="112" height="80" rx="8" />
      <rect className="bh-shade" x="126" y="12" width="30" height="92" rx="7" />
      <rect className="bh-body" x="44" y="80" width="24" height="14" />
      <rect className="bh-body" x="28" y="92" width="56" height="8" rx="4" />
      <rect className="bh-body" width="112" height="80" rx="8" />
      <rect className="bh-screen bh-screen-glow" x="7" y="7" width="98" height="58" rx="4" />
      {detail && <Term x={7} y={7} w={98} h={58} rows={[[0.5, 'client'], [0.85, 'dim'], [0.6, 'server'], [0.7, 'dim']]} />}
      <rect className="bh-inkfill" x="40" y="70" width="32" height="4" rx="2" />
      <rect className="bh-body" x="120" y="6" width="30" height="92" rx="7" />
      <rect className="bh-inkfill" x="126" y="16" width="18" height="3" rx="1.5" />
      <rect className="bh-inkfill" x="126" y="24" width="18" height="3" rx="1.5" />
      <circle className="bh-led" cx="135" cy="84" r="3.5" />
    </g>
  )
}

export function Server({ detail = true, className, ...at }: Place) {
  return (
    <g transform={put(at)} className={cls('bh-dev bh-server-box', className)}>
      <rect className="bh-shade" x="26" y="6" width="110" height="48" rx="7" />
      <rect className="bh-body" x="20" y="0" width="110" height="48" rx="7" />
      <rect className="bh-screen bh-screen-glow" x="27" y="7" width="96" height="30" rx="3" />
      {detail && <Term x={27} y={7} w={96} h={30} rows={[[0.65, 'server'], [0.9, 'dim'], [0.45, 'client']]} />}
      <rect className="bh-shade" x="6" y="44" width="150" height="32" rx="10" />
      <rect className="bh-body" y="40" width="150" height="32" rx="10" />
      <circle className="bh-led" cx="20" cy="56" r="3.5" />
      <circle className="bh-led bh-led-late" cx="32" cy="56" r="3.5" />
      <rect className="bh-inkfill bh-vent" x="78" y="50" width="56" height="3" rx="1.5" />
      <rect className="bh-inkfill bh-vent" x="78" y="58" width="56" height="3" rx="1.5" />
    </g>
  )
}

export function Browser({ detail = true, className, ...at }: Place) {
  return (
    <g transform={put(at)} className={cls('bh-dev bh-browser', className)}>
      <rect className="bh-shade" x="7" y="7" width="150" height="108" rx="11" />
      <rect className="bh-body" width="150" height="108" rx="11" />
      <circle className="bh-dot-a" cx="15" cy="14" r="3.5" />
      <circle className="bh-dot-b" cx="27" cy="14" r="3.5" />
      <circle className="bh-dot-c" cx="39" cy="14" r="3.5" />
      <rect className="bh-input" x="52" y="8" width="84" height="12" rx="6" />
      <rect className="bh-screen" x="8" y="27" width="134" height="73" rx="5" />
      {detail && <Term x={8} y={27} w={134} h={73} rows={[[0.6, 'client'], [0.85, 'dim'], [0.5, 'server'], [0.7, 'dim']]} />}
    </g>
  )
}

// The TaskAI cloud: amber, with a padlock for the encrypted sync.
export function Cloud({ label = 'TaskAI', size = 26, className, ...at }: Place & { label?: string; size?: number }) {
  return (
    <g transform={put(at)} className={cls('bh-dev bh-cloud', className)}>
      <path className="bh-shade" transform="translate(7 7)" d="M52 96 A30 30 0 0 1 48 38 A42 42 0 0 1 126 18 A36 36 0 0 1 196 34 A31 31 0 0 1 208 96 Z" />
      <path className="bh-cloud-body" d="M52 96 A30 30 0 0 1 48 38 A42 42 0 0 1 126 18 A36 36 0 0 1 196 34 A31 31 0 0 1 208 96 Z" />
      <g className="bh-lock" transform={`translate(${label ? 82 : 121} 49)`}>
        <path d="M3 9 V6 a6 6 0 0 1 12 0 V9" fill="none" />
        <rect x="-1" y="9" width="20" height="16" rx="4" />
      </g>
      {label && <text className="bh-cloud-label" x="118" y="73" fontSize={size}>{label}</text>}
    </g>
  )
}
