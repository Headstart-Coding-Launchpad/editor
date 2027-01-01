import { canPause, currentTask, isPaused, scriptLine } from '../recording/recording'
import { pressLessonNext, pressStrip } from '../recording/keys'
import { done, no, NOT_NOW } from './deckData'

const GREEN_MS = 1000 // Next line has only just become Next task: a double press must not skip one

const closed = (rec) => (rec.pauses ?? []).filter((p) => p.until != null)

// The file's clock: from `since` (server time) while it runs, `ms` long while it is paused.
export function clockOf(rec, offset) {
  if (!rec.startedAt) return { state: 'off' }
  const from = closed(rec).reduce((at, p) => at + p.until - p.at, rec.startedAt)
  if (!isPaused(rec)) return { state: 'on', since: from + offset }
  return { state: 'paused', ms: rec.pauses.find((p) => p.until == null).at - from }
}

/** What the keys show of a recording: numbers only. */
function summaryOf({ rec, state, offset }) {
  const task = currentTask(rec)
  const line = scriptLine(rec)
  const { kind } = rec.tasks[task.number - 1]
  const restarts = rec.visits.filter((v) => v.restart && v.taskId === task.taskId).length
  const more = line && line.number < line.of
  return {
    kind: 'recording',
    task: { number: task.number, of: rec.tasks.length, ...(kind && { kind }) },
    ...(line && { line: { number: line.number, of: line.of } }),
    then: more ? 'line' : task.number < rec.tasks.length ? 'task' : 'end',
    take: restarts + 1,
    cuts: restarts,
    rec: clockOf(rec, offset),
    canPause: canPause(rec, state),
    busy: !!state.busy,
    obs: state.problem ? 'problem' : state.linked ? 'on' : 'off',
  }
}

/**
 * Recording a lesson on a Stream Deck: `update(input)` gives what the keys show, `run({ do, seen })`
 * answers a press by pressing the strip's own control, or the filmed lesson's own Next.
 */
export function createRecordingDeck() {
  let input = null
  let green = null // { at, since }: where Next line became Next task, and when

  const place = ({ task, line }) => `${task.number}:${line?.number ?? 0}`
  const strip = (key, say) => {
    pressStrip(key)
    return done(say)
  }
  const RUN = new Map([
    ['rec.start', ({ rec }) => (rec.state === 'off' ? strip('record') : no())],
    [
      'rec.pause',
      ({ rec, canPause: can }) => {
        if (rec.state !== 'on') return no()
        return can ? strip('record') : no('OBS IS NOT LINKED')
      },
    ],
    [
      'rec.resume',
      ({ rec, canPause: can }) => {
        if (rec.state !== 'paused') return no()
        return can ? strip('record') : no('OBS IS NOT LINKED')
      },
    ],
    ['rec.stop', ({ rec }) => (rec.state === 'off' ? no() : strip('stop'))],
    ['go', ({ rec }) => (rec.state === 'on' ? strip('go', 'MARKED') : NOT_NOW)],
    [
      'restart',
      ({ rec, task }, seen) =>
        rec.state !== 'off' && seen === String(task.number) ? strip('restart') : NOT_NOW,
    ],
    [
      'line.next',
      (now, seen) => (now.then === 'line' && seen === place(now) ? strip('next') : no()),
    ],
    [
      'line.back',
      (now, seen) => (now.line?.number > 1 && seen === place(now) ? strip('back') : no()),
    ],
    [
      'task.next',
      (now, seen) => {
        if (now.then !== 'task' || seen !== place(now)) return no()
        if (Date.now() - green.since < GREEN_MS) return no()
        return pressLessonNext() ? done() : NOT_NOW
      },
    ],
  ])

  return {
    update(next) {
      input = next
      const now = summaryOf(input)
      const at = now.then === 'task' ? place(now) : null
      if (at !== green?.at) green = { at, since: Date.now() }
      return now
    },
    run: async ({ do: what, seen }) => RUN.get(what)?.(summaryOf(input), seen) ?? no(),
  }
}
