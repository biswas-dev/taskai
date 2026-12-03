import Icon from './BrainHubIcons'
import { BRAIN_HUB_REPO, LATEST, RELEASES, useBrainHubRelease } from './brainHubRelease'
import { PLATFORMS } from './brainHubPlatforms'

const linkClass = 'text-primary-400 hover:text-primary-300 underline underline-offset-2 rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500'
const ring = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500'

const latestUrl = (platform: string) => `${LATEST}/${platform}`

const NOTES: Record<string, string> = {
  mac: 'Not signed. macOS can show a warning at the first start.',
  windows: 'Not signed. Windows can show a warning at the first start.',
  linux: 'Pick the file type that fits your system.',
}

// showVersion: the Brain Hub page shows the version in its hero instead.
export default function BrainHubDownloads({ showVersion = true }: { showVersion?: boolean }) {
  const { release, failed } = useBrainHubRelease()

  return (
    <div>
      <ul className={`grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4`}>
        {PLATFORMS.map(d => (
          <li
            key={d.system}
            className={`group flex flex-col rounded-2xl border border-dark-border-medium bg-dark-bg-primary transition duration-200 hover:-translate-y-0.5 hover:border-primary-500/60 hover:shadow-linear motion-reduce:transition-none motion-reduce:hover:translate-y-0 p-4 sm:p-5`}
          >
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-500/15 text-primary-400 ring-1 ring-inset ring-primary-500/25">
                <Icon name={d.icon} className="h-6 w-6" />
              </span>
              <div className="min-w-0">
                <div className="font-semibold leading-tight">{d.system}</div>
                <div className="mt-0.5 text-xs font-mono text-dark-text-tertiary">{d.hint}</div>
              </div>
            </div>
            <p className="mt-3 mb-3 flex-1 text-xs leading-relaxed text-dark-text-tertiary">{d.note ?? NOTES[d.platform]}</p>
            {d.others.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-dark-text-tertiary">
                <span>Also:</span>
                {d.others.map(o => (
                  <a
                    key={o.label}
                    href={latestUrl(o.platform)}
                    rel="noopener noreferrer"
                    className={`inline-flex min-h-[44px] items-center rounded-full border border-dark-border-strong px-3 font-mono text-dark-text-secondary transition-colors hover:border-primary-500 hover:text-dark-text-primary sm:min-h-[32px] ${ring}`}
                  >
                    {o.label}
                  </a>
                ))}
              </div>
            )}
            <a
              href={latestUrl(d.platform)}
              rel="noopener noreferrer"
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-700 ${ring}`}
            >
              <Icon name="download" className="h-4 w-4" />
              <span>Download<span className="sr-only"> for {d.system}</span></span>
            </a>
          </li>
        ))}
      </ul>

      {showVersion && release && <p className="mt-4 text-xs text-dark-text-tertiary" aria-live="polite">Version {release.version}.</p>}
      {failed && (
        <p role="status" className="mt-4 text-sm text-dark-text-secondary">
          The latest version could not be found. The buttons open the <a className={linkClass} href={RELEASES}>release page</a>.
        </p>
      )}

      <details className="group/notes mt-4 rounded-xl border border-dark-border-subtle bg-dark-bg-secondary/60">
        <summary className={`flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-4 text-sm font-medium text-dark-text-secondary hover:text-dark-text-primary ${ring} [&::-webkit-details-marker]:hidden`}>
          Install notes
          <Icon name="chevron" className="h-4 w-4 transition-transform group-open/notes:rotate-180 motion-reduce:transition-none" />
        </summary>
        <div className="space-y-2 px-4 pb-4 text-sm leading-relaxed text-dark-text-tertiary">
          <p>
            The desktop builds are not signed. macOS and Windows can show a warning at the first start. Read the{' '}
            <a className={linkClass} href={`${BRAIN_HUB_REPO}/blob/main/docs/desktop-app.md`} target="_blank" rel="noopener noreferrer">desktop install notes</a>.
          </p>
          <p>
            The Android app is signed. Android asks you to permit installs from this source. The iPhone and iPad file is not signed:
            install it with a sideload tool that signs it with your own Apple ID. With a free Apple ID, the signature ends after 7 days. Read the{' '}
            <a className={linkClass} href={`${BRAIN_HUB_REPO}/blob/main/docs/mobile-app.md`} target="_blank" rel="noopener noreferrer">phone install notes</a>.
          </p>
        </div>
      </details>
    </div>
  )
}
