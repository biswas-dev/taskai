import { Browser, Desktop, Laptop, Phone, Server, Term } from './BrainHubArt'
import { GlyphShape } from './BrainHubGlyphs'
import type { GlyphId } from './BrainHubGlyphs'
import type { CSSProperties } from 'react'

// The four storyboard drawings, each 360 by 240 units. Text is at least 14 units high. With `animate` false
// (reduced motion, or the panel is not in view yet) every thing sits at rest and is still readable.
interface Props { animate: boolean }

const pop = (i: number) => ({ '--d': i }) as CSSProperties

// 1. Ask: three devices, three requests.
const ASKS = [{ cx: 64, dev: 47, text: 'Fix the bug' }, { cx: 170, dev: 158, text: 'Run the tests' }, { cx: 296, dev: 290, text: 'Write docs' }]
export function AskArt() {
  return (
    <svg viewBox="0 0 360 240" aria-hidden="true" focusable="false" className="block h-auto w-full">
      <path className="bh-trail" d="M14 216 H346" />
      <Phone x={14} y={78} s={0.66} />
      <Laptop x={96} y={130} s={0.78} />
      <Browser x={232} y={124} s={0.78} />
      {ASKS.map((a, i) => (
        <g key={a.cx} className="bh-pop" style={pop(i)}>
          <path className="bh-trail" d={`M${a.dev} 50 V${[74, 126, 120][i]}`} />
          <rect className="bh-ask" x={a.cx - 51} y="20" width="102" height="30" rx="6" />
          <text className="bh-story-text" x={a.cx} y="40" textAnchor="middle">{a.text}</text>
        </g>
      ))}
    </svg>
  )
}

// 2. Run: one hub, three agents in a terminal.
const BADGES = [{ x: 34, w: 116, name: 'Claude Code', dot: 'var(--bh-neon-coral)' }, { x: 162, w: 76, name: 'Codex', dot: 'var(--bh-neon-server)' }, { x: 248, w: 84, name: 'Gemini', dot: 'var(--bh-neon-client)' }]
export function RunArt({ animate }: Props) {
  return (
    <svg viewBox="0 0 360 240" aria-hidden="true" focusable="false" className="block h-auto w-full">
      <Laptop x={52} y={66} s={1.6}>
        <Term className={animate ? 'bh-typing' : undefined} x={22} y={8} w={116} h={70} rows={[[0.75, 'server'], [0.95, 'dim'], [0.55, 'client'], [0.85, 'dim'], [0.4, 'sync'], [0.7, 'dim']]} />
      </Laptop>
      {BADGES.map((b, i) => (
        <g key={b.name}>
          <path className="bh-trail" d={`M${b.x + b.w / 2} 38 V60`} />
          <g className={animate ? 'bh-badge-pulse' : undefined} style={{ animationDelay: `${i * 0.6}s` }}>
            <rect className="bh-pill" x={b.x} y={10} width={b.w} height="28" rx="6" />
            <circle cx={b.x + 15} cy="24" r="4" fill={b.dot} />
            <text className="bh-chip-label" x={b.x + 26} y="29">{b.name}</text>
          </g>
        </g>
      ))}
    </svg>
  )
}

// 3. Share: three machines, three stickers that fly between them.
const FLY: { id: GlyphId; tone: string; rest: [number, number]; path: string; begin: string }[] = [
  { id: 'memory', tone: 'var(--bh-neon-client)', rest: [124, 96], path: 'M70 128 Q125 18 180 128 Q125 70 70 128', begin: '0s' },
  { id: 'skills', tone: 'var(--bh-neon-coral)', rest: [236, 96], path: 'M180 128 Q235 18 290 128 Q235 70 180 128', begin: '-2.4s' },
  { id: 'rules', tone: 'var(--bh-neon-pink)', rest: [180, 62], path: 'M290 128 Q180 -34 70 128 Q180 52 290 128', begin: '-4.8s' },
]
const LINKS = ['M70 134 Q125 38 180 134', 'M180 134 Q235 38 290 134']
export function ShareArt({ animate }: Props) {
  return (
    <svg viewBox="0 0 360 240" aria-hidden="true" focusable="false" className="block h-auto w-full">
      {LINKS.map(d => <path key={d} className="bh-trail" d={d} />)}
      <Laptop x={14} y={146} s={0.7} />
      <Desktop x={127} y={142} s={0.7} />
      <Server x={238} y={162} s={0.7} />
      {FLY.map(f => (
        <g key={f.id} className="bh-glyph" style={{ ['--t' as string]: f.tone }}>
          {animate && <animateMotion dur="7.2s" begin={f.begin} repeatCount="indefinite" path={f.path} />}
          <g transform={animate ? 'translate(-29 -29) scale(0.6)' : `translate(${f.rest[0] - 29} ${f.rest[1] - 29}) scale(0.6)`}>
            <GlyphShape id={f.id} />
          </g>
        </g>
      ))}
    </svg>
  )
}

// 4. Move: a session chip hops from one machine to the other.
const HOP = 'M78 100 Q182 -10 286 96'
const TIMES = '0;0.12;0.5;0.62;1'
export function MoveArt({ animate }: Props) {
  return (
    <svg viewBox="0 0 360 240" aria-hidden="true" focusable="false" className="block h-auto w-full">
      <path className="bh-trail" d={HOP} />
      <rect className="bh-frame" x="6" y="94" width="156" height="112" rx="8" opacity={animate ? 1 : 0.15}>
        {animate && <animate attributeName="opacity" values="1;0.12;0.12;0.12;1" keyTimes={TIMES} dur="6.5s" repeatCount="indefinite" />}
      </rect>
      <rect className="bh-frame" x="200" y="94" width="156" height="112" rx="8" opacity={animate ? 0.12 : 0.9}>
        {animate && <animate attributeName="opacity" values="0.12;0.12;1;1;0.12" keyTimes={TIMES} dur="6.5s" repeatCount="indefinite" />}
      </rect>
      <Laptop x={16} y={106} s={0.85} />
      <text className="bh-art-name" x="84" y="228" textAnchor="middle" style={{ fontSize: 15 }}>Laptop</text>
      <Desktop x={214} y={104} s={0.9} />
      <text className="bh-art-name" x="278" y="228" textAnchor="middle" style={{ fontSize: 15 }}>Desktop</text>
      <g>
        {animate && <animateMotion dur="6.5s" repeatCount="indefinite" path={HOP} keyTimes={TIMES} keyPoints="0;0;1;1;0" calcMode="linear" />}
        <g transform={animate ? undefined : 'translate(182 40)'}>
          <rect className="bh-pill" x="-44" y="-14" width="88" height="28" rx="6" style={{ stroke: 'var(--bh-neon-sync)' }} />
          <circle cx="-28" cy="0" r="4" fill="var(--bh-neon-sync)" />
          <text className="bh-chip-label" x="-18" y="5">Session</text>
        </g>
      </g>
    </svg>
  )
}
