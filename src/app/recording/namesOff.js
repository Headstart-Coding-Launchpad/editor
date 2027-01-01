import { useMemo } from 'react'
import { useAnyRecording } from './recordingStore'

/** The session with no child's name in it: what reads one falls back to "A coder", "a student"… */
export function withoutNames(session) {
  if (!session) return session
  const { students = {}, teacherLive, shownResponses } = session
  const each = (all, change) =>
    Object.fromEntries(Object.entries(all ?? {}).map(([id, one]) => [id, { ...one, ...change }]))
  return {
    ...session,
    students: each(students, { displayName: null }),
    ...(teacherLive && { teacherLive: { ...teacherLive, sourceStudentName: null } }),
    ...(shownResponses && { shownResponses: each(shownResponses, { showName: false }) }),
  }
}

/** For the presentation window (`filmed`): no names while anything is recorded in this browser. */
export function useNamesOff(session, filmed) {
  const off = useAnyRecording() && filmed
  return useMemo(() => (off ? withoutNames(session) : session), [off, session])
}
