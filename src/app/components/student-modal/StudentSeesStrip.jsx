import React, { useEffect, useMemo } from 'react'
import { resolveBadge } from '../../../badges/badgeDisplay'
import useBadgeCelebrations from '../../hooks/useBadgeCelebrations'
import useThumbsUp from '../../hooks/useThumbsUp'
import BadgeCelebration from '../badges/BadgeCelebration'
import { NudgeBanner } from '../NudgeBanner'
import { firstSeen, ranSince } from '../../mirroredRun'
import TeacherMessageToast from '../TeacherMessageToast'
import ThumbsUpToast from '../ThumbsUpToast'
import StudentMirror from './StudentMirror'
import { useShowUntil } from './useShowUntil'

// A message or nudge stays on the child's screen until they tap its button, and that tap is not
// saved, so the copy goes at their next Run or after this long (as the dashboard's sent marks do).
export const UNANSWERED_MS = 2 * 60_000

/**
 * The thumbs up and badge card on this child's screen, held above the strip so they stay when it
 * moves. Draws nothing. Render it with a `key` per student: the hooks take what is there on mount
 * as already seen.
 */
export function StudentSeenCards({ student, session, onChange }) {
  const id = student.anonymousId
  const online = !!student.online
  const { thumbsUpAt } = useThumbsUp({
    ready: true,
    enabled: online,
    pushedAt: student.thumbsUpPushedAt,
    soundsOff: true,
  })
  const mine = session?.badges?.[id]
  const decisions = useMemo(() => ({ [id]: mine }), [id, mine])
  const { card, cardDone } = useBadgeCelebrations({
    ready: true,
    enabled: online,
    decisions,
    viewerId: id,
    soundsOff: true,
  })
  useEffect(() => {
    onChange({ id, thumbsUpAt, card, cardDone })
  }, [onChange, id, thumbsUpAt, card, cardDone])
  return null
}

/**
 * "Pip sees right now" in the StudentModal: the child's own message card, nudge banner, thumbs up
 * and badge card, read-only, while they are on the child's screen (sketch OK'd 23 Dec 2026).
 * Reads the session only; silent. Above the Output, or with `row` across the top of the work.
 * `cards` is what StudentSeenCards holds.
 */
export default function StudentSeesStrip({ student, session, cards, row = false }) {
  const { teacherMessage, teacherMessagePushedAt, nudgePushedAt } = student
  const online = !!student.online
  const ends = (at) => {
    const ran = ranSince(student, at)
    return online && at && !ran ? at + UNANSWERED_MS : null
  }
  const messageShown = useShowUntil(ends(teacherMessage && teacherMessagePushedAt))
  const ownNudge = useShowUntil(ends(nudgePushedAt))
  // "Nudge everyone Away" only reaches a child who was away when it arrived.
  const classAt = session?.nudgeAwayPushedAt
  const wasAway = !!classAt && firstSeen(student, classAt).away
  const classNudge = useShowUntil(ends(wasAway ? classAt : null))
  const nudgeShown = ownNudge || classNudge
  const { thumbsUpAt, card, cardDone } = cards?.id === student.anonymousId ? cards : {}
  if (!messageShown && !nudgeShown && !thumbsUpAt && !card) return null
  const name = student.displayName || 'This student'
  return (
    <section
      className={`student-sees${row ? ' student-sees--row' : ''}`}
      data-testid="student-sees-strip"
      aria-label={`${name} sees right now`}
    >
      <div className="student-sees__head">
        <strong>{name} sees right now</strong>
        <span>read-only copy</span>
      </div>
      <StudentMirror className="student-sees__cards">
        {messageShown && (
          <TeacherMessageToast
            key={teacherMessagePushedAt}
            message={teacherMessage}
            pushedAt={teacherMessagePushedAt}
          />
        )}
        {nudgeShown && <NudgeBanner />}
        <ThumbsUpToast shownAt={thumbsUpAt ?? null} />
        {card && (
          <BadgeCelebration
            award={card}
            badge={resolveBadge(card.badgeId, [], card.decision)}
            onDone={cardDone}
          />
        )}
      </StudentMirror>
      {(messageShown || nudgeShown) && (
        <div className="student-sees__note">
          You can&apos;t see {name} tap the button: this goes at their next Run, or after 2 minutes.
        </div>
      )}
    </section>
  )
}
