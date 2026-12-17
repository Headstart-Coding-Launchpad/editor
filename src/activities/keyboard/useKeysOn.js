import { useEffect, useRef } from 'react'

// "Clicked in" for the tutor's tile (sketch OK'd 17 Dec 2026): records in the activity state, as
// `keysOn`, whether the student's key presses reach this task's practice area, that is whether the
// focus is on an element marked `data-keyboard-practice` inside `panelRef` and the window has it.
// Written only when it differs from the state; classifyChange makes it a discrete change, so every
// tutor card sees it watched or not (a click, not a keystroke). Off for the tutor (`enabled`).

export function keysOnNow(panel) {
  if (!panel || typeof document === 'undefined') return false
  const active = document.activeElement
  return (
    !!active &&
    document.hasFocus() &&
    panel.contains(active) &&
    !!active.closest?.('[data-keyboard-practice]')
  )
}

export function useKeysOn(panelRef, { enabled, keysOn, onChange }) {
  const stateRef = useRef(keysOn)
  stateRef.current = keysOn
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  // Re-run when the stored value changes too: a reset or Play again that drops `keysOn` gets
  // the current one back.
  useEffect(() => {
    if (!enabled) return undefined
    let timer = null
    const check = () => {
      timer = null
      const on = keysOnNow(panelRef.current)
      if (on === stateRef.current) return
      stateRef.current = on
      onChangeRef.current?.((prev) => ({ ...(prev ?? { v: 1 }), keysOn: on }))
    }
    // After the focus has settled: a focusout is followed by the next element's focusin.
    const schedule = () => {
      if (timer === null) timer = window.setTimeout(check, 0)
    }
    document.addEventListener('focusin', schedule)
    document.addEventListener('focusout', schedule)
    window.addEventListener('focus', schedule)
    window.addEventListener('blur', schedule)
    schedule()
    return () => {
      if (timer !== null) window.clearTimeout(timer)
      document.removeEventListener('focusin', schedule)
      document.removeEventListener('focusout', schedule)
      window.removeEventListener('focus', schedule)
      window.removeEventListener('blur', schedule)
    }
  }, [enabled, panelRef, keysOn])
}
