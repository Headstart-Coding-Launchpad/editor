import React, { createContext, useContext } from 'react'

const TASTER_URL =
  'https://headstartcoding.co.uk/book-taster?utm_source=launchpad&utm_medium=video&utm_campaign='

// The video a solo lesson was opened from (`?solo=true&video=<name>`). Only LessonRoute's student
// branch sets it, so live classes, previews, recordings and playgrounds never show the card.
export const SoloVideoContext = createContext(null)

// "For grown-ups" on the lesson-complete screen (ticket 2105, sketch A OK'd by Ryan 23 Dec 2026).
// A plain link out: nothing about the child is stored or sent. CSS: `.grown-ups-card`.
export default function GrownUpsCard() {
  const video = useContext(SoloVideoContext)?.trim()
  if (!video) return null
  return (
    <aside className="grown-ups-card" aria-labelledby="grown-ups-card-title">
      <h2 id="grown-ups-card-title">For grown-ups</h2>
      <p>
        Headstart Coding teaches live online coding lessons to small groups, ages 8 to 16. Your
        child can try one for free.
      </p>
      <a href={TASTER_URL + encodeURIComponent(video)} target="_blank" rel="noopener noreferrer">
        Book a free taster <span aria-hidden="true">{'↗\uFE0E'}</span>
      </a>
    </aside>
  )
}
