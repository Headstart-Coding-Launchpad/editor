// Tutor UI fixes (sketches OK'd 17 Dec 2026). The fun moment: a child asks for help and the
// biggest thing in the Students column is a "Help Ava" button that opens her screen; "I'm on it"
// keeps her card in place saying "You're helping". After a hint, thumbs up or nudge the tutor sees
// a toast and a small marker under that child's row. All of it is this tutor's screen only.
import React from 'react'
import { render, screen, fireEvent, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, afterEach } from 'vitest'
import StudentGrid from '../StudentGrid'

vi.mock('../../../shared/TopicLibraryView', () => ({
  TopicLibraryDialog: () => <div data-testid="topic-library" />,
}))
vi.mock('../StudentModal', () => ({
  default: ({ student }) => (
    <div data-testid="student-modal">
      <span data-testid="modal-name">{student.displayName}</span>
    </div>
  ),
}))

const LESSON = { type: 'python', tasks: [{ id: 1, title: 'Task 1' }] }
const st = (id, name, extra = {}) => ({
  anonymousId: id,
  displayName: name,
  online: true,
  ...extra,
})
const mkProps = (overrides = {}) => ({
  students: [],
  lesson: LESSON,
  lessonId: 'L1',
  session: { state: 'active', currentTaskId: 1 },
  onGoLive: vi.fn(),
  onStopLive: vi.fn(),
  collapsed: false,
  onToggle: vi.fn(),
  ...overrides,
})
const rowOf = (name) =>
  screen.getAllByTestId('student-row').find((row) => row.dataset.studentName === name)
const rowNames = () => screen.getAllByTestId('student-row').map((row) => row.dataset.studentName)

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the help card: the child who needs help is the biggest thing in the column', () => {
  it('opens her screen from a big Help button, and I’m on it keeps her card in place', async () => {
    const user = userEvent.setup()
    const students = [st('b', 'Ben'), st('a', 'Ava', { needsHelp: true }), st('c', 'Cara')]
    const props = mkProps({ students })
    render(<StudentGrid {...props} />)

    expect(rowNames()[0]).toBe('Ava')
    const card = rowOf('Ava')
    expect(card).toHaveTextContent(/Ava.*Needs help/)
    await user.click(within(card).getByRole('button', { name: 'Help Ava' }))
    expect(props.onGoLive).toHaveBeenCalledWith('a')
    expect(screen.getByTestId('modal-name')).toHaveTextContent('Ava')

    await user.click(within(rowOf('Ava')).getByRole('button', { name: /I.m on it/ }))
    // Stays put at the top, now saying who is helping, with a shortcut to her screen.
    expect(rowNames()[0]).toBe('Ava')
    expect(rowOf('Ava')).toHaveTextContent("You're helping")
    expect(within(rowOf('Ava')).queryByRole('button', { name: 'Help Ava' })).toBeNull()
    await user.click(within(rowOf('Ava')).getByRole('button', { name: 'Open Ava' }))
    expect(props.onGoLive).toHaveBeenCalledTimes(2)
  })

  it('keeps Help, I’m on it and Open clicks inside the card, like the row’s other buttons', async () => {
    const user = userEvent.setup()
    const outside = vi.fn()
    render(
      <div onClick={outside}>
        <StudentGrid {...mkProps({ students: [st('a', 'Ava', { needsHelp: true })] })} />
      </div>
    )
    await user.click(within(rowOf('Ava')).getByRole('button', { name: 'Help Ava' }))
    await user.click(within(rowOf('Ava')).getByRole('button', { name: /I.m on it/ }))
    await user.click(within(rowOf('Ava')).getByRole('button', { name: 'Open Ava' }))
    expect(outside).not.toHaveBeenCalled()
  })
})

