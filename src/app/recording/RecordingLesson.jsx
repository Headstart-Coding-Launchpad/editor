import { useEffect, useRef, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { resetTaskHighlightMemory } from '../../shared/controlHighlight'
import { resetFirstViews } from '../../shared/motion'
import LoadingScreen from '../components/LoadingScreen'
import { forgetPickedIdeas } from '../components/pickedIdeas'
import { clearEphemeralTask } from '../studentStorage'
import StudentView from '../views/StudentView'
import { sendShortcutsUp } from './keys'
import { RecorderContext } from './recorderContext'
import { currentTask, lastRestart, reachTask } from './recording'
import { tabRecording, updateRecording, useRecordings } from './recordingStore'

const runOf = (rec) =>
  rec && { id: rec.id, taskId: currentTask(rec).taskId, restartAt: lastRestart(rec)?.at }

/**
 * `#/recording/:lessonId` (staff only, App.jsx): the lesson as filmed, exactly a child's solo view,
 * in the frame RecordingPreview puts under the strip. A page of its own, so every part of it is
 * laid out for the space it really has. It stays as it was after Stop, until the strip closes.
 */
export default function RecordingLesson() {
  const { lessonId } = useParams()
  const list = useRecordings(lessonId)
  const [run, setRun] = useState(() => runOf(tabRecording(lessonId)))
  const mine = list.find((rec) => rec.id === run?.id)
  const lesson = useRef(null)

  // Restart task pressed in the strip: StudentView goes (its program stops and nothing of it
  // saves any more, useCleanPreviewStore), that task's work alone is forgotten, and it opens again
  // there as on a first arrival. The same for every module and activity.
  const restart = lastRestart(mine)
  const restarting = !!restart && restart.at !== run.restartAt
  useEffect(() => {
    if (!restarting) return
    const { taskId, at } = restart
    clearEphemeralTask(lessonId, taskId)
    resetFirstViews()
    resetTaskHighlightMemory()
    forgetPickedIdeas()
    setRun({ id: run.id, taskId, restartAt: at, keepWork: true })
  }, [restarting, restart, lessonId, run?.id])

  useEffect(sendShortcutsUp, [])

  // Opened by itself (an old pop-out's address): the preview is where recording starts.
  if (!run) return <Navigate to={`/lesson/${lessonId}?preview=true`} replace />
  return (
    <RecorderContext.Provider value={{ recording: true, lesson, keepWork: !!run.keepWork }}>
      {restarting ? (
        <LoadingScreen message="Loading…" />
      ) : (
        <StudentView
          lessonId={lessonId}
          forceSolo
          previewMode="recording"
          showPreviewBanner={false}
          initialTaskId={run.taskId}
          onTaskChange={(taskId) =>
            updateRecording(lessonId, run.id, (rec, now) => reachTask(rec, taskId, now))
          }
        />
      )}
    </RecorderContext.Provider>
  )
}
