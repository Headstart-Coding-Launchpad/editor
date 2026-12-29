import { useLayoutEffect, useRef, useState } from 'react'
import { changeEntry, openEntry, replaceWork, sameWork, writeEntry } from '../lastClassCode'

/**
 * "Bring back my last code" (src/app/lastClassCode.js) for the class's current Python, Turtle or
 * Arcade task. `task` is null where nothing may be kept (presentation, previews, Code Arrange);
 * `live` is false in a sandbox: kept, but not offered. `read()` reads the task's save, `current()`
 * is the work on screen and `put(stored)` replaces it (through restoreWork).
 * Returns `offer` ({ back, swap } or null) and `replacing(next)`, which restoreWork calls before
 * any work the child did not type takes the screen: what they typed is kept first.
 */
export function useLastClassCode({ where, taskId, task, definition, live, read, current, put }) {
  const { lessonId, actorId, session } = where
  const offered = definition?.workSlot.kind === 'code' && definition.storage.layout === 'record'
  const kept = !!task && session != null && actorId != null && offered
  const key = kept ? [lessonId, actorId, session, taskId, definition.type].join('|') : null
  const [held, setHeld] = useState({ key: null, entry: null })
  const heldRef = useRef(held)

  function saves() {
    const { workSlot } = definition
    const starter = workSlot.starter(task)
    const record = read()
    const saved =
      record?.work == null ? null : workSlot.stored(workSlot.fromStored(record, starter))
    return { saved, starter: workSlot.stored(starter) }
  }
  function hold(entry) {
    heldRef.current = { key, entry }
    setHeld(heldRef.current)
  }
  function update(entry) {
    hold(entry)
    writeEntry(where, taskId, entry)
  }

  // A layout effect, so the copy is made before any editor or loader effect can save the task.
  useLayoutEffect(() => {
    if (heldRef.current.key !== key) hold(key && openEntry(where, taskId, saves()))
  })

  function replacing(next) {
    const { key: heldKey, entry } = heldRef.current
    if (!entry || heldKey !== key) return
    const changed = replaceWork(entry, { ...saves(), next })
    if (changed !== entry) update(changed)
  }

  function swap() {
    const { last, today, back } = heldRef.current.entry
    const shown = { ...current(), given: true }
    put(back ? today : last) // replacing() keeps what they typed first
    const { entry } = heldRef.current
    const typed = back || (entry.today && !entry.today.given)
    update(changeEntry(entry, { back: !back, ...(!typed && { today: shown }) }))
  }

  const { entry } = held
  const other = live && held.key === key && (entry?.back ? entry.today : entry?.last)
  const offer = other && !sameWork(current(), other) ? { back: !!entry.back, swap } : null
  return { offer, replacing }
}
