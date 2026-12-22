// Tutor actions: one home each (Deep Review U7, sketch OK'd by Ryan 27 Nov 2026, option A twice).
// Each tutor action has one home on the dashboard and one in the student pop-up:
// - Nudge: the row's hover icons (only while Away) and the pop-up bar.
// - Thumbs up: the row's hover icons and the pop-up bar.
// - Award: the suggestions panel, the row ⋯ menu (any badge), the pop-up bar (with a ▾ for a
//   different badge).
// - Open: the row's hover icons and Class health's Open link.
// The row's icons show on hover, on keyboard focus, and while the row is open (so a touch screen,
// which has no reliable hover, reaches them by tapping the row open).
import React from 'react'
import { act, render, screen, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'

const touch = vi.hoisted(() => ({ value: false }))
vi.mock('../../../shared/useIsTouchDevice', () => ({ useIsTouchDevice: () => touch.value }))

// jsdom never matches :focus-visible. Model the browser's rule: the focused element matches
// unless the last input was a pointer press (a programmatic focus follows the last input).
let lastInput = 'keyboard'
const onPointer = () => {
  lastInput = 'pointer'
}
const onKey = () => {
  lastInput = 'keyboard'
}
const realMatches = Element.prototype.matches
beforeEach(() => {
  lastInput = 'keyboard'
  document.addEventListener('pointerdown', onPointer, true)
  document.addEventListener('mousedown', onPointer, true)
  document.addEventListener('keydown', onKey, true)
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (selector) {
    if (selector === ':focus-visible') {
      return this === document.activeElement && lastInput === 'keyboard'
    }
    return realMatches.call(this, selector)
  })
})
afterEach(() => {
  document.removeEventListener('pointerdown', onPointer, true)
  document.removeEventListener('mousedown', onPointer, true)
  document.removeEventListener('keydown', onKey, true)
  vi.restoreAllMocks()
})
import StudentGrid from '../StudentGrid'
import StudentModal from '../StudentModal'
import ClassHealthChip from '../ClassHealthChip'

// Tools opens on six plain actions; More tools unfolds the rest (sketch OK'd 17 Dec 2026).
async function openTools(user, scope = screen) {
  await user.click(scope.getByRole('button', { name: /^Tools/ }))
  const more = screen.queryByRole('button', { name: 'More tools' })
  if (more) await user.click(more)
}

vi.mock('../../../shared/CodeEditor', () => ({
  CodeEditor: ({ value }) => <textarea data-testid="code-editor" value={value ?? ''} readOnly />,
}))
vi.mock('../IframePreview', () => ({ default: () => <div data-testid="iframe-preview" /> }))
vi.mock('../OutputPanel', () => ({
  default: ({ output }) => <div data-testid="output-panel">{output}</div>,
}))
vi.mock('../ExplainerPanel', () => ({
  default: ({ content }) => <div data-testid="explainer-panel">{content}</div>,
}))
vi.mock('../../../shared/firebase', () => ({ db: {}, auth: {}, firestore: {} }))
vi.mock('../../../shared/TopicLibraryView', () => ({
  TopicLibraryDialog: () => <div data-testid="topic-library-dialog" />,
}))
vi.mock('../../../shared/markdown', () => ({
  MarkdownRenderer: ({ content }) => <div>{content}</div>,
}))

const LESSON = {
  type: 'python',
  tasks: [
    { id: 1, title: 'Make a score', check: { type: 'output_contains', value: 'Score' } },
    { id: 2, title: 'Add points in a loop' },
  ],
}
const SESSION = { state: 'active', currentTaskId: 1 }
const SUGGESTION = {
  badgeId: 'bug_hunter',
  studentId: 'b',
  taskId: 1,
  reason: 'Fixed an error without help',
  at: 1000,
}

const st = (id, name, extra = {}) => ({
  anonymousId: id,
  displayName: name,
  online: true,
  ...extra,
})
const rowOf = (name) =>
  screen.getAllByTestId('student-row').find((row) => row.dataset.studentName === name)

