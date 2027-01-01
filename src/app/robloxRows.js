// A Roblox lesson on the tutor's page (docs/architecture/roblox-panel.md): what each row of the
// students panel says, the task list's counts, and the marks for quizzes answered in the panel.
// Pure and Node-safe.
import { getTaskActivity } from '../activities/registry.pure.js'
import { readActivityAnswer } from '../activities/state.js'
import { readAnswerDraft } from '../shared/answerDrafts.js'
import { quizOptionDescription } from '../shared/quizPictureOptions.js'
import { isOldPanel, isPanelStudent } from '../shared/roblox/classCode.js'
import { isRobloxLesson, panelProgress, panelScreen } from '../shared/roblox/lesson.js'
import { plainLine } from '../shared/roblox/plainLine.js'
import { flattenTasks } from '../shared/taskUtils.js'

const RED = 'var(--colour-error)'
const NO_WORDS = { text: '' }

function stuckNote({ ticks, ticked }) {
  const at = ticks.indexOf(false)
  if (at < 0) return `All ${ticked} steps ticked`
  return at === 0
    ? `Stuck at step 1 of ${ticks.length}`
    : `Stuck after step ${at} of ${ticks.length}`
}

// "Check my work" was pressed in the panel, or not yet. A pass outlasts the check fields, which
// every move of the class clears.
function checkedRow(student, stub, progress, state) {
  if (progress.saysDone || state.status === 'finished') {
    return { state: { ...state, status: 'finished' }, stub, words: { text: 'Passed' } }
  }
  if (state.status === 'error') {
    return { state, stub, words: { text: 'Typo', title: student.lastRunError } }
  }
  if (state.status === 'failed') return { state, stub, words: { text: 'Not yet' }, colour: RED }
  return { state, stub, ...(state.status === 'online' ? { words: NO_WORDS } : {}) }
}

function studioRow(student, task, state) {
  const help = state.status === 'help'
  if (!isPanelStudent(student)) {
    // Doing the steps in Studio takes them off this tab, so Away would always be on.
    const here = state.presence === 'away' ? { ...state, presence: 'online' } : state
    return {
      state: here.status === 'away' ? { ...here, status: 'online' } : here,
      stub: 'on the website',
    }
  }
  const progress = panelProgress(student, task)
  const stub = `${progress.ticked}/${progress.ticks.length} steps`
  if (help) return { state, stub, note: stuckNote(progress) }
  if (task.check && !isOldPanel(student, '1.3')) return checkedRow(student, stub, progress, state)
  if (!progress.saysDone) return { state, stub, ...(student.online ? { words: NO_WORDS } : {}) }
  const title = 'Pressed I’ve done it. Their own word: nothing is checked'
  return { state: { ...state, status: 'says_done' }, stub, words: { text: 'Says done', title } }
}

// The words of a quiz answer: the option's text, or what they typed.
function answerWords(task, raw) {
  const answer = readActivityAnswer(task, raw)
  const option = (task.options ?? []).find(({ id }) => id === answer)
  return plainLine(option ? quizOptionDescription(option) : String(raw ?? ''))
}

// `mark` says how the answer stands whatever else the row is saying (they may be asking for help).
function quizRow(student, task, state, isShort) {
  const draft = readAnswerDraft(student, task.id)
  const sent = student.lastRunStatus != null && !!student.currentAnswer
  // The panel's short answer can be changed after a miss: what is being typed is the news.
  const changing = isShort && isPanelStudent(student) && !!draft && student.checkPassed === false
  if (!sent || changing) {
    const mark = draft ? (isShort ? 'not submitted' : 'choosing') : null
    const words = draft ? { text: mark, title: 'Not submitted yet' } : NO_WORDS
    const now = changing && state.status === 'failed' ? { ...state, status: 'online' } : state
    const quiet = now.status === 'online'
    return { state: now, stub: draft ?? 'not answered yet', mark, ...(quiet ? { words } : {}) }
  }
  const stub = answerWords(task, student.currentAnswer)
  const passed = student.checkOverridePushedAt ? student.checkOverridePassed : student.checkPassed
  const mark = passed == null ? 'Submitted' : passed ? 'Right' : 'Not yet'
  if (state.status === 'finished') return { state, stub, mark, words: { text: 'Right' } }
  if (state.status !== 'failed') return { state, stub, mark }
  if (passed == null) {
    return { state: { ...state, status: 'online' }, stub, mark, words: { text: mark } }
  }
  return { state, stub, mark, words: { text: 'Not yet' }, colour: RED }
}

