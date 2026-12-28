import { describe, expect, it } from 'vitest'
import {
  copyList,
  currentTask,
  cuttingFile,
  markYourGo,
  newRecording,
  reachTask,
  startRecording,
  stopRecording,
  taskStarts,
} from '../recording'

const T0 = Date.parse('2026-12-30T10:00:00Z')
const sec = (n) => T0 + n * 1000
const lesson = {
  title: 'Loops',
  tasks: [
    { id: 1, title: 'Count to five' },
    { id: 2, title: 'Class chat', taskMode: 'live' },
    { id: 'g', type: 'group', subtasks: [{ id: 3, title: 'Count in twos', taskMode: 'solo' }] },
    { id: 4, title: 'Countdown' },
  ],
}
const start = () => startRecording(newRecording(lesson, 'loops-1', sec(-90)), T0)
const starts = (rec) => taskStarts(rec).map((t) => [t.taskId, (t.startMs - T0) / 1000])

describe('recording times', () => {
  it('lists solo tasks only and starts on the first', () => {
    const rec = start()
    expect(rec.tasks.map((t) => t.taskId)).toEqual([1, 3, 4])
    expect(currentTask(rec)).toMatchObject({ taskId: 1, number: 1 })
  })

  it('writes the file rec-cut reads: epoch start and end per task, in time order', () => {
    let rec = reachTask(start(), 3, sec(60))
    rec = markYourGo(rec, sec(75))
    rec = stopRecording(reachTask(rec, 4, sec(120)), sec(200))
    const file = JSON.parse(cuttingFile(rec))
    expect(file).toMatchObject({ lessonId: 'loops-1', recordPressedMs: T0, stoppedMs: sec(200) })
    expect(file.tasks[1]).toEqual({
      taskId: 3,
      title: 'Count in twos',
      startMs: sec(60),
      endMs: sec(120),
      startSeconds: 60,
      startClock: new Date(sec(60)).toLocaleTimeString('en-GB'),
      yourGoMs: sec(75),
      yourGoSeconds: 15 + 60,
    })
    expect(file.tasks[0]).toMatchObject({ endMs: sec(60), yourGoMs: null, yourGoSeconds: null })
    expect(file.tasks[2]).toMatchObject({ endMs: sec(200) })
    expect(copyList(rec)).toBe(
      '1. Count to five  0:00\n2. Count in twos  1:00  (your go 1:15)\n3. Countdown  2:00'
    )
  })

  it('keeps no time before Start: the task on screen then is the first, 3-second rule and all', () => {
    let rec = reachTask(newRecording(lesson, 'loops-1', sec(-90)), 3, sec(-30))
    expect(rec).toMatchObject({ startedAt: null, visits: [{ taskId: 3, at: null }] })
    rec = startRecording(rec, T0)
    expect(startRecording(rec, sec(5))).toBe(rec)
    expect(starts(stopRecording(reachTask(rec, 1, sec(20)), sec(60)))).toEqual([
      [3, 0],
      [1, 20],
    ])
    expect(starts(stopRecording(reachTask(rec, 1, sec(2)), sec(60)))).toEqual([[1, 2]])
  })

  it('going back keeps the first start and adds no second entry', () => {
    let rec = reachTask(start(), 3, sec(60))
    rec = reachTask(rec, 1, sec(90))
    rec = stopRecording(reachTask(rec, 4, sec(120)), sec(200))
    expect(starts(rec)).toEqual([
      [1, 0],
      [3, 60],
      [4, 120],
    ])
  })

  it('a task passed through in under 3 seconds counts from when you really land on it', () => {
    let rec = reachTask(start(), 3, sec(60))
    rec = reachTask(rec, 4, sec(61))
    rec = reachTask(rec, 3, sec(62))
    rec = stopRecording(rec, sec(200))
    expect(starts(rec)).toEqual([
      [1, 0],
      [3, 62],
    ])
  })

  it('ignores a repeat, an unknown task and anything after Stop', () => {
    const rec = start()
    expect(reachTask(rec, 1, sec(5))).toBe(rec)
    expect(reachTask(rec, 2, sec(5))).toBe(rec)
    const done = stopRecording(rec, sec(10))
    expect(reachTask(done, 3, sec(20))).toBe(done)
    expect(markYourGo(done, sec(20))).toBe(done)
    expect(stopRecording(done, sec(20))).toBe(done)
  })
})
