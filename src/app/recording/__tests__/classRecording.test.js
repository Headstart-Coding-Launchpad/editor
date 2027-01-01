import { describe, expect, it } from 'vitest'
import { buildSessionReport } from '../../../shared/lessonReport'
import {
  classObsSaid,
  finish,
  followClass,
  forReport,
  linkLost,
  newClassRecording,
  recordNow,
  yourGo,
} from '../classRecording'
import { withoutNames } from '../namesOff'

const SEEN = { taskId: 1, live: false, childWork: false, wrongScene: false }
const asked = { asked: true }

// What step 2 will do with the report: each task's recordingPart ({ start, pause, end } in seconds,
// docs/authoring/lesson-schema.md) in the video left once everything but the kept parts is cut.
function partsOf({ marks, stoppedAt, startedAt, pauses }) {
  const inFile = (ms) =>
    pauses.reduce((at, p) => at - Math.max(0, Math.min(ms, p.until) - p.at), ms) - startedAt
  const parts = {}
  let kept = 0
  marks.forEach(({ at, taskId, is }, i) => {
    if (!['explain', 'demo'].includes(is)) return
    const long = inFile(marks[i + 1]?.at ?? stoppedAt) - inFile(at)
    const part = (parts[taskId] ??= { start: kept / 1000 })
    if (is === 'demo') part.pause ??= kept / 1000
    kept += long
    part.end = kept / 1000
  })
  return parts
}

describe('the times a class leaves', () => {
  it('are enough to cut each task into the explanation and how it is done', () => {
    let rec = newClassRecording(SEEN, 100_000)
    const at = (fn) => (rec = fn(rec))
    at((r) => yourGo(r, 160_000)) // 60 s of explaining
    at((r) => classObsSaid(r, 'paused', 160_400, asked)) // OBS is a little late: cut all the same
    at((r) => followClass(r, { live: true }, 400_000))
    at((r) => classObsSaid(r, 'on', 400_000, asked))
    at((r) => followClass(r, { live: false }, 430_000)) // 30 s of how it's done
    at((r) => classObsSaid(r, 'paused', 430_000, asked))
    at((r) => followClass(r, { taskId: 2 }, 500_000))
    at((r) => classObsSaid(r, 'on', 500_000, asked))
    at((r) => followClass(r, { childWork: true }, 520_000)) // 20 s, then a child's work
    at((r) => classObsSaid(r, 'paused', 520_000, asked))
    at((r) => followClass(r, { childWork: false }, 600_000))
    at((r) => classObsSaid(r, 'on', 600_000, asked))
    at((r) => finish(r, 610_000)) // 10 s more, and no demo

    const { files } = forReport([rec], { startedAt: 99_000 })
    expect(partsOf(files[0])).toEqual({
      1: { start: 0, pause: 60, end: 90 },
      2: { start: 90, end: 120 },
    })
    const inOrder = files[0].marks.map(({ is }) => is)
    expect(inOrder).toEqual([
      'explain',
      'theirGo',
      'demo',
      'theirGo',
      'explain',
      'childWork',
      'explain',
    ])
  })

  it('go in the session report as they are, with no name and no path, and only when there are any', () => {
    const session = { startedAt: 50, students: { a: { displayName: 'Test Child' } } }
    const lesson = { id: 'x', title: 'X', tasks: [] }
    const rec = { ...finish(newClassRecording(SEEN, 100), 200), obsFile: 'C:/Videos/x.mkv' }
    const recording = forReport([rec], session)
    expect(buildSessionReport({ session, lesson, recording }).recording).toEqual({
      files: [
        {
          startedAt: 100,
          stoppedAt: 200,
          pauses: [],
          marks: [{ at: 100, taskId: 1, is: 'explain' }],
        },
      ],
    })
    expect(forReport([rec], { startedAt: 300 })).toBeNull() // an earlier class's
    expect(buildSessionReport({ session, lesson, recording: null })).not.toHaveProperty('recording')
  })
})

it('Go Live and the next task both restart it; a demo is not lost when a child’s work comes down', () => {
  let rec = yourGo(newClassRecording(SEEN, 0), 1)
  rec = recordNow(rec, 2)
  rec = followClass(rec, { childWork: true }, 3)
  rec = followClass(rec, { childWork: false }, 4)
  expect(rec.marks.at(-1)).toEqual({ at: 4, taskId: 1, is: 'demo' })
  expect(followClass(rec, { childWork: false }, 5)).toBe(rec)
})

it('takes every child’s name out of what the presentation window reads', () => {
  const session = {
    students: { a: { displayName: 'Test Child', currentCode: 'x' } },
    teacherLive: { active: true, source: 'student', sourceStudentName: 'Test Child' },
    shownResponses: { r: { taskId: 1, anonymousId: 'a', text: 'Hi', showName: true } },
    currentTaskId: 1,
  }
  const filmed = withoutNames(session)
  expect(JSON.stringify(filmed)).not.toContain('Test Child')
  expect(filmed.shownResponses.r).toMatchObject({ text: 'Hi', showName: false })
  expect(filmed.students.a.currentCode).toBe('x')
  expect(withoutNames(null)).toBeNull()
})

it('counts nothing after the link to OBS dropped, unless OBS is heard still recording', () => {
  const dropped = linkLost(newClassRecording(SEEN, 100_000), 160_000)
  const onward = followClass(dropped, { taskId: 2 }, 200_000)
  expect(partsOf(finish(onward, 500_000))).toMatchObject({ 1: { end: 60 }, 2: { end: 60 } })
  expect(finish(onward, 500_000).unsure).toBe(true)

  const back = classObsSaid(onward, 'on', 300_000, asked)
  expect(partsOf(finish(back, 500_000))[2].end).toBe(400)
})
