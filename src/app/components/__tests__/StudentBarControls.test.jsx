import React from 'react'
import fs from 'node:fs'
import path from 'node:path'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import StudentBarControls from '../StudentBarControls'

// The slim phone student bar (sketch, Ryan OK 3 Dec 2026 "Yes slim phone"): always two rows. The
// second is Back, N of M, Next, the countdown, Help and a ⋯ More menu holding everything else.

let width = 390
vi.mock('../../../shared/useIsMobile', () => ({ useIsMobile: (bp = 640) => width < bp }))
beforeEach(() => {
  width = 390
})

const tasks = [1, 2, 3, 4, 5, 6].map((id) => ({ id, title: `Task ${id}` }))
const btn = (name) => <button type="button">{name}</button>

function busyLive(overrides = {}) {
  const props = {
    countdown: <span data-testid="countdown">⏱ 4:59</span>,
    sounds: <button type="button" aria-pressed="false" aria-label="Mute sounds" />,
    moments: <button type="button" aria-expanded="false" aria-label="Coding moments" />,
    help: btn('✋ Help'),
    share: { pending: false, onShare: vi.fn(), onCancel: vi.fn() },
    notToday: { optedOut: false, onToggle: vi.fn() },
    sharedWork: btn('📤 Shared work (1)'),
    dots: <div data-testid="task-circles" />,
    download: btn('Download code'),
    live: { tasks, currentTaskId: 3, viewingTaskId: null, onView: vi.fn() },
    name: 'Ada',
    news: 1,
    ...overrides,
  }
  return { props, view: render(<StudentBarControls {...props} />) }
}

const more = () => screen.getByRole('button', { name: 'More' })
const row = () => more().closest('[data-student-bar]')
const rowButtons = () =>
  [...row().querySelectorAll('button')]
    .filter((b) => !b.closest('.ui-popover'))
    .map((b) => b.getAttribute('aria-label') || b.textContent)

describe('the slim phone student bar', () => {
  it('second row: Back, N of M, Next, countdown, Help and More; the rest waits in More', () => {
    busyLive()
    expect(rowButtons()).toEqual(['Previous', 'Next', '✋ Help', 'More'])
    expect(row()).toHaveTextContent('3 of 6')
    expect(screen.getByTestId('countdown')).toBeVisible()
    expect(screen.queryByTestId('task-circles')).not.toBeInTheDocument()
    for (const hidden of [
      'Share with class',
      '🙈 Not today',
      'Download code',
      '📤 Shared work (1)',
    ]) {
      expect(screen.queryByRole('button', { name: hidden })).not.toBeInTheDocument()
    }
    expect(screen.queryByText('👤 Ada')).not.toBeVisible()

    fireEvent.click(more())
    const menu = screen.getByRole('group', { name: 'More' })
    expect(
      within(menu)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label') || b.textContent)
    ).toEqual([
      'Share with class',
      '🙈 Not today',
      '📤 Shared work (1)',
      'Download code',
      'Mute sounds',
      'Coding moments',
    ])
    expect(within(menu).getByText('👤 Ada')).toBeVisible()
  })

  it('live Back and Next look at earlier tasks and come back to the class task', () => {
    const { props, view } = busyLive()
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }))
    expect(props.live.onView).toHaveBeenCalledWith(2)
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    view.rerender(<StudentBarControls {...props} live={{ ...props.live, viewingTaskId: 2 }} />)
    expect(row()).toHaveTextContent('2 of 6')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(props.live.onView).toHaveBeenLastCalledWith(null)
  })

  it('More shows a dot for new shared work or a share problem, gone once looked at', () => {
    const { props, view } = busyLive()
    const dot = () => within(more()).queryByTestId('dropdown-indicator')
    expect(dot()).toBeNull()
    view.rerender(<StudentBarControls {...props} news={2} />)
    expect(dot()).not.toBeNull()
    fireEvent.click(more())
    fireEvent.click(more())
    expect(dot()).toBeNull()
    view.rerender(<StudentBarControls {...props} news={2} shareError="Could not share" />)
    expect(dot()).not.toBeNull()
  })

  it('Share and Not today keep working from More; Escape and a tap outside close it', () => {
    const { props, view } = busyLive()
    fireEvent.click(more())
    fireEvent.click(screen.getByRole('button', { name: '🙈 Not today' }))
    expect(props.notToday.onToggle).toHaveBeenCalled()
    view.rerender(
      <StudentBarControls {...props} notToday={{ ...props.notToday, optedOut: true }} />
    )
    expect(screen.getByRole('button', { name: '🙈 Not today ✓' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Share with class' }))
    expect(props.share.onShare).toHaveBeenCalled()
    expect(screen.queryByRole('group', { name: 'More' })).not.toBeInTheDocument()

    fireEvent.click(more())
    fireEvent.keyDown(screen.getByRole('button', { name: 'Download code' }), { key: 'Escape' })
    expect(screen.queryByRole('group', { name: 'More' })).not.toBeInTheDocument()
    fireEvent.click(more())
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole('group', { name: 'More' })).not.toBeInTheDocument()
  })

  it('the coding moments card docks into More on a phone', () => {
    busyLive()
    expect(document.querySelector('[data-badge-dock]')).toContainElement(more())
  })

  it('a tablet or PC keeps one row in the old order, with no More', () => {
    width = 1024
    busyLive({ nav: btn('Next task') })
    expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument()
    const names = [...document.querySelectorAll('button')].map(
      (b) => b.getAttribute('aria-label') || b.textContent
    )
    expect(names).toEqual([
      'Mute sounds',
      'Coding moments',
      '✋ Help',
      'Share with class',
      '🙈 Not today',
      '📤 Shared work (1)',
      'Download code',
      'Next task',
    ])
    expect(screen.getByTestId('task-circles')).toBeInTheDocument()
  })

  it('the timing run bar (admin preview) stays out of More, so it shows while More is closed', () => {
    busyLive({ timing: <div data-testid="timing-run-bar">⏱ Start timing run</div> })
    expect(screen.getByTestId('timing-run-bar')).toBeVisible()
    expect(screen.getByTestId('timing-run-bar').closest('.phone-more')).toBeNull()
  })

  it('live Next, waiting on the class, says so rather than asking for a pass', () => {
    busyLive()
    expect(screen.getByRole('button', { name: 'Next' })).toHaveAttribute(
      'title',
      "You're on the class's task"
    )
  })

  it('More styles only its own rows, never the buttons in a list or pop-up they open', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../../../index.css'), 'utf8')
    expect(css).not.toMatch(/\.phone-more button/)
  })
})
