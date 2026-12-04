import { describe, expect, it, vi } from 'vitest'
import { studentShareKey } from '../shareLink.js'
import {
  makeSessionShareLinks,
  sessionStudents,
  withSavedReport,
  withTimeout,
} from '../sessionShareLinks.js'
import { exportableTasks } from '../collect.js'

const lesson = {
  id: 'L1',
  type: 'python',
  tasks: [
    { id: 1, title: 'First', taskType: 'code' },
    { id: 2, title: 'Second', taskType: 'code' },
  ],
}

// A stand-in exporter: live work is the student's currentCode; a submission is its code.
const exporter = {
  readLive: (student) => (student?.currentCode ? { code: student.currentCode } : null),
  readSubmission: (submission) => (submission ? { code: submission } : null),
  sharePayload: (item) => ({ code: item.work.code }),
}

function setup(session, create = vi.fn(async () => ({ ok: true, id: 'abc', expiresAtMs: 99 }))) {
  return {
    create,
    run: () =>
      makeSessionShareLinks({
        lesson,
        session,
        uid: 'tutor',
        hasExporter: () => true,
        getExporter: () => exporter,
        create,
        urlFor: (id) => `https://x/#/share/${id}`,
      }),
  }
}

describe('studentShareKey', () => {
  it('is stable for the same id, differs between ids and never contains the id', () => {
    expect(studentShareKey('anon-123')).toBe(studentShareKey('anon-123'))
    expect(studentShareKey('anon-123')).not.toBe(studentShareKey('anon-124'))
    expect(studentShareKey('anon-123')).toMatch(/^s_[0-9a-z]+$/)
    expect(studentShareKey('anon-123')).not.toContain('anon')
  })
})

describe('sessionStudents', () => {
  it('includes the roster and students who only have logged attempts', () => {
    const ids = sessionStudents({
      students: { a: { displayName: 'Ann' } },
      attemptLog: { b: {} },
    }).map((s) => s.anonymousId)
    expect(ids).toEqual(['a', 'b'])
  })
})

describe('makeSessionShareLinks', () => {
  it('makes one nameless link per student with work, for their last task with work', async () => {
    const session = {
      currentTaskId: 2,
      students: {
        a: { displayName: 'Ann', currentCode: 'print(2)' },
        b: { displayName: 'Ben' },
      },
      attemptLog: {
        b: { 1: { x: { submission: 'print(1)', loggedAt: 5, attemptNumber: 1 } } },
      },
    }
    const { run, create } = setup(session)
    const links = await run()
    expect(links).toEqual([
      {
        studentKey: studentShareKey('a'),
        kind: 'python',
        taskId: 2,
        taskTitle: 'Second',
        shareId: 'abc',
        url: 'https://x/#/share/abc',
        expiresAt: 99,
        createdBy: 'tutor', // only they, or an admin, can revoke it
      },
      expect.objectContaining({ studentKey: studentShareKey('b'), taskId: 1 }),
    ])
    expect(create).toHaveBeenCalledWith({
      kind: 'python',
      title: 'Second',
      payload: { code: 'print(2)' },
      uid: 'tutor',
    })
    expect(JSON.stringify(create.mock.calls)).not.toMatch(/Ann|Ben/)
  })

  it('takes a later task with no check from its last Run (lastRuns), not an earlier attempt', async () => {
    const session = {
      currentTaskId: 1,
      students: {
        b: { displayName: 'Ben', lastRuns: { 2: { code: 'print("further")', at: 9 } } },
      },
      attemptLog: {
        b: { 1: { x: { submission: 'print(1)', loggedAt: 5, attemptNumber: 1 } } },
      },
    }
    const { run, create } = setup(session)
    const links = await run()
    expect(links).toEqual([expect.objectContaining({ taskId: 2, taskTitle: 'Second' })])
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ payload: { code: 'print("further")' } })
    )
  })

  it('prefers a newer logged attempt over an older Run on the same task', async () => {
    const session = {
      currentTaskId: 1,
      students: { b: { displayName: 'Ben', lastRuns: { 2: { code: 'old', at: 3 } } } },
      attemptLog: { b: { 2: { x: { submission: 'new', loggedAt: 7, attemptNumber: 1 } } } },
    }
    const { run, create } = setup(session)
    await run()
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ payload: { code: 'new' } }))
  })

  it('skips students with no work and reports a link that could not be made', async () => {
    const session = {
      currentTaskId: 1,
      students: { a: { currentCode: 'x = 1' }, b: {} },
    }
    const create = vi.fn(async () => ({ ok: false, message: 'too big' }))
    const links = await setup(session, create).run()
    expect(links).toEqual([{ studentKey: studentShareKey('a'), error: 'too big' }])
  })

  it('makes nothing without a signed-in tutor', async () => {
    const links = await makeSessionShareLinks({
      lesson,
      session: { students: { a: { currentCode: 'x' } }, currentTaskId: 1 },
      uid: null,
      hasExporter: () => true,
      getExporter: () => exporter,
      create: vi.fn(),
      urlFor: (id) => id,
    })
    expect(links).toEqual([])
  })
})

