import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { api } from '../lib/api'
import HubMailbox from './HubMailbox'
import ProjectHubs from './ProjectHubs'

vi.mock('../lib/api', () => ({ api: { createAPIKey: vi.fn(), shareProjectMemory: vi.fn(), getProjectMemories: vi.fn().mockResolvedValue({members:2,memories:[]}), getProjectHubs: vi.fn(), getHubActivity: vi.fn().mockResolvedValue([]), postHubActivity: vi.fn() } }))

describe('Project Hubs', () => {
  it('uses the linked team and clears the list when access fails', async () => {
    vi.mocked(api.getProjectHubs).mockResolvedValueOnce([{ member: 'Sam', name: 'Mini', last_seen: 100 }]).mockRejectedValueOnce(new Error())
    render(<MemoryRouter><ProjectHubs project={{ id: 7, name: "Lessons", team_name: "North", team_id: 8, shared_with_team: true }} /></MemoryRouter>)
    expect(await screen.findByText('North')).toBeInTheDocument()
    expect(await screen.findByText('Share a memory')).toBeInTheDocument()
    expect(await screen.findByText('Mini')).toBeInTheDocument()
    expect(api.getProjectHubs).toHaveBeenCalledWith(7, 8)
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByText(/Could not load/)).toBeInTheDocument()
    expect(screen.queryByText('Sam')).toBeNull()
  })
  it('routes replies to one post and keeps the team notice visible', async () => {
    vi.mocked(api.getProjectHubs).mockResolvedValueOnce([])
    vi.mocked(api.getHubActivity).mockResolvedValueOnce([{id: 9, member: 'Sam', agent: 'abc', body: 'Checking cache', sent: 200, mine: false, to_me: false, reply_to: 0, reply_agent: '', to_hub: ''}])
    vi.mocked(api.postHubActivity).mockResolvedValueOnce({id: 10})
    render(<MemoryRouter><ProjectHubs project={{id: 7, team_id: 8, shared_with_team: true}} /></MemoryRouter>)
    fireEvent.click(await screen.findByText('Reply to #9'))
    expect(screen.getByText(/All active teammates/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Team message'),{target:{value:'Try a clean build'}})
    fireEvent.click(screen.getByText('Post to team'))
    expect(await screen.findByText('Posted #10')).toBeInTheDocument()
    expect(api.postHubActivity).toHaveBeenCalledWith(7,8,{body:'Try a clean build',reply_to:9})
    fireEvent.click(screen.getByText('Inbox'))
    expect(api.getHubActivity).toHaveBeenCalledWith(7,8,'inbox')
  })
  it('blocks ambiguous names and reports rejected messages', async () => {
    vi.mocked(api.getProjectHubs).mockResolvedValueOnce(['Mini','Mini','Laptop'].map(name => ({member:'Sam',name,last_seen:100})))
    vi.mocked(api.postHubActivity).mockRejectedValueOnce(new Error('Server error (409): Conflict'))
    render(<MemoryRouter><ProjectHubs project={{id:7,team_id:8,shared_with_team:true}} /></MemoryRouter>)
    await screen.findByText('No recent messages.')
    expect(screen.getAllByRole('option',{name:'Sam · Mini'})[0]).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Address message to'),{target:{value:'Laptop'}})
    fireEvent.change(screen.getByLabelText('Team message'),{target:{value:'Check build'}})
    fireEvent.click(screen.getByText('Post to team'))
    expect(await screen.findByText(/Message rejected/)).toBeInTheDocument()
    expect(api.postHubActivity).toHaveBeenCalledWith(7,8,{body:'Check build',to_hub:'Laptop'})
    vi.mocked(api.getHubActivity).mockRejectedValueOnce(new Error())
    fireEvent.click(screen.getByText('Inbox'))
    expect(await screen.findByText(/Mailbox unavailable/)).toBeInTheDocument()
  })
  it('blocks delivery when the destination disappears', async () => {
    const {rerender} = render(<HubMailbox id={7} team={8} hubs={[{member:'Sam',name:'Mini',last_seen:1}]} />)
    await screen.findByText('No recent messages.')
    fireEvent.change(screen.getByLabelText('Address message to'),{target:{value:'Mini'}})
    fireEvent.change(screen.getByLabelText('Team message'),{target:{value:'Ready'}})
    rerender(<HubMailbox id={7} team={8} hubs={[]} />)
    expect(screen.getByText('Choose another Hub')).toBeInTheDocument()
    expect(screen.getByText('Post to team')).toBeDisabled()
  })
  it('requests the private audience for a private project', async () => {
    vi.mocked(api.getProjectHubs).mockResolvedValueOnce([])
    render(<MemoryRouter><ProjectHubs project={{ id: 7, team_id: 8, shared_with_team: false }} /></MemoryRouter>)
    expect(await screen.findByText(/No Hubs checked in to this subproject/)).toBeInTheDocument()
    expect(screen.queryByText('Save fix sharing')).toBeNull()
    expect(api.getProjectHubs).toHaveBeenCalledWith(7, 0)
  })
})

it('shares only the entered copy with the selected project and clears it across projects', async () => {
  vi.mocked(api.getProjectMemories).mockResolvedValueOnce({members:2,memories:[]})
  vi.mocked(api.getProjectHubs).mockResolvedValue([])
  const view = render(<MemoryRouter><ProjectHubs project={{id:7,team_id:17,team_name:'One',name:'One'}} /></MemoryRouter>)
  fireEvent.click(await screen.findByText('Share a memory'))
  fireEvent.change(screen.getByLabelText('Memory title'),{target:{value:'Title'}})
  fireEvent.change(screen.getByLabelText('Memory text'),{target:{value:'Copy'}})
  fireEvent.click(screen.getByText('Share in One'))
  expect(api.shareProjectMemory).toHaveBeenCalledWith(17,{title:'Title',body:'Copy'})
  await screen.findByText('Shared a copy in One.')
  view.rerender(<MemoryRouter><ProjectHubs project={{id:8,team_id:18,team_name:'Two',name:'Two'}} /></MemoryRouter>)
  expect(screen.queryByText('Shared a copy in One.')).toBeNull()
  expect(await screen.findByText('Two')).toBeInTheDocument()
})

it('keeps subproject activity available when project memory is restricted', async () => {
  vi.mocked(api.getProjectMemories).mockRejectedValueOnce(Object.assign(new Error('Restricted'), { status: 403 }))
  vi.mocked(api.getProjectHubs).mockResolvedValueOnce([])
  render(<MemoryRouter><ProjectHubs project={{ id: 7, name: 'Garden', team_id: 8 }} /></MemoryRouter>)
  expect(await screen.findByText(/Only project members/)).toBeInTheDocument()
  expect(screen.queryByText('Share a memory')).toBeNull()
  expect(screen.getByText('Subproject activity and mailbox')).toBeInTheDocument()
})
