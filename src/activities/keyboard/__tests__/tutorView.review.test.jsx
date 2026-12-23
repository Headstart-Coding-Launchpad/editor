import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KeyboardStudentView } from '../ui.jsx'
import keyboard from '../definition.js'
import { renderActivityUi } from '../../../test/activityUiHarness.jsx'

// Review follow-ups for the keyboard tutor view (sketch OK'd 17 Dec 2026): the "Clicked in"
// label never outlives the child's page, is not written for a child who has done nothing, and the
// tutor's falling words copy neither snaps back nor keeps falling once the child's tab has gone.

const FALLING = {
  id: 2,
  taskType: 'activity',
  activityType: 'keyboard',
  mode: 'falling_words',
  durationSeconds: 30,
  words: ['print(', '</p>', 'for'],
}

const FIND_KEY = {
  id: 3,
  taskType: 'activity',
  activityType: 'keyboard',
  mode: 'find_key',
  items: [
    { id: 'a', key: 'Backspace' },
    { id: 'b', key: 'Enter' },
  ],
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
      'Date',
    ],
  })
})
afterEach(() => {
  vi.useRealTimers()
  delete document.visibilityState
})

const advance = (ms) => act(async () => void vi.advanceTimersByTime(ms))

function renderChild(task, initialState = keyboard.initialState(task)) {
  return renderActivityUi(KeyboardStudentView, { task, initialState })
}

describe('the Clicked in label never outlives the child', () => {
  it('leaving the task (the practice area goes) says Not clicked in', async () => {
    const child = renderChild(FIND_KEY)
    await advance(10)
    expect(child.state().keysOn).toBe(true)
    child.unmount()
    expect(child.state().keysOn).toBe(false)
  })

  it('closing the page says Not clicked in', async () => {
    const child = renderChild(FIND_KEY)
    await advance(10)
    expect(child.state().keysOn).toBe(true)
    act(() => void window.dispatchEvent(new Event('pagehide')))
    expect(child.state().keysOn).toBe(false)
  })

  it('hiding the tab says Not clicked in', async () => {
    const child = renderChild(FIND_KEY)
    await advance(10)
    expect(child.state().keysOn).toBe(true)
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    await advance(10)
    expect(child.state().keysOn).toBe(false)
  })
})

describe('no Clicked in write for a child who has done nothing', () => {
  it('opening a falling words task (nothing focused) writes nothing', async () => {
    const initial = keyboard.initialState(FALLING)
    const child = renderChild(FALLING, initial)
    await advance(10)
    expect(child.state()).toBe(initial)
    // The card still says Not started.
    expect(child.state().keysOn).toBeUndefined()
  })

  it('opening a finished task writes nothing, and leaving it writes nothing', async () => {
    const solved = { ...keyboard.solutionState(FIND_KEY), keysOn: true }
    const child = renderChild(FIND_KEY, solved)
    await advance(10)
    expect(child.state()).toBe(solved)
    child.unmount()
    expect(child.state()).toBe(solved)
  })

  it('grading and badges ignore the keysOn key', () => {
    const solved = keyboard.solutionState(FIND_KEY)
    expect(keyboard.grade(FIND_KEY, { ...solved, keysOn: false })).toEqual(
      keyboard.grade(FIND_KEY, solved)
    )
    expect(keyboard.badgeResult(FIND_KEY, { ...solved, keysOn: true })).toEqual(
      keyboard.badgeResult(FIND_KEY, solved)
    )
  })
})

describe('falling words: the tile label once a round has started', () => {
  it('shows as soon as the round has started, before any word is cleared', () => {
    const justStarted = { v: 1, keysOn: true, items: { round: {} } }
    expect(keyboard.summarize(FALLING, justStarted).keys).toBe('✓ Clicked in')
    const withCopy = {
      v: 1,
      keysOn: false,
      items: { round: {} },
      screen: { buffer: '', paused: true, timeMs: 400, tokens: [] },
    }
    expect(keyboard.summarize(FALLING, withCopy).keys).toBe('⚠ Not clicked in')
  })

  it('not before a round, nor once it is done', () => {
    expect(keyboard.summarize(FALLING, { v: 1, keysOn: false, items: {} }).keys).toBeUndefined()
    const done = { v: 1, keysOn: true, items: { round: { cleared: 3, missed: 0, done: true } } }
    expect(keyboard.summarize(FALLING, done).keys).toBeUndefined()
  })
})

// The tutor's Student View of a playing round, with one word high up and falling slowly.
const PLAYING = {
  v: 1,
  keysOn: true,
  items: { round: { cleared: 0, missed: 0, done: false, timeMs: 400 } },
  screen: { buffer: '', paused: false, timeMs: 400, tokens: [[0, 0.2, 0.1, 60000]] },
}

function renderTutorView(state) {
  return render(<KeyboardStudentView task={FALLING} state={state} readOnly teacher />)
}

const fallen = () =>
  Number(/calc\(([\d.]+) \*/.exec(screen.getByTestId('falling-mirror-token').style.top)?.[1])

describe("the tutor's falling words copy", () => {
  it('an unrelated change to the state does not snap the words back', async () => {
    const view = renderTutorView(PLAYING)
    await advance(1500)
    const moved = fallen()
    expect(moved).toBeGreaterThan(0.1)
    // The same screen, in a new state object (another field changed).
    view.rerender(
      <KeyboardStudentView
        task={FALLING}
        state={{ ...PLAYING, device: { platform: 'windows' }, screen: { ...PLAYING.screen } }}
        readOnly
        teacher
      />
    )
    expect(fallen()).toBeGreaterThanOrEqual(moved)
  })

  it('a new screen from the child starts from where it says', async () => {
    const view = renderTutorView(PLAYING)
    await advance(1500)
    const next = { ...PLAYING, screen: { ...PLAYING.screen, timeMs: 1400, buffer: 'p' } }
    view.rerender(<KeyboardStudentView task={FALLING} state={next} readOnly teacher />)
    expect(fallen()).toBe(0.1)
  })

  it('no update for a while: the words stop falling and the tutor is told', async () => {
    renderTutorView(PLAYING)
    await advance(1000)
    expect(screen.getByTestId('falling-mirror-head')).toHaveTextContent('clicked in, playing')
    await advance(4000)
    const stopped = fallen()
    expect(screen.getByTestId('falling-mirror-head')).toHaveTextContent(/no update for 5s/)
    await advance(5000)
    expect(fallen()).toBe(stopped)
    expect(screen.getByTestId('falling-mirror-head')).toHaveTextContent(/no update for 10s/)
  })

  it('a paused game is never called out of date', async () => {
    renderTutorView({ ...PLAYING, screen: { ...PLAYING.screen, paused: true } })
    await advance(10000)
    expect(screen.getByTestId('falling-mirror-head')).toHaveTextContent('not clicked in')
    expect(screen.getByTestId('falling-mirror-head')).not.toHaveTextContent(/no update/)
  })
})
