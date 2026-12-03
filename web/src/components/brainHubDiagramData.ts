// Static data of the Brain Hub "server and client" diagram: boxes, topics, the steps of each topic and the lines
// that a packet follows. All numbers are positions in the 560 by 800 drawing.

export type Kind = 'client' | 'server' | 'sync'
export type Point = [number, number]
// One part of a paragraph: plain text, or bold text.
export type Part = string | { b: string }
export type Group = 'clients' | 'links' | 'hubs' | 'term' | 'mem' | 'skill' | 'rules' | 'taskai' | 'synclinks'

export interface NodeInfo {
  kind: Kind
  title: string
  text: string
}

export interface Topic {
  id: string
  tab: string
  kind: Kind | 'both'
  head: string
  intro: Part[][]
  show: (Group | 'all')[]
}

// One step: a caption, an optional path for one packet, and the boxes that pulse.
export interface Step {
  c: string
  p?: Point[]
  tag?: string
  kind?: Kind
  pulse?: string[]
}

export const NODES: Record<string, NodeInfo> = {
  iphone: { kind: 'client', title: 'iPhone app', text: 'A client. It shows your sessions and a terminal, and it sends your keys and answers to a hub. No agent runs on the phone. You install it as a sideloaded file and renew the signature before 7 days with a free Apple ID.' },
  android: { kind: 'client', title: 'Android app', text: 'A client. It shows sessions in a chat view or a terminal view. The agents keep running on the hub when you close the app.' },
  mac: { kind: 'client', title: 'Mac app', text: 'A client. It is the desktop window onto your hubs. A Mac can also run a hub, but the app and the hub are two separate programs.' },
  desk: { kind: 'client', title: 'Windows and Linux apps', text: 'Clients. They show the same sessions as the phone apps. They are built as installer files for each system.' },
  web: { kind: 'client', title: 'Browser', text: 'A client that needs no install. A hub serves its own web page, so any browser on your private network can open it.' },
  hub1: { kind: 'server', title: 'Hub on a laptop', text: 'A server. It runs Claude Code, Codex and Gemini sessions in terminals on this computer, keeps them alive, and holds their memory, skills and rules.' },
  hub2: { kind: 'server', title: 'Hub on a Mac you leave on', text: 'A server. It is the same program as the other hubs. Many hubs act as one: you can open a session that lives on any of them.' },
  hub3: { kind: 'server', title: 'Hub on a Linux machine', text: 'A server. It is the same program as the other hubs. Each machine you own can run one.' },
  term: { kind: 'server', title: 'Terminals and sessions', text: 'The agents live here, in a terminal on the hub machine. The client does not run them, so a closed app does not stop them.' },
  mem: { kind: 'server', title: 'Shared memory', text: 'Lessons that agents save for each other. Every hub stores and checks them.' },
  skill: { kind: 'server', title: 'Shared skills', text: 'The same set of skills on every hub and in every command line tool.' },
  rules: { kind: 'server', title: 'Strict rules', text: 'The same quality gate for every agent on every hub.' },
  taskai: { kind: 'sync', title: 'TaskAI', text: 'A project tracker, not a hub. It stores the encrypted sync, so all the hubs stay the same. It does not run any agent.' },
}

export const TOPICS: Topic[] = [
  {
    id: 'overview', tab: 'Server and client', kind: 'both', head: 'Who does what',
    intro: [
      ['A ', { b: 'hub' }, ' is the server. It runs on a computer you own and does the work: it runs the terminals, keeps the sessions, and stores memory, skills and rules.'],
      ['An ', { b: 'app' }, ' is the client. It draws the screen and sends what you type. Press Play to follow one prompt from the phone to the hub and back.'],
    ],
    show: ['all'],
  },
  {
    id: 'terminals', tab: 'Terminals on many machines', kind: 'server', head: 'Terminals on many machines',
    intro: [['Claude Code, Codex and Gemini sessions run on every computer you use. Each one runs on a ', { b: 'hub' }, ', so this is server work. You can move a session from one machine to another. Press Play to see it.']],
    show: ['hubs', 'term', 'clients', 'links'],
  },
  {
    id: 'memory', tab: 'Shared memory', kind: 'server', head: 'Shared memory',
    intro: [['What one agent learns, every agent on every machine can use. A memory is advice, not permission. It has a scope and an author. A correction replaces the old memory, and the old one stays in the history.']],
    show: ['mem', 'term', 'hubs', 'taskai', 'synclinks'],
  },
  {
    id: 'skills', tab: 'Shared skills', kind: 'server', head: 'Shared skills',
    intro: [['One set of skills on every hub and in every command line tool. Agents can propose a change. The shared set changes only when the owner imports it.']],
    show: ['skill', 'hubs', 'taskai', 'synclinks'],
  },
  {
    id: 'rules', tab: 'Strict rules', kind: 'server', head: 'Strict rules',
    intro: [['Every agent gets the same quality gate. Every change is cross-reviewed before it is ready. Output is in plain English. Only the owner changes the rules.']],
    show: ['rules', 'term', 'hubs'],
  },
  {
    id: 'sync', tab: 'TaskAI sync', kind: 'sync', head: 'TaskAI stores the encrypted sync',
    intro: [['TaskAI is not a hub and not a client. Each hub sends its encrypted sync to TaskAI, and the other hubs read it. This keeps all your machines the same. Shared memory stays off on a hub until you give that hub a TaskAI key.']],
    show: ['taskai', 'mem', 'skill', 'hubs', 'synclinks'],
  },
]

