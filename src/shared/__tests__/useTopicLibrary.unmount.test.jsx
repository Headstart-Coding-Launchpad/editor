import { renderHook } from '@testing-library/react'
import { getDocs } from 'firebase/firestore'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearTopicCache, useTopicLibrary } from '../topicLibrary'

vi.mock('firebase/firestore', async (importOriginal) => ({
  ...(await importOriginal()),
  collection: vi.fn(),
  getDocs: vi.fn(),
}))

// A fetch can settle after its component has gone and the test environment has been torn
// down. A state update then throws "window is not defined" and fails the whole CI run.
describe('useTopicLibrary after unmount', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    clearTopicCache()
  })

  async function settleAfterTeardown(settle) {
    let handlers
    getDocs.mockReturnValue(new Promise((resolve, reject) => (handlers = { resolve, reject })))
    const { unmount } = renderHook(() => useTopicLibrary('python'))
    unmount()

    const errors = []
    const record = (error) => errors.push(error.message)
    process.on('unhandledRejection', record)
    vi.stubGlobal('window', undefined)
    settle(handlers)
    await new Promise((done) => setTimeout(done, 0))
    process.off('unhandledRejection', record)
    return errors
  }

  it('ignores a fetch that succeeds', async () => {
    expect(await settleAfterTeardown(({ resolve }) => resolve({ docs: [] }))).toEqual([])
  })

  it('ignores a fetch that fails', async () => {
    expect(await settleAfterTeardown(({ reject }) => reject(new Error('offline')))).toEqual([])
  })
})
