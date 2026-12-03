import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, render } from '@testing-library/react'
import BrainHubHeroArt from './BrainHubHeroArt'
import BrainHubStoryboard from './BrainHubStoryboard'

afterEach(() => { vi.unstubAllGlobals() })

describe('BrainHubHeroArt', () => {
  it('draws a phone, three machines and the cloud, with moving packets', () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    const { container } = render(<BrainHubHeroArt />)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelectorAll('.bh-phone')).toHaveLength(1)
    expect(container.querySelectorAll('.bh-laptop, .bh-desktop, .bh-server-box')).toHaveLength(3)
    expect(container.querySelectorAll('.bh-cloud')).toHaveLength(1)
    expect(container.querySelectorAll('animateMotion').length).toBeGreaterThanOrEqual(6)
    expect(container.querySelector('figcaption')).toHaveTextContent('TaskAI cloud')
  })

  it('shows the resting picture, with no moving parts, for reduced motion', () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    const { container } = render(<BrainHubHeroArt />)
    expect(container.querySelectorAll('animateMotion')).toHaveLength(0)
    expect(container.querySelectorAll('.bh-glyph')).toHaveLength(3) // the stickers still show, at rest
  })
})

describe('BrainHubStoryboard', () => {
  it('shows every step at once when the browser has no IntersectionObserver', () => {
    const { container } = render(<BrainHubStoryboard />)
    const cards = Array.from(container.querySelectorAll('li.bh-card'))
    expect(cards).toHaveLength(4)
    cards.forEach(c => expect(c).toHaveAttribute('data-armed', 'false'))
  })

  describe('with IntersectionObserver', () => {
    const observers: { cb: IntersectionObserverCallback; el: Element | null; disconnect: ReturnType<typeof vi.fn> }[] = []
    const stub = (reduce: boolean) => {
      observers.length = 0
      vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: reduce, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
      vi.stubGlobal('IntersectionObserver', class {
        el: Element | null = null
        disconnect = vi.fn()
        constructor(public cb: IntersectionObserverCallback) { observers.push(this as never) }
        observe(el: Element) { this.el = el }
      })
    }

    it('hides a step until it scrolls into view, then plays it and stops watching', () => {
      stub(false)
      const { container } = render(<BrainHubStoryboard />)
      const cards = Array.from(container.querySelectorAll('li.bh-card'))
      expect(cards.map(c => c.getAttribute('data-seen'))).toEqual(['false', 'false', 'false', 'false'])
      expect(container.querySelectorAll('animateMotion')).toHaveLength(0)
      act(() => { observers[2].cb([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver) })
      expect(cards[2]).toHaveAttribute('data-seen', 'true')
      expect(cards[0]).toHaveAttribute('data-seen', 'false')
      expect(cards[2].querySelectorAll('animateMotion').length).toBeGreaterThan(0)
      expect(observers[2].disconnect).toHaveBeenCalled()
    })

    it('disconnects every observer on unmount', () => {
      stub(false)
      const { unmount } = render(<BrainHubStoryboard />)
      unmount()
      expect(observers).toHaveLength(4)
      observers.forEach(o => expect(o.disconnect).toHaveBeenCalled())
    })

    it('does not hide or animate anything for reduced motion', () => {
      stub(true)
      const { container } = render(<BrainHubStoryboard />)
      expect(observers).toHaveLength(0)
      Array.from(container.querySelectorAll('li.bh-card')).forEach(c => {
        expect(c).toHaveAttribute('data-armed', 'false')
        expect(c).toHaveAttribute('data-seen', 'true')
      })
      expect(container.querySelectorAll('animateMotion')).toHaveLength(0)
    })
  })
})