function gridProps(overrides = {}) {
  return {
    students: [st('b', 'Bea', { windowFocused: false }), st('c', 'Cal')],
    lesson: LESSON,
    lessonId: 'L1',
    session: SESSION,
    onRename: vi.fn(),
    onRemove: vi.fn(),
    onGoLive: vi.fn(),
    onStopLive: vi.fn(),
    collapsed: false,
    onToggle: vi.fn(),
    onThumbsUpStudent: vi.fn(),
    onNudgeStudent: vi.fn(),
    onDecideBadge: vi.fn(async () => ({ committed: true })),
    onRevokeBadge: vi.fn(),
    onSendHint: vi.fn(),
    onSendMessage: vi.fn(),
    onRequestFullscreenStudent: vi.fn(),
    badgeSuggestions: {
      suggestions: [SUGGESTION],
      pendingCountByStudent: { b: 1 },
      awardedCountByStudent: {},
    },
    ...overrides,
  }
}

describe('Tutor actions, one home each: the student row', () => {
  it('shows Nudge, Thumbs up and Open when the tutor tabs to an Away row, and they work', async () => {
    const user = userEvent.setup()
    const props = gridProps()
    render(<StudentGrid {...props} />)
    const row = rowOf('Bea')
    expect(within(row).queryByRole('button', { name: 'Nudge Bea' })).not.toBeInTheDocument()

    // Keyboard focus on the row, no mouse: the three icons appear.
    await act(() => within(row).getByTestId('row-main').focus())
    await act(() => within(row).getByRole('button', { name: 'Nudge Bea' }).focus())
    await user.keyboard('{Enter}')
    expect(props.onNudgeStudent).toHaveBeenCalledWith('b')
    await act(() => within(row).getByRole('button', { name: 'Send Bea a thumbs up' }).focus())
    await user.keyboard('{Enter}')
    expect(props.onThumbsUpStudent).toHaveBeenCalledWith('b')
    expect(within(row).getByRole('button', { name: 'Open Bea' })).toBeInTheDocument()
  })

  it('hides the icons again when keyboard focus leaves the row', async () => {
    render(<StudentGrid {...gridProps()} />)
    await act(() => within(rowOf('Bea')).getByTestId('row-main').focus())
    expect(within(rowOf('Bea')).getByRole('button', { name: 'Open Bea' })).toBeInTheDocument()
    await act(() => within(rowOf('Bea')).getByTestId('row-main').blur())
    expect(within(rowOf('Bea')).queryByRole('button', { name: 'Open Bea' })).toBeNull()
    expect(within(rowOf('Bea')).getByTestId('row-status')).toBeInTheDocument()
  })

  it('a mouse click that opens and closes the row does not leave the icons up', async () => {
    const user = userEvent.setup()
    render(<StudentGrid {...gridProps()} />)
    await user.click(within(rowOf('Bea')).getByTestId('row-main'))
    await user.click(within(rowOf('Bea')).getByTestId('row-main'))
    fireEvent.mouseLeave(rowOf('Bea'))
    expect(within(rowOf('Bea')).queryByTestId('row-icons')).toBeNull()
    expect(within(rowOf('Bea')).getByTestId('row-status')).toBeInTheDocument()
  })

  it('has no Nudge icon for a student who is not Away', () => {
    render(<StudentGrid {...gridProps()} />)
    fireEvent.mouseEnter(rowOf('Cal'))
    expect(within(rowOf('Cal')).getByRole('button', { name: 'Send Cal a thumbs up' })).toBeVisible()
    expect(within(rowOf('Cal')).queryByRole('button', { name: 'Nudge Cal' })).toBeNull()
  })

  it('has no Thumbs up or Nudge icon for an offline student, but keeps Open', () => {
    render(<StudentGrid {...gridProps({ students: [st('o', 'Oli', { online: false })] })} />)
    fireEvent.mouseEnter(rowOf('Oli'))
    expect(within(rowOf('Oli')).queryByRole('button', { name: 'Send Oli a thumbs up' })).toBeNull()
    expect(within(rowOf('Oli')).queryByRole('button', { name: 'Nudge Oli' })).toBeNull()
    expect(within(rowOf('Oli')).getByRole('button', { name: 'Open Oli' })).toBeVisible()
  })

  it('the opened row keeps the icons (reachable on touch) and drops its repeats', async () => {
    const user = userEvent.setup()
    render(<StudentGrid {...gridProps()} />)
    fireEvent.click(within(rowOf('Bea')).getByTestId('row-main'))
    fireEvent.mouseLeave(rowOf('Bea'))
    const row = rowOf('Bea')
    const open = within(row).getByTestId('row-open')
    // The icons stay without hover or focus while the row is open.
    expect(within(row).getByRole('button', { name: 'Nudge Bea' })).toBeInTheDocument()
    expect(within(row).getByRole('button', { name: 'Send Bea a thumbs up' })).toBeInTheDocument()
    expect(within(row).getByRole('button', { name: 'Open Bea' })).toBeInTheDocument()
    // No worded Thumbs up / Open in the opened row.
    expect(within(open).queryByRole('button', { name: /Thumbs up/ })).toBeNull()
    expect(within(open).queryByRole('button', { name: /^Open/ })).toBeNull()
    // More: no Nudge and no one-tap Award.
    await user.click(within(open).getByRole('button', { name: /More/ }))
    const fold = screen.getByTestId('row-more')
    expect(within(fold).queryByRole('button', { name: /Nudge/ })).toBeNull()
    expect(within(fold).queryByTestId('one-tap-award')).toBeNull()
  })

  it('the ⋯ menu keeps Award badge, Hint, Message and fullscreen, without the row repeats', async () => {
    const user = userEvent.setup()
    render(<StudentGrid {...gridProps()} />)
    await user.click(within(rowOf('Bea')).getByRole('button', { name: 'Actions for Bea' }))
    const menu = screen.getByRole('menu')
    const items = within(menu)
      .getAllByRole('menuitem')
      .map((item) => item.textContent)
    expect(items.some((t) => /Award badge/.test(t))).toBe(true)
    for (const label of ['Send hint', 'Message', 'Ask to go fullscreen', 'Rename student']) {
      expect(items.some((t) => t.includes(label))).toBe(true)
    }
    for (const gone of ['Thumbs up', 'Nudge', 'Open student']) {
      expect(items.some((t) => t.includes(gone))).toBe(false)
    }
    expect(within(menu).queryByText('Their screen')).toBeNull()
  })
})

