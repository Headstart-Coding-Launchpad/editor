// `hsc lessons ready-all`: checks every lesson with `lessons ready` and keeps one record per
// lesson in lessonChecks/{lessonId}, which Admin > Lessons shows as the lesson check badge
// (src/admin/LessonCheck.jsx). A dry run by default: --write stores the records and removes the
// records of lessons that no longer exist. No Firebase import here: the caller passes the
// lessons, the checker and the store, so this is tested without Firebase or a browser.
//
// The record (written only by this command, with the Admin SDK; see firestore.rules):
//   { lessonId, result: 'ready' | 'not_ready' | 'not_fully_checked', checkedAt (ms),
//     fingerprint (src/shared/lessonCheck.js), lessonVersion, taskCount, passedCount,
//     failed: [{ taskId, taskNumber, title, reason, childSees?, short? }],
//     unchecked: [{ taskId, taskNumber, title, reason, module? }], checker,
//     attempt?: { at (ms), error } }
// taskId null: a problem with the whole lesson (a validation error, a picture). Reasons are in
// plain words for tutors. `attempt`: a later check that could not finish (merged onto the kept
// record, or alone when there is none); Admin then shows the lesson as not checked. A full
// record replaces it.

import { lessonFingerprint } from '../src/shared/lessonCheck.js'
import { serverTrouble } from './lesson-ready.mjs'

const FAIL = 'fail'
const NOT_CHECKED = 'not_checked'
export const CHECKER = 'lessons ready-all'

/** A failed check from `lessons ready` in tutor words: { reason, childSees? }. */
export function plainFailure(check, task = {}) {
  const name = String(check?.name ?? '')
  const detail = String(check?.detail ?? '')
  const blocks = task.method === 'blocks'
  const code = blocks ? 'blocks' : 'code'
  const seen = detail.match(/the child sees: "(.*?)"(?:;|$)/)
  const withSeen = (reason) => (seen ? { reason, childSees: seen[1] } : { reason })
  const graded = task.format === 'activity' ? 'activity' : 'quiz'
  if (detail.startsWith('grading stopped')) {
    return { reason: `The ${graded} could not be marked: its marking stopped with an error.` }
  }
  if (name === 'blank answer does not pass') {
    return { reason: 'A blank answer already passes, so a child could finish without answering.' }
  }
  if (name === 'untouched activity does not pass') {
    return {
      reason: 'The activity already passes before the child does anything, so it marks nothing.',
    }
  }
  if (name === 'model answer passes') {
    return { reason: `The ${graded}'s own answer is marked wrong, so no child can pass it.` }
  }
  if (name === 'every blank has a gap') {
    return {
      reason: 'The quiz has more blanks than gaps in its text, so a child can never fill them all.',
    }
  }
  if (name === 'setup runs clean') {
    return {
      reason:
        'The task\'s hidden set-up code stops with an error, so children see "This task\'s setup has a problem".',
    }
  }
  if (name === 'start arrangement does not pass') {
    return {
      reason:
        'The lines already start in a passing arrangement, so a child could finish without moving anything.',
    }
  }
  if (/blocks are not valid JSON/.test(detail)) {
    return { reason: 'Some blocks in this task are broken and cannot be read.' }
  }
  if (name === 'starter does not pass') {
    return {
      reason: `The starting ${code} already passes, so a child could finish without changing anything.`,
    }
  }
  if (name === 'starter passes (run and read)') {
    return withSeen(
      'The code the child starts with should pass when run, but it is marked wrong, so no child can pass.'
    )
  }
  if (name.endsWith(' does not pass')) {
    const stage = name.slice(0, -' does not pass'.length).replace(/^support:\s*/i, '')
    return {
      reason: `The help step "${stage}" already passes, so showing it gives the child the answer.`,
    }
  }
  if (name.endsWith('runs without an error')) {
    const what = name.startsWith('model arrangement') ? 'model arrangement' : 'finished code'
    return { reason: `The ${what} stops with an error.` }
  }
  if (name.endsWith(' passes') || name.endsWith(' blocks pass')) {
    return withSeen(
      'The finished answer is marked wrong, so a child who gets it right still cannot pass.'
    )
  }
  // Never the raw detail: it can be a traceback or a checker message.
  return { reason: 'A check failed. Preview the task to see what goes wrong.' }
}

