import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ref, onValue, remove } from 'firebase/database'
import { db } from '../shared/firebase'
import { getLessonLinks } from '../shared/lessonLinks'
import { formatClock } from '../shared/timeAgo'
import { isStaleSession } from '../shared/staleSessions'
import { withoutLeftovers } from '../shared/presenter'
import {
  AdminBadge,
  AdminCell,
  AdminLessonIdPill,
  AdminMessage,
  AdminSection,
  AdminTable,
  adminUiStyles,
} from './AdminUi'
import { useAdminLessons } from './adminSnapshots'

const STATE_LABELS = { waiting: 'Waiting', active: 'Active', sandbox: 'Sandbox' }
const STATE_BADGE = {
  waiting: { background: '#fef9c3', color: '#854d0e' },
  active: { background: '#dcfce7', color: '#15803d' },
  sandbox: { background: '#dbeafe', color: '#1d4ed8' },
}

const OPEN_DURATION_REFRESH_MS = 30000

export default function SessionsPanel() {
  const [sessionsById, setSessionsById] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  // Only titles are needed; they come from the lessons copy the other Admin tabs share, so this
  // tab opens no listener of its own (the web SDK cannot download only the title field).
  const lessonsSource = useAdminLessons()
  const titlesError = lessonsSource.error
  const titlesById = useMemo(
    () => Object.fromEntries((lessonsSource.data ?? []).map((l) => [l.id, l.title])),
    [lessonsSource.data]
  )
  const [closingId, setClosingId] = useState(null)
  const [closeError, setCloseError] = useState(null)
  const [now, setNow] = useState(() => Date.now())
  const [clearedStale, setClearedStale] = useState([])
  const clearingRef = useRef(new Set())

  useEffect(() => {
    const r = ref(db, 'sessions')
    return onValue(
      r,
      (snap) => {
        setSessionsById(snap.exists() ? snap.val() : {})
        setLoading(false)
        setError(null)
      },
      (err) => {
        setError(err.message)
        setLoading(false)
      }
    )
  }, [])

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), OPEN_DURATION_REFRESH_MS)
    return () => window.clearInterval(intervalId)
  }, [])

  const openSessions = useMemo(() => {
    return Object.entries(sessionsById)
      .map(([lessonId, session]) => {
        const students = withoutLeftovers(session).students || {}
        const studentIds = Object.keys(students)
        return {
          lessonId,
          state: session.state || 'Leftover', // no state: stray writes, closable here
          isPaused: !!session.isPaused,
          createdAt: session.createdAt ?? null,
          studentCount: studentIds.length,
          onlineCount: studentIds.filter((id) => students[id]?.online).length,
        }
      })
      .filter((s) => s.state !== 'ended')
      .sort((a, b) => (a.createdAt ?? Infinity) - (b.createdAt ?? Infinity))
  }, [sessionsById])

  // Sessions a tutor left without ending (no tutor tab for 2 hours, or open over 12 hours from
  // before tutor tabs were marked) are cleared here, so nobody deletes them by hand.
  useEffect(() => {
    for (const [lessonId, session] of Object.entries(sessionsById)) {
      if (clearingRef.current.has(lessonId) || !isStaleSession(session, now)) continue
      clearingRef.current.add(lessonId)
      remove(ref(db, `sessions/${lessonId}`))
        .then(() => setClearedStale((list) => [...list, lessonId]))
        .catch(() => clearingRef.current.delete(lessonId))
    }
  }, [sessionsById, now])

  async function handleClose(lessonId) {
    const title = titlesById[lessonId] || lessonId
    if (
      !confirm(
        `Close the open session for "${title}"?\n\nAny connected students will be disconnected immediately.`
      )
    )
      return
    setCloseError(null)
    setClosingId(lessonId)
    try {
      await remove(ref(db, `sessions/${lessonId}`))
    } catch (err) {
      setCloseError(`Failed to close "${title}": ${err.message}`)
    } finally {
      setClosingId(null)
    }
  }

  return (
    <AdminSection title="Open Sessions" subtitle="Live and waiting sessions left open by teachers">
      {loading && <AdminMessage>Loading sessions…</AdminMessage>}
      {error && <AdminMessage tone="error">Could not load sessions: {error}</AdminMessage>}
      {closeError && <AdminMessage tone="error">{closeError}</AdminMessage>}
      {titlesError && (
        <AdminMessage tone="error">Could not load lesson titles: {titlesError}</AdminMessage>
      )}
      {clearedStale.length > 0 && (
        <AdminMessage>
          Cleared {clearedStale.length} {clearedStale.length === 1 ? 'session' : 'sessions'} left
          open with no tutor: {clearedStale.map((id) => titlesById[id] || id).join(', ')}.
        </AdminMessage>
      )}

      {!loading && !error && openSessions.length === 0 && (
        <AdminMessage>No sessions are currently open.</AdminMessage>
      )}

      {openSessions.length > 0 && (
        <AdminTable headers={['Lesson', 'State', 'Students', 'Open for', 'Actions']}>
          {openSessions.map((session) => (
            <tr key={session.lessonId}>
              <AdminCell>
                <div style={adminUiStyles.lessonCell}>
                  <a
                    href={getLessonLinks(session.lessonId).teacher}
                    target="_blank"
                    rel="noreferrer"
                    style={adminUiStyles.linkText}
                  >
                    {titlesById[session.lessonId] || session.lessonId}
                  </a>
                  <AdminLessonIdPill>{session.lessonId}</AdminLessonIdPill>
                </div>
              </AdminCell>
              <AdminCell>
                <AdminBadge style={STATE_BADGE[session.state]}>
                  {STATE_LABELS[session.state] || session.state}
                </AdminBadge>
                {session.isPaused && <AdminBadge style={s.pausedChip}>Paused</AdminBadge>}
              </AdminCell>
              <AdminCell>
                {session.onlineCount} online · {session.studentCount} joined
              </AdminCell>
              <AdminCell>
                {session.createdAt
                  ? formatClock(Math.floor((now - session.createdAt) / 1000))
                  : '—'}
              </AdminCell>
              <AdminCell>
                <button
                  className="btn-danger"
                  style={adminUiStyles.actionBtn}
                  disabled={closingId === session.lessonId}
                  onClick={() => handleClose(session.lessonId)}
                >
                  {closingId === session.lessonId ? '…' : 'Close Session'}
                </button>
              </AdminCell>
            </tr>
          ))}
        </AdminTable>
      )}
    </AdminSection>
  )
}

const s = {
  pausedChip: { marginLeft: 6, background: '#fee2e2', color: '#b91c1c' },
}