describe('Tutor actions, one home each: the student pop-up', () => {
  function modalProps(overrides = {}) {
    return {
      student: st('b', 'Bea'),
      lesson: LESSON,
      session: SESSION,
      isLive: true,
      isLiveForAll: false,
      onGoLive: vi.fn(),
      onGoLiveForAll: vi.fn(),
      onStopLive: vi.fn(),
      onClose: vi.fn(),
      onNudge: vi.fn(),
      onThumbsUp: vi.fn(),
      onDecideBadge: vi.fn(async () => ({ committed: true })),
      onRevokeBadge: vi.fn(),
      onSendMessage: vi.fn(),
      onSendToTopic: vi.fn(),
      topics: [{ id: 't1', title: 'Loops' }],
      onSendVideoCallLink: vi.fn(),
      onRequestShareSnapshot: vi.fn(),
      onRequestFullscreen: vi.fn(),
      badgeSuggestions: [SUGGESTION],
      ...overrides,
    }
  }

  it('awards a different badge from the bar ▾ without awarding the suggested one', async () => {
    const user = userEvent.setup()
    const props = modalProps()
    render(<StudentModal {...props} />)
    const header = screen.getByTestId('student-modal-header')
    expect(within(header).getByTestId('one-tap-award')).toHaveTextContent('Award Bug Hunter')
    await user.click(
      within(header).getByRole('button', { name: 'Choose a different badge for Bea' })
    )
    expect(props.onDecideBadge).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: /Award badge · Bea/ })).toBeInTheDocument()
  })

  it('Tools loses the four repeats; each keeps its one home in the bar', async () => {
    const user = userEvent.setup()
    render(<StudentModal {...modalProps()} />)
    const header = screen.getByTestId('student-modal-header')
    // The bar homes.
    expect(within(header).getByRole('button', { name: 'Nudge Bea' })).toBeInTheDocument()
    expect(within(header).getByRole('button', { name: 'Send Bea a thumbs up' })).toBeVisible()
    expect(within(header).getByRole('button', { name: /Show to class/ })).toBeInTheDocument()

    await openTools(user, within(header))
    const tools = screen.getByTestId('student-modal-tools')
    expect(within(tools).queryByText('Encourage')).toBeNull()
    expect(within(tools).queryByRole('button', { name: /Nudge/ })).toBeNull()
    expect(within(tools).queryByRole('button', { name: /Take over every screen/ })).toBeNull()
    expect(within(tools).queryByRole('button', { name: /Send Topic/ })).toBeNull()
    expect(within(tools).queryByRole('button', { name: /Video Call Link/ })).toBeNull()
    expect(within(tools).queryByRole('button', { name: /different badge/ })).toBeNull()
    // Still in Tools: Share a copy and Ask to go fullscreen.
    expect(within(tools).getByRole('button', { name: /Share a copy/ })).toBeInTheDocument()
    expect(within(tools).getByRole('button', { name: /Ask to go fullscreen/ })).toBeInTheDocument()
  })

  it('Live ▾ holds only Take over every screen; Message ▾ holds Topic and Video call', async () => {
    const user = userEvent.setup()
    const props = modalProps()
    render(<StudentModal {...props} />)
    await user.click(screen.getByRole('button', { name: /^Live/ }))
    expect(screen.queryByRole('button', { name: /keep coding/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: /Take over every screen/ }))
    expect(props.onGoLiveForAll).toHaveBeenCalledWith()

    await user.click(screen.getByRole('button', { name: 'More ways to message' }))
    expect(screen.getByRole('button', { name: '📖 Send Topic' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '📹 Send Video Call Link' }))
    expect(props.onSendVideoCallLink).toHaveBeenCalledWith('b')
  })
})

