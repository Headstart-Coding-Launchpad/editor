import React from 'react'

// The child's own cards, copied onto the tutor's screen: laid out in the page instead of floating
// (`.student-mirror` in src/index.css), with every button greyed by the disabled fieldset, so the
// cards themselves need no tutor version.
export default function StudentMirror({ className = '', ...props }) {
  return <fieldset disabled className={`student-mirror ${className}`} {...props} />
}
