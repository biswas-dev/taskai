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
    expect(screen.getByRole('link', { name: 'Download DMG' })).toHaveAttribute('href', expect.stringContaining('/api/brain-hub/latest/hub-mac-dmg-v1'))
    expect(document.body).toHaveTextContent('shasum -a 256 -c -')
    expect(document.body).not.toHaveTextContent('bootstrap.sh')
    fireEvent.click(screen.getByRole('button', { name: 'Linux' }))
    expect(document.body).toHaveTextContent('./hub serve')
    expect(document.body).toHaveTextContent('systemctl --user enable --now hub')
    expect(document.body).toHaveTextContent('curl -fL -o hub.part https://taskai.cc/api/brain-hub/latest/hub-linux-amd64')
    expect(screen.getByRole('link', { name: /Download/ })).toHaveAttribute('href', expect.stringContaining('/api/brain-hub/latest/hub-linux-amd64'))
  })

  it('shows the Windows steps, a copy button and the download link', () => {
    render(<BrainHubServer />)
    fireEvent.click(screen.getByRole('button', { name: 'Windows' }))
    expect(document.body).toHaveTextContent('Invoke-WebRequest https://taskai.cc/api/brain-hub/latest/hub-windows -OutFile hub.part -UseBasicParsing -ErrorAction Stop')
    expect(document.body).toHaveTextContent('.\\hub.exe serve')
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Download/ })).toHaveAttribute('href', expect.stringContaining('/api/brain-hub/latest/hub-windows'))
  })

  it('copies the Linux server step and the service setup separately', () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    render(<BrainHubServer />)
    fireEvent.click(screen.getByRole('button', { name: 'Linux' }))
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
    expect(writeText).toHaveBeenLastCalledWith(expect.not.stringContaining('systemctl'))
    fireEvent.click(screen.getByRole('button', { name: 'Copy service setup' }))
    expect(writeText).toHaveBeenLastCalledWith(expect.not.stringContaining('./hub serve'))
    expect(writeText).toHaveBeenLastCalledWith(expect.stringContaining('systemctl --user enable --now hub'))
  })

  it('copies the commands, and survives a missing clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    render(<BrainHubServer />)
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('https://taskai.cc/api/brain-hub/latest/hub-mac-dmg-v1'))
    expect(await screen.findByText('Copied')).toBeInTheDocument()
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    fireEvent.click(screen.getByRole('button', { name: /Cop/ }))
  })
})
