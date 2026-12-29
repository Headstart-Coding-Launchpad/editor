// The teacher's presentation window joins the live session as a pseudo-student with this id.
// Anything it writes under sessions/{lessonId}/students/teacher-presenter (a quiz or activity it
// shows, a poll) made it a "student" in the tutor's list, as offline, and in session reports.
export const TEACHER_PRESENTER_ID = 'teacher-presenter'

/** The session without the presentation window's student node (same object when it has none). */
export function withoutPresenter(session) {
  const students = session?.students
  if (!students || !(TEACHER_PRESENTER_ID in students)) return session
  const { [TEACHER_PRESENTER_ID]: _presenter, ...rest } = students
  return { ...session, students: rest }
}

// A real student has a name and a join time (joinSession writes both). A node with neither is what
// a removed child's tab wrote afterwards (presence, a queued or in-flight write): not a student.
export function withoutLeftovers(session) {
  const all = Object.entries(session?.students ?? {})
  const students = all.filter(
    ([id, s]) => id === TEACHER_PRESENTER_ID || s?.displayName != null || s?.joinedAt != null
  )
  if (students.length === all.length) return session
  return { ...session, students: Object.fromEntries(students) }
}
