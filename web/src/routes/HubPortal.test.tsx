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
  getMyHubs: vi.fn(), getProjects: vi.fn(), getProjectHubs: vi.fn().mockResolvedValue([]), getHubActivity: vi.fn().mockResolvedValue([]),
} }))

it('retries the directory, switches project scope and signs out', async () => {
  vi.mocked(api.getProjects).mockRejectedValueOnce(new Error()).mockResolvedValueOnce([
    { id: 1, name: 'One' }, { id: 2, name: 'Two', shared_with_team: true, team_id: 9 },
  ])
  render(<MemoryRouter initialEntries={['/?project=']}><HubPortal /></MemoryRouter>)
  fireEvent.click(await screen.findByText('Try again'))
  const select = await screen.findByLabelText('Project')
  expect(select).toHaveValue('')
  fireEvent.change(select, { target: { value: '1' } })
  expect(api.getProjectHubs).toHaveBeenCalledWith(1, 0)
  fireEvent.change(select, { target: { value: '2' } })
  expect(api.getProjectHubs).toHaveBeenLastCalledWith(2, 9)
  expect(screen.getByText(/Open shared lessons/)).toHaveAttribute('href', '/app/projects/2?tab=wiki')
  fireEvent.click(screen.getByText('Sign out'))
  expect(logout).toHaveBeenCalledOnce()
})

it('offers project setup for a new account', async () => {
  vi.mocked(api.getProjects).mockResolvedValueOnce([])
  render(<MemoryRouter initialEntries={['/?project=']}><HubPortal /></MemoryRouter>)
  expect(await screen.findByText(/Create a TaskAI project/)).toHaveAttribute('href', '/app')
})

it('starts on my Hubs, groups projects and follows a project link', async () => {
  const now = Math.floor(Date.now() / 1000)
  vi.mocked(api.getMyHubs).mockResolvedValueOnce([
    { name: 'Desk', last_seen: now, online: true, project: 'One', project_id: 1 },
    { name: 'Desk', last_seen: now - 600, online: false, project: 'Two', project_id: 2 },
    { name: 'Laptop', last_seen: now - 601, online: false, project: 'Two', project_id: 2 },
  ])
  vi.mocked(api.getProjects).mockClear().mockResolvedValueOnce([{ id: 1, name: 'One' }, { id: 2, name: 'Two' }])
  render(<MemoryRouter><HubPortal /></MemoryRouter>)
  expect(await screen.findByText('1 of 2 online')).toBeInTheDocument()
  expect(screen.getAllByText('Desk')).toHaveLength(1)
  expect(screen.getByText('· Offline').closest('a')).toHaveAttribute('href', '/?project=2')
  expect(api.getProjects).not.toHaveBeenCalled()
  fireEvent.click(screen.getAllByText('Two')[0])
  expect(await screen.findByLabelText('Project')).toHaveValue('2')
})

it('filters settings and saves the offline preference', async () => {
  vi.mocked(api.getMyHubs).mockResolvedValue([{ name: 'Remote', last_seen: 1, online: false, project: 'One', project_id: 1 }])
  const view = render(<MemoryRouter><HubPortal /></MemoryRouter>)
  await screen.findByText('Remote')
  const dialog = view.container.querySelector('dialog')!
  dialog.showModal = () => { dialog.open = true }
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
  fireEvent.click(screen.getByRole('button', { name: 'Account' }))
  expect(screen.getByText('Manage API keys →')).toHaveAttribute('href', '/app/settings#api-keys')
  fireEvent.change(screen.getByLabelText('Find a setting'), { target: { value: 'offline' } })
  expect(screen.queryByLabelText('Theme')).toBeNull()
  fireEvent.change(screen.getByLabelText('Offline Hubs'), { target: { value: 'Hide' } })
  expect(screen.queryByText('Remote')).toBeNull()
  view.unmount()
  render(<MemoryRouter><HubPortal /></MemoryRouter>)
  expect(await screen.findByText(/All Hubs are offline/)).toBeInTheDocument()
  localStorage.clear()
})

it('keeps manual refresh manual and shows a dated snapshot only on network failure', async () => {
  localStorage.setItem('brain-hub-view-v1', JSON.stringify({ refresh: 'Manual', layout: 'invalid' }))
  vi.mocked(api.getMyHubs).mockReset().mockResolvedValueOnce([
    { name: 'Studio', last_seen: 1, online: true, project: 'One', project_id: 1 },
  ]).mockRejectedValueOnce(new TypeError('network')).mockRejectedValueOnce(new Error('denied'))
  render(<MemoryRouter><HubPortal /></MemoryRouter>)
  await screen.findByText('1 of 1 online')
  fireEvent(document, new Event('visibilitychange'))
  expect(api.getMyHubs).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByText('Refresh'))
  await screen.findByText(/Connection lost/)
  expect(screen.getByText('Studio')).toBeInTheDocument()
  fireEvent.click(screen.getByText('Refresh'))
  await screen.findByText(/Could not load/)
  expect(screen.queryByText('Studio')).toBeNull()
  localStorage.clear()
})

it('shows a private Hub with no project and no project link', async () => {
  vi.mocked(api.getMyHubs).mockResolvedValueOnce([
    { name: 'Home', last_seen: 1, online: true, project: '', project_id: 0 },
  ])
  render(<MemoryRouter><HubPortal /></MemoryRouter>)
  expect(await screen.findByText('Home')).toBeInTheDocument()
  expect(screen.getByText(/No project required/)).toBeInTheDocument()
  expect(screen.getByRole('article').querySelector('a')).toBeNull()
})
