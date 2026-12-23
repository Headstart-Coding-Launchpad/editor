import React, { useMemo } from 'react'
import { resolveBadge } from '../../../badges/badgeDisplay'
import useBadgeCelebrations from '../../hooks/useBadgeCelebrations'
import useThumbsUp from '../../hooks/useThumbsUp'
import BadgeCelebration from '../badges/BadgeCelebration'
import { NudgeBanner } from '../NudgeBanner'
import TeacherMessageToast from '../TeacherMessageToast'
import ThumbsUpToast from '../ThumbsUpToast'
import StudentMirror from './StudentMirror'
import { useShowUntil } from './useShowUntil'

// A message or nudge stays on the child's screen until they tap its button, and that tap is not
// saved, so the copy goes at their next Run or after this long (as the dashboard's sent marks do).
export const UNANSWERED_MS = 2 * 60_000

/**
 * "Pip sees right now" in the StudentModal: the child's own message card, nudge banner, thumbs up
 * and badge card, read-only, while they are on the child's screen (sketch OK'd 23 Dec 2026).
 * Reads the session only; silent. Above the Output, or with `row` across the top of the work.
 * Render it with a `key` per student: the hooks take what is there on mount as already seen.
 */
export default function StudentSeesStrip({ student, session, row = false }) {
  const { anonymousId: id, teacherMessage, teacherMessagePushedAt, nudgePushedAt } = student
  const online = !!student.online
  const ranAt = student.lastRunAt ?? 0
  const ends = (at) => (online && at && ranAt <= at ? at + UNANSWERED_MS : null)
  const messageShown = useShowUntil(ends(teacherMessage && teacherMessagePushedAt))
  const nudgeShown = useShowUntil(ends(nudgePushedAt))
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
        <ThumbsUpToast shownAt={thumbsUpAt} />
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