// Why a planned run was not made, when the lesson itself caused it (a real result to keep).
const LESSON_STOPPED_RUN = /did not finish within|still drawing|asked input\(\) question/

function plainReason(reason, numberOf) {
  const r = String(reason ?? '').replace(/^the run could not be made: /, '')
  const limit = r.match(/did not finish within (\d+) seconds/)
  if (limit) {
    const minutes = Number(limit[1]) / 60
    return `the code was still running after ${minutes > 1 ? `${minutes} minutes` : 'a minute'}`
  }
  if (/still drawing/.test(r)) return 'the turtle was still drawing after 2 minutes'
  if (/asked input\(\) question/.test(r)) {
    return 'the code asks the child to type something, which the checker cannot guess'
  }
  const carried = r.match(/carried from task (\S+), which has no complete code/)
  if (carried) {
    const n = numberOf(carried[1])
    return `the starting code comes from ${n ? `task ${n}` : 'another task'}, which has no finished code`
  }
  if (/tasks are not run by lessons ready yet|frozen module/.test(r)) {
    return 'the checker cannot try this kind of task yet'
  }
  if (/Python tests/.test(r)) return 'the checker cannot press Run Tests yet'
  if (/submit-mode/.test(r)) return 'the checker cannot press Submit yet'
  if (/Submit runs nothing/.test(r)) {
    return 'Submit does not run the code, so the checker cannot tell whether it runs without an error'
  }
  if (/own screen is not played/.test(r)) {
    return 'the checker marked its model answer but cannot play the activity itself'
  }
  if (/not one this app knows/.test(r)) return 'this app does not have the activity'
  if (/typed answer is not guessed/.test(r)) return 'the checker cannot guess a typed answer'
  if (/no model answer/.test(r)) return 'there is no model answer to mark'
  if (/calls input\(\)/.test(r)) {
    return 'the code asks the child to type something, which the checker cannot guess'
  }
  if (/child's predictions/.test(r)) {
    return "the checks mark the child's predictions, which the checker cannot make"
  }
  if (/predict mode/.test(r)) return 'Run stays locked until the child fills in their predictions'
  if (/earlier lesson/.test(r)) {
    return "the starting code is the child's own work from an earlier lesson"
  }
  if (/no complete (code|blocks)/.test(r)) {
    return 'there is no finished answer to prove the task can be passed'
  }
  if (/run-time checks|need a run/.test(r)) {
    return 'some checks need the project to run, which the checker cannot do yet'
  }
  if (/does not assemble/.test(r)) return 'the model arrangement does not fit together'
  if (/no completion check/.test(r)) return 'it has no completion check'
  if (/not run|did not finish|no check result appeared|no run finished/.test(r)) {
    return "the checker's run did not finish"
  }
  return 'the checker could not try it'
}

/**
 * Why a task was not checked, in tutor words, and whether it is a kind the checker skips.
 * `numberOf(taskId)`: the task's number in the lesson, for a reason naming another task.
 */
export function plainUnchecked(task, numberOf = () => null) {
  if (task.reason) {
    const reason = plainReason(task.reason, numberOf)
    const kind = reason === 'the checker cannot try this kind of task yet'
    return { reason, ...(kind && task.module ? { module: task.module } : {}) }
  }
  const reasons = (task.checks ?? [])
    .filter((c) => c.status === NOT_CHECKED)
    .map((c) => plainReason(c.reason, numberOf))
  // An unshown hint is the reason only when every run was made (a run not made shows none).
  const hints = (task.hints ?? []).filter((h) => h.status === NOT_CHECKED).length
  if (hints && reasons.length === 0) {
    reasons.push(`${hints === 1 ? 'a hint' : `${hints} hints`} never showed in the checker's runs`)
  }
  return { reason: [...new Set(reasons)].join('; ') || 'not checked' }
}

