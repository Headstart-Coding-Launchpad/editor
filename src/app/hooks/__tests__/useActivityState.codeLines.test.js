import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ANON, actAsync, renderStudentCodeState } from '../../../test/studentCodeStateHarness'
import { useActivityState } from '../useActivityState'

vi.mock('../../../modules/python/pyodide', async () =>
  (await import('../../../test/studentCodeStateMocks')).pyodideMock()
)
vi.mock('../../../shared/useTypeAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).typeAssetsMock()
)
vi.mock('../../../shared/useLessonStorageAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).lessonStorageAssetsMock()
)

// Click-the-line quiz (retryClearsCheck): after a wrong Check, Try again and a new pick are a
// draft again, so the tutor (who reads lastRunStatus / checkPassed) stops seeing a verdict on it.
const QUIZ = {
  id: 2,
  title: 'Which line is wrong?',
  taskType: 'quiz',
  quizType: 'code_lines',
  code: 'a = 1\nprint(a +)\nprint(a)',
  correctLines: [2],
}
const LESSON = {
  id: 'lesson-1',
  title: 'Lines',
  type: 'python',
  tasks: [{ id: 1, title: 'Code', starterCode: 'print(1)' }, QUIZ],
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
})
afterEach(() => vi.useRealTimers())

describe('useActivityState: click-the-line Try again', () => {
  it('a wrong Check is submitted; the next change clears the run status and check for the tutor', async () => {
    const { result, writers } = renderStudentCodeState({ lesson: LESSON, currentTaskId: 2 })
    act(() => result.current.activity.onChange('3'))
    await actAsync(() => result.current.activity.onSubmit('3'))
    expect(result.current.runStatus).toBe('submitted')
    expect(writers.writeStudentRun).toHaveBeenLastCalledWith(ANON, {
      answer: '3',
      status: 'submitted',
      checkPassed: false,
    })
    act(() => result.current.activity.onChange(''))
    expect(result.current.runStatus).toBeNull()
    expect(result.current.checkAttempted).toBe(false)
    expect(writers.writeStudentRun).toHaveBeenLastCalledWith(ANON, {
      answer: '',
      status: null,
      checkPassed: null,
    })
    // Only the first change after a Check clears it: later picks are ordinary answer writes.
    act(() => result.current.activity.onChange('1'))
    expect(writers.writeStudentRun).toHaveBeenCalledTimes(2)
  })
})

// One-answer questions (15 Dec): each tap is a final answer, sent straight to onSubmit. A wrong
// tap is a logged attempt like a wrong Check was; a right tap after it still passes the task.
describe('useActivityState: click-the-line one-answer taps', () => {
  it('a wrong tap then the right one: two attempts, and the task ends passed for the tutor', async () => {
    const { result, writers } = renderStudentCodeState({ lesson: LESSON, currentTaskId: 2 })
    await actAsync(() => result.current.activity.onSubmit('3'))
    expect(result.current.checkPassed).toBe(false)
    await actAsync(() => result.current.activity.onSubmit('2'))
    expect(result.current.runStatus).toBe('submitted')
    expect(result.current.checkPassed).toBe(true)
    expect(writers.writeStudentRun).toHaveBeenLastCalledWith(ANON, {
      answer: '2',
      status: 'submitted',
      checkPassed: true,
    })
    // Never cleared to a draft in between: the tutor sees each tap with its verdict.
    expect(writers.writeStudentRun).not.toHaveBeenCalledWith(
      ANON,
      expect.objectContaining({ status: null })
    )
    const attempts = writers.logAttempt.mock.calls.map(([, taskId, f]) => [taskId, f.passed])
    expect(attempts).toEqual([
      [2, false],
      [2, true],
    ])
  })
})

