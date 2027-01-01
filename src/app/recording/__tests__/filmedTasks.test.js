import { describe, expect, it } from 'vitest'
import { filmedTasks } from '../filmedTasks'

const S = 1000
const mark = (seconds, taskId, is) => ({ at: seconds * S, taskId, is })
const file = (marks, { end = 1000, ...extra } = {}) => ({
  startedAt: 0,
  stoppedAt: end * S,
  pauses: [],
  marks,
  ...extra,
})
const task = (taskId) => ({ taskId, title: `Task ${taskId}` })
const reportOf = (files, taskIds = [1], extra = {}) => ({
  taskSummary: taskIds.map(task),
  recording: { files },
  ...extra,
})
const isFilmed = (...files) => filmedTasks(reportOf(files), null).byTask[1]
const end = (seconds) => mark(seconds, 1, 'theirGo')

describe('what counts as filmed', () => {
  it('is 20 seconds of explaining or showing how it is done', () => {
    expect(isFilmed(file([mark(0, 1, 'explain'), end(20)]))).toBe(true)
    expect(isFilmed(file([mark(0, 1, 'explain'), end(19.9)]))).toBe(false)
    expect(isFilmed(file([mark(0, 1, 'demo')], { end: 20 }))).toBe(true)
  })

  it('is never their go, a pause, a child’s work or the wrong scene', () => {
    for (const is of ['theirGo', 'paused', 'childWork', 'wrongScene'])
      expect(isFilmed(file([mark(0, 1, is)]))).toBe(false)
  })

  it('adds up over visits and files', () => {
    const visits = [mark(0, 1, 'explain'), mark(10, 2, 'explain'), mark(60, 1, 'demo'), end(70)]
    expect(isFilmed(file(visits))).toBe(true)
    const part = file([mark(0, 1, 'explain'), end(10)])
    expect(isFilmed(part)).toBe(false)
    expect(isFilmed(part, part)).toBe(true)
  })

  it('leaves out the time OBS was paused, only where it was', () => {
    const marks = [mark(0, 1, 'explain'), end(30)]
    const pause = (at, until) => ({ pauses: [{ at: at * S, until: until * S }] })
    expect(isFilmed(file(marks, pause(5, 20)))).toBe(false)
    expect(isFilmed(file(marks, pause(25, 90)))).toBe(true) // 5 s of it in the explaining
  })
})

describe('which tasks', () => {
  const info = (id, extra) => ({ id, taskType: 'information', title: `Slide ${id}`, ...extra })
  const lesson = {
    tasks: [
      info(1),
      { type: 'group', id: 'g', subtasks: [{ id: 2 }, { id: 3, taskMode: 'solo' }] },
      { id: 4 },
      info(5),
      info(6, { taskMode: 'solo' }),
    ],
  }

  it('numbers them as the class sees them, without the tasks only solo children get', () => {
    const marks = [mark(0, 1, 'explain'), mark(5, 5, 'explain'), mark(9.9, 2, 'theirGo')]
    expect(filmedTasks(reportOf([file(marks)], [2, 3, 4]), lesson)).toEqual({
      byTask: { 2: false, 4: false },
      tasks: [
        { number: 2, title: 'Task 2' },
        { number: 3, title: 'Task 4' },
      ],
      slides: [{ number: 4, title: 'Slide 5' }],
      unsure: false,
      hasLesson: true,
    })
  })

  it('has a name but no number for a task taken out of the lesson since', () => {
    const { tasks } = filmedTasks(reportOf([file([])], [9]), lesson)
    expect(tasks).toEqual([{ number: null, title: 'Task 9' }])
  })

  it('leaves out what only a class gets, which needs no video, but counts it in the numbers', () => {
    const live = {
      tasks: [
        { id: 1, taskMode: 'live' },
        info(2, { taskMode: 'live' }),
        { id: 3 },
        info(4, { informationType: 'badges' }),
      ],
    }
    expect(filmedTasks(reportOf([file([])], [1, 3]), live)).toMatchObject({
      byTask: { 3: false },
      tasks: [{ number: 3, title: 'Task 3' }],
      slides: [],
    })
  })

  it('without the lesson, says nothing of tasks the class never went to, or of slides', () => {
    const taskTimeline = [1, 2, 5].map((taskId) => ({ taskId, startedAt: 1 }))
    const marks = [mark(0, 1, 'explain'), mark(5, 4, 'theirGo')]
    const report = reportOf([file(marks)], [2, 3, 4], { taskTimeline })
    expect(filmedTasks(report, null)).toMatchObject({
      byTask: { 2: false, 4: false },
      tasks: [{ title: 'Task 2' }, { title: 'Task 4' }],
      slides: [],
    })
  })
})

it('is null for a class not recorded, or still being recorded', () => {
  expect(filmedTasks({ taskSummary: [task(1)] }, null)).toBeNull()
  expect(filmedTasks(null, null)).toBeNull()
  expect(filmedTasks(reportOf([file([], { stoppedAt: null })]), null)).toBeNull()
})

it('says when a file’s pauses may be wrong', () => {
  expect(filmedTasks(reportOf([file([], { unsure: true }), file([])]), null).unsure).toBe(true)
})