/** The lessonChecks record for one lesson from its `lessons ready` report. */
export function buildLessonCheckRecord(lesson, report, { fingerprint, now = Date.now() } = {}) {
  const numberOf = new Map(report.tasks.map((t, i) => [String(t.id), i + 1]))
  const taskOf = new Map(report.tasks.map((t) => [String(t.id), t]))
  const ref = (id) => ({
    taskId: taskOf.get(String(id))?.id ?? id,
    taskNumber: numberOf.get(String(id)) ?? null,
    title: taskOf.get(String(id))?.title ?? '',
  })
  const failed = []
  const unchecked = []

  const validation = report.steps.validate
  if (validation.status === FAIL) {
    const [first, ...rest] = validation.errors
    failed.push({
      taskId: null,
      taskNumber: null,
      title: '',
      short: 'a set-up problem',
      reason: `The lesson has a set-up problem: ${first}${rest.length ? ` (and ${rest.length} more)` : ''}`,
    })
  }

  const assets = report.steps.assets
  const pictureTasks = new Set()
  let lessonPictures = 0
  // A picture the server would not answer for proves nothing either way: not checked.
  const unreached = (assets.broken ?? []).filter(serverTrouble).length
  for (const broken of (assets.broken ?? []).filter((b) => !serverTrouble(b))) {
    const ids = (broken.where ?? [])
      .map((w) => String(w).match(/^task (\S+) /)?.[1])
      .filter((id) => id != null && taskOf.has(id))
    if (ids.length) ids.forEach((id) => pictureTasks.add(id))
    else lessonPictures++
  }
  for (const id of pictureTasks) {
    failed.push({ ...ref(id), reason: 'A picture or file in this task does not load.' })
  }
  if (lessonPictures) {
    failed.push({
      taskId: null,
      taskNumber: null,
      title: '',
      short: 'a picture does not load',
      reason: `${lessonPictures === 1 ? 'A picture or file' : `${lessonPictures} pictures or files`} in the lesson do not load.`,
    })
  }

  for (const task of report.tasks) {
    if (task.status === FAIL) {
      const plain = task.checks.filter((c) => c.status === FAIL).map((c) => plainFailure(c, task))
      const reason = [...new Set(plain.map((p) => p.reason))].join(' ')
      const childSees = plain.find((p) => p.childSees)?.childSees
      // A broken picture in the task may already list it: add to that entry.
      let entry = failed.find((f) => String(f.taskId) === String(task.id))
      if (entry) entry.reason = `${reason} ${entry.reason}`
      else failed.push((entry = { ...ref(task.id), reason }))
      if (childSees) entry.childSees = childSees
    } else if (task.status === NOT_CHECKED) {
      unchecked.push({ ...ref(task.id), ...plainUnchecked(task, (id) => numberOf.get(String(id))) })
    }
  }
  const lessonWide = (reason) =>
    unchecked.push({ taskId: null, taskNumber: null, title: '', reason })
  const n = assets.notChecked?.length
  if (n) {
    lessonWide(
      `${n === 1 ? 'A picture uses' : `${n} pictures use`} a path the checker cannot follow.`
    )
  }
  if (unreached) {
    lessonWide(
      `The checker could not fetch ${unreached === 1 ? 'a picture or file' : `${unreached} pictures or files`}, so ${unreached === 1 ? 'it was' : 'they were'} not checked.`
    )
  }
  failed.sort((a, b) => (a.taskNumber ?? 0) - (b.taskNumber ?? 0))
  // A task listed as failed (a broken picture in a task whose runs passed) is not a pass.
  const failedIds = new Set(failed.map((f) => String(f.taskId)))
  const passedCount = report.tasks.filter(
    (t) => t.status === 'pass' && !failedIds.has(String(t.id))
  ).length

  return {
    lessonId: lesson.id,
    // As the report's result, but without pictures the server would not answer for.
    result: failed.length ? 'not_ready' : unchecked.length ? 'not_fully_checked' : 'ready',
    checkedAt: now,
    fingerprint: fingerprint ?? lessonFingerprint(lesson),
    lessonVersion: lesson.version ?? null,
    taskCount: report.summary.tasks,
    passedCount,
    failed,
    unchecked,
    checker: CHECKER,
  }
}

/**
 * What stopped the checker itself in this report (the site down, no Run button, no network):
 * then the report says nothing about the lesson, so no record is written. A run the lesson
 * stopped (a loop that never ends) is a real result and not listed.
 */