// ---- layout ----
export const CLIENTS: { id: string; l1: string; l2: string }[] = [
  { id: 'iphone', l1: 'iPhone', l2: 'app' },
  { id: 'android', l1: 'Android', l2: 'app' },
  { id: 'mac', l1: 'Mac', l2: 'app' },
  { id: 'desk', l1: 'Windows', l2: 'Linux app' },
  { id: 'web', l1: 'Browser', l2: 'no install' },
]
export const HUBS = [
  { id: 'hub1', label: 'Laptop hub' },
  { id: 'hub2', label: 'Always-on Mac hub' },
  { id: 'hub3', label: 'Linux hub' },
]
export const CHIPS: { id: 'term' | 'mem' | 'skill' | 'rules'; label: string }[] = [
  { id: 'term', label: 'Terminals and sessions' },
  { id: 'mem', label: 'Memory' },
  { id: 'skill', label: 'Skills' },
  { id: 'rules', label: 'Rules' },
]
export const CLIENT_X = 10
export const CLIENT_W = 100
export const CLIENT_GAP = 10
export const CLIENT_Y = 34
export const CLIENT_H = 64
export const HUB_X = [10, 195, 380]
export const HUB_W = 170
export const HUB_Y = 282
export const HUB_H = 340
export const CHIP_Y = HUB_Y + 50
export const CHIP_STEP = 68
export const CHIP_H = 56
export const TASKAI_Y = 684
export const BUS_Y = 207

// ---- anchors: where a packet starts, bends and ends ----
const clientIndex = (id: string) => CLIENTS.findIndex(c => c.id === id)
const hubCentre = (h: number) => HUB_X[h] + HUB_W / 2
const clientTop = (id: string): Point => [CLIENT_X + clientIndex(id) * (CLIENT_W + CLIENT_GAP) + CLIENT_W / 2, CLIENT_Y + CLIENT_H]
const bus = (x: number): Point => [x, BUS_Y]
const hubTop = (h: number): Point => [hubCentre(h), HUB_Y]
const hubBottom = (h: number): Point => [hubCentre(h), HUB_Y + HUB_H]
const taskaiTop = (h: number): Point => [hubCentre(h), TASKAI_Y]
const chip = (id: string, h: number): Point => [hubCentre(h), CHIP_Y + CHIPS.findIndex(c => c.id === id) * CHIP_STEP + CHIP_H / 2]

const toHub = (clientId: string, h: number): Point[] => {
  const c = clientTop(clientId)
  const t = hubTop(h)
  return [c, bus(c[0]), bus(t[0]), t]
}
const fromHub = (clientId: string, h: number): Point[] => [...toHub(clientId, h)].reverse()
const viaSync = (id: string, h: number): Point[] => [chip(id, h), hubBottom(h), taskaiTop(h)]
const fromSync = (id: string, h: number): Point[] => [taskaiTop(h), hubBottom(h), chip(id, h)]

