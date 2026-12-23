// Ticket 2242: closing the tutor's sandbox never saves its Run as the child's roster work.
// The tutor's screen is 'active' before the child's undo of the run record arrives.
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ROSTER_SAVE_DEBOUNCE_MS, useRosterWorkSaver } from '../useRosterWorkSaver'
import { saveRosterWork } from '../../../shared/roster/rosterService'

vi.mock('../../../shared/roster/rosterService', () => ({ saveRosterWork: vi.fn() }))

const lesson = { id: 'py-1', type: 'python', tasks: [{ id: 1, check: [] }] }
const matches = { a: 'r1' }

const run = (lastRunAt, currentCode, extra = {}) => ({
  joinedAt: 1,
  lastRunStatus: 'success',
  lastRunAt,
  currentCode,
  ...extra,
})

function open(student) {
  const session = (state, record) => ({ state, currentTaskId: 1, students: { a: record } })
  const hook = renderHook(
    ({ session }) =>
      useRosterWorkSaver({ session, lesson, lessonId: 'py-1', classId: 'maple', matches }),
    { initialProps: { session: session('active', student) } }
  )
  return (state, record) => hook.rerender({ session: session(state, record) })
}

const wait = () => act(() => vi.advanceTimersByTimeAsync(ROSTER_SAVE_DEBOUNCE_MS))
const saved = () => saveRosterWork.mock.calls.map((call) => call[3].code)

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('useRosterWorkSaver when the tutor closes the sandbox', () => {
  it('never saves the sandbox Run that the child then undoes', async () => {
    const show = open(run(500, 'mine'))
    show('sandbox', run(500, 'mine'))
    show('sandbox', run(900, 'play'))
    show('active', run(900, 'play'))
    show('active', run(500, 'mine'))
    await wait()
    expect(saved()).toEqual(['mine'])
  })

  it('never saves it on a task the child had not run', async () => {
    const show = open({ joinedAt: 1 })
    show('sandbox', { joinedAt: 1 })
    show('sandbox', run(900, 'play'))
    show('active', run(900, 'play'))
    show('active', { joinedAt: 1, currentCode: '' })
    await wait()
    expect(saved()).toEqual([])
  })

  it('saves a lesson Run that finished while the sandbox was open', async () => {
    const show = open(run(500, 'mine'))
    show('sandbox', run(700, 'finished late'))
    show('active', run(700, 'finished late'))
    await wait()
    expect(saved()).toEqual(['mine', 'finished late'])
  })

  it('saves that lesson Run when a sandbox Run followed it and is undone', async () => {
    const show = open(run(500, 'mine'))
    show('sandbox', run(700, 'finished late'))
    show('sandbox', run(900, 'play'))
    show('active', run(900, 'play'))
    show('active', run(700, 'finished late'))
    await wait()
    expect(saved()).toEqual(['mine', 'finished late'])
  })

  it('keeps the earlier Run when a sandbox Run reaches the tutor after the close', async () => {
    const show = open(run(500, 'mine'))
    show('sandbox', run(700, 'finished late'))
    show('active', run(700, 'finished late'))
    show('active', run(900, 'play'))
    show('active', run(700, 'finished late'))
    await wait()
    expect(saved()).toEqual(['mine', 'finished late'])
  })

  it('still saves a Run when the child then joins again', async () => {
    const show = open({ joinedAt: 1 })
    show('active', run(900, 'real'))
    show('active', { joinedAt: 2, currentCode: '' })
    await wait()
    expect(saved()).toEqual(['real'])
  })
})
