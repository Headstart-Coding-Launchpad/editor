// The child's code for each code task as their last class left it, kept because a new class of the
// same lesson opens the starter and saves it over the task's own save.
// localStorage headstart_{lessonId}_lastclass_{anonymousId}: { taskId: entry }, where entry is
// { session: the createdAt of the class that kept it, last?: the kept work, today?: this class's
//   work while `back` (the last work is on screen), opened?: what this class put there itself }.
// Work is workSlot.stored's `{ work, meta }`: code (with Arcade's design), or a web page's files.
import { joinFileContents } from '../modules/moduleContract.js'

const keyFor = ({ lessonId, actorId }) => `headstart_${lessonId}_lastclass_${actorId}`

function readAll(where) {
  try {
    return JSON.parse(localStorage.getItem(keyFor(where))) ?? {}
  } catch {
    return {}
  }
}

export function writeEntry(where, taskId, entry) {
  try {
    localStorage.setItem(keyFor(where), JSON.stringify({ ...readAll(where), [taskId]: entry }))
  } catch {
    // Storage full or blocked: the entry lasts until the page goes.
  }
}

export const sameWork = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** No code of the child's: empty or the plain starter (Arcade's drawings come back by themselves). */
export function isUntouched(stored, starter) {
  const text = Array.isArray(stored.work) ? joinFileContents(stored.work) : stored.work
  return !text.trim() || sameWork(stored.work, starter.work)
}

/**
 * This class's entry for a task, made the first time it is asked for: `saved` (the task's save
 * from before the class) is kept, unless it is not the child's own, when an earlier one stays.
 */
export function keepLastWork(where, taskId, { saved, starter }) {
  const before = readAll(where)[taskId]
  if (before?.session === where.session) return before
  const own = saved && !isUntouched(saved, starter) && !sameWork(saved, before?.opened)
  const last = own ? saved : before?.last
  const entry = { session: where.session, ...(last && { last }) }
  writeEntry(where, taskId, entry)
  return entry
}
