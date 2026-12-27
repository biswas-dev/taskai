import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import BrainHub from './BrainHub'

let pathname = '/brain-hub'
vi.mock('react-router-dom', () => ({
  Link: ({ to, children, ...props }: { to: string; children: React.ReactNode; [key: string]: unknown }) => (
    <a href={to} {...props}>{children}</a>
  ),
  useLocation: () => ({ pathname }),
}))

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: () => Promise.resolve({}) }))
})
afterEach(() => {
  vi.unstubAllGlobals()
  pathname = '/brain-hub'
})

describe('BrainHub', () => {
  it('says Brain Hub is MIT open source and TaskAI is proprietary', () => {
    render(<BrainHub />)
    expect(screen.getByRole('link', { name: 'Open Brain Hub' })).toHaveAttribute('href', 'https://hub.taskai.cc/')
    expect(screen.getByText(/open source under the MIT license/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'MIT license' })).toHaveAttribute('href', 'https://github.com/anchoo2kewl/llm-brain/blob/main/LICENSE')
    expect(screen.getByText('TaskAI is a proprietary service. It is not open source.')).toBeInTheDocument()
    // The diagram says "private network"; the page must not say that any source code is private.
    expect(screen.queryByText(/private (repo|repository|code|source)/i)).toBeNull()
  })

  it('links to the guide and explains the limits on forks and project messages', () => {
    render(<BrainHub />)
    const guide = screen.getByRole('region', { name: 'Feature guide' })
    expect(screen.getByRole('link', { name: 'read the feature guide' })).toHaveAttribute('href', '#features')
    expect(guide.id).toBe('features')
    expect(within(guide).getByText('Fork Conversation')).toBeInTheDocument()
    expect(guide).toHaveTextContent('All active project members can read it')
    expect(guide).toHaveTextContent('The encrypted Hub vault is separate from TaskAI')
  })

  it('has the downloads and the features', () => {
    render(<BrainHub />)
    expect(screen.getByRole('heading', { level: 2, name: 'Download the apps' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Download for Windows' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Download for Android' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Download for iPhone and iPad' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: /^Encrypted sync through TaskAI$/ })).toBeInTheDocument()
  })

  it('has one h1, then the download, server, story, diagram, tiles, connect and license sections in order', () => {
    render(<BrainHub />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const h2s = screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)
    expect(h2s).toEqual([
      'Download the apps',
      'Run the hub yourself',
      'How it works',
      'Watch the data move',
      'One brain, five superpowers',
      'Feature guide',
      'Connect Brain Hub to TaskAI',
      'License',
    ])
  })

  it('shows five platform cards with a hidden icon and a text label, linked to the stable paths', () => {
    render(<BrainHub />)
    const cards = within(screen.getByRole('region', { name: 'Download the apps' })).getAllByRole('listitem')
    expect(cards).toHaveLength(5)
    const expected: [string, string][] = [['macOS', 'mac'], ['Windows', 'windows'], ['Linux', 'linux'], ['Android', 'android'], ['iPhone and iPad', 'ios']]
    expected.forEach(([system, platform], i) => {
      expect(cards[i]).toHaveTextContent(system)
      expect(cards[i].querySelector('svg[aria-hidden="true"]')).not.toBeNull()
      expect(within(cards[i]).getByRole('link', { name: `Download for ${system}` })).toHaveAttribute('href', `/api/brain-hub/latest/${platform}`)
    })
    expect(screen.getByText('Signed. Android asks you to allow installs from this source.')).toBeInTheDocument()
    expect(screen.getByText('Sideload. A free Apple ID signature lasts 7 days.')).toBeInTheDocument()
  })

  it('shows the version badge from the release call', async () => {
    vi.resetModules()
    const Fresh = (await import('./BrainHub')).default
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({ tag: 'client-v0.1.32', version: '0.1.32', assets: [] }) }))
    render(<Fresh />)
    await waitFor(() => expect(screen.getByText('Version 0.1.32')).toBeInTheDocument())
  })

  it('keeps the three short connect steps, and the encrypted sync is no longer marked in progress', () => {
    render(<BrainHub />)
    const steps = within(screen.getByRole('region', { name: 'Connect Brain Hub to TaskAI' })).getAllByRole('listitem')
    expect(steps).toHaveLength(3)
    expect(screen.getByText('In TaskAI, open Settings and make an API key.')).toBeInTheDocument()
    expect(screen.getByText('hub memory key set')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/in progress/i)
  })

  it('tells the story with pictures: a hero scene, four storyboard steps and five tiles', () => {
    const { container } = render(<BrainHub />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Your agents live on your computers. Your phone is just a window.')
    expect(container.querySelector('.bh-hero-art svg[aria-hidden="true"]')).not.toBeNull()
    const how = within(screen.getByRole('region', { name: 'How it works' }))
    expect(how.getAllByRole('listitem')).toHaveLength(4)
    expect(how.getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual([
      'Ask from your phone, laptop or browser',
      'The hub runs the agent on your machine',
      'Agents share memory, skills and rules',
      'Move a session to another machine',
    ])
    const tiles = within(screen.getByRole('region', { name: 'One brain, five superpowers' }))
    expect(tiles.getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual([
      'Terminals on many machines', 'Shared memory', 'Shared skills', 'Strict rules', 'Encrypted sync through TaskAI',
    ])
    ;['Tasks in TaskAI', 'Activity tracker and insights', 'Desktop and phone apps'].forEach(t => expect(tiles.getByText(t)).toBeInTheDocument())
  })

  it('shows its own top bar on the public page only', () => {
    const { unmount } = render(<BrainHub />)
    expect(screen.getByRole('navigation')).toBeInTheDocument()
    unmount()
    pathname = '/app/brain-hub'
    render(<BrainHub />)
    expect(screen.queryByRole('navigation')).toBeNull()
  })
})
