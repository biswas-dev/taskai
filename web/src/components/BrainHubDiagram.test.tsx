import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BrainHubDiagram from './BrainHubDiagram'

const tabNames = ['Server and client', 'Terminals on many machines', 'Shared memory', 'Shared skills', 'Strict rules', 'TaskAI sync']
const currentStep = () => document.querySelector('li[aria-current="step"]')

beforeEach(() => {
  // Fake timers run the animation frames too, so a test moves time by hand.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('BrainHubDiagram', () => {
  it('shows the six topic tabs and the first topic', () => {
    render(<BrainHubDiagram />)
    const group = screen.getByRole('group', { name: 'Choose an idea' })
    expect(Array.from(group.querySelectorAll('button')).map(b => b.textContent)).toEqual(tabNames)
    expect(screen.getByRole('button', { name: 'Server and client' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('heading', { level: 3, name: 'Who does what' })).toBeInTheDocument()
    expect(currentStep()).toBeNull()
  })

  it('Play starts the first step, and the steps follow one after the other', () => {
    render(<BrainHubDiagram />)
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(currentStep()).toHaveTextContent('You type a prompt on the iPhone')
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(1400) })
    expect(currentStep()).toHaveTextContent('The app sends the keys over your private network')
    // A step with a line shows a packet that moves.
    act(() => { vi.advanceTimersByTime(100) })
    expect(screen.getByTestId('packet')).toHaveTextContent('keys')
  })

  it('Stop ends the run and clears the packet', () => {
    render(<BrainHubDiagram />)
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    act(() => { vi.advanceTimersByTime(1500) })
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(screen.queryByTestId('packet')).toBeNull()
    const before = currentStep()?.textContent
    act(() => { vi.advanceTimersByTime(10000) })
    expect(currentStep()?.textContent).toBe(before)
  })

  it('Step shows one step at a time', () => {
    render(<BrainHubDiagram />)
    fireEvent.click(screen.getByRole('button', { name: 'Step 1' }))
    expect(currentStep()).toHaveTextContent('You type a prompt on the iPhone')
    act(() => { vi.advanceTimersByTime(3000) })
    expect(currentStep()).toHaveTextContent('You type a prompt on the iPhone')
    fireEvent.click(screen.getByRole('button', { name: 'Next step' }))
    expect(currentStep()).toHaveTextContent('The app sends the keys')
  })

  it('a tab changes the topic and its steps', () => {
    render(<BrainHubDiagram />)
    fireEvent.click(screen.getByRole('button', { name: 'Shared memory' }))
    expect(screen.getByRole('heading', { level: 3, name: 'Shared memory' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Shared memory' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Server and client' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText(/An agent on the laptop hub learns a lesson/)).toBeInTheDocument()
  })

  it('a tapped box shows its side: server for a hub, client for an app', () => {
    render(<BrainHubDiagram />)
    fireEvent.click(screen.getByRole('button', { name: 'Hub on a Mac you leave on, server' }))
    expect(screen.getByText('Server side')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Hub on a Mac you leave on' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'iPhone app, client' }))
    expect(screen.getByText('Client side')).toBeInTheDocument()
    expect(screen.getByText(/It runs nothing for the agents/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'TaskAI, sync' }))
    expect(screen.getAllByText('Sync store')).toHaveLength(2) // the band name and the side label
  })

  it('a box is operable with the keyboard', async () => {
    vi.useRealTimers()
    const user = userEvent.setup()
    render(<BrainHubDiagram />)
    screen.getByRole('button', { name: 'Android app, client' }).focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('heading', { level: 3, name: 'Android app' })).toBeInTheDocument()
    screen.getByRole('button', { name: 'Browser, client' }).focus()
    await user.keyboard(' ')
    expect(screen.getByRole('heading', { level: 3, name: 'Browser' })).toBeInTheDocument()
  })

  it('the tabs are operable with the keyboard', async () => {
    vi.useRealTimers()
    const user = userEvent.setup()
    render(<BrainHubDiagram />)
    // Tab moves through the six tabs in order, Enter and Space pick one.
    await user.tab()
    expect(screen.getByRole('button', { name: 'Server and client' })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Terminals on many machines' })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('heading', { level: 3, name: 'Terminals on many machines' })).toBeInTheDocument()
    await user.tab()
    await user.keyboard(' ')
    expect(screen.getByRole('button', { name: 'Shared memory' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('the live lines toggle turns the line motion on and off', () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false }))
    const { container } = render(<BrainHubDiagram />)
    const toggle = screen.getByRole('button', { name: 'Live traffic lines' })
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(container.querySelector('svg')).toHaveClass('bh-live')
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(container.querySelector('svg')).not.toHaveClass('bh-live')
  })

  it('respects prefers-reduced-motion: the line motion starts off', () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }))
    const { container } = render(<BrainHubDiagram />)
    expect(screen.getByRole('button', { name: 'Live traffic lines' })).toHaveAttribute('aria-pressed', 'false')
    expect(container.querySelector('svg')).not.toHaveClass('bh-live')
  })

  it('stops the animation frame when it unmounts', () => {
    const cancel = vi.spyOn(globalThis, 'cancelAnimationFrame')
    const { unmount } = render(<BrainHubDiagram />)
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    act(() => { vi.advanceTimersByTime(1500) })
    unmount()
    expect(cancel).toHaveBeenCalled()
  })
})
