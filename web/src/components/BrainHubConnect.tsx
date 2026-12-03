import type { ReactNode } from 'react'
import Icon from './BrainHubIcons'
import type { IconName } from './BrainHubIcons'

const STEPS: { icon: IconName; tone: string; text: ReactNode }[] = [
  { icon: 'download', tone: 'var(--bh-neon-client)', text: 'Install the hub and the desktop app.' },
  { icon: 'key', tone: 'var(--bh-neon-sync)', text: 'In TaskAI, open Settings and make an API key.' },
  { icon: 'server', tone: 'var(--bh-neon-server)', text: <>In the hub, open Settings and add the key. You can also run <code className="rounded bg-dark-bg-tertiary px-1.5 py-0.5 font-mono text-sm">hub memory key set</code>.</> },
]

// Three steps as a strip of big icons joined by a dotted line.
export default function BrainHubConnect() {
  return (
    <ol role="list" className="grid grid-cols-1 gap-10 md:grid-cols-3 md:gap-6">
      {STEPS.map((s, i) => (
        <li key={s.icon} className="relative flex flex-col items-center text-center md:after:absolute md:after:left-[calc(50%+44px)] md:after:right-[calc(-50%+44px)] md:after:top-6 md:after:border-t md:after:border-dashed md:after:border-dark-border-strong md:last:after:hidden">
          <span aria-hidden="true" className="relative flex h-12 w-12 items-center justify-center rounded-xl border border-dark-border-strong bg-dark-bg-secondary" style={{ color: s.tone }}>
            <Icon name={s.icon} className="h-6 w-6" />
            <span className="absolute -right-2.5 -top-2.5 flex h-6 w-6 items-center justify-center rounded-full border border-dark-border-strong bg-dark-bg-primary text-xs font-medium tabular-nums text-dark-text-secondary">{i + 1}</span>
          </span>
          <p className="mt-4 max-w-[28ch] text-base leading-snug text-dark-text-secondary">{s.text}</p>
        </li>
      ))}
    </ol>
  )
}
