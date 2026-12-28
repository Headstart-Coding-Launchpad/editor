// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { validateLesson, normalizeTasksForExport } from '../../builder/lessonUtils.js'
import { commonTaskFields } from '../../builder/taskFormat.js'
import { validateLessonForMcp } from '../../../cli/validate.mjs'
import { buildLessonFork } from '../lessonForks.js'
import { getTaskRecording, parseRecordingTime, wholeRecording } from '../recordingPart.js'

const REC = 'https://youtu.be/dQw4w9WgXcQ'
const lessonWith = (recordingPart, extra) => ({
  id: 'loops',
  type: 'python',
  title: 'Loops',
  description: 'Loops',
  recordingUrl: REC,
  tasks: [{ id: 1, title: 'One', explainer: 'Go.', starterCode: 'print(1)\n', recordingPart }],
  ...extra,
})

describe('recordingPart', () => {
  it.each([
    [754, 754],
    [0, 0],
    ['12:34', 754],
    ['1:02:05', 3725],
    ['0:75', null],
    ['1:75:00', null],
    ['754', null],
    [-1, null],
    [NaN, null],
    [undefined, null],
  ])('reads the time %s as %s', (value, seconds) => {
    expect(parseRecordingTime(value)).toBe(seconds)
  })

  it('gives a player only to a task with a usable part and a video', () => {
    const task = { recordingPart: { start: '1:00', end: 90 } }
    expect(getTaskRecording(task, REC)).toEqual({
      videoId: 'dQw4w9WgXcQ',
      part: { start: 60, end: 90 },
    })
    expect(getTaskRecording(task, '')).toBeNull()
    expect(getTaskRecording({}, REC)).toBeNull()
    expect(getTaskRecording({ recordingPart: { start: 90, end: 60 } }, REC)).toBeNull()
  })

  it('splits the part at a pause, ignoring one outside it', () => {
    const get = (pause) =>
      getTaskRecording({ recordingPart: { start: 60, pause, end: 150 } }, REC).part
    expect(get('1:40')).toEqual({ start: 60, pause: 100, end: 150 })
    expect(get(60)).toEqual({ start: 60, end: 150 })
    expect(get(150)).toEqual({ start: 60, end: 150 })
  })

  it('leaves the whole recording to lessons with no parts, looking inside groups', () => {
    const part = { recordingPart: { start: 1, end: 2 } }
    const group = (task) => ({ recordingUrl: REC, tasks: [{ type: 'group', subtasks: [task] }] })
    expect(wholeRecording(group({ id: 1 }))).toBe(REC)
    expect(wholeRecording(group({ id: 1, ...part }))).toBeNull()
    // A part no child working alone can reach doesn't take the video away.
    expect(wholeRecording(group({ id: 1, taskMode: 'live', ...part }))).toBe(REC)
  })

  it.each([
    ['a code task', { starterCode: 'print(1)' }],
    ['an information task', { taskType: 'information' }],
    ['a quiz', { taskType: 'quiz', quizType: 'multiple_choice', options: [] }],
  ])('survives a Builder save on %s, and a format switch', (_name, extra) => {
    const recordingPart = { start: '1:00', end: '1:42' }
    const task = { id: 5, title: 'T', explainer: 'E', recordingPart, ...extra }
    expect(normalizeTasksForExport([task])[0].recordingPart).toEqual(recordingPart)
    expect(commonTaskFields(task).recordingPart).toEqual(recordingPart)
  })
})

describe.each([
  ['Builder', validateLesson],
  ['CLI', validateLessonForMcp],
])('%s recordingPart validation', (_name, validate) => {
  const about = (list) => list.filter((message) => message.includes('recordingPart'))

  it.each([
    undefined,
    { start: 0, end: 30 },
    { start: '12:34', end: '13:16' },
    { start: '1:00', pause: 90, end: '2:00' },
  ])('accepts %j', (part) => {
    const { errors, warnings } = validate(lessonWith(part))
    expect(about([...errors, ...warnings])).toEqual([])
  })

  it.each([
    ['12:34', 'must be { start, end }'],
    [{ start: 5 }, 'start and end must be seconds (754) or a clock time ("12:34")'],
    [{ start: 'soon', end: 9 }, 'start and end must be seconds (754) or a clock time ("12:34")'],
    [{ start: 60, end: '1:00' }, 'end must be after its start'],
    [{ start: 1, pause: 'soon', end: 9 }, 'pause must be seconds (754) or a clock time ("12:34")'],
    [{ start: 1, pause: 1, end: 9 }, 'pause must be after its start and before its end'],
    [{ start: 1, pause: 9, end: 9 }, 'pause must be after its start and before its end'],
  ])('rejects %j', (part, message) => {
    expect(validate(lessonWith(part)).errors).toContain(`Task 1 recordingPart ${message}`)
  })

  it('warns about unknown fields and a lesson with no video', () => {
    const part = { start: 1, end: 2, url: 'x' }
    const { errors, warnings } = validate(lessonWith(part, { recordingUrl: '' }))
    expect(about(errors)).toEqual([])
    expect(about(warnings)).toEqual([
      'Task 1 recordingPart has unknown fields (url); they are ignored',
      'Task 1 has a recordingPart, but the lesson has no recordingUrl to play',
    ])
  })
})

describe('a class fork with its own video', () => {
  const stock = lessonWith({ start: 1, end: 2 }, { id: 'loops', title: 'Loops' })
  const fork = () => buildLessonFork(stock, { id: 'maple', name: 'Maple' })

  it('plays the stock parts while it keeps the stock video, however the link is written', () => {
    const lesson = { ...fork(), recordingUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }
    expect(getTaskRecording(lesson.tasks[0], lesson.recordingUrl)).not.toBeNull()
    expect(wholeRecording(lesson)).toBeNull()
  })

  it('ignores parts timed on another video, and keeps the whole-class player', () => {
    const lesson = { ...fork(), recordingUrl: 'https://youtu.be/bbbbbbbbbbb' }
    expect(getTaskRecording(lesson.tasks[0], lesson.recordingUrl)).toBeNull()
    expect(wholeRecording(lesson)).toBe(lesson.recordingUrl)
    const warnings = validateLesson(lesson).warnings.filter((w) => w.includes('recordingPart'))
    expect(warnings).toEqual([
      "Task 1 recordingPart was timed on a different video, so it is ignored; retime it and remove its 'video' field",
    ])
  })

  it('leaves the stock lesson alone', () => {
    fork()
    expect(stock.tasks[0].recordingPart).toEqual({ start: 1, end: 2 })
  })
})
