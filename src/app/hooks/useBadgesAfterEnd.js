// Badges still waiting for the tutor when they press End Session. Ending clears the students
// (and the logs the badge guards read), so the suggestions would vanish. This tab keeps the class
// as it was, so they stay in the suggestions panel until the tutor awards or dismisses them,
// restarts, or leaves. Nothing new is stored: a decision goes to the ended session's `badges` as
// usual, and any the saved report lacks (made after it was built) is added to it.
import { useEffect, useMemo, useRef, useState } from 'react'
import { buildSessionReport } from '../../shared/lessonReport'
import { saveReportBadges } from '../../shared/lessonService'

/**
 * @param {object} input
 * @param {string} input.lessonId the real lesson id (reports are filed under it)
 * @param {object|null} input.session the live `sessions/{key}` value
 * @param {object|null} input.lesson the session-edited lesson
 * @param {object|null} input.peerHelp the teacher's read of peer help
 * @returns {{ session, lesson, peerHelp, hold: (reportInputs: object) => void }}
 *   `session`, `lesson` and `peerHelp` are what the badge rules should read: the live ones, or
 *   once ended, the held ones with the live decisions. `hold` takes the inputs End Session built
 *   the report from (buildSessionReport's), just before the session is ended.
 */
export function useBadgesAfterEnd({ lessonId, session, lesson, peerHelp }) {
  const [held, setHeld] = useState(null)
  const reportedRef = useRef('') // the decisions the saved report has
  const ended = !!held && session?.state === 'ended' && session.createdAt === held.session.createdAt

  const badgeSession = useMemo(
    () => (ended ? { ...held.session, state: 'ended', badges: session.badges ?? null } : session),
    [ended, held, session]
  )

  function hold(reportInputs) {
    reportedRef.current = JSON.stringify(reportInputs.session.badges ?? {})
    setHeld(reportInputs)
  }

  const badges = ended ? JSON.stringify(session.badges ?? {}) : null
  useEffect(() => {
    if (badges === null || badges === reportedRef.current) return
    reportedRef.current = badges
    const decided = JSON.parse(badges)
    const report = buildSessionReport({
      ...held,
      session: { ...held.session, badges: decided },
      pendingSuggestions: held.pendingSuggestions.filter((s) => !decided[s.studentId]?.[s.badgeId]),
    })
    // The badge is the child's either way, so a failed report write only warns.
    saveReportBadges(lessonId, report).catch((err) =>
      console.warn('[badges] could not add the badge to the report', err)
    )
  }, [badges, held, lessonId])

  return {
    session: badgeSession,
    lesson: ended ? held.lesson : lesson,
    peerHelp: ended ? held.livePeerHelp : peerHelp,
    hold,
  }
}
