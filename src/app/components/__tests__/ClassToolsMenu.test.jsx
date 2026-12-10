import React from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TeacherSessionControls from '../TeacherSessionControls'
import TaskRatingPanel from '../../views/teacher/TaskRatingPanel'

// The tutor bar's Class tools menu (logo F sketch, Ryan OK 3 Dec 2026): Countdown, Rate, Poll and
// the video call share one button, so the full logo and a long lesson title fit at 1366.

const NOW = 3_000_000
const running = (ms) => ({ startedAt: NOW, endsAt: NOW + ms, durationMs: ms })

beforeEach(() => window.localStorage.setItem('headstart_extra_class_tools', '1'))
afterEach(() => {
  window.localStorage.removeItem('headstart_extra_class_tools')
  vi.useRealTimers()
})

function renderBar(session = { state: 'active' }, overrides = {}) {
  const props = {
    session,
    onOpenPresentationWindow: vi.fn(),
    onOpenReports: vi.fn(),
    onOpenEditLesson: vi.fn(),
    onStartSession: vi.fn(),
    onEndSession: vi.fn(),
    onRestartSession: vi.fn(),
    onStartClassCountdown: vi.fn(() => Promise.resolve()),
    onAddClassCountdownTime: vi.fn(() => Promise.resolve()),
    onClearClassCountdown: vi.fn(() => Promise.resolve()),
    onLaunchPoll: vi.fn(() => Promise.resolve()),
    onClosePoll: vi.fn(),
    onSetPollShowResults: vi.fn(),
    onDismissPoll: vi.fn(),
    onUpdateVideoCallLink: vi.fn(() => Promise.resolve()),
    onBroadcastVideoCallLink: vi.fn(() => Promise.resolve()),
    onOpenStudent: vi.fn(),
    rateControl: (
      <TaskRatingPanel
        taskId={1}
        taskTitle="Task One"
        existingRating={session.rating ?? null}
        onSave={vi.fn(() => Promise.resolve())}
      />
    ),
    goLiveControl: <button type="button">■ Stop live</button>,
    ...overrides,
  }
  const view = render(<TeacherSessionControls {...props} />)
  return { props, view }
}

const classTools = () => screen.getByRole('button', { name: /Class tools/ })
const pick = (name) => {
  fireEvent.click(classTools())
  fireEvent.click(screen.getByRole('button', { name }))
}

