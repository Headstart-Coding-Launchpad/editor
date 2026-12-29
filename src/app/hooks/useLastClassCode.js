import { useLayoutEffect, useState } from 'react'
import { openLastClass, writeLastClass } from '../lastClassCode'
import { typedEdit } from '../ownTyping'

const same = (a, b) =>
  a.code === b.code &&
  JSON.stringify(a.arcadeDesign ?? null) === JSON.stringify(b.arcadeDesign ?? null)

/**
 * "Bring back my last code" (src/app/lastClassCode.js). `where` is the child's own class or solo
 * (ownTyping's), null anywhere else; `current()` the work on screen, `saved()` the task's save and
 * `put(work, typed)` puts work on the task. Returns what LastCodeLine shows, `{ back, swap }`, or
 * null: `back` once the last code is on screen and Undo has something to give.
 */
export function useLastClassCode({ where, tasks, taskId, offered, current, saved, put }) {
  const [entries, setEntries] = useState({})
  // A layout effect, so the copy is made before any editor or loader effect can save a task.
  useLayoutEffect(() => {
    setEntries(where?.actorId && where.session != null ? openLastClass(where, tasks) : {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [where?.lessonId, where?.actorId, where?.session])

  const { old, before } = (offered && entries[taskId]) || {}
  if (!old) return null
  const undo = before && !same(before, old) ? before : null
  if (same(current(), old)) return undo && { back: true, swap: () => put(undo, undo.typed) }

  function bringBack() {
    const typed = typedEdit(where, taskId) != null
    if (typed || !undo) {
      // Their own save: the screen may show another task's newer code.
      const { code, arcadeDesign } = (typed && saved()) || current()
      const next = { ...entries, [taskId]: { old, before: { code, arcadeDesign, typed } } }
      setEntries(next)
      writeLastClass(where, next)
    }
    put(old, true)
  }
  return { back: false, swap: bringBack }
}
