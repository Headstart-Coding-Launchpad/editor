// The lesson check badge (Admin > Lessons), pure and shared with the CLI.
// `lessons ready-all --write` stores one record per lesson in lessonChecks/{lessonId}; Admin
// compares it with the lesson as it is now. See docs/agents/runtime-model.md "Lesson checks".

export const LESSON_CHECKS_COLLECTION = 'lessonChecks'

// Fields that do not make a lesson different for class: its id, the Draft flag (the check
// ignores it) and the level fields Admin rewrites itself (LessonPanel's level migration and
// level edits).
const IGNORED_KEYS = new Set(['id', 'draft', 'level', 'levelId', 'levelRef'])

// Keys sorted, Firestore timestamps (web or Admin SDK) as milliseconds, so the CLI and the
// browser stringify the same lesson the same way.
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical)
  if (!value || typeof value !== 'object') return value
  if (typeof value.toMillis === 'function') return Math.floor(value.toMillis())
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .filter((k) => value[k] !== undefined)
      .map((k) => [k, canonical(value[k])])
  )
}

/** A short hash of the lesson's content (the decoded lesson, as Admin and the CLI read it). */
export function lessonFingerprint(lesson) {
  const rest = Object.fromEntries(
    Object.entries(lesson ?? {}).filter(([k]) => !IGNORED_KEYS.has(k))
  )
  const text = JSON.stringify(canonical(rest))
  // cyrb53: a 53-bit string hash, no dependency.
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

/**
 * What the row shows for a lesson: null (a Draft: no badge) or { kind, reason } with kind
 * 'checked' (quiet tick), 'partly' (tick, "N tasks to try yourself"), 'byHand' (grey),
 * 'failed' (red) or 'changed' / 'never' / 'unfinished' (amber). `flagged`: "Not checked for class".
 */
export function getLessonCheckState(lesson, record, fingerprint = lessonFingerprint(lesson)) {
  if (!lesson || lesson.draft === true) return null
  if (!record) return { kind: 'never', flagged: true, reason: 'never checked' }
  if (record.attempt?.at > (Number(record.checkedAt) || 0)) {
    return { kind: 'unfinished', flagged: true, reason: 'the last check could not finish' }
  }
  if (record.fingerprint !== fingerprint) {
    return { kind: 'changed', flagged: true, reason: 'changed since' }
  }
  const failed = record.failed ?? []
  const unchecked = record.unchecked ?? []
  if (record.result === 'not_ready') {
    const tasks = failed.filter((f) => f.taskId != null).length
    const reason = tasks
      ? `${plural(tasks, 'task')} failed`
      : (failed[0]?.short ?? 'a problem was found')
    return { kind: 'failed', flagged: true, reason }
  }
  if (record.result === 'ready') return { kind: 'checked', flagged: false, reason: '' }
  if (!record.passedCount) return { kind: 'byHand', flagged: false, reason: 'Check by hand' }
  const things = unchecked.every((u) => u.taskId != null) ? 'task' : 'thing'
  const reason = `${plural(unchecked.length, things)} to try yourself`
  return { kind: 'partly', flagged: false, reason }
}

/** "today, 03:40", "yesterday, 03:40" or "28 Nov, 03:40". */
export function formatCheckTime(ms, now = Date.now()) {
  if (!Number.isFinite(ms)) return ''
  const at = new Date(ms)
  const time = at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  const day = (d) => new Date(d).toDateString()
  if (day(ms) === day(now)) return `today, ${time}`
  if (day(ms) === day(now - 864e5)) return `yesterday, ${time}`
  return `${at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${time}`
}
