import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Company from './Company'
import { api } from '../lib/api'

describe('Company page', () => {
  afterEach(() => vi.restoreAllMocks())

  it('shows that every member belongs to every company project', async () => {
    vi.spyOn(api, 'getCompany').mockResolvedValue({
      name: 'AIAgentLens', domain: 'aiagentlens.com',
      members: [
        { id: 1, name: 'Anshuman Biswas', email: 'anshuman@aiagentlens.com', avatar_url: 'https://hub.aiagentlens.com/avatars/a.png', role: 'admin', via_sso: true, status: 'active' },
        { id: 2, name: 'Nakul', email: 'nakul@aiagentlens.com', role: 'member', via_sso: true, status: 'not_signed_in' },
      ],
      projects: [{ id: 12, name: 'Engineering' }, { id: 31, name: 'General' }],
    })
    render(<MemoryRouter><Company /></MemoryRouter>)
    expect(await screen.findByText(/All AIAgentLens members are members of all AIAgentLens projects/)).toBeInTheDocument()
    expect(screen.getByText('Not signed in yet')).toBeInTheDocument()
    expect(screen.getByText('Members (2)')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Engineering' })).toHaveAttribute('href', '/app/projects/12')
    expect(screen.getByText('N')).toBeInTheDocument() // initials when there is no picture
  })

  it('tells people outside the company that the page is not for them', async () => {
    vi.spyOn(api, 'getCompany').mockResolvedValue(null)
    render(<MemoryRouter><Company /></MemoryRouter>)
    expect(await screen.findByText('This page is for members of the company only.')).toBeInTheDocument()
  })

  it('shows a retry, not a membership denial, when loading fails', async () => {
    const spy = vi.spyOn(api, 'getCompany').mockRejectedValueOnce(new Error('Server error (500)'))
      .mockResolvedValueOnce({ name: 'AIAgentLens', domain: 'aiagentlens.com', members: [], projects: [] })
    render(<MemoryRouter><Company /></MemoryRouter>)
    expect(await screen.findByText('The company could not be loaded.')).toBeInTheDocument()
    expect(screen.queryByText('This page is for members of the company only.')).not.toBeInTheDocument()
    screen.getByRole('button', { name: 'Try again' }).click()
    expect(await screen.findByText('AIAgentLens')).toBeInTheDocument()
    expect(spy).toHaveBeenCalledTimes(2)
  })
})