export function checkerTrouble(report) {
  const trouble = []
  let verdicts = 0
  let noVerdict = 0
  for (const task of report.tasks ?? []) {
    for (const c of task.checks ?? []) {
      if (c.verdict) verdicts++
      if (c.status !== NOT_CHECKED) continue
      const r = String(c.reason ?? '')
      const made = r.match(/^the run could not be made: (.*)$/)
      if (made && !LESSON_STOPPED_RUN.test(r)) trouble.push(made[1])
      else if (r === 'not run') trouble.push('a planned run was not made')
      else if (r === 'no check result appeared after Run') noVerdict++
    }
  }
  // Not one check result in the whole lesson: the checker has stopped seeing them.
  if (noVerdict && !verdicts) trouble.push('no check result appeared after any Run')
  // No answer, a timeout, a rate limit or a server error says nothing about the picture.
  for (const b of report.steps?.assets?.broken ?? []) {
    if (!serverTrouble(b)) continue
    trouble.push(`could not reach ${b.url} (${b.error ?? `the server answered ${b.status}`})`)
  }
  return [...new Set(trouble)]
}

/**
 * Checks every lesson (drafts only with `includeDrafts`; `only`: these ids, and then no
 * removals). `lessons`: [{ id, ...decoded lesson }] as stored. `runReady(lesson)` returns the
 * `lessons ready` report. `store`: { listIds(), set(id, record), remove(id) }. Writes nothing
 * unless `write`. `skipped`: the steps left out (--no-run, --no-assets); a record written then
 * would say less than the lesson is, so `write` refuses them. A lesson the checker could not
 * finish (see checkerTrouble) is an error: with a proven failure its record is written (the
 * unfinished tasks unchecked); otherwise the old record is kept and marked (store.mark), so
 * Admin stops showing its old result.
 */
export async function checkAllLessons({
  lessons,
  runReady,
  store,
  write = false,
  skipped = [],
  includeDrafts = false,
  only = null,
  now = () => Date.now(),
  log = () => {},
}) {
  if (write && skipped.length) {
    throw new Error(`--write cannot be used with ${skipped.join(' or ')}: run every step`)
  }
  const wanted = only ? new Set(only.map(String)) : null
  const out = { dryRun: !write, checked: [], skippedDrafts: [], errors: [], removed: [] }
  const unfinished = async (lessonId, error) => {
    out.errors.push({ lessonId, error })
    if (!write) return
    try {
      await store.mark(lessonId, { at: now(), error })
    } catch (e) {
      out.errors.push({ lessonId, error: `could not mark its record: ${e.message}` })
    }
  }
  for (const lesson of lessons) {
    if (wanted && !wanted.has(String(lesson.id))) continue
    if (lesson.draft === true && !includeDrafts) {
      out.skippedDrafts.push(lesson.id)
      continue
    }
    log(`Checking ${lesson.id}`)
    try {
      const report = await runReady(lesson)
      const trouble = checkerTrouble(report)
      const record = buildLessonCheckRecord(lesson, report, {
        fingerprint: lessonFingerprint(lesson),
        now: now(),
      })
      if (trouble.length) {
        const error = `the check could not finish: ${trouble.slice(0, 3).join('; ')}${trouble.length > 3 ? ` (and ${trouble.length - 3} more)` : ''}`
        // A proven failure stands; without one the report says nothing about the lesson.
        if (!record.failed.length) {
          await unfinished(lesson.id, error)
          continue
        }
        out.errors.push({ lessonId: lesson.id, error })
      }
      if (write) await store.set(lesson.id, record)
      out.checked.push({
        lessonId: lesson.id,
        result: record.result,
        failed: record.failed.length,
        unchecked: record.unchecked.length,
        ...(write ? {} : { record }),
      })
    } catch (e) {
      await unfinished(lesson.id, e.message)
    }
  }
  const ids = new Set(lessons.map((l) => String(l.id)))
  for (const id of wanted ?? []) {
    if (!ids.has(id)) out.errors.push({ lessonId: id, error: 'no lesson has this id' })
  }
  if (!wanted) {
    try {
      for (const id of await store.listIds()) {
        if (ids.has(String(id))) continue
        if (write) await store.remove(id)
        out.removed.push(id)
      }
    } catch (e) {
      out.errors.push({ lessonId: null, error: `could not remove old records: ${e.message}` })
    }
  }
  return out
}
