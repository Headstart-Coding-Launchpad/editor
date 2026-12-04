import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockGetDoc = vi.fn()
const mockGetDocs = vi.fn()
const mockSetDoc = vi.fn()
const mockDeleteDoc = vi.fn()
const mockBatchDelete = vi.fn()
const mockBatchCommit = vi.fn()

vi.mock('firebase/firestore', () => ({
  collection: vi.fn((firestore, name) => ({ firestore, name })),
  doc: vi.fn((firestore, collectionName, id) => ({ firestore, collectionName, id })),
  getDoc: (...args) => mockGetDoc(...args),
  getDocs: (...args) => mockGetDocs(...args),
  setDoc: (...args) => mockSetDoc(...args),
  deleteDoc: (...args) => mockDeleteDoc(...args),
  query: vi.fn((...args) => ({ query: args })),
  orderBy: vi.fn((field, dir) => ({ orderBy: field, dir })),
  where: vi.fn((field, op, value) => ({ field, op, value })),
  limit: vi.fn((n) => ({ limit: n })),
  writeBatch: () => ({
    delete: (...args) => mockBatchDelete(...args),
    commit: (...args) => mockBatchCommit(...args),
  }),
}))

vi.mock('../firebase', () => ({
  firestore: {},
}))

const {
  fetchLessonById,
  findSoloCompanion,
  applyLessonOverride,
  publishLesson,
  publishLessonTasks,
  deletePublishedLesson,
  publishLessonFork,
  fetchSavedSessionReport,
  fetchSessionReports,
  saveReportTeacherFeedback,
  saveSessionReport,
} = await import('../lessonService')

describe('lessonService', () => {
  beforeEach(() => {
    mockGetDoc.mockReset()
    mockGetDocs.mockReset()
    mockSetDoc.mockReset()
    mockDeleteDoc.mockReset()
    mockBatchDelete.mockReset()
    mockBatchCommit.mockReset().mockResolvedValue(undefined)
  })

  it('loads a lesson from Firestore by id', async () => {
    mockGetDoc.mockResolvedValue({
      id: 'python-1-1',
      exists: () => true,
      data: () => ({ title: 'Python 1.1', type: 'python', tasks: [] }),
    })

    await expect(fetchLessonById('python-1-1')).resolves.toEqual({
      id: 'python-1-1',
      title: 'Python 1.1',
      type: 'python',
      tasks: [],
    })
  })

  it('serves a repeat fetch from the short cache and refetches after a publish', async () => {
    mockGetDoc.mockResolvedValue({
      id: 'cached-1',
      exists: () => true,
      data: () => ({ title: 'Cached', type: 'python', tasks: [] }),
    })
    const first = await fetchLessonById('cached-1')
    first.title = 'mutated by caller'
    const second = await fetchLessonById('cached-1')
    expect(mockGetDoc).toHaveBeenCalledTimes(1)
    expect(second.title).toBe('Cached')

    await publishLessonTasks('cached-1', [])
    await fetchLessonById('cached-1')
    expect(mockGetDoc).toHaveBeenCalledTimes(2)
  })

  it('returns null when Firestore has no matching lesson', async () => {
    mockGetDoc.mockResolvedValue({ exists: () => false })

    await expect(fetchLessonById('missing')).resolves.toBeNull()
  })

  it('returns null when lessonId is falsy', async () => {
    await expect(fetchLessonById('')).resolves.toBeNull()
    await expect(fetchLessonById(null)).resolves.toBeNull()
  })
})

describe('findSoloCompanion', () => {
  it('returns null when lessonId is falsy', async () => {
    await expect(findSoloCompanion('')).resolves.toBeNull()
    await expect(findSoloCompanion(null)).resolves.toBeNull()
  })

  it('returns null when no lesson links to this one', async () => {
    mockGetDocs.mockResolvedValue({ empty: true, docs: [] })
    await expect(findSoloCompanion('python-1-1')).resolves.toBeNull()
  })

  it('returns the linked solo companion id and title', async () => {
    mockGetDocs.mockResolvedValue({
      empty: false,
      docs: [{ id: 'python-1-1-solo', data: () => ({ title: 'Python Challenge' }) }],
    })

    await expect(findSoloCompanion('python-1-1')).resolves.toEqual({
      id: 'python-1-1-solo',
      title: 'Python Challenge',
    })
  })

  it('falls back to the id when the companion has no title', async () => {
    mockGetDocs.mockResolvedValue({
      empty: false,
      docs: [{ id: 'python-1-1-solo', data: () => ({}) }],
    })

    await expect(findSoloCompanion('python-1-1')).resolves.toEqual({
      id: 'python-1-1-solo',
      title: 'python-1-1-solo',
    })
  })
})

