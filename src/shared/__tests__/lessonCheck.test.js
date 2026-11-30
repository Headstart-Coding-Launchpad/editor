import { describe, expect, it } from 'vitest'
import { formatCheckTime, getLessonCheckState, lessonFingerprint } from '../lessonCheck'

const LESSON = {
  id: 'moon',
  title: 'Moon',
  type: 'python',
  version: 3,
  levelId: 'py',
  level: 'Python',
  levelRef: { id: 'py' },
  tasks: [{ id: 1, title: 'Hi', starterCode: 'print()' }],
}

describe('lessonFingerprint', () => {
  it('ignores key order, the id, the Draft flag and the level fields Admin rewrites', () => {
    const same = {
      tasks: [{ starterCode: 'print()', title: 'Hi', id: 1 }],
      version: 3,
      type: 'python',
      title: 'Moon',
      id: 'other-id',
      draft: true,
      levelId: 'beginners',
      level: 'Beginners',
      levelRef: { id: 'beginners' },
    }
    expect(lessonFingerprint(same)).toBe(lessonFingerprint(LESSON))
  })

  it('changes when the content changes', () => {
    const edited = { ...LESSON, tasks: [{ ...LESSON.tasks[0], starterCode: 'print(1)' }] }
    expect(lessonFingerprint(edited)).not.toBe(lessonFingerprint(LESSON))
    expect(lessonFingerprint({ ...LESSON, version: 4 })).not.toBe(lessonFingerprint(LESSON))
  })

  it('reads web and Admin SDK timestamps the same way', () => {
    const web = { ...LESSON, updatedAt: { seconds: 1, nanoseconds: 0, toMillis: () => 1000 } }
    const admin = { ...LESSON, updatedAt: { _seconds: 1, _nanoseconds: 0, toMillis: () => 1000 } }
    expect(lessonFingerprint(web)).toBe(lessonFingerprint(admin))
    // Sub-millisecond nanoseconds give fractional millis; both SDKs round down alike.
    const fine = { ...LESSON, updatedAt: { toMillis: () => 1000.999 } }
    expect(lessonFingerprint(fine)).toBe(lessonFingerprint(web))
  })
})

describe('getLessonCheckState', () => {
  const fp = lessonFingerprint(LESSON)
  const record = (extra) => ({ fingerprint: fp, result: 'ready', passedCount: 1, ...extra })

  it('shows nothing on a draft', () => {
    expect(getLessonCheckState({ ...LESSON, draft: true }, null)).toBeNull()
  })

  it('flags a lesson never checked or changed since its check (amber)', () => {
    expect(getLessonCheckState(LESSON, null)).toMatchObject({ kind: 'never', flagged: true })
    expect(getLessonCheckState(LESSON, record({ fingerprint: 'old' }))).toMatchObject({
      kind: 'changed',
      flagged: true,
      reason: 'changed since',
    })
  })

  it('flags a failed lesson (red), counting failed tasks or naming a non-task problem', () => {
    const failed = record({
      result: 'not_ready',
      failed: [{ taskId: 2 }, { taskId: 4 }, { taskId: null, short: 'a picture does not load' }],
    })
    expect(getLessonCheckState(LESSON, failed)).toMatchObject({
      kind: 'failed',
      reason: '2 tasks failed',
    })
    const picture = record({
      result: 'not_ready',
      failed: [{ taskId: null, short: 'a picture does not load' }],
    })
    expect(getLessonCheckState(LESSON, picture).reason).toBe('a picture does not load')
  })

  it('ticks a checked lesson, and a partly checked one with what is left to try', () => {
    expect(getLessonCheckState(LESSON, record())).toMatchObject({ kind: 'checked', flagged: false })
    const partly = record({
      result: 'not_fully_checked',
      unchecked: [{ taskId: 4 }, { taskId: 6 }],
    })
    expect(getLessonCheckState(LESSON, partly)).toMatchObject({
      kind: 'partly',
      flagged: false,
      reason: '2 tasks to try yourself',
    })
  })

  it('flags a lesson whose last check could not finish (amber), over its older result', () => {
    const unfinished = { kind: 'unfinished', flagged: true }
    const attempt = { at: 20, error: 'browser closed' }
    expect(getLessonCheckState(LESSON, record({ checkedAt: 10, attempt }))).toMatchObject(
      unfinished
    )
    // Only the attempt was ever stored (no finished check yet).
    expect(getLessonCheckState(LESSON, { lessonId: 'moon', attempt })).toMatchObject(unfinished)
    // A finished check after the attempt counts again.
    expect(getLessonCheckState(LESSON, record({ checkedAt: 30, attempt })).kind).toBe('checked')
  })

  it('says Check by hand when the checker could try nothing', () => {
    const none = record({ result: 'not_fully_checked', passedCount: 0, unchecked: [{ taskId: 1 }] })
    expect(getLessonCheckState(LESSON, none)).toMatchObject({ kind: 'byHand', flagged: false })
  })
})

describe('formatCheckTime', () => {
  const now = new Date(2026, 10, 30, 12, 0).getTime()
  it('says today, yesterday or the date', () => {
    expect(formatCheckTime(new Date(2026, 10, 30, 3, 40).getTime(), now)).toBe('today, 03:40')
    expect(formatCheckTime(new Date(2026, 10, 29, 3, 40).getTime(), now)).toBe('yesterday, 03:40')
    expect(formatCheckTime(new Date(2026, 10, 27, 3, 40).getTime(), now)).toBe('27 Nov, 03:40')
    expect(formatCheckTime(NaN, now)).toBe('')
  })
})
