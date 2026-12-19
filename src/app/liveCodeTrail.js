import { loadSavedCode, studentTaskStorageKey } from './studentStorage'

/**
 * What a child has done on each code task (Python, Turtle, Arcade, HTML) of one live class, so the
 * class opens each task with the right code, on this page and after a reload (Ryan, 18 Dec 2026).
 *
 * localStorage `headstart_{lessonId}_codetrail_{anonymousId}`:
 *   session  the class it belongs to (the session's `createdAt`); another class's trail is ignored
 *            and replaced, so a new class opens the starter
 *   at       the task open last; `left`: the tasks moved on from
 *   last     { moduleType: taskId }, the task whose save holds the module's newest code (9 Dec)
 *   open     `at` again once something was really saved to it while open: a reload brings that back
 *   opened   { taskId: record | { files } }, what a task opened with when that is not what its save
 *            holds (none yet, or an earlier class's). Read in place of the save until the task is
 *            really saved, so the save is left alone and an earlier class's code is never shown.
 *   carried  the `opened` tasks whose record is work brought from an earlier lesson: a reload shows
 *            it again, also when it can't be fetched. A starter opened in its place is not listed.
 * Best-effort: without storage it lasts for the page, and a reload opens the starter.
 */
const CODE_TRAIL_TASK = 'codetrail'

export const codeTrailKey = (lessonId, anonymousId) =>
  studentTaskStorageKey(lessonId, CODE_TRAIL_TASK, anonymousId)

// The editor hands text back with \n line ends, whatever the author saved.
const withLineEnds = (_key, value) =>
  typeof value === 'string' ? value.replace(/\r\n?/g, '\n') : value
export const sameContent = (a, b) =>
  JSON.stringify(a, withLineEnds) === JSON.stringify(b, withLineEnds)

const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value)

// `session` left out: the last class's trail, whichever that was.
function readTrail(key, session) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    const ours = isObject(saved) && (session === undefined || saved.session === session)
    const whole = ours && Array.isArray(saved.left) && isObject(saved.last)
    return whole && isObject(saved.opened) ? saved : null
  } catch {
    return null
  }
}

function writeTrail(key, trail) {
  try {
    localStorage.setItem(key, JSON.stringify(trail))
  } catch {
    // An out-of-date trail could hide newer work after a reload: better none.
    try {
      localStorage.removeItem(key)
    } catch {
      // Storage blocked.
    }
  }
}

