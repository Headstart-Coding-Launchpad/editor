import { useEffect, useRef } from 'react'

// "Clicked in" for the tutor's tile (sketch OK'd 17 Dec 2026): records in the activity state, as
// `keysOn`, whether the student's key presses reach this task's practice area, that is whether the
// focus is on an element marked `data-keyboard-practice` inside `panelRef`, the window has it and
// the tab is showing. Written only when it differs from the state; classifyChange makes it a
// discrete change, so every tutor card sees it watched or not (a click, not a keystroke). Off for
// the tutor (`enabled`) and once the task is `finished` (the card shows no label then).
//
// It never outlives the page: hiding the tab, closing the page (pagehide) and leaving the task
// (the practice area unmounts) write `keysOn: false` once. A student who has done nothing gets no
// write: with no stored value and nothing focused, the first check leaves the state alone, so the
// card still says Not started.

export function keysOnNow(panel) {
  if (!panel || typeof document === 'undefined') return false
  if (document.visibilityState === 'hidden') return false
  const active = document.activeElement
  return (
    !!active &&
    document.hasFocus() &&
    panel.contains(active) &&
    !!active.closest?.('[data-keyboard-practice]')
  )
}

const nothingFocused = () => !document.activeElement || document.activeElement === document.body

export function useKeysOn(panelRef, { enabled, finished = false, state, onChange }) {
  const active = !!enabled && !finished
  const keysOn = state?.keysOn
  const stateRef = useRef(keysOn)
  stateRef.current = keysOn
  const latestStateRef = useRef(state)
  latestStateRef.current = state
  const activeRef = useRef(active)
  activeRef.current = active
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  // Re-run when the stored value changes too: a reset or Play again that drops `keysOn` gets
  // the current one back.
  useEffect(() => {
    if (!active) return undefined
    let timer = null
    const check = (first = false) => {
      timer = null
      const on = keysOnNow(panelRef.current)
      if (on === stateRef.current) return
      if (first && !on && stateRef.current === undefined && nothingFocused()) return
      stateRef.current = on
      onChangeRef.current?.((prev) => ({ ...(prev ?? { v: 1 }), keysOn: on }))
    }
    // After the focus has settled: a focusout is followed by the next element's focusin.
    const schedule = () => {
      if (timer === null) timer = window.setTimeout(check, 0)
    }
    // The page is going: no time to wait for the focus to settle.
    const onPageHide = () => {
      if (timer !== null) window.clearTimeout(timer)
      timer = null
      if (stateRef.current !== true) return
      stateRef.current = false
      onChangeRef.current?.((prev) => ({ ...(prev ?? { v: 1 }), keysOn: false }))
    }
    document.addEventListener('focusin', schedule)
    document.addEventListener('focusout', schedule)
    document.addEventListener('visibilitychange', schedule)
    window.addEventListener('focus', schedule)
    window.addEventListener('blur', schedule)
    window.addEventListener('pagehide', onPageHide)
    window.addEventListener('pageshow', schedule)
    timer = window.setTimeout(() => check(true), 0)
    return () => {
      if (timer !== null) window.clearTimeout(timer)
      document.removeEventListener('focusin', schedule)
      document.removeEventListener('focusout', schedule)
      document.removeEventListener('visibilitychange', schedule)
      window.removeEventListener('focus', schedule)
      window.removeEventListener('blur', schedule)
      window.removeEventListener('pagehide', onPageHide)
      window.removeEventListener('pageshow', schedule)
    }
  }, [active, panelRef, keysOn])

  // Leaving the task: the practice area is gone, so the keys no longer reach it. onChange always
  // works on the host's current task, which may already be the next one by now: the write goes
  // only to the state this view last showed, never to another task's.
  useEffect(
    () => () => {
      if (!activeRef.current || stateRef.current !== true) return
      const shown = latestStateRef.current
      stateRef.current = false
      onChangeRef.current?.((prev) =>
        prev === shown && prev?.keysOn === true ? { ...prev, keysOn: false } : prev
      )
    },
    []
  )
}
