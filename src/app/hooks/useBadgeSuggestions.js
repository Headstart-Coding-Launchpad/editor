// Live badge suggestions for the teacher (docs/architecture/live-badges-plan.md, "Architecture").
// Suggestions are never stored: they are recomputed from the session snapshot (so they survive a
// teacher reload), and only the tutor's decisions are written (`decideBadge` in useSession).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLatestRef } from './useLatestRef'
import { evaluateBadgeRules } from '../../badges/evaluate.js'
import { getBadgeDefinition } from '../../badges/registry.pure.js'
import {
  badgeEvaluationInputKey,
  buildLiveTimelines,
  liveBadgeLesson,
} from '../../badges/liveTimeline.js'

const EMPTY = Object.freeze({
  suggestions: Object.freeze([]),
  suggestionsByStudent: Object.freeze({}),
  pendingCountByStudent: Object.freeze({}),
  awardedCountByStudent: Object.freeze({}),
  decisions: Object.freeze({}),
})

/**
 * The derived views of a suggestion list and the session's `badges` decisions. Pure.
 * `awardedCountByStudent` counts `awarded` decisions only (a revoked badge isn't held).
 */
export function groupBadgeSuggestions(suggestions, decisions = {}) {
  const suggestionsByStudent = {}
  for (const suggestion of suggestions) {
    ;(suggestionsByStudent[suggestion.studentId] ??= []).push(suggestion)
  }
  const pendingCountByStudent = Object.fromEntries(
    Object.entries(suggestionsByStudent).map(([studentId, list]) => [studentId, list.length])
  )
  const awardedCountByStudent = {}
  for (const [studentId, byBadge] of Object.entries(decisions ?? {})) {
    const awarded = Object.values(byBadge ?? {}).filter((d) => d?.status === 'awarded').length
    if (awarded > 0) awardedCountByStudent[studentId] = awarded
  }
  return { suggestionsByStudent, pendingCountByStudent, awardedCountByStudent }
}

/**
 * The badge rules' suggestions for the current session, for the teacher's UI.
 *
 * Memoised on serialised keys, not object identity: `snap.val()` rebuilds the session on every
 * write (and TeacherView's session-edited lesson with it), so the rules only re-run when a
 * rostered student's badge inputs, the decisions, the current task, the ended state or the
 * lesson's content actually change. Equal inputs return the same objects.
 *
 * @param {object} input
 * @param {object|null} input.session the `sessions/{lessonId}` value
 * @param {object|null} input.lesson the session-edited lesson (Edit Lesson overrides applied)
 * @param {boolean} [input.enabled=true] false returns the empty result without evaluating
 * @param {object[]} [input.topics] the Topic Library's topics, for Resourceful Coder's reason
 * @returns {{
 *   suggestions: import('../../badges/evaluate.js').BadgeSuggestion[],
 *   suggestionsByStudent: { [studentId: string]: import('../../badges/evaluate.js').BadgeSuggestion[] },
 *   pendingCountByStudent: { [studentId: string]: number },
 *   awardedCountByStudent: { [studentId: string]: number },
 *   decisions: { [studentId: string]: { [badgeId: string]: object } },
 * }}
 */
// `peerHelp`: the teacher's read of peer help (usePeerHelp().allPeerHelp), for Helpful Coder.
export function useBadgeSuggestions({
  session,
  lesson,
  enabled = true,
  topics = null,
  peerHelp = null,
}) {
  const active = !!enabled && !!session && !!lesson

  // One lesson object per distinct lesson content, and one topic list per distinct set of titles
  // (both are rebuilt on unrelated renders).
  const lessonKey = useMemo(() => (lesson ? JSON.stringify(lesson) : ''), [lesson])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const badgeLesson = useMemo(() => liveBadgeLesson(lesson), [lessonKey])
  const topicsKey = Array.isArray(topics)
    ? JSON.stringify(topics.map((topic) => [topic?.id, topic?.title]))
    : ''
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableTopics = useMemo(() => topics, [topicsKey])

  const inputKey = active ? badgeEvaluationInputKey(session, peerHelp) : ''

  return useMemo(
    () => {
      if (!active) return EMPTY
      const decisions = session.badges ?? {}
      const suggestions = evaluateBadgeRules({
        timelines: buildLiveTimelines({
          session,
          lesson: badgeLesson,
          topics: stableTopics,
          peerHelp,
        }),
        lesson: badgeLesson,
        decisions,
        options: {
          currentTaskId: session.currentTaskId ?? null,
          sessionEnded: session.state === 'ended',
        },
      })
      return { suggestions, decisions, ...groupBadgeSuggestions(suggestions, decisions) }
    },
    // `session` and `peerHelp` are read through `inputKey`, which serialises every part used here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [active, inputKey, badgeLesson, stableTopics]
  )
}

