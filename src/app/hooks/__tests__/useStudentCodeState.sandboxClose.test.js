// Ticket 2079: closing the tutor's sandbox leaves nothing of its Run on the task.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ANON,
  actAsync,
  makeSession,
  mockModuleRun,
  renderStudentCodeState,
} from '../../../test/studentCodeStateHarness'
import { pythonLesson } from '../../../test/fixtures/studentCodeStateLessons'
import { getLessonModule } from '../../../modules/registry'

vi.mock('../../../modules/python/pyodide', async () =>
  (await import('../../../test/studentCodeStateMocks')).pyodideMock()
)
vi.mock('../../../shared/useTypeAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).typeAssetsMock()
)
vi.mock('../../../shared/useLessonStorageAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).lessonStorageAssetsMock()
)

afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

const open = (student) =>
  renderStudentCodeState({
    lesson: pythonLesson(),
    currentTaskId: 't1',
    session: makeSession({ createdAt: 1, student }),
  })

// A program that waits at input() until it is stopped.
function waitingRun() {
  const runtime = getLessonModule('python').runtime
  let finish
  vi.spyOn(runtime, 'run').mockImplementation((code, task, { onInputRequired }) => {
    onInputRequired('Name?')
    return new Promise((resolve) => (finish = resolve))
  })
  return vi.spyOn(runtime, 'stop').mockImplementation(() => finish({ status: 'stopped' }))
}

describe('closing the tutor’s sandbox', () => {
  it('stops a sandbox program waiting at input()', async () => {
    const stop = waitingRun()
    const h = open()
    h.update({ phase: 'sandbox' })
    await actAsync(() => void h.result.current.handleRun())
    expect(h.result.current.running).toBe(true)
    await actAsync(() => h.update({ phase: 'lesson' }))
    expect(stop).toHaveBeenCalled()
    expect(h.result.current.running).toBe(false)
    expect(h.result.current.inputPrompt).toBeNull()
  })

  it('leaves a lesson program that was already running', async () => {
    const stop = waitingRun()
    const h = open()
    await actAsync(() => void h.result.current.handleRun())
    h.update({ phase: 'sandbox' })
    await actAsync(() => h.update({ phase: 'lesson' }))
    expect(stop).not.toHaveBeenCalled()
    expect(h.result.current.running).toBe(true)
  })

  it.each([
    ['a task never run', {}, { status: null, at: null, code: '', output: '' }],
    [
      'the task’s own run',
      { lastRunStatus: 'success', lastRunAt: 5, currentCode: 'mine', currentOutput: 'hi' },
      { status: 'success', at: 5, code: 'mine', output: 'hi' },
    ],
  ])('puts the tutor’s run record back: %s', async (_, before, restored) => {
    mockModuleRun('python')
    const h = open(before)
    h.update({ phase: 'sandbox' })
    await actAsync(() => h.result.current.handleRun())
    h.updateStudent({ lastRunStatus: 'error', lastRunAt: 9, currentCode: 'play' })
    h.writers.writeStudentRun.mockClear()
    h.update({ phase: 'lesson' })
    expect(h.writers.writeStudentRun).toHaveBeenCalledTimes(1)
    expect(h.writers.writeStudentRun).toHaveBeenCalledWith(ANON, expect.objectContaining(restored))
  })

  it('leaves a lesson Run that finished while the sandbox was open', () => {
    const h = open({ lastRunStatus: 'success', lastRunAt: 5 })
    h.update({ phase: 'sandbox' })
    h.updateStudent({ lastRunStatus: 'success', lastRunAt: 9, currentCode: 'lesson run' })
    h.update({ phase: 'lesson' })
    expect(h.writers.writeStudentRun).not.toHaveBeenCalled()
  })

  it('goes back to a lesson Run that finished before the sandbox’s own Run', async () => {
    mockModuleRun('python')
    const h = open({ lastRunStatus: 'success', lastRunAt: 5 })
    h.update({ phase: 'sandbox' })
    h.updateStudent({ lastRunStatus: 'success', lastRunAt: 9, currentCode: 'lesson run' })
    await actAsync(() => h.result.current.handleRun())
    h.updateStudent({ lastRunStatus: 'error', lastRunAt: 12, currentCode: 'play' })
    h.writers.writeStudentRun.mockClear()
    h.update({ phase: 'lesson' })
    expect(h.writers.writeStudentRun).toHaveBeenCalledWith(
      ANON,
      expect.objectContaining({ at: 9, code: 'lesson run' })
    )
  })

  it('writes the stored stage drawing back as it is', async () => {
    mockModuleRun('python')
    const stage = { commands: [{ type: 'circle' }], count: 900, truncated: true }
    const h = open({ lastRunAt: 5, currentStageResult: stage })
    h.update({ phase: 'sandbox' })
    await actAsync(() => h.result.current.handleRun())
    h.updateStudent({ lastRunAt: 9, currentStageResult: null })
    h.writers.writeStudentStageResult.mockClear()
    h.update({ phase: 'lesson' })
    expect(h.writers.writeStudentStageResult).toHaveBeenCalledWith(ANON, stage, { stored: true })
  })

  it('stops and drops Run Tests started in the sandbox', async () => {
    const stop = waitingRun()
    const lesson = pythonLesson()
    lesson.tasks[0].tests = [{ id: 'a', check: { type: 'output_contains', value: 'hi' } }]
    const h = renderStudentCodeState({
      lesson,
      currentTaskId: 't1',
      session: makeSession({ createdAt: 1 }),
    })
    h.update({ phase: 'sandbox' })
    await actAsync(() => void h.result.current.handleRunTests())
    await actAsync(() => h.update({ phase: 'lesson' }))
    expect(stop).toHaveBeenCalled()
    expect(h.result.current.testResults).toBeNull()
    expect(h.writers.writeStudentRun).not.toHaveBeenCalled()
  })

  it('writes nothing when nothing was run in the sandbox', () => {
    const h = open({ lastRunStatus: 'success', lastRunAt: 5 })
    h.update({ phase: 'sandbox' })
    h.update({ phase: 'lesson' })
    expect(h.writers.writeStudentRun).not.toHaveBeenCalled()
  })
})
