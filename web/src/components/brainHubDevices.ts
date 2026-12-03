import { Browser, Cloud, Desktop, Laptop, Phone, Server } from './BrainHubArt'
import type { Place } from './BrainHubArt'
import type { ComponentType } from 'react'

export type DeviceKind = 'phone' | 'laptop' | 'desktop' | 'server' | 'browser' | 'cloud'

// Natural size of each device drawing, in its own units.
export const SIZE: Record<DeviceKind, readonly [number, number]> = {
  phone: [100, 200],
  laptop: [160, 102],
  desktop: [152, 104],
  server: [150, 76],
  browser: [150, 108],
  cloud: [262, 100],
}

export const DEVICES: Record<DeviceKind, ComponentType<Place & { label?: string }>> = { phone: Phone, laptop: Laptop, desktop: Desktop, server: Server, browser: Browser, cloud: Cloud }
