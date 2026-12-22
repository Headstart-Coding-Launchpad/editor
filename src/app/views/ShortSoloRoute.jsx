import React from 'react'
import { useParams, Navigate } from 'react-router-dom'

// `/go/<lessonId>`: a short link for video descriptions. Opens that lesson straight in solo
// mode (the same as `/lesson/<id>?solo=true`), so a viewer needs no account or class.
export default function ShortSoloRoute() {
  const { lessonId } = useParams()
  return <Navigate to={`/lesson/${encodeURIComponent(lessonId)}?solo=true`} replace />
}
