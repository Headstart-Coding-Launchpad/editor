import React from 'react'

const TASTER_URL =
  'https://headstartcoding.co.uk/book-taster?utm_source=launchpad&utm_medium=video&utm_campaign='

// The end of a lesson with `videoTaster` ticked, done solo (sketch OK'd by Ryan, 24 Dec 2026). A
// plain link out: nothing about the child is stored or sent.
export default function VideoTasterInvite({ lessonTitle = '' }) {
  return (
    <>
      <p className="lesson-complete__invite">Want to make more? Go and get your grown-up!</p>
      <a
        className="lesson-complete__primary lesson-complete__book"
        href={TASTER_URL + encodeURIComponent(lessonTitle)}
        target="_blank"
        rel="noopener noreferrer"
      >
        Book a free taster <span aria-hidden="true">{'\u2197\uFE0E'}</span>
      </a>
      <p className="lesson-complete__grown-ups">
        For grown-ups: Headstart Coding teaches live online coding lessons to small groups, ages 8
        to 16. The taster session is free.
      </p>
    </>
  )
}
