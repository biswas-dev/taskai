import { Browser, Cloud, Desktop, Laptop, Phone, Server } from './BrainHubArt'
import { GlyphShape } from './BrainHubGlyphs'
import type { GlyphId } from './BrainHubGlyphs'
import { useReducedMotion } from './brainHubMotion'

// The hero scene: a phone and a browser (windows) talk over dotted lines to three computers (hubs).
// The hubs keep in step through the TaskAI cloud under them. The drawing is 600 by 656 units; the labels are
// 20 units high, so they stay near 11 px on a phone.

type Wire = { d: string; kind: 'client' | 'sync' }
const MACHINES = [
  { name: 'Laptop', y: 50, Art: Laptop, labelY: 190, left: 322, mid: 106, right: 490 },
  { name: 'Desktop', y: 214, Art: Desktop, labelY: 362, left: 322, mid: 266, right: 484 },
  { name: 'Server', y: 384, Art: Server, labelY: 484, left: 322, mid: 424, right: 484 },
]
const RAIL = 566
const WIRES: Wire[] = [
  { d: 'M198 272 C262 272 262 106 322 106', kind: 'client' },
  { d: 'M198 292 C250 292 262 266 322 266', kind: 'client' },
  { d: 'M198 312 C262 312 262 424 322 424', kind: 'client' },
  { d: 'M166 548 C252 548 252 440 322 436', kind: 'client' },
  ...MACHINES.map(m => ({ d: `M${m.right + 8} ${m.mid} H${RAIL} V512`, kind: 'sync' as const })),
]
// Packets ride the phone wires. The memory, skills and rules stickers ride the sync rail down to the cloud.
const PACKETS = [
  { d: WIRES[0].d, dur: '3.2s', begin: '0s' },
  { d: WIRES[1].d, dur: '2.8s', begin: '0.9s' },
  { d: WIRES[2].d, dur: '3.4s', begin: '1.7s' },
] as const
const STICKERS: { id: GlyphId; tone: string; wire: number; dur: string; begin: string; rest: [number, number] }[] = [
  { id: 'memory', tone: 'var(--bh-neon-client)', wire: 4, dur: '3.4s', begin: '0.2s', rest: [530, 106] },
  { id: 'skills', tone: 'var(--bh-neon-coral)', wire: 5, dur: '3.8s', begin: '1.4s', rest: [566, 330] },
  { id: 'rules', tone: 'var(--bh-neon-pink)', wire: 6, dur: '3.5s', begin: '2.5s', rest: [530, 424] },
]

export default function BrainHubHeroArt() {
  const reduce = useReducedMotion()
  return (
    <figure className="bh-hero-art m-0">
      <svg viewBox="0 0 600 656" aria-hidden="true" focusable="false" className="block h-auto w-full">
        <text className="bh-art-label bh-art-label-client" x="40" y="108">APPS</text>
        <text className="bh-art-label bh-art-label-server" x="322" y="32">HUBS: YOUR COMPUTERS</text>

        {WIRES.map(w => <path key={w.d} className={`bh-wire bh-wire-${w.kind}`} d={w.d} />)}

        <Phone x={40} y={134} s={1.5} />
        <text className="bh-art-name" x="115" y="478" textAnchor="middle">Your phone</text>
        <Browser x={40} y={506} s={0.8} />
        <text className="bh-art-name" x="172" y="570">Browser</text>

        {MACHINES.map(m => (
          <g key={m.name}>
            <m.Art x={330} y={m.y} />
            <text className="bh-art-name" x="330" y={m.labelY}>{m.name}</text>
          </g>
        ))}

        <Cloud x={300} y={510} s={1} />
        <text className="bh-art-label bh-art-label-sync" x="430" y="648" textAnchor="middle">ENCRYPTED SYNC</text>

        {!reduce && PACKETS.map(p => (
          <circle key={p.d} className="bh-spark bh-spark-client" r="7" opacity="0">
            <set attributeName="opacity" to="1" begin={p.begin} />
            <animateMotion dur={p.dur} begin={p.begin} repeatCount="indefinite" path={p.d} />
          </circle>
        ))}
        {STICKERS.map(f => (
          <g key={f.id} className="bh-glyph" style={{ ['--t' as string]: f.tone }} opacity={reduce ? 1 : 0}>
            {!reduce && <set attributeName="opacity" to="1" begin={f.begin} />}
            {!reduce && <animateMotion dur={f.dur} begin={f.begin} repeatCount="indefinite" path={WIRES[f.wire].d} />}
            <g transform={reduce ? `translate(${f.rest[0] - 26} ${f.rest[1] - 26}) scale(0.54)` : 'translate(-26 -26) scale(0.54)'}>
              <GlyphShape id={f.id} />
            </g>
          </g>
        ))}
      </svg>
      <figcaption className="sr-only">
        A phone and a browser connect over your private network to three computers that run Brain Hub. The computers keep in step through the TaskAI cloud.
      </figcaption>
    </figure>
  )
}