export const FLOWS: Record<string, Step[]> = {
  overview: [
    { c: 'You type a prompt on the iPhone. The app is a client: it only collects your keys.', pulse: ['iphone'] },
    { c: 'The app sends the keys over your private network to the hub.', p: toHub('iphone', 1), tag: 'keys', kind: 'client' },
    { c: 'The hub writes the keys into the agent’s terminal.', p: [hubTop(1), chip('term', 1)], tag: 'keys', kind: 'client', pulse: ['term@hub2'] },
    { c: 'The agent works on the hub machine. It reads files, runs tools and prints output. The phone does none of this.', pulse: ['term@hub2', 'hub2'] },
    { c: 'The hub sends the terminal screen back to the app.', p: [chip('term', 1), ...fromHub('iphone', 1)], tag: 'screen', kind: 'server' },
    { c: 'The app draws the screen. If you close the app now, the agent keeps working.', pulse: ['iphone'] },
  ],
  terminals: [
    { c: 'A session runs in a terminal on the laptop hub.', pulse: ['term@hub1'] },
    { c: 'You ask to move it. The always-on Mac hub takes it over, with its context.', p: [chip('term', 0), hubTop(0), bus(hubTop(0)[0]), bus(hubTop(1)[0]), hubTop(1), chip('term', 1)], tag: 'session + context', kind: 'server', pulse: ['term@hub2'] },
    { c: 'Your phone app opens the session from the other hub. The app itself did not change.', p: [chip('term', 1), ...fromHub('iphone', 1)], tag: 'screen', kind: 'server', pulse: ['iphone'] },
  ],
  memory: [
    { c: 'An agent on the laptop hub learns a lesson, for example how a bug was fixed.', pulse: ['term@hub1'] },
    { c: 'The agent writes the lesson to memory. The hub checks it first and blocks any secret.', p: [chip('term', 0), chip('mem', 0)], tag: 'lesson', kind: 'server', pulse: ['mem@hub1'] },
    { c: 'The hub sends the lesson, encrypted, to TaskAI.', p: viaSync('mem', 0), tag: 'encrypted', kind: 'sync' },
    { c: 'The always-on Mac hub fetches it and checks it.', p: fromSync('mem', 1), tag: 'encrypted', kind: 'sync', pulse: ['mem@hub2'] },
    { c: 'The Linux hub fetches it too.', p: fromSync('mem', 2), tag: 'encrypted', kind: 'sync', pulse: ['mem@hub3'] },
    { c: 'Later, an agent on the Linux hub searches memory and finds the lesson. It treats it as advice, not as permission.', p: [chip('mem', 2), chip('term', 2)], tag: 'advice', kind: 'server', pulse: ['term@hub3'] },
  ],
  skills: [
    { c: 'You import a skill into the shared set on one hub. Agents can only propose changes.', pulse: ['skill@hub1'] },
    { c: 'The hub sends the skill set, encrypted, to TaskAI.', p: viaSync('skill', 0), tag: 'skill set', kind: 'sync' },
    { c: 'The always-on Mac hub gets the same set.', p: fromSync('skill', 1), tag: 'skill set', kind: 'sync', pulse: ['skill@hub2'] },
    { c: 'The Linux hub gets the same set.', p: fromSync('skill', 2), tag: 'skill set', kind: 'sync', pulse: ['skill@hub3'] },
    { c: 'Every hub and every command line tool now has the same skills.', pulse: ['skill@hub1', 'skill@hub2', 'skill@hub3'] },
  ],
  rules: [
    { c: 'An agent on the laptop hub says its change is ready.', pulse: ['term@hub1'] },
    { c: 'The change goes to the quality gate first. The gate is the same on every hub.', p: [chip('term', 0), chip('rules', 0)], tag: 'change', kind: 'server', pulse: ['rules@hub1'] },
    { c: 'Other model reviewers read the change (cross-review). The agent fixes the real findings.', pulse: ['rules@hub1'] },
    { c: 'Only when the gate and the reviews pass is the change ready. The summary is in plain English.', p: [chip('rules', 0), chip('term', 0)], tag: 'ready', kind: 'server', pulse: ['term@hub1'] },
  ],
  sync: [
    { c: 'A memory or a skill changes on the laptop hub.', pulse: ['mem@hub1', 'skill@hub1'] },
    { c: 'The hub encrypts the change and sends it to TaskAI.', p: [hubBottom(0), taskaiTop(0)], tag: 'encrypted', kind: 'sync', pulse: ['taskai'] },
    { c: 'TaskAI stores it. It does not read it and it runs no agent.', pulse: ['taskai'] },
    { c: 'The always-on Mac hub gets the change.', p: [taskaiTop(1), hubBottom(1)], tag: 'encrypted', kind: 'sync', pulse: ['hub2'] },
    { c: 'The Linux hub gets the change. All your machines stay the same.', p: [taskaiTop(2), hubBottom(2)], tag: 'encrypted', kind: 'sync', pulse: ['hub3'] },
  ],
}

// What the side panel says about a box that you tap.
export const SIDE_TEXT: Record<Kind, string> = {
  client: 'The app draws the screen and sends your input. It runs nothing for the agents.',
  server: 'This work happens on the hub machine, not on your phone or in your browser.',
  sync: 'It stores the encrypted sync only.',
}
export const SIDE_LABEL: Record<Kind | 'both', string> = {
  server: 'Server side',
  client: 'Client side',
  sync: 'Sync store',
  both: 'Server and client',
}
