import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import BrainHubServer from './BrainHubServer'

describe('BrainHubServer', () => {
  const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
  afterEach(() => {
    if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
    else Reflect.deleteProperty(navigator, 'clipboard')
  })

  it('shows the Mac steps first and switches system', () => {
    render(<BrainHubServer />)
    expect(screen.getByRole('button', { name: 'Mac', pressed: true })).toBeInTheDocument()
    expect(document.body).toHaveTextContent('bootstrap.sh')
    fireEvent.click(screen.getByRole('button', { name: 'Linux' }))
    expect(document.body).toHaveTextContent('./hub-linux-amd64 serve')
    expect(screen.getByRole('link', { name: /Hub releases/ })).toHaveAttribute('href', expect.stringContaining('q=hub-v'))
  })

  it('says plainly that the hub does not run on Windows yet and offers no copy button', () => {
    render(<BrainHubServer />)
    fireEvent.click(screen.getByRole('button', { name: 'Windows' }))
    expect(screen.getByText(/does not run on Windows yet/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Copy' })).toBeNull()
  })

  it('copies the commands, and survives a missing clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    render(<BrainHubServer />)
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('git clone https://github.com/anchoo2kewl/llm-brain'))
    expect(await screen.findByText('Copied')).toBeInTheDocument()
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    fireEvent.click(screen.getByRole('button', { name: /Cop/ }))
  })
})
