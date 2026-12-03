import type { ReactElement } from 'react'

// Two-tone line glyphs for the feature tiles, in a 96 by 96 box: the tile colour (--t) and the line colour. The parts
// with a g-* class move a little when the tile is hovered (see brainHubArt.css).

export type GlyphId = 'terminals' | 'memory' | 'skills' | 'rules' | 'sync'

const Terminals = () => (
  <>
    <rect className="g-fill g-mv g-b" x="30" y="10" width="60" height="44" rx="5" />
    <path className="g-ink" d="M44 24 H76" />
    <rect className="g-dark g-mv g-a" x="6" y="32" width="64" height="52" rx="5" />
    <circle className="g-solid" cx="16" cy="41" r="2" style={{ fill: 'var(--bh-ink)' }} />
    <circle className="g-solid" cx="23" cy="41" r="2" style={{ fill: 'var(--bh-ink)' }} />
    <path className="g-line g-mv g-a" d="M16 56 L26 63 L16 70" />
    <path className="g-line bh-cursor g-mv g-a" d="M34 72 H50" />
  </>
)

const slab = (y: number, cls: string, move: string) => (
  <g className={`g-mv ${move}`}>
    <path className={cls} d={`M48 ${y} L88 ${y + 16} L88 ${y + 28} L48 ${y + 44} L8 ${y + 28} L8 ${y + 16} Z`} />
    <path className="g-ink" d={`M8 ${y + 16} L48 ${y + 32} L88 ${y + 16} M48 ${y + 32} V${y + 44}`} />
  </g>
)
const Memory = () => (
  <>
    {slab(44, 'g-soft', 'g-c')}
    {slab(26, 'g-soft', 'g-mv')}
    {slab(8, 'g-fill', 'g-b')}
  </>
)

// Two cards with a code mark: a skill is a small tool that an agent can pick up.
const Skills = () => (
  <>
    <rect className="g-soft g-mv g-c" x="22" y="14" width="64" height="64" rx="6" />
    <rect className="g-fill g-mv g-b" x="10" y="26" width="64" height="64" rx="6" />
    <path className="g-line" d="M32 50 L22 58 L32 66 M52 50 L62 58 L52 66" />
    <path className="g-ink" d="M45 48 L39 68" />
  </>
)

const Rules = () => (
  <g>
    <path className="g-fill" d="M48 8 L84 21 V46 C84 67 68 80 48 88 C28 80 12 67 12 46 V21 Z" />
    <path className="g-line g-check" d="M31 48 L43 60 L66 35" />
  </g>
)

const Sync = () => (
  <>
    <path className="g-fill" d="M26 62 A16 16 0 0 1 25 33 A22 22 0 0 1 66 22 A19 19 0 0 1 78 62 Z" />
    <rect className="g-dark" x="37" y="40" width="24" height="18" rx="3" />
    <path className="g-ink" d="M42 40 V35 a7 7 0 0 1 14 0 V40" />
  </>
)

const GLYPHS: Record<GlyphId, () => ReactElement> = { terminals: Terminals, memory: Memory, skills: Skills, rules: Rules, sync: Sync }

// The same glyph inside a drawing (a flying sticker): place it with a transform.
export function GlyphShape({ id }: { id: GlyphId }) {
  const Shape = GLYPHS[id]
  return <Shape />
}

export default function Glyph({ id, size = 96, tone }: { id: GlyphId; size?: number; tone: string }) {
  const Shape = GLYPHS[id]
  return (
    <svg viewBox="-4 -4 104 104" width={size} height={size} aria-hidden="true" focusable="false" className="bh-glyph" style={{ ['--t' as string]: tone }}>
      <Shape />
    </svg>
  )
}
