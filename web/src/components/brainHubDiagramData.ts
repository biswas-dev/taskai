// Static data of the Brain Hub "server and client" diagram: boxes and topics. The positions are in brainHubLayout.ts
// and the steps of each topic are in brainHubFlows.ts.

import type { DeviceKind } from './brainHubDevices'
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
  iphone: { kind: 'client', title: 'iPhone app', text: 'A client. It shows your sessions and sends your keys to a hub. No agent runs on the phone.' },
  android: { kind: 'client', title: 'Android app', text: 'A client. It shows chat or terminal views. The agents keep running when you close it.' },
  mac: { kind: 'client', title: 'Mac app', text: 'A client. It is the desktop window onto your hubs.' },
  desk: { kind: 'client', title: 'Windows and Linux apps', text: 'Clients. They show the same sessions as the phone apps.' },
  web: { kind: 'client', title: 'Browser', text: 'A client that needs no install. A hub serves its own web page.' },
  hub1: { kind: 'server', title: 'Hub on a laptop', text: 'A server. It runs your agent sessions on this computer and keeps them alive.' },
  hub2: { kind: 'server', title: 'Hub on a Mac you leave on', text: 'A server. It is the same program as the other hubs. A session can live on any of them.' },
  hub3: { kind: 'server', title: 'Hub on a Linux machine', text: 'A server. Each machine you own can run one.' },
  term: { kind: 'server', title: 'Terminals and sessions', text: 'The agents live here, on the hub machine. A closed app does not stop them.' },
  mem: { kind: 'server', title: 'Shared memory', text: 'Lessons that agents save for each other. Every hub stores and checks them.' },
  skill: { kind: 'server', title: 'Shared skills', text: 'The same set of skills on every hub and in every command line tool.' },
  rules: { kind: 'server', title: 'Strict rules', text: 'The same quality gate for every agent on every hub.' },
  taskai: { kind: 'sync', title: 'TaskAI', text: 'A project tracker, not a hub. It stores the encrypted sync only.' },
}

export const TOPICS: Topic[] = [
  {
    id: 'overview', tab: 'Server and client', kind: 'both', head: 'Who does what',
    intro: [
      ['A ', { b: 'hub' }, ' is the server. It runs on your computer and does the work.'],
      ['An ', { b: 'app' }, ' is the client. It shows the screen and takes your input.'],
    ],
    show: ['all'],
  },
  {
    id: 'terminals', tab: 'Terminals on many machines', kind: 'server', head: 'Terminals on many machines',
    intro: [['Agent sessions run on each ', { b: 'hub' }, '. You can move one to another machine.']],
    show: ['hubs', 'term', 'clients', 'links'],
  },
  {
    id: 'memory', tab: 'Shared memory', kind: 'server', head: 'Shared memory',
    intro: [['Agents reuse lessons within their category. Review each lesson before you publish it.']],
    show: ['mem', 'term', 'hubs', 'taskai', 'synclinks'],
  },
  {
    id: 'skills', tab: 'Shared skills', kind: 'server', head: 'Shared skills',
    intro: [['One set of skills on every hub. Only the owner changes it.']],
    show: ['skill', 'hubs', 'taskai', 'synclinks'],
  },
  {
    id: 'rules', tab: 'Strict rules', kind: 'server', head: 'Strict rules',
    intro: [['Every change passes the same gate and a cross-review first.']],
    show: ['rules', 'term', 'hubs'],
  },
  {
    id: 'sync', tab: 'TaskAI sync', kind: 'sync', head: 'TaskAI stores the encrypted sync',
    intro: [['TaskAI stores the encrypted sync. Each hub reads it, so your machines stay the same.']],
    show: ['taskai', 'mem', 'skill', 'hubs', 'synclinks'],
  },
]

// ---- boxes of the drawing (the positions are in brainHubLayout.ts) ----
export const CLIENTS: { id: string; l1: string; l2: string; icons: IconName[]; device: DeviceKind }[] = [
  { id: 'iphone', l1: 'iPhone', l2: 'app', icons: ['apple'], device: 'phone' },
  { id: 'android', l1: 'Android', l2: 'app', icons: ['android'], device: 'phone' },
  { id: 'mac', l1: 'Mac', l2: 'app', icons: ['apple'], device: 'laptop' },
  { id: 'desk', l1: 'Windows', l2: 'Linux app', icons: ['windows', 'linux'], device: 'desktop' },
  { id: 'web', l1: 'Browser', l2: 'no install', icons: ['globe'], device: 'browser' },
]
export const HUBS: { id: string; label: string; device: DeviceKind }[] = [
  { id: 'hub1', label: 'Laptop hub', device: 'laptop' },
  { id: 'hub2', label: 'Always-on Mac hub', device: 'server' },
  { id: 'hub3', label: 'Linux hub', device: 'desktop' },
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
