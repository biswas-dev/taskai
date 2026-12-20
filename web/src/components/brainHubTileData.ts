import type { GlyphId } from './BrainHubGlyphs'
import type { IconName } from './BrainHubIcons'

// The five big tiles. Each claim is checked against the llm-brain README and docs (hive, cluster, memory).
export const TILES: { id: GlyphId; title: string; line: string; tone: string; span: string }[] = [
  { id: 'terminals', title: 'Terminals on many machines', line: 'Start a session anywhere. Move it to another machine.', tone: 'var(--bh-neon-server)', span: 'lg:col-span-4' },
  { id: 'memory', title: 'Shared memory', line: 'Agents reuse lessons within their category.', tone: 'var(--bh-neon-client)', span: 'lg:col-span-2' },
  { id: 'skills', title: 'Shared skills', line: 'One set of skills on every hub and tool.', tone: 'var(--bh-neon-coral)', span: 'lg:col-span-2' },
  { id: 'rules', title: 'Strict rules', line: 'Set shared rules and review checks for agents.', tone: 'var(--bh-neon-pink)', span: 'lg:col-span-2' },
  { id: 'sync', title: 'Encrypted sync through TaskAI', line: 'Sync encrypted settings across your own Hubs.', tone: 'var(--bh-neon-sync)', span: 'lg:col-span-2' },
]

// Smaller things that Brain Hub and TaskAI also do: a row of chips with a title only.
export const CHIPS: { icon: IconName; title: string }[] = [
  { icon: 'tasks', title: 'Tasks in TaskAI' },
  { icon: 'activity', title: 'Activity tracker and insights' },
  { icon: 'desktop', title: 'Desktop and phone apps' },
]