// The host guard (review, 15 Dec): a final answer to a task already passed, or the same answer
// again, is not another attempt; Try again or a tutor reset lets the next one count.
describe('useActivityState: click-the-line repeat guard', () => {
  const attempts = (writers) => writers.logAttempt.mock.calls.map(([, , f]) => f.passed)

  it('after a pass, another final answer is ignored and the pass stays', async () => {
    const { result, writers } = renderStudentCodeState({ lesson: LESSON, currentTaskId: 2 })
    await actAsync(() => result.current.activity.onSubmit('2'))
    await actAsync(() => result.current.activity.onSubmit('3'))
    expect(attempts(writers)).toEqual([true])
    expect(result.current.checkPassed).toBe(true)
    expect(result.current.activity.state).toBe('2')
    expect(writers.writeStudentRun).toHaveBeenCalledTimes(1)
  })

  it('the same answer submitted twice (two quick taps) is one attempt', async () => {
    const { result, writers } = renderStudentCodeState({ lesson: LESSON, currentTaskId: 2 })
    await actAsync(() => result.current.activity.onSubmit('3'))
    await actAsync(() => result.current.activity.onSubmit('3'))
    expect(attempts(writers)).toEqual([false])
    await actAsync(() => result.current.activity.onSubmit('2'))
    expect(attempts(writers)).toEqual([false, true])
  })

  it('after Try again the same answer is checked again', async () => {
    const { result, writers } = renderStudentCodeState({ lesson: LESSON, currentTaskId: 2 })
    await actAsync(() => result.current.activity.onSubmit('3'))
    act(() => result.current.activity.onChange(''))
    await actAsync(() => result.current.activity.onSubmit('3'))
    expect(result.current.runStatus).toBe('submitted')
    expect(writers.writeStudentRun).toHaveBeenLastCalledWith(ANON, {
      answer: '3',
      status: 'submitted',
      checkPassed: false,
    })
  })

  it("a tutor's reset lets a passed task be answered again", async () => {
    const { result, writers, updateStudent } = renderStudentCodeState({
      lesson: LESSON,
      currentTaskId: 2,
    })
    await actAsync(() => result.current.activity.onSubmit('2'))
    updateStudent({ remoteResetAction: 'starter', remoteResetPushedAt: 1000 })
    expect(result.current.activity.state).toBe('')
    await actAsync(() => result.current.activity.onSubmit('3'))
    expect(attempts(writers)).toEqual([true, false])
  })
})

// Round-2 review: the guard never blocks a fresh check (a new visit to the task, a tutor reset),
// and never breaks submit when there is no last check and no task id.
describe('useActivityState: click-the-line guard resets', () => {
  const attempts = (writers) => writers.logAttempt.mock.calls.map(([, , f]) => f.passed)

  it('leaving the task and coming back, the same answer is checked again', async () => {
    const { result, writers, update } = renderStudentCodeState({ lesson: LESSON, currentTaskId: 2 })
    await actAsync(() => result.current.activity.onSubmit('3'))
    update({ currentTaskId: 1 })
    update({ currentTaskId: 2 })
    await actAsync(() => result.current.activity.onSubmit('3'))
    expect(attempts(writers)).toEqual([false, false])
  })

  it("a tutor's reset to the same answer lets it be checked again", async () => {
    const { result, writers, updateStudent } = renderStudentCodeState({
      lesson: LESSON,
      currentTaskId: 2,
    })
    await actAsync(() => result.current.activity.onSubmit('2'))
    updateStudent({ remoteResetAction: 'complete', remoteResetPushedAt: 1000 })
    expect(result.current.activity.state).toBe('2')
    await actAsync(() => result.current.activity.onSubmit('2'))
    expect(attempts(writers)).toEqual([true, true])
  })

  it.each([
    ['an unmarked', null],
    ['a marked', false],
  ])(
    'after a pass, %s tutor edit to a wrong line lets the right line be graded',
    async (_, passed) => {
      const { result, writers, updateStudent } = renderStudentCodeState({
        lesson: LESSON,
        currentTaskId: 2,
      })
      await actAsync(() => result.current.activity.onSubmit('2'))
      await act(async () => {
        updateStudent({ teacherAnswerEdit: { answer: '3', passed, taskId: 2, at: 77 } })
      })
      expect(result.current.activity.state).toBe('3')
      const runs = writers.writeStudentRun.mock.calls.length
      await actAsync(() => result.current.activity.onSubmit('2'))
      expect(result.current.activity.state).toBe('2')
      expect(writers.writeStudentRun).toHaveBeenCalledTimes(runs + 1)
      expect(result.current.checkPassed).toBe(true)
      expect(writers.writeStudentRun).toHaveBeenLastCalledWith(ANON, {
        answer: '2',
        status: 'submitted',
        checkPassed: true,
      })
    }
  )

  it('still grades with no last check and no task id (a task saved without an id)', async () => {
    const applyCheckFeedback = vi.fn()
    const { id: _id, ...quiz } = QUIZ
    const { result } = renderHook(() =>
      useActivityState({
        lesson: { ...LESSON, tasks: [quiz] },
        currentTaskId: undefined,
        phase: 'solo',
        persistence: { readSavedFile: () => null, saveHtmlFile: vi.fn() },
        applyCheckFeedback,
        resetCheckFeedback: vi.fn(),
        setRunStatus: vi.fn(),
      })
    )
    expect(result.current.definition?.id).toBe('quiz_code_lines')
    await actAsync(() => result.current.onSubmit('2'))
    expect(applyCheckFeedback).toHaveBeenCalledWith(true, '')
  })
})
