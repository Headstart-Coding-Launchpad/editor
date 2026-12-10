import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import TeacherSessionControls from '../TeacherSessionControls'

// Simulate a wide desktop viewport so secondary buttons render directly
// rather than being collapsed into the Menu dropdown (threshold: 1300px).
beforeEach(() => {
  window.localStorage.removeItem('headstart_extra_class_tools')
  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1400 })
})

function renderControls(overrides = {}) {
  const props = {
    session: { state: 'active', isPaused: false },
    onOpenPresentationWindow: vi.fn(),
    onOpenReports: vi.fn(),
    onOpenEditLesson: vi.fn(),
    onStartSession: vi.fn(),
    onEndSession: vi.fn(),
    onRestartSession: vi.fn(),
    onReturnToAdmin: vi.fn(),
    onReportProblem: vi.fn(),
    ...overrides,
  }
  render(<TeacherSessionControls {...props} />)
  return props
}

// Reports, Report a problem, Account, Peer help, Edit Lesson, Admin and Go Live sit in More.
function openMore() {
  fireEvent.click(screen.getByRole('button', { name: /^More/ }))
}

// Countdown, Rate, Poll and the video call sit in Class tools (ClassToolsMenu).
function openClassTools() {
  fireEvent.click(screen.getByRole('button', { name: /Class tools/ }))
}
function openVideoCall(name) {
  openClassTools()
  fireEvent.click(screen.getByRole('button', { name }))
}

