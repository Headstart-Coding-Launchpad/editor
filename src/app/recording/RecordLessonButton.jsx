import { useContext, useState } from 'react'
import { RecorderContext } from './recorderContext'

/** Record lesson (or carry on one still going) and Recording times, beside Start timing run. */
export default function RecordLessonButton({ lesson, style }) {
  const recorder = useContext(RecorderContext)
  const [problem, setProblem] = useState(null)
  if (!recorder) return null
  const button = (label, act, look) => (
    <button type="button" style={{ ...style, ...look }} onClick={() => setProblem(act() ?? null)}>
      {label}
    </button>
  )
  return (
    <>
      {button('● Record lesson', () => recorder.start(lesson), RED)}
      {recorder.going && button('Carry on recording', recorder.carryOn)}
      {recorder.past && !recorder.going && button('Recording times', recorder.open)}
      {problem && (
        <span role="alert" style={PROBLEM}>
          {problem}
        </span>
      )}
    </>
  )
}

const RED = { background: '#dc2626', color: '#fff' }
const PROBLEM = { maxWidth: 320, color: '#fbbf24', order: 1 }
