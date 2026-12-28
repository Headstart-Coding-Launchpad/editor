import React from 'react'
import { act, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import StudentModal from '../StudentModal'
import { pythonKeyRows, taskKeyCode } from '../../../modules/python/keyRow'
import { resetFirstSeen } from '../../mirroredRun'

// The tutor's Student View shows what the child sees (sketches OK'd 23 Dec 2026): the child's own
// message, nudge, thumbs up and badge cards, their hint and check card, the Run button or key the
// tutor made glow, and the red error line. All read-only, from what the session already holds.

vi.mock('../../../shared/CodeEditor', () => ({
  CodeEditor: ({ value, errorLine }) => (
    <textarea data-testid="code-editor" data-error-line={errorLine ?? ''} value={value} readOnly />
  ),
}))
vi.mock('../../../modules/scratch/ScratchWorkspace.jsx', () => ({
  default: () => <div data-testid="scratch-workspace" />,
  SPRITE_TYPES: [],
}))
// Unmeasured (0), like jsdom, unless a test gives the key row a width: measured after mount.
const rowWidth = vi.hoisted(() => ({ value: 0 }))
vi.mock('../../../shared/useElementSize', async () => {
  const { useEffect, useState } = await import('react')
  return {
    useElementSize: () => {
      const [width, setWidth] = useState(0)
      useEffect(() => setWidth(rowWidth.value), [])
      return [() => {}, { width, height: 0 }]
    },
  }
})
vi.mock('../OutputPanel', () => ({ default: () => <div data-testid="output-panel" /> }))
vi.mock('../ExplainerPanel', () => ({ default: () => <div /> }))
vi.mock('../../../shared/firebase', () => ({ db: {}, auth: {}, firestore: {} }))
vi.mock('../../../shared/markdown', () => ({
  MarkdownRenderer: ({ content }) => <div>{content}</div>,
}))
const chime = vi.hoisted(() => vi.fn())
vi.mock('../../nudgeAlert', async (load) => ({ ...(await load()), playBadgeChime: chime }))

const NOW = 1_800_000_000_000
const CODE = 'name = "Pip"\nprint("Hello")\nprint(nme)'
const PIP = {
  anonymousId: 'pip',
  displayName: 'Pip',
  online: true,
  currentCode: CODE,
  currentOutput: '',
}
const task = {
  id: 1,
  title: 'Say hello',
  explainer: 'Print Hello.',
  check: { type: 'output', operator: 'contains', value: 'Hello' },
}
const PYTHON = { type: 'python', tasks: [task] }
const SCRATCH = { type: 'scratch', tasks: [{ id: 1, title: 'Move', explainer: 'Move it' }] }

// The eighth key of this task's unmeasured row.
const EIGHTH_KEY = pythonKeyRows(taskKeyCode(task), 10).main[7]

function modal(student = {}, { session = {}, lesson = PYTHON } = {}) {
  return (
    <StudentModal
      student={{ ...PIP, ...student }}
      lesson={lesson}
      session={{ state: 'active', currentTaskId: 1, ...session }}
      isLive
      onClose={vi.fn()}
    />
  )
}
const strip = () => screen.queryByTestId('student-sees-strip')
const wait = (ms) => act(() => vi.advanceTimersByTime(ms))

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  chime.mockClear()
  resetFirstSeen()
  rowWidth.value = 0
})
afterEach(() => vi.useRealTimers())

