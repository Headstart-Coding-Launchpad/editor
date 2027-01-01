import { completeCodeOf, starterCodeOf } from '../../modules/moduleContract.js'
import { getTaskActivity } from '../../activities/registry.pure.js'
import { isCodeTask } from '../../shared/composedLesson.js'
import { filterTasksByMode, flattenTasks } from '../../shared/taskUtils.js'
import { getTaskScript } from '../../shared/taskScript.js'
import { formatClock } from '../timingRun/timingRun.js'

// Recording mode: pure functions over one recording, { id, lessonId, lessonTitle, startedAt,
// stoppedAt, tasks: [{ taskId, title, kind }], visits: [{ taskId, at }], goes: { [taskId]: at } }.
// Restart task adds a visit with `restart` and marks the task's earlier ones `cut` (a bad take).
// With OBS linked: obs (Start asked OBS to record), obsFile (the file OBS says it saved).
// Until Start recording is pressed, startedAt is null and the one visit is the task on screen.
// `line` is the script line on show (0 = the first); a task's `script` is kept until Stop, with
// `had`, the code it starts from. `pauses: [{ at, until }]` is when OBS was paused (`until` null
// while it is). Every stored time is epoch ms as it happened; everything shown or downloaded goes
// through `inFileTime`, which takes the pauses out, so it matches the place in the OBS file.

const PASS_THROUGH_MS = 3000 // a task on screen for less than this was only passed through
const UNSURE_MS = 5000 // OBS counts what it has encoded, up to a couple of seconds behind

export function newRecording(lesson, lessonId, now) {
  const tasks = flattenTasks(filterTasksByMode(lesson?.tasks ?? [], 'solo'))
  return {
    id: now,
    lessonId,
    lessonTitle: lesson?.title ?? '',
    startedAt: null,
    stoppedAt: null,
    tasks: tasks.map((t, i) => {
      const script = getTaskScript(t)
      const had = script.length ? codeAtStart(t, tasks) : ''
      return {
        taskId: t.id,
        title: t.title || `Task ${i + 1}`,
        kind: getTaskActivity(t) ? 'Activity' : isCodeTask(t) ? 'Code' : 'Read', // Stream Deck
        ...(script.length && { script, had }),
      }
    }),
    line: 0,
    pauses: [],
    visits: tasks.length ? [{ taskId: tasks[0].id, at: null }] : [],
    goes: {},
  }
}

// The code in the editor as a task opens: its starter, or, when it carries, the last thing a script
// typed back along the chain, else the source task's complete code, else its starter. What a script
// line adds is worked out against this until the task has had an `add`.
function codeAtStart(task, tasks) {
  const byId = (id) => tasks.find((t) => id != null && t.id === id)
  const carriedFrom = (t) => byId(t.carryCodeFrom ?? t.carryBlocksFrom) // Scratch carries blocks
  const source = carriedFrom(task)
  const seen = new Set() // a loop of carries must end
  for (let from = source; from && !seen.has(from); from = carriedFrom(from)) {
    const added = getTaskScript(from).findLast((line) => line.add)?.add
    if (added) return added
    seen.add(from)
  }
  const code = source ? completeCodeOf(source) || starterCodeOf(source) : starterCodeOf(task)
  return typeof code === 'string' ? code : ''
}

/** Start recording pressed: time zero, and the task on screen is the first, at its first line. */
export const startRecording = (rec, now) =>
  rec.startedAt
    ? rec
    : { ...rec, startedAt: now, line: 0, visits: [{ taskId: currentTask(rec).taskId, at: now }] }

/** The script line on show moves on or back; it stops at either end. */
export function stepLine(rec, by) {
  const last = (currentTask(rec).script?.length ?? 0) - 1
  const line = Math.max(0, Math.min(last, (rec.line ?? 0) + by))
  return line === (rec.line ?? 0) ? rec : { ...rec, line }
}

/** The script line on show, and the code before it (its `add` is compared with that), or null. */
export function scriptLine(rec) {
  const { script = [], had } = currentTask(rec)
  const line = script[rec.line ?? 0]
  if (!line) return null
  const before = script.slice(0, rec.line).findLast((l) => l.add)?.add ?? had
  return {
    ...line,
    before,
    next: script[rec.line + 1]?.say,
    number: rec.line + 1,
    of: script.length,
  }
}

