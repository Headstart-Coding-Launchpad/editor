import { useLayoutEffect, useState } from 'react'
import { keptBefore, openLastClass, writeLastClass } from '../lastClassCode'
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
export function useLastClassCode({ where, lesson, taskId, offered, current, saved, put }) {
  const [entries, setEntries] = useState({})
  // A layout effect, so the copy is made before any editor or loader effect can save a task.
  useLayoutEffect(() => {
    setEntries(where?.actorId && where.session != null ? openLastClass(where, lesson) : {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [where?.lessonId, where?.actorId, where?.session])

  const { old, before } = (offered && entries[taskId]) || {}
  if (!old) return null
  const undo = before && before.session === where.session && !same(before, old) ? before : null
  if (same(current(), old)) return undo && { back: true, swap: () => put(undo, undo.typed) }

  function bringBack() {
    const typed = typedEdit(where, taskId) != null
    let next = entries
    if (typed || !undo) {
      // Their own save: the screen may show another task's newer code.
      const { code, arcadeDesign } = (typed && saved()) || current()
      const replaced = { code, arcadeDesign, typed, session: where.session }
      next = { ...entries, [taskId]: { old, before: replaced } }
      setEntries(next)
      writeLastClass(where, next)
    }
    // No swap unless what it replaces stayed stored; full storage can also drop it as `old` saves.
    if (!keptBefore(where, taskId)) return
    put(old, true)
    if (!keptBefore(where, taskId)) put(next[taskId].before, next[taskId].before.typed)
  }
  return { back: false, swap: bringBack }
}
