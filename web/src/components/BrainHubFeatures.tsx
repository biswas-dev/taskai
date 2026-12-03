import Icon from './BrainHubIcons'
import type { IconName } from './BrainHubIcons'

// Each claim is checked against the llm-brain README and docs (hive, cluster, memory, insights, desktop app);
// the activity tracker (/activity) shipped in hub 0.1.18.
const features: { icon: IconName; title: string; body: string }[] = [
  {
    icon: 'terminal',
    title: 'Terminals on many machines',
    body: 'Claude Code, Codex and Gemini sessions run on every computer you use. Start a session on any machine, and move it to another machine with its full conversation.',
  },
  {
    icon: 'memory',
    title: 'Shared memory',
    body: 'What one agent learns, every agent on every machine can use. Agents save lessons, decisions and gotchas, and read them before they work. You can search them in TaskAI.',
  },
  {
    icon: 'skills',
    title: 'Shared skills',
    body: 'One set of skills, rules, agents and MCP servers on every hub and in every CLI. The hub installs it for Claude Code, Codex and Antigravity, and keeps it the same everywhere.',
  },
  {
    icon: 'rules',
    title: 'Strict rules',
    body: 'Every agent gets the same quality gate. The other CLIs and an API reviewer (OpenAI and Jev) review each change, read-only, before it is ready. The fleet turns the issues assigned to you into reviewed PRs. Output is in plain English.',
  },
  {
    icon: 'cloud',
    title: 'Encrypted sync through TaskAI (in progress)',
    body: 'TaskAI has a storage API for encrypted objects. Brain Hub will use it to sync skills, rules and settings between your machines. TaskAI keeps only encrypted bytes and cannot read them.',
  },
  {
    icon: 'tasks',
    title: 'Tasks in TaskAI',
    body: 'Agents read and update TaskAI tasks, comments and wiki pages through the TaskAI MCP server. The activity log of each project shows what each agent did.',
  },
  {
    icon: 'activity',
    title: 'Activity tracker and insights',
    body: 'The activity tracker shows a daily heat map and an hour-by-weekday time map, per hub and per session. Search every session from every machine, and see token use, quota and cost estimates.',
  },
  {
    icon: 'desktop',
    title: 'Desktop and phone apps',
    body: 'A native macOS app, and apps for Windows, Linux, Android and iPhone: live terminals, a hub switcher, quick search and notifications.',
  },
]

export default function BrainHubFeatures() {
  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {features.map(f => (
        <li key={f.title} className="group rounded-2xl border border-dark-border-medium bg-dark-bg-primary p-5 transition duration-200 hover:border-primary-500/50 hover:shadow-linear motion-reduce:transition-none">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-500/15 text-primary-400 ring-1 ring-inset ring-primary-500/25">
            <Icon name={f.icon} className="h-6 w-6" />
          </span>
          <h3 className="mt-4 font-semibold leading-snug">{f.title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-dark-text-tertiary">{f.body}</p>
        </li>
      ))}
    </ul>
  )
}
