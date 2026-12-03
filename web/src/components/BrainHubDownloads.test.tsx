import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'

// The release is cached per page load, so each test loads a fresh module.
let BrainHubDownloads: (typeof import('./BrainHubDownloads'))['default']
beforeEach(async () => {
  vi.resetModules()
  BrainHubDownloads = (await import('./BrainHubDownloads')).default
})

const asset = (name: string) => ({ name, url: `https://example.test/${name}` })
const release = {
  tag: 'client-v0.1.17',
  version: '0.1.17',
  assets: ['BrainHub-mac-0.1.17.zip', 'Brain.Hub_0.1.17_x64-setup.exe', 'Brain.Hub_0.1.17_x64_en-US.msi', 'Brain.Hub_0.1.17_amd64.AppImage', 'Brain.Hub_0.1.17_amd64.deb', 'Brain.Hub-0.1.17-1.x86_64.rpm', 'BrainHub-android-0.1.17-testkey.apk', 'BrainHub-android-0.1.17.apk', 'BrainHub-ios-0.1.17-unsigned.ipa'].map(asset),
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('BrainHubDownloads', () => {
  it('links each system to its stable TaskAI path, with no name matching in the browser', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(release) })
    vi.stubGlobal('fetch', fetchMock)
    render(<BrainHubDownloads />)
    const stable = (platform: string) => `/api/brain-hub/latest/${platform}`
    // The links are right at once, before the release call answers.
    expect(screen.getByRole('link', { name: 'Download for macOS' })).toHaveAttribute('href', stable('mac'))
    expect(screen.getByRole('link', { name: 'Download for Windows' })).toHaveAttribute('href', stable('windows'))
    expect(screen.getByRole('link', { name: 'Download for Linux' })).toHaveAttribute('href', stable('linux'))
    expect(screen.getByRole('link', { name: '.msi' })).toHaveAttribute('href', stable('windows-msi'))
    expect(screen.getByRole('link', { name: '.deb' })).toHaveAttribute('href', stable('linux-deb'))
    expect(screen.getByRole('link', { name: '.rpm' })).toHaveAttribute('href', stable('linux-rpm'))
    expect(screen.getByRole('link', { name: 'Download for Android' })).toHaveAttribute('href', stable('android'))
    expect(screen.getByRole('link', { name: 'Download for iPhone and iPad' })).toHaveAttribute('href', stable('ios'))
    // The release call only gives the version line, and the links do not change.
    await waitFor(() => expect(screen.getByText(/Version 0\.1\.17\./)).toBeInTheDocument())
    expect(fetchMock.mock.calls[0][0]).toBe('/api/brain-hub/release')
    expect(screen.getByRole('link', { name: 'Download for macOS' })).toHaveAttribute('href', stable('mac'))
  })

  it('links the desktop and the phone install notes', () => {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => {})))
    render(<BrainHubDownloads />)
    expect(screen.getByRole('link', { name: 'desktop install notes' })).toHaveAttribute('href', 'https://github.com/anchoo2kewl/llm-brain/blob/main/docs/desktop-app.md')
    expect(screen.getByRole('link', { name: 'phone install notes' })).toHaveAttribute('href', 'https://github.com/anchoo2kewl/llm-brain/blob/main/docs/mobile-app.md')
  })

  it('uses the VITE_API_URL base when it is set', async () => {
    vi.stubEnv('VITE_API_URL', 'http://localhost:8081')
    vi.resetModules()
    const Fresh = (await import('./BrainHubDownloads')).default
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(release) })
    vi.stubGlobal('fetch', fetchMock)
    render(<Fresh />)
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('http://localhost:8081/api/brain-hub/release'))
    expect(screen.getByRole('link', { name: 'Download for macOS' })).toHaveAttribute('href', 'http://localhost:8081/api/brain-hub/latest/mac')
    vi.unstubAllEnvs()
  })

  it('calls the API once for many mounts', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(release) })
    vi.stubGlobal('fetch', fetchMock)
    render(<><BrainHubDownloads /><BrainHubDownloads /></>)
    await waitFor(() => expect(screen.getAllByText(/Version 0\.1\.17\./)).toHaveLength(2))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('shows the failed-load note when the release call fails, and the links stay stable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    render(<BrainHubDownloads />)
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('could not be found'))
    expect(screen.getByRole('link', { name: 'release page' })).toHaveAttribute('href', 'https://github.com/anchoo2kewl/llm-brain/releases')
    for (const [system, platform] of [['macOS', 'mac'], ['Android', 'android'], ['iPhone and iPad', 'ios']]) {
      expect(screen.getByRole('link', { name: `Download for ${system}` })).toHaveAttribute('href', `/api/brain-hub/latest/${platform}`)
    }
  })

  it('shows the note on a non-OK answer, then tries again on the next mount', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 403, json: () => Promise.resolve({}) })
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(release) })
    vi.stubGlobal('fetch', fetchMock)
    const first = render(<BrainHubDownloads />)
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('could not be found'))
    first.unmount()
    render(<BrainHubDownloads />)
    await waitFor(() => expect(screen.getByText(/Version 0\.1\.17\./)).toBeInTheDocument())
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('shows the note when the answer has no assets list', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({ error: 'x' }) }))
    render(<BrainHubDownloads />)
    await waitFor(() => expect(screen.getByRole('status')).toBeInTheDocument())
  })

  it('hides the version line when the page shows it elsewhere', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(release) })
    vi.stubGlobal('fetch', fetchMock)
    render(<BrainHubDownloads showVersion={false} />)
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await Promise.resolve()
    expect(screen.queryByText(/Version 0\.1\.17/)).toBeNull()
  })

  it('has a card with an icon and a file type for each system', () => {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => {})))
    const { container } = render(<BrainHubDownloads />)
    expect(container.querySelectorAll('li')).toHaveLength(5)
    expect(container.querySelectorAll('li svg[aria-hidden="true"]').length).toBeGreaterThanOrEqual(10)
    for (const hint of ['.zip', '.exe', 'AppImage', '.apk', '.ipa']) expect(screen.getByText(hint)).toBeInTheDocument()
  })

  it('shows only an icon on each download button, with the name for screen readers', () => {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => {})))
    const { container } = render(<BrainHubDownloads />)
    for (const system of ['macOS', 'Windows', 'Linux', 'Android', 'iPhone and iPad']) {
      const link = screen.getByRole('link', { name: `Download for ${system}` })
      expect(link.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
      expect(link.querySelector('.sr-only')).toHaveTextContent(`Download for ${system}`)
      expect(link).toHaveAttribute('title', `Download for ${system}`)
    }
    expect(Array.from(container.querySelectorAll('li > a')).map(a => a.textContent)).toEqual(Array.from(container.querySelectorAll('li > a')).map(a => a.querySelector('.sr-only')?.textContent))
    expect(screen.queryByText('Also:')).toBeNull()
  })
})
