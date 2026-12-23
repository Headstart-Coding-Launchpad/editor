// `recordingPart` on a task: the part of the lesson's recordingUrl video that belongs to it,
// `{ start, pause?, end }`, each seconds (754) or a clock time as YouTube shows it ("12:34",
// "1:02:05"). Solo only: the task's own player (RecordingPartPlayer.jsx) plays just that part, and
// with a `pause` stops there for the child's go before showing how it's done. Pure, Node-safe.
import { filterTasksByMode, flattenTasks } from './taskUtils.js'
import { isPlainObject } from './textUtils.js'
import { extractYouTubeId } from './youtube.js'

const CLOCK = /^(?:(\d+):)?(\d{1,2}):([0-5]\d)$/

/** Seconds for a time as authored, or null when it isn't one. */
export function parseRecordingTime(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null
  const clock = typeof value === 'string' ? CLOCK.exec(value.trim()) : null
  if (!clock || (clock[1] && Number(clock[2]) > 59)) return null
  return Number(clock[1] ?? 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3])
}

/** The part as `{ start, pause?, end }` in seconds, or null. A pause outside it is left out. */
export function getRecordingPart(task) {
  if (!isPlainObject(task?.recordingPart)) return null
  const start = parseRecordingTime(task.recordingPart.start)
  const end = parseRecordingTime(task.recordingPart.end)
  if (start == null || end == null || end <= start) return null
  const pause = parseRecordingTime(task.recordingPart.pause)
  return pause > start && pause < end ? { start, pause, end } : { start, end }
}

// A class fork stamps each stock part with the video it was timed on (lessonForks.js).
const timedElsewhere = (task, url) =>
  !!task?.recordingPart?.video && task.recordingPart.video !== extractYouTubeId(url)

/** What the task's own player needs: `{ videoId, part }`, or null (no part, or no video). */
export function getTaskRecording(task, recordingUrl) {
  const part = getRecordingPart(task)
  const videoId = part && !timedElsewhere(task, recordingUrl) && extractYouTubeId(recordingUrl)
  return videoId ? { videoId, part } : null
}

/** The video for the floating whole-class player: none once a task a solo child sees has a part. */
export function wholeRecording(lesson) {
  const soloTasks = filterTasksByMode(lesson?.tasks ?? [], 'solo')
  const hasParts = flattenTasks(soloTasks).some((t) => getTaskRecording(t, lesson.recordingUrl))
  return hasParts ? null : (lesson?.recordingUrl ?? null)
}

/** Validation for one task's `recordingPart` (lessonValidation.js). */
export function validateRecordingPart(task, { n, lesson }, errors, warnings) {
  const part = task?.recordingPart
  if (part == null) return
  if (!isPlainObject(part)) {
    errors.push(`Task ${n} recordingPart must be { start, end }`)
    return
  }
  const times = [part.start, part.end].map(parseRecordingTime)
  if (times.includes(null)) {
    errors.push(
      `Task ${n} recordingPart start and end must be seconds (754) or a clock time ("12:34")`
    )
  } else if (times[1] <= times[0]) {
    errors.push(`Task ${n} recordingPart end must be after its start`)
  }
  if (part.pause != null) {
    const pause = parseRecordingTime(part.pause)
    if (pause == null) {
      errors.push(`Task ${n} recordingPart pause must be seconds (754) or a clock time ("12:34")`)
    } else if (times[1] > times[0] && !(pause > times[0] && pause < times[1])) {
      errors.push(`Task ${n} recordingPart pause must be after its start and before its end`)
    }
  }
  const extra = Object.keys(part).filter((key) => !['start', 'pause', 'end', 'video'].includes(key))
  if (extra.length) {
    warnings.push(
      `Task ${n} recordingPart has unknown fields (${extra.join(', ')}); they are ignored`
    )
  }
  if (!String(lesson?.recordingUrl ?? '').trim()) {
    warnings.push(`Task ${n} has a recordingPart, but the lesson has no recordingUrl to play`)
  } else if (timedElsewhere({ recordingPart: part }, lesson.recordingUrl)) {
    warnings.push(
      `Task ${n} recordingPart was timed on a different video, so it is ignored; retime it and remove its 'video' field`
    )
  }
}