describe('after a hint, thumbs up or nudge: a toast and a row marker', () => {
  it('says Thumbs up sent to Ben, and marks his row until he runs again', async () => {
    const onThumbsUpStudent = vi.fn()
    const props = mkProps({ students: [st('b', 'Ben', { lastRunAt: 1 })], onThumbsUpStudent })
    const { rerender } = render(<StudentGrid {...props} />)
    fireEvent.mouseEnter(rowOf('Ben'))
    fireEvent.click(within(rowOf('Ben')).getByRole('button', { name: 'Send Ben a thumbs up' }))
    expect(onThumbsUpStudent).toHaveBeenCalledWith('b')
    expect(await screen.findByRole('status', { name: 'Sent' })).toHaveTextContent(
      'Thumbs up sent to Ben'
    )
    expect(within(rowOf('Ben')).getByTestId('row-sent')).toHaveTextContent(
      'Thumbs up sent · just now'
    )
    // He reacts (runs his code again): the marker goes.
    rerender(<StudentGrid {...props} students={[st('b', 'Ben', { lastRunAt: 2 })]} />)
    expect(within(rowOf('Ben')).queryByTestId('row-sent')).toBeNull()
  })

  it('says Nudge sent to Dev, and clears the marker once Dev is back on the tab', async () => {
    const onNudgeStudent = vi.fn()
    const away = st('d', 'Dev', { windowFocused: false })
    const props = mkProps({ students: [away], onNudgeStudent })
    const { rerender } = render(<StudentGrid {...props} />)
    fireEvent.mouseEnter(rowOf('Dev'))
    fireEvent.click(within(rowOf('Dev')).getByRole('button', { name: 'Nudge Dev' }))
    expect(await screen.findByRole('status', { name: 'Sent' })).toHaveTextContent(
      'Nudge sent to Dev'
    )
    expect(within(rowOf('Dev')).getByTestId('row-sent')).toHaveTextContent('Nudge sent')
    rerender(<StudentGrid {...props} students={[{ ...away, windowFocused: true }]} />)
    expect(within(rowOf('Dev')).queryByTestId('row-sent')).toBeNull()
  })

  it('shows no toast or marker when the send says it did not go (false or { ok: false })', async () => {
    const onThumbsUpStudent = vi.fn(() => false)
    const onNudgeStudent = vi.fn(() => Promise.resolve({ ok: false }))
    const ben = st('b', 'Ben', { windowFocused: false })
    render(<StudentGrid {...mkProps({ students: [ben], onThumbsUpStudent, onNudgeStudent })} />)
    fireEvent.mouseEnter(rowOf('Ben'))
    fireEvent.click(within(rowOf('Ben')).getByRole('button', { name: 'Send Ben a thumbs up' }))
    fireEvent.click(within(rowOf('Ben')).getByRole('button', { name: 'Nudge Ben' }))
    expect(onThumbsUpStudent).toHaveBeenCalledWith('b')
    expect(onNudgeStudent).toHaveBeenCalledWith('b')
    await act(async () => {})
    expect(screen.queryByRole('status', { name: 'Sent' })).toBeNull()
    expect(within(rowOf('Ben')).queryByTestId('row-sent')).toBeNull()
  })

  it('says Hint sent to Cara after the row menu’s Send hint, and the toast goes after 3 s', async () => {
    const user = userEvent.setup()
    const onSendHint = vi.fn()
    render(<StudentGrid {...mkProps({ students: [st('c', 'Cara')], onSendHint })} />)
    await user.click(within(rowOf('Cara')).getByRole('button', { name: 'Actions for Cara' }))
    await user.click(screen.getByRole('menuitem', { name: /Send hint/ }))
    await user.type(screen.getByRole('textbox'), 'Look at line 3')
    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Send hint' }))
    expect(onSendHint).toHaveBeenCalledWith('c', 'Look at line 3', 1)
    await act(async () => {})
    expect(screen.getByRole('status', { name: 'Sent' })).toHaveTextContent('Hint sent to Cara')
    expect(within(rowOf('Cara')).getByTestId('row-sent')).toHaveTextContent('Hint sent')
    act(() => vi.advanceTimersByTime(3100))
    expect(screen.queryByRole('status', { name: 'Sent' })).toBeNull()
  })
})