const openPause = (rec) => rec.pauses?.find((p) => p.until == null)
export const isPaused = (rec) => !!openPause(rec)
/** Only OBS can pause (`state` is the link's): without it the times would no longer match the file. */
export const canPause = (rec, state) => state.linked && !!rec.obs && state.output !== 'off'

/**
 * OBS said what it is doing: nothing goes into its file while it is paused. `lengthMs` (when the
 * link has just come back) is how much it has recorded: if that is not what these times say, it
 * paused or restarted while nobody here saw, and `unsure` says so.
 */
export function followObs(rec, output, now, lengthMs) {
  if (!rec.startedAt || rec.stoppedAt) return rec
  const ours = unpaused(rec, now) - rec.startedAt + rec.obsAhead
  if (!rec.unsure && output !== 'off' && Math.abs(ours - lengthMs) > UNSURE_MS)
    return followObs({ ...rec, unsure: true }, output, now)
  const paused = isPaused(rec)
  if (output === 'paused')
    return paused ? rec : { ...rec, pauses: [...(rec.pauses ?? []), { at: now, until: null }] }
  if (!paused) return rec
  return { ...rec, pauses: rec.pauses.map((p) => (p.until == null ? { ...p, until: now } : p)) }
}

/** `ms` with every pause before it taken out. */
export const unpaused = (rec, ms) =>
  (rec.pauses ?? []).reduce(
    (at, p) => at - Math.max(0, Math.min(ms, p.until ?? Infinity) - p.at),
    ms
  )

/** The same recording with every time as its place in the OBS file (counted from startedAt). */
export function inFileTime(rec) {
  if (!rec.pauses?.length) return rec
  const at = (ms) => (ms == null ? ms : unpaused(rec, ms))
  return {
    ...rec,
    pauses: [],
    stoppedAt: at(rec.stoppedAt),
    visits: rec.visits.map((v) => ({ ...v, at: at(v.at) })),
    goes: Object.fromEntries(Object.entries(rec.goes).map(([id, ms]) => [id, at(ms)])),
  }
}

// The Lesson complete screen: a visit like a task's, but never the current task.
const END = 'lesson-complete'
const onEndScreen = (rec) => rec.visits.at(-1)?.taskId === END

export function currentTask(rec) {
  const last = rec.visits.findLast((v) => v.taskId !== END)
  const index = rec.tasks.findIndex((t) => t.taskId === last?.taskId)
  return { ...rec.tasks[index], number: index + 1 }
}

export function reachTask(rec, taskId, now) {
  const known = rec.tasks.some((t) => t.taskId === taskId) || (taskId === END && !!rec.startedAt)
  if (rec.stoppedAt || !known || rec.visits.at(-1)?.taskId === taskId) return rec
  if (!rec.startedAt) return { ...rec, line: 0, visits: [{ taskId, at: null }] }
  return { ...rec, line: 0, visits: [...rec.visits, { taskId, at: now }] }
}

export const markYourGo = (rec, now) =>
  rec.stoppedAt || onEndScreen(rec)
    ? rec
    : { ...rec, goes: { ...rec.goes, [currentTask(rec).taskId]: now } }

/** Restart task pressed: what was recorded on this task so far is cut, and it starts now. */
export function restartTask(rec, now) {
  if (!rec.startedAt || rec.stoppedAt) return rec
  const { taskId } = currentTask(rec)
  // Retaking the last task retakes the goodbye said after it.
  const first = rec.visits.findIndex((v) => v.taskId === taskId)
  const redo = taskId === rec.tasks.at(-1).taskId
  const earlier = rec.visits.map((v, i) =>
    v.taskId === taskId || (redo && v.taskId === END && i > first) ? { ...v, cut: true } : v
  )
  const goes = { ...rec.goes }
  delete goes[taskId]
  return {
    ...rec,
    line: 0,
    visits: [...earlier, { taskId, at: now, restart: true }],
    goes,
  }
}

export const lastRestart = (rec) => rec?.visits.findLast((v) => v.restart)

export const stopRecording = (rec, now) =>
  rec.stoppedAt
    ? rec
    : { ...rec, stoppedAt: now, tasks: rec.tasks.map(({ taskId, title }) => ({ taskId, title })) }

/** A recording never stopped, ended a minute after the last thing it saw (its last task counts). */
export const endStale = (rec) =>
  stopRecording(
    rec,
    Math.max(rec.visits.at(-1)?.at ?? rec.startedAt, ...Object.values(rec.goes)) + 60000
  )

