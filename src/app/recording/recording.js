import { filterTasksByMode, flattenTasks } from '../../shared/taskUtils.js'
import { formatClock } from '../timingRun/timingRun.js'

// Recording mode: pure functions over one recording, { id, lessonId, lessonTitle, startedAt,
// stoppedAt, tasks: [{ taskId, title }], visits: [{ taskId, at }], goes: { [taskId]: at } }.
// With OBS linked: obs (Start asked OBS to record), obsFile (the file OBS says it saved).
// Until Start recording is pressed, startedAt is null and the one visit is the task on screen.
// Every time is epoch ms, so the cutter can line it up with the OBS file's clock time.

const PASS_THROUGH_MS = 3000 // a task on screen for less than this was only passed through

export function newRecording(lesson, lessonId, now) {
  const tasks = flattenTasks(filterTasksByMode(lesson?.tasks ?? [], 'solo'))
  return {
    id: now,
    lessonId,
    lessonTitle: lesson?.title ?? '',
    startedAt: null,
    stoppedAt: null,
    tasks: tasks.map((t, i) => ({ taskId: t.id, title: t.title || `Task ${i + 1}` })),
    visits: tasks.length ? [{ taskId: tasks[0].id, at: null }] : [],
    goes: {},
  }
}

/** Start recording pressed: time zero, and the task on screen is the first. */
export const startRecording = (rec, now) =>
  rec.startedAt
    ? rec
    : { ...rec, startedAt: now, visits: [{ taskId: currentTask(rec).taskId, at: now }] }

export function currentTask(rec) {
  const index = rec.tasks.findIndex((t) => t.taskId === rec.visits.at(-1)?.taskId)
  return { ...rec.tasks[index], number: index + 1 }
}

export function reachTask(rec, taskId, now) {
  const known = rec.tasks.some((t) => t.taskId === taskId)
  if (rec.stoppedAt || !known || currentTask(rec).taskId === taskId) return rec
  if (!rec.startedAt) return { ...rec, visits: [{ taskId, at: null }] }
  return { ...rec, visits: [...rec.visits, { taskId, at: now }] }
}

export const markYourGo = (rec, now) =>
  rec.stoppedAt ? rec : { ...rec, goes: { ...rec.goes, [currentTask(rec).taskId]: now } }

export const stopRecording = (rec, now) => (rec.stoppedAt ? rec : { ...rec, stoppedAt: now })

/** A recording never stopped, ended a minute after the last thing it saw (its last task counts). */
export const endStale = (rec) =>
  stopRecording(
    rec,
    Math.max(rec.visits.at(-1)?.at ?? rec.startedAt, ...Object.values(rec.goes)) + 60000
  )

/**
 * One entry per task reached, in time order, each ending where the next starts. A task starts the
 * first time it is really landed on (not passed through); going back never moves or repeats it.
 */
export function taskStarts(rec) {
  const landed = rec.visits.filter(
    (v, i) => (rec.visits[i + 1]?.at ?? rec.stoppedAt ?? Infinity) - v.at >= PASS_THROUGH_MS
  )
  const starts = rec.tasks.flatMap((task, i) => {
    const first = landed.find((v) => v.taskId === task.taskId)
    const goMs = rec.goes[task.taskId] ?? null
    return first ? [{ ...task, number: i + 1, startMs: first.at, goMs }] : []
  })
  starts.sort((a, b) => a.startMs - b.startMs)
  return starts.map((s, i) => ({ ...s, endMs: starts[i + 1]?.startMs ?? rec.stoppedAt }))
}

const seconds = (rec, ms) => (ms == null ? null : Math.floor((ms - rec.startedAt) / 1000))
export const clockSince = (rec, ms) => formatClock((ms - rec.startedAt) / 1000)

/** The task times file rec-cut reads ({ lessonId, tasks: [{ taskId, title, startMs, endMs }] }). */
export function cuttingFile(rec) {
  const tasks = taskStarts(rec).map(({ taskId, title, startMs, endMs, goMs }) => ({
    taskId,
    title,
    startMs,
    endMs,
    startSeconds: seconds(rec, startMs),
    startClock: new Date(startMs).toLocaleTimeString('en-GB'),
    yourGoMs: goMs,
    yourGoSeconds: seconds(rec, goMs),
  }))
  const { lessonId, lessonTitle, startedAt: recordPressedMs, stoppedAt: stoppedMs, obsFile } = rec
  const file = { lessonId, lessonTitle, recordPressedMs, stoppedMs, obsFile, tasks }
  return JSON.stringify(file, null, 2) // no obsFile without OBS
}

export const copyList = (rec) =>
  taskStarts(rec)
    .map(({ number, title, startMs, goMs }) => {
      const go = goMs ? `  (your go ${clockSince(rec, goMs)})` : ''
      return `${number}. ${title}  ${clockSince(rec, startMs)}${go}`
    })
    .join('\n')
