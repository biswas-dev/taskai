import { useEffect, useState } from 'react'

export const BRAIN_HUB_REPO = 'https://github.com/anchoo2kewl/llm-brain'
export const RELEASES = `${BRAIN_HUB_REPO}/releases`
// Each button opens a stable TaskAI link that redirects to the newest file of one platform. The server picks the file by
// its name (api/internal/api/brain_hub_release.go), so a change of build file names needs no change here.
export const LATEST = `${import.meta.env.VITE_API_URL || ''}/api/brain-hub/latest`
// TaskAI's API reads GitHub at most every 10 minutes, so visitors never call GitHub themselves. This call only gives the version.
const RELEASE_API = `${import.meta.env.VITE_API_URL || ''}/api/brain-hub/release`

interface BrainHubRelease {
  tag: string
  version: string
  assets: { name: string; url: string }[]
}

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

export function useBrainHubRelease(): { release: BrainHubRelease | undefined; failed: boolean } {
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

  return { release, failed }
}
