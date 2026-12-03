import { useEffect, useState } from 'react'

const BRAIN_HUB_REPO = 'https://github.com/anchoo2kewl/llm-brain'
const RELEASES = `${BRAIN_HUB_REPO}/releases`
// TaskAI's API reads GitHub at most every 10 minutes, so visitors never call GitHub themselves.
const RELEASE_API = `${import.meta.env.VITE_API_URL || ''}/api/brain-hub/release`

interface BrainHubRelease {
  tag: string
  version: string
  assets: { name: string; url: string }[]
}

type Match = (name: string) => boolean

// Asset names carry the version (docs/desktop-app.md in llm-brain), so the newest client-v release is read at run time.
const downloads: { system: string; primary: Match; others: { label: string; match: Match }[] }[] = [
  { system: 'macOS', primary: n => n.startsWith('BrainHub-mac-') && n.endsWith('.zip'), others: [] },
  { system: 'Windows', primary: n => n.endsWith('_x64-setup.exe'), others: [{ label: '.msi', match: n => n.endsWith('.msi') }] },
  {
    system: 'Linux',
    primary: n => n.endsWith('.AppImage'),
    others: [
      { label: '.deb', match: n => n.endsWith('.deb') },
      { label: '.rpm', match: n => n.endsWith('.rpm') },
    ],
  },
  // Older releases also had a BrainHub-android-<version>-testkey.apk debug build. Do not offer it.
  { system: 'Android', primary: n => n.startsWith('BrainHub-android-') && n.endsWith('.apk') && !n.includes('testkey'), others: [] },
  { system: 'iPhone and iPad', primary: n => n.startsWith('BrainHub-ios-') && n.endsWith('.ipa'), others: [] },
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

  // Until the release loads (or if GitHub does not answer), each button opens the release page.
  const assetUrl = (match: Match) => release?.assets.find(a => match(a.name))?.url ?? RELEASES

  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {downloads.map(d => (
          <div key={d.system} className="flex flex-col gap-2">
            <a
              href={assetUrl(d.primary)}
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
                    <a className={linkClass} href={assetUrl(o.match)} rel="noopener noreferrer">{o.label}</a>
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
