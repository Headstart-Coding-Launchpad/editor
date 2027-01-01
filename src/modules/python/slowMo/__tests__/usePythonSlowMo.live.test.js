import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { usePythonSlowMo } from '../usePythonSlowMo.js'

const recording = { steps: [{ l: 1, k: 0 }], output: '', loops: [], status: 'success' }

describe('slow-mo in a broadcast that restarts', () => {
  it('sends the recording again', async () => {
    let live = true
    const send = vi.fn()
    const task = { id: 1, slowMo: { enabled: true } }
    const { result, rerender } = renderHook(() =>
      usePythonSlowMo({
        task,
        code: 'x = 1',
        cs: {
          handleRun: async ({ onResult }) => onResult({ slowMo: recording }),
          canPublishTeacherLive: () => live,
          updateTeacherLiveFn: send,
        },
      })
    )
    const recordings = () => send.mock.calls.filter(([p]) => p.pythonSlowMo?.json).length
    await act(async () => result.current.slowMo())
    expect(recordings()).toBe(1)
    live = false
    rerender()
    live = true
    rerender()
    expect(recordings()).toBe(2)
  })
})

describe('slow-mo cleared while publishing is blocked', () => {
  it('sends the clear once publishing is allowed again', async () => {
    let allowed = true
    const send = vi.fn()
    const task = { id: 1, slowMo: { enabled: true } }
    const cs = {
      handleRun: async ({ onResult }) => onResult({ slowMo: recording }),
      canPublishTeacherLive: () => allowed,
      updateTeacherLiveFn: send,
    }
    const { result, rerender } = renderHook(({ code }) => usePythonSlowMo({ task, code, cs }), {
      initialProps: { code: 'x = 1' },
    })
    await act(async () => result.current.slowMo())
    allowed = false // the child opens their personal sandbox, which has other code
    rerender({ code: 'y = 2' })
    send.mockClear()
    allowed = true
    rerender({ code: 'y = 2' })
    expect(send).toHaveBeenCalledWith({ pythonSlowMo: null })
  })
})
