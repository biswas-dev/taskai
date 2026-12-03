// Positions of the Brain Hub diagram. There are two drawings of the same boxes: a wide one (hubs side by side) and a
// narrow one for phones (hubs stacked, so that the text stays at a readable size). Both give the same anchor
// functions, so the steps of each topic (brainHubFlows.ts) work with either.
import { CHIPS, CLIENTS, HUBS } from './brainHubDiagramData'
import type { Point } from './brainHubDiagramData'

export interface Rect { x: number; y: number; w: number; h: number }
export type ChipId = (typeof CHIPS)[number]['id']

export interface Layout {
  id: 'wide' | 'narrow'
  w: number
  h: number
  clientBand: Point
  serverBand: Point
  syncBand: Point | null
  clients: Rect[]
  clientIcon: { dev: number; devY: number; brand: number; l1: number; l2: number } // device height, brand glyph size (0 = none) and offsets from the top of a client box
  bus: Rect
  hubs: Rect[]
  hubIcon: { w: number; x: number; y: number; textX: number; textY: number } // machine width and offsets from the corner of a hub box
  chip: (id: ChipId, hub: number) => Rect
  chipText: 'label' | 'short'
  taskai: Rect
  links: string[] // lines from the clients to the network and from the network to the hubs
  syncLinks: string[]
  // anchors that a packet follows
  chipCentre: (id: ChipId, hub: number) => Point
  toHub: (client: string, hub: number) => Point[]
  fromHub: (client: string, hub: number) => Point[]
  intoChip: (id: ChipId, hub: number) => Point[]
  hopHub: (from: number, to: number) => Point[]
  viaSync: (id: ChipId, hub: number) => Point[]
  fromSync: (id: ChipId, hub: number) => Point[]
  hubSync: (hub: number) => Point[]
  fromSyncToHub: (hub: number) => Point[]
}

const centre = (r: Rect): Point => [r.x + r.w / 2, r.y + r.h / 2]
const chipIndex = (id: ChipId) => CHIPS.findIndex(c => c.id === id)
const clientIndex = (id: string) => CLIENTS.findIndex(c => c.id === id)
const reversed = (p: Point[]): Point[] => [...p].reverse()

interface Parts {
  base: Pick<Layout, 'id' | 'w' | 'h' | 'clientBand' | 'serverBand' | 'syncBand' | 'clients' | 'clientIcon' | 'bus' | 'hubs' | 'hubIcon' | 'chipText' | 'taskai'>
  chip: Layout['chip']
  busY: number
  entry: (hub: number) => Point // where a line from the network enters a hub box
  railFromBus: (hub: number) => Point[] // from the network to that point
  railHop: (from: number, to: number) => Point[]
  syncPath: (id: ChipId, hub: number) => Point[]
  hubSync: (hub: number) => Point[]
  links: string[]
  syncLinks: string[]
}

function assemble(p: Parts): Layout {
  const { base, chip, busY, entry, railFromBus, railHop, syncPath, hubSync } = p
  const chipCentre = (id: ChipId, hub: number) => centre(chip(id, hub))
  const clientBottom = (client: string): Point => {
    const r = base.clients[clientIndex(client)]
    return [r.x + r.w / 2, r.y + r.h]
  }
  const toHub = (client: string, hub: number): Point[] => {
    const c = clientBottom(client)
    return [c, [c[0], busY], ...railFromBus(hub)]
  }
  const intoChip = (id: ChipId, hub: number): Point[] => {
    const e = entry(hub)
    const c = chipCentre(id, hub)
    return [e, [c[0], e[1]], c]
  }
  return {
    ...base,
    chip,
    links: p.links,
    syncLinks: p.syncLinks,
    chipCentre,
    toHub,
    fromHub: (client, hub) => reversed(toHub(client, hub)),
    intoChip,
    hopHub: (from, to) => [...reversed(intoChip('term', from)), ...railHop(from, to), ...intoChip('term', to)],
    viaSync: syncPath,
    fromSync: (id, hub) => reversed(syncPath(id, hub)),
    hubSync,
    fromSyncToHub: hub => reversed(hubSync(hub)),
  }
}

