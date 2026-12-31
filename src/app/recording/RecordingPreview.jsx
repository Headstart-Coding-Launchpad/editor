import { Suspense, lazy, useState } from 'react'
import { useElementSize } from '../../shared/useElementSize'
import LoadingScreen from '../components/LoadingScreen'
import StudentView from '../views/StudentView'
import { RecorderContext } from './recorderContext'
import { currentTask, newRecording, stopRecording } from './recording'
import {
  isGoing,
  readRecordings,
  rememberTab,
  tabRecording,
  useRecordings,
  writeRecordings,
} from './recordingStore'

const RecordingStrip = lazy(() => import('./RecordingStrip'))

// Under this the lesson would switch to its phone layout (index.css), so it is laid out this tall
// and shown a little smaller.
const LESSON_MIN_HEIGHT = 520

/**
 * The Admin preview (?preview=true) of a lesson, with recording mode (docs/authoring/recording.md).
 * From Record lesson to Close, the strip with every control sits on top and the lesson below it is
 * RecordingLesson in a frame: a page of its own, exactly a child's solo view on a clean start.
 */
export default function RecordingPreview({ lessonId }) {
  const list = useRecordings(lessonId)
  // The recording under the strip, 'past' for the times of earlier ones, or null: the preview.
  const [shownId, setShownId] = useState(() => tabRecording(lessonId)?.id ?? null)
  const [taskId, setTaskId] = useState(null)
  const [below, size] = useElementSize()
  const shown = list.find((rec) => rec.id === shownId)
  const going = list.find(isGoing)

  function show(rec) {
    rememberTab(rec.id)
    setShownId(rec.id)
  }
  function close() {
    if (shown) setTaskId(currentTask(shown).taskId)
    setShownId(null)
  }

  if (shown || (shownId === 'past' && list.some((r) => r.startedAt))) {
    const scale = Math.min(1, (size.height || LESSON_MIN_HEIGHT) / LESSON_MIN_HEIGHT)
    const full = `${100 / scale}%`
    return (
      <div style={s.page}>
        <Suspense fallback={<LoadingScreen message="Loading…" />}>
          <RecordingStrip lessonId={lessonId} recordingId={shown?.id} onClose={close} />
          {shown && (
            <div ref={below} style={s.below}>
              <iframe
                key={shown.id}
                title="The lesson"
                data-recorded-lesson=""
                src={`${window.location.pathname}#/recording/${lessonId}`}
                style={{ ...s.lesson, width: full, height: full, transform: `scale(${scale})` }}
              />
            </div>
          )}
        </Suspense>
      </div>
    )
  }

  // start returns a message when it could not.
  const recorder = {
    going: !!going,
    past: list.some((r) => r.startedAt),
    open: () => setShownId('past'),
    carryOn: () => show(going),
    start(lesson) {
      const rec = newRecording(lesson, lessonId, Date.now())
      if (!rec.tasks.length) return 'This lesson has no solo tasks to record.'
      const before = readRecordings(lessonId)
      if (before.some((r) => r.obs && isGoing(r))) rec.obs = true // OBS is still recording: ours
      const started = before.filter((r) => r.startedAt)
      const earlier = started.map((r) => stopRecording(r, rec.id))
      if (!writeRecordings(lessonId, [rec, ...earlier]))
        return 'This browser could not store the times, so the recording did not start.'
      return show(rec)
    },
  }

  return (
    <RecorderContext.Provider value={recorder}>
      <StudentView
        lessonId={lessonId}
        forceSolo
        previewMode
        allowUnrestrictedTaskNavigation
        initialTaskId={taskId}
      />
    </RecorderContext.Provider>
  )
}

const s = {
  page: { position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column' },
  below: { flex: 1, minHeight: 0, overflow: 'hidden' },
  lesson: { display: 'block', border: 0, transformOrigin: '0 0' },
}
