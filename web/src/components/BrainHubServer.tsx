import { useEffect, useRef, useState } from 'react'
import Icon from './BrainHubIcons'
import type { IconName } from './BrainHubIcons'
import { BRAIN_HUB_REPO, LATEST } from './brainHubRelease'

const ring = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500'
const hubFile = (platform: string) => `${LATEST}/${platform}`

interface Os {
  id: string
  name: string
  icon: IconName
  status: string
  lines: string[]
  after: string
  keep?: string[]
  link?: { href: string; label: string }
}

// The hub runs on Mac, Linux and Windows. Windows has only an x86_64 file (hub-v0.1.27 and later).
const OSES: Os[] = [
  {
    id: 'mac',
    name: 'Mac',
    icon: 'apple',
    status: 'Apple silicon, macOS 14 or later. No Git or compiler required.',
    lines: [
      '(',
      '  set -e',
      '  dir=$(mktemp -d)',
      '  cd "$dir"',
      `  trap 'hdiutil detach "$dir/disk" 2>/dev/null || true; unlink "$dir/Hub.dmg" 2>/dev/null || true; rmdir "$dir/disk" "$dir" 2>/dev/null || true' EXIT`,
      '  curl -fLsS --proto "=https" --proto-redir "=https" https://taskai.cc/api/brain-hub/latest/hub-mac-dmg-v1 -o Hub.dmg',
      '  echo "943d805b318cf8ee815cbef73b4c179591d338b0dbea4b4c1f4bc5f11211dd40  Hub.dmg" | shasum -a 256 -c -',
      '  mkdir disk',
      '  hdiutil attach -readonly -nobrowse -mountpoint "$PWD/disk" Hub.dmg',
      '  "disk/Install Hub Server.app/Contents/MacOS/Install" --install',
      ')',
    ],
    after: 'Open the DMG and run Install Hub Server, or use the commands above for the server only. The installer is ad hoc signed and not notarized. Drag Brain Hub to Applications for the client. On the server Mac, add http://127.0.0.1:8787. On other Macs, use the server’s Tailscale address and port 8787.',
    link: { href: hubFile('hub-mac-dmg-v1'), label: 'Download DMG' },
  },
  {
    id: 'linux',
    name: 'Linux',
    icon: 'linux',
    status: 'One file. The server starts on Linux x86_64.',
    lines: [
      '# run these in your home folder',
      'curl -fL -o hub.part https://taskai.cc/api/brain-hub/latest/hub-linux-amd64 \\',
      '  && chmod +x hub.part && mv hub.part hub',
      '# on an ARM computer, use hub-linux-arm64 instead',
      './hub serve',
    ],
    after: 'Open http://127.0.0.1:8787. To keep it running after you log out, press Ctrl+C to stop the test run, then add a user service. The unit below ran on Linux x86_64.',
    keep: [
      'mkdir -p ~/.config/systemd/user',
      "cat > ~/.config/systemd/user/hub.service <<'EOF'",
      '[Service]',
      'ExecStart=%h/hub serve',
      'Restart=on-failure',
      '[Install]',
      'WantedBy=default.target',
      'EOF',
      'systemctl --user enable --now hub',
      'loginctl enable-linger $USER',
    ],
    link: { href: hubFile('hub-linux-amd64'), label: 'Download' },
  },
  {
    id: 'windows',
    name: 'Windows',
    icon: 'windows',
    status: 'Runs natively, no WSL. One file. Tested on Windows 11 x86_64.',
    lines: [
      '# Windows 10 1809 or newer. Run these in PowerShell, in your home folder.',
      'try {',
      '  Invoke-WebRequest https://taskai.cc/api/brain-hub/latest/hub-windows -OutFile hub.part -UseBasicParsing -ErrorAction Stop',
      '  Move-Item hub.part hub.exe -Force -ErrorAction Stop',
      '  .\\hub.exe serve',
      '} catch { Write-Error $_ }',
    ],
    after: 'Open http://127.0.0.1:8787. Press Ctrl+C to stop it. Terminals use ConPTY. Windows on Arm needs Windows 11, which runs this x86_64 file (not tested).',
    link: { href: hubFile('hub-windows'), label: 'Download' },
  },
]

