import { renderHook, act } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { useIdentity } from '../useIdentity'

const authMocks = vi.hoisted(() => ({
  auth: {},
  signInAnonymously: vi.fn(),
  beforeAuthStateChanged: vi.fn(),
  listener: null,
}))

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth, callback) => {
    authMocks.listener = callback
    callback(null)
    return () => {}
  },
  signInAnonymously: (...args) => authMocks.signInAnonymously(...args),
  beforeAuthStateChanged: (...args) => authMocks.beforeAuthStateChanged(...args),
}))

vi.mock('../../../shared/firebase', () => ({ auth: authMocks.auth }))

const hang = () => new Promise(() => {})
const advance = (ms) => act(() => vi.advanceTimersByTimeAsync(ms))
const anon = (uid) => ({ uid, isAnonymous: true })

describe('useIdentity when sign-in hangs', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    authMocks.auth.currentUser = null
    authMocks.signInAnonymously.mockReset()
  })
  afterEach(() => vi.useRealTimers())

  it('gives up on a hung request after about 8s and tries again', async () => {
    authMocks.signInAnonymously
      .mockImplementationOnce(hang)
      .mockResolvedValueOnce({ user: anon('second') })
    const { result } = renderHook(() => useIdentity())

    await advance(10000)

    expect(authMocks.signInAnonymously).toHaveBeenCalledTimes(2)
    expect(result.current.loaded).toBe(true)
    expect(result.current.authError).toBe(false)
  })

  it('falls back within 30s when every request hangs', async () => {
    authMocks.signInAnonymously.mockImplementation(hang)
    const { result } = renderHook(() => useIdentity())

    await advance(30000)

    expect(authMocks.signInAnonymously).toHaveBeenCalledTimes(3)
    expect(result.current.loaded).toBe(true)
    expect(result.current.authError).toBe(true)
  })

  it('keeps a late success instead of making another account or falling back', async () => {
    authMocks.signInAnonymously.mockImplementation(hang)
    localStorage.setItem('headstart_identity', JSON.stringify({ anonymousId: 'late' }))
    const { result } = renderHook(() => useIdentity())

    await advance(9000)
    // The first request answers now: Firebase signs that user in and tells the listener.
    authMocks.auth.currentUser = anon('late')
    act(() => authMocks.listener(authMocks.auth.currentUser))
    await advance(30000)

    expect(authMocks.signInAnonymously).toHaveBeenCalledTimes(2)
    expect(result.current.authError).toBe(false)
    expect(result.current.identity.anonymousId).toBe('late')
  })

  it('refuses a second anonymous account from a request that answers last', async () => {
    authMocks.signInAnonymously
      .mockImplementationOnce(hang)
      .mockResolvedValueOnce({ user: anon('first') })
    renderHook(() => useIdentity())
    await advance(10000)
    const guard = authMocks.beforeAuthStateChanged.mock.calls[0][1]
    authMocks.auth.currentUser = anon('first')

    expect(() => guard(anon('other'))).toThrow()
    // Signing out, the same child and a tutor signing in all still go through.
    expect(() => guard(null)).not.toThrow()
    expect(() => guard(anon('first'))).not.toThrow()
    expect(() => guard({ uid: 'tutor', isAnonymous: false })).not.toThrow()
    // A request that answers after a tutor has signed in must not take their place.
    authMocks.auth.currentUser = { uid: 'tutor', isAnonymous: false }
    expect(() => guard(anon('other'))).toThrow()
  })
})