/** `persist: false` (Builder preview), or a session with no `createdAt`, keeps it in memory. */
export function createLiveCodeTrail({ lessonId, anonymousId, session = null, persist = true }) {
  const key = codeTrailKey(lessonId, anonymousId)
  const stored = persist && session != null
  const read = () => (stored ? readTrail(key, session) : null)
  let trail = read() ?? { session, at: null, open: null, left: [], last: {}, opened: {} }
  // This page only: what the task on screen opened with, and whether that is another task's code.
  let shown = null

  // From the stored trail each time, as the child may have the lesson open in a second tab.
  function change(apply) {
    trail = read() ?? trail
    apply(trail)
    if (stored) writeTrail(key, trail)
  }
  const isShown = (taskId) => shown?.id === String(taskId)

  return {
    lessonId,
    anonymousId,
    session,
    /** A task is being opened. Only moving to another one counts as leaving a task. */
    visit(taskId) {
      const id = String(taskId)
      if (trail.at === id) return
      change((next) => {
        if (next.at === id) return
        if (next.at != null && !next.left.includes(next.at)) next.left.push(next.at)
        next.at = id
        next.open = null
      })
    },
    /**
     * The tasks whose saves to open a task from, best first; none for a first visit. An untouched
     * starter gives way to work from an earlier lesson that has come since (`crossState` 'found').
     */
    sourcesFor(taskId, moduleType, crossState = null) {
      const id = String(taskId)
      const newest = trail.last[moduleType] ?? null
      if (trail.open === id) return [taskId]
      if (!trail.left.includes(id) && String(newest) !== id) {
        return trail.opened[id] && trail.carried?.includes(id) ? [taskId] : []
      }
      if (crossState === 'found' && trail.opened[id]) return newest == null ? [] : [newest]
      return [newest ?? taskId, taskId]
    },
    /** The task now shows `work`. `record`: what reading it should give, when its save differs. */
    opened(taskId, { work, meta, record = null, borrowed = false, carried = false }) {
      const id = String(taskId)
      shown = { id, work, meta, borrowed }
      if (record == null) return
      change((next) => {
        if (next.open === id) return
        next.opened[id] = record
        if (carried) next.carried = [...(next.carried ?? []), id]
      })
    },
    isBorrowed: (taskId) => isShown(taskId) && shown.borrowed,
    /** Nothing has been changed since the task opened, so there is nothing to save. */
    isAsOpened: (taskId, { work, meta }) =>
      isShown(taskId) && sameContent([shown.work, shown.meta], [work, meta]),
    /** The files a save of `files` leaves out, of a task still as it opened. */
    otherFiles(taskId, files) {
      if (!isShown(taskId) || !Array.isArray(shown.work)) return []
      return shown.work.filter((file) => !files.some((saved) => saved.name === file.name))
    },
    /** The task's own work was saved. */
    saved(taskId) {
      const id = String(taskId)
      if (isShown(id) && !shown.borrowed) shown = null
      const known = trail.at !== id || trail.open === id
      if (known && !Object.hasOwn(trail.opened, id)) return
      change((next) => {
        delete next.opened[id]
        if (next.at === id) next.open = id
      })
    },
    /** The child's own edit: this task's save now holds the module's newest code. */
    edited(moduleType, taskId) {
      if (isShown(taskId)) shown.borrowed = false
      // By the stored trail: typing in a second tab may have moved it on since.
      const { last } = read() ?? trail
      if (last[moduleType] !== taskId) change((next) => (next.last[moduleType] = taskId))
    },
    /** The task's work was replaced and saved (a reset, stage, solution or tutor's edit). */
    replaced(taskId) {
      if (isShown(taskId)) shown = null
    },
    newest: (moduleType) => trail.last[moduleType] ?? null,
    /** A copy of the record the task opened with, if that stands in for its save. */
    openedRecord(taskId, filename = null) {
      const record = trail.opened[String(taskId)]
      const wanted = filename == null ? record : record?.files?.[filename]
      return wanted == null ? null : JSON.parse(JSON.stringify(wanted))
    },
  }
}

/**
 * A code task's record for lesson end and the code download: as the child's last class showed it
 * when they left it untouched (their save may be from an earlier class), else their save. A files
 * task (HTML) has no task record, touched or not.
 */
export function loadShownCode(lessonId, taskId, anonymousId) {
  const opened = readTrail(codeTrailKey(lessonId, anonymousId))?.opened[String(taskId)]
  return opened && !opened.files ? opened : loadSavedCode(lessonId, taskId, anonymousId)
}

/** The task was saved outside a class (solo): its save is what counts again. */
export function forgetOpened(lessonId, taskId, anonymousId) {
  const key = codeTrailKey(lessonId, anonymousId)
  const trail = readTrail(key)
  if (!trail || !Object.hasOwn(trail.opened, String(taskId))) return
  delete trail.opened[String(taskId)]
  writeTrail(key, trail)
}

/** The trail in `ref` if it is still this child's trail of this class, else theirs, put there. */
export function codeTrailOf(ref, { session = null, ...owner }) {
  const trail = ref.current
  const same = trail?.lessonId === owner.lessonId && trail.anonymousId === owner.anonymousId
  // No session: it has just been closed. The trail still says which code is newest.
  if (!same || (session != null && trail.session !== session)) {
    ref.current = createLiveCodeTrail({ ...owner, session })
  }
  return ref.current
}
