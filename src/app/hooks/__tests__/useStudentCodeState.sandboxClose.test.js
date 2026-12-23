// Ticket 2079: closing the tutor's sandbox leaves nothing of its Run on the task.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ANON,
  actAsync,
  makeSession,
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
  ])('puts the tutor’s run record back: %s', (_, before, restored) => {
    const h = open(before)
    h.update({ phase: 'sandbox' })
    h.updateStudent({ lastRunStatus: 'error', lastRunAt: 9, currentCode: 'play' })
    expect(h.writers.writeStudentRun).not.toHaveBeenCalled()
    h.update({ phase: 'lesson' })
    expect(h.writers.writeStudentRun).toHaveBeenCalledTimes(1)
    expect(h.writers.writeStudentRun).toHaveBeenCalledWith(ANON, expect.objectContaining(restored))
  })

  it('writes nothing when nothing was run in the sandbox', () => {
    const h = open({ lastRunStatus: 'success', lastRunAt: 5 })
    h.update({ phase: 'sandbox' })
    h.update({ phase: 'lesson' })
    expect(h.writers.writeStudentRun).not.toHaveBeenCalled()
  })
})