// Review and browser-check findings (27 Nov 2026).
describe('Tutor actions, one home each: review fixes', () => {
  const focusIn = (el) => act(() => el.focus())

  it('the pop-up Message ▾ menu is not clipped by its button group', async () => {
    const user = userEvent.setup()
    render(<StudentModal {...modalPropsForFixes()} />)
    const header = screen.getByTestId('student-modal-header')
    await user.click(within(header).getByRole('button', { name: 'More ways to message' }))
    const topic = screen.getByRole('button', { name: '📖 Send Topic' })
    // No box between the menu item and the header may clip what overflows it.
    for (let el = topic.parentElement; el && el !== header; el = el.parentElement) {
      expect(el.style.overflow, el.outerHTML.slice(0, 80)).not.toBe('hidden')
    }
  })

  it('a ⋯ menu action chosen with the mouse does not leave the icons up', async () => {
    const user = userEvent.setup()
    const props = gridProps()
    render(<StudentGrid {...props} />)
    fireEvent.mouseEnter(rowOf('Bea'))
    await user.click(within(rowOf('Bea')).getByRole('button', { name: 'Actions for Bea' }))
    await user.click(screen.getByRole('menuitem', { name: /Ask to go fullscreen/ }))
    expect(props.onRequestFullscreenStudent).toHaveBeenCalledWith('b')
    expect(within(rowOf('Bea')).queryByTestId('row-icons')).toBeNull()
  })

  it('a ⋯ menu action chosen with the keyboard does not leave the icons up', async () => {
    const user = userEvent.setup()
    render(<StudentGrid {...gridProps()} />)
    await focusIn(within(rowOf('Bea')).getByRole('button', { name: 'Actions for Bea' }))
    await user.keyboard('{Enter}')
    await focusIn(screen.getByRole('menuitem', { name: /Ask to go fullscreen/ }))
    await user.keyboard('{Enter}')
    // The item is gone and focus with it: nothing in the row is focused now.
    expect(rowOf('Bea').contains(document.activeElement)).toBe(false)
    expect(within(rowOf('Bea')).queryByTestId('row-icons')).toBeNull()
  })

  it('rename with Enter or Escape puts focus back on the row', async () => {
    const user = userEvent.setup()
    const props = gridProps()
    render(<StudentGrid {...props} />)
    await user.click(within(rowOf('Bea')).getByRole('button', { name: 'Actions for Bea' }))
    await user.click(screen.getByRole('menuitem', { name: /Rename student/ }))
    await user.clear(screen.getByRole('textbox', { name: 'Rename Bea' }))
    await user.type(screen.getByRole('textbox', { name: 'Rename Bea' }), 'Beatrice{Enter}')
    expect(props.onRename).toHaveBeenCalledWith('b', 'Beatrice')
    expect(document.activeElement).toBe(within(rowOf('Bea')).getByTestId('row-main'))

    await user.click(within(rowOf('Bea')).getByRole('button', { name: 'Actions for Bea' }))
    await user.click(screen.getByRole('menuitem', { name: /Rename student/ }))
    await user.keyboard('{Escape}')
    expect(document.activeElement).toBe(within(rowOf('Bea')).getByTestId('row-main'))
    // Focus leaving the row takes the icons with it.
    await act(() => document.activeElement.blur())
    fireEvent.mouseLeave(rowOf('Bea'))
    expect(within(rowOf('Bea')).queryByTestId('row-icons')).toBeNull()
  })

  it('a focused 🔔 that goes (the student came back) hands focus to the row', async () => {
    const props = gridProps()
    const { rerender } = render(<StudentGrid {...props} />)
    await focusIn(within(rowOf('Bea')).getByTestId('row-main'))
    await focusIn(within(rowOf('Bea')).getByRole('button', { name: 'Nudge Bea' }))
    rerender(
      <StudentGrid
        {...props}
        students={[st('b', 'Bea', { windowFocused: true }), st('c', 'Cal')]}
      />
    )
    expect(within(rowOf('Bea')).queryByRole('button', { name: 'Nudge Bea' })).toBeNull()
    // Focus stays in the row (not dropped to the page), so Tab carries on from here.
    expect(document.activeElement).toBe(within(rowOf('Bea')).getByTestId('row-main'))
    // Leaving the row takes the icons with it.
    await act(() => document.activeElement.blur())
    expect(within(rowOf('Bea')).queryByTestId('row-icons')).toBeNull()
  })

  it('a mouse-clicked 👍 that goes on mouse leave does not pull focus back to the row', () => {
    render(<StudentGrid {...gridProps()} />)
    fireEvent.mouseEnter(rowOf('Bea'))
    const thumb = within(rowOf('Bea')).getByRole('button', { name: /thumbs up/i })
    // A mouse click's focus is not :focus-visible; jsdom cannot tell, so say so here.
    thumb.matches = () => false
    act(() => thumb.focus())
    fireEvent.click(thumb)
    fireEvent.mouseLeave(rowOf('Bea'))
    expect(rowOf('Bea').contains(document.activeElement)).toBe(false)
  })

  it('a mouse press released outside the row does not stop Tab showing the icons', async () => {
    render(<StudentGrid {...gridProps()} />)
    fireEvent.mouseDown(within(rowOf('Bea')).getByTestId('row-main'))
    fireEvent.mouseUp(document.body)
    fireEvent.keyDown(document.body, { key: 'Tab' })
    await focusIn(within(rowOf('Bea')).getByTestId('row-main'))
    expect(within(rowOf('Bea')).getByTestId('row-icons')).toBeInTheDocument()
  })

  it('an open or focused row still shows its status', async () => {
    render(<StudentGrid {...gridProps()} />)
    await focusIn(within(rowOf('Bea')).getByTestId('row-main'))
    expect(within(rowOf('Bea')).getByTestId('row-icons')).toBeInTheDocument()
    expect(within(rowOf('Bea')).getByTestId('row-status')).toHaveTextContent('Away')

    fireEvent.click(within(rowOf('Bea')).getByTestId('row-main'))
    expect(within(rowOf('Bea')).getByTestId('row-open')).toBeInTheDocument()
    expect(within(rowOf('Bea')).getByTestId('row-status')).toHaveTextContent('Away')
  })

  it('Enter on 👍 keeps focus on it', async () => {
    const user = userEvent.setup()
    const props = gridProps()
    render(<StudentGrid {...props} />)
    await focusIn(within(rowOf('Cal')).getByTestId('row-main'))
    const thumbs = within(rowOf('Cal')).getByRole('button', { name: 'Send Cal a thumbs up' })
    await focusIn(thumbs)
    await user.keyboard('{Enter}')
    expect(props.onThumbsUpStudent).toHaveBeenCalledWith('c')
    expect(thumbs).not.toBeDisabled()
    expect(thumbs).toHaveFocus()
    // A second press while it shows ✓ sends nothing more.
    await user.keyboard('{Enter}')
    expect(props.onThumbsUpStudent).toHaveBeenCalledTimes(1)
  })

  it('on a touch screen the opened row has full-size, labelled icons', async () => {
    touch.value = true
    try {
      render(<StudentGrid {...gridProps()} />)
      fireEvent.click(within(rowOf('Bea')).getByTestId('row-main'))
      const open = within(rowOf('Bea')).getByTestId('row-open')
      for (const label of ['Nudge Bea', 'Send Bea a thumbs up', 'Open Bea']) {
        const button = within(open).getByRole('button', { name: label })
        expect(button).toHaveStyle({ minWidth: '44px', minHeight: '44px' })
      }
      // Not repeated as small icons on the name line.
      expect(within(rowOf('Bea')).queryByTestId('row-icons')).toBeNull()
    } finally {
      touch.value = false
    }
  })
})

