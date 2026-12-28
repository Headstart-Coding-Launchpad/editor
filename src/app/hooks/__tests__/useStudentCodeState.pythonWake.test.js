// After Python fails to load (both attempts), a Run that starts it again must clear the "Python
// fell asleep" bar and the 'error' status the health beacon sends. The real pyodide.js, fake worker.
import { act } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderStudentCodeState } from '../../../test/studentCodeStateHarness'
import { PYTHON_RETRY_DELAY_MS, stopPython } from '../../../modules/python/pyodide'

vi.mock('../../../shared/useTypeAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).typeAssetsMock()
)
vi.mock('../../../shared/useLessonStorageAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).lessonStorageAssetsMock()
)

class FakeWorker {
  static all = []
  constructor() {
    FakeWorker.all.push(this)
  }
  postMessage() {}
  terminate() {}
  say(data) {
    this.onmessage?.({ data })
  }
}

const settle = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms))
const say = async (data) => {
  act(() => FakeWorker.all.at(-1).say(data))
  await settle()
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('Worker', FakeWorker)
})

afterEach(() => {
  stopPython()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Python wakes up after a load error', () => {
  it.each(['python', 'turtle'])(
    '%s: a Run that succeeds sets the status to ready',
    async (type) => {
      const h = renderStudentCodeState({
        lesson: {
          id: 'lesson-1',
          type,
          title: 'Loops',
          tasks: [{ id: 't1', title: 'Task 1', starterCode: 'print(1)' }],
        },
      })
      await say({ type: 'load_error', msg: 'Failed to fetch' })
      await settle(PYTHON_RETRY_DELAY_MS)
      await say({ type: 'load_error', msg: 'Failed to fetch' })
      expect(h.result.current.pyodideStatus).toBe('error')

      let run
      act(() => {
        run = h.result.current.handleRun()
      })
      await settle()
      await say({ type: 'ready' })
      await say({ type: 'done', status: 'success' })
      await act(() => run)
      expect(h.result.current.runStatus).toBe('success')
      expect(h.result.current.pyodideStatus).toBe('ready')
    }
  )
})
