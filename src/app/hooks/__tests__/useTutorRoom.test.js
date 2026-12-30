import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useTutorRoom } from '../useTutorRoom'

const fb = vi.hoisted(() => ({
  ref: vi.fn((_db, path) => ({ path })),
  set: vi.fn(() => Promise.resolve()),
  remove: vi.fn(() => Promise.resolve()),
  disconnectRemove: vi.fn(() => Promise.resolve()),
  listeners: new Map(),
}))

vi.mock('firebase/database', () => ({
  ref: (...args) => fb.ref(...args),
  set: (...args) => fb.set(...args),
  remove: (...args) => fb.remove(...args),
  onDisconnect: (target) => ({ remove: () => fb.disconnectRemove(target) }),
  onValue: (target, listener) => {
    fb.listeners.set(target.path, listener)
    return () => fb.listeners.delete(target.path)
  },
}))
vi.mock('../../../shared/firebase', () => ({ db: {} }))

const live = { handle: 'sam', lessonId: 'abc123', sessionKey: 'abc123~sam', state: 'active' }

describe('useTutorRoom', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fb.listeners.clear()
  })

  // What the database tells the hook. A listener that has been removed hears nothing.
  const connection = (up) => fb.listeners.get('.info/connected')?.({ val: () => up })
  const room = (value) =>
    fb.listeners.get('rooms/sam')?.({ exists: () => value != null, val: () => value })
  const settle = () => act(async () => {})

  it('points rooms/<handle> at the live lesson and arms the disconnect cleanup', () => {
    renderHook(() => useTutorRoom(live))
    expect(fb.disconnectRemove).toHaveBeenCalledWith({ path: 'rooms/sam' })
    expect(fb.set).toHaveBeenCalledWith(
      { path: 'rooms/sam' },
      expect.objectContaining({ lessonId: 'abc123', sessionKey: 'abc123~sam' })
    )
  })

  it('also opens the room while the session is waiting', () => {
    renderHook(() => useTutorRoom({ ...live, state: 'waiting' }))
    expect(fb.set).toHaveBeenCalledTimes(1)
  })

  it('closes the room when the session ends or the view goes', () => {
    const { rerender, unmount } = renderHook((props) => useTutorRoom(props), {
      initialProps: live,
    })
    rerender({ ...live, state: 'ended' })
    expect(fb.remove).toHaveBeenCalledWith({ path: 'rooms/sam' })
    fb.remove.mockClear()
    const second = renderHook(() => useTutorRoom(live))
    second.unmount()
    expect(fb.remove).toHaveBeenCalledTimes(1)
    unmount()
  })

  it('does nothing for a tutor with no handle, or with no live session', () => {
    renderHook(() => useTutorRoom({ ...live, handle: null }))
    renderHook(() => useTutorRoom({ ...live, handle: 'a b/c' }))
    renderHook(() => useTutorRoom({ ...live, state: undefined }))
    expect(fb.set).not.toHaveBeenCalled()
  })

  it('keeps the room open while the class is in the sandbox', () => {
    const { rerender } = renderHook((props) => useTutorRoom(props), { initialProps: live })
    rerender({ ...live, state: 'sandbox' })
    expect(fb.remove).not.toHaveBeenCalled()
    renderHook(() => useTutorRoom({ ...live, state: 'sandbox' }))
    expect(fb.set).toHaveBeenCalledTimes(2)
  })

  it('puts the room back, and re-arms the cleanup, when something else removes it', async () => {
    renderHook(() => useTutorRoom(live))
    await settle()
    connection(true)
    room(null)
    expect(fb.set).toHaveBeenCalledTimes(2)
    expect(fb.disconnectRemove).toHaveBeenCalledTimes(2)
  })

  it('leaves another lesson’s room alone', async () => {
    renderHook(() => useTutorRoom(live))
    await settle()
    connection(true)
    room({ lessonId: 'other1', sessionKey: 'other1~sam', startedAt: 1 })
    expect(fb.set).toHaveBeenCalledTimes(1)
  })

  it('does not take the link back once a newer lesson has had it', async () => {
    renderHook(() => useTutorRoom(live))
    await settle()
    connection(true)
    room({ lessonId: 'other1', sessionKey: 'other1~sam', startedAt: 1 })
    // The newer class ends, or the connection drops and empties the room.
    room(null)
    connection(false)
    connection(true)
    room(null)
    expect(fb.set).toHaveBeenCalledTimes(1)
  })

  it('looks again after a reconnect, and writes nothing while offline', async () => {
    renderHook(() => useTutorRoom(live))
    await settle()
    connection(true)
    connection(false)
    room(null)
    expect(fb.set).toHaveBeenCalledTimes(1)
    connection(true)
    room(null)
    expect(fb.set).toHaveBeenCalledTimes(2)
  })

  it('does not write again while its own write is unanswered', () => {
    fb.set.mockReturnValueOnce(new Promise(() => {}))
    renderHook(() => useTutorRoom(live))
    connection(true)
    room(null)
    expect(fb.set).toHaveBeenCalledTimes(1)
  })

  it('stops listening once the session ends', async () => {
    const { rerender } = renderHook((props) => useTutorRoom(props), { initialProps: live })
    await settle()
    connection(true)
    rerender({ ...live, state: 'ended' })
    expect(fb.listeners.size).toBe(0)
  })
})
