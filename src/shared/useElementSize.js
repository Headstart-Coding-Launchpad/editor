import { useCallback, useRef, useState } from 'react'

// Tracks an element's content-box size via ResizeObserver. Unlike `useIsMobile`
// (viewport width only, see useIsMobile.js), this measures the element itself —
// needed for layout decisions inside a split pane or modal, whose width has no
// fixed relationship to the browser viewport. A callback ref, not a mount-only effect: a
// parent can swap in a new node without a remount (TaskSlideTransition keys its panel).
export function useElementSize() {
  const [size, setSize] = useState({ width: 0, height: 0 })
  const observerRef = useRef(null)

  const ref = useCallback((node) => {
    observerRef.current?.disconnect()
    if (!node) return
    const obs = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }))
    })
    obs.observe(node)
    observerRef.current = obs
  }, [])

  return [ref, size]
}
