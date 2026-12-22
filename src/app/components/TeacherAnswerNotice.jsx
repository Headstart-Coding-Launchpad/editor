import React from 'react'

// Brief "your teacher changed your answer" note, shown when a teacher edits
// this student's quiz answer, activity or Code Arrange tiles from StudentModal.
export default function TeacherAnswerNotice({ at }) {
  const [visibleAt, setVisibleAt] = React.useState(null)
  React.useEffect(() => {
    if (!at) return undefined
    setVisibleAt(at)
    const timer = setTimeout(() => setVisibleAt(null), 5000)
    return () => clearTimeout(timer)
  }, [at])
  if (!visibleAt) return null
  return (
    <div role="status" data-testid="teacher-answer-notice" style={teacherAnswerNoticeStyle}>
      ✏️ Your teacher updated your answer
    </div>
  )
}

const teacherAnswerNoticeStyle = {
  margin: '0 0 8px',
  padding: '6px 12px',
  borderRadius: 8,
  background: '#ede9fe',
  color: '#4c1d95',
  fontFamily: 'var(--font-body)',
  fontSize: '0.85rem',
  fontWeight: 600,
}
