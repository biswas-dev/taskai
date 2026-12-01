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
  it('links each system to its asset in the release from the TaskAI API (not GitHub)', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(release) })
    vi.stubGlobal('fetch', fetchMock)
    render(<BrainHubDownloads />)
    await waitFor(() => expect(screen.getByText(/Version 0\.1\.17\./)).toBeInTheDocument())
    expect(fetchMock.mock.calls[0][0]).toBe('/api/brain-hub/release')
    expect(screen.getByRole('link', { name: 'Download for macOS' })).toHaveAttribute('href', 'https://example.test/BrainHub-mac-0.1.17.zip')
    expect(screen.getByRole('link', { name: 'Download for Windows' })).toHaveAttribute('href', 'https://example.test/Brain.Hub_0.1.17_x64-setup.exe')
    expect(screen.getByRole('link', { name: 'Download for Linux' })).toHaveAttribute('href', 'https://example.test/Brain.Hub_0.1.17_amd64.AppImage')
    expect(screen.getByRole('link', { name: '.msi' })).toHaveAttribute('href', 'https://example.test/Brain.Hub_0.1.17_x64_en-US.msi')
    expect(screen.getByRole('link', { name: '.deb' })).toHaveAttribute('href', 'https://example.test/Brain.Hub_0.1.17_amd64.deb')
    expect(screen.getByRole('link', { name: '.rpm' })).toHaveAttribute('href', 'https://example.test/Brain.Hub-0.1.17-1.x86_64.rpm')
    // The testkey build comes first in the list, so this also checks that the matcher skips it.
    expect(screen.getByRole('link', { name: 'Download for Android' })).toHaveAttribute('href', 'https://example.test/BrainHub-android-0.1.17.apk')
    expect(screen.getByRole('link', { name: 'Download for iPhone and iPad' })).toHaveAttribute('href', 'https://example.test/BrainHub-ios-0.1.17-unsigned.ipa')
  })

  it('never offers the testkey APK, even when it is the only APK', async () => {
    const onlyTestkey = { ...release, assets: release.assets.filter(a => a.name !== 'BrainHub-android-0.1.17.apk') }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(onlyTestkey) }))
    render(<BrainHubDownloads />)
    await waitFor(() => expect(screen.getByText(/Version 0\.1\.17\./)).toBeInTheDocument())
    expect(screen.getByRole('link', { name: 'Download for Android' })).toHaveAttribute('href', 'https://github.com/anchoo2kewl/llm-brain/releases')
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
    vi.unstubAllEnvs()
  })

  it('calls the API once for many mounts', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(release) })
    vi.stubGlobal('fetch', fetchMock)
    render(<><BrainHubDownloads /><BrainHubDownloads /></>)
    await waitFor(() => expect(screen.getAllByText(/Version 0\.1\.17\./)).toHaveLength(2))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('falls back to the release page when GitHub does not answer', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    render(<BrainHubDownloads />)
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('could not be found'))
    for (const system of ['macOS', 'Android', 'iPhone and iPad']) {
      expect(screen.getByRole('link', { name: `Download for ${system}` })).toHaveAttribute('href', 'https://github.com/anchoo2kewl/llm-brain/releases')
    }
  })

  it('shows the fallback on a non-OK answer, then tries again on the next mount', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 403, json: () => Promise.resolve({}) })
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(release) })
    vi.stubGlobal('fetch', fetchMock)
    const first = render(<BrainHubDownloads />)
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('could not be found'))
    first.unmount()
    render(<BrainHubDownloads />)
    await waitFor(() => expect(screen.getByRole('link', { name: 'Download for macOS' })).toHaveAttribute('href', 'https://example.test/BrainHub-mac-0.1.17.zip'))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('falls back when the answer has no assets list', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({ error: 'x' }) }))
    render(<BrainHubDownloads />)
    await waitFor(() => expect(screen.getByRole('status')).toBeInTheDocument())
    expect(screen.getByRole('link', { name: 'Download for Linux' })).toHaveAttribute('href', 'https://github.com/anchoo2kewl/llm-brain/releases')
  })

})
