// Badges still waiting for the tutor when they press End Session. Ending clears the students
// (and the logs the badge guards read), so the suggestions would vanish. This tab keeps the class
// as it was, so they stay in the suggestions panel until the tutor awards or dismisses them,
// restarts, or leaves. Nothing new is stored: a decision goes to the ended session's `badges` as
// usual, and into the report already saved.
import { useMemo, useRef, useState } from 'react'
import { buildSessionReport } from '../../shared/lessonReport'
import { saveReportBadges } from '../../shared/lessonService'

function mergeDecisions(a, b) {
  const merged = { ...a }
  for (const [studentId, byBadge] of Object.entries(b)) {
    merged[studentId] = { ...merged[studentId], ...byBadge }
  }
  return merged
}

/**
 * @param {object} input
 * @param {string} input.lessonId the real lesson id (reports are filed under it)
 * @param {object|null} input.session the live `sessions/{key}` value
 * @param {object|null} input.lesson the session-edited lesson
 * @param {object|null} input.peerHelp the teacher's read of peer help
 * @param {Function} input.decideBadge useSession's decideBadge
 * @returns {{ session, lesson, peerHelp, hold: (reportInputs: object) => void, decideBadge }}
 *   `session`, `lesson` and `peerHelp` are what the badge rules should read: the live ones, or
 *   once ended, the held ones with the live decisions. `hold` takes the inputs End Session built
 *   the report from (buildSessionReport's), just before the session is ended.
 */
export function useBadgesAfterEnd({ lessonId, session, lesson, peerHelp, decideBadge }) {
  const [held, setHeld] = useState(null)
  const decidedRef = useRef({})
  const ended = !!held && session?.state === 'ended' && session.createdAt === held.session.createdAt

  const badgeSession = useMemo(
    () => (ended ? { ...held.session, badges: session.badges ?? null } : session),
    [ended, held, session]
  )

  function hold(reportInputs) {
    decidedRef.current = {}
    setHeld(reportInputs)
  }

  async function decideAndReport(studentId, badgeId, ...rest) {
    const result = await decideBadge(studentId, badgeId, ...rest)
    if (!ended || !result?.committed) return result
    decidedRef.current = mergeDecisions(decidedRef.current, {
      [studentId]: { [badgeId]: result.decision },
    })
    const badges = mergeDecisions(session.badges ?? {}, decidedRef.current)
    const report = buildSessionReport({
      ...held,
      session: { ...held.session, badges },
      pendingSuggestions: held.pendingSuggestions.filter((s) => !badges[s.studentId]?.[s.badgeId]),
    })
    // The badge is the child's either way, so a failed report write doesn't fail the award.
    await saveReportBadges(lessonId, report).catch((err) =>
      console.warn('[badges] could not add the badge to the report', err)
    )
    return result
  }

  return {
    session: badgeSession,
    lesson: ended ? held.lesson : lesson,
    peerHelp: ended ? held.livePeerHelp : peerHelp,
    hold,
    decideBadge: ended ? decideAndReport : decideBadge,
  }
}
