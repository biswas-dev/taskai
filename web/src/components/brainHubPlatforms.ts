import type { IconName } from './BrainHubIcons'

export interface Platform {
  system: string
  platform: string // the last part of the stable link
  icon: IconName
  hint: string // the file type of the main button
  note?: string
  others: { label: string; platform: string }[]
}

export const PLATFORMS: Platform[] = [
  { system: 'macOS', platform: 'mac', icon: 'apple', hint: '.zip', others: [] },
  { system: 'Windows', platform: 'windows', icon: 'windows', hint: '.exe', others: [{ label: '.msi', platform: 'windows-msi' }] },
  {
    system: 'Linux',
    platform: 'linux',
    icon: 'linux',
    hint: 'AppImage',
    others: [
      { label: '.deb', platform: 'linux-deb' },
      { label: '.rpm', platform: 'linux-rpm' },
    ],
  },
  { system: 'Android', platform: 'android', icon: 'android', hint: '.apk', note: 'Signed. Android asks you to allow installs from this source.', others: [] },
  { system: 'iPhone and iPad', platform: 'ios', icon: 'apple', hint: '.ipa', note: 'Sideload. A free Apple ID signature lasts 7 days.', others: [] },
]