describe('publishLesson', () => {
  it('writes an encoded full lesson document', async () => {
    mockSetDoc.mockResolvedValue(undefined)
    const lesson = { id: 'scratch-1', type: 'scratch', tasks: [{ id: 1, starterBlocks: { a: 1 } }] }

    await publishLesson(lesson)

    expect(mockSetDoc).toHaveBeenCalledWith(
      { firestore: {}, collectionName: 'lessons', id: 'scratch-1' },
      expect.objectContaining({ id: 'scratch-1', type: 'scratch', tasks: expect.any(Array) })
    )
  })

  it('rejects lessons without an id', async () => {
    mockSetDoc.mockClear()
    await expect(publishLesson({ type: 'python', tasks: [] })).rejects.toThrow(
      'Lesson id is required'
    )
    expect(mockSetDoc).not.toHaveBeenCalled()
  })
})

describe('applyLessonOverride', () => {
  it('swaps in the override tasks when present', () => {
    const lesson = { id: 'l1', title: 'Lesson', tasks: [{ id: 1 }] }
    const result = applyLessonOverride(lesson, [{ id: 1 }, { id: 2 }])
    expect(result).toEqual({ id: 'l1', title: 'Lesson', tasks: [{ id: 1 }, { id: 2 }] })
  })

  it('returns the lesson unchanged when there is no override', () => {
    const lesson = { id: 'l1', tasks: [{ id: 1 }] }
    expect(applyLessonOverride(lesson, null)).toBe(lesson)
    expect(applyLessonOverride(lesson, undefined)).toBe(lesson)
  })

  it('returns null/undefined lesson unchanged', () => {
    expect(applyLessonOverride(null, [{ id: 1 }])).toBeNull()
  })
})

