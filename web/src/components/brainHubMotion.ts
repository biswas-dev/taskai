import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'
const canMatch = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function'

// True when the visitor asks for less motion. The art then shows its resting state.
export function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(() => canMatch() && window.matchMedia(QUERY).matches === true)
  useEffect(() => {
    if (!canMatch()) return
    const query = window.matchMedia(QUERY)
    if (typeof query.addEventListener !== 'function') return
    const change = () => setReduce(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])
  return reduce
}

// seen turns true once, when the element scrolls into view. armed says that the page may hide the element
// until then. Without IntersectionObserver (old browsers, jsdom) or with reduced motion, nothing is hidden.
export function useInView<T extends Element>(threshold = 0.3): { ref: RefObject<T>; seen: boolean; armed: boolean } {
  const ref = useRef<T>(null)
  const reduce = useReducedMotion()
  const armed = !reduce && typeof IntersectionObserver !== 'undefined'
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!armed || !el) {
      setSeen(true)
      return
    }
    const watcher = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) {
        setSeen(true)
        watcher.disconnect()
      }
    }, { threshold })
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [armed, threshold])
  return { ref, seen, armed }
}
