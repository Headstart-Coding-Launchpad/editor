import { filterTasksByMode, flattenTasks, getEffectiveTaskMode } from '../../shared/taskUtils'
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
 * was not recorded or still is: { byTask: { taskId: filmed or not }, tasks, slides, unsure,
 * hasLesson }. `tasks` and `slides` are what was not filmed, as { number, title }. What only a
 * class or only solo children get is left out. The report cannot tell those, nor the slides or
 * any number: that comes from the lesson. Without it, only the tasks the class went to count.
 */
export function filmedTasks(report, lesson) {
  const files = report?.recording?.files ?? []
  if (!files.length || files.some((file) => !file.stoppedAt)) return null
  const ms = filmedMs(files)
  const isFilmed = (id, least) => (ms[id] ?? 0) >= least

  const hasLesson = !!lesson?.tasks
  const inClass = flattenTasks(filterTasksByMode(lesson?.tasks, 'live'))
  const numberOf = (id) => inClass.findIndex((task) => String(task.id) === String(id)) + 1 || null
  const named = (id, title) => ({ number: numberOf(id), title })
  const needsVideo = (task) => getEffectiveTaskMode(task) === 'both'
  const noVideo = new Set(
    flattenTasks(lesson?.tasks).flatMap((task) => (needsVideo(task) ? [] : String(task.id)))
  )
  const visits = [...(report.taskTimeline ?? []), ...files.flatMap((file) => file.marks)]
  const wentTo = new Set(visits.map(({ taskId }) => String(taskId)))
  const counts = (id) => (hasLesson ? !noVideo.has(id) : wentTo.has(id))

  const summary = (report.taskSummary ?? []).filter((task) => counts(String(task.taskId)))
  const byTask = Object.fromEntries(
    summary.map(({ taskId }) => [taskId, isFilmed(taskId, TASK_MS)])
  )
  const slides = inClass.filter((task) => task.taskType === 'information' && needsVideo(task))
  return {
    byTask,
    tasks: summary.filter((t) => !byTask[t.taskId]).map((t) => named(t.taskId, t.title)),
    slides: slides
      .filter((t) => !isFilmed(t.id, SLIDE_MS))
      .map((t) => named(t.id, t.title || 'Untitled')),
    unsure: files.some((file) => file.unsure),
    hasLesson,
  }
}
