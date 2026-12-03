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
      <div className="relative rounded-[28px] border-[3px] border-[var(--bh-ink)] bg-[var(--bh-paper)] p-3 shadow-[7px_7px_0_var(--bh-shade)] sm:p-4">
        <span aria-hidden="true" className="absolute -left-3 -top-4 z-10 flex h-12 w-12 -rotate-6 items-center justify-center rounded-full border-[3px] border-[var(--bh-ink)] text-xl font-black text-[#0a0d12] shadow-[3px_3px_0_var(--bh-shade)]" style={{ background: tone }}>{n}</span>
        <Art animate={seen && !reduce} />
      </div>
      <h3 className="mt-4 text-xl font-extrabold leading-snug tracking-tight sm:text-2xl">{caption}</h3>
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