function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false)
  const timer = useRef<number>()
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const copy = () => {
    // The clipboard is missing on plain http pages and some browsers. The code stays selectable, so a failed copy is silent.
    navigator.clipboard?.writeText(text).then(() => {
      setDone(true)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setDone(false), 1500)
    }, () => undefined)
  }
  return (
    <button
      type="button"
      onClick={copy}
      className={`inline-flex min-h-[44px] items-center rounded-lg border border-dark-border-strong px-3 text-sm text-dark-text-secondary transition-colors hover:border-primary-500 hover:text-dark-text-primary ${ring}`}
    >
      <span aria-live="polite">{done ? 'Copied' : label}</span>
    </button>
  )
}

// The server half of the picture: where it lives, how to run it, and on which systems.
export default function BrainHubServer() {
  const [id, setId] = useState('mac')
  const os = OSES.find(o => o.id === id) ?? OSES[0]
  const code = os.lines.join('\n')

  return (
    <div className="overflow-hidden rounded-3xl border border-dark-border-medium bg-dark-bg-secondary">
      <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="border-b border-dark-border-subtle p-6 sm:p-8 lg:border-b-0 lg:border-r">
          <div className="flex items-center gap-4">
            <span aria-hidden="true" className="flex h-16 w-16 items-center justify-center rounded-2xl" style={{ color: 'var(--bh-server)', background: 'color-mix(in srgb, var(--bh-server) 15%, transparent)' }}>
              <Icon name="server" className="h-9 w-9" />
            </span>
            <div>
              <p className="text-2xl font-semibold sm:text-3xl">The hub is the server</p>
              <p className="mt-1 text-base text-dark-text-secondary">Open source. It runs on your own computer.</p>
            </div>
          </div>

          <div role="group" aria-label="Operating system" className="mt-7 grid grid-cols-3 gap-3">
            {OSES.map(o => (
              <button
                key={o.id}
                type="button"
                aria-pressed={o.id === id}
                onClick={() => setId(o.id)}
                className={`flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-2xl border px-2 py-3 text-base font-medium transition-colors ${ring} ${
                  o.id === id
                    ? 'border-primary-500 bg-primary-500/10 text-dark-text-primary'
                    : 'border-dark-border-medium text-dark-text-secondary hover:border-dark-border-strong'
                }`}
              >
                <Icon name={o.icon} className="h-8 w-8" />
                {o.name}
              </button>
            ))}
          </div>

          <p className="mt-5 flex items-start gap-2 text-base text-dark-text-secondary">
            <span aria-hidden="true" className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400" />
            {os.status}
          </p>

          <ul className="mt-6 space-y-2 text-sm text-dark-text-tertiary">
            <li>Needs Tailscale, so your phones and laptops can reach it.</li>
            <li>Needs one agent CLI logged in: Claude Code, Codex or Gemini.</li>
            <li>The hub has no login. Keep it on a tailnet you control.</li>
          </ul>
        </div>

        <div className="flex flex-col p-6 sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium uppercase tracking-[0.14em] text-dark-text-tertiary">Run it on {os.name}</p>
            <div className="flex items-center gap-2">
              {os.link && (
                <a href={os.link.href} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary-600 px-3 text-sm text-white transition-colors hover:bg-primary-700 ${ring}`}>
                  <Icon name="download" className="h-4 w-4" />
                  {os.link.label}
                </a>
              )}
              <CopyButton key={os.id} text={code} />
            </div>
          </div>
          <pre className="mt-4 flex-1 whitespace-pre-wrap break-all rounded-2xl border border-dark-border-subtle bg-dark-bg-primary p-5 font-mono text-sm leading-7 text-dark-text-primary sm:text-base" tabIndex={0}>
            <code>{code}</code>
          </pre>
          <p className="mt-4 text-base text-dark-text-secondary">{os.after}</p>
          {os.keep && (
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="text-sm font-medium uppercase tracking-[0.14em] text-dark-text-tertiary">Keep it running</p>
              <CopyButton key={`${os.id}-keep`} text={os.keep.join('\n')} label="Copy service setup" />
            </div>
          )}
          {os.keep && (
            <pre className="mt-2 whitespace-pre-wrap break-all rounded-2xl border border-dark-border-subtle bg-dark-bg-primary p-4 font-mono text-sm leading-7 text-dark-text-secondary" tabIndex={0}>
              <code>{os.keep.join('\n')}</code>
            </pre>
          )}
          <p className="mt-3 text-sm text-dark-text-tertiary">
            Code and docs:{' '}
            <a className="text-primary-400 underline underline-offset-2 hover:text-primary-300" href={`${BRAIN_HUB_REPO}/blob/main/docs/getting-started.md`} target="_blank" rel="noopener noreferrer">Getting started on GitHub</a>
          </p>
        </div>
      </div>
    </div>
  )
}
