import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import SiteNav from './SiteNav'

const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><SiteNav /></MemoryRouter>)
const labels = () => Array.from(screen.getByRole('navigation', { name: 'Main' }).querySelectorAll('a')).map(a => a.textContent)

describe('SiteNav', () => {
  it('has the same menu on the landing page and on Brain Hub', () => {
    const { unmount } = at('/')
    const landing = labels()
    unmount()
    at('/brain-hub')
    expect(labels()).toEqual(landing)
    expect(landing).toEqual(['TaskAI', 'Memories', 'Features', 'AI agents', 'Integrations', 'Brain Hub', 'Blog', 'Docs', 'Sign in', 'Get started free'])
  })

  it('section links stay on the page at "/" and go to "/" from another page', () => {
    const { unmount } = at('/')
    expect(screen.getByRole('link', { name: 'Features' })).toHaveAttribute('href', '#features')
    unmount()
    at('/brain-hub')
    expect(screen.getByRole('link', { name: 'Features' })).toHaveAttribute('href', '/#features')
  })

  it('marks Brain Hub as current with a trailing slash, and not on a path that only ends the same', () => {
    const { unmount } = at('/brain-hub/')
    expect(screen.getByRole('link', { name: 'Brain Hub' })).toHaveAttribute('aria-current', 'page')
    unmount()
    at('/other/brain-hub')
    expect(screen.getByRole('link', { name: 'Brain Hub' })).not.toHaveAttribute('aria-current')
  })

  it('marks Brain Hub as the current page only on its page', () => {
    const { unmount } = at('/brain-hub')
    expect(screen.getByRole('link', { name: 'Brain Hub' })).toHaveAttribute('aria-current', 'page')
    unmount()
    at('/')
    expect(screen.getByRole('link', { name: 'Brain Hub' })).not.toHaveAttribute('aria-current')
  })
})
