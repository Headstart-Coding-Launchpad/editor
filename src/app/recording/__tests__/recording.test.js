import { describe, expect, it } from 'vitest'
import {
  copyList,
  currentTask,
  cuttingFile,
  endStale,
  followObs,
  markYourGo,
  newRecording,
  reachTask,
  restartTask,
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

  // Ryan 29 Dec: the goodbye on the end screen is its own slot, not part of the last task.
  it('gives the Lesson complete screen its own slot at the end', () => {
    let rec = reachTask(start(), 4, sec(60))
    rec = reachTask(rec, 'lesson-complete', sec(90))
    rec = stopRecording(reachTask(rec, 'lesson-complete', sec(95)), sec(120))
    expect(starts(rec)).toEqual([
      [1, 0],
      [4, 60],
      ['lesson-complete', 90],
    ])
    const { tasks } = JSON.parse(cuttingFile(rec))
    expect(tasks[1]).toMatchObject({ endMs: sec(90) })
    expect(tasks[2]).toMatchObject({ title: 'Lesson complete', endMs: sec(120) })
  })

  it('drops an end screen left within 3 seconds', () => {
    let rec = reachTask(start(), 4, sec(10))
    rec = reachTask(reachTask(rec, 'lesson-complete', sec(60)), 4, sec(61))
    expect(starts(stopRecording(rec, sec(300)))).toEqual([
      [1, 0],
      [4, 10],
    ])
    rec = stopRecording(reachTask(rec, 'lesson-complete', sec(200)), sec(300))
    expect(starts(rec).at(-1)).toEqual(['lesson-complete', 200])
  })

  it('keeps the end slot when an earlier task is restarted', () => {
    let rec = reachTask(reachTask(start(), 4, sec(10)), 'lesson-complete', sec(30))
    rec = restartTask(reachTask(rec, 1, sec(50)), sec(60))
    expect(starts(stopRecording(rec, sec(90)))).toEqual([
      [4, 10],
      ['lesson-complete', 30],
      [1, 60],
    ])
  })

  it('cuts the goodbye too when the last task is restarted', () => {
    let rec = reachTask(reachTask(start(), 4, sec(10)), 'lesson-complete', sec(30))
    expect(currentTask(rec)).toMatchObject({ taskId: 4 })
    expect(markYourGo(rec, sec(35))).toBe(rec)
    rec = stopRecording(restartTask(rec, sec(40)), sec(60))
    expect(starts(rec)).toEqual([
      [1, 0],
      [4, 40],
    ])
    expect(JSON.parse(cuttingFile(rec)).cuts.map((c) => c.title)).toEqual([
      'Countdown',
      'Lesson complete',
    ])
  })

  it('ends a recording never stopped after its end slot', () => {
    const rec = endStale(reachTask(start(), 'lesson-complete', sec(30)))
    expect(rec.stoppedAt).toBe(sec(90))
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

  describe('Restart task', () => {
    const cuts = (rec) =>
      JSON.parse(cuttingFile(rec)).cuts.map((c) => [c.taskId, c.startSeconds, c.endSeconds])
    const ends = (rec) => taskStarts(rec).map((t) => (t.endMs - T0) / 1000)

    it('starts the task again at the press, clears its "your go" and lists the span to cut', () => {
      let rec = markYourGo(start(), sec(20))
      rec = markYourGo(reachTask(rec, 3, sec(60)), sec(65))
      rec = restartTask(rec, sec(70))
      expect(currentTask(rec)).toMatchObject({ taskId: 3 })
      expect(Object.keys(rec.goes)).toEqual(['1'])
      rec = stopRecording(reachTask(rec, 4, sec(120)), sec(200))
      expect(starts(rec)).toEqual([
        [1, 0],
        [3, 70],
        [4, 120],
      ])
      // The bad take is not the end of the task before it.
      expect(ends(rec)).toEqual([60, 120, 200])
      expect(JSON.parse(cuttingFile(rec)).cuts).toEqual([
        {
          taskId: 3,
          title: 'Count in twos',
          startMs: sec(60),
          endMs: sec(70),
          startSeconds: 60,
          endSeconds: 70,
        },
      ])
      expect(copyList(rec)).toContain('\nCut (restarted): 2. Count in twos  1:00 to 1:10')
    })

    it('on the first task and pressed again and again is one cut, however quick the last press', () => {
      let rec = restartTask(restartTask(start(), sec(30)), sec(45))
      rec = restartTask(rec, sec(46))
      rec = stopRecording(reachTask(rec, 3, sec(48)), sec(90))
      expect(cuts(rec)).toEqual([[1, 0, 46]])
      expect(starts(rec)).toEqual([
        [1, 46],
        [3, 48],
      ])
    })

    it('after going Back cuts every earlier take of that task and nothing of the others', () => {
      let rec = reachTask(reachTask(start(), 3, sec(60)), 4, sec(120))
      rec = restartTask(reachTask(rec, 3, sec(130)), sec(140))
      rec = stopRecording(rec, sec(200))
      expect(cuts(rec)).toEqual([
        [3, 60, 120],
        [3, 130, 140],
      ])
      expect(starts(rec)).toEqual([
        [1, 0],
        [4, 120],
        [3, 140],
      ])
      expect(ends(rec)).toEqual([60, 130, 200])
    })

    it('does nothing before Start or after Stop, and no restart leaves no cuts', () => {
      const waiting = newRecording(lesson, 'loops-1', sec(-90))
      expect(restartTask(waiting, sec(-5))).toBe(waiting)
      const done = stopRecording(start(), sec(10))
      expect(restartTask(done, sec(20))).toBe(done)
      expect(cuts(done)).toEqual([])
      expect(copyList(done)).not.toMatch(/Cut/)
    })
  })

  describe('pauses', () => {
    const paused = (rec, from, to) => followObs(followObs(rec, 'paused', sec(from)), 'on', sec(to))
    const seconds = (rec) =>
      JSON.parse(cuttingFile(rec)).tasks.map((t) => [t.taskId, t.startSeconds])

    it('takes every pause out, however long, and a repeat of the same news changes nothing', () => {
      let rec = paused(start(), 10, 100)
      expect(followObs(rec, 'on', sec(101))).toBe(rec)
      rec = followObs(reachTask(rec, 3, sec(120)), 'paused', sec(120))
      expect(followObs(rec, 'paused', sec(125))).toBe(rec)
      rec = followObs(rec, 'on', sec(180))
      rec = stopRecording(markYourGo(rec, sec(190)), sec(210))
      expect(seconds(rec)).toEqual([
        [1, 0],
        [3, 30],
      ])
      expect(copyList(rec)).toBe('1. Count to five  0:00\n2. Count in twos  0:30  (your go 0:40)')
      const file = JSON.parse(cuttingFile(rec))
      expect(file).toMatchObject({ pausedMs: 150000, stoppedMs: sec(60) })
      expect(file).not.toHaveProperty('obsFileStartMs') // OBS never told us
    })

    it('a task only looked at while paused is not in the file, nor is a take restarted there', () => {
      let rec = followObs(reachTask(start(), 3, sec(60)), 'paused', sec(60))
      rec = reachTask(rec, 4, sec(70))
      rec = restartTask(restartTask(rec, sec(80)), sec(85))
      rec = stopRecording(followObs(rec, 'on', sec(90)), sec(120))
      expect(seconds(rec)).toEqual([
        [1, 0],
        [4, 60],
      ])
      expect(JSON.parse(cuttingFile(rec)).cuts).toEqual([])
    })

    it('a stop while still paused ends where the pause began', () => {
      const rec = stopRecording(followObs(start(), 'paused', sec(30)), sec(500))
      expect(JSON.parse(cuttingFile(rec))).toMatchObject({ stoppedMs: sec(30), pausedMs: 470000 })
    })
  })

  describe('the code a script starts from', () => {
    const script = (add) => [{ say: 'Type this.', ...(add && { add }) }]
    const had = (...tasks) => newRecording({ tasks }, 'l', T0).tasks.at(-1).had
    const stage = (role, code) => ({ role, code })

    it('is the editor’s starter: a starter stage first, then starterCode', () => {
      const codeStages = [stage('starter', 'staged')]
      expect(had({ id: 1, script: script(), codeStages, starterCode: 'old' })).toBe('staged')
      expect(had({ id: 1, script: script(), codeStages })).toBe('staged')
      expect(had({ id: 1, script: script(), starterCode: 'old' })).toBe('old')
    })

    it('carried, is the last scripted add back along the chain', () => {
      const first = { id: 1, script: script('typed'), completeCode: 'done' }
      const middle = { id: 2, carryCodeFrom: 1, completeCode: 'middle done' }
      expect(had(first, middle, { id: 3, carryCodeFrom: 2, script: script() })).toBe('typed')
    })

    it('follows Scratch’s carried blocks the same way', () => {
      const first = { id: 1, script: script('when flag clicked') }
      expect(had(first, { id: 2, carryBlocksFrom: 1, script: script() })).toBe('when flag clicked')
    })

    it('carried with no script behind it, is the source’s complete code, then its starter', () => {
      const next = { id: 2, carryCodeFrom: 1, script: script(), starterCode: 'mine' }
      const codeStages = [stage('starter', 'begin'), stage('complete', 'done')]
      expect(had({ id: 1, codeStages }, next)).toBe('done')
      expect(had({ id: 1, completeCode: 'done', starterCode: 'begin' }, next)).toBe('done')
      expect(had({ id: 1, codeStages: codeStages.slice(0, 1) }, next)).toBe('begin')
      // A loop of carries ends.
      expect(had({ id: 1, carryCodeFrom: 2, completeCode: 'done' }, next)).toBe('done')
    })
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
