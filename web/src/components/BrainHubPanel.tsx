import { NODES, SIDE_LABEL, SIDE_TEXT } from './brainHubDiagramData'
import type { Kind, Part, Step, Topic } from './brainHubDiagramData'

const pillClass: Record<Kind | 'both', string> = {
  server: 'bg-[var(--bh-server-soft)] text-[var(--bh-server)] ring-[var(--bh-server)]',
  client: 'bg-[var(--bh-client-soft)] text-[var(--bh-client)] ring-[var(--bh-client)]',
  sync: 'bg-[var(--bh-sync-soft)] text-[var(--bh-sync)] ring-[var(--bh-sync)]',
  both: 'bg-dark-bg-tertiary text-dark-text-primary ring-dark-border-strong',
}

const Pill = ({ kind }: { kind: Kind | 'both' }) => (
  <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wide ring-1 ring-inset ${pillClass[kind]}`}>{SIDE_LABEL[kind]}</span>
)

function Paragraph({ parts }: { parts: Part[] }) {
  return (
    <p className="mb-3 max-w-[60ch] text-dark-text-secondary">
      {parts.map((part, i) => (typeof part === 'string' ? part : <b key={i} className="text-dark-text-primary">{part.b}</b>))}
    </p>
  )
}

// The text beside the drawing: the topic and its steps, or the box that the visitor tapped.
export default function BrainHubPanel({ topic, steps, stepNo, selected }: { topic: Topic; steps: Step[]; stepNo: number; selected: string | null }) {
  const info = selected ? NODES[selected.split('@')[0]] : null
  if (info) {
    return (
      <>
        <Pill kind={info.kind} />
        <h3 className="mt-3 mb-2 text-xl font-semibold">{info.title}</h3>
        <p className="mb-3 max-w-[60ch] text-dark-text-secondary">{info.text}</p>
        <p className="mb-3 max-w-[60ch] text-dark-text-secondary">{SIDE_TEXT[info.kind]}</p>
        <p className="text-sm text-dark-text-tertiary">Pick an idea above and press Play to see how it fits.</p>
      </>
    )
  }
  return (
    <>
      <Pill kind={topic.kind} />
      <h3 className="mt-3 mb-2 text-xl font-semibold">{topic.head}</h3>
      {topic.intro.map((parts, i) => <Paragraph key={i} parts={parts} />)}
      <ol role="list" className="mt-4 space-y-1.5">
        {steps.map((s, i) => {
          const now = i === stepNo
          return (
            <li
              key={s.c}
              aria-current={now ? 'step' : undefined}
              className={`flex gap-3 rounded-lg border px-3 py-2 text-sm leading-relaxed transition-colors ${now ? 'border-primary-500/60 bg-primary-500/10 text-dark-text-primary' : `border-transparent ${i < stepNo ? 'text-dark-text-secondary' : 'text-dark-text-tertiary'}`}`}
            >
              <span aria-hidden="true" className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${now ? 'bg-primary-600 text-white' : 'bg-dark-bg-tertiary text-dark-text-secondary'}`}>{i + 1}</span>
              <span>{s.c}</span>
            </li>
          )
        })}
      </ol>
    </>
  )
}