describe('TeacherSessionControls', () => {
  it('keeps one calm row: Present, Class tools, End Session, More', () => {
    renderControls({
      onStartClassCountdown: vi.fn(),
      onAddClassCountdownTime: vi.fn(),
      onClearClassCountdown: vi.fn(),
      onUpdateVideoCallLink: vi.fn(),
      peerHelpMenu: <button type="button">Peer help</button>,
      onGoLive: vi.fn(),
    })
    const row = screen.getByTestId('teacher-top-row')
    const names = Array.from(row.querySelectorAll('button')).map(
      (button) => button.getAttribute('aria-label') ?? button.textContent.trim()
    )
    expect(names).toEqual([
      'Open the presentation window',
      '🧰 Class tools ▾',
      'End Session',
      'More ▾',
    ])
    expect(screen.queryByRole('button', { name: /Go Live/ })).not.toBeInTheDocument()
  })

  it('puts Reports, Report a problem, Account, Peer help, Admin and Go Live in More', () => {
    const props = renderControls({
      peerHelpMenu: <button type="button">🤝 Peer help</button>,
      onGoLive: vi.fn(),
    })
    expect(screen.queryByRole('button', { name: 'Reports' })).not.toBeInTheDocument()
    openMore()
    expect(screen.getByText('Session: active')).toBeInTheDocument()
    for (const name of ['Reports', 'Report a problem', 'Account', '🤝 Peer help', 'Admin']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    }
    fireEvent.click(screen.getByRole('button', { name: '📡 Go Live' }))
    expect(props.onGoLive).toHaveBeenCalledOnce()
  })

  it('Present opens the presentation window', () => {
    const props = renderControls()
    fireEvent.click(screen.getByRole('button', { name: 'Open the presentation window' }))
    expect(props.onOpenPresentationWindow).toHaveBeenCalledOnce()
  })

  it('shows the Stop live control in the row only while the tutor is live', () => {
    renderControls({ goLiveControl: <button type="button">■ Stop live</button> })
    expect(screen.getByTestId('teacher-top-row')).toContainElement(
      screen.getByRole('button', { name: '■ Stop live' })
    )
  })

  it('shows an always-visible control to turn off the class live-code pin', () => {
    const onUnpinLiveReference = vi.fn()
    renderControls({
      session: { state: 'active', teacherLiveReferenceVisibleToAll: 1000 },
      onUnpinLiveReference,
    })
    fireEvent.click(screen.getByRole('button', { name: /Live code kept on for class: turn off/ }))
    expect(onUnpinLiveReference).toHaveBeenCalledWith(false)
  })

  it('hides the live-code unpin control when nothing is pinned for the class', () => {
    renderControls({ onUnpinLiveReference: vi.fn() })
    expect(screen.queryByRole('button', { name: /Live code kept on/ })).not.toBeInTheDocument()
  })

  it('delegates return to admin', () => {
    const props = renderControls()
    openMore()
    fireEvent.click(screen.getByRole('button', { name: 'Admin' }))
    expect(props.onReturnToAdmin).toHaveBeenCalledOnce()
  })

  it('has no Admin button for a teacher account (no handler)', () => {
    renderControls({ onReturnToAdmin: null })
    expect(screen.queryByRole('button', { name: 'Admin' })).not.toBeInTheDocument()
  })

  it('shows waiting-session Start Session button', () => {
    const props = renderControls({ session: { state: 'waiting' } })

    fireEvent.click(screen.getByRole('button', { name: 'Start Session' }))

    expect(props.onStartSession).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: 'End Session' })).not.toBeInTheDocument()
  })

  it('shows the active-session End Session button and no in-lesson Feedback button', () => {
    const props = renderControls({ session: { state: 'active' } })

    expect(screen.queryByRole('button', { name: 'Feedback' })).not.toBeInTheDocument()
    openMore()
    fireEvent.click(screen.getByRole('button', { name: 'Report a problem' }))
    expect(props.onReportProblem).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: 'End Session' }))

    expect(props.onEndSession).toHaveBeenCalledOnce()
  })

  it('delegates opening the reports panel', () => {
    const props = renderControls()
    openMore()
    fireEvent.click(screen.getByRole('button', { name: 'Reports' }))
    expect(props.onOpenReports).toHaveBeenCalledOnce()
  })

  it('hides Edit Lesson and the quick poll by default', () => {
    renderControls({ onLaunchPoll: vi.fn(), onUpdateVideoCallLink: vi.fn() })
    openClassTools()
    expect(screen.queryByRole('button', { name: /Poll/ })).not.toBeInTheDocument()
    openMore()
    expect(screen.queryByRole('button', { name: 'Edit Lesson' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Poll/ })).not.toBeInTheDocument()
  })

  it('offers the quick poll in Class tools when extra class tools are on', () => {
    window.localStorage.setItem('headstart_extra_class_tools', '1')
    renderControls({ onLaunchPoll: vi.fn() })
    openClassTools()
    expect(screen.getByRole('button', { name: '📊 Poll' })).toBeInTheDocument()
  })

  it('delegates opening the edit lesson modal', () => {
    window.localStorage.setItem('headstart_extra_class_tools', '1')
    const props = renderControls()
    openMore()
    fireEvent.click(screen.getByRole('button', { name: 'Edit Lesson' }))
    expect(props.onOpenEditLesson).toHaveBeenCalledOnce()
  })

  it('shows ended-session Restart Session button', () => {
    const props = renderControls({ session: { state: 'ended' } })

    fireEvent.click(screen.getByRole('button', { name: 'Restart Session' }))

    expect(props.onRestartSession).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: 'End Session' })).not.toBeInTheDocument()
  })

  describe('video call link', () => {
    it('does not offer the video call when onUpdateVideoCallLink is not provided', () => {
      renderControls()
      expect(screen.queryByRole('button', { name: /Video Call/ })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /Class tools/ })).not.toBeInTheDocument()
    })

    it('shows "Add Video Call" when no link is set yet', () => {
      renderControls({ onUpdateVideoCallLink: vi.fn() })
      openClassTools()
      expect(screen.getByRole('button', { name: '📹 Add Video Call' })).toBeInTheDocument()
    })

    it('shows "Video Call" when a link is already set', () => {
      renderControls({
        session: { state: 'active', videoCallLink: 'https://zoom.us/j/123' },
        onUpdateVideoCallLink: vi.fn(),
      })
      openClassTools()
      expect(screen.getByRole('button', { name: '📹 Video Call' })).toBeInTheDocument()
    })

    it('saves a new link via onUpdateVideoCallLink', async () => {
      const onUpdateVideoCallLink = vi.fn().mockResolvedValue(undefined)
      renderControls({ onUpdateVideoCallLink })

      openVideoCall('📹 Add Video Call')
      fireEvent.change(screen.getByPlaceholderText('https://zoom.us/j/…'), {
        target: { value: 'https://zoom.us/j/123' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      await waitFor(() =>
        expect(onUpdateVideoCallLink).toHaveBeenCalledWith('https://zoom.us/j/123')
      )
    })

    it('shows an error message when onUpdateVideoCallLink rejects', async () => {
      const onUpdateVideoCallLink = vi
        .fn()
        .mockRejectedValue(new Error('Video call link must be a valid http(s) URL.'))
      renderControls({ onUpdateVideoCallLink })

      openVideoCall('📹 Add Video Call')
      fireEvent.change(screen.getByPlaceholderText('https://zoom.us/j/…'), {
        target: { value: 'not-a-url' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(
        await screen.findByText('Video call link must be a valid http(s) URL.')
      ).toBeInTheDocument()
    })

    it('clears the link and saves via onUpdateVideoCallLink', async () => {
      const onUpdateVideoCallLink = vi.fn().mockResolvedValue(undefined)
      renderControls({
        session: { state: 'active', videoCallLink: 'https://zoom.us/j/123' },
        onUpdateVideoCallLink,
      })

      openVideoCall('📹 Video Call')
      fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))

      await waitFor(() => expect(onUpdateVideoCallLink).toHaveBeenCalledWith(''))
    })

    it('hides "Send to all" until a link is set', () => {
      renderControls({ onUpdateVideoCallLink: vi.fn(), onBroadcastVideoCallLink: vi.fn() })
      expect(screen.queryByRole('button', { name: /Send to all/ })).not.toBeInTheDocument()
    })

    it('"Send to all" broadcasts without a confirm and shows a brief Sent state', async () => {
      const onBroadcastVideoCallLink = vi.fn().mockResolvedValue(undefined)
      renderControls({
        session: { state: 'waiting', videoCallLink: 'https://zoom.us/j/123' },
        onUpdateVideoCallLink: vi.fn(),
        onBroadcastVideoCallLink,
      })

      // Send to all lives in the video call popover, opened from Class tools.
      openVideoCall('📹 Video Call')
      fireEvent.click(screen.getByRole('button', { name: '📹 Send to all' }))

      expect(onBroadcastVideoCallLink).toHaveBeenCalledTimes(1)
      expect(await screen.findByRole('button', { name: '✓ Sent' })).toBeDisabled()
      await waitFor(
        () => expect(screen.getByRole('button', { name: '📹 Send to all' })).toBeInTheDocument(),
        { timeout: 3000 }
      )
    })

    it('does not offer "Send to all" once the session has ended', () => {
      renderControls({
        session: { state: 'ended', videoCallLink: 'https://zoom.us/j/123' },
        onUpdateVideoCallLink: vi.fn(),
        onBroadcastVideoCallLink: vi.fn(),
      })
      expect(screen.queryByRole('button', { name: /Send to all/ })).not.toBeInTheDocument()
    })
  })

  describe('shared work dropdown', () => {
    const sessionWithShares = {
      state: 'active',
      sharedWorkspaces: {
        'share-1': { sharerName: 'Alex', taskTitle: 'Task 1', sharedAt: 1 },
      },
    }

    it('opens the share via onOpenSharedWorkspace and closes the dropdown, same gallery students get', () => {
      const onOpenSharedWorkspace = vi.fn()
      renderControls({
        session: sessionWithShares,
        onRemoveSharedWorkspace: vi.fn(),
        onOpenSharedWorkspace,
      })

      fireEvent.click(screen.getByRole('button', { name: '📤 Shared work (1)' }))
      fireEvent.click(screen.getByRole('button', { name: 'Open' }))

      expect(onOpenSharedWorkspace).toHaveBeenCalledWith(
        expect.objectContaining({ shareId: 'share-1', sharerName: 'Alex' })
      )
      expect(screen.queryByRole('button', { name: 'Open' })).not.toBeInTheDocument()
    })

    it('hides the Open button when onOpenSharedWorkspace is not provided', () => {
      renderControls({ session: sessionWithShares, onRemoveSharedWorkspace: vi.fn() })

      fireEvent.click(screen.getByRole('button', { name: '📤 Shared work (1)' }))

      expect(screen.queryByRole('button', { name: 'Open' })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Remove' })).toBeInTheDocument()
    })
  })
})
