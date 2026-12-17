import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KeyboardStudentView } from '../ui.jsx'
import keyboard from '../definition.js'
import { renderActivityUi } from '../../../test/activityUiHarness.jsx'

// Tutor view of keyboard tasks (sketch OK'd by Ryan 17 Dec 2026, "yes tutor view"):
// 1. Falling words: the tutor's Student View shows a live copy of the child's game, the words
//    on their screen and what they have typed, with the scores still in view.
// 2. Every keyboard task: the tutor's tile says "Clicked in" or "Not clicked in", so the tutor
//    can tell a child whose key presses are not reaching the box.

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
afterEach(() => vi.useRealTimers())

const advance = (ms) => act(async () => void vi.advanceTimersByTime(ms))

function renderTutor(task, state) {
  return renderActivityUi((props) => <KeyboardStudentView {...props} teacher />, {
    task,
    readOnly: true,
    initialState: state,
  })
}

// The top of a token in the copy, as the share of the area's height it has fallen.
const fallen = (token) => Number(/calc\(([\d.]+) \*/.exec(token.style.top)?.[1])

describe('Fun moment: the tutor watches the falling words game as the child sees it', () => {
  it('the child plays; the tutor sees the same words falling and what they typed, scores in view', async () => {
    const child = renderActivityUi(KeyboardStudentView, {
      task: FALLING,
      initialState: keyboard.initialState(FALLING),
    })
    fireEvent.click(screen.getByTestId('falling-start'))
    await advance(400)
    const onTheirScreen = screen.getAllByTestId('falling-token').map((t) => t.textContent)
    expect(onTheirScreen.length).toBeGreaterThan(0)
    const typed = onTheirScreen[0][0]
    fireEvent.keyDown(screen.getByTestId('falling-area'), { key: typed })
    const childState = child.state()
    child.unmount()

    renderTutor(FALLING, childState)
    const copy = screen.getByTestId('falling-mirror')
    expect(
      within(copy)
        .getAllByTestId('falling-mirror-token')
        .map((t) => t.textContent)
    ).toEqual(onTheirScreen)
    expect(screen.getByTestId('falling-mirror-typed')).toHaveTextContent(`They typed: ${typed}`)
    expect(screen.getByTestId('falling-stats')).toHaveTextContent('Score 0')
    expect(screen.getByText(/Playing: \d+s of 30s/)).toBeInTheDocument()
  })

  it("the tutor's copy keeps the words falling between updates, and stops when the game is paused", async () => {
    const child = renderActivityUi(KeyboardStudentView, {
      task: FALLING,
      initialState: keyboard.initialState(FALLING),
    })
    fireEvent.click(screen.getByTestId('falling-start'))
    await advance(400)
    const playing = child.state()
    fireEvent.blur(screen.getByTestId('falling-area'))
    await advance(50)
    const paused = child.state()
    child.unmount()

    const tutor = renderTutor(FALLING, playing)
    const before = fallen(screen.getAllByTestId('falling-mirror-token')[0])
    await advance(1000)
    expect(fallen(screen.getAllByTestId('falling-mirror-token')[0])).toBeGreaterThan(before)
    tutor.unmount()

    renderTutor(FALLING, paused)
    expect(screen.getByTestId('falling-mirror-head')).toHaveTextContent('not clicked in')
    const still = fallen(screen.getAllByTestId('falling-mirror-token')[0])
    await advance(1000)
    expect(fallen(screen.getAllByTestId('falling-mirror-token')[0])).toBe(still)
  })

  it('the copy is sent only while the tutor watches: a screen-only change is continuous', async () => {
    const child = renderActivityUi(KeyboardStudentView, {
      task: FALLING,
      initialState: keyboard.initialState(FALLING),
    })
    fireEvent.click(screen.getByTestId('falling-start'))
    await advance(400)
    const before = child.state()
    const word = screen.getAllByTestId('falling-token')[0].textContent
    fireEvent.keyDown(screen.getByTestId('falling-area'), { key: word[0] })
    const after = child.state()
    expect(after.screen).not.toEqual(before.screen)
    expect(keyboard.classifyChange(before, after)).toBe('continuous')
  })

  it('a finished round leaves no copy behind', async () => {
    const child = renderActivityUi(KeyboardStudentView, {
      task: FALLING,
      initialState: keyboard.initialState(FALLING),
    })
    fireEvent.click(screen.getByTestId('falling-start'))
    await advance(31000)
    const finished = child.state()
    child.unmount()
    expect(finished.items.round.done).toBe(true)
    expect(finished.screen ?? null).toBeNull()
    renderTutor(FALLING, finished)
    expect(screen.queryByTestId('falling-mirror')).not.toBeInTheDocument()
  })

  it('a child never sees the copy, not even looking back read-only', () => {
    const state = {
      v: 1,
      items: { round: { cleared: 1, missed: 0, done: false } },
      screen: { buffer: 'pr', paused: false, tokens: [[0, 0.2, 0.3, 9000]] },
    }
    renderActivityUi(KeyboardStudentView, { task: FALLING, readOnly: true, initialState: state })
    expect(screen.queryByTestId('falling-mirror')).not.toBeInTheDocument()
  })
})

describe('Fun moment: the tutor tile says whether the child has clicked into the box', () => {
  it('clicked in, then clicked away: the tile label follows', async () => {
    const child = renderActivityUi(KeyboardStudentView, {
      task: FIND_KEY,
      initialState: keyboard.initialState(FIND_KEY),
    })
    await advance(10)
    expect(child.state().keysOn).toBe(true)
    expect(keyboard.summarize(FIND_KEY, child.state()).keys).toBe('✓ Clicked in')

    screen.getByTestId('keyboard-practice').blur()
    await advance(10)
    expect(child.state().keysOn).toBe(false)
    expect(keyboard.summarize(FIND_KEY, child.state()).keys).toBe('⚠ Not clicked in')

    screen.getByTestId('keyboard-practice').focus()
    await advance(10)
    expect(child.state().keysOn).toBe(true)
  })

  it('clicking in or out reaches every tutor tile, watched or not (a discrete change)', () => {
    const state = keyboard.initialState(FIND_KEY)
    expect(keyboard.classifyChange({ ...state, keysOn: true }, { ...state, keysOn: false })).toBe(
      'discrete'
    )
  })

  it('falling words: the tile says it while the round is playing', () => {
    const playing = { v: 1, keysOn: false, items: { round: { cleared: 2, missed: 1 } } }
    expect(keyboard.summarize(FALLING, playing).keys).toBe('⚠ Not clicked in')
    const done = { ...playing, items: { round: { cleared: 5, missed: 1, done: true } } }
    expect(keyboard.summarize(FALLING, done).keys).toBeUndefined()
    const notStarted = { v: 1, keysOn: false, items: {} }
    expect(keyboard.summarize(FALLING, notStarted).keys).toBeUndefined()
  })

  it('no label once every item is done, or before the child has been seen', () => {
    const solved = { ...keyboard.solutionState(FIND_KEY), keysOn: false }
    expect(keyboard.summarize(FIND_KEY, solved).keys).toBeUndefined()
    expect(keyboard.summarize(FIND_KEY, keyboard.initialState(FIND_KEY)).keys).toBeUndefined()
  })

  it('the tutor never reports their own focus', async () => {
    const onChange = vi.fn()
    renderActivityUi(
      (props) => <KeyboardStudentView {...props} teacher onChange={onChange} readOnly={false} />,
      { task: FIND_KEY, initialState: keyboard.initialState(FIND_KEY) }
    )
    await advance(10)
    expect(onChange).not.toHaveBeenCalled()
  })

  it("the Student View says it beside the box while the child hasn't clicked in", () => {
    renderTutor(FIND_KEY, { ...keyboard.initialState(FIND_KEY), keysOn: false })
    expect(screen.getByTestId('keys-on')).toHaveTextContent(
      'Not clicked in: their key presses are not counting'
    )
  })
})
