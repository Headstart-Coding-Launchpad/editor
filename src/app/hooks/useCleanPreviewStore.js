import { useContext, useEffect, useRef } from 'react'
import { RecorderContext } from '../recording/recorderContext'
import { clearEphemeralStorage } from '../studentStorage'
import { useLatestRef } from './useLatestRef'

/**
 * Presentation and preview keep work in memory (createStudentPersistence): `active` starts that
 * store clean on mount, so nothing leaks in from an earlier preview. A recording's Restart task
 * mounts the view again with the other tasks' work kept (RecordingPreview); as a recorded view
 * leaves, `endRun` stops its program and the returned ref shuts its saves, however late.
 */
export function useCleanPreviewStore({ active, endRun }) {
  const leftRef = useRef(false)
  const latest = useLatestRef({ active, endRun, recorder: useContext(RecorderContext) })
  useEffect(() => {
    leftRef.current = false
    if (latest.current.active && !latest.current.recorder?.keepWork) clearEphemeralStorage()
    const leave = () => {
      if (!latest.current.recorder?.recording) return
      leftRef.current = true
      latest.current.endRun()
    }
    return leave
  }, [latest])
  return leftRef
}
