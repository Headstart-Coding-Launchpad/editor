import React, { useEffect, useState } from 'react'
import { findSoloCompanion } from '../../../shared/lessonService'
import Field from './Field'

// The "Video taster" tick box. Its ending has no Solo Challenge button, so a ticked lesson that has
// a Solo Challenge attached (another lesson's `companionOf`) says so here.
export default function VideoTasterField({ lesson, onChange }) {
  const ticked = lesson.videoTaster === true
  const [challenge, setChallenge] = useState(null)
  useEffect(() => {
    setChallenge(null)
    if (!ticked || !lesson.id) return undefined
    let cancelled = false
    findSoloCompanion(lesson.id).then(
      (found) => !cancelled && setChallenge(found),
      () => {} // advisory: a failed look-up says nothing
    )
    return () => {
      cancelled = true
    }
  }, [ticked, lesson.id])

  return (
    <>
      <Field
        label="Video taster"
        hint="For a lesson linked from a video. Done solo, it ends on one big 'Book a free taster' button for the grown-up, with no playground, Solo Challenge or badges. Live classes are unchanged."
      >
        <label style={s.tick}>
          <input type="checkbox" checked={ticked} onChange={(e) => onChange(e.target.checked)} />
          End with "Book a free taster"
        </label>
      </Field>
      {challenge && (
        <div role="alert" style={s.warning}>
          This lesson has a Solo Challenge attached ("{challenge.title}"). Children who do this
          lesson solo will not be offered it while Video taster is ticked.
        </div>
      )}
    </>
  )
}

const s = {
  tick: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontFamily: 'var(--font-body)',
    fontWeight: 600,
    color: 'var(--colour-text)',
  },
  warning: { fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: '#92400e' },
}
