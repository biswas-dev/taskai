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
        <li key={s.icon} className="relative flex flex-col items-center text-center md:after:absolute md:after:left-[calc(50%+56px)] md:after:right-[calc(-50%+56px)] md:after:top-8 md:after:border-t-[3px] md:after:border-dashed md:after:border-dark-border-strong md:last:after:hidden">
          <span aria-hidden="true" className="relative flex h-16 w-16 items-center justify-center rounded-2xl border-[3px] border-[var(--bh-ink)] text-[#0a0d12] shadow-[4px_4px_0_var(--bh-shade)]" style={{ background: s.tone }}>
            <Icon name={s.icon} className="h-8 w-8" />
            <span className="absolute -right-3 -top-3 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[var(--bh-ink)] bg-dark-bg-primary text-sm font-black text-dark-text-primary">{i + 1}</span>
          </span>
          <p className="mt-4 max-w-[28ch] text-base leading-snug text-dark-text-secondary">{s.text}</p>
        </li>
      ))}
    </ol>
  )
}
