import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { api } from '../lib/api'
import ProjectHubs from './ProjectHubs'

vi.mock('../lib/api', () => ({ api: { getProjectHubs: vi.fn() } }))

describe('Project Hubs', () => {
  it('uses the linked team and clears the list when access fails', async () => {
    vi.mocked(api.getProjectHubs).mockResolvedValueOnce([{ member: 'Sam', name: 'Mini', last_seen: 100 }]).mockRejectedValueOnce(new Error())
    render(<MemoryRouter><ProjectHubs project={{ id: 7, team_id: 8, shared_with_team: true }} /></MemoryRouter>)
    expect(await screen.findByText('Mini')).toBeInTheDocument()
    expect(api.getProjectHubs).toHaveBeenCalledWith(7, 8)
    fireEvent.click(screen.getByText('Refresh'))
    expect(await screen.findByText(/Could not load/)).toBeInTheDocument()
    expect(screen.queryByText('Sam')).toBeNull()
  })
  it('requests the private audience for a private project', async () => {
    vi.mocked(api.getProjectHubs).mockResolvedValueOnce([])
    render(<MemoryRouter><ProjectHubs project={{ id: 7, team_id: 8, shared_with_team: false }} /></MemoryRouter>)
    expect(await screen.findByText('No recent check-ins.')).toBeInTheDocument()
    expect(api.getProjectHubs).toHaveBeenCalledWith(7, 0)
  })
})
