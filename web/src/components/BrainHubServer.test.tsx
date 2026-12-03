import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import BrainHubServer from './BrainHubServer'

describe('BrainHubServer', () => {
  it('shows the Mac steps first and switches system', () => {
    render(<BrainHubServer />)
    expect(screen.getByRole('tab', { name: 'Mac', selected: true })).toBeInTheDocument()
    expect(screen.getByRole('tabpanel')).toHaveTextContent('bootstrap.sh')
    fireEvent.click(screen.getByRole('tab', { name: 'Linux' }))
    expect(screen.getByRole('tabpanel')).toHaveTextContent('./hub-linux-amd64 serve')
    expect(screen.getByRole('link', { name: /Hub releases/ })).toHaveAttribute('href', expect.stringContaining('q=hub-v'))
  })

  it('says plainly that the hub does not run on Windows yet and offers no copy button', () => {
    render(<BrainHubServer />)
    fireEvent.click(screen.getByRole('tab', { name: 'Windows' }))
    expect(screen.getByText(/does not run on Windows yet/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Copy' })).toBeNull()
  })

  it('copies the commands, and survives a missing clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    render(<BrainHubServer />)
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('git clone https://github.com/anchoo2kewl/llm-brain'))
    expect(await screen.findByText('Copied')).toBeInTheDocument()
    Object.assign(navigator, { clipboard: undefined })
    fireEvent.click(screen.getByRole('button', { name: /Cop/ }))
  })
})
