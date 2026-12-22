import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { useSession } from '../useSession'

const firebaseMocks = vi.hoisted(() => ({
  ref: vi.fn((_db, path) => ({ path })),
  onValue: vi.fn(),
  set: vi.fn(() => Promise.resolve()),
  update: vi.fn(() => Promise.resolve()),
  remove: vi.fn(() => Promise.resolve()),
  push: vi.fn((parentRef) => ({
    path: `${parentRef.path}/mockHighlightId`,
    key: 'mockHighlightId',
  })),
  // The real onDisconnect().set()/.remove() return promises; callers may chain
  // .catch() on them.
  onDisconnect: vi.fn(() => ({
    set: vi.fn(() => Promise.resolve()),
    remove: vi.fn(() => Promise.resolve()),
    cancel: vi.fn(() => Promise.resolve()),
  })),
  get: vi.fn(() => Promise.resolve({ val: () => null })),
  runTransaction: vi.fn(() => Promise.resolve({ committed: true })),
}))

vi.mock('firebase/database', () => ({
  ref: (...args) => firebaseMocks.ref(...args),
  onValue: (...args) => firebaseMocks.onValue(...args),
  set: (...args) => firebaseMocks.set(...args),
  update: (...args) => firebaseMocks.update(...args),
  remove: (...args) => firebaseMocks.remove(...args),
  push: (...args) => firebaseMocks.push(...args),
  serverTimestamp: vi.fn(() => ({ '.sv': 'timestamp' })),
  onDisconnect: (...args) => firebaseMocks.onDisconnect(...args),
  get: (...args) => firebaseMocks.get(...args),
  runTransaction: (...args) => firebaseMocks.runTransaction(...args),
}))

vi.mock('../../../shared/firebase', () => ({
  db: {},
}))