describe('Student View matches the child’s screen: the fun moment', () => {
  it('shows the message, nudge, thumbs up and badge the child gets, above their Output', () => {
    const { rerender } = render(modal())
    expect(strip()).toBeNull()

    const sent = {
      teacherMessage: 'Nice try, Pip!',
      teacherMessagePushedAt: NOW,
      nudgePushedAt: NOW,
      thumbsUpPushedAt: NOW,
    }
    const session = {
      badges: { pip: { persistence: { status: 'awarded', decidedAt: NOW } } },
    }
    rerender(modal(sent, { session }))

    const column = screen.getByTestId('student-modal-output-column')
    const seen = within(column).getByTestId('student-sees-strip')
    expect(seen).toHaveTextContent('Pip sees right now')
    expect(seen).toHaveTextContent('Nice try, Pip!')
    expect(seen).toHaveTextContent('Your teacher is asking for your attention.')
    expect(seen).toHaveTextContent("You're on the right track!")
    expect(within(seen).getByTestId('badge-celebration')).toHaveTextContent('Coding moment')
    // The child's buttons, greyed: the tutor cannot press them for the child.
    expect(within(seen).getByRole('button', { name: 'Got it!' })).toBeDisabled()
    expect(within(seen).getByRole('button', { name: "I'm here!" })).toBeDisabled()
    expect(chime).not.toHaveBeenCalled()

    // The thumbs up and the badge leave by themselves, as on the child's screen.
    wait(4000)
    expect(strip()).not.toHaveTextContent("You're on the right track!")
    expect(within(strip()).queryByTestId('badge-celebration')).toBeNull()
    expect(strip()).toHaveTextContent('Nice try, Pip!')
    // Nobody is told when the child taps Got it, so the copy never stays up for ever.
    wait(2 * 60_000)
    expect(strip()).toBeNull()
  })

  it('puts the strip above the work where there is no Output column (Scratch)', () => {
    render(modal({ teacherMessage: 'Hi', teacherMessagePushedAt: NOW - 1000 }, { lesson: SCRATCH }))
    expect(strip()).toHaveTextContent('Message from your teacher')
  })

  it('shows nothing old, nothing for an offline child, and never another child’s badge', () => {
    const old = { teacherMessage: 'Old', teacherMessagePushedAt: NOW - 10 * 60_000 }
    const { rerender } = render(modal(old))
    expect(strip()).toBeNull()
    rerender(modal({ online: false, nudgePushedAt: NOW }))
    expect(strip()).toBeNull()
    // A Run after it: they have moved on.
    rerender(modal({ nudgePushedAt: NOW - 5000 }))
    rerender(modal({ nudgePushedAt: NOW - 5000, lastRunAt: NOW - 1000 }))
    expect(strip()).toBeNull()
    const badges = { quin: { persistence: { status: 'awarded', decidedAt: NOW } } }
    rerender(modal({}, { session: { badges } }))
    expect(strip()).toBeNull()
  })

  // The child's lastRunAt is on their own clock, which can be minutes out either way.
  it.each([-5 * 60_000, 5 * 60_000])('tells a new Run apart with a %d ms clock skew', (skew) => {
    const sent = { teacherMessage: 'Hi', teacherMessagePushedAt: NOW, lastRunAt: NOW + skew }
    const glowRun = { teacherControlHighlight: { target: 'run', taskId: 1, pushedAt: NOW } }
    const { rerender } = render(modal({ ...sent, ...glowRun }))
    expect(strip()).toHaveTextContent('Hi')
    expect(screen.getByTestId('ghost-run')).toBeInTheDocument()
    rerender(modal({ ...sent, ...glowRun, lastRunAt: NOW + skew + 1000 }))
    expect(strip()).toBeNull()
    expect(screen.queryByTestId('ghost-run')).toBeNull()
  })

  it('keeps the thumbs up and badge when the strip moves (a sandbox opens)', () => {
    const { rerender } = render(modal())
    const badges = { pip: { persistence: { status: 'awarded', decidedAt: NOW } } }
    rerender(modal({ thumbsUpPushedAt: NOW }, { session: { badges } }))
    rerender(modal({ thumbsUpPushedAt: NOW }, { session: { badges, state: 'sandbox' } }))
    expect(strip()).toHaveTextContent("You're on the right track!")
    expect(within(strip()).getByTestId('badge-celebration')).toBeInTheDocument()
  })

  it('shows the class-wide nudge only to a child who was away when it was sent', () => {
    const session = { nudgeAwayPushedAt: NOW }
    const { rerender } = render(modal({ windowFocused: true }, { session }))
    expect(strip()).toBeNull()
    const later = { nudgeAwayPushedAt: NOW + 1 }
    rerender(modal({ windowFocused: false }, { session: later }))
    expect(strip()).toHaveTextContent('Your teacher is asking for your attention.')
    // Coming back does not take the banner off their screen.
    rerender(modal({ windowFocused: true }, { session: later }))
    expect(strip()).toHaveTextContent('Your teacher is asking for your attention.')
  })
})