function wide(): Layout {
  const clients: Rect[] = CLIENTS.map((_, i) => ({ x: 6 + i * 190, y: 34, w: 170, h: 112 }))
  const bus: Rect = { x: 6, y: 176, w: 948, h: 34 }
  const busY = bus.y + bus.h / 2
  const hubs: Rect[] = HUBS.map((_, i) => ({ x: 6 + i * 324, y: 262, w: 300, h: 180 }))
  const taskai: Rect = { x: 6, y: 520, w: 948, h: 74 }
  // Terminals are one wide box on top, then memory, skills and rules side by side.
  const chip: Layout['chip'] = (id, hub) => {
    const j = chipIndex(id)
    const h = hubs[hub]
    return j === 0 ? { x: h.x + 12, y: h.y + 60, w: 276, h: 50 } : { x: h.x + 12 + (j - 1) * 95, y: h.y + 122, w: 86, h: 44 }
  }
  const hubX = (hub: number) => hubs[hub].x + hubs[hub].w / 2
  const entry = (hub: number): Point => [hubX(hub), hubs[hub].y]
  const bottom = (hub: number): Point => [hubX(hub), hubs[hub].y + hubs[hub].h]
  const hubSync = (hub: number): Point[] => [bottom(hub), [hubX(hub), taskai.y]]
  return assemble({
    base: {
      id: 'wide', w: 960, h: 612, clientBand: [6, 20], serverBand: [6, 248], syncBand: [6, 508], clients,
      clientIcon: { dev: 54, devY: 10, brand: 18, l1: 86, l2: 104 }, bus, hubs, hubIcon: { w: 56, x: 14, y: 10, textX: 82, textY: 38 },
      chipText: 'label', taskai,
    },
    chip,
    busY,
    entry,
    railFromBus: hub => [[hubX(hub), busY], entry(hub)],
    railHop: (from, to) => [entry(from), [hubX(from), busY], [hubX(to), busY], entry(to)],
    syncPath: (id, hub) => {
      const c = centre(chip(id, hub))
      const b = bottom(hub)
      return [c, [c[0], b[1]], b, [hubX(hub), taskai.y]]
    },
    hubSync,
    links: [
      ...clients.map(r => `M${r.x + r.w / 2} ${r.y + r.h} V${busY}`),
      ...hubs.map((_, i) => `M${hubX(i)} ${busY} V${hubs[i].y}`),
    ],
    syncLinks: hubs.map((_, i) => `M${hubX(i)} ${hubs[i].y + hubs[i].h} V${taskai.y}`),
  })
}

const NET_X = 12 // the vertical line from the network to the hubs
const SYNC_X = 28 // the vertical line from the hubs to TaskAI

function narrow(): Layout {
  const clients: Rect[] = CLIENTS.map((_, i) => ({ x: 3 + i * 64, y: 22, w: 58, h: 68 }))
  const bus: Rect = { x: 3, y: 122, w: 314, h: 30 }
  const busY = bus.y + bus.h / 2
  const hubs: Rect[] = HUBS.map((_, i) => ({ x: 44, y: 178 + i * 122, w: 273, h: 112 }))
  const taskai: Rect = { x: 3, y: 566, w: 314, h: 56 }
  const chip: Layout['chip'] = (id, hub) => {
    const j = chipIndex(id)
    return { x: hubs[hub].x + 12 + (j % 2) * 127, y: hubs[hub].y + 36 + Math.floor(j / 2) * 38, w: 121, h: 32 }
  }
  const entryY = (hub: number) => hubs[hub].y + 15
  const gapY = (hub: number) => hubs[hub].y + 71 // between the two rows of boxes
  const entry = (hub: number): Point => [hubs[hub].x, entryY(hub)]
  const hubSync = (hub: number): Point[] => [[hubs[hub].x, gapY(hub)], [SYNC_X, gapY(hub)], [SYNC_X, taskai.y]]
  const last = hubs.length - 1
  return assemble({
    base: {
      id: 'narrow', w: 320, h: 630, clientBand: [3, 13], serverBand: [44, 168], syncBand: null, clients,
      clientIcon: { dev: 26, devY: 5, brand: 0, l1: 45, l2: 60 }, bus, hubs, hubIcon: { w: 30, x: 10, y: 6, textX: 46, textY: 22 },
      chipText: 'short', taskai,
    },
    chip,
    busY,
    entry,
    railFromBus: hub => [[NET_X, busY], [NET_X, entryY(hub)], entry(hub)],
    railHop: (from, to) => [entry(from), [NET_X, entryY(from)], [NET_X, entryY(to)], entry(to)],
    syncPath: (id, hub) => {
      const c = centre(chip(id, hub))
      return [c, [c[0], gapY(hub)], [SYNC_X, gapY(hub)], [SYNC_X, taskai.y]]
    },
    hubSync,
    links: [
      ...clients.map(r => `M${r.x + r.w / 2} ${r.y + r.h} V${busY}`),
      `M${NET_X} ${busY} V${entryY(last)}`,
      ...hubs.map((_, i) => `M${NET_X} ${entryY(i)} H${hubs[i].x}`),
    ],
    syncLinks: [`M${SYNC_X} ${gapY(0)} V${taskai.y}`, ...hubs.map((_, i) => `M${hubs[i].x} ${gapY(i)} H${SYNC_X}`)],
  })
}

export const WIDE = wide()
export const NARROW = narrow()
