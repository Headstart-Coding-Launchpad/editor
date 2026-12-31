import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import StudentCard from './StudentCard'
import TipButton from './TipButton'
import { SENT_KINDS, sentMarkShowing } from './TutorSentToast'
import { ageWords, IDLE_AFTER_MS, outputStub, rowOutputText } from '../studentList.js'
import { hintPlainText, readHintOffer, readStudentHint } from '../studentHints.js'
import { exampleOpenCount } from '../../shared/exampleOpens'
import { studentHealthChip, studentHealthProblem } from '../../shared/studentHealth'
import { useIsTouchDevice } from '../../shared/useIsTouchDevice'

// One student in the tutor's compact list (sketch v2, Ryan OK 8 Nov 2026): a 28px row with the
// presence marker, name, up to 3 glyphs, a grey output stub and one status word or live cue; a
// second 16px line only for a notable state. Clicking the row opens it in place (where they are,
// their last output, 2 chips, More); More folds out everything the old card showed (StudentCard
// variant="detail"). The ⋯ menu holds every other action. Tutor screen only.
// One home each (Deep Review U7, sketch OK'd 27 Nov 2026): the row's own icons (🔔 Nudge while
// Away, 👍 Thumbs up, 👁 Open) are the dashboard's only home for those three. They show on hover,
// on keyboard focus (:focus-visible, so a mouse click never does it), and all the time while the
// row is open. A touch screen taps the row open and gets them full size in the opened row. The
// status word stays beside them, so an open or focused row still says Away, Stuck or Finished.
// Select mode hides the icons, so there (and only there) the ⋯ menu carries the three as well.
// A help request is a card (sketch OK'd 17 Dec 2026): a big Help <name> that opens their screen
// and a small I'm on it; after that it stays put saying You're helping, with Open. Under any row,
// a marker for a hint, thumbs up or nudge just sent, until they react (TutorSentToast.jsx).

// Whether focus arrived by keyboard (the browser's own rule). Older engines without the
// selector count every focus as keyboard focus.
function isFocusVisible(el) {
  try {
    return el.matches(':focus-visible')
  } catch {
    return true
  }
}

const EDGE = {
  help: 'var(--colour-warning)',
  stuck: 'var(--colour-error)',
  error: '#f43f5e',
  failed: '#9ca3af',
  finished: 'var(--colour-success)',
  away: 'repeating-linear-gradient(180deg, #f59e0b 0 4px, transparent 4px 7px)',
  online: '#3b82f6',
  offline: 'transparent',
  says_done: 'var(--colour-success)',
}

const STATUS_COLOUR = {
  help: 'var(--colour-warning-text)',
  stuck: 'var(--colour-error-text)',
  error: '#be123c',
  failed: '#6b7280',
  finished: 'var(--colour-success-text)',
  away: 'var(--colour-warning-text)',
  offline: '#9ca3af',
  online: '#6b7280',
  says_done: 'var(--colour-success-text)',
}

// Where the student is (Task 2 of 7), for the opened row.
function taskPosition(lesson, taskId) {
  const tasks = Array.isArray(lesson?.tasks) ? lesson.tasks : []
  const index = tasks.findIndex((task) => String(task?.id) === String(taskId))
  return index >= 0 ? `Task ${index + 1} of ${tasks.length}` : null
}

// The code pane is not on their screen (a small screen showing another tab, or a pane closed).
// HTML editors report file names as panes, so those count as code.
function codePaneHidden(student, { isCodeTask }) {
  const panes = student?.visiblePanes
  if (!isCodeTask || !Array.isArray(panes) || panes.length === 0) return false
  return !panes.some((pane) => pane === 'code' || pane === 'blocks' || String(pane).includes('.'))
}

// The row's own clock for "2m", "idle 3m": ticks every 30 s inside each row, so the tick never
// re-renders the whole student panel.
function useNow(everyMs = 30000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(timer)
  }, [everyMs])
  return now
}

// True for 4 s after a new activity report lands. The value already there when the list opens
// is not a fresh report, so it never lights every row at once.
function useTyping(lastActivityAt) {
  const [typing, setTyping] = useState(false)
  const firstRef = useRef(lastActivityAt)
  useEffect(() => {
    if (!lastActivityAt || lastActivityAt === firstRef.current) return undefined
    firstRef.current = null
    setTyping(true)
    const t = setTimeout(() => setTyping(false), 4000)
    return () => clearTimeout(t)
  }, [lastActivityAt])
  return typing
}

function TypingPulse() {
  return (
    <span className="activity-dots" role="img" aria-label="Typing now" title="Typing now">
      <span />
      <span />
      <span />
    </span>
  )
}

// The row's one status word (or live cue): { text, title }, or { typing: true }.
function rowStatusWords(state, { now, since, lastRunAt, activityAt, typing }) {
  const age = (ts) => ageWords(ts, now)
  switch (state.status) {
    case 'help':
      return {
        text: `✋ Needs help${since ? ` · ${age(since)}` : ''}`,
        title: 'Asked for help',
      }
    case 'stuck':
      return state.stuck?.kind === 'error'
        ? {
            text: `Stuck ⚠${state.stuck.count}`,
            title: `Same error ${state.stuck.count} runs in a row${state.stuck.error ? `: ${state.stuck.error}` : ''}`,
          }
        : {
            text: `Stuck ✗${state.stuck?.count ?? ''}`,
            title: `Failed the check ${state.stuck?.count} times in a row`,
          }
    case 'error':
      return { text: `⚠ Error ${age(lastRunAt)}`.trim(), title: 'Their last run crashed' }
    case 'failed':
      return {
        text: `✗ Failed ${age(lastRunAt)}`.trim(),
        title: 'Their last run did not pass the check',
      }
    case 'finished':
      return { text: '✓ Finished', title: 'Finished: their last run passed the check' }
    case 'away':
      return {
        text: `Away${since ? ` ${age(since)}` : ''}`,
        title: "Away: the student's tab is not focused",
      }
    case 'offline':
      return { text: 'Offline', title: 'Offline' }
    default:
      if (typing) return { typing: true }
      if (activityAt && now - activityAt >= IDLE_AFTER_MS) {
        return { text: `idle ${age(activityAt)}`, title: 'No typing or clicks for a while' }
      }
      if (lastRunAt) return { text: `tried ${age(lastRunAt)}`, title: 'Last ran their code' }
      return { text: '', title: '' }
  }
}

