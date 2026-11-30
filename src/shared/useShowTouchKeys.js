import { useSyncExternalStore } from 'react'

// Show on-screen typing keys when a finger is the main pointer, or once the screen has really been
// touched (a touchscreen laptop). useIsTouchDevice is also true on a mouse PC that reports touch.
let finger = false
let touched = false
const listeners = new Set()
const coarsePointer = () => globalThis.matchMedia?.('(pointer: coarse)')

// Only once every finger is up (pointercancel fires as a pan or pinch starts), and a moment later
// so the tap lands first: a row appearing mid-gesture would move the code under the finger.
function onTouchGestureEnd(event) {
  if (touched || !finger || event.touches.length) return
  setTimeout(() => {
    touched = true
    listeners.forEach((notify) => notify())
  }, 100)
}

// From the first import, so a touch before any editor is on screen still counts.
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (e) => (finger ||= e.pointerType === 'touch'), true)
  window.addEventListener('touchend', onTouchGestureEnd, true)
  window.addEventListener('touchcancel', onTouchGestureEnd, true)
}

// Also follows the main pointer changing (a 2-in-1); addListener is for older Safari.
function subscribe(notify) {
  const query = coarsePointer()
  if (query?.addEventListener) query.addEventListener('change', notify)
  else query?.addListener(notify)
  listeners.add(notify)
  return () => {
    if (query?.removeEventListener) query.removeEventListener('change', notify)
    else query?.removeListener(notify)
    listeners.delete(notify)
  }
}

const showTouchKeys = () => touched || !!coarsePointer()?.matches

export function useShowTouchKeys() {
  return useSyncExternalStore(subscribe, showTouchKeys)
}