/**
 * A student's row in a Roblox lesson: { state, stub, words, note, colour, mark }, `state` being
 * studentList.js's classifyStudentRow. Only { state }, unchanged, for any other task or lesson.
 */
export function robloxRow(student, { lesson, task, state }) {
  if (!task || !isRobloxLesson(lesson)) return { state }
  const screen = panelScreen(lesson, task)
  if (screen === 'studio') return studioRow(student, task, state)
  if (screen !== 'choice' && screen !== 'answer') return { state }
  return quizRow(student, task, state, screen === 'answer')
}

/** A Roblox task's line in the task list, or undefined for the usual one. */
export function robloxTaskLine(lesson, task, students, isCurrent) {
  if (panelScreen(lesson, task) !== 'studio') return undefined
  const done = students.filter((student) => panelProgress(student, task).saysDone)
  const says = (count) => `${count} ${count === 1 ? 'says' : 'say'} done`
  const here = `${students.filter((student) => student.online).length} here`
  if (!task.check) {
    if (!isCurrent) return done.length ? `${done.length} done` : null
    return `${says(done.length)} · ${here}`
  }
  // An older panel cannot check: its "I've done it" is the child's own word.
  const said = done.filter((student) => isOldPanel(student, '1.3')).length
  const passed = done.length - said
  const parts = [(passed || (isCurrent && !said)) && `${passed} passed`, said && says(said)]
  if (isCurrent) parts.push(here)
  return parts.filter(Boolean).join(' · ') || null
}

/**
 * The marks to write for quizzes answered in the panel, which holds no answers: paths under the
 * session, {} when all is marked. Website students are marked by their own page.
 */
export function gradePanelWork(lesson, session, timestamp) {
  const marks = {}
  const tasks = flattenTasks(lesson?.tasks ?? [])
  const grade = (task, raw) =>
    getTaskActivity(task).grade(task, readActivityAnswer(task, raw)).passed === true
  const isQuiz = (task) =>
    ['choice', 'answer'].includes(panelScreen(lesson, task)) && getTaskActivity(task).isGraded(task)
  for (const [id, student] of Object.entries(session?.students ?? {})) {
    if (!isPanelStudent(student)) continue
    const now = tasks.find((task) => String(task.id) === String(session.currentTaskId))
    const locked = student.lastRunStatus === 'submitted' && student.currentAnswer != null
    // A lock pressed just as the class moved on lands on the next question. Only the attempt the
    // panel logs, under the question it was on, says which one the answer is for.
    const logged = Object.values(session.attemptLog?.[id]?.[now?.id] ?? {}).some(
      (attempt) =>
        attempt?.submission === student.currentAnswer && attempt.loggedAt >= student.lastRunAt
    )
    if (locked && logged && student.checkPassed == null && isQuiz(now)) {
      marks[`students/${id}/checkPassed`] = grade(now, student.currentAnswer)
    }
    for (const [taskId, attempts] of Object.entries(session.attemptLog?.[id] ?? {})) {
      const task = tasks.find((candidate) => String(candidate.id) === taskId)
      if (!task || !isQuiz(task)) continue
      for (const [key, attempt] of Object.entries(attempts ?? {})) {
        if (!attempt || attempt.passed != null) continue
        const passed = grade(task, attempt.submission)
        const path = `attemptLog/${id}/${taskId}/${key}`
        marks[`${path}/passed`] = passed
        if (passed) marks[`${path}/passedAt`] = timestamp
      }
    }
  }
  return marks
}
