import type { ReactElement } from 'react'

// Big filled "sticker" glyphs for the feature tiles, in a 96 by 96 box. Two tones: the tile colour (--t) and the
// ink outline. The parts with a g-* class move a little when the tile is hovered (see brainHubArt.css).

export type GlyphId = 'terminals' | 'memory' | 'skills' | 'rules' | 'sync'

const Terminals = () => (
  <>
    <rect className="g-fill g-mv g-b" x="30" y="8" width="60" height="46" rx="9" />
    <path className="g-ink" d="M44 22 H76" />
    <rect className="g-dark g-mv g-a" x="6" y="32" width="64" height="52" rx="9" />
    <circle className="g-solid" cx="17" cy="42" r="3" style={{ fill: 'var(--bh-neon-coral)' }} />
    <circle className="g-solid" cx="27" cy="42" r="3" style={{ fill: 'var(--bh-neon-sync)' }} />
    <path className="g-line g-mv g-a" d="M18 57 L29 65 L18 73" />
    <path className="g-line bh-cursor g-mv g-a" d="M36 74 H52" />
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
    <circle className="g-solid g-mv g-b" cx="48" cy="24" r="4" style={{ fill: 'var(--bh-ink)' }} />
  </>
)

const Skills = () => (
  <>
    <path className="g-fill g-mv g-spin" d="M44 6 L55 36 L85 47 L55 58 L44 88 L33 58 L3 47 L33 36 Z" />
    <path className="g-fill g-mv g-grow" d="M78 6 L82 17 L93 21 L82 25 L78 36 L74 25 L63 21 L74 17 Z" style={{ fill: 'var(--bh-ink)' }} />
    <circle className="g-solid" cx="16" cy="84" r="4" style={{ fill: 'var(--bh-ink)' }} />
  </>
)

const Rules = () => (
  <g className="g-mv g-tilt">
    <path className="g-fill" d="M48 6 L86 20 V46 C86 68 70 82 48 90 C26 82 10 68 10 46 V20 Z" />
    <path className="g-soft" style={{ opacity: 0.35, stroke: 'none' }} d="M48 16 L77 27 V46 C77 63 65 74 48 81 Z" />
    <path className="g-ink g-check" style={{ strokeWidth: 8 }} d="M30 48 L43 61 L68 34" />
  </g>
)

const Sync = () => (
  <>
    <path className="g-fill" d="M26 62 A16 16 0 0 1 25 33 A22 22 0 0 1 66 22 A19 19 0 0 1 78 62 Z" />
    <g className="g-mv g-tilt">
      <rect className="g-dark" x="36" y="38" width="26" height="20" rx="5" />
      <path className="g-ink" d="M42 38 V33 a7 7 0 0 1 14 0 V38" />
    </g>
    <path className="g-ink g-mv g-spin" d="M20 76 A32 14 0 0 0 76 76" />
    <path className="g-ink" d="M72 70 L77 77 L68 79" />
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