describe('deletePublishedLesson', () => {
  beforeEach(() => {
    mockDeleteDoc.mockReset()
    mockSetDoc.mockReset()
  })

  it('deletes the lesson document by id', async () => {
    mockGetDocs.mockResolvedValue({ docs: [] })
    mockDeleteDoc.mockResolvedValue(undefined)

    await deletePublishedLesson('python-1-1')

    expect(mockDeleteDoc).toHaveBeenCalledWith({
      firestore: {},
      collectionName: 'lessons',
      id: 'python-1-1',
    })
  })

  it('purges the sessionReports and feedback subcollections before deleting the lesson doc', async () => {
    // clearLessonRunData fires clearLessonChildCollection('sessionReports') and
    // ('feedback') via Promise.all — each calls getDocs synchronously in that
    // array order before either await resolves, so mockResolvedValueOnce chaining
    // reliably corresponds to sessionReports first, feedback second.
    const reportRef = { id: 'report-1' }
    const feedbackRef = { id: 'feedback-1' }
    const noteRef = { id: 'note-1' }
    mockGetDocs
      .mockResolvedValueOnce({ docs: [{ ref: reportRef }] })
      .mockResolvedValueOnce({ docs: [{ ref: feedbackRef }] })
      .mockResolvedValueOnce({ docs: [{ ref: noteRef }] })
    mockDeleteDoc.mockResolvedValue(undefined)

    await deletePublishedLesson('python-1-1')

    expect(mockBatchDelete).toHaveBeenCalledWith(reportRef)
    expect(mockBatchDelete).toHaveBeenCalledWith(feedbackRef)
    expect(mockBatchDelete).toHaveBeenCalledWith(noteRef)
    expect(mockBatchCommit).toHaveBeenCalled()
    expect(mockDeleteDoc).toHaveBeenCalledWith({
      firestore: {},
      collectionName: 'lessons',
      id: 'python-1-1',
    })
  })

  it('still deletes the lesson when review notes are refused (their rules not yet deployed)', async () => {
    mockGetDocs
      .mockResolvedValueOnce({ docs: [] })
      .mockResolvedValueOnce({ docs: [] })
      .mockRejectedValueOnce(Object.assign(new Error('denied'), { code: 'permission-denied' }))
    mockDeleteDoc.mockClear()
    mockDeleteDoc.mockResolvedValue(undefined)

    await deletePublishedLesson('python-1-1')

    expect(mockDeleteDoc).toHaveBeenCalledWith({
      firestore: {},
      collectionName: 'lessons',
      id: 'python-1-1',
    })
  })

  it('rejects empty lesson ids', async () => {
    mockDeleteDoc.mockClear()
    await expect(deletePublishedLesson('')).rejects.toThrow('Lesson id is required')
    expect(mockDeleteDoc).not.toHaveBeenCalled()
  })
  // The lesson check record (lessonChecks/{id}, written by the nightly CLI check) goes with
  // its lesson, and only its own: a fork and its source each keep their own record.
  const checkRef = (id) => ({ firestore: {}, collectionName: 'lessonChecks', id })
  const lessonRef = (id) => ({ firestore: {}, collectionName: 'lessons', id })

  it('deletes the lesson check record with the lesson', async () => {
    mockGetDocs.mockResolvedValue({ docs: [] })
    mockDeleteDoc.mockResolvedValue(undefined)
    await deletePublishedLesson('python-1-1')
    expect(mockDeleteDoc).toHaveBeenCalledWith(checkRef('python-1-1'))
    expect(mockDeleteDoc).toHaveBeenLastCalledWith(lessonRef('python-1-1'))
  })

  it('deleting a fork removes only the fork check record, not its source', async () => {
    mockGetDocs.mockResolvedValue({ docs: [] })
    mockDeleteDoc.mockResolvedValue(undefined)
    await deletePublishedLesson('py-intro-maple')
    expect(mockDeleteDoc.mock.calls.map(([ref]) => ref)).toEqual([
      checkRef('py-intro-maple'),
      lessonRef('py-intro-maple'),
    ])
  })

  it('deleting a source lesson leaves its forks and their check records', async () => {
    mockGetDocs.mockResolvedValue({ docs: [] })
    mockDeleteDoc.mockResolvedValue(undefined)
    await deletePublishedLesson('py-intro')
    expect(mockDeleteDoc.mock.calls.map(([ref]) => ref.id)).toEqual(['py-intro', 'py-intro'])
  })

  it('still deletes the lesson when the check record delete is refused (rules not released)', async () => {
    mockGetDocs.mockResolvedValue({ docs: [] })
    mockDeleteDoc.mockImplementation(async (ref) => {
      if (ref.collectionName === 'lessonChecks') {
        throw Object.assign(new Error('denied'), { code: 'permission-denied' })
      }
    })
    await deletePublishedLesson('python-1-1')
    expect(mockDeleteDoc).toHaveBeenLastCalledWith(lessonRef('python-1-1'))
  })

  it('keeps the lesson when the check record delete fails for another reason', async () => {
    mockGetDocs.mockResolvedValue({ docs: [] })
    mockDeleteDoc.mockImplementation(async (ref) => {
      if (ref.collectionName === 'lessonChecks') throw new Error('offline')
    })
    await expect(deletePublishedLesson('python-1-1')).rejects.toThrow('offline')
    expect(mockDeleteDoc).not.toHaveBeenCalledWith(lessonRef('python-1-1'))
  })

  it('re-forking a lesson leaves check records alone (the fingerprint shows the change)', async () => {
    mockGetDocs.mockResolvedValue({ docs: [] })
    mockSetDoc.mockResolvedValue(undefined)
    await publishLessonFork(
      { id: 'py-intro', title: 'Intro', type: 'python', tasks: [] },
      { id: 'maple', name: 'Maple' }
    )
    expect(mockDeleteDoc).not.toHaveBeenCalled()
  })
})

describe('publishLessonTasks', () => {
  it('merge-writes only the tasks field to the lesson document', async () => {
    mockSetDoc.mockResolvedValue(undefined)
    const tasks = [{ id: 1, title: 'Task' }]

    await publishLessonTasks('python-1-1', tasks)

    expect(mockSetDoc).toHaveBeenCalledWith(
      { firestore: {}, collectionName: 'lessons', id: 'python-1-1' },
      { tasks },
      { merge: true }
    )
  })
})

