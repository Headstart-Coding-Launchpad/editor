// The child's code from before this class, for "Bring back my last code" (useLastClassCode.js).
// localStorage headstart_{lessonId}_lastclass_{anonymousId}: { taskId: { old, before? } }, each
// { code, arcadeDesign? }: `old` is what they had typed when the lesson was opened and is written
// nowhere else, `before` (with `typed`) what "Bring back" replaced.
import { starterCodeOf } from '../modules/moduleContract.js'
import { flattenTasks } from '../shared/taskUtils.js'
import { takeTypedBefore } from './ownTyping.js'
import { loadSavedCode, saveCode } from './studentStorage.js'

export function writeLastClass({ lessonId, actorId }, entries) {
  try {
    saveCode(lessonId, 'lastclass', actorId, entries)
  } catch {
    // Storage full or blocked: kept until the page goes.
  }
}

/**
 * Call as the lesson opens, before any load or save: copies the save of every task the child typed
 * on (not one that is blank or the starter again) to `old`. Returns every task's entry.
 */
export function openLastClass(where, tasks) {
  const { lessonId, actorId } = where
  try {
    const entries = loadSavedCode(lessonId, 'lastclass', actorId) ?? {}
    const typed = takeTypedBefore(where)
    for (const task of flattenTasks(tasks).filter(({ id }) => typed.includes(String(id)))) {
      const { code, arcadeDesign } = loadSavedCode(lessonId, task.id, actorId) ?? {}
      if (!code?.trim() || code === starterCodeOf(task)) continue
      entries[task.id] = { ...entries[task.id], old: { code, arcadeDesign } }
      writeLastClass(where, entries)
    }
    return entries
  } catch {
    return {} // Storage blocked: nothing to offer.
  }
}