describe('the Run button or key the tutor made glow', () => {
  const glow = (target, pushedAt = NOW) => ({
    teacherControlHighlight: { target, taskId: 1, pushedAt },
  })

  it('shows a ghost Run until the glow ends', () => {
    const { rerender } = render(modal())
    expect(screen.queryByTestId('ghost-run')).toBeNull()
    rerender(modal(glow('run')))
    expect(screen.getByTestId('ghost-run')).toHaveTextContent('Run')
    expect(screen.queryByTestId('ghost-keys')).toBeNull()
    wait(21_000)
    expect(screen.queryByTestId('ghost-run')).toBeNull()
  })

  it('drops the ghost Run once the child has run', () => {
    const { rerender } = render(modal(glow('run', NOW - 5000)))
    rerender(modal({ ...glow('run', NOW - 5000), lastRunAt: NOW - 1000 }))
    expect(screen.queryByTestId('ghost-run')).toBeNull()
  })

  it('shows the key row with only that key glowing, opening More keys for a rare one', () => {
    const { rerender } = render(modal(glow('key:(')))
    const glowing = () => screen.getByTestId('ghost-keys').querySelectorAll('.mirror-glow')
    expect([...glowing()].map((key) => key.textContent)).toEqual(['('])
    expect(glowing()[0]).toBeDisabled()
    rerender(modal(glow('key:\\', NOW + 1)))
    expect([...glowing()].map((key) => key.textContent)).toEqual(['\\'])
  })

  it('still opens More keys when the measured row is shorter than the first one', () => {
    rowWidth.value = 480
    // Python's eighth to tenth keys: in the unmeasured row, behind More keys once measured.
    render(modal(glow(`key:${EIGHTH_KEY}`)))
    const row = screen.getByRole('toolbar', { name: 'Keys on their tablet' })
    expect(row.querySelector('.mirror-glow')).toBeNull()
    expect(screen.getByTestId('ghost-keys').querySelectorAll('.mirror-glow')).toHaveLength(1)
  })

  it('follows a whole-class glow, but not one for another task', () => {
    const teacherClassControlHighlight = { target: 'run', taskId: 1, pushedAt: NOW }
    const { rerender } = render(modal({}, { session: { teacherClassControlHighlight } }))
    expect(screen.getByTestId('ghost-run')).toBeInTheDocument()
    const other = { ...teacherClassControlHighlight, taskId: 2 }
    rerender(modal({}, { session: { teacherClassControlHighlight: other } }))
    expect(screen.queryByTestId('ghost-run')).toBeNull()
  })
})

describe('the red error line and the check card', () => {
  const crashed = {
    lastRunStatus: 'error',
    lastRunAt: NOW,
    lastRunError: "Line 3: NameError: name 'nme' is not defined",
    lastRuns: { 1: { code: CODE, at: NOW } },
    studentHint: { text: '', source: 'check', failStreak: 1, taskId: '1' },
  }
  const line = () => screen.getByTestId('code-editor').dataset.errorLine

  it('marks the line red and says Not quite, until the child changes the code', () => {
    const { rerender } = render(modal(crashed))
    expect(line()).toBe('3')
    const card = screen.getByTestId('student-hint-panel')
    expect(card).toHaveTextContent('Not quite, try again!')
    expect(within(card).getByRole('button', { name: /Ask for help/ })).toBeDisabled()
    rerender(modal({ ...crashed, currentCode: `${CODE} ` }))
    expect(line()).toBe('')
    rerender(modal({ ...crashed, lastRunStatus: 'success', lastRunError: null }))
    expect(line()).toBe('')
  })

  it('shows Correct! with the sandbox link after Mark passed', () => {
    render(modal({ ...crashed, checkOverridePushedAt: NOW + 1, checkOverridePassed: true }))
    const card = screen.getByTestId('student-hint-panel')
    expect(card).toHaveTextContent('Correct!')
    expect(within(card).getByRole('button', { name: /Personal Sandbox/ })).toBeDisabled()
  })
})
