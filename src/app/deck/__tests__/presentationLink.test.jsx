import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PresentationControls from '../../components/PresentationControls'
import { usePresentationDeck, watchPresentation } from '../presentationLink'

// The deck's Go Live (and Next while live) is done by the presentation window, which the tutor
// view asks inside the browser.

vi.mock('../../liveInk/PresentationDrawButton', () => ({ default: () => null }))

// The browser's own locks, which jsdom has not got: one holder at a time, in order.
function pretendLocks() {
  const queues = new Map()
  const next = (name) => {
    const queue = queues.get(name)
    const turn = queue?.[0]
    if (!turn || turn.held) return
    turn.held = true
    Promise.resolve(turn.work()).then((value) => {
      queue.shift()
      turn.resolve(value)
      next(name)
    })
  }
  return {
    request: (name, { signal }, work) =>
      new Promise((resolve, reject) => {
        const queue = queues.get(name) ?? queues.set(name, []).get(name)
        const turn = { work, resolve }
        queue.push(turn)
        signal.addEventListener('abort', () => {
          if (turn.held) return
          queue.splice(queue.indexOf(turn), 1)
          reject(new DOMException('stopped', 'AbortError'))
        })
        queueMicrotask(() => next(name))
      }),
  }
}

const stops = []
const watch = (key = 'loops-1') => {
  const heard = { onOpen: vi.fn(), onUsed: vi.fn() }
  const link = watchPresentation(key, heard)
  stops.push(() => link.stop())
  return { ...heard, ask: link.ask, open: () => heard.onOpen.mock.lastCall?.[0] }
}
const present = (act, key = 'loops-1') => renderHook(() => usePresentationDeck(key, act))

afterEach(() => {
  cleanup()
  stops.splice(0).forEach((stop) => stop())
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe.each([
  ['with browser locks', true],
  ['without them', false],
])('%s', (_, locks) => {
  beforeEach(() => {
    vi.stubGlobal(
      'navigator',
      Object.create(navigator, { locks: { value: locks ? pretendLocks() : undefined } })
    )
  })

  it('knows when the window opens and closes, whichever came first', async () => {
    const first = present(async () => ({ ok: true }))
    const tutor = watch()
    await waitFor(() => expect(tutor.open()).toBe(true))
    first.unmount()
    await waitFor(() => expect(tutor.open()).toBe(false))
    present(async () => ({ ok: true }))
    await waitFor(() => expect(tutor.open()).toBe(true))
  })

  it('passes a press over and brings the answer back', async () => {
    const act = vi.fn(async () => ({ ok: true, say: '' }))
    present(act)
    const tutor = watch()
    await waitFor(() => expect(tutor.open()).toBe(true))
    expect(await tutor.ask({ do: 'live.start', taskId: 2 })).toEqual({ ok: true, say: '' })
    expect(act).toHaveBeenCalledWith({ do: 'live.start', taskId: 2 })
  })

  it('says so when the window tried and could not', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    present(async () => {
      throw new Error('refused')
    })
    const tutor = watch()
    await waitFor(() => expect(tutor.open()).toBe(true))
    expect(await tutor.ask({ do: 'live.start' })).toEqual({ ok: false, say: 'DID NOT WORK' })
  })

  it("another class's window never answers", async () => {
    const other = vi.fn()
    present(other, 'space-9')
    const tutor = watch()
    expect(await tutor.ask({ do: 'live.start' })).toEqual({
      ok: false,
      say: 'OPEN THE PRESENTATION FIRST',
    })
    expect(other).not.toHaveBeenCalled()
  })

  it('a click in the window counts as using the class', async () => {
    present(vi.fn())
    const tutor = watch()
    await waitFor(() => expect(tutor.open()).toBe(true))
    act(() => void window.dispatchEvent(new Event('focus')))
    await waitFor(() => expect(tutor.onUsed).toHaveBeenCalled())
  })
})

it('with two windows open only one acts, and the other takes over when it goes', async () => {
  vi.stubGlobal('navigator', Object.create(navigator, { locks: { value: pretendLocks() } }))
  const one = vi.fn(async () => ({ ok: true }))
  const two = vi.fn(async () => ({ ok: true }))
  const first = present(one)
  await act(async () => {})
  present(two)
  const tutor = watch()
  await waitFor(() => expect(tutor.open()).toBe(true))
  await tutor.ask({ do: 'live.start' })
  expect([one.mock.calls.length, two.mock.calls.length]).toEqual([1, 0])
  first.unmount()
  await waitFor(() => expect(tutor.open()).toBe(true))
  await waitFor(async () => {
    await tutor.ask({ do: 'live.start' })
    expect(two).toHaveBeenCalled()
  })
})

describe('the presentation bar', () => {
  const tasks = [{ id: 1 }, { id: 2 }, { id: 3 }]
  const setup = (props) => {
    const onGoTo = vi.fn(async () => true)
    const onToggleLive = vi.fn(async () => {})
    render(
      <PresentationControls
        sessionKey="loops-1"
        tasks={tasks}
        taskId={2}
        nextTaskId={3}
        onGoTo={onGoTo}
        onToggleLive={onToggleLive}
        {...props}
      />
    )
    return { onGoTo, onToggleLive, tutor: watch() }
  }

  it('its buttons and the deck do the same things', async () => {
    const { onGoTo, onToggleLive, tutor } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    await tutor.ask({ do: 'task.next', taskId: 2 })
    await userEvent.click(screen.getByRole('button', { name: 'Previous' }))
    await tutor.ask({ do: 'task.back', taskId: 2 })
    expect(onGoTo.mock.calls).toEqual([[3], [3], [1], [1]])
    await userEvent.click(screen.getByRole('button', { name: 'Go Live to Students' }))
    await tutor.ask({ do: 'live.start', taskId: 2 })
    expect(onToggleLive).toHaveBeenCalledTimes(2)
  })

  it('a press for another task, for nowhere, or to go live twice does nothing', async () => {
    const { onGoTo, onToggleLive, tutor } = setup({ nextTaskId: null, live: true })
    expect((await tutor.ask({ do: 'task.back', taskId: 1 })).say).toBe('CLASS HAS MOVED')
    expect((await tutor.ask({ do: 'task.next', taskId: 2 })).ok).toBe(false)
    expect((await tutor.ask({ do: 'live.start', taskId: 2 })).ok).toBe(true)
    expect(onGoTo).not.toHaveBeenCalled()
    expect(onToggleLive).not.toHaveBeenCalled()
  })
})
