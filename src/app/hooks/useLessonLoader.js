import { useContext, useState, useEffect } from 'react'
import { RecorderContext } from '../recording/recorderContext'
import { fetchLessonById } from '../../shared/lessonService'
import { flattenTasks } from '../../shared/taskUtils'

/**
 * Loads a lesson via lessonService (or uses lessonProp directly for builder preview).
 * A recording's Restart task remounts the view with the lesson it already had: no load on film.
 * Returns { lesson, lessonLoading, loadFailed (the fetch threw: not a missing lesson), firstTaskId }.
 */
export function useLessonLoader(lessonId, lessonProp = null, initialTaskId = null) {
  const kept = useContext(RecorderContext)?.lesson
  const [lesson, setLesson] = useState(kept?.current ?? null)
  const [lessonLoading, setLessonLoading] = useState(!kept?.current)
  const [loadFailed, setLoadFailed] = useState(false)
  const [firstTaskId, setFirstTaskId] = useState(initialTaskId)

  useEffect(() => {
    setLoadFailed(false)
    if (lessonProp != null) {
      setLesson(lessonProp)
      setFirstTaskId(initialTaskId ?? flattenTasks(lessonProp.tasks)[0]?.id ?? 1)
      setLessonLoading(false)
      return
    }
    if (kept?.current) return
    let cancelled = false
    setLesson(null)
    setLessonLoading(true)
    fetchLessonById(lessonId)
      .then((loadedLesson) => {
        if (cancelled) return
        if (loadedLesson) setLesson(loadedLesson)
        if (kept) kept.current = loadedLesson
        setLessonLoading(false)
      })
      .catch(() => {
        if (cancelled) return
        setLoadFailed(true)
        setLessonLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [lessonId, lessonProp, initialTaskId, kept])

  return { lesson, lessonLoading, loadFailed, firstTaskId }
}
