import { filterTasksByMode, flattenTasks } from '../../shared/taskUtils'
import { RECORDS } from './classRecording'
import { unpaused } from './recording'

// Filmed for less than this, a task was skipped over, not filmed.
const TASK_MS = 20_000
const SLIDE_MS = 5_000

/** { taskId: ms of it in the video }, over every visit and file. Their go is not in it. */
function filmedMs(files) {
  const ms = {}
  for (const file of files) {
    file.marks.forEach(({ at, taskId, is }, i) => {
      if (!RECORDS[is]) return
      const until = file.marks[i + 1]?.at ?? file.stoppedAt
      ms[taskId] = (ms[taskId] ?? 0) + unpaused(file, until) - unpaused(file, at)
    })
  }
  return ms
}

/**
 * Which of the class's tasks were filmed (docs/architecture/class-recording.md), or null when it
 * was not recorded or still is: { byTask: { taskId: filmed or not }, tasks, slides, unsure }.
 * `tasks` and `slides` are what was not filmed, as { number, title }. The report has every task's
 * name but not its number, and of the slides only the ids of those the class went to: the rest
 * comes from the lesson, when there is one.
 */
export function filmedTasks(report, lesson) {
  const files = report?.recording?.files ?? []
  if (!files.length || files.some((file) => !file.stoppedAt)) return null
  const ms = filmedMs(files)
  const isFilmed = (id, least) => (ms[id] ?? 0) >= least

  const inLesson = flattenTasks(lesson?.tasks)
  const inClass = flattenTasks(filterTasksByMode(lesson?.tasks, 'live'))
  const numberOf = (id) => inClass.findIndex((task) => String(task.id) === String(id)) + 1 || null
  const soloOnly = (id) => !numberOf(id) && inLesson.some((task) => String(task.id) === String(id))
  const named = (id, title) => ({ number: numberOf(id), title })

  const summary = (report.taskSummary ?? []).filter((task) => !soloOnly(task.taskId))
  const byTask = Object.fromEntries(
    summary.map(({ taskId }) => [taskId, isFilmed(taskId, TASK_MS)])
  )
  const wentTo = new Set((report.taskTimeline ?? []).map(({ taskId }) => String(taskId)))
  const slides = lesson
    ? inClass.filter((task) => task.taskType === 'information')
    : [...wentTo].filter((id) => !(id in byTask)).map((id) => ({ id }))
  return {
    byTask,
    tasks: summary.filter((t) => !byTask[t.taskId]).map((t) => named(t.taskId, t.title)),
    slides: slides.filter((t) => !isFilmed(t.id, SLIDE_MS)).map((t) => named(t.id, t.title)),
    unsure: files.some((file) => file.unsure),
  }
}
