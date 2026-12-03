// The four steps of the "How it works" storyboard. The caption is the heading of the step.
export type StoryId = 'ask' | 'run' | 'share' | 'move'

export const STORY: { id: StoryId; caption: string; tone: string }[] = [
  { id: 'ask', caption: 'Ask from your phone, laptop or browser', tone: 'var(--bh-neon-client)' },
  { id: 'run', caption: 'The hub runs the agent on your machine', tone: 'var(--bh-neon-server)' },
  { id: 'share', caption: 'Agents share memory, skills and rules', tone: 'var(--bh-neon-coral)' },
  { id: 'move', caption: 'Move a session to another machine', tone: 'var(--bh-neon-sync)' },
]
