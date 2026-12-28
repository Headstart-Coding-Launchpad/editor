import { useEffect, useRef, useState } from 'react'
import { resetTaskHighlightMemory } from '../../shared/controlHighlight'
import { resetFirstViews } from '../../shared/motion'
import LoadingScreen from '../components/LoadingScreen'
import { forgetPickedIdeas } from '../components/pickedIdeas'
import { clearEphemeralTask } from '../studentStorage'
import StudentView from '../views/StudentView'
import { RecorderContext } from './recorderContext'
import { currentTask, lastRestart, newRecording, reachTask, stopRecording } from './recording'
import {
  isGoing,
  readRecordings,
  rememberTab,
  tabRecording,
  updateRecording,
  useRecordings,
  writeRecordings,
} from './recordingStore'

const BLOCKED =
  'Your browser blocked the recording window. Allow pop-ups for this site (the icon in the address bar), then press the button again.'
const runOf = (rec) =>
  rec && { id: rec.id, taskId: currentTask(rec).taskId, restartAt: lastRestart(rec)?.at }

// The pop-out has a fixed name, so opening it again brings back the same window.
function openControls(lessonId) {
  const url = `${window.location.origin}${window.location.pathname}#/recording/${lessonId}`
  const popup = window.open(url, 'launchpad-recording', 'popup,width=460,height=640')
  if (!popup || popup.closed) return BLOCKED
  popup.focus()
  return null
}

/**
 * The Admin preview (?preview=true) of a lesson, with recording mode (docs/authoring/recording.md).
 * From Record lesson (the pop-out then waits for Start) to Stop, StudentView is exactly a child's solo view on a clean start and this window
 * shows no control or status: those are in the pop-out (RecordingControls).
 */
export default function RecordingPreview({ lessonId }) {
  const list = useRecordings(lessonId)
  const [run, setRun] = useState(() => runOf(tabRecording(lessonId)))
  const mine = list.find((rec) => rec.id === run?.id && !rec.stoppedAt)
  const recording = !!mine
  const lesson = useRef(null)

  // Restart task pressed in the pop-out: StudentView goes (its program stops and nothing of it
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

  // The way back to a closed pop-out, as this window shows no button (the pop-out says so).
  useEffect(() => {
    if (!recording) return undefined
    const onKey = (e) => {
      if (!e.altKey || !e.shiftKey || e.code !== 'KeyR') return
      e.preventDefault()
      e.stopPropagation()
      openControls(lessonId)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [recording, lessonId])

  function show(rec) {
    lesson.current = null // a new recording loads the lesson as it is now
    rememberTab(rec.id)
    setRun(runOf(rec))
  }

  // start, carryOn and open return a message when they could not.
  const going = list.find(isGoing)
  const recorder = {
    recording,
    lesson,
    keepWork: !!run?.keepWork,
    going: !!going,
    past: list.length > 0,
    open: () => openControls(lessonId),
    carryOn: () => openControls(lessonId) ?? show(going),
    start(lesson) {
      const rec = newRecording(lesson, lessonId, Date.now())
      if (!rec.tasks.length) return 'This lesson has no solo tasks to record.'
      const blocked = openControls(lessonId)
      if (blocked) return blocked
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
      {restarting ? (
        <LoadingScreen message="Loading…" />
      ) : (
        <StudentView
          key={run?.id}
          lessonId={lessonId}
          forceSolo
          previewMode={recording ? 'recording' : true}
          allowUnrestrictedTaskNavigation={!recording}
          showPreviewBanner={!recording}
          initialTaskId={run?.taskId}
          onTaskChange={(taskId) =>
            recording &&
            updateRecording(lessonId, run.id, (rec, now) => reachTask(rec, taskId, now))
          }
        />
      )}
    </RecorderContext.Provider>
  )
}
