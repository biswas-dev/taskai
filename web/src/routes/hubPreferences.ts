export const controls = [
  { key: 'layout', label: 'Layout', help: 'Choose cards or a compact list.', options: ['Cards', 'Compact'] },
  { key: 'order', label: 'Sort by', help: 'Show recent check-ins first or sort by Hub name.', options: ['Recent', 'Name'] },
  { key: 'time', label: 'Time zone', help: 'Show check-ins in local time or UTC.', options: ['Local', 'UTC'] },
  { key: 'offline', label: 'Offline Hubs', help: 'A Hub appears offline after five minutes without a check-in.', options: ['Show', 'Hide'] },
  { key: 'refresh', label: 'Auto-refresh', help: 'My Hubs refreshes only while this tab is visible.', options: ['30', '60', '300', 'Manual'] },
] as const
export type Preferences = Record<typeof controls[number]['key'], string>
