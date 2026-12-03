import { useEffect, useRef, useState } from 'react'
import type { Point, Step } from './brainHubDiagramData'

const TRAIL = 4 // dots behind the head
const TRAIL_GAP = 11 // distance between the dots, in drawing units

interface Frame { head: Point; trail: Point[] }

// Moves one packet along the lines of the current step, then calls onDone. The parent changes runId for each step.
export default function BrainHubPacket({ step, active, runId, reduce, width, onDone }: { step: Step | undefined; active: boolean; runId: number; reduce: boolean; width: number; onDone: () => void }) {
  const [frame, setFrame] = useState<Frame | null>(null)
  const done = useRef(onDone)
  done.current = onDone

  useEffect(() => {
    setFrame(null)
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
    let raf = 0
    let wait: ReturnType<typeof setTimeout> | undefined
    let start: number | null = null
    setFrame({ head: path[0], trail: [] })
    const tick = (now: number) => {
      start ??= now
      const k = Math.min(1, (now - start) / duration)
      const eased = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
      const d = eased * total
      const trail = reduce || k >= 1 ? [] : Array.from({ length: TRAIL }, (_, i) => pointAt(Math.max(0, d - (i + 1) * TRAIL_GAP)))
      setFrame({ head: pointAt(d), trail })
      if (k < 1) raf = requestAnimationFrame(tick)
      else wait = setTimeout(() => { setFrame(null); done.current() }, reduce ? 100 : 450)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(wait)
    }
  }, [active, runId, step, reduce])

  if (!frame || !step) return null
  const [x, y] = frame.head
  const kind = step.kind ?? 'client'
  // Keep the tag inside the drawing, also at its left and right edge.
  const anchor = x < 70 ? 'start' : x > width - 70 ? 'end' : 'middle'
  const dx = anchor === 'start' ? -2 : anchor === 'end' ? 2 : 0
  const tag = step.tag ?? ''
  const pillW = tag.length * 8 + 22
  const tx = x + dx
  const pillX = anchor === 'start' ? tx - 10 : anchor === 'end' ? tx - pillW + 10 : tx - pillW / 2
  const ty = y < 40 ? y + 32 : y - 18 // text baseline
  return (
    <g aria-hidden="true" data-testid="packet">
      {frame.trail.map((t, i) => (
        <circle key={i} cx={t[0]} cy={t[1]} r={7 - i * 1.2} className={`bh-pkt-${kind}`} opacity={0.5 - i * 0.11} />
      ))}
      <circle cx={x} cy={y} r="15" className={`bh-pkt-${kind}`} opacity="0.25" />
      <circle cx={x} cy={y} r="8" className={`bh-pkt bh-pkt-${kind}`} />
      {tag && (
        <>
          <rect className={`bh-pkt-pill bh-pill-${kind}`} x={pillX} y={ty - 17} width={pillW} height="25" rx="12.5" />
          <text className="bh-pkt-tag" x={pillX + pillW / 2} y={ty} textAnchor="middle">{tag}</text>
        </>
      )}
    </g>
  )
}
