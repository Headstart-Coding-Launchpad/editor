import React from 'react'
import { useParams, useSearchParams, useLocation, Navigate, Link } from 'react-router-dom'
import { signOut } from 'firebase/auth'
import { auth } from '../../shared/firebase'
import { useAuth } from '../../auth/useAuth'
import TeacherView from './TeacherView'
import StudentView from './StudentView'
import LoadingScreen from '../components/LoadingScreen'
import { normaliseHandle, sessionKeyOf } from '../../shared/sessionKey'

export default function LessonRoute() {
  const { lessonId } = useParams()
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const isTeacher = searchParams.get('teacher') === 'true'
  // `live=true` is a legacy param from before the smart join flow — bare URLs now
  // auto-join an active/waiting session and prompt solo-vs-wait otherwise, so it's
  // simply ignored (kept out of forceSolo) rather than removed, to avoid breaking
  // already-shared links.
  const forceSolo = searchParams.get('solo') === 'true'
  const isPresent = searchParams.get('present') === 'true'
  // Teacher/admin-only preview of a saved lesson (linked from the Admin Portal's lesson
  // list) — an ephemeral, unrestricted solo run via StudentView's existing `previewMode`
  // plumbing (see createStudentPersistence.js), the same mechanism the Builder's own
  // PreviewView already uses. Nothing it does is written to real student progress.
  const isPreview = searchParams.get('preview') === 'true'
  const { user, role, handle, loading } = useAuth()
  // A student link names its tutor (`?t=sam`); a tutor's own window uses their account's handle.
  // Neither: the lesson id, exactly as before (links posted before per-tutor sessions).
  const studentSessionKey = sessionKeyOf(lessonId, searchParams.get('t'))
  const tutorSessionKey = sessionKeyOf(lessonId, handle)

  if (isTeacher || isPreview) {
    if (loading) return <LoadingScreen message="Checking sign-in…" />
    const isAuthorised = user && (role === 'teacher' || role === 'admin')
    if (!isAuthorised) {
      const redirect = encodeURIComponent(location.pathname + location.search)
      return <Navigate to={`/login?redirect=${redirect}`} replace />
    }
    if (isPreview)
      return (
        <StudentView
          key={lessonId}
          lessonId={lessonId}
          forceSolo
          previewMode
          allowUnrestrictedTaskNavigation
        />
      )
    // Tutor privacy (Ryan, 4 Dec 2026): every tutor runs their own `lessonId~handle` class. One
    // with no link name (handle) gets none: the plain lesson-id key is Ryan's (database.rules.json).
    // Sign out lands on /login and back here; the new sign-in's token carries the new handle.
    if (role === 'teacher' && !normaliseHandle(handle)) {
      return (
        <div className="sv-centre-screen" role="alert">
          <p className="hsc-loading__message">
            Your account has no link name yet, so it can&rsquo;t run a class. Ask an admin to add
            one in Admin &gt; Accounts, then sign in again. <Link to="/">Home</Link>
          </p>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => signOut(auth).catch(() => {})}
          >
            Sign out
          </button>
        </div>
      )
    }
    if (isPresent) {
      return (
        <StudentView
          key={tutorSessionKey}
          lessonId={lessonId}
          sessionKey={tutorSessionKey}
          teacherPresentation
        />
      )
    }
    return <TeacherView key={tutorSessionKey} lessonId={lessonId} sessionKey={tutorSessionKey} />
  }

  return (
    <StudentView
      key={studentSessionKey}
      lessonId={lessonId}
      sessionKey={studentSessionKey}
      forceSolo={forceSolo}
    />
  )
}