const suggestionKey = (suggestion) => `${suggestion.studentId}:${suggestion.badgeId}`

/**
 * The suggestions auto-award should decide now: `autoAwardable` badges only (from one of the
 * badge's `autoAwardContexts`, when it names any), not already tried in this tab (`attempted`, a
 * Set of `studentId:badgeId`). Pure.
 */
export function pickAutoAwards(suggestions, attempted = new Set()) {
  return (suggestions ?? []).filter((suggestion) => {
    const badge = getBadgeDefinition(suggestion.badgeId)
    if (!badge?.autoAwardable || suggestion.hold || attempted.has(suggestionKey(suggestion)))
      return false
    return badge.autoAwardContexts?.includes(suggestion.context) ?? true
  })
}

// The wait before each further try of one student's badge (long enough for a short outage to
// end); after the last, auto-award leaves it to the tutor.
const AUTO_AWARD_RETRY_MS = [8000, 60000]

/**
 * The `decideBadge` decision for an auto-award. Several students given the same badge in one
 * pass share a `bulkId`, so the class sees one merged announcement.
 */
export function autoAwardDecision(suggestion, bulkId = null) {
  return {
    status: 'awarded',
    source: 'auto',
    reason: suggestion.reason ?? null,
    taskId: suggestion.taskId ?? null,
    announce: true,
    bulkId,
  }
}

/**
 * Awards `autoAwardable` suggestions while the tutor's **Auto-award high-confidence badges**
 * toggle (`badgeSettings.autoAward`) is on. `decideBadge` is write-if-absent, so two teacher tabs
 * (or an auto-award racing a dismissal) still write one decision. Within this tab each
 * student/badge in flight is not re-fired on the next session write. One that failed is tried
 * again after each AUTO_AWARD_RETRY_MS wait; it stays in the panel for the tutor meanwhile.
 * Turning the toggle off and on again, or a new class (`sessionKey`), starts afresh.
 *
 * @param {object} input
 * @param {object[]} input.suggestions from useBadgeSuggestions
 * @param {{ autoAward?: boolean }|null} input.settings the session's `badgeSettings`
 * @param {(studentId, badgeId, decision) => Promise} input.decideBadge from useSession
 * @param {number} [input.sessionKey] the session's `createdAt`: Restart makes a new one
 */
export function useBadgeAutoAward({ suggestions, settings, decideBadge, sessionKey }) {
  const attemptedRef = useRef(new Set())
  const failuresRef = useRef(new Map())
  const timersRef = useRef(new Set())
  const sessionKeyRef = useRef(sessionKey)
  const [retryTick, setRetryTick] = useState(0)
  // Not an effect dependency: the view's is new each render, which would burn the retries at once.
  const decideBadgeRef = useLatestRef(decideBadge)
  const autoAward = !!settings?.autoAward

  const clearRetries = useCallback(() => {
    for (const timer of timersRef.current) clearTimeout(timer)
    timersRef.current.clear()
  }, [])
  useEffect(() => clearRetries, [clearRetries])

  useEffect(() => {
    if (!autoAward || sessionKeyRef.current !== sessionKey) {
      sessionKeyRef.current = sessionKey
      clearRetries()
      attemptedRef.current = new Set()
      failuresRef.current = new Map()
    }
    if (!autoAward) return
    if (typeof decideBadgeRef.current !== 'function') return
    const picked = pickAutoAwards(suggestions, attemptedRef.current)
    if (picked.length === 0) return

    const byBadge = new Map()
    for (const suggestion of picked) {
      if (!byBadge.has(suggestion.badgeId)) byBadge.set(suggestion.badgeId, [])
      byBadge.get(suggestion.badgeId).push(suggestion)
    }
    const stamp = Date.now()
    for (const [badgeId, group] of byBadge) {
      const bulkId = group.length > 1 ? `auto-${badgeId}-${stamp}` : null
      for (const suggestion of group) {
        const key = suggestionKey(suggestion)
        attemptedRef.current.add(key)
        Promise.resolve(
          decideBadgeRef.current(
            suggestion.studentId,
            badgeId,
            autoAwardDecision(suggestion, bulkId)
          )
        ).catch((error) => {
          console.warn('Auto-award failed', error)
          const failures = (failuresRef.current.get(key) ?? 0) + 1
          failuresRef.current.set(key, failures)
          const delay = AUTO_AWARD_RETRY_MS[failures - 1]
          if (delay === undefined) return
          const timer = setTimeout(() => {
            timersRef.current.delete(timer)
            attemptedRef.current.delete(key)
            setRetryTick((tick) => tick + 1)
          }, delay)
          timersRef.current.add(timer)
        })
      }
    }
  }, [autoAward, sessionKey, suggestions, decideBadgeRef, retryTick, clearRetries])
}
