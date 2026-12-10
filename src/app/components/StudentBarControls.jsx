import React, { useCallback, useState } from 'react'
import DropdownMenu from './student-modal/DropdownMenu'
import SoloNav from './SoloNav'
import { useIsMobile } from '../../shared/useIsMobile'

// The student's top-bar controls (StudentView, not the presentation window); each prop is null
// when it does not apply. Tablet and PC: one row in its old order. Phone (Ryan OK 3 Dec 2026 "Yes
// slim phone"): ‹, N of M, ›, the countdown, Help and a ⋯ More holding the rest, with a dot while
// something inside is new (`news` grew since it was last opened) or a share failed. `live`: the
// class's place, for the phone's ‹ › in a live lesson (look back, then return to the class task).
export default function StudentBarControls(p) {
  const phone = useIsMobile()
  const { share, notToday, live, news = 0 } = p
  const [seen, setSeen] = useState(news)
  if (news < seen) setSeen(news)
  const looked = useCallback((open) => open && setSeen(news), [news])

  const shareBtn = share && (
    <button
      type="button"
      className="btn-ghost student-bar__btn"
      onClick={share.pending ? share.onCancel : share.onShare}
      title={
        share.pending
          ? 'Your tutor is checking it before the class sees it. Tap to take it back.'
          : 'Offer your work to the class (your tutor checks it first)'
      }
      aria-label={share.pending ? 'Waiting for your tutor to approve' : 'Share with class'}
    >
      {/* Says who it is waiting for: a bare "⏳ Waiting" left students guessing. */}
      {share.pending ? '⏳ Tutor checking…' : '📤 Share'}
    </button>
  )
  const notTodayBtn = notToday && (
    <button
      type="button"
      className="btn-ghost student-bar__btn"
      aria-pressed={notToday.optedOut}
      onClick={notToday.onToggle}
      title={
        notToday.optedOut
          ? "Your tutor won't show your work on the big screen today. Tap to allow it again."
          : "Tap if you don't want your work on the big screen today."
      }
    >
      {notToday.optedOut ? '🙈 Not today ✓' : '🙈 Not today'}
    </button>
  )
  const error = p.shareError && (
    <span className="student-bar__error" role="alert" title={p.shareError}>
      {p.shareError}
    </span>
  )
  if (!phone)
    return (
      <div className="student-bar">
        {p.lead}
        {p.countdown}
        {p.sounds}
        {p.timing}
        {p.moments}
        {p.help}
        {shareBtn}
        {notTodayBtn}
        {p.sharedWork}
        {error}
        {p.dots}
        {p.download}
        {p.nav}
      </div>
    )

  const place = (id) => live.tasks.findIndex((t) => t.id === id)
  const shown = live && place(live.viewingTaskId ?? live.currentTaskId)
  return (
    <div className="student-bar" data-student-bar="phone">
      {p.lead}
      {live && p.dots ? (
        <SoloNav
          flatTasks={live.tasks}
          currentIndex={shown}
          cs={NO_PASS}
          canNavigateNextSolo={shown < place(live.currentTaskId)}
          onNavigate={(id) => live.onView(id === live.currentTaskId ? null : id)}
          compact
          lockedTitle="You're on the class's task"
        />
      ) : (
        p.nav
      )}
      {p.timing /* A fixed bar of its own: outside More, so it shows while More is closed. */}
      <div className="student-bar__end">
        {p.countdown}
        {p.help}
        <span className="student-bar__dock" data-badge-dock="">
          <DropdownMenu
            label="⋯"
            caret={false}
            ariaLabel="More"
            title="More"
            buttonClassName="btn-ghost phone-more__button"
            indicator={!!p.shareError || news > seen}
            keepMounted
            onOpenChange={looked}
            panelStyle={PANEL}
          >
            {(close) => (
              // A tap closes the menu, except on a switch (Sound, Not today) or a button with its own
              // popover (Coding moments), so the child sees what changed.
              <div
                className="phone-more"
                role="group"
                aria-label="More"
                onClick={(e) => {
                  const b = e.target.closest('button')
                  if (b && !b.hasAttribute('aria-pressed') && !b.hasAttribute('aria-expanded'))
                    close()
                }}
              >
                {shareBtn}
                {notTodayBtn}
                {error}
                {p.sharedWork}
                {p.download}
                {p.sounds}
                {p.moments}
                {p.name && <span className="phone-more__name">👤 {p.name}</span>}
              </div>
            )}
          </DropdownMenu>
        </span>
      </div>
    </div>
  )
}

const NO_PASS = {}
const PANEL = { minWidth: 220, padding: 6, zIndex: 1300, color: 'var(--colour-text)' }
