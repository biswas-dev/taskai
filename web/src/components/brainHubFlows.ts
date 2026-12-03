// The steps of each topic. A step has a caption, an optional path for one packet, and the boxes that glow.
import type { Layout } from './brainHubLayout'
import type { Step } from './brainHubDiagramData'

export function makeFlows(L: Layout): Record<string, Step[]> {
  const screenBack = [...L.intoChip('term', 1).reverse(), ...L.fromHub('iphone', 1)]
  return {
    overview: [
      { c: 'You type a prompt on the iPhone. The app is a client: it only collects your keys.', pulse: ['iphone'] },
      { c: 'The app sends the keys over your private network to the hub.', p: L.toHub('iphone', 1), tag: 'keys', kind: 'client' },
      { c: 'The hub writes the keys into the agent’s terminal.', p: L.intoChip('term', 1), tag: 'keys', kind: 'client', pulse: ['term@hub2'] },
      { c: 'The agent works on the hub machine. It reads files, runs tools and prints output. The phone does none of this.', pulse: ['term@hub2', 'hub2'] },
      { c: 'The hub sends the terminal screen back to the app.', p: screenBack, tag: 'screen', kind: 'server' },
      { c: 'The app draws the screen. If you close the app now, the agent keeps working.', pulse: ['iphone'] },
    ],
    terminals: [
      { c: 'A session runs in a terminal on the laptop hub.', pulse: ['term@hub1'] },
      { c: 'You ask to move it. The always-on Mac hub takes it over, with its context.', p: L.hopHub(0, 1), tag: 'session + context', kind: 'server', pulse: ['term@hub2'] },
      { c: 'Your phone app opens the session from the other hub. The app itself did not change.', p: screenBack, tag: 'screen', kind: 'server', pulse: ['iphone'] },
    ],
    memory: [
      { c: 'An agent on the laptop hub learns a lesson, for example how a bug was fixed.', pulse: ['term@hub1'] },
      { c: 'The agent writes the lesson to memory. The hub checks it first and blocks any secret.', p: [L.chipCentre('term', 0), L.chipCentre('mem', 0)], tag: 'lesson', kind: 'server', pulse: ['mem@hub1'] },
      { c: 'The hub sends the lesson, encrypted, to TaskAI.', p: L.viaSync('mem', 0), tag: 'encrypted', kind: 'sync' },
      { c: 'The always-on Mac hub fetches it and checks it.', p: L.fromSync('mem', 1), tag: 'encrypted', kind: 'sync', pulse: ['mem@hub2'] },
      { c: 'The Linux hub fetches it too.', p: L.fromSync('mem', 2), tag: 'encrypted', kind: 'sync', pulse: ['mem@hub3'] },
      { c: 'Later, an agent on the Linux hub searches memory and finds the lesson. It treats it as advice, not as permission.', p: [L.chipCentre('mem', 2), L.chipCentre('term', 2)], tag: 'advice', kind: 'server', pulse: ['term@hub3'] },
    ],
    skills: [
      { c: 'You import a skill into the shared set on one hub. Agents can only propose changes.', pulse: ['skill@hub1'] },
      { c: 'The hub sends the skill set, encrypted, to TaskAI.', p: L.viaSync('skill', 0), tag: 'skill set', kind: 'sync' },
      { c: 'The always-on Mac hub gets the same set.', p: L.fromSync('skill', 1), tag: 'skill set', kind: 'sync', pulse: ['skill@hub2'] },
      { c: 'The Linux hub gets the same set.', p: L.fromSync('skill', 2), tag: 'skill set', kind: 'sync', pulse: ['skill@hub3'] },
      { c: 'Every hub and every command line tool now has the same skills.', pulse: ['skill@hub1', 'skill@hub2', 'skill@hub3'] },
    ],
    rules: [
      { c: 'An agent on the laptop hub says its change is ready.', pulse: ['term@hub1'] },
      { c: 'The change goes to the quality gate first. The gate is the same on every hub.', p: [L.chipCentre('term', 0), L.chipCentre('rules', 0)], tag: 'change', kind: 'server', pulse: ['rules@hub1'] },
      { c: 'Other model reviewers read the change (cross-review). The agent fixes the real findings.', pulse: ['rules@hub1'] },
      { c: 'Only when the gate and the reviews pass is the change ready. The summary is in plain English.', p: [L.chipCentre('rules', 0), L.chipCentre('term', 0)], tag: 'ready', kind: 'server', pulse: ['term@hub1'] },
    ],
    sync: [
      { c: 'A memory or a skill changes on the laptop hub.', pulse: ['mem@hub1', 'skill@hub1'] },
      { c: 'The hub encrypts the change and sends it to TaskAI.', p: L.hubSync(0), tag: 'encrypted', kind: 'sync', pulse: ['taskai'] },
      { c: 'TaskAI stores it. It does not read it and it runs no agent.', pulse: ['taskai'] },
      { c: 'The always-on Mac hub gets the change.', p: L.fromSyncToHub(1), tag: 'encrypted', kind: 'sync', pulse: ['hub2'] },
      { c: 'The Linux hub gets the change. All your machines stay the same.', p: L.fromSyncToHub(2), tag: 'encrypted', kind: 'sync', pulse: ['hub3'] },
    ],
  }
}