describe('useSession', () => {
  let sessionCallback = null
  let connCallback = null

  beforeEach(() => {
    vi.clearAllMocks()
    sessionCallback = null
    connCallback = null

    firebaseMocks.ref.mockImplementation((_db, path) => ({ path }))
    firebaseMocks.set.mockResolvedValue(undefined)
    firebaseMocks.update.mockResolvedValue(undefined)
    firebaseMocks.remove.mockResolvedValue(undefined)
    firebaseMocks.get.mockResolvedValue({ val: () => null })

    firebaseMocks.onValue.mockImplementation((refObj, callback) => {
      if (refObj.path === '.info/connected') {
        connCallback = callback
      } else if (refObj.path === '.info/serverTimeOffset') {
        // Covered in useSession.classCountdown.test.js.
      } else {
        sessionCallback = callback
      }
      return vi.fn() // unsubscribe
    })
  })

  function fireSession(data) {
    act(() => {
      sessionCallback?.({
        exists: () => data !== null,
        val: () => data,
      })
    })
  }

  // ─── Disabled mode ──────────────────────────────────────────────────────────

  it('does not subscribe to Realtime Database when disabled', () => {
    const { result } = renderHook(() => useSession('python-1-1', { enabled: false }))
    expect(result.current.session).toBe(null)
    expect(result.current.loading).toBe(false)
    expect(result.current.connected).toBe(null)
    expect(firebaseMocks.ref).not.toHaveBeenCalled()
    expect(firebaseMocks.onValue).not.toHaveBeenCalled()
  })

  // ─── Session state sync ─────────────────────────────────────────────────────

  describe('session state sync', () => {
    it('exposes the session object after onValue fires', () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ state: 'waiting', currentTaskId: 1, isPaused: false })
      expect(result.current.session).toMatchObject({ state: 'waiting', currentTaskId: 1 })
    })

    it('reflects state: "waiting" from the snapshot', () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ state: 'waiting', currentTaskId: 1, isPaused: false })
      expect(result.current.session?.state).toBe('waiting')
    })

    it('reflects isPaused: true from the snapshot', () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ state: 'active', currentTaskId: 1, isPaused: true })
      expect(result.current.session?.isPaused).toBe(true)
    })

    it('sets session to null when the snapshot has no data', () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession(null)
      expect(result.current.session).toBeNull()
    })

    it('clears loading after the first snapshot arrives', () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      expect(result.current.loading).toBe(true)
      fireSession({ state: 'active', currentTaskId: 1, isPaused: false })
      expect(result.current.loading).toBe(false)
    })
  })

  // ─── Teacher commands ───────────────────────────────────────────────────────

  describe('startSession', () => {
    it('writes state: "active" and timestamps via firebase update', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.startSession()
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ state: 'active', startedAt: expect.any(Number) })
      )
    })
  })

  describe('setTaskId', () => {
    it("wipes each student's mirrored hint, hint offer and run error", async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        currentTaskId: 1,
        students: { 'student-abc': { studentHint: { text: 'x', taskId: '1' } } },
      })
      await act(async () => {
        await result.current.setTaskId(2)
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({
          'students/student-abc/studentHint': null,
          'students/student-abc/hintOffer': null,
          'students/student-abc/teacherHint': null,
          'students/student-abc/lastRunError': null,
        })
      )
    })

    it("clears each student's answer draft and keeps an unsubmitted one for the report", async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        currentTaskId: 1,
        students: {
          'student-abc': { currentDraft: { taskId: 1, text: 'Loops rep', at: 5 } },
          'student-def': { currentDraft: { taskId: 1, text: 'Sent it', at: 6 } },
        },
        attemptLog: { 'student-def': { 1: { k: { passed: true, submission: 'Sent it' } } } },
      })
      await act(async () => {
        await result.current.setTaskId(2)
      })
      const updateCall = firebaseMocks.update.mock.calls.find(
        ([r]) => r.path === 'sessions/lesson-1'
      )
      expect(updateCall[1]).toMatchObject({
        'students/student-abc/currentDraft': null,
        'students/student-def/currentDraft': null,
        'draftLog/student-abc/1': { text: 'Loops rep', at: 5 },
      })
      expect(updateCall[1]).not.toHaveProperty('draftLog/student-def/1')
    })

    it('writes currentTaskId and currentTaskStartedAt via firebase update', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.setTaskId(3)
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ currentTaskId: 3, currentTaskStartedAt: expect.any(Number) })
      )
    })

    it('resets explainerShowComplete to false on task change', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.setTaskId(3)
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ explainerShowComplete: false })
      )
    })

    it('leaves the pinned live-code flags alone and does not touch the reveal log', async () => {
      // Pinned ("Keep showing live code") persists across tasks; a one-off "Reveal live code"
      // is a per-task supportRevealLog entry, so it drops off without any clearing write.
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        currentTaskId: 1,
        teacherLiveReferenceVisibleToAll: 1000,
        students: { 'student-abc': { teacherLiveReferenceVisible: 1000 } },
        supportRevealLog: { 'student-abc': { 1: { teacherLive: { source: 'teacher' } } } },
      })
      await act(async () => {
        await result.current.setTaskId(2)
      })
      const updateCall = firebaseMocks.update.mock.calls.find(
        ([r]) => r.path === 'sessions/lesson-1'
      )
      const keys = Object.keys(updateCall[1])
      expect(keys).not.toContain('teacherLiveReferenceVisibleToAll')
      expect(keys).not.toContain('students/student-abc/teacherLiveReferenceVisible')
      expect(keys.some((key) => key.startsWith('supportRevealLog'))).toBe(false)
    })

    it('keeps poll answers and the active poll across a task change', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        currentTaskId: 1,
        activePollId: 'p1',
        polls: { p1: { question: 'Q', options: ['A', 'B'], status: 'open', createdAt: 1 } },
        students: { 'student-abc': { pollResponses: { p1: { choice: 0, answeredAt: 2 } } } },
      })
      await act(async () => {
        await result.current.setTaskId(2)
      })
      const updateCall = firebaseMocks.update.mock.calls.find(
        ([r]) => r.path === 'sessions/lesson-1'
      )
      const keys = Object.keys(updateCall[1])
      expect(keys.some((key) => key.includes('pollResponses'))).toBe(false)
      expect(keys.some((key) => key.startsWith('polls') || key === 'activePollId')).toBe(false)
    })
  })

  describe('live class polls', () => {
    const openPoll = { question: 'Q', options: ['A', 'B'], status: 'open', createdAt: 1 }

    it('launchPoll writes a tidy open poll and makes it the active poll', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      let pollId
      await act(async () => {
        pollId = await result.current.launchPoll({
          question: '  What next?  ',
          options: [' Games ', '', 'Art'],
        })
      })
      expect(pollId).toBe('mockHighlightId')
      expect(firebaseMocks.push).toHaveBeenCalledWith({ path: 'sessions/lesson-1/polls' })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        {
          'polls/mockHighlightId': {
            question: 'What next?',
            options: ['Games', 'Art'],
            status: 'open',
            showResults: true,
            createdAt: expect.any(Number),
            closedAt: null,
          },
          activePollId: 'mockHighlightId',
        }
      )
    })

    it('launchPoll keeps results private when asked', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.launchPoll({ question: 'Q?', options: ['A', 'B'], keepPrivate: true })
      })
      const updates = firebaseMocks.update.mock.calls.at(-1)[1]
      expect(updates['polls/mockHighlightId'].showResults).toBe(false)
    })

    it('launchPoll closes a poll that is still open', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ activePollId: 'old', polls: { old: openPoll } })
      await act(async () => {
        await result.current.launchPoll({ question: 'Next?', options: ['A', 'B'] })
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({
          'polls/old/status': 'closed',
          'polls/old/closedAt': expect.any(Number),
          activePollId: 'mockHighlightId',
        })
      )
    })

    it('launchPoll rejects a draft with fewer than 2 options and writes nothing', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await expect(
        result.current.launchPoll({ question: 'Q', options: ['Only one'] })
      ).rejects.toThrow(/at least 2 options/)
      expect(firebaseMocks.update).not.toHaveBeenCalled()
    })

    it('closePoll closes the poll and stamps closedAt', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.closePoll('p1')
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/polls/p1' },
        { status: 'closed', closedAt: expect.any(Number) }
      )
    })

    it('setPollShowResults writes a boolean', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.setPollShowResults('p1', 1)
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/polls/p1/showResults' },
        true
      )
    })

    it('dismissPoll clears the active poll and closes it if still open', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ activePollId: 'p1', polls: { p1: openPoll } })
      await act(async () => {
        await result.current.dismissPoll()
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        {
          activePollId: null,
          'polls/p1/status': 'closed',
          'polls/p1/closedAt': expect.any(Number),
        }
      )
    })

    it('answerPoll writes the choice on the student node while the poll is open', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ activePollId: 'p1', polls: { p1: openPoll } })
      await act(async () => {
        await result.current.answerPoll('student-abc', 'p1', 1)
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc/pollResponses/p1' },
        { choice: 1, answeredAt: expect.any(Number) }
      )
    })

    it('answerPoll ignores a closed poll and an option it does not have', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        polls: { p1: { ...openPoll, status: 'closed' }, p2: openPoll },
      })
      await act(async () => {
        await result.current.answerPoll('student-abc', 'p1', 0)
        await result.current.answerPoll('student-abc', 'p2', 5)
      })
      expect(firebaseMocks.set).not.toHaveBeenCalled()
    })

    // #242: the dashboard creates a session only when none exists, inside a transaction, so
    // two tutor tabs opening together can't wipe a class that has already joined.
    it('createSessionIfAbsent writes a fresh session only when the node is empty', async () => {
      const { result } = renderHook(() => useSession('lesson-1', { enabled: true }))
      firebaseMocks.runTransaction.mockImplementation(async (refObj, updater) => {
        expect(refObj.path).toBe('sessions/lesson-1')
        return { committed: updater(null) !== undefined }
      })
      await act(async () => {
        await expect(result.current.createSessionIfAbsent()).resolves.toBe(true)
      })
      const updater = firebaseMocks.runTransaction.mock.calls[0][1]
      expect(updater(null)).toMatchObject({
        lessonId: 'lesson-1',
        state: 'waiting',
        currentTaskId: 1,
        students: {},
      })
      expect(updater({ state: 'active', students: { s1: { displayName: 'Ada' } } })).toBeUndefined()
      expect(firebaseMocks.set).not.toHaveBeenCalledWith(
        expect.objectContaining({ path: 'sessions/lesson-1' }),
        expect.anything()
      )
    })

    // A node with no `state` (left by a stale student tab writing after the session was
    // removed) has no Start or End button, so it counts as no session.
    it('createSessionIfAbsent replaces a node with no state, keeping only joining markers', async () => {
      const { result } = renderHook(() => useSession('lesson-1', { enabled: true }))
      firebaseMocks.runTransaction.mockImplementation(async () => ({ committed: true }))
      await act(async () => {
        await result.current.createSessionIfAbsent()
      })
      const updater = firebaseMocks.runTransaction.mock.calls[0][1]
      const joiningStudents = { temp1: { joinedAt: 7, typedName: 'Bo' } }
      const next = updater({
        teacherLeftAt: 5,
        joiningStudents,
        students: { junk: { currentCode: 'x' }, ada: { displayName: 'Ada', currentCode: 'y' } },
      })
      expect(next).toMatchObject({ state: 'waiting', currentTaskId: 1 })
      expect(next.students).toEqual({})
      expect(next.joiningStudents).toEqual(joiningStudents)
      expect(next).not.toHaveProperty('teacherLeftAt')
      for (const state of ['waiting', 'active', 'sandbox', 'ended']) {
        expect(updater({ state })).toBeUndefined()
      }
    })

    it('createSession and endSession reset the polls', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.createSession()
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ polls: null, activePollId: null })
      )
      await act(async () => {
        await result.current.endSession()
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ polls: null, activePollId: null })
      )
    })
  })

  describe('Show it', () => {
    it('startShowIt writes at most three ids with the current task', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ currentTaskId: 4 })
      await act(async () => {
        await result.current.startShowIt(['a', 'b', 'b', 'c', 'd'])
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/showIt' },
        { studentIds: ['a', 'b', 'c'], taskId: '4', startedAt: expect.any(Number) }
      )
    })

    it('startShowIt stores the view the task opens in; setShowItView updates the choice', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ currentTaskId: 4, showIt: { studentIds: ['a'], taskId: '4', startedAt: 1 } })
      await act(async () => {
        await result.current.startShowIt(['a'], 'single')
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/showIt' },
        { studentIds: ['a'], taskId: '4', startedAt: expect.any(Number), view: 'single', index: 0 }
      )
      await act(async () => {
        await result.current.setShowItView('single', 2)
        await result.current.setShowItView('grid', 1)
        await result.current.setShowItView('side', 9)
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/showIt' },
        { view: 'single', index: 2 }
      )
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/showIt' },
        { view: 'side', index: 2 }
      )
      expect(firebaseMocks.update).not.toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/showIt' },
        expect.objectContaining({ view: 'grid' })
      )
    })

    it('startShowIt with no ids writes nothing', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ currentTaskId: 4 })
      await act(async () => {
        await result.current.startShowIt([])
      })
      expect(firebaseMocks.set).not.toHaveBeenCalled()
    })

    it('stopShowIt clears it; setTaskId, createSession and endSession clear it too', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.stopShowIt()
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith({ path: 'sessions/lesson-1/showIt' }, null)
      firebaseMocks.set.mockClear()
      await act(async () => {
        await result.current.createSession()
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ showIt: null })
      )
      await act(async () => {
        await result.current.endSession()
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ showIt: null })
      )
      firebaseMocks.update.mockClear()
      await act(async () => {
        await result.current.setTaskId(2)
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ showIt: null })
      )
    })
  })

  describe('Presentation annotations (liveInk)', () => {
    it('setTaskId clears liveInk/{lessonId} — annotations belong to the task they were drawn on', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.setTaskId(3)
      })
      expect(firebaseMocks.remove).toHaveBeenCalledWith({ path: 'liveInk/lesson-1' })
      // Never under the session node, which every client streams.
      const updateCall = firebaseMocks.update.mock.calls.find(
        ([r]) => r.path === 'sessions/lesson-1'
      )
      expect(Object.keys(updateCall[1]).some((key) => key.includes('liveInk'))).toBe(false)
    })

    it('createSession and endSession clear liveInk/{lessonId} too', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.createSession()
      })
      expect(firebaseMocks.remove).toHaveBeenCalledWith({ path: 'liveInk/lesson-1' })
      firebaseMocks.remove.mockClear()
      await act(async () => {
        await result.current.endSession()
      })
      expect(firebaseMocks.remove).toHaveBeenCalledWith({ path: 'liveInk/lesson-1' })
    })

    it('subscribeLiveInk listens to the separate liveInk node and hands back its value', () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      let liveInkCallback = null
      const unsubscribe = vi.fn()
      firebaseMocks.onValue.mockImplementation((refObj, callback) => {
        if (refObj.path === 'liveInk/lesson-1') liveInkCallback = callback
        return unsubscribe
      })
      const received = vi.fn()
      const stop = result.current.subscribeLiveInk(received)
      liveInkCallback({ exists: () => true, val: () => ({ pointer: { rx: 0.5 } }) })
      expect(received).toHaveBeenCalledWith({ pointer: { rx: 0.5 } })
      liveInkCallback({ exists: () => false, val: () => null })
      expect(received).toHaveBeenLastCalledWith(null)
      expect(stop).toBe(unsubscribe)
    })
  })

  describe('taskTimeline (session report)', () => {
    function lastSessionUpdate() {
      return firebaseMocks.update.mock.calls
        .filter(([r]) => r.path === 'sessions/lesson-1')
        .at(-1)[1]
    }
    function timelineEntries(updates) {
      return Object.entries(updates).filter(([key]) => key.startsWith('taskTimeline/'))
    }

    it('startSession records the first task', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ state: 'waiting', currentTaskId: 3 })
      await act(async () => {
        await result.current.startSession()
      })
      const updates = lastSessionUpdate()
      expect(updates['taskTimeline/mockHighlightId']).toEqual({
        taskId: 3,
        startedAt: updates.startedAt,
      })
    })

    it('setTaskId records each change, information tasks included', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        state: 'active',
        currentTaskId: 1,
        taskTimeline: { a: { taskId: 1, startedAt: 100 } },
      })
      await act(async () => {
        await result.current.setTaskId(2)
      })
      const updates = lastSessionUpdate()
      expect(updates['taskTimeline/mockHighlightId']).toEqual({
        taskId: 2,
        startedAt: updates.currentTaskStartedAt,
      })
    })

    it('adds nothing for the task already last on the timeline', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        state: 'active',
        currentTaskId: 2,
        taskTimeline: { a: { taskId: 1, startedAt: 100 }, b: { taskId: 2, startedAt: 200 } },
      })
      await act(async () => {
        await result.current.setTaskId(2)
      })
      expect(timelineEntries(lastSessionUpdate())).toEqual([])
    })

    it('records nothing before the session starts or for the Go Live sandbox jump', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ state: 'waiting', currentTaskId: 1 })
      await act(async () => {
        await result.current.setTaskId(2)
      })
      expect(timelineEntries(lastSessionUpdate())).toEqual([])

      fireSession({ state: 'active', currentTaskId: 1 })
      await act(async () => {
        await result.current.setTaskId(4, { recordTimeline: false })
      })
      expect(timelineEntries(lastSessionUpdate())).toEqual([])
    })

    it('exitSandbox records a return to a task other than the last one', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        state: 'sandbox',
        currentTaskId: 9,
        sandboxPreviousTaskId: 4,
        taskTimeline: { a: { taskId: 3, startedAt: 100 } },
      })
      await act(async () => {
        await result.current.exitSandbox()
      })
      expect(lastSessionUpdate()['taskTimeline/mockHighlightId']).toMatchObject({ taskId: 4 })
    })
  })

  describe('recordStudentTyping', () => {
    it("writes the task's typing totals to the student's own typingLog", async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      const record = { charsTyped: 12, activeTypingMs: 6000, corrections: 1 }
      await act(async () => {
        await result.current.recordStudentTyping('s1', 3, record)
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/s1/typingLog/3' },
        record
      )
    })
  })

  describe('enterSandbox / exitSandbox', () => {
    it('records previousTaskId as sandboxPreviousTaskId when provided', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.enterSandbox({ code: 'x = 1', previousTaskId: 5 })
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ state: 'sandbox', sandboxPreviousTaskId: 5 })
      )
    })

    it('restores currentTaskId from sandboxPreviousTaskId and clears it on exit', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ state: 'sandbox', currentTaskId: 9, sandboxPreviousTaskId: 4 })
      await act(async () => {
        await result.current.exitSandbox()
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ state: 'active', currentTaskId: 4, sandboxPreviousTaskId: null })
      )
    })

    it('leaves currentTaskId untouched when no sandboxPreviousTaskId was recorded', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ state: 'sandbox', currentTaskId: 9, sandboxPreviousTaskId: null })
      await act(async () => {
        await result.current.exitSandbox()
      })
      const [, updates] = firebaseMocks.update.mock.calls.at(-1)
      expect(updates).not.toHaveProperty('currentTaskId')
    })
  })

  describe('teacher live editing', () => {
    it('encodes HTML file arrays by filename before sending a live edit', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.pushTeacherLiveCode('student-abc', {
          activeFile: 'app.js',
          workspace: 'tilemaps',
          files: [
            { name: 'index.html', content: '<h1>Hello</h1>' },
            { name: 'app.js', content: 'console.log("hello")' },
          ],
        })
      })

      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc' },
        {
          teacherLiveFiles: {
            index__dot__html: '<h1>Hello</h1>',
            app__dot__js: 'console.log("hello")',
          },
          teacherLiveActiveFile: 'app.js',
          teacherLiveWorkspace: 'tilemaps',
        }
      )
    })

    it('commits HTML file arrays as encoded student files', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.commitTeacherEdit('student-abc', {
          files: [{ name: 'index.html', content: '<p>Updated</p>' }],
        })
      })

      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc' },
        expect.objectContaining({
          teacherEditApplyFiles: { index__dot__html: '<p>Updated</p>' },
          currentFiles: { index__dot__html: '<p>Updated</p>' },
        })
      )
    })
  })

  describe('setExplainerShowComplete', () => {
    it('writes explainerShowComplete: true via firebase update', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.setExplainerShowComplete(true)
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        { explainerShowComplete: true }
      )
    })

    it('coerces truthy/falsy values to booleans', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.setExplainerShowComplete(0)
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        { explainerShowComplete: false }
      )
    })
  })

  describe('endSession', () => {
    it('writes state: "ended" via firebase update', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.endSession()
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ state: 'ended', endedAt: expect.any(Number) })
      )
    })

    it('clears any session-only lesson override so a restart starts from the published lesson', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.endSession()
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ lessonOverrideTasks: null })
      )
    })

    it('clears the class "Keep showing live code" pin', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ state: 'active', teacherLiveReferenceVisibleToAll: 1000 })
      await act(async () => {
        await result.current.endSession()
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ teacherLiveReferenceVisibleToAll: null })
      )
    })

    it('resets videoCallLink to null', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.endSession()
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ videoCallLink: null })
      )
    })

    it('resets videoCallBroadcastAt to null', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.endSession()
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ videoCallBroadcastAt: null })
      )
    })
  })

  describe('createSession', () => {
    it('records the tutor who opened it as ownerUid (tutor privacy: reports follow it)', async () => {
      const { result } = renderHook(() => useSession('lesson-1~sam', { ownerUid: 'tutor-a' }))
      await act(async () => {
        await result.current.createSession()
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1~sam' },
        expect.objectContaining({ ownerUid: 'tutor-a' })
      )
    })

    it('keeps the owner on Restart, so a class an admin restarts stays the tutor’s', async () => {
      const { result } = renderHook(() => useSession('lesson-1~sam', { ownerUid: 'ryan-uid' }))
      fireSession({ state: 'active', ownerUid: 'tutor-a' })
      await act(async () => {
        await result.current.restartSession()
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1~sam' },
        expect.objectContaining({ ownerUid: 'tutor-a' })
      )
    })

    // 1A: an admin opening a tutor's class passes no owner (TeacherView), so the session starts
    // with a blank owner; the tutor whose key it is claims it when they open it.
    it('leaves the owner blank when an admin creates a tutor’s session', async () => {
      const { result } = renderHook(() => useSession('lesson-1~sam', { ownerUid: null }))
      firebaseMocks.runTransaction.mockImplementation(async () => ({ committed: true }))
      await act(async () => {
        await result.current.createSessionIfAbsent()
      })
      expect(firebaseMocks.runTransaction.mock.calls[0][1](null).ownerUid).toBeNull()
    })

    // The Restart button: the class has ended and the admin's window passes no owner.
    it('keeps the tutor as owner when an admin restarts their ended class', async () => {
      const { result } = renderHook(() => useSession('lesson-1~sam', { ownerUid: null }))
      fireSession({ state: 'ended', ownerUid: 'tutor-a' })
      await act(async () => {
        await result.current.restartSession()
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1~sam' },
        expect.objectContaining({ state: 'waiting', ownerUid: 'tutor-a' })
      )
    })

    it.each([null, 'admin-b'])(
      'keeps the owner of a node with no state when it is replaced (opener %s)',
      async (opener) => {
        const { result } = renderHook(() => useSession('lesson-1', { ownerUid: opener }))
        firebaseMocks.runTransaction.mockImplementation(async () => ({ committed: true }))
        await act(async () => {
          await result.current.createSessionIfAbsent()
        })
        const updater = firebaseMocks.runTransaction.mock.calls[0][1]
        expect(updater({ ownerUid: 'tutor-a' }).ownerUid).toBe('tutor-a')
        expect(updater({ students: {} }).ownerUid).toBe(opener)
      }
    )

    it('lets the key’s tutor claim a blank owner, never replacing one', async () => {
      firebaseMocks.runTransaction.mockImplementation(async () => ({ committed: true }))
      renderHook(() => useSession('lesson-1~sam', { ownerUid: 'tutor-a' }))
      fireSession({ state: 'waiting', ownerUid: null })
      const claims = firebaseMocks.runTransaction.mock.calls.filter(
        ([refObj]) => refObj.path === 'sessions/lesson-1~sam/ownerUid'
      )
      expect(claims).toHaveLength(1)
      const claim = claims[0][1]
      expect(claim(null)).toBe('tutor-a')
      expect(claim('tutor-b')).toBeUndefined()
    })

    it.each([
      ['an admin (no owner of their own)', null, { state: 'active', ownerUid: null }],
      ['an owned session', 'tutor-a', { state: 'active', ownerUid: 'ryan-uid' }],
      ['an ended session', 'tutor-a', { state: 'ended', ownerUid: null }],
      ['a node with no state', 'tutor-a', { students: {} }],
    ])('makes no claim for %s', (_name, ownerUid, data) => {
      renderHook(() => useSession('lesson-1~sam', { ownerUid }))
      fireSession(data)
      const paths = firebaseMocks.runTransaction.mock.calls.map(([refObj]) => refObj.path)
      expect(paths).not.toContain('sessions/lesson-1~sam/ownerUid')
    })

    it('initialises lessonOverrideTasks to null', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.createSession()
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ lessonOverrideTasks: null })
      )
    })

    it('initialises explainerShowComplete to false', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.createSession()
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ explainerShowComplete: false })
      )
    })

    it('initialises videoCallLink to null', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.createSession()
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ videoCallLink: null })
      )
    })

    it('initialises videoCallBroadcastAt to null so an old broadcast never carries over', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.createSession()
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ videoCallBroadcastAt: null })
      )
    })
  })

  describe('updateVideoCallLink', () => {
    it('writes a trimmed https URL to the session videoCallLink path', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.updateVideoCallLink('https://zoom.us/j/123  ')
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/videoCallLink' },
        'https://zoom.us/j/123'
      )
    })

    it('accepts an http URL', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.updateVideoCallLink('http://example.com/call')
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/videoCallLink' },
        'http://example.com/call'
      )
    })

    it('rejects a non-http(s) URL and does not write', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await expect(result.current.updateVideoCallLink('javascript:alert(1)')).rejects.toThrow()
      expect(firebaseMocks.set).not.toHaveBeenCalled()
    })

    it('rejects a value that is not a valid URL at all', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await expect(result.current.updateVideoCallLink('not a url')).rejects.toThrow()
      expect(firebaseMocks.set).not.toHaveBeenCalled()
    })

    it('clears the link by writing null when passed an empty string', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.updateVideoCallLink('')
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/videoCallLink' },
        null
      )
    })
  })

  describe('sendVideoCallLink', () => {
    it('writes a videoCallLinkPushedAt timestamp to the student node', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.sendVideoCallLink('student-abc')
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc' },
        { videoCallLinkPushedAt: expect.any(Number) }
      )
    })
  })

  describe('broadcastVideoCallLink', () => {
    it('writes a session-wide videoCallBroadcastAt timestamp', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.broadcastVideoCallLink()
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/videoCallBroadcastAt' },
        expect.any(Number)
      )
    })
  })

  describe('requestFullscreenForAll', () => {
    it('writes a fullscreenRequestedAt timestamp via firebase update', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.requestFullscreenForAll()
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        { fullscreenRequestedAt: expect.any(Number) }
      )
    })
  })

  describe('requestFullscreenForStudent', () => {
    it('writes a fullscreenRequestedAt timestamp under just that student, not the whole session', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.requestFullscreenForStudent('student-abc')
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc' },
        { fullscreenRequestedAt: expect.any(Number) }
      )
    })
  })

  describe('setAutoRevealStage', () => {
    it('writes a known mode, and null for anything else', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.setAutoRevealStage('student-abc', 'support')
        await result.current.setAutoRevealStage('student-abc', 'bogus')
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc' },
        { autoRevealStage: 'support' }
      )
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc' },
        { autoRevealStage: null }
      )
    })
  })

  describe('nudges', () => {
    it('nudgeStudent stamps nudgePushedAt on just that student', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.nudgeStudent('student-abc')
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc' },
        { nudgePushedAt: expect.any(Number) }
      )
    })

    it('sendThumbsUp stamps thumbsUpPushedAt on just that student', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.sendThumbsUp('student-abc')
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc' },
        { thumbsUpPushedAt: expect.any(Number) }
      )
    })

    it('nudgeAwayStudents stamps a session-level nudgeAwayPushedAt', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.nudgeAwayStudents()
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        { nudgeAwayPushedAt: expect.any(Number) }
      )
    })
  })

  describe('writeStudentInteraction viewingShareId', () => {
    it('writes viewingShareId when a student opens a shared workspace', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.writeStudentInteraction('student-abc', { viewingShareId: 'share-1' })
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc' },
        { viewingShareId: 'share-1' }
      )
    })

    it('clears viewingShareId (explicit null) when the student closes it', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.writeStudentInteraction('student-abc', { viewingShareId: null })
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc' },
        { viewingShareId: null }
      )
    })
  })

  describe('setTeacherLive', () => {
    it('encodes dotted file keys before writing, so HTML lessons do not break Realtime Database key rules', async () => {
      const { result } = renderHook(() => useSession('html-1-1'))
      await act(async () => {
        await result.current.setTeacherLive({
          source: 'teacher',
          taskId: 1,
          files: { 'index.html': '<main />', 'style.css': 'body {}' },
        })
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/html-1-1/teacherLive' },
        expect.objectContaining({
          files: { index__dot__html: '<main />', style__dot__css: 'body {}' },
        })
      )
    })

    it('clears the teacherLive node when called with null', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.setTeacherLive(null)
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/teacherLive' },
        null
      )
    })
  })

  describe('setTeacherLiveReference', () => {
    it('writes to a separate teacherLiveReference node, encoding dotted file keys', async () => {
      const { result } = renderHook(() => useSession('html-1-1'))
      await act(async () => {
        await result.current.setTeacherLiveReference({
          taskId: 1,
          files: { 'index.html': '<main />' },
        })
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/html-1-1/teacherLiveReference' },
        expect.objectContaining({
          active: true,
          taskId: 1,
          files: { index__dot__html: '<main />' },
        })
      )
    })

    it('registers an onDisconnect cleanup so it never outlives the Presentation window', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.setTeacherLiveReference({ taskId: 1, code: 'print("hi")' })
      })
      expect(firebaseMocks.onDisconnect).toHaveBeenCalledWith({
        path: 'sessions/lesson-1/teacherLiveReference',
      })
    })

    it('clears the teacherLiveReference node when called with null', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.setTeacherLiveReference(null)
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/teacherLiveReference' },
        null
      )
    })
  })

  describe('updateTeacherLive', () => {
    it('encodes dotted file keys before writing via update', async () => {
      const { result } = renderHook(() => useSession('html-2-1'))
      await act(async () => {
        await result.current.updateTeacherLive({ files: { 'index.html': '<main />' } })
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/html-2-1/teacherLive' },
        expect.objectContaining({ files: { index__dot__html: '<main />' } })
      )
    })

    it('leaves payloads without a files map untouched', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.updateTeacherLive({ output: 'hi' })
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/teacherLive' },
        expect.objectContaining({ output: 'hi' })
      )
    })
  })

  describe('pushLessonOverride', () => {
    it('writes the tasks array to the session lessonOverrideTasks path', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      const tasks = [{ id: 1, title: 'Edited' }]
      await act(async () => {
        await result.current.pushLessonOverride(tasks)
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/lessonOverrideTasks' },
        tasks
      )
    })
  })

  describe('clearLessonOverride', () => {
    it('clears the lessonOverrideTasks path back to null', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.clearLessonOverride()
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/lessonOverrideTasks' },
        null
      )
    })
  })

  describe('renameStudent', () => {
    it('writes the new name to the student displayName path', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.renameStudent('student-123', 'Alex')
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-123/displayName' },
        'Alex'
      )
    })
  })

  // ─── Student sync ───────────────────────────────────────────────────────────

  describe('overrideStudentCheck', () => {
    it('records override metadata when a teacher manually passes a failed student', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        currentTaskId: 1,
        students: { 'student-abc': { checkPassed: false } },
        attemptLog: {
          'student-abc': {
            1: {
              k1: { attemptNumber: 1, retries: 2, passed: false },
            },
          },
        },
      })

      await act(async () => {
        await result.current.overrideStudentCheck('student-abc', true, null, 1)
      })

      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({
          'students/student-abc/checkOverridePassed': true,
          'students/student-abc/checkOverrideHint': null,
          'students/student-abc/checkOverridePushedAt': expect.any(Number),
          'overrideLog/student-abc/1': {
            taskId: 1,
            overriddenAt: { '.sv': 'timestamp' },
            attemptNumber: 3,
            previousCheckState: 'failed',
            source: 'teacher',
          },
        })
      )
    })

    it('does not record override metadata when the teacher applies a fail override', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ currentTaskId: 1, students: { 'student-abc': { checkPassed: false } } })

      await act(async () => {
        await result.current.overrideStudentCheck('student-abc', false, 'Try again', 1)
      })

      const [, updates] = firebaseMocks.update.mock.calls.at(-1)
      expect(updates).toMatchObject({
        'students/student-abc/checkOverridePassed': false,
        'students/student-abc/checkOverrideHint': 'Try again',
      })
      expect(updates).not.toHaveProperty('overrideLog/student-abc/1')
    })
  })

  describe('sendHintToStudent', () => {
    it('writes teacherHint only, with no check-override fields', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ currentTaskId: 4, students: { 'student-abc': {} } })
      await act(async () => {
        await result.current.sendHintToStudent('student-abc', '  Look at line 3  ')
      })
      const [target, updates] = firebaseMocks.update.mock.calls.at(-1)
      expect(target).toEqual({ path: 'sessions/lesson-1/students/student-abc' })
      expect(updates).toEqual({
        teacherHint: { text: 'Look at line 3', taskId: '4', at: expect.any(Number) },
      })
    })

    it('ignores an empty hint', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ currentTaskId: 4 })
      firebaseMocks.update.mockClear()
      await act(async () => {
        await result.current.sendHintToStudent('student-abc', '   ')
      })
      expect(firebaseMocks.update).not.toHaveBeenCalled()
    })
  })

  describe('recordClassAdvanceOverrides', () => {
    it('records overrides for students who have not passed the task being left', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        currentTaskId: 1,
        students: {
          alice: { checkPassed: false },
          bob: { checkPassed: true },
          cara: { checkPassed: false },
          dana: { checkOverridePassed: true },
        },
        attemptLog: {
          alice: {
            1: {
              k1: { attemptNumber: 1, retries: 0, passed: false },
              k2: { attemptNumber: 2, retries: 1, passed: false },
            },
          },
        },
      })

      await act(async () => {
        await result.current.recordClassAdvanceOverrides(1)
      })

      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        {
          'overrideLog/alice/1': {
            taskId: 1,
            overriddenAt: { '.sv': 'timestamp' },
            attemptNumber: 3,
            previousCheckState: 'failed',
            source: 'class_advance',
          },
          'overrideLog/cara/1': {
            taskId: 1,
            overriddenAt: { '.sv': 'timestamp' },
            attemptNumber: 0,
            previousCheckState: 'unattempted',
            source: 'class_advance',
          },
        }
      )
    })

    it('ignores auto-check-on-leave records when counting attempts', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        currentTaskId: 1,
        students: { alice: { checkPassed: false } },
        attemptLog: {
          alice: {
            1: {
              k1: {
                attemptNumber: 0,
                retries: 0,
                passed: false,
                auto: 'leave',
                autoResult: 'failed',
              },
            },
          },
        },
      })

      await act(async () => {
        await result.current.recordClassAdvanceOverrides(1)
      })

      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        {
          'overrideLog/alice/1': {
            taskId: 1,
            overriddenAt: { '.sv': 'timestamp' },
            attemptNumber: 0,
            previousCheckState: 'unattempted',
            source: 'class_advance',
          },
        }
      )
    })

    it('does nothing when every student has already passed or been manually passed', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        currentTaskId: 1,
        students: {
          alice: { checkPassed: true },
          bob: { checkOverridePassed: true },
        },
      })

      await act(async () => {
        await result.current.recordClassAdvanceOverrides(1)
      })

      expect(firebaseMocks.update).not.toHaveBeenCalled()
    })
  })

  describe('recordSupportStageReveal', () => {
    it('writes a support-stage reveal record with source and attempt count', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        currentTaskId: 1,
        students: { 'student-abc': { checkPassed: false } },
        attemptLog: {
          'student-abc': {
            1: {
              k1: { attemptNumber: 1, retries: 1, passed: false },
            },
          },
        },
      })

      await act(async () => {
        await result.current.recordSupportStageReveal('student-abc', 1, 0, {
          source: 'teacher',
          stageLabel: 'With name started',
        })
      })

      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/supportRevealLog/student-abc/1/0' },
        {
          taskId: 1,
          stageIndex: 0,
          stageLabel: 'With name started',
          source: 'teacher',
          attemptNumber: 2,
          revealedAt: { '.sv': 'timestamp' },
        }
      )
    })

    it('records a pinned live-code reveal with the pin it belongs to', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ currentTaskId: 1, students: { 'student-abc': {} } })

      await act(async () => {
        await result.current.recordSupportStageReveal('student-abc', 1, 'teacherLivePinned', {
          source: 'teacher-auto',
          stageLabel: "Teacher's live code (kept on)",
          pinnedAt: 1000,
        })
      })

      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/supportRevealLog/student-abc/1/teacherLivePinned' },
        expect.objectContaining({
          stageIndex: 'teacherLivePinned',
          source: 'teacher-auto',
          pinnedAt: 1000,
        })
      )
    })

    it('does not rewrite a one-off live-code reveal already logged for the task', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        currentTaskId: 1,
        students: { 'student-abc': {} },
        supportRevealLog: { 'student-abc': { 1: { teacherLive: { source: 'teacher' } } } },
      })

      await act(async () => {
        await result.current.recordSupportStageReveal('student-abc', 1, 'teacherLive', {
          source: 'teacher',
        })
      })

      expect(firebaseMocks.set).not.toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/supportRevealLog/student-abc/1/teacherLive' },
        expect.anything()
      )
    })
  })

  describe('setTaskRating', () => {
    it('writes a task rating record', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ currentTaskId: 1 })

      await act(async () => {
        await result.current.setTaskRating(1, {
          rating: 4,
          whatWorkedWell: 'Good pacing',
          whatDidntWork: 'Check was flaky',
        })
      })

      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/taskRatingLog/1' },
        {
          taskId: 1,
          rating: 4,
          whatWorkedWell: 'Good pacing',
          whatDidntWork: 'Check was flaky',
          submittedAt: { '.sv': 'timestamp' },
        }
      )
    })

    it('removes the record instead of writing an all-blank rating', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ currentTaskId: 1 })

      await act(async () => {
        await result.current.setTaskRating(1, {
          rating: null,
          whatWorkedWell: '',
          whatDidntWork: '',
        })
      })

      expect(firebaseMocks.remove).toHaveBeenCalledWith({
        path: 'sessions/lesson-1/taskRatingLog/1',
      })
      expect(firebaseMocks.set).not.toHaveBeenCalled()
    })
  })

  describe('writeStudentCode', () => {
    it('writes code to the student currentCode path', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.writeStudentCode('student-abc', 'print("hi")')
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc/currentCode' },
        'print("hi")'
      )
    })

    it('writes to whichever student ID is provided — the activeStudentView guard lives at the call site', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.writeStudentCode('watched-student', 'x = 1')
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/watched-student/currentCode' },
        'x = 1'
      )
    })
  })

  describe('writeStudentInputState', () => {
    it('writes the pending input() prompt and typed-so-far value', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.writeStudentInputState('student-abc', {
          prompt: 'Name?',
          value: 'Jam',
        })
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc' },
        { currentInputPrompt: 'Name?', currentInput: 'Jam' }
      )
    })

    it('defaults to a cleared prompt/value when passed nothing', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.writeStudentInputState('student-abc')
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc' },
        { currentInputPrompt: null, currentInput: '' }
      )
    })

    it('writes output in the same update when given, so echo and prompt change together', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.writeStudentInputState('student-abc', {
          prompt: null,
          value: '',
          output: 'Name? Sam\n',
        })
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc' },
        { currentInputPrompt: null, currentInput: '', currentOutput: 'Name? Sam\n' }
      )
    })
  })

  describe('writeStudentCodeArrangeSlots', () => {
    it('writes slot state to the student currentCodeArrangeSlots path', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.writeStudentCodeArrangeSlots('student-abc', { L1: 'L1', L2: 'D1' })
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc/currentCodeArrangeSlots' },
        { L1: 'L1', L2: 'D1' }
      )
    })

    it('writes null when passed no slot state', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.writeStudentCodeArrangeSlots('student-abc', undefined)
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc/currentCodeArrangeSlots' },
        null
      )
    })
  })

  describe('setTaskId clears currentCodeArrangeSlots', () => {
    it('nulls currentCodeArrangeSlots for every student on task change', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        state: 'active',
        currentTaskId: 1,
        isPaused: false,
        students: { 'student-abc': { displayName: 'Jamie' } },
      })
      await act(async () => {
        await result.current.setTaskId(2)
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ 'students/student-abc/currentCodeArrangeSlots': null })
      )
    })
  })

  // The 👀 visible-panes badge belongs to the task it was reported on — the student
  // re-reports the new task's panes (empty on information/activity tasks).
  describe('setTaskId clears visiblePanes', () => {
    it('nulls visiblePanes for every student on task change', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        state: 'active',
        currentTaskId: 1,
        isPaused: false,
        students: { 'student-abc': { displayName: 'Jamie', visiblePanes: ['instructions'] } },
      })
      await act(async () => {
        await result.current.setTaskId(2)
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        expect.objectContaining({ 'students/student-abc/visiblePanes': null })
      )
    })
  })

  // Phase 0 characterisation (docs/architecture/modular-activities-plan.md step 0.3):
  // the exact per-student wipe list on task change, including the quiz /
  // code_arrange mirrors (currentAnswer, currentCodeArrangeSlots) and the
  // teacher answer edit, so a new Activity state field can't silently survive
  // (or a required one silently vanish from) a task switch.
  describe('characterisation: setTaskId wipe list', () => {
    it('writes exactly these session and per-student fields', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        state: 'active',
        currentTaskId: 1,
        isPaused: false,
        students: { s1: { displayName: 'Jamie', currentAnswer: '{"p1":"p1"}' } },
      })
      await act(async () => {
        await result.current.setTaskId(2)
      })
      const [target, updates] = firebaseMocks.update.mock.calls.at(-1)
      expect(target).toEqual({ path: 'sessions/lesson-1' })
      const student = Object.fromEntries(
        Object.entries(updates)
          .filter(([key]) => key.startsWith('students/s1/'))
          .map(([key, value]) => [key.slice('students/s1/'.length), value])
      )
      const session = Object.fromEntries(
        Object.entries(updates).filter(([key]) => !key.startsWith('students/'))
      )
      expect(session).toEqual({
        currentTaskId: 2,
        currentTaskStartedAt: expect.any(Number),
        explainerShowComplete: false,
        teacherClassPaneCommand: null,
        showIt: null,
        'taskStartTimes/2': session.currentTaskStartedAt,
        // The report's taskTimeline entry (push key from the firebase mock).
        'taskTimeline/mockHighlightId': { taskId: 2, startedAt: session.currentTaskStartedAt },
      })
      expect(student).toEqual({
        checkPassed: null,
        lastRunStatus: null,
        lastRunError: null,
        studentHint: null,
        teacherHint: null,
        hintOffer: null,
        currentOutput: '',
        currentCode: '',
        currentArcadeDesign: null,
        currentVariables: null,
        currentStageResult: null,
        currentSpriteState: null,
        currentCursor: null,
        currentBlockDrag: null,
        currentCodeArrangeSlots: null,
        currentFiles: null,
        currentAnswer: null,
        currentSelection: null,
        currentActivity: null,
        currentActiveFile: null,
        checkOverridePassed: null,
        checkOverrideHint: null,
        checkOverridePushedAt: null,
        needsHelp: null,
        currentTopicId: null,
        sentToTopicId: null,
        sentToTopicPushedAt: null,
        teacherMessage: null,
        teacherMessagePushedAt: null,
        thumbsUpPushedAt: null,
        teacherEditRequestedAt: null,
        teacherEditAcceptedAt: null,
        teacherLiveCode: null,
        teacherLiveFiles: null,
        teacherLiveActiveFile: null,
        teacherLiveWorkspace: null,
        teacherLiveArcadeDesign: null,
        teacherEditApplyCode: null,
        teacherEditApplyFiles: null,
        teacherEditApplyArcadeDesign: null,
        teacherEditAppliedAt: null,
        teacherAnswerEdit: null,
        remoteRunPushedAt: null,
        remoteRunTaskId: null,
        teacherAssistedTaskId: null,
        teacherStageRequestedAt: null,
        teacherStagePendingAction: null,
        teacherStageAcceptedAt: null,
        teacherHighlights: null,
        teacherTileHighlights: null,
        currentDraft: null,
        teacherPaneCommand: null,
        sideQuestOpen: null,
        sideQuestCode: null,
        visiblePanes: null,
        shareRequestedAt: null,
        shareRequestTaskId: null,
        shareRequestOrigin: null,
        shareSnapshotRequestedAt: null,
      })
      // Not wiped today: the Turtle result mirror and the input() prompt mirror.
      expect(student).not.toHaveProperty('currentTurtleResult')
      expect(student).not.toHaveProperty('currentInputPrompt')
      expect(student).not.toHaveProperty('currentInput')
    })

    it('writes no per-student keys when the session has no students', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ state: 'active', currentTaskId: 1, isPaused: false })
      await act(async () => {
        await result.current.setTaskId(2)
      })
      const [, updates] = firebaseMocks.update.mock.calls.at(-1)
      expect(Object.keys(updates).some((key) => key.startsWith('students/'))).toBe(false)
    })
  })

  describe('characterisation: quiz answer writes', () => {
    it('writeStudentAnswer sets currentAnswer verbatim', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.writeStudentAnswer('s1', '{"p1":"p1"}')
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/s1/currentAnswer' },
        '{"p1":"p1"}'
      )
    })

    it('writeStudentRun merges the submitted answer with run status and result', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.writeStudentRun('s1', {
          answer: 'b',
          status: 'submitted',
          checkPassed: false,
        })
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/s1' },
        {
          lastRunStatus: 'submitted',
          lastRunAt: expect.any(Number),
          lastRunError: null,
          checkPassed: false,
          currentAnswer: 'b',
        }
      )
    })

    it('writeStudentRun records the error line of a crashed run and clears it on the next', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.writeStudentRun('s1', {
          status: 'error',
          errorText: "  Line 3: NameError: name 'x' is not defined  ",
        })
      })
      expect(firebaseMocks.update).toHaveBeenLastCalledWith(
        { path: 'sessions/lesson-1/students/s1' },
        expect.objectContaining({
          lastRunStatus: 'error',
          lastRunError: "Line 3: NameError: name 'x' is not defined",
        })
      )
      await act(async () => {
        await result.current.writeStudentRun('s1', { status: 'success', errorText: 'ignored' })
      })
      expect(firebaseMocks.update).toHaveBeenLastCalledWith(
        { path: 'sessions/lesson-1/students/s1' },
        expect.objectContaining({ lastRunStatus: 'success', lastRunError: null })
      )
    })

    it('writeStudentHintState writes only the hint fields it is given', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      const hint = { text: 'Use quotes', source: 'check', failStreak: 2, taskId: '1', at: 5 }
      await act(async () => {
        await result.current.writeStudentHintState('s1', { studentHint: hint })
      })
      expect(firebaseMocks.update).toHaveBeenLastCalledWith(
        { path: 'sessions/lesson-1/students/s1' },
        { studentHint: hint }
      )
      await act(async () => {
        await result.current.writeStudentHintState('s1', { studentHint: null, hintOffer: null })
      })
      expect(firebaseMocks.update).toHaveBeenLastCalledWith(
        { path: 'sessions/lesson-1/students/s1' },
        { studentHint: null, hintOffer: null }
      )
      const calls = firebaseMocks.update.mock.calls.length
      await act(async () => {
        await result.current.writeStudentHintState('s1', {})
      })
      expect(firebaseMocks.update.mock.calls.length).toBe(calls)
    })
  })

  // ─── Remote reset ───────────────────────────────────────────────────────────

  describe('recordStudentCarryFallback', () => {
    it('writes carry fallback metadata under the student-owned log', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.recordStudentCarryFallback('student-abc', 3, {
          field: 'carryCodeFrom',
          requestedSourceTaskId: 2,
          resolvedSourceTaskId: 1,
          skippedSourceTaskIds: [2],
        })
      })

      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/carryFallbackLog/student-abc/3' },
        {
          taskId: 3,
          field: 'carryCodeFrom',
          requestedSourceTaskId: 2,
          resolvedSourceTaskId: 1,
          skippedSourceTaskIds: [2],
          fallbackAt: { '.sv': 'timestamp' },
        }
      )
    })
  })

  describe('pushResetToStudent', () => {
    it('writes remoteResetAction and remoteResetPushedAt to the student node', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.pushResetToStudent('student-xyz', 'complete')
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-xyz' },
        expect.objectContaining({
          remoteResetAction: 'complete',
          remoteResetPushedAt: expect.any(Number),
        })
      )
    })
  })

  describe('pushRemoteRun', () => {
    it('stamps remoteRunPushedAt and the task it was requested for', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.pushRemoteRun('student-xyz')
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-xyz' },
        expect.objectContaining({ remoteRunPushedAt: expect.any(Number) })
      )
    })

    it('clearRemoteRun consumes the request', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.clearRemoteRun('student-xyz')
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-xyz/remoteRunPushedAt' },
        null
      )
    })
  })

  describe('pushTeacherAnswerEdit', () => {
    it('mirrors the edited answer and pushes a timestamped edit plus the assisted marker', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.pushTeacherAnswerEdit('student-xyz', {
          answer: '{"p1":"p1"}',
          passed: true,
        })
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-xyz' },
        expect.objectContaining({
          currentAnswer: '{"p1":"p1"}',
          teacherAnswerEdit: expect.objectContaining({
            answer: '{"p1":"p1"}',
            codeArrangeSlots: null,
            passed: true,
            at: expect.any(Number),
          }),
        })
      )
    })

    it('writes code arrange slots without touching currentAnswer', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.pushTeacherAnswerEdit('student-xyz', {
          codeArrangeSlots: { s1: 's2' },
        })
      })
      const updates = firebaseMocks.update.mock.calls.at(-1)[1]
      expect(updates.currentCodeArrangeSlots).toEqual({ s1: 's2' })
      expect(updates).not.toHaveProperty('currentAnswer')
      expect(updates.teacherAnswerEdit.passed).toBeNull()
    })

    it('clearTeacherAnswerEdit removes a superseded pending edit', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.clearTeacherAnswerEdit('student-xyz')
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-xyz/teacherAnswerEdit' },
        null
      )
    })
  })

  describe('pushTeacherHighlight', () => {
    it('encodes the file key and writes a new entry under a push()-generated id', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.pushTeacherHighlight('student-xyz', {
          file: 'index.html',
          from: 12,
          to: 34,
          emoji: '✅',
          note: 'Nice work',
        })
      })
      expect(firebaseMocks.push).toHaveBeenCalledWith({
        path: 'sessions/lesson-1/students/student-xyz/teacherHighlights',
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        {
          path: 'sessions/lesson-1/students/student-xyz/teacherHighlights/mockHighlightId',
          key: 'mockHighlightId',
        },
        expect.objectContaining({
          file: 'index__dot__html',
          from: 12,
          to: 34,
          emoji: '✅',
          note: 'Nice work',
          createdAt: expect.any(Number),
        })
      )
    })

    it('defaults a missing note to null', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.pushTeacherHighlight('student-xyz', {
          file: '',
          from: 0,
          to: 4,
          emoji: '❓',
        })
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ note: null, kind: null })
      )
    })

    it("stores kind 'pin' for a pin and nothing else for it", async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.pushTeacherHighlight('student-xyz', {
          file: 'main.py',
          from: 5,
          to: 5,
          emoji: '📌',
          note: 'Write this here',
          kind: 'pin',
        })
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ from: 5, to: 5, kind: 'pin', note: 'Write this here' })
      )
    })
  })

  describe('logAttempt', () => {
    it('keeps logging a changeable (ungraded) answer after a pass, but not a graded one', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-abc', 7, { submission: 'a', passed: true })
      })
      const afterFirst = firebaseMocks.set.mock.calls.length
      await act(async () => {
        await result.current.logAttempt('student-abc', 7, { submission: 'b', passed: true })
      })
      expect(firebaseMocks.set.mock.calls.length).toBe(afterFirst)
      await act(async () => {
        await result.current.logAttempt('student-abc', 7, {
          submission: 'b',
          passed: true,
          changeable: true,
        })
      })
      expect(firebaseMocks.set.mock.calls.length).toBe(afterFirst + 1)
      expect(firebaseMocks.set.mock.calls.at(-1)[1]).toMatchObject({
        submission: 'b',
        passed: true,
      })
    })

    it('pushes an auto-check-on-leave record with passed false and the verdict', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, {
          submission: 'print(1)',
          passed: true,
          suggestion: '',
          auto: 'leave',
          autoResult: 'passed',
        })
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'sessions/lesson-1/attemptLog/student-abc/1/mockHighlightId',
        }),
        {
          submission: 'print(1)',
          passed: false,
          suggestion: null,
          auto: 'leave',
          autoResult: 'passed',
          attemptNumber: 0,
          retries: 0,
          loggedAt: { '.sv': 'timestamp' },
        }
      )
    })

    it('reads an unknown leave verdict as not_run', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, {
          submission: 'x',
          auto: 'leave',
          autoResult: 'bogus',
        })
      })
      expect(firebaseMocks.set).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ auto: 'leave', autoResult: 'not_run', passed: false })
      )
    })

    it('a leave record neither de-duplicates against nor bumps a real attempt', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, { submission: 'code v1', passed: false })
      })
      firebaseMocks.update.mockClear()
      firebaseMocks.set.mockClear()
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, {
          submission: 'code v1',
          auto: 'leave',
          autoResult: 'failed',
        })
      })
      expect(firebaseMocks.update).not.toHaveBeenCalled()
      expect(firebaseMocks.set).toHaveBeenCalledTimes(1)
      // The next real attempt with the same code still bumps the real entry's retries.
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, { submission: 'code v1', passed: false })
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/attemptLog/student-abc/1/mockHighlightId' },
        { retries: 1 }
      )
    })

    it('a failed scrub release neither bumps a Run attempt nor is bumped by one', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, { submission: 'code v1', passed: false })
      })
      firebaseMocks.update.mockClear()
      firebaseMocks.set.mockClear()
      // Same code released on a scrub: nothing new to log, no retry on the Run's entry.
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, {
          submission: 'code v1',
          passed: false,
          source: 'scrub',
        })
      })
      expect(firebaseMocks.update).not.toHaveBeenCalled()
      expect(firebaseMocks.set).not.toHaveBeenCalled()
      // New code released: its own entry marked source scrub.
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, {
          submission: 'code v2',
          passed: false,
          source: 'scrub',
        })
      })
      expect(firebaseMocks.set).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ source: 'scrub', passed: false })
      )
      firebaseMocks.update.mockClear()
      firebaseMocks.set.mockClear()
      // A real Run of that same code is a new entry, not a retry of the scrub release.
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, { submission: 'code v2', passed: false })
      })
      expect(firebaseMocks.update).not.toHaveBeenCalled()
      expect(firebaseMocks.set).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ source: null, passed: false })
      )
    })

    it('logs no leave record once this tab has logged a pass', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, { submission: 'code v1', passed: true })
      })
      firebaseMocks.set.mockClear()
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, {
          submission: 'code v2',
          auto: 'leave',
          autoResult: 'failed',
        })
      })
      expect(firebaseMocks.set).not.toHaveBeenCalled()
    })

    it('pushes a new attempt entry on first submission for a task', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, {
          submission: 'code v1',
          passed: false,
          suggestion: 'try again',
        })
      })
      expect(firebaseMocks.push).toHaveBeenCalledWith({
        path: 'sessions/lesson-1/attemptLog/student-abc/1',
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        {
          path: 'sessions/lesson-1/attemptLog/student-abc/1/mockHighlightId',
          key: 'mockHighlightId',
        },
        expect.objectContaining({
          submission: 'code v1',
          passed: false,
          suggestion: 'try again',
          attemptNumber: 1,
          retries: 0,
        })
      )
    })

    it('records teacherAssisted on the attempt entry', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-assisted', 5, {
          submission: { p1: { correct: true } },
          passed: true,
          teacherAssisted: true,
        })
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'sessions/lesson-1/attemptLog/student-assisted/5/mockHighlightId',
        }),
        expect.objectContaining({ passed: true, teacherAssisted: true })
      )
    })

    it('stores a code_arrange attempt’s tile placements as a JSON string', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-tiles', 6, {
          submission: 'print(pet)',
          passed: false,
          placements: { 'blank.1': 'd1' },
        })
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'sessions/lesson-1/attemptLog/student-tiles/6/mockHighlightId',
        }),
        expect.objectContaining({ placements: JSON.stringify({ 'blank.1': 'd1' }) })
      )
    })

    it('stores no placements on an ordinary attempt', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-plain', 6, { submission: 'x', passed: false })
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'sessions/lesson-1/attemptLog/student-plain/6/mockHighlightId',
        }),
        expect.objectContaining({ placements: null, source: null })
      )
    })

    it('marks an attempt made by the checks on a scrub release (P6-20)', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-scrub', 7, {
          submission: 'x = 1',
          passed: true,
          source: 'scrub',
        })
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'sessions/lesson-1/attemptLog/student-scrub/7/mockHighlightId',
        }),
        expect.objectContaining({ passed: true, source: 'scrub' })
      )
    })

    it('marks an attempt a typed redraw ticked (request 131), and stores no other source', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-live', 8, {
          submission: 'x = 1',
          passed: true,
          source: 'live',
        })
        await result.current.logAttempt('student-other', 8, {
          submission: 'x = 1',
          passed: true,
          source: 'made-up',
        })
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'sessions/lesson-1/attemptLog/student-live/8/mockHighlightId',
        }),
        expect.objectContaining({ passed: true, source: 'live' })
      )
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'sessions/lesson-1/attemptLog/student-other/8/mockHighlightId',
        }),
        expect.objectContaining({ source: null })
      )
    })

    // Request 131 round 4: a pressed Run of the code a typed redraw ticked is a Run of it: the
    // attempt's source becomes the Run's (null), so the report no longer says "no Run".
    it('a Run of the same code after a live pass takes the source over (and counts as a retry)', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-live', 9, {
          submission: 'x = 1',
          passed: true,
          source: 'live',
        })
      })
      firebaseMocks.update.mockClear()
      firebaseMocks.set.mockClear()
      await act(async () => {
        await result.current.logAttempt('student-live', 9, {
          submission: 'x = 1',
          passed: true,
          onSolvedTask: true,
        })
      })
      expect(firebaseMocks.set).not.toHaveBeenCalled()
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/attemptLog/student-live/9/mockHighlightId' },
        { retries: 1, source: null }
      )
      // Once a Run's, later Runs of a solved task change nothing.
      firebaseMocks.update.mockClear()
      await act(async () => {
        await result.current.logAttempt('student-live', 9, {
          submission: 'x = 1',
          passed: true,
          onSolvedTask: true,
        })
      })
      expect(firebaseMocks.update).not.toHaveBeenCalled()
    })

    // Round 7: on a slow network the live attempt's write is still pending when the Run of the
    // same code is pressed; the Run must still take the source over.
    it('a Run right after a live pass whose write is still pending takes the source over', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      let finishWrite
      firebaseMocks.set.mockImplementationOnce(
        () => new Promise((resolve) => (finishWrite = resolve))
      )
      let livePending
      await act(async () => {
        livePending = result.current.logAttempt('student-slow', 9, {
          submission: 'x = 1',
          passed: true,
          source: 'live',
        })
      })
      firebaseMocks.update.mockClear()
      await act(async () => {
        await result.current.logAttempt('student-slow', 9, {
          submission: 'x = 1',
          passed: true,
          onSolvedTask: true,
        })
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/attemptLog/student-slow/9/mockHighlightId' },
        { retries: 1, source: null }
      )
      await act(async () => {
        finishWrite()
        await livePending
      })
    })

    it('a Run of a solved task logs nothing unless it repeats a live pass of the same code', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        // No cached attempt (a reload): nothing to take over, so nothing is written.
        await result.current.logAttempt('student-fresh', 9, {
          submission: 'x = 1',
          passed: true,
          onSolvedTask: true,
        })
      })
      expect(firebaseMocks.set).not.toHaveBeenCalled()
      await act(async () => {
        await result.current.logAttempt('student-live', 9, {
          submission: 'x = 1',
          passed: true,
          source: 'live',
        })
      })
      firebaseMocks.update.mockClear()
      firebaseMocks.set.mockClear()
      await act(async () => {
        // Other code, or the checks a scrub ran: not a Run of the ticked code.
        await result.current.logAttempt('student-live', 9, {
          submission: 'x = 2',
          passed: true,
          onSolvedTask: true,
        })
        await result.current.logAttempt('student-live', 9, {
          submission: 'x = 1',
          passed: true,
          source: 'scrub',
          onSolvedTask: true,
        })
      })
      expect(firebaseMocks.set).not.toHaveBeenCalled()
      expect(firebaseMocks.update).not.toHaveBeenCalled()
    })

    it("a live pass of a Run's failed code keeps the Run's source", async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-run', 9, { submission: 'x = 1', passed: false })
      })
      firebaseMocks.update.mockClear()
      await act(async () => {
        await result.current.logAttempt('student-run', 9, {
          submission: 'x = 1',
          passed: true,
          source: 'live',
        })
      })
      const [, updates] = firebaseMocks.update.mock.calls.at(-1)
      expect(updates).toEqual(expect.objectContaining({ passed: true, retries: 1 }))
      expect(updates).not.toHaveProperty('source')
    })

    it('pushes a code_arrange tile miss under the student’s own node, not the attempt log', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.recordStudentTileMiss('student-tiles', 6, {
          slotId: 's2',
          tileId: 'd1',
        })
      })
      expect(firebaseMocks.push).toHaveBeenCalledWith({
        path: 'sessions/lesson-1/students/student-tiles/tileMissLog/6',
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'sessions/lesson-1/students/student-tiles/tileMissLog/6/mockHighlightId',
        }),
        { slotId: 's2', tileId: 'd1', at: { '.sv': 'timestamp' } }
      )
    })

    it('bumps retries instead of pushing a new entry when the submission is unchanged', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, { submission: 'code v1', passed: false })
      })
      firebaseMocks.push.mockClear()
      firebaseMocks.update.mockClear()
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, { submission: 'code v1', passed: false })
      })
      expect(firebaseMocks.push).not.toHaveBeenCalled()
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/attemptLog/student-abc/1/mockHighlightId' },
        { retries: 1 }
      )
    })

    it('pushes a new entry with an incremented attempt number when the submission changes', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, { submission: 'code v1', passed: false })
      })
      firebaseMocks.push.mockClear()
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, { submission: 'code v2', passed: true })
      })
      expect(firebaseMocks.push).toHaveBeenCalledWith({
        path: 'sessions/lesson-1/attemptLog/student-abc/1',
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          submission: 'code v2',
          passed: true,
          attemptNumber: 2,
          retries: 0,
        })
      )
    })

    it('marks the cached entry passed instead of pushing when a retried submission later passes', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, { submission: 'code v1', passed: false })
      })
      firebaseMocks.update.mockClear()
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, { submission: 'code v1', passed: true })
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/attemptLog/student-abc/1/mockHighlightId' },
        expect.objectContaining({ retries: 1, passed: true })
      )
    })

    it('stamps passedAt the moment an attempt first becomes passed', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, { submission: 'code v1', passed: false })
      })
      firebaseMocks.update.mockClear()
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, { submission: 'code v1', passed: true })
      })
      const [, updates] = firebaseMocks.update.mock.calls.at(-1)
      expect(Object.keys(updates)).toContain('passedAt')
    })

    it('stamps passedAt on a first-submission pass', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-xyz', 1, { submission: 'code v1', passed: true })
      })
      const [, entry] = firebaseMocks.set.mock.calls.at(-1)
      expect(Object.keys(entry)).toContain('passedAt')
    })

    it('stops logging further attempts once a task has been passed', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, { submission: 'code v1', passed: true })
      })
      firebaseMocks.push.mockClear()
      firebaseMocks.update.mockClear()
      firebaseMocks.set.mockClear()
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, { submission: 'code v2', passed: false })
      })
      expect(firebaseMocks.push).not.toHaveBeenCalled()
      expect(firebaseMocks.update).not.toHaveBeenCalled()
      expect(firebaseMocks.set).not.toHaveBeenCalled()
    })

    // Scratch/filesystem/HTML submissions are objects (workspace state, an fs tree, a
    // files map), not strings. The Realtime Database's set() throws on values it can't
    // serialize (e.g. undefined anywhere in the tree), so the stored submission must
    // always be the already-JSON-stringified form, never the raw object — writing the
    // raw object here previously caused every Scratch code-task attempt to silently
    // fail to log, since nothing awaited/caught this call at the caller.
    it('writes an object-shaped submission as its JSON-serialized string, not the raw object', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      const submission = { sprite1: { blocks: { languageVersion: 0, blocks: [] } } }
      await act(async () => {
        await result.current.logAttempt('student-abc', 1, { submission, passed: true })
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ submission: JSON.stringify(submission) })
      )
    })
  })

  describe('removeTeacherHighlight', () => {
    it('clears a single highlight entry by id', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.removeTeacherHighlight('student-xyz', 'highlight-1')
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-xyz/teacherHighlights/highlight-1' },
        null
      )
    })
  })

  describe('tutor tile highlights', () => {
    it('adds a highlight, replaces older entries on the blank and logs it, in one update', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.pushTeacherTileHighlight('student-xyz', {
          taskId: 4,
          targetId: 's2',
          tileId: 'd1',
          note: '  Check the colon  ',
          replaceIds: ['old-1'],
        })
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        {
          'students/student-xyz/teacherTileHighlights/old-1': null,
          'students/student-xyz/teacherTileHighlights/mockHighlightId': {
            taskId: '4',
            targetId: 's2',
            tileId: 'd1',
            note: 'Check the colon',
            createdAt: expect.any(Number),
          },
          'students/student-xyz/tileHighlightLog/4/mockHighlightId': {
            targetId: 's2',
            tileId: 'd1',
            note: 'Check the colon',
            at: { '.sv': 'timestamp' },
          },
        }
      )
    })

    it('stores an empty blank as tileId null and no note as null', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.pushTeacherTileHighlight('student-xyz', {
          taskId: 4,
          targetId: 'b1',
          tileId: null,
          note: '',
        })
      })
      const [, updates] = firebaseMocks.update.mock.calls.at(-1)
      expect(updates['students/student-xyz/teacherTileHighlights/mockHighlightId']).toMatchObject({
        targetId: 'b1',
        tileId: null,
        note: null,
      })
    })

    it('removes chosen highlights and clears them all', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.removeTeacherTileHighlights('student-xyz', ['h1', 'h2'])
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        {
          'students/student-xyz/teacherTileHighlights/h1': null,
          'students/student-xyz/teacherTileHighlights/h2': null,
        }
      )
      await act(async () => {
        await result.current.clearTeacherTileHighlights('student-xyz')
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-xyz/teacherTileHighlights' },
        null
      )
    })
  })

  describe('pushTeacherPaneCommand', () => {
    it('writes mode, panes, and a pushedAt timestamp to the student node', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.pushTeacherPaneCommand('student-xyz', {
          mode: 'highlight',
          panes: ['breadboard'],
        })
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-xyz/teacherPaneCommand' },
        { mode: 'highlight', panes: ['breadboard'], pushedAt: expect.any(Number) }
      )
    })

    it('normalises an unrecognised mode to "highlight"', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.pushTeacherPaneCommand('student-xyz', {
          mode: 'bogus',
          panes: ['code'],
        })
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ mode: 'highlight' })
      )
    })

    it('accepts mode: "force"', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.pushTeacherPaneCommand('student-xyz', {
          mode: 'force',
          panes: ['stage'],
        })
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ mode: 'force', panes: ['stage'] })
      )
    })
  })

  describe('clearTeacherPaneCommand', () => {
    it('clears the student pane command', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.clearTeacherPaneCommand('student-xyz')
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-xyz/teacherPaneCommand' },
        null
      )
    })
  })

  describe('pushClassPaneCommand', () => {
    it('writes mode, panes, and a pushedAt timestamp to the session root', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.pushClassPaneCommand({ mode: 'force', panes: ['instructions'] })
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/teacherClassPaneCommand' },
        { mode: 'force', panes: ['instructions'], pushedAt: expect.any(Number) }
      )
    })
  })

  describe('clearClassPaneCommand', () => {
    it('clears the whole-class pane command', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.clearClassPaneCommand()
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/teacherClassPaneCommand' },
        null
      )
    })
  })
  describe('workspace sharing', () => {
    const snapshot = {
      lessonType: 'html',
      taskId: 3,
      code: '',
      arcadeDesign: null,
      files: { 'index.html': '<p>hi</p>' },
      activeFile: 'index.html',
      output: '',
      runStatus: null,
      capturedAt: 111,
    }

    it('writes the payload before raising the request flag', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.requestWorkspaceShare('stu-1', snapshot)
      })

      const setCall = firebaseMocks.set.mock.calls.find(
        ([r]) => r.path === 'sharedWorkspacePayloads/lesson-1/pending/stu-1'
      )
      expect(setCall).toBeTruthy()
      // File keys are encoded at the write boundary, like teacherLive.
      expect(setCall[1].files).toEqual({ index__dot__html: '<p>hi</p>' })

      const updateCall = firebaseMocks.update.mock.calls.find(
        ([r]) => r.path === 'sessions/lesson-1/students/stu-1'
      )
      expect(updateCall[1]).toMatchObject({
        shareRequestTaskId: 3,
        shareRequestOrigin: 'student',
        shareSnapshotRequestedAt: null,
      })
      expect(updateCall[1].shareRequestedAt).toEqual(expect.any(Number))

      // Ordering matters: the badge must never appear before the content.
      const setOrder = firebaseMocks.set.mock.invocationCallOrder[0]
      const updateOrder = firebaseMocks.update.mock.invocationCallOrder[0]
      expect(setOrder).toBeLessThan(updateOrder)
    })

    it('refuses a snapshot past the size limit and writes nothing', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      const huge = { ...snapshot, code: 'x'.repeat(600 * 1024) }
      await act(async () => {
        await expect(result.current.requestWorkspaceShare('stu-1', huge)).rejects.toThrow(
          /too large to share/
        )
      })
      expect(firebaseMocks.set).not.toHaveBeenCalled()
      expect(firebaseMocks.update).not.toHaveBeenCalled()
    })

    it('approve copies the payload across before writing the index entry', async () => {
      firebaseMocks.get.mockResolvedValue({
        val: () => ({ ...snapshot, files: { index__dot__html: '<p>hi</p>' } }),
      })
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        students: { 'stu-1': { displayName: 'Jamie', shareRequestOrigin: 'student' } },
      })

      await act(async () => {
        await result.current.approveWorkspaceShare('stu-1', { task: { title: 'Task Three' } })
      })

      const payloadWrite = firebaseMocks.set.mock.calls.findIndex(
        ([r]) => r.path === 'sharedWorkspacePayloads/lesson-1/approved/mockHighlightId'
      )
      const indexWrite = firebaseMocks.set.mock.calls.findIndex(
        ([r]) => r.path === 'sessions/lesson-1/sharedWorkspaces/mockHighlightId'
      )
      expect(payloadWrite).toBeGreaterThanOrEqual(0)
      expect(indexWrite).toBeGreaterThan(payloadWrite)

      expect(firebaseMocks.set.mock.calls[indexWrite][1]).toMatchObject({
        sharerId: 'stu-1',
        sharerName: 'Jamie',
        taskId: 3,
        taskTitle: 'Task Three',
        lessonType: 'html',
        sharedBy: 'student',
      })
    })

    it('approve refuses when the pending payload is gone', async () => {
      firebaseMocks.get.mockResolvedValue({ val: () => null })
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await expect(result.current.approveWorkspaceShare('stu-1')).rejects.toThrow(
          /no longer available/
        )
      })
    })

    it('decline clears the request and the pending payload, and nothing else', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.declineWorkspaceShare('stu-1')
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/stu-1' },
        { shareRequestedAt: null, shareRequestTaskId: null, shareRequestOrigin: null }
      )
      expect(firebaseMocks.remove).toHaveBeenCalledWith({
        path: 'sharedWorkspacePayloads/lesson-1/pending/stu-1',
      })
      // Silent decline: no message, no index entry.
      expect(firebaseMocks.set.mock.calls.some(([r]) => r.path.includes('sharedWorkspaces'))).toBe(
        false
      )
    })

    it('remove deletes the index entry and the payload together', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.removeSharedWorkspace('share-9')
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/sharedWorkspaces/share-9' },
        null
      )
      expect(firebaseMocks.remove).toHaveBeenCalledWith({
        path: 'sharedWorkspacePayloads/lesson-1/approved/share-9',
      })
    })

    it('setTaskId clears pending requests but preserves approved shares', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ students: { 'stu-1': { displayName: 'Jamie' } }, currentTaskId: 1 })

      await act(async () => {
        await result.current.setTaskId(2)
      })

      const updateCall = firebaseMocks.update.mock.calls.find(
        ([r]) => r.path === 'sessions/lesson-1'
      )
      expect(updateCall[1]).toMatchObject({
        'students/stu-1/shareRequestedAt': null,
        'students/stu-1/shareRequestTaskId': null,
        'students/stu-1/shareRequestOrigin': null,
        'students/stu-1/shareSnapshotRequestedAt': null,
      })
      // Approved shares deliberately survive a task change.
      expect(updateCall[1]).not.toHaveProperty('sharedWorkspaces')
      expect(firebaseMocks.remove).toHaveBeenCalledWith({
        path: 'sharedWorkspacePayloads/lesson-1/pending/stu-1',
      })
    })

    it('endSession clears the index and removes the payload subtree', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.endSession()
      })
      const updateCall = firebaseMocks.update.mock.calls.find(
        ([r]) => r.path === 'sessions/lesson-1'
      )
      expect(updateCall[1]).toMatchObject({ sharedWorkspaces: null })
      expect(firebaseMocks.remove).toHaveBeenCalledWith({
        path: 'sharedWorkspacePayloads/lesson-1',
      })
    })

    it('createSession clears the index and removes the payload subtree', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.createSession()
      })
      const setCall = firebaseMocks.set.mock.calls.find(([r]) => r.path === 'sessions/lesson-1')
      expect(setCall[1]).toMatchObject({ sharedWorkspaces: null })
      expect(firebaseMocks.remove).toHaveBeenCalledWith({
        path: 'sharedWorkspacePayloads/lesson-1',
      })
    })

    it('requestShareSnapshot stamps only the snapshot request field', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.requestShareSnapshot('stu-1')
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/stu-1' },
        { shareSnapshotRequestedAt: expect.any(Number) }
      )
    })

    it('reads decode file keys back to real filenames', async () => {
      firebaseMocks.get.mockResolvedValue({
        val: () => ({ ...snapshot, files: { index__dot__html: '<p>hi</p>' } }),
      })
      const { result } = renderHook(() => useSession('lesson-1'))
      let loaded
      await act(async () => {
        loaded = await result.current.readSharedWorkspace('share-1')
      })
      expect(loaded.files).toEqual({ 'index.html': '<p>hi</p>' })
    })
    // Regression: share payloads live outside the session node and are cleared
    // with a second write. If that write fails (most commonly because
    // database.rules.json has not been deployed) it must not take down session
    // lifecycle — creating, ending, or advancing must still work.
    describe('payload cleanup failures are non-fatal', () => {
      function failPayloadRemoves() {
        firebaseMocks.remove.mockImplementation((r) =>
          r.path.startsWith('sharedWorkspacePayloads')
            ? Promise.reject(new Error('PERMISSION_DENIED: Permission denied'))
            : Promise.resolve()
        )
      }

      it('endSession still ends the session', async () => {
        failPayloadRemoves()
        const { result } = renderHook(() => useSession('lesson-1'))
        await act(async () => {
          await expect(result.current.endSession()).resolves.not.toThrow()
        })
        const updateCall = firebaseMocks.update.mock.calls.find(
          ([r]) => r.path === 'sessions/lesson-1'
        )
        expect(updateCall[1]).toMatchObject({ state: 'ended' })
      })

      it('createSession still creates the session', async () => {
        failPayloadRemoves()
        const { result } = renderHook(() => useSession('lesson-1'))
        await act(async () => {
          await expect(result.current.createSession()).resolves.not.toThrow()
        })
        expect(
          firebaseMocks.set.mock.calls.find(([r]) => r.path === 'sessions/lesson-1')
        ).toBeTruthy()
      })

      it('setTaskId still advances the task', async () => {
        failPayloadRemoves()
        const { result } = renderHook(() => useSession('lesson-1'))
        fireSession({ students: { 'stu-1': { displayName: 'Jamie' } }, currentTaskId: 1 })
        await act(async () => {
          await expect(result.current.setTaskId(2)).resolves.not.toThrow()
        })
        const updateCall = firebaseMocks.update.mock.calls.find(
          ([r]) => r.path === 'sessions/lesson-1'
        )
        expect(updateCall[1]).toMatchObject({ currentTaskId: 2 })
      })
    })
  })

  describe('setTeacherLiveReferenceForStudent', () => {
    it('writes the pin time to the student teacherLiveReferenceVisible path', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.setTeacherLiveReferenceForStudent('student-abc', true)
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc/teacherLiveReferenceVisible' },
        expect.any(Number)
      )
    })

    it('writes null (not false) when turned off with no class pin', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.setTeacherLiveReferenceForStudent('student-abc', false)
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc/teacherLiveReferenceVisible' },
        null
      )
    })

    it('writes false to hide it for one student while the class pin is on', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({ teacherLiveReferenceVisibleToAll: 1000, students: { 'student-abc': {} } })
      await act(async () => {
        await result.current.setTeacherLiveReferenceForStudent('student-abc', false)
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc/teacherLiveReferenceVisible' },
        false
      )
    })

    it('writes null to follow the class pin again', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        teacherLiveReferenceVisibleToAll: 1000,
        students: { 'student-abc': { teacherLiveReferenceVisible: false } },
      })
      await act(async () => {
        await result.current.setTeacherLiveReferenceForStudent('student-abc', null)
      })
      expect(firebaseMocks.set).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1/students/student-abc/teacherLiveReferenceVisible' },
        null
      )
    })
  })

  describe('setTeacherLiveReferenceForClass', () => {
    it('writes the pin time to teacherLiveReferenceVisibleToAll', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.setTeacherLiveReferenceForClass(true)
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        { teacherLiveReferenceVisibleToAll: expect.any(Number) }
      )
    })

    it('writes null (not false) when turned off', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      await act(async () => {
        await result.current.setTeacherLiveReferenceForClass(false)
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        { teacherLiveReferenceVisibleToAll: null }
      )
    })

    it('clears per-student "hidden" overrides but keeps per-student pins', async () => {
      const { result } = renderHook(() => useSession('lesson-1'))
      fireSession({
        teacherLiveReferenceVisibleToAll: 1000,
        students: {
          hidden: { teacherLiveReferenceVisible: false },
          pinned: { teacherLiveReferenceVisible: 500 },
          plain: {},
        },
      })
      await act(async () => {
        await result.current.setTeacherLiveReferenceForClass(false)
      })
      expect(firebaseMocks.update).toHaveBeenCalledWith(
        { path: 'sessions/lesson-1' },
        {
          teacherLiveReferenceVisibleToAll: null,
          'students/hidden/teacherLiveReferenceVisible': null,
        }
      )
    })
  })
})