function RowMenu({ name, groups, onOpenChange }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    onOpenChange?.(open)
  }, [open, onOpenChange])
  const [pos, setPos] = useState(null)
  const buttonRef = useRef(null)
  const panelRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onDown = (event) => {
      if (panelRef.current?.contains(event.target)) return
      if (buttonRef.current?.contains(event.target)) return
      setOpen(false)
    }
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  // Fixed to the viewport, so the list's scroll box never clips it. It opens to the left of the
  // student panel, level with the row, so the list itself stays in view; kept on screen.
  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return
    const button = buttonRef.current.getBoundingClientRect()
    const row = buttonRef.current.closest('[data-testid="student-row"]')?.getBoundingClientRect()
    const height = panelRef.current?.offsetHeight ?? 0
    const width = panelRef.current?.offsetWidth ?? 0
    const viewH = window.innerHeight || 768
    const left = (row?.left ?? button.left) - width - 8
    const top = Math.min(Math.max(8, button.top - 24), Math.max(8, viewH - height - 8))
    setPos(
      left >= 8
        ? { top, left }
        : { top: Math.min(button.bottom + 4, Math.max(8, viewH - height - 8)), left: 8 }
    )
  }, [open])

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        style={{ ...s.kebab, ...(open ? s.kebabOpen : null) }}
        aria-label={`Actions for ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title={`Actions for ${name}`}
        onClick={(event) => {
          event.stopPropagation()
          setOpen((v) => !v)
        }}
      >
        ⋯
      </button>
      {open && (
        <div
          ref={panelRef}
          role="menu"
          aria-label={`Actions for ${name}`}
          className="ui-popover"
          style={{
            ...s.menu,
            ...(pos ? { top: pos.top, left: pos.left } : { visibility: 'hidden' }),
          }}
          onClick={(event) => event.stopPropagation()}
        >
          {groups
            .filter((group) => group.items.some(Boolean))
            .map((group) => (
              <div key={group.label} style={s.menuGroup}>
                <div style={s.menuGroupLabel}>{group.label}</div>
                {group.items.filter(Boolean).map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    role="menuitem"
                    style={{ ...s.menuItem, ...(item.danger ? s.menuItemDanger : null) }}
                    disabled={item.disabled}
                    title={item.title}
                    onClick={() => {
                      setOpen(false)
                      item.onClick()
                    }}
                  >
                    <span aria-hidden="true" style={s.menuIcon}>
                      {item.icon}
                    </span>
                    <span style={s.menuLabel}>{item.label}</span>
                    {item.note && <span style={s.menuNote}>{item.note}</span>}
                  </button>
                ))}
              </div>
            ))}
        </div>
      )}
    </>
  )
}

export default function StudentListRow({
  student,
  state,
  lesson,
  session,
  // When this tutor screen first saw the help request / Away (for "Needs help · 2m", "Away 4m").
  since = null,
  // When the student was last seen typing, clicking or running (tutor clock).
  activityAt = null,
  helpAcked = false,
  onAckHelp,
  // { kind, at, runAt }: a hint, thumbs up or nudge this tutor just sent (TutorSentToast.jsx).
  sent = null,
  open = false,
  onToggleOpen,
  onOpenStudent,
  onThumbsUp,
  onNudge,
  onRename,
  onRemove,
  onAwardBadge,
  onSendHint,
  onSendMessage,
  onRequestFullscreen,
  onOpenSideQuest,
  onOpenRoster,
  selectMode = false,
  selected = false,
  onToggleSelect,
  highlighted = false,
  live = false,
  activities = [],
  rosterUnmatched = false,
  carryWaiting = false,
  badgePendingCount = 0,
  isCodeTask = false,
  isInformation = false,
  // A Roblox lesson's own stub, words, second line and colour (robloxRow, robloxRows.js).
  roblox = {},
  // Everything StudentCard needs for the More fold.
  cardProps = {},
}) {
  const name = student.displayName
  const id = student.anonymousId
  const taskId = session?.currentTaskId ?? null
  const [hover, setHover] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [nameValue, setNameValue] = useState(name)
  const [thumbsSent, setThumbsSent] = useState(false)
  const [nudged, setNudged] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  // Keyboard focus inside the row (not a mouse click, which focuses the row too).
  const [keyFocus, setKeyFocus] = useState(false)
  const touch = useIsTouchDevice()
  // What last touched the row: a tap's emulated hover is ignored, a mouse on a touch PC is not.
  const pointerRef = useRef(null)
  const notePointer = (event) => (pointerRef.current = event.pointerType)
  const hoverOn = () => pointerRef.current !== 'touch' && setHover(true)
  const rowRef = useRef(null)
  // Set when a rename ends with Enter or Escape: focus goes back to the row once it is drawn.
  const refocusRef = useRef(false)
  // The row icon that last had focus: if it goes (a 🔔 once they are back), focus goes to the row.
  const focusedIconRef = useRef(null)
  // Set once a rename is saved or cancelled, so a following blur never saves again.
  const renameDoneRef = useRef(true)
  const typing = useTyping(student.lastActivityAt)
  const now = useNow()

  useEffect(() => {
    if (!open) setMoreOpen(false)
  }, [open])

  // After every draw: a focused control that went away takes focus with it and fires no blur.
  useEffect(() => {
    const row = rowRef.current
    if (!row) return
    if (focusedIconRef.current && !focusedIconRef.current.isConnected) {
      focusedIconRef.current = null
      refocusRef.current ||= !document.activeElement || document.activeElement === document.body
    }
    if (refocusRef.current && !renaming) {
      refocusRef.current = false
      row.querySelector('[data-testid="row-main"]')?.focus({ preventScroll: true })
    }
    if (keyFocus && !row.contains(document.activeElement)) setKeyFocus(false)
  })

  // A ⋯ menu that closes clears hover (the pointer may be elsewhere); a move brings it back.
  const onMenuOpenChange = useCallback((menuIsOpen) => {
    setMenuOpen(menuIsOpen)
    if (!menuIsOpen) setHover(false)
  }, [])

  const sandbox = session?.state === 'sandbox'
  const shownHint = sandbox ? null : readStudentHint(student, taskId)
  const shownOffer = sandbox ? null : readHintOffer(student, taskId)
  const paste = student.pasteLog?.[taskId] ?? null
  const supportCount = Object.keys(session?.supportRevealLog?.[id]?.[taskId] ?? {}).length
  const examplesOpened = exampleOpenCount(session, id, taskId)
  const sideQuest = activities.find((activity) => activity.kind === 'side_quest') ?? null
  const output = rowOutputText(student, { isInformation })
  const stub = roblox.stub ?? outputStub(output)
  const words =
    roblox.words ??
    rowStatusWords(state, { now, since, lastRunAt: student.lastRunAt, activityAt, typing })
  const offline = state.presence === 'offline'
  const showHover = hover && !selectMode && !renaming
  // The row's icons on the name line: on hover, on keyboard focus, and while the row is open.
  // On a touch screen the opened row has them full size instead.
  const showIcons = !selectMode && !renaming && (open ? !touch : hover || keyFocus)
  const showPanelIcons = open && touch && !selectMode && !renaming
  const helpCard = state.status === 'help' && !selectMode && !renaming
  const sentShown = sentMarkShowing(sent, student, Math.max(now, sent?.at ?? 0))

  const glyphs = [
    shownHint || shownOffer
      ? {
          key: 'hint',
          icon: '💬',
          label: shownHint ? 'Hint showing' : 'Hint offered',
        }
      : null,
    paste?.count > 0 ? { key: 'paste', icon: '📋', label: 'Pasted code' } : null,
    badgePendingCount > 0 ? { key: 'badge', icon: '🏅', label: 'Badge suggestion waiting' } : null,
  ].filter(Boolean)

  // Python stuck / screen error on their screen (students/{id}/health, R3): its own line above
  // the second line, and an extra chip in the opened row, so it never pushes the hint, paste or
  // side-quest note, or the two usual chips, out of sight.
  const healthProblem = studentHealthProblem(student)
  const healthChip = studentHealthChip(healthProblem)
  const healthNote = healthChip
    ? {
        icon: healthChip.icon,
        text:
          healthProblem === 'python_stuck'
            ? 'Python stuck: they see Reload'
            : 'Screen error: they see Try again',
      }
    : null

  // The one second line, most useful first.
  const note = roblox.note
    ? { icon: '✋', text: roblox.note }
    : shownHint
      ? {
          icon: '💬',
          text: `${shownHint.source === 'override' ? 'Your hint' : 'Hint showing'}: “${hintPlainText(shownHint.text)}”`,
        }
      : paste?.count > 0
        ? {
            icon: '📋',
            text: `Pasted${paste.count > 1 ? ` ×${paste.count}` : ''}, ${paste.chars ?? 0} characters${paste.lastAt ? ` · ${ageWords(paste.lastAt, now)} ago` : ''}`.replace(
              ' · now ago',
              ' · just now'
            ),
          }
        : codePaneHidden(student, { isCodeTask })
          ? { icon: '🙈', text: 'Code pane not on their screen' }
          : sideQuest
            ? { icon: sideQuest.icon, text: sideQuest.text }
            : null

  function startRename() {
    setNameValue(name)
    renameDoneRef.current = false
    setRenaming(true)
  }

  function finishRename(save, { refocus = false } = {}) {
    if (renameDoneRef.current) return
    renameDoneRef.current = true
    refocusRef.current = refocus
    const next = nameValue.trim()
    if (save && next && next !== name) onRename?.(id, next)
    setNameValue(name)
    setRenaming(false)
  }

  function sendThumbsUp() {
    if (thumbsSent) return
    onThumbsUp?.(id)
    setThumbsSent(true)
    setTimeout(() => setThumbsSent(false), 2000)
  }

  function activate() {
    if (renaming) return
    if (selectMode) onToggleSelect?.(id)
    else onToggleOpen?.(id)
  }

  function sendNudge() {
    onNudge?.(id)
    setNudged(true)
    setTimeout(() => setNudged(false), 2000)
  }

  const canThumbsUp = !!onThumbsUp && !!student.online
  // Nudge only does something for a student who is online with their tab not focused (Away).
  const canNudge = !!onNudge && !!student.online && student.windowFocused === false
  // The three icons. On the name line they are small, with a hover title; in a touch screen's
  // opened row they are 44px TipButtons (a long-press shows the label).
  function iconButtons(place) {
    const panel = place === 'panel'
    const Btn = panel ? TipButton : 'button'
    const make = (key, label, title, onPress, text, extra = {}) => (
      <Btn
        key={key}
        type="button"
        style={panel ? s.touchBtn : s.hoverBtn}
        {...(panel ? { label } : { 'aria-label': label, title })}
        {...extra}
        onClick={(event) => {
          event.stopPropagation()
          onPress()
        }}
      >
        {text}
      </Btn>
    )
    return [
      canNudge &&
        make(
          'nudge',
          `Nudge ${name}`,
          `Nudge ${name}: flash their tab and play a chime`,
          sendNudge,
          nudged ? '✓' : '🔔'
        ),
      // aria-disabled, not disabled: a disabled button drops keyboard focus to the page.
      canThumbsUp &&
        make(
          'thumbs',
          `Send ${name} a thumbs up`,
          `Send ${name} a thumbs up`,
          sendThumbsUp,
          thumbsSent ? '✓' : '👍',
          thumbsSent ? { 'aria-disabled': true } : {}
        ),
      // A help card has its own Help / Open button.
      !helpCard &&
        make(
          'open',
          `Open ${name}`,
          `Open ${name}: their screen, live`,
          () => onOpenStudent?.(student),
          '👁'
        ),
    ]
  }

  // Thumbs up, Nudge and Open live on the row's icons, not in this menu (one home each), except
  // in Select mode, which hides the icons: then the menu is their home.
  const menuGroups = [
    {
      label: 'Encourage',
      items: [
        selectMode &&
          canThumbsUp && {
            icon: thumbsSent ? '✓' : '👍',
            label: 'Thumbs up',
            onClick: sendThumbsUp,
          },
        selectMode &&
          canNudge && {
            icon: nudged ? '✓' : '🔔',
            label: 'Nudge',
            title: 'Flash their tab and play a chime',
            onClick: sendNudge,
          },
        onAwardBadge && {
          icon: '🏅',
          label: 'Award badge',
          note: badgePendingCount > 0 ? `${badgePendingCount} suggested` : null,
          onClick: () => onAwardBadge(student),
        },
      ],
    },
    {
      label: 'Help this student',
      items: [
        onSendHint &&
          !isInformation && {
            icon: '💡',
            label: 'Send hint',
            title: "Put your words on the student's hint banner",
            onClick: () => onSendHint(student),
          },
        onSendMessage && {
          icon: '✉',
          label: 'Message',
          title: 'Send this student a pop-up message',
          onClick: () => onSendMessage(student),
        },
        onRequestFullscreen && {
          icon: '⛶',
          label: 'Ask to go fullscreen',
          disabled: !student.online,
          onClick: () => onRequestFullscreen(id),
        },
      ],
    },
    {
      label: 'Their screen',
      items: [
        selectMode && {
          icon: '👁',
          label: 'Open student',
          title: 'Their screen, live',
          onClick: () => onOpenStudent?.(student),
        },
        sideQuest &&
          onOpenSideQuest && {
            icon: '🗺️',
            label: 'See their side-quest',
            onClick: () => onOpenSideQuest(id),
          },
      ],
    },
    {
      label: 'Edit',
      items: [
        onRename && {
          icon: '✏️',
          label: 'Rename student',
          onClick: startRename,
        },
        onOpenRoster &&
          (rosterUnmatched || carryWaiting) && {
            icon: '👥',
            label: 'Match them to the class list',
            note: carryWaiting ? 'waiting for earlier work' : 'not matched',
            onClick: () => onOpenRoster(),
          },
        onRemove && {
          icon: '✕',
          label: 'Remove student',
          note: 'asks first',
          danger: true,
          onClick: () => {
            if (window.confirm(`Remove ${name} from the session?`)) onRemove(id)
          },
        },
      ],
    },
  ]

  // At most two chips in the opened row: Sharing, the hint, a fail streak, an override; a health
  // problem's chip comes first, on top of those two.
  const failStreak = Number(shownHint?.failStreak) || 0
  const healthChipItem = healthChip
    ? {
        text: `${healthChip.icon} ${healthChip.label}`,
        title: healthChip.title,
        style: healthProblem === 'python_stuck' ? s.chipPythonStuck : s.chipScreenError,
      }
    : null
  const usualChips = [
    student.shareRequestedAt != null ? { text: '📤 Sharing', style: s.chipShare } : null,
    shownHint || shownOffer
      ? {
          text:
            shownHint?.source === 'override'
              ? '💬 Your hint'
              : shownHint
                ? '💬 Hint shown'
                : '💬 Hint offered',
          title: shownHint
            ? `They see: “${hintPlainText(shownHint.text)}”`
            : 'Hint offered, not opened yet',
          style: s.chipHint,
        }
      : null,
    failStreak > 1 && state.status !== 'stuck'
      ? { text: `Failed ${failStreak} times in a row`, style: s.chipGrey }
      : null,
    student.checkOverridePushedAt
      ? {
          text: student.checkOverridePassed ? 'Override: passed' : 'Override: failed',
          style: s.chipGrey,
        }
      : null,
  ]
    .filter(Boolean)
    .slice(0, 2)
  const chips = healthChipItem ? [healthChipItem, ...usualChips] : usualChips
  const moreHasFlag = paste?.count > 0 || supportCount > 0 || examplesOpened > 0

  // An open row on a mouse screen has the icons on its name line: its status moves to the opened
  // line, in full, so the name keeps its room.
  const statusOnOpenLine = open && showIcons
  const statusShown = !!(words.text || words.typing)
  // What they did last, for the opened line: typing now, their last run, or idle.
  const activity = typing
    ? { kind: 'typing', text: 'typing now' }
    : student.lastRunAt
      ? {
          kind: 'tried',
          text: `${student.lastRunStatus === 'error' ? 'error' : 'ran'} ${ageWords(student.lastRunAt, now) === 'now' ? 'just now' : `${ageWords(student.lastRunAt, now)} ago`}`,
        }
      : activityAt && now - activityAt >= IDLE_AFTER_MS
        ? { kind: 'idle', text: `idle ${ageWords(activityAt, now)}` }
        : null
  // Which of those the status word already says (the dots, "idle 3m", "tried 2m", "Error 2m").
  const statusActivity = words.typing
    ? 'typing'
    : state.status === 'online'
      ? words.text.split(' ')[0]
      : ['error', 'failed'].includes(state.status) && 'tried'
  // Never said twice, but an error the status word leaves out ("tried 2m") is still said.
  const unsaidError = state.status === 'online' && activity?.text.startsWith('error')
  const repeatsStatus = activity?.kind === statusActivity && !unsaidError
  const where = [taskPosition(lesson, taskId), repeatsStatus ? null : activity?.text]
    .filter(Boolean)
    .join(' · ')
  const statusWord = (
    <span
      style={{
        ...s.status,
        ...(showIcons && !statusOnOpenLine ? s.statusSqueezed : null),
        ...(statusOnOpenLine ? s.statusOpen : null),
        color: roblox.colour ?? STATUS_COLOUR[state.status],
      }}
      title={words.title ? `${words.text ? `${words.text}: ` : ''}${words.title}` : undefined}
      data-testid="row-status"
    >
      {words.typing ? <TypingPulse /> : words.text}
    </span>
  )

  const marker = selectMode ? (
    <span style={{ ...s.selectBox, ...(selected ? s.selectBoxOn : null) }} aria-hidden="true">
      {selected ? '✓' : ''}
    </span>
  ) : (
    <span
      aria-hidden="true"
      title={offline ? 'Offline' : state.presence === 'away' ? 'Away' : 'Connected now'}
      style={{
        ...s.diamond,
        ...(offline ? s.diamondOffline : state.presence === 'away' ? s.diamondAway : null),
      }}
    />
  )

  const openFromCard = (event) => (event.stopPropagation(), onOpenStudent?.(student))
  return (
    <div
      ref={rowRef}
      style={{
        ...s.row,
        ...(state.status === 'help' ? s.rowHelp : null),
        ...(helpCard ? (helpAcked ? s.rowHelping : s.rowHelpCard) : null),
        ...(offline ? s.rowOffline : null),
        ...(open ? s.rowOpen : null),
        ...(selectMode && selected ? s.rowSelected : null),
        ...(highlighted ? s.rowHighlighted : null),
      }}
      data-testid="student-row"
      data-student-id={id}
      data-student-name={name}
      data-status={state.status}
      onPointerEnter={notePointer}
      onPointerDown={notePointer}
      onPointerMove={notePointer}
      onMouseEnter={hoverOn}
      onMouseLeave={() => setHover(false)}
      // After a ⋯ menu choice the pointer may still be over the row: hover comes back on a move.
      onMouseMove={hover ? undefined : hoverOn}
      // A click focuses the row too; only keyboard focus (Tab) brings the icons up on its own.
      onFocus={(event) => {
        const byKey = isFocusVisible(event.target)
        setKeyFocus(byKey)
        const onIcon = byKey && event.target.closest?.('[data-testid$="icons"]')
        focusedIconRef.current = onIcon ? event.target : null
      }}
      onBlur={(event) => {
        // Focus moved on (still on the page): nothing to bring back if the icon goes later.
        if (event.target === focusedIconRef.current && event.target.isConnected) {
          focusedIconRef.current = null
        }
        if (!event.currentTarget.contains(event.relatedTarget)) setKeyFocus(false)
      }}
    >
      <span
        aria-hidden="true"
        style={{ ...s.edge, background: roblox.colour ?? EDGE[state.status] }}
      />
      <div style={s.line}>
        {renaming ? (
          // Outside the row's button, so clicking or typing in the box never toggles the row.
          <div style={s.main} data-testid="row-main">
            {marker}
            <form
              onSubmit={(event) => {
                event.preventDefault()
                finishRename(true)
              }}
              style={s.renameForm}
            >
              <input
                style={s.renameInput}
                value={nameValue}
                aria-label={`Rename ${name}`}
                autoFocus
                onChange={(event) => setNameValue(event.target.value)}
                onBlur={() => finishRename(true)}
                onKeyDown={(event) => {
                  event.stopPropagation()
                  if (event.key === 'Escape') finishRename(false, { refocus: true })
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    finishRename(true, { refocus: true })
                  }
                }}
              />
            </form>
          </div>
        ) : (
          <div
            style={s.main}
            data-testid="row-main"
            role={selectMode ? 'checkbox' : 'button'}
            aria-checked={selectMode ? selected : undefined}
            aria-expanded={selectMode ? undefined : open}
            aria-label={
              selectMode ? `Select ${name}` : `${name}${words.text ? `: ${words.text}` : ''}`
            }
            tabIndex={0}
            onClick={activate}
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget) return
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                activate()
              }
            }}
          >
            {marker}
            <span
              style={s.name}
              title={cardProps.rosterName ? `${name}: class list ${cardProps.rosterName}` : name}
            >
              {name}
            </span>
            {live && (
              <span style={s.liveTag} title="You are watching this student live">
                LIVE
              </span>
            )}
            {glyphs.slice(0, 3).map((glyph) => (
              <span
                key={glyph.key}
                style={s.glyph}
                role="img"
                aria-label={glyph.label}
                title={glyph.label}
              >
                {glyph.icon}
              </span>
            ))}
            {/* A help row's status and I'm on it leave no room for a useful stub; nor do the
                icons, which take its place. */}
            <span style={s.stub} title={showIcons ? undefined : output || undefined}>
              {state.status === 'help' || showIcons ? '' : stub}
            </span>
            {/* The status stays beside the icons, shortened (full words in its title) if it must;
                an open row has room for it in full on its opened line instead. */}
            {!statusOnOpenLine && statusWord}
          </div>
        )}
        {showIcons && (
          <span style={s.hoverBtns} data-testid="row-icons">
            {iconButtons('line')}
          </span>
        )}
        <RowMenu name={name} groups={menuGroups} onOpenChange={onMenuOpenChange} />
      </div>
      {helpCard && (
        <div style={s.helpActions}>
          {helpAcked ? (
            <span style={s.helping}>✓ You&apos;re helping</span>
          ) : (
            <button type="button" style={s.helpBtn} onClick={openFromCard}>
              Help {name}
            </button>
          )}
          {helpAcked ? (
            <button
              type="button"
              style={s.helpOpen}
              aria-label={`Open ${name}`}
              onClick={openFromCard}
            >
              Open
            </button>
          ) : (
            onAckHelp && (
              <button
                type="button"
                className="btn-ghost-outline"
                style={s.onIt}
                title="Only on your screen: the card stays, saying You're helping"
                onClick={(event) => (event.stopPropagation(), onAckHelp(id))}
              >
                I&apos;m on it
              </button>
            )
          )}
        </div>
      )}
      {healthNote && !open && (
        <div
          style={{ ...s.note, ...s.noteHealth }}
          data-testid="row-health"
          title={healthNote.text}
        >
          <span aria-hidden="true">{healthNote.icon}</span> {healthNote.text}
        </div>
      )}
      {note && !open && (
        <div style={s.note} data-testid="row-note" title={note.text}>
          <span aria-hidden="true">{note.icon}</span> {note.text}
        </div>
      )}
      {sentShown && (
        <div style={s.noteSent} data-testid="row-sent">
          <span aria-hidden="true">{SENT_KINDS[sent.kind].icon}</span> {SENT_KINDS[sent.kind].word}{' '}
          sent · {ageWords(sent.at, Math.max(now, sent.at)).replace(/^now$/, 'just now')}
        </div>
      )}
      {showHover && output && !open && !menuOpen && (
        <RowTooltip anchor={rowRef} text={output} error={student.lastRunStatus === 'error'} />
      )}
      {open && (
        <div style={s.open} data-testid="row-open">
          {(where || (statusOnOpenLine && statusShown)) && (
            <div style={s.where} data-testid="row-where">
              {statusOnOpenLine && statusShown && statusWord}
              {statusOnOpenLine && statusShown && where ? ' · ' : null}
              {where}
            </div>
          )}
          {output && (
            <div
              style={{
                ...s.outputBox,
                ...(student.lastRunStatus === 'error' ? s.outputBoxError : null),
              }}
              title={output}
            >
              {output}
            </div>
          )}
          {/* A hint (and a health problem) already has its chip below. */}
          {note && note.icon !== '💬' && (
            <div style={s.openNote}>
              <span aria-hidden="true">{note.icon}</span> {note.text}
            </div>
          )}
          {chips.length > 0 && (
            <div style={s.chips}>
              {chips.map((chip) => (
                <span key={chip.text} style={{ ...s.chip, ...chip.style }} title={chip.title}>
                  {chip.text}
                </span>
              ))}
            </div>
          )}
          {/* Nudge, Thumbs up and Open are the icons on the name line, shown while the row is
              open; on a touch screen they are here instead, full size. */}
          <div style={s.actions}>
            {showPanelIcons && (
              <span style={s.touchBtns} data-testid="row-touch-icons">
                {iconButtons('panel')}
              </span>
            )}
            <span style={{ flex: 1 }} />
            <button
              type="button"
              style={s.moreBtn}
              aria-expanded={moreOpen}
              aria-label={`${moreOpen ? 'Less' : 'More'} about ${name}`}
              onClick={(event) => {
                event.stopPropagation()
                setMoreOpen((v) => !v)
              }}
            >
              {moreOpen ? 'Less ▴' : 'More ▾'}
              {moreHasFlag && (
                <span
                  style={s.moreDot}
                  data-testid="more-dot"
                  title="Pasted code, a support reference or an example is inside"
                />
              )}
            </button>
          </div>
          {moreOpen && (
            <div style={s.more} data-testid="row-more">
              <StudentCard
                {...cardProps}
                student={student}
                lesson={lesson}
                session={session}
                variant="detail"
                onOpenSideQuest={onOpenSideQuest}
                onOpenRoster={onOpenRoster}
                rosterUnmatched={rosterUnmatched}
                carryWaiting={carryWaiting}
                badgePendingCount={badgePendingCount}
                activities={activities}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// The hover preview of the last output, fixed under the row so the list never clips it.
function RowTooltip({ anchor, text, error }) {
  const [pos, setPos] = useState(null)
  const tipRef = useRef(null)
  // Placed on open, and again whenever the list (or the page) scrolls or the window resizes, so
  // it stays under its row.
  useLayoutEffect(() => {
    const place = () => {
      const rect = anchor.current?.getBoundingClientRect()
      if (!rect) return
      // Above the row when there is no room below it.
      const height = tipRef.current?.offsetHeight ?? 0
      const below = rect.bottom + 2
      const top =
        height && below + height > (window.innerHeight || 768) - 8 ? rect.top - height - 2 : below
      setPos({ top, left: rect.left + 12, width: rect.width - 24 })
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [anchor])
  return (
    <div
      ref={tipRef}
      role="tooltip"
      data-testid="row-tooltip"
      style={{ ...s.tooltip, ...(pos ?? { visibility: 'hidden' }) }}
    >
      <div style={s.tooltipLabel}>Last output</div>
      <div style={{ ...s.tooltipText, ...(error ? { color: '#fda4af' } : null) }}>{text}</div>
    </div>
  )
}

const s = {
  row: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    background: 'var(--ui-surface, #fff)',
    border: '1px solid var(--ui-border, #e5e7eb)',
    borderRadius: 6,
    paddingLeft: 6,
    minWidth: 0,
    flexShrink: 0,
  },
  rowHelp: { background: 'var(--colour-warning-bg)', borderColor: '#fcd34d' },
  rowOffline: { opacity: 0.6 },
  rowOpen: {
    borderColor: 'var(--colour-primary)',
    boxShadow: '0 2px 10px rgba(98,34,204,0.12)',
  },
  rowSelected: { outline: '2px solid var(--colour-primary)', outlineOffset: -2 },
  rowHighlighted: { outline: '3px solid var(--colour-secondary)', outlineOffset: 1 },
  edge: {
    position: 'absolute',
    left: -1,
    top: -1,
    bottom: -1,
    width: 4,
    borderRadius: '6px 0 0 6px',
  },
  line: { display: 'flex', alignItems: 'center', height: 28, gap: 2, minWidth: 0 },
  main: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    gap: 5,
    cursor: 'pointer',
    paddingLeft: 2,
  },
  diamond: {
    width: 7,
    height: 7,
    flexShrink: 0,
    transform: 'rotate(45deg)',
    background: '#374151',
    border: '1.5px solid #374151',
    boxSizing: 'border-box',
  },
  diamondAway: { background: 'transparent', borderColor: '#d97706' },
  diamondOffline: { background: 'transparent', borderColor: '#9ca3af' },
  selectBox: {
    width: 14,
    height: 14,
    borderRadius: 3,
    border: '1.5px solid var(--ui-border-strong)',
    background: 'var(--ui-surface)',
    color: '#fff',
    fontSize: '0.65rem',
    fontWeight: 700,
    lineHeight: 1,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  selectBoxOn: { background: 'var(--colour-primary)', borderColor: 'var(--colour-primary)' },
  name: {
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    fontSize: '0.84rem',
    color: 'var(--colour-text)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    maxWidth: 96,
    flexShrink: 1,
  },
  renameForm: { flex: 1, display: 'flex', minWidth: 0 },
  renameInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: 'var(--font-body)',
    fontSize: '0.84rem',
    fontWeight: 700,
    border: 'none',
    borderBottom: '2px solid var(--colour-primary)',
    outline: 'none',
    background: 'transparent',
    padding: '0 2px',
  },
  liveTag: {
    fontSize: '0.6rem',
    fontWeight: 800,
    color: '#fff',
    background: 'var(--colour-primary)',
    borderRadius: 3,
    padding: '1px 4px',
    flexShrink: 0,
  },
  glyph: { fontSize: '0.72rem', lineHeight: 1, flexShrink: 0 },
  stub: {
    flex: 1,
    minWidth: 0,
    fontFamily: "'JetBrains Mono', monospace",
    fontSize: '0.68rem',
    color: '#9ca3af',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  status: {
    flexShrink: 0,
    fontFamily: 'var(--font-body)',
    fontSize: '0.74rem',
    fontWeight: 700,
    whiteSpace: 'nowrap',
    paddingRight: 2,
  },
  // Beside the icons the status gives way with the name, and ends in … if it must.
  statusSqueezed: {
    flexShrink: 1,
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  statusOpen: { fontSize: 'inherit', paddingRight: 0 },
  hoverBtns: { display: 'flex', gap: 3, flexShrink: 0 },
  hoverBtn: {
    height: 22,
    minWidth: 26,
    padding: '0 5px',
    border: '1px solid var(--ui-border-strong, #d1d5db)',
    borderRadius: 5,
    background: '#fff',
    cursor: 'pointer',
    fontSize: '0.78rem',
    lineHeight: 1,
  },
  touchBtns: { display: 'flex', gap: 8, flexShrink: 0 },
  touchBtn: {
    height: 44,
    padding: '0 8px',
    border: '1px solid var(--ui-border-strong, #d1d5db)',
    borderRadius: 8,
    background: '#fff',
    cursor: 'pointer',
    fontSize: '1.15rem',
    lineHeight: 1,
  },
  rowHelpCard: { borderWidth: 2, borderColor: 'var(--colour-warning)', borderRadius: 10 },
  rowHelping: { background: '#f3edff', borderColor: '#c4b5fd', borderWidth: 2, borderRadius: 10 },
  helpActions: { display: 'flex', gap: 8, padding: '2px 8px 8px 4px' },
  helpBtn: {
    flex: 1,
    height: 40,
    border: 'none',
    borderRadius: 10,
    background: 'var(--colour-primary)',
    color: '#fff',
    fontFamily: 'var(--font-display, var(--font-body))',
    fontWeight: 800,
    fontSize: '1.05rem',
    cursor: 'pointer',
  },
  helping: {
    flex: 1,
    height: 40,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    background: 'var(--colour-success-bg, #dcfce7)',
    border: '1px solid #86efac',
    color: 'var(--colour-success-text)',
    fontWeight: 800,
    fontSize: '0.95rem',
  },
  helpOpen: {
    height: 40,
    padding: '0 16px',
    border: 'none',
    borderRadius: 10,
    background: 'var(--colour-primary)',
    color: '#fff',
    fontWeight: 800,
    fontSize: '0.95rem',
    cursor: 'pointer',
  },
  onIt: {
    height: 40,
    padding: '0 12px',
    borderRadius: 10,
    fontSize: '0.9rem',
    whiteSpace: 'nowrap',
  },
  kebab: {
    width: 22,
    height: 22,
    flexShrink: 0,
    border: 'none',
    borderRadius: 4,
    background: 'transparent',
    color: '#6b7280',
    fontWeight: 800,
    cursor: 'pointer',
    lineHeight: 1,
    padding: 0,
  },
  kebabOpen: { background: 'var(--colour-primary)', color: '#fff' },
  note: {
    height: 16,
    lineHeight: '14px',
    fontSize: '0.68rem',
    color: '#6b7280',
    paddingLeft: 14,
    paddingRight: 6,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    marginTop: -3,
    marginBottom: 2,
  },
  // A Python stuck / screen error line reads as a problem, not a passing note.
  noteHealth: { color: '#b45309', fontWeight: 700 },
  noteSent: {
    height: 20,
    lineHeight: '20px',
    margin: '0 6px 4px 2px',
    padding: '0 8px',
    borderRadius: 5,
    background: '#f3edff',
    color: 'var(--colour-primary-dark)',
    fontSize: '0.74rem',
    fontWeight: 700,
    whiteSpace: 'nowrap',
  },
  open: {
    display: 'flex',
    flexDirection: 'column',
    gap: 5,
    padding: '0 6px 7px 4px',
    cursor: 'default',
  },
  where: { fontSize: '0.74rem', fontWeight: 600, color: 'var(--colour-ink-strong, #374151)' },
  outputBox: {
    fontFamily: "'JetBrains Mono', monospace",
    fontSize: '0.72rem',
    background: 'var(--ui-surface-neutral-sunk, #f3f4f6)',
    borderRadius: 5,
    padding: '3px 6px',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    maxHeight: 36,
    overflow: 'hidden',
  },
  outputBoxError: { background: '#fff1f2', color: '#be123c', border: '1px solid #fecdd3' },
  openNote: { fontSize: '0.7rem', color: '#6b7280', overflowWrap: 'anywhere' },
  chips: { display: 'flex', gap: 4, flexWrap: 'wrap' },
  chip: {
    fontSize: '0.66rem',
    fontWeight: 700,
    borderRadius: 999,
    padding: '2px 7px',
    whiteSpace: 'nowrap',
  },
  chipShare: { background: '#0d9488', color: '#fff' },
  chipHint: { background: '#fef3c7', color: '#92400e', border: '1px solid #fde68a' },
  chipPythonStuck: { background: '#fffbeb', color: '#92400e', border: '1px solid #fcd34d' },
  chipScreenError: { background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca' },
  chipGrey: { background: '#f3f4f6', color: '#4b5563', border: '1px solid #d1d5db' },
  actions: { display: 'flex', alignItems: 'center', gap: 5 },
  moreBtn: {
    position: 'relative',
    height: 26,
    padding: '0 8px',
    border: 'none',
    background: 'transparent',
    color: '#6b7280',
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    fontSize: '0.74rem',
    cursor: 'pointer',
  },
  moreDot: {
    position: 'absolute',
    top: 3,
    right: 0,
    width: 7,
    height: 7,
    borderRadius: '50%',
    background: '#f59e0b',
  },
  more: { borderTop: '1px dashed var(--ui-border-strong, #d1d5db)', paddingTop: 6 },
  menu: {
    position: 'fixed',
    zIndex: 1000,
    width: 232,
    background: '#fff',
    border: '1px solid var(--colour-primary)',
    borderRadius: 8,
    boxShadow: '0 8px 28px rgba(0,0,0,0.18)',
    padding: '4px 0',
    display: 'flex',
    flexDirection: 'column',
  },
  menuGroup: {
    display: 'flex',
    flexDirection: 'column',
    padding: '3px 0',
    borderTop: '1px solid #f3f4f6',
  },
  menuGroupLabel: {
    fontSize: '0.6rem',
    fontWeight: 800,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: '#6b7280',
    padding: '3px 12px 2px',
  },
  menuItem: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    width: '100%',
    padding: '4px 12px',
    background: 'none',
    border: 'none',
    textAlign: 'left',
    fontFamily: 'var(--font-body)',
    fontSize: '0.8rem',
    fontWeight: 600,
    color: 'var(--colour-text)',
    cursor: 'pointer',
  },
  menuItemDanger: { color: '#dc2626' },
  menuIcon: { width: 16, textAlign: 'center', flexShrink: 0 },
  menuLabel: { flex: 1 },
  menuNote: { fontSize: '0.64rem', color: '#9ca3af', whiteSpace: 'nowrap' },
  tooltip: {
    position: 'fixed',
    zIndex: 1000,
    background: '#1f2937',
    color: '#fff',
    borderRadius: 6,
    padding: '6px 9px',
    boxShadow: '0 6px 18px rgba(0,0,0,0.25)',
    pointerEvents: 'none',
  },
  tooltipLabel: {
    fontSize: '0.6rem',
    fontWeight: 800,
    letterSpacing: '0.05em',
    textTransform: 'uppercase',
    opacity: 0.75,
  },
  tooltipText: {
    fontFamily: "'JetBrains Mono', monospace",
    fontSize: '0.72rem',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    maxHeight: 80,
    overflow: 'hidden',
  },
}
