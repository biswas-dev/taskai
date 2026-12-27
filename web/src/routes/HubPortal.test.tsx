import { expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { api } from '../lib/api'
import HubPortal from './HubPortal'

const logout = vi.hoisted(() => vi.fn())
vi.mock('../state/AuthContext', () => {
  return { useAuth: () => ({ user: { email: 'test@example.org' }, logout }) }
})
vi.mock('../lib/api', () => ({ api: {
  getProjects: vi.fn(), getProjectHubs: vi.fn().mockResolvedValue([]), getHubActivity: vi.fn().mockResolvedValue([]),
} }))

it('retries the directory, switches project scope and signs out', async () => {
  vi.mocked(api.getProjects).mockRejectedValueOnce(new Error()).mockResolvedValueOnce([
    { id: 1, name: 'One' }, { id: 2, name: 'Two', shared_with_team: true, team_id: 9 },
  ])
  render(<MemoryRouter><HubPortal /></MemoryRouter>)
  fireEvent.click(await screen.findByText('Try again'))
  const select = await screen.findByLabelText('Project')
  expect(api.getProjectHubs).toHaveBeenCalledWith(1, 0)
  fireEvent.change(select, { target: { value: '2' } })
  expect(api.getProjectHubs).toHaveBeenLastCalledWith(2, 9)
  expect(screen.getByText(/Open shared lessons/)).toHaveAttribute('href', '/app/projects/2?tab=wiki')
  fireEvent.click(screen.getByText('Sign out'))
  expect(logout).toHaveBeenCalledOnce()
})

it('offers project setup for a new account', async () => {
  vi.mocked(api.getProjects).mockResolvedValueOnce([])
  render(<MemoryRouter><HubPortal /></MemoryRouter>)
  expect(await screen.findByText(/Create a project/)).toHaveAttribute('href', '/app')
})
