import { useLayoutEffect, useRef, useState } from 'react'
import { isUntouched, keepLastWork, sameWork, writeEntry } from '../lastClassCode'

// The task's own save as stored work, or null. A web page's files are read one by one.
function readSavedWork({ storage, workSlot }, starterValue, read) {
  const starter = workSlot.stored(starterValue)
  if (storage.layout !== 'perFile') {
    const saved = read()
    return saved?.work == null ? null : workSlot.stored(workSlot.fromStored(saved, starterValue))
  }
  const saved = starter.work.map((file) => read(file.name)?.work)
  if (saved.every((content) => content == null)) return null
  const work = starter.work.map((file, i) => ({ ...file, content: saved[i] ?? file.content }))
  return { ...starter, work }
}

/**
 * "Bring back my last code" (src/app/lastClassCode.js) for the class's current code task (Python,
 * Turtle, Arcade, web page). `task` is null where nothing may be kept (presentation, previews,
 * Code Arrange); `live` is false in a tutor sandbox: kept, but not offered. `read(filename?)`
 * reads the task's save, `current()` is the work on screen and `put(stored)` replaces it.
 * Returns `offer` ({ back, swap } or null), and for the loader and what replaces the work:
 * `opened({ borrowed })` and `replaced()`.
 */
export function useLastClassCode({ where, taskId, task, definition, live, read, current, put }) {
  const { lessonId, actorId, session } = where
  const kept = !!task && session != null && actorId != null && definition?.workSlot.kind === 'code'
  const key = kept ? [lessonId, actorId, session, taskId, definition.type].join('|') : null
  const [held, setHeld] = useState({ key: null, entry: null })
  const heldRef = useRef(held)

  const starterValue = () => definition.workSlot.starter(task)
  const starter = () => definition.workSlot.stored(starterValue())
  const saved = () => readSavedWork(definition, starterValue(), read)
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
    if (heldRef.current.key === key) return
    hold(key && keepLastWork(where, taskId, { saved: saved(), starter: starter() }))
  })

  // This class put work on the task itself (not the child): never kept as the child's code.
  function replaced() {
    const { entry } = heldRef.current
    if (live && entry) update({ ...entry, back: false, opened: current() })
  }
  // The task loaded. Its own save coming back changes nothing.
  function opened({ borrowed }) {
    const { entry } = heldRef.current
    if (!live || !entry || sameWork(current(), saved())) return
    if (!borrowed) replaced()
    else if (entry.back) update({ ...entry, back: false })
  }

  function swap() {
    const { entry } = heldRef.current
    const { last, today, back } = entry
    const now = current()
    // The plain starter (or no code) never takes the place of a copy of the child's.
    const lastNow = isUntouched(now, starter()) ? last : now
    const todayNow = today && sameWork(now, starter()) ? today : now
    if (back) update({ ...entry, back: false, last: lastNow, today: undefined })
    else update({ ...entry, back: true, today: todayNow })
    put(back ? today : last)
  }

  const { entry } = held
  const other = live && held.key === key && (entry?.back ? entry.today : entry?.last)
  const now = other ? current() : null
  const offer = now && !sameWork(now, other) ? { back: !!entry.back, swap } : null
  return { offer, opened, replaced }
}
