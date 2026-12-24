import React from 'react'
import { useParams, useSearchParams, Navigate } from 'react-router-dom'

// `/go/<lessonId>`: a short link for video descriptions. Opens that lesson straight in solo
// mode (the same as `/lesson/<id>?solo=true`), so a viewer needs no account or class.
// `?video=<name>` goes along too: it shows the grown-ups card at the end (GrownUpsCard.jsx).
export default function ShortSoloRoute() {
  const { lessonId } = useParams()
  const video = useSearchParams()[0].get('video')
  const tag = video ? `&video=${encodeURIComponent(video)}` : ''
  return <Navigate to={`/lesson/${encodeURIComponent(lessonId)}?solo=true${tag}`} replace />
}