// End Session saved the report, ending the class failed, the tutor kept teaching and ended again.
describe('End Session retry (withSavedReport)', () => {
  const create = vi.fn(async () => ({
    ok: true,
    id: `id${create.mock.calls.length}`,
    expiresAtMs: 9,
  }))
  const mint = (session) => (existing) =>
    makeSessionShareLinks({
      ...{ lesson, session, uid: 'tutor', create, existing },
      ...{ hasExporter: () => true, getExporter: () => exporter, urlFor: (id) => id },
    })
  const first = { currentTaskId: 1, students: { a: { currentCode: 'x = 1' } } }

  it('keeps the saved links and feedback, adds the later work and links only new students', async () => {
    create.mockClear()
    const saved = await withSavedReport({ sessionId: '1', students: ['a'] }, null, mint(first))
    expect(saved.shareLinks.map((l) => l.shareId)).toEqual(['id1'])
    const later = { ...first, students: { ...first.students, b: { currentCode: 'y = 2' } } }
    const feedback = { rating: 5 }
    const retry = await withSavedReport(
      { sessionId: '1', students: ['a', 'b'] },
      { ...saved, teacherFeedback: feedback },
      mint(later)
    )
    expect(retry.students).toEqual(['a', 'b'])
    expect(retry.shareLinks.map((l) => [l.studentKey, l.shareId])).toEqual([
      [studentShareKey('a'), 'id1'],
      [studentShareKey('b'), 'id2'],
    ])
    expect(create).toHaveBeenCalledTimes(2)
    expect(retry.teacherFeedback).toBe(feedback)
  })

  it('tries again for a student whose saved link was not made, and keeps links on a timeout', async () => {
    create.mockClear()
    const saved = { shareLinks: [{ studentKey: studentShareKey('a'), error: 'too big' }] }
    const retry = await withSavedReport({ sessionId: '1' }, saved, mint(first))
    expect(retry.shareLinks).toEqual([expect.objectContaining({ shareId: 'id1' })])
    const kept = { shareLinks: [{ studentKey: 'k', shareId: 'old' }] }
    const slow = await withSavedReport({}, kept, () => new Promise(() => {}), 1)
    expect(slow.shareLinks).toEqual(kept.shareLinks)
    expect('teacherFeedback' in slow).toBe(false)
  })
})

describe('withTimeout', () => {
  it('falls back when the promise is too slow', async () => {
    vi.useFakeTimers()
    const pending = withTimeout(new Promise(() => {}), 100, 'late')
    vi.advanceTimersByTime(100)
    await expect(pending).resolves.toBe('late')
    vi.useRealTimers()
  })
})

describe('exportableTasks', () => {
  it('expands groups, so grouped lessons get links too', () => {
    const grouped = {
      ...lesson,
      tasks: [
        { id: 1, title: 'First', taskType: 'code' },
        {
          type: 'group',
          id: 'g1',
          title: 'Group',
          subtasks: [{ id: 21, title: 'Inside', taskType: 'code' }],
        },
      ],
    }
    expect(exportableTasks(grouped, {}, () => true).map((c) => c.task.id)).toEqual([1, 21])
  })
})
