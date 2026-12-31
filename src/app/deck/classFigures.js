import { findTaskById, getEstimatedMinutes } from '../../shared/taskUtils'
import { MINUTE_MS } from '../../shared/classCountdown'
import { classCheckStatuses } from '../components/studentCheckStatus'
import { needsYouState, nextErrorRuns } from '../needsYou'

const URGENCY = ['help', 'error', 'stuck'] // needsYou.js's kinds, most urgent first

/** The class's place in the lesson, by the same numbers as the tutor's task list. */
export function classPlace({ session, tasks, nextTaskId, inSandbox }) {
  const at = tasks.findIndex((t) => String(t.id) === String(session.currentTaskId))
  const canMove = session.state === 'active' && !inSandbox && at >= 0
  const next = canMove ? tasks.findIndex((t) => t.id === nextTaskId) : -1
  return {
    number: at + 1,
    task: tasks[at] ?? null,
    next: next < 0 ? null : { id: tasks[next].id, number: next + 1 },
    back: canMove && at > 0 ? { id: tasks[at - 1].id, number: at } : null,
  }
}

/** The task's planned time as `{ startedAt, endsAt }` in server time, or null (TeacherTimers). */
export function taskClock({ session, serverTimeOffset }, task) {
  const minutes = getEstimatedMinutes(task)
  if (session.state !== 'active' || !minutes || !session.currentTaskStartedAt) return null
  const startedAt = Math.round(session.currentTaskStartedAt + (serverTimeOffset ?? 0))
  return { startedAt, endsAt: startedAt + minutes * MINUTE_MS }
}

/** Children here, done and away. One who has gone offline is not counted (the strip's count does). */
export function classCounts({ session, lesson, students }) {
  const here = students.filter((s) => s.online)
  const { statuses, hasCheck } = classCheckStatuses({
    students: here,
    currentTask: findTaskById(lesson?.tasks, session.currentTaskId),
    isSessionSandbox: session.state === 'sandbox',
  })
  return {
    here: here.length,
    done: statuses.filter((s) => s.passed).length,
    away: here.filter((s) => s.windowFocused === false).length,
    hasCheck,
  }
}

/**
 * Who needs the tutor, by the student list's own rules (needsYou.js), as `{ id, urgency }`: most
 * urgent (0) first, then who has waited longest. `memory` (an empty object at first) is kept between calls. Someone who left
 * counts only if they had asked for help.
 */
export function whoNeedsYou({ session, students }, hasCheck, memory) {
  const active = session.state === 'active'
  memory.runs ??= {}
  memory.since ??= new Map()
  memory.turn ??= 0
  const waiting = []
  for (const student of students) {
    const id = student.anonymousId
    memory.runs[id] = nextErrorRuns(memory.runs[id], student)
    const kind = needsYouState(student, {
      taskId: session.currentTaskId,
      hasCheck: active && hasCheck,
      errorRuns: active ? memory.runs[id] : undefined,
    })?.kind
    if (!kind || (kind !== 'help' && !student.online)) {
      memory.since.delete(id)
      continue
    }
    if (memory.since.get(id)?.kind !== kind) {
      memory.since.set(id, { kind, turn: (memory.turn += 1) })
    }
    waiting.push({ id, urgency: URGENCY.indexOf(kind), turn: memory.since.get(id).turn })
  }
  return waiting.sort((a, b) => a.urgency - b.urgency || a.turn - b.turn)
}
