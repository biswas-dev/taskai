import { DEVICES, SIZE } from './brainHubDevices'
import type { DeviceKind } from './brainHubDevices'

// A small device for a legend: its own svg, hidden from screen readers.
export default function DeviceIcon({ kind, height = 22 }: { kind: DeviceKind; height?: number }) {
  const [w, h] = SIZE[kind]
  const Shape = DEVICES[kind]
  return (
    <svg viewBox={`-3 -3 ${w + 14} ${h + 14}`} height={height} width={((w + 14) / (h + 14)) * height} aria-hidden="true" focusable="false" className="bh-mini">
      <Shape detail={false} label="" />
    </svg>
  )
}
