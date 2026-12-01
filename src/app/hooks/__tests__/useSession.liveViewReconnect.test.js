import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { useSession } from '../useSession'

const mocks = vi.hoisted(() => ({
  set: vi.fn(() => Promise.resolve()),
  disconnectSet: vi.fn(() => Promise.resolve()),
  runTransaction: vi.fn(),
}))

vi.mock('firebase/database', () => ({
  ref: (_db, path) => ({ path }),
  onValue: vi.fn(() => vi.fn()),
  set: (...args) => mocks.set(...args),
  update: vi.fn(),
  remove: vi.fn(),
  push: vi.fn(),
  get: vi.fn(),
  serverTimestamp: vi.fn(),
  onDisconnect: () => ({ set: mocks.disconnectSet }),
  runTransaction: (...args) => mocks.runTransaction(...args),
}))
vi.mock('../../../shared/firebase', () => ({ db: {} }))

// The server's value for the node; the transaction runs against it.
async function restore(serverValue) {
  let written = serverValue
  mocks.runTransaction.mockImplementation(async (_ref, updateFn) => {
    const next = updateFn(serverValue)
    if (next !== undefined) written = next
    return { committed: next !== undefined, snapshot: { val: () => written } }
  })
  const { result } = renderHook(() => useSession('lesson-1'))
  await result.current.restoreActiveStudentView('s1')
  return written
}

describe('restoreActiveStudentView', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sets an empty live view again and re-arms the disconnect clear', async () => {
    expect(await restore(null)).toBe('s1')
    expect(mocks.runTransaction.mock.calls[0][0].path).toBe('sessions/lesson-1/activeStudentView')
    expect(mocks.disconnectSet).toHaveBeenCalledWith(null)
  })

  it('re-arms the clear when the server has not dropped the view yet', async () => {
    expect(await restore('s1')).toBe('s1')
    expect(mocks.disconnectSet).toHaveBeenCalledWith(null)
  })

  it("leaves another window's live view alone", async () => {
    expect(await restore('s2')).toBe('s2')
    expect(mocks.disconnectSet).not.toHaveBeenCalled()
    expect(mocks.set).not.toHaveBeenCalled()
  })
})
