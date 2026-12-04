import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

let fire, fail, autoDoc
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(() => ({})),
  doc: vi.fn((_db, col, id) => ({ col, id })),
  onSnapshot: vi.fn((_ref, onNext, onError) => {
    fire = onNext
    fail = onError
    if (autoDoc) onNext({ data: () => autoDoc })
    return () => {}
  }),
}))
vi.mock('../../../shared/firebase', () => ({ firestore: {} }))
vi.mock('../../../shared/roster/rosterService', () => ({ subscribeRoster: vi.fn() }))

const { useClassList, useClassRoster } = await import('../useClassRoster')
const { subscribeRoster } = await import('../../../shared/roster/rosterService')

const CLASSES = [
  { id: 'maple', name: 'Maple', tutorIds: ['tutor-a'] },
  { id: 'oak', name: 'Oak' },
  { id: 'ash', name: 'Ash', tutorIds: ['tutor-a'], archived: true },
]
const emit = () => act(() => fire({ docs: CLASSES.map((c) => ({ id: c.id, data: () => c })) }))

describe('useClassList (the tutor’s class picker)', () => {
  beforeEach(() => {
    fire = null
  })

  it('lists only the active classes Ryan gave this tutor', () => {
    const { result } = renderHook(() => useClassList(true, 'tutor-a', 'teacher'))
    emit()
    expect(result.current).toEqual([{ id: 'maple', name: 'Maple' }])
  })

  it('lists nothing for a tutor with no classes', () => {
    const { result } = renderHook(() => useClassList(true, 'tutor-b', 'teacher'))
    emit()
    expect(result.current).toEqual([])
  })

  it('is null (not known) until the first snapshot, and after a listener error', () => {
    const { result } = renderHook(() => useClassList(true, 'tutor-a', 'teacher'))
    expect(result.current).toBeNull()
    act(() => fail(new Error('offline')))
    expect(result.current).toBeNull()
  })

  it('lists every active class for an admin', () => {
    const { result } = renderHook(() => useClassList(true, 'ryan', 'admin'))
    emit()
    expect(result.current.map((c) => c.id)).toEqual(['maple', 'oak'])
  })
})

describe('useClassRoster when the class is not open to the tutor', () => {
  const denied = { code: 'permission-denied', message: 'Missing or insufficient permissions.' }
  const classSnap = (tutorIds) => act(() => fire({ data: () => ({ name: 'Maple', tutorIds }) }))

  beforeEach(() => {
    fire = null
    subscribeRoster.mockReset()
  })

  const refuse = (_id, _onChange, onError) => {
    onError(denied)
    return () => {}
  }

  it('reports the refusal, then opens the list once an admin gives the class, with no reload', () => {
    subscribeRoster
      .mockImplementationOnce(refuse)
      .mockImplementationOnce(refuse)
      .mockImplementationOnce((_id, onChange) => {
        onChange([{ id: 'r1', displayName: 'Jamie B.' }])
        return () => {}
      })
    const { result } = renderHook(() => useClassRoster('maple'))
    expect(result.current.error).toBe(denied)
    expect(result.current.roster).toEqual([])

    classSnap([]) // the class as it is now: one more try, refused again, and no loop
    expect(subscribeRoster).toHaveBeenCalledTimes(2)
    expect(result.current.error).toBe(denied)
    classSnap(['tutor-a']) // an admin ticks the tutor
    expect(subscribeRoster).toHaveBeenCalledTimes(3)
    expect(result.current.error).toBeNull()
    expect(result.current.roster).toEqual([{ id: 'r1', displayName: 'Jamie B.' }])
  })

  it('opens the list when the grant lands before the class record first arrives', () => {
    subscribeRoster.mockImplementationOnce(refuse).mockImplementationOnce((_id, onChange) => {
      onChange([{ id: 'r1', displayName: 'Jamie B.' }])
      return () => {}
    })
    const { result } = renderHook(() => useClassRoster('maple'))
    classSnap(['tutor-a']) // the first snapshot already holds the grant
    expect(result.current.error).toBeNull()
    expect(result.current.roster).toHaveLength(1)
  })

  it('tries once more on the first snapshot and then waits, even when refusals come late', async () => {
    autoDoc = { name: 'Maple', tutorIds: [] } // the class record comes straight from the cache
    subscribeRoster.mockImplementation((_id, _onChange, onError) => {
      Promise.resolve().then(() => onError(denied))
      return () => {}
    })
    const { result } = renderHook(() => useClassRoster('maple'))
    for (let i = 0; i < 10; i++) await act(() => Promise.resolve())
    autoDoc = null
    expect(subscribeRoster).toHaveBeenCalledTimes(2)
    expect(result.current.error).toBe(denied)
  })

  it('never hands back one class’s roster or refusal while the next class loads', () => {
    subscribeRoster.mockImplementationOnce(refuse).mockImplementationOnce(() => () => {})
    const { result, rerender } = renderHook(({ id }) => useClassRoster(id), {
      initialProps: { id: 'maple' },
    })
    expect(result.current.error).toBe(denied)
    rerender({ id: 'oak' })
    expect(result.current).toEqual({ classId: 'oak', roster: [], loading: true, error: null })
    rerender({ id: null })
    expect(result.current).toEqual({ classId: null, roster: [], loading: false, error: null })
  })
})
