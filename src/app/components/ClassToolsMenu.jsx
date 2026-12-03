import React, { cloneElement, useEffect, useRef, useState } from 'react'
import DropdownMenu from './student-modal/DropdownMenu'
import ClassCountdownControl, { CountdownClock } from './ClassCountdownControl'
import TeacherPollControl from './polls/TeacherPollControl'
import VideoCallControl from './VideoCallControl'
import { isClassCountdown } from '../../shared/classCountdown'
import { pollProgress } from '../../shared/classPolls'

// The tutor bar's 🧰 Class tools (sketch, Ryan OK 3 Dec 2026): Countdown, Rate, Poll (extra class
// tools only) and the video call in one menu, so the logo and a long title fit at 1366. Each
// opens its own popover under the button; what one shows while in use (time left, poll answers,
// this task's rating, a saved call) stays on the button. Each prop is null when it does not apply.
// `timer` is ClassCountdownControl's props, `poll` TeacherPollControl's, `video` VideoCallControl's.
export default function ClassToolsMenu({ timer, rateControl, poll, video }) {
  const [tool, setTool] = useState(null)
  const toolRef = useRef(null)
  toolRef.current = tool
  const anchorRef = useRef(null)
  const popoversRef = useRef(null)
  // Each tool closes only itself: a slow save finishing after another tool was opened leaves
  // that one (and the focus) alone.
  const closers = useRef({})
  const closer = (name) =>
    (closers.current[name] ??= (refocus) => {
      if (toolRef.current !== name) return
      toolRef.current = null
      setTool(null)
      if (refocus === true) anchorRef.current?.querySelector('button')?.focus()
    })
  // The rating is per task: moving to another task closes it.
  const rateTaskId = rateControl?.props.taskId
  useEffect(() => setTool((t) => (t === 'rate' ? null : t)), [rateTaskId])
  // An opened tool takes the focus on its popover, so a key press lands nowhere by chance (Rate and
  // the forms with a field focus themselves). Escape closes it wherever the focus has gone.
  useEffect(() => {
    const box = popoversRef.current
    if (!tool || !box) return undefined
    if (!box.contains(document.activeElement)) box.focus()
    const onKey = (e) => e.key === 'Escape' && closers.current[tool]?.(true)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [tool])
  if (!timer && !rateControl && !poll && !video) return null

  const running = timer && isClassCountdown(timer.countdown)
  const rating = rateControl?.props.existingRating?.rating ?? null
  const progress = poll && pollProgress(poll.session)
  const link = video?.session.videoCallLink
  const items = [
    timer && ['timer', '⏱ Countdown', running && <CountdownClock {...timer} />],
    rateControl && ['rate', '⭐ Rate', rating != null && `(${rating}/5)`],
    poll && ['poll', '📊 Poll', progress && `(${progress})`],
    video && ['video', link ? '📹 Video Call' : '📹 Add Video Call'],
  ].filter(Boolean)
  const shown = (name) => ({ open: tool === name, onClose: closer(name) })

  return (
    <div
      ref={anchorRef}
      className="class-tools"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !tool) return
        e.stopPropagation()
        closer(tool)(true)
      }}
    >
      <span className="class-tools__menu" onClickCapture={() => setTool(null)}>
        <DropdownMenu
          buttonClassName="btn-ghost teacher-session-controls__action"
          title="Countdown, Rate, Poll and the video call"
          panelStyle={MENU}
          label={
            <>
              🧰 Class tools
              {running && <Chip>⏱{<CountdownClock {...timer} />}</Chip>}
              {progress && <Chip>📊{progress}</Chip>}
              {rating != null && <Chip>⭐{rating}</Chip>}
              {link && <Chip title="Video call link saved">📹</Chip>}
            </>
          }
        >
          {(closeMenu) =>
            items.map(([name, label, status]) => (
              <button
                key={name}
                type="button"
                className="class-tools__item"
                onClick={() => {
                  closeMenu()
                  setTool(name)
                }}
              >
                {label}
                {status && <> {status}</>}
              </button>
            ))
          }
        </DropdownMenu>
      </span>
      <div ref={popoversRef} className="class-tools__popovers" tabIndex={-1}>
        {timer && <ClassCountdownControl {...timer} {...shown('timer')} />}
        {rateControl && cloneElement(rateControl, { ...shown('rate'), anchorRef })}
        {poll && <TeacherPollControl {...poll} {...shown('poll')} />}
        {video && <VideoCallControl {...video} {...shown('video')} />}
      </div>
    </div>
  )
}

function Chip({ children, title }) {
  return (
    <span className="class-tools__status" title={title}>
      {children}
    </span>
  )
}

const MENU = { minWidth: 200, color: 'var(--colour-text)' }
