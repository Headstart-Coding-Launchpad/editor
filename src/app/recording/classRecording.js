import { getShowItBuilds } from '../../shared/showIt'
import { getShownResponses } from '../../shared/shownResponses'
import { followObs } from './recording'

// Recording a live class (docs/architecture/class-recording.md): pure functions over one OBS file,
// { id, startedAt, stoppedAt, obsAhead, pauses: [{ at, until }], marks: [{ at, taskId, is }] },
// kept in recordingStore.js like a solo recording. `pauses` is what OBS did, `marks` what the class
// was doing, from each `at` to the next. The rest is what decides the next mark: `taskId`, `live`,
// `childWork`, `wrongScene`, `byHand` (he paused it) and `base` (explain, theirGo or demo). In the
// class `sandbox` a mark is for no task. `lost`: OBS has not been heard from since the link dropped.

export const storeOf = (sessionKey) => `class ${sessionKey}`
export const isClassScene = (name) => name?.trim().toLowerCase() === 'class'

/** What is said while it records. Doing anything else, OBS is paused. */
export const RECORDS = { explain: 'explaining', demo: "how it's done" }

/** What the class is doing: a key of RECORDS, or theirGo, paused, childWork or wrongScene. */
export const doing = (rec) => rec.marks.at(-1).is

function whatNow({ wrongScene, childWork, byHand, base }) {
  if (wrongScene) return 'wrongScene'
  if (childWork) return 'childWork'
  return byHand ? 'paused' : base
}

const mark = (rec, at) => {
  const is = whatNow(rec)
  const taskId = rec.sandbox ? null : rec.taskId
  const last = rec.marks.at(-1)
  if (last?.is === is && last.taskId === taskId) return rec
  return { ...rec, marks: [...rec.marks, { at, taskId, is }] }
}

export const newClassRecording = (seen, now) =>
  mark(
    {
      id: now,
      startedAt: now,
      stoppedAt: null,
      obsAhead: 0,
      pauses: [],
      base: seen.live ? 'demo' : 'explain',
      marks: [],
      ...seen,
    },
    now
  )

/** The parts of the class that decide what is recorded. */
export const classNow = (session) => ({
  taskId: session.currentTaskId ?? null,
  sandbox: session.state === 'sandbox',
  live: !!session.teacherLive?.active && session.teacherLive.source === 'teacher',
  childWork:
    (!!session.teacherLive?.active && session.teacherLive.source === 'student') ||
    getShowItBuilds(session).length > 0 ||
    getShownResponses(session, session.currentTaskId).length > 0,
})

/** The class moved on, went live, or a child's work went up or came down. */
export function followClass(rec, seen, now) {
  const next = { ...rec, ...seen }
  if (next.taskId !== rec.taskId) next.base = 'explain'
  else if (next.live !== rec.live) next.base = next.live ? 'demo' : 'theirGo'
  const same = Object.keys(next).every((key) => next[key] === rec[key])
  return same ? rec : mark(next, now)
}

export const yourGo = (rec, now) => mark({ ...rec, byHand: false, base: 'theirGo' }, now)
export const pauseByHand = (rec, now) => mark({ ...rec, byHand: true }, now)
/** Record again, or Record demo when it was their go. */
export const recordNow = (rec, now) =>
  mark({ ...rec, byHand: false, base: rec.base === 'theirGo' ? 'demo' : rec.base }, now)

/** OBS said what it is doing. `asked`: LaunchPad had it do that, so it is not his doing in OBS. */
export function classObsSaid(rec, output, now, { lengthMs, asked }) {
  if (output === 'off') return finish(rec, now)
  const next = followObs(rec.lost ? { ...rec, lost: false } : rec, output, now, lengthMs)
  if (asked) return next
  if (output === 'paused' && RECORDS[doing(rec)]) return pauseByHand(next, now)
  if (output === 'on' && ['paused', 'theirGo'].includes(doing(rec))) return recordNow(next, now)
  return next
}

/** The link dropped: OBS may have closed, and its file ended, at any time since. */
export const linkLost = (rec, now) => (rec.lost ? rec : { ...rec, lost: now })

/** Ended with the link still down: what came after it dropped is not counted as in the file. */
export const finish = (rec, now) => ({
  ...followObs(rec.lost ? followObs(rec, 'paused', rec.lost) : rec, 'on', now),
  stoppedAt: now,
  ...(rec.lost && { unsure: true }),
})

/** Why nothing can be recorded, as [before the class, during it], or null. */
export function whyNot({ state: { linked, busy, saved, output }, wrongScene }) {
  if (!saved) return ['OBS password is wrong', 'OBS password is wrong']
  if (!linked && busy) return ['Looking for OBS…', 'looking for OBS']
  if (!linked) return ['OBS is closed: won’t record', 'OBS is closed']
  if (output !== 'off')
    return ['OBS is already recording: won’t record', 'OBS is already recording']
  if (wrongScene) return ['Wrong OBS scene: won’t record', 'pick “Class” in OBS']
  return null
}

/** What is wrong while it records, and OBS had its chance to answer: lost, stillOn or stillOff. */
export function trouble({ rec, state: { linked, busy, output, problem } }) {
  if (!rec) return null
  if (!linked) return 'lost'
  const wants = RECORDS[doing(rec)] ? 'on' : 'paused'
  if (busy || !problem || output === wants) return null
  return output === 'on' ? 'stillOn' : 'stillOff'
}

/** The session report's `recording`: times only, no name and no path. null when nothing was filmed. */
export function forReport(list, session) {
  const files = list
    .filter((rec) => !rec.stoppedAt || rec.stoppedAt >= (session?.startedAt ?? 0))
    .map(({ startedAt, stoppedAt, pauses, marks, unsure }) => ({
      startedAt,
      stoppedAt,
      pauses,
      marks,
      ...(unsure && { unsure }),
    }))
  return files.length ? { files: files.reverse() } : null
}
