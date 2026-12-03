import { useEffect, useState } from 'react'

const BRAIN_HUB_REPO = 'https://github.com/anchoo2kewl/llm-brain'
const RELEASES = `${BRAIN_HUB_REPO}/releases`
// TaskAI's API reads GitHub at most every 10 minutes, so visitors never call GitHub themselves. This call only gives the version.
const RELEASE_API = `${import.meta.env.VITE_API_URL || ''}/api/brain-hub/release`

interface BrainHubRelease {
  tag: string
  version: string
  assets: { name: string; url: string }[]
}

// Each button opens a stable TaskAI link that redirects to the newest file of one platform. The server picks the file by
// its name (api/internal/api/brain_hub_release.go), so a change of build file names needs no change here.
const LATEST = `${import.meta.env.VITE_API_URL || ''}/api/brain-hub/latest`

const downloads: { system: string; platform: string; others: { label: string; platform: string }[] }[] = [
  { system: 'macOS', platform: 'mac', others: [] },
  { system: 'Windows', platform: 'windows', others: [{ label: '.msi', platform: 'windows-msi' }] },
  {
    system: 'Linux',
    platform: 'linux',
    others: [
      { label: '.deb', platform: 'linux-deb' },
      { label: '.rpm', platform: 'linux-rpm' },
    ],
  },
  { system: 'Android', platform: 'android', others: [] },
  { system: 'iPhone and iPad', platform: 'ios', others: [] },
]

const linkClass = 'text-primary-400 hover:text-primary-300 underline underline-offset-2'

// One call per page load, shared by every mount.
let latestRelease: Promise<BrainHubRelease> | undefined
function loadLatestRelease(): Promise<BrainHubRelease> {
  if (!latestRelease) {
    const pending = fetch(RELEASE_API)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`release lookup ${r.status}`))))
      .then((data: BrainHubRelease) => (Array.isArray(data?.assets) ? data : Promise.reject(new Error('bad release'))))
    latestRelease = pending
    pending.catch(() => {
      if (latestRelease === pending) latestRelease = undefined // a failed call is tried again on the next mount
    })
  }
  return latestRelease
}

export default function BrainHubDownloads() {
  const [release, setRelease] = useState<BrainHubRelease | undefined>()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    loadLatestRelease()
      .then(latest => {
        if (live) setRelease(latest)
      })
      .catch(() => {
        if (live) setFailed(true)
      })
    return () => {
      live = false
    }
  }, [])

  const latestUrl = (platform: string) => `${LATEST}/${platform}`

  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {downloads.map(d => (
          <div key={d.system} className="flex flex-col gap-2">
            <a
              href={latestUrl(d.platform)}
              className="inline-flex items-center justify-center px-4 py-3 text-sm font-medium text-white bg-primary-500 hover:bg-primary-600 rounded-md transition-colors"
              rel="noopener noreferrer"
            >
              Download for {d.system}
            </a>
            {d.others.length > 0 && (
              <p className="text-xs text-dark-text-tertiary text-center">
                Also:{' '}
                {d.others.map((o, i) => (
                  <span key={o.label}>
                    {i > 0 && ', '}
                    <a className={linkClass} href={latestUrl(o.platform)} rel="noopener noreferrer">{o.label}</a>
                  </span>
                ))}
              </p>
            )}
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs text-dark-text-tertiary" aria-live="polite">
        {release && `Version ${release.version}. `}
        {failed && (
          <span role="status">
            The latest version could not be found. The buttons open the <a className={linkClass} href={RELEASES}>release page</a>.{' '}
          </span>
        )}
        The desktop builds are not signed. macOS and Windows can show a warning at the first start. Read the{' '}
        <a className={linkClass} href={`${BRAIN_HUB_REPO}/blob/main/docs/desktop-app.md`} target="_blank" rel="noopener noreferrer">desktop install notes</a>.{' '}
        The Android app is signed. Android asks you to permit installs from this source. The iPhone and iPad file is not signed:
        install it with a sideload tool that signs it with your own Apple ID. With a free Apple ID, the signature ends after 7 days. Read the{' '}
        <a className={linkClass} href={`${BRAIN_HUB_REPO}/blob/main/docs/mobile-app.md`} target="_blank" rel="noopener noreferrer">phone install notes</a>.
      </p>
    </div>
  )
}