describe('Class tools menu', () => {
  it('starts a countdown from Class tools and the button then shows the time left', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(NOW)
    const { props, view } = renderBar()
    pick(/Countdown/)
    fireEvent.click(screen.getByRole('button', { name: '5 min' }))
    await waitFor(() => expect(props.onStartClassCountdown).toHaveBeenCalledWith(5 * 60_000))
    view.rerender(
      <TeacherSessionControls
        {...props}
        session={{ state: 'active', classCountdown: running(5 * 60_000) }}
      />
    )
    expect(classTools()).toHaveTextContent('⏱5:00')
    act(() => vi.advanceTimersByTime(8000))
    expect(classTools()).toHaveTextContent('⏱4:52')
  })

  it('keeps Class health, Present, Class tools, Stop live, End Session and More on the bar', () => {
    renderBar({ state: 'active', students: { a: { displayName: 'Ada', lastSeen: NOW } } })
    const row = screen.getByTestId('teacher-top-row')
    const names = Array.from(row.querySelectorAll('button')).map((b) => b.textContent.trim())
    expect(names).toEqual([
      'Class health',
      '▶ Present',
      '🧰 Class tools ▾',
      '■ Stop live',
      'End Session',
      'More ▾',
    ])
    for (const gone of [/Countdown/, /Rate/, /Poll/, /Video Call/]) {
      expect(screen.queryByRole('button', { name: gone })).not.toBeInTheDocument()
    }
  })

  it('lists Countdown, Rate, Poll and Add Video Call; Poll only with extra class tools on', () => {
    const { view } = renderBar()
    fireEvent.click(classTools())
    const menu = screen.getByRole('button', { name: '⏱ Countdown' }).parentElement
    expect(
      within(menu)
        .getAllByRole('button')
        .map((b) => b.textContent)
    ).toEqual(['⏱ Countdown', '⭐ Rate', '📊 Poll', '📹 Add Video Call'])
    view.unmount()
    window.localStorage.removeItem('headstart_extra_class_tools')
    renderBar()
    fireEvent.click(classTools())
    expect(screen.queryByRole('button', { name: /Poll/ })).not.toBeInTheDocument()
  })

  it('shows a running countdown, an open poll, the rating and a saved call on the button', () => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    renderBar({
      state: 'active',
      classCountdown: running(125_000),
      activePollId: 'p1',
      polls: { p1: { question: 'Next?', options: ['A', 'B'], status: 'open', createdAt: 1 } },
      students: { s1: { displayName: 'Ada' }, s2: { displayName: 'Ben' } },
      videoCallLink: 'https://example.com/call',
      rating: { rating: 4 },
    })
    expect(classTools()).toHaveTextContent('⏱2:05')
    expect(classTools()).toHaveTextContent('📊0/2')
    expect(classTools()).toHaveTextContent('⭐4')
    expect(classTools()).toHaveTextContent('📹')
    fireEvent.click(classTools())
    expect(screen.getByRole('button', { name: /⏱ Countdown 2:05/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '⭐ Rate (4/5)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '📊 Poll (0/2)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '📹 Video Call' })).toBeInTheDocument()
  })

  it('opens each tool under the button; Escape closes it and gives focus back', () => {
    renderBar()
    pick('📹 Add Video Call')
    expect(screen.queryByRole('button', { name: '⏱ Countdown' })).not.toBeInTheDocument()
    const input = screen.getByPlaceholderText('https://zoom.us/j/…')
    expect(input).toHaveFocus()
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.queryByPlaceholderText('https://zoom.us/j/…')).not.toBeInTheDocument()
    expect(classTools()).toHaveFocus()

    pick('⭐ Rate')
    const dialog = screen.getByRole('dialog', { name: /Rate this task/ })
    fireEvent.keyDown(within(dialog).getAllByRole('button')[0], { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(classTools()).toHaveFocus()
  })

  it('opening Rate leaves the focus inside the Rate popover', () => {
    renderBar()
    pick('⭐ Rate')
    const dialog = screen.getByRole('dialog', { name: /Rate this task/ })
    expect(dialog).toContainElement(document.activeElement)
    fireEvent.keyDown(document.activeElement, { key: 'Escape' })
    pick('⭐ Rate')
    expect(screen.getByRole('dialog', { name: /Rate this task/ })).toContainElement(
      document.activeElement
    )
  })

  it('closes the menu and an open tool on a click outside', () => {
    renderBar()
    fireEvent.click(classTools())
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole('button', { name: '⏱ Countdown' })).not.toBeInTheDocument()
    pick('📊 Poll')
    expect(screen.getByRole('group', { name: 'Class poll' })).toBeInTheDocument()
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole('group', { name: 'Class poll' })).not.toBeInTheDocument()
  })

  it('closes the menu with Escape', () => {
    renderBar()
    fireEvent.click(classTools())
    fireEvent.keyDown(screen.getByRole('button', { name: '⏱ Countdown' }), { key: 'Escape' })
    expect(screen.queryByRole('button', { name: '⏱ Countdown' })).not.toBeInTheDocument()
  })

  it('Escape closes an open tool even after the focus has left it', () => {
    renderBar()
    pick(/Countdown/)
    screen.getByRole('button', { name: 'End Session' }).focus()
    fireEvent.keyDown(document.activeElement, { key: 'Escape' })
    expect(screen.queryByRole('group', { name: 'Class countdown' })).not.toBeInTheDocument()
  })

  it('a slow save does not close a tool opened since', async () => {
    let finish
    const { props } = renderBar()
    props.onStartClassCountdown.mockImplementation(() => new Promise((r) => (finish = r)))
    pick(/Countdown/)
    fireEvent.click(screen.getByRole('button', { name: '5 min' }))
    pick('📊 Poll')
    const poll = screen.getByRole('group', { name: 'Class poll' })
    const field = document.activeElement
    await act(async () => finish())
    expect(screen.getByRole('group', { name: 'Class poll' })).toBe(poll)
    expect(document.activeElement).toBe(field)
  })

  it('an opened tool focuses its popover, not +1 min or the results checkbox', () => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    renderBar({
      state: 'active',
      classCountdown: running(125_000),
      activePollId: 'p1',
      polls: { p1: { question: 'Next?', options: ['A', 'B'], status: 'open', createdAt: 1 } },
    })
    pick(/⏱ Countdown/)
    expect(screen.getByRole('button', { name: '+1 min' })).not.toHaveFocus()
    expect(document.activeElement).toContainElement(
      screen.getByRole('group', { name: 'Class countdown' })
    )
    fireEvent.keyDown(document.activeElement, { key: 'Escape' })
    pick(/📊 Poll/)
    expect(document.activeElement).not.toHaveAttribute('type', 'checkbox')
    expect(document.activeElement).toContainElement(
      screen.getByRole('group', { name: 'Class poll' })
    )
  })

  it('has no Class tools before the session starts and no video call handler', () => {
    renderBar({ state: 'waiting' }, { rateControl: null, onUpdateVideoCallLink: undefined })
    expect(screen.queryByRole('button', { name: /Class tools/ })).not.toBeInTheDocument()
  })
})