describe('session reports (tutor privacy)', () => {
  beforeEach(() => {
    mockGetDocs.mockReset()
    mockSetDoc.mockReset()
  })

  const snap = (ids) => ({
    docs: ids.map(([id, startedAt]) => ({ id, data: () => ({ startedAt }) })),
  })

  it('asks only for the tutor’s own reports, newest first', async () => {
    mockGetDocs.mockResolvedValue(
      snap([
        ['a', 100],
        ['b', 300],
        ['c', 200],
      ])
    )
    const reports = await fetchSessionReports('demo', { ownerUid: 'tutor-a' })
    const [q] = mockGetDocs.mock.calls[0]
    expect(q.query).toContainEqual({ field: 'ownerUid', op: '==', value: 'tutor-a' })
    expect(reports.map((r) => r.id)).toEqual(['b', 'c', 'a'])
  })

  it('lists every report for an admin, as before', async () => {
    mockGetDocs.mockResolvedValue(snap([['b', 300]]))
    await fetchSessionReports('demo')
    const [q] = mockGetDocs.mock.calls[0]
    expect(q.query).toContainEqual({ orderBy: 'startedAt', dir: 'desc' })
    expect(q.query.some((part) => part?.field === 'ownerUid')).toBe(false)
  })

  it('keeps the owner when feedback is merged onto a report', async () => {
    await saveReportTeacherFeedback('demo', '1000', { rating: 4 }, 'tutor-a')
    expect(mockSetDoc).toHaveBeenCalledWith(
      expect.anything(),
      { teacherFeedback: { rating: 4 }, ownerUid: 'tutor-a' },
      { merge: true }
    )
    await saveReportTeacherFeedback('demo', '999', { rating: 2 })
    expect(mockSetDoc).toHaveBeenLastCalledWith(
      expect.anything(),
      { teacherFeedback: { rating: 2 } },
      { merge: true }
    )
  })

  // A tutor's End Session retry after the report saved but the session did not end: the app
  // reads the saved report first (its links and feedback go into the rewrite), and a refused
  // write is never taken as saved, so the class never ends with work left out of the report.
  describe('End Session retry', () => {
    const denied = Object.assign(new Error('Missing or insufficient permissions.'), {
      code: 'permission-denied',
    })
    const report = { sessionId: '1000', ownerUid: 'tutor-a', students: [] }
    beforeEach(() => mockGetDoc.mockReset())

    const lastDocId = async () => (await import('firebase/firestore')).doc.mock.calls.at(-1)[4]

    it('reads back the run’s saved report, or none, under the run’s id', async () => {
      const saved = { ownerUid: 'tutor-a', shareLinks: [] }
      mockGetDoc.mockResolvedValueOnce({ exists: () => true, data: () => saved })
      await expect(fetchSavedSessionReport('demo', report)).resolves.toEqual([report, saved])
      mockGetDoc.mockResolvedValueOnce({ exists: () => false })
      await expect(fetchSavedSessionReport('demo', report)).resolves.toEqual([report, null])
      expect(await lastDocId()).toBe('1000')
    })

    // An old-build tab saved this run with no owner (or another tutor's is there): the tutor can't
    // read or write it, so theirs goes under its own id and is never refused forever.
    it('moves to the tutor’s own id when the run’s report is not theirs', async () => {
      const own = { ownerUid: 'tutor-a', shareLinks: [{ shareId: 's1' }] }
      mockGetDoc
        .mockRejectedValueOnce(denied)
        .mockResolvedValueOnce({ exists: () => true, data: () => own })
      const [mine, saved] = await fetchSavedSessionReport('demo', report)
      expect(mine).toEqual({ ...report, sessionId: '1000~tutor-a' })
      expect(saved).toBe(own)
      expect(await lastDocId()).toBe('1000~tutor-a')
    })

    it('fails on any other read error', async () => {
      const offline = Object.assign(new Error('offline'), { code: 'unavailable' })
      mockGetDoc.mockRejectedValueOnce(offline)
      await expect(fetchSavedSessionReport('demo', report)).rejects.toBe(offline)
    })

    it('never treats a refused report write as saved', async () => {
      mockSetDoc.mockRejectedValueOnce(denied)
      mockGetDoc.mockResolvedValueOnce({ exists: () => true, data: () => report })
      await expect(saveSessionReport('demo', '1000', report)).rejects.toBe(denied)
    })
  })
})