// Code-review findings (27 Nov 2026, second pass).
describe('Tutor actions, one home each: second review fixes', () => {
  const MIN = 60 * 1000

  it('in Select mode the ⋯ menu keeps Nudge, Thumbs up and Open, and they work', async () => {
    const user = userEvent.setup()
    const props = gridProps()
    render(<StudentGrid {...props} />)
    await user.click(screen.getByRole('button', { name: 'More class actions' }))
    await user.click(screen.getByRole('button', { name: '☑ Select' }))
    fireEvent.mouseEnter(rowOf('Bea'))
    // No row icons while selecting.
    expect(within(rowOf('Bea')).queryByTestId('row-icons')).toBeNull()

    const openMenu = () =>
      user.click(within(rowOf('Bea')).getByRole('button', { name: 'Actions for Bea' }))
    await openMenu()
    await user.click(screen.getByRole('menuitem', { name: /Nudge/ }))
    expect(props.onNudgeStudent).toHaveBeenCalledWith('b')
    await openMenu()
    await user.click(screen.getByRole('menuitem', { name: /Thumbs up/ }))
    expect(props.onThumbsUpStudent).toHaveBeenCalledWith('b')
    await openMenu()
    await user.click(screen.getByRole('menuitem', { name: /Open student/ }))
    expect(props.onGoLive).toHaveBeenCalledWith('b')
  })

  it('outside Select mode the ⋯ menu still has no Nudge, Thumbs up or Open', async () => {
    const user = userEvent.setup()
    render(<StudentGrid {...gridProps()} />)
    await user.click(within(rowOf('Bea')).getByRole('button', { name: 'Actions for Bea' }))
    const menu = screen.getByRole('menu')
    expect(
      within(menu).queryByRole('menuitem', { name: /Nudge|Thumbs up|Open student/ })
    ).toBeNull()
  })

  it('the opened line does not repeat a run: "tried 1m" without "ran 1m ago"', () => {
    const students = [st('c', 'Cal', { lastRunAt: Date.now() - 1.5 * MIN })]
    render(<StudentGrid {...gridProps({ students })} />)
    fireEvent.click(within(rowOf('Cal')).getByTestId('row-main'))
    const where = within(rowOf('Cal')).getByTestId('row-where')
    expect(where).toHaveTextContent('Task 1 of 2')
    expect(where).toHaveTextContent('tried 1m')
    expect(where.textContent).not.toMatch(/ran/)
  })

  it('on a touch screen the opened line does not repeat the name line status', () => {
    touch.value = true
    try {
      const students = [st('c', 'Cal', { lastRunAt: Date.now() - 1.5 * MIN })]
      render(<StudentGrid {...gridProps({ students })} />)
      fireEvent.click(within(rowOf('Cal')).getByTestId('row-main'))
      const where = within(rowOf('Cal')).getByTestId('row-where')
      expect(where).toHaveTextContent('Task 1 of 2')
      expect(where.textContent).not.toMatch(/ran/)
    } finally {
      touch.value = false
    }
  })

  it('the opened line does not say "typing now" after the typing dots', () => {
    const props = gridProps({ students: [st('c', 'Cal', { lastActivityAt: 1 })] })
    const { rerender } = render(<StudentGrid {...props} />)
    fireEvent.click(within(rowOf('Cal')).getByTestId('row-main'))
    rerender(<StudentGrid {...props} students={[st('c', 'Cal', { lastActivityAt: 2 })]} />)
    const where = within(rowOf('Cal')).getByTestId('row-where')
    expect(within(where).getByRole('img', { name: 'Typing now' })).toBeInTheDocument()
    expect(where.textContent).not.toMatch(/typing now/i)
  })

  it('the opened row draws no empty status line', () => {
    const students = [st('c', 'Cal')]
    // Not on a task in the lesson, never run, no activity: nothing to say.
    render(<StudentGrid {...gridProps({ students, session: { ...SESSION, currentTaskId: 99 } })} />)
    fireEvent.click(within(rowOf('Cal')).getByTestId('row-main'))
    expect(within(rowOf('Cal')).getByTestId('row-open')).toBeInTheDocument()
    expect(within(rowOf('Cal')).queryByTestId('row-where')).toBeNull()
  })

  it('on a touch screen, emulated hover on a closed row shows no small icons', () => {
    touch.value = true
    try {
      render(<StudentGrid {...gridProps()} />)
      fireEvent.pointerDown(rowOf('Bea'), { pointerType: 'touch' })
      fireEvent.mouseEnter(rowOf('Bea'))
      expect(within(rowOf('Bea')).queryByTestId('row-icons')).toBeNull()
      // A mouse on the same touch-capable screen still gets them.
      fireEvent.pointerDown(rowOf('Bea'), { pointerType: 'mouse' })
      fireEvent.mouseEnter(rowOf('Bea'))
      expect(within(rowOf('Bea')).getByTestId('row-icons')).toBeInTheDocument()
      fireEvent.mouseLeave(rowOf('Bea'))
      fireEvent.pointerDown(rowOf('Bea'), { pointerType: 'touch' })
      // Tapped open, then tapped closed, with the emulated hover still on it.
      fireEvent.click(within(rowOf('Bea')).getByTestId('row-main'))
      fireEvent.click(within(rowOf('Bea')).getByTestId('row-main'))
      fireEvent.mouseEnter(rowOf('Bea'))
      expect(within(rowOf('Bea')).queryByTestId('row-open')).toBeNull()
      expect(within(rowOf('Bea')).queryByTestId('row-icons')).toBeNull()
    } finally {
      touch.value = false
    }
  })

  it('closing the ⋯ menu with Escape does not leave the row looking hovered', async () => {
    const user = userEvent.setup()
    render(<StudentGrid {...gridProps()} />)
    fireEvent.mouseEnter(rowOf('Bea'))
    await user.click(within(rowOf('Bea')).getByRole('button', { name: 'Actions for Bea' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(within(rowOf('Bea')).queryByTestId('row-icons')).toBeNull()
    // The pointer moving over the row again brings hover back.
    fireEvent.mouseMove(rowOf('Bea'))
    expect(within(rowOf('Bea')).getByTestId('row-icons')).toBeInTheDocument()
  })
})

function modalPropsForFixes() {
  return {
    student: st('b', 'Bea'),
    lesson: LESSON,
    session: SESSION,
    isLive: true,
    isLiveForAll: false,
    onGoLive: vi.fn(),
    onGoLiveForAll: vi.fn(),
    onStopLive: vi.fn(),
    onClose: vi.fn(),
    onSendMessage: vi.fn(),
    onSendToTopic: vi.fn(),
    topics: [{ id: 't1', title: 'Loops' }],
    onSendVideoCallLink: vi.fn(),
  }
}

describe('Tutor actions, one home each: Class health', () => {
  it('keeps Open and drops Nudge', () => {
    const onOpenStudent = vi.fn()
    render(
      <ClassHealthChip
        students={[st('d', 'Dev'), st('e', 'Eve', { health: 'python_stuck' })]}
        appVersion="1.0.0"
        onOpenStudent={onOpenStudent}
        onNudgeStudent={vi.fn()}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: /class health/i }))
    const panel = screen.getByRole('dialog', { name: /class health/i })
    expect(within(panel).queryByRole('button', { name: 'Nudge' })).toBeNull()
    fireEvent.click(within(panel).getByRole('button', { name: "Open Eve's screen" }))
    expect(onOpenStudent).toHaveBeenCalledWith('e')
  })
})
