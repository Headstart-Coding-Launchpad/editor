import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useSideQuests } from '../useSideQuests.js'

// Ryan, 3 Dec: side-quests are not offered in a live lesson only one student has joined. A
// second student joining brings them back, and a side-quest already open is never closed on the
// child because the class shrank.
const TASK = {
  id: 't2',
  starterCode: 'x = 1',
  check: { type: 'code_contains', value: 'x' },
  sideQuests: [{ title: 'Mini challenge', kind: 'challenge', starter: '' }],
}
const sessionWith = (...ids) => ({ students: Object.fromEntries(ids.map((id) => [id, {}])) })

const BASE = {
  task: TASK,
  moduleType: 'python',
  identity: { anonymousId: 'me' },
  phase: 'lesson',
  checkPassed: true,
}
const renderSideQuests = (props) =>
  renderHook((p) => useSideQuests(p), { initialProps: { ...BASE, ...props } })

describe('useSideQuests with one student in a live lesson', () => {
  it('offers none until a second student joins', () => {
    const { result, rerender } = renderSideQuests({ session: sessionWith('me') })
    expect(result.current.available).toBe(false)
    act(() => result.current.openQuest(0))
    expect(result.current.openIndex).toBe(null)
    rerender({ ...BASE, session: sessionWith('me', 'pal') })
    expect(result.current.available).toBe(true)
  })

  it('keeps solo practice and a Builder preview as they were', () => {
    expect(renderSideQuests({ phase: 'solo', session: null }).result.current.available).toBe(true)
    const preview = renderSideQuests({ previewMode: true, session: sessionWith('me') })
    expect(preview.result.current.available).toBe(true)
  })

  // Ryan 29 Dec: a lesson being filmed shows no side-quests.
  it('offers none while the lesson is being recorded', () => {
    const { result } = renderSideQuests({ phase: 'solo', session: null, previewMode: 'recording' })
    expect(result.current.available).toBe(false)
  })

  it('never closes a side-quest the child is already doing', () => {
    const { result, rerender } = renderSideQuests({ session: sessionWith('me', 'pal') })
    act(() => result.current.openQuest(0))
    expect(result.current.openIndex).toBe(0)
    rerender({ ...BASE, session: sessionWith('me') })
    expect(result.current.openIndex).toBe(0)
    expect(result.current.available).toBe(true)
  })
})