/**
 * One entry per task reached, in time order, each ending where the next starts. A task starts the
 * first time it is really landed on (not passed through); going back never moves or repeats it,
 * Restart task does. A bad take just before the next start is not part of the task before it.
 */
export function taskStarts(recording) {
  const rec = inFileTime(recording)
  const cuts = cutSpans(rec)
  const beforeCuts = (ms) => {
    const cut = cuts.find((c) => c.endMs === ms)
    return cut ? beforeCuts(cut.startMs) : ms
  }
  // Restarted counts however short, unless nothing of it was recorded (paused all through).
  const landed = rec.visits.filter(
    (v, i) =>
      !v.cut &&
      (rec.visits[i + 1]?.at ?? rec.stoppedAt ?? Infinity) - v.at >=
        (v.restart ? 1 : PASS_THROUGH_MS)
  )
  const slots = [...rec.tasks, { taskId: END, title: 'Lesson complete' }]
  const starts = slots.flatMap((task, i) => {
    const first = landed.find((v) => v.taskId === task.taskId)
    const goMs = rec.goes[task.taskId] ?? null
    return first ? [{ ...task, number: i + 1, startMs: first.at, goMs }] : []
  })
  starts.sort((a, b) => a.startMs - b.startMs)
  return starts.map((s, i) => ({
    ...s,
    endMs: beforeCuts(starts[i + 1]?.startMs ?? rec.stoppedAt),
  }))
}

/** The bad takes Restart task left, in time order: [{ taskId, title, number, startMs, endMs }]. */
export function cutSpans(recording) {
  const rec = inFileTime(recording)
  const spans = []
  rec.visits.forEach(({ taskId, at, cut }, i) => {
    if (!cut) return
    const endMs = rec.visits[i + 1].at // a restart always follows
    const last = spans.at(-1)
    if (endMs <= at) return // paused all through: not in the file
    if (last?.taskId === taskId && last.endMs === at) last.endMs = endMs
    else {
      const index = rec.tasks.findIndex((t) => t.taskId === taskId)
      const task = rec.tasks[index] ?? { taskId: END, title: 'Lesson complete' }
      spans.push({
        ...task,
        number: (index < 0 ? rec.tasks.length : index) + 1,
        startMs: at,
        endMs,
      })
    }
  })
  return spans
}

const seconds = (rec, ms) => (ms == null ? null : Math.floor((ms - rec.startedAt) / 1000))
/** m:ss into the recording at `ms`. */
export const clockSince = (rec, ms) => formatClock((unpaused(rec, ms) - rec.startedAt) / 1000)

/** The task times file rec-cut reads: lessonId, tasks and cuts (docs/authoring/recording.md). */
export function cuttingFile(recording) {
  const rec = inFileTime(recording)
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
  const cuts = cutSpans(rec).map(({ taskId, title, startMs, endMs }) => ({
    taskId,
    title,
    startMs,
    endMs,
    startSeconds: seconds(rec, startMs),
    endSeconds: seconds(rec, endMs),
  }))
  const { lessonId, lessonTitle, startedAt: recordPressedMs, stoppedAt: stoppedMs, obsFile } = rec
  // Where the OBS file begins, on the same clock as every startMs: Start, or before it when OBS
  // was already recording. Neither OBS field is there without OBS.
  const obsFileStartMs = rec.obsAhead == null ? undefined : recordPressedMs - rec.obsAhead
  const pausedMs = recording.stoppedAt - stoppedMs
  const head = {
    lessonId,
    lessonTitle,
    recordPressedMs,
    stoppedMs,
    pausedMs,
    obsFile,
    obsFileStartMs,
  }
  return JSON.stringify({ ...head, tasks, cuts }, null, 2)
}

export function copyList(recording) {
  const rec = inFileTime(recording)
  const tasks = taskStarts(rec).map(({ number, title, startMs, goMs }) => {
    const go = goMs ? `  (your go ${clockSince(rec, goMs)})` : ''
    return `${number}. ${title}  ${clockSince(rec, startMs)}${go}`
  })
  const cuts = cutSpans(rec).map(
    ({ number, title, startMs, endMs }) =>
      `Cut (restarted): ${number}. ${title}  ${clockSince(rec, startMs)} to ${clockSince(rec, endMs)}`
  )
  return [...tasks, ...cuts].join('\n')
}
