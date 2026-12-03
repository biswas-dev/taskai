// Static data of the Brain Hub "server and client" diagram: boxes and topics. The positions are in brainHubLayout.ts
// and the steps of each topic are in brainHubFlows.ts.

import type { IconName } from './BrainHubIcons'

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

// ---- boxes of the drawing (the positions are in brainHubLayout.ts) ----
export const CLIENTS: { id: string; l1: string; l2: string; icons: IconName[] }[] = [
  { id: 'iphone', l1: 'iPhone', l2: 'app', icons: ['apple'] },
  { id: 'android', l1: 'Android', l2: 'app', icons: ['android'] },
  { id: 'mac', l1: 'Mac', l2: 'app', icons: ['apple'] },
  { id: 'desk', l1: 'Windows', l2: 'Linux app', icons: ['windows', 'linux'] },
  { id: 'web', l1: 'Browser', l2: 'no install', icons: ['globe'] },
]
export const HUBS = [
  { id: 'hub1', label: 'Laptop hub' },
  { id: 'hub2', label: 'Always-on Mac hub' },
  { id: 'hub3', label: 'Linux hub' },
]
export const CHIPS: { id: 'term' | 'mem' | 'skill' | 'rules'; label: string; short: string }[] = [
  { id: 'term', label: 'Terminals and sessions', short: 'Terminals' },
  { id: 'mem', label: 'Memory', short: 'Memory' },
  { id: 'skill', label: 'Skills', short: 'Skills' },
  { id: 'rules', label: 'Rules', short: 'Rules' },
]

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
