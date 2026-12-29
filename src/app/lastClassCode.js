// What the child typed on each code task, kept because a new class of the same lesson opens the
// starter and saves it over the task's own save.
// localStorage headstart_{lessonId}_lastclass_{anonymousId}: { taskId: entry }, where entry is
// { session: the class's createdAt, last?: the code their last class left, today?: this class's,
//   back: `last` is on screen, older: versions that lost those places (newest first),
//   given: hashes of what the class itself put on the task }.
// Work is workSlot.stored's `{ work, meta }`: the code, with Arcade's design. Only the task's own
// save is ever kept (never the screen), and only when it is not one of `given`. `today` also has
// `earlier` (from a class before) or `given` (nothing typed yet: only for the button's Undo).
import { stableHash } from '../shared/textUtils.js'

const MAX_OLDER = 5
const MAX_GIVEN = 40

const keyFor = ({ lessonId, actorId }) => `headstart_${lessonId}_lastclass_${actorId}`

function readAll(where) {
  try {
    return JSON.parse(localStorage.getItem(keyFor(where))) ?? {}
  } catch {
    return {}
  }
}

export function writeEntry(where, taskId, entry) {
  for (const next of [entry, { ...entry, older: [] }]) {
    try {
      localStorage.setItem(keyFor(where), JSON.stringify({ ...readAll(where), [taskId]: next }))
      return
    } catch {
      // Storage full: once more without the older versions, else kept until the page goes.
    }
  }
}

/** Runs a save of the child's work; when storage is full, the copies kept here give way to it. */
export function saveFirst(where, save) {
  try {
    save()
  } catch (error) {
    const entries = Object.entries(readAll(where))
    if (!entries.length) throw error
    localStorage.removeItem(keyFor(where))
    try {
      save()
    } finally {
      for (const [taskId, entry] of entries) writeEntry(where, taskId, { ...entry, older: [] })
    }
  }
}

const textOf = ({ work, meta }) => JSON.stringify([work, meta])
export const sameWork = (a, b) => !!a && !!b && textOf(a) === textOf(b)
const isGiven = (entry, text) => !!entry.given?.includes(stableHash(text))
const notTyped = (entry, { work }, starter) =>
  !work.trim() || work === starter.work || isGiven(entry, work)

/** The one way the copies change: a version that loses its place goes to `older`. */
export function changeEntry(entry, changes) {
  const next = { ...entry, ...changes }
  const older = [entry.today, entry.last, ...(entry.older ?? [])].filter(
    (kept) => kept && !kept.given && !sameWork(kept, next.last) && !sameWork(kept, next.today)
  )
  return { ...next, older: older.slice(0, MAX_OLDER) }
}

// The task's save, when it is the child's (a drawing on given code is), takes its place.
function keepSaved(entry, saved, starter) {
  if (!saved || isGiven(entry, textOf(saved))) return entry
  if (notTyped(entry, saved, starter) && !saved.meta.arcadeDesign) return entry
  if (sameWork(saved, entry.last) || sameWork(saved, entry.today)) return entry
  return changeEntry(entry, { [entry.back ? 'last' : 'today']: saved })
}

/** The entry once `next`, which the child did not type, has taken the place of their work. */
export function replaceWork(entry, { saved, starter, next }) {
  if (sameWork(saved, next)) return entry // their own save, coming back
  const kept = { ...keepSaved(entry, saved, starter), back: false }
  const theirs = [kept.last, kept.today].some((copy) => copy?.work === next.work && !copy.given)
  if (theirs && next.work !== starter.work) return kept
  const hashes = [stableHash(next.work), stableHash(textOf(next)), ...(kept.given ?? [])]
  return { ...kept, given: [...new Set(hashes)].slice(0, MAX_GIVEN) }
}

/** This class's entry for a task. The first time, what the last class typed becomes `last`. */
export function openEntry(where, taskId, { saved, starter }) {
  const before = readAll(where)[taskId] ?? {}
  if (before.session === where.session) return before
  const held = keepSaved(before, saved, starter)
  const { today, back } = held
  const changes = { session: where.session, back: false, today: undefined }
  // It ended on `last`: that stays the one offered, with the other a tap away (Undo).
  if (today && !today.given && (back || today.earlier)) changes.today = { ...today, earlier: true }
  else if (today && !today.given && !notTyped(held, today, starter)) changes.last = today
  const entry = changeEntry(held, changes)
  writeEntry(where, taskId, entry)
  return entry
}
