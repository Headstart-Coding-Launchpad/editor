import { useState } from 'react'

// Whether the device has touch input at all, whatever the viewport width (unlike useIsMobile).
// Drives touch line wrapping; the on-screen key row uses the stricter useShowTouchKeys.
export function useIsTouchDevice() {
  const [touch] = useState(
    () =>
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || (window.navigator?.maxTouchPoints ?? 0) > 0)
  )
  return touch
}
