import { AskArt, MoveArt, RunArt, ShareArt } from './BrainHubStoryArt'
import { useInView, useReducedMotion } from './brainHubMotion'
import { STORY } from './brainHubStory'
import type { StoryId } from './brainHubStory'
import './brainHubArt.css'

const ART: Record<StoryId, (p: { animate: boolean }) => JSX.Element> = {
  ask: () => <AskArt />,
  run: RunArt,
  share: ShareArt,
  move: MoveArt,
}

function StoryCard({ id, n, caption, tone }: { id: StoryId; n: number; caption: string; tone: string }) {
  // The card slides in when it scrolls into view. The drawing animates only then, and never with reduced motion.
  const { ref, seen, armed } = useInView<HTMLLIElement>(0.35)
  const reduce = useReducedMotion()
  const Art = ART[id]
  return (
    <li ref={ref} data-armed={armed} data-seen={seen} data-step={id} className="bh-card list-none">
      <div className="rounded-xl border border-dark-border-medium bg-gradient-to-b from-dark-bg-secondary to-dark-bg-primary p-3 sm:p-4">
        <Art animate={seen && !reduce} />
      </div>
      <div className="mt-4 flex items-start gap-3">
        <span aria-hidden="true" className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-sm font-medium tabular-nums" style={{ color: tone, borderColor: `color-mix(in srgb, ${tone} 55%, transparent)` }}>{n}</span>
        <h3 className="text-lg font-semibold leading-snug tracking-tight sm:text-xl">{caption}</h3>
      </div>
    </li>
  )
}

export default function BrainHubStoryboard() {
  return (
    <ol role="list" className="grid grid-cols-1 gap-x-8 gap-y-10 md:grid-cols-2">
      {STORY.map((s, i) => <StoryCard key={s.id} id={s.id} n={i + 1} caption={s.caption} tone={s.tone} />)}
    </ol>
  )
}
