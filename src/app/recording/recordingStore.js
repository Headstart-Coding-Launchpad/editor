import { useMemo, useSyncExternalStore } from 'react'
import { followObs } from './recording'

// A lesson's recordings, newest first, in this browser's localStorage: the strip and the lesson
// below it (its own page, in a frame) both read and write them there, so a reload loses no time.
const CHANGED = 'headstart-recordings'
const keyOf = (lessonId) => `headstart_recordings_${lessonId}`
const TAB_KEY = 'headstart_recording_tab' // sessionStorage: the recording this tab is showing
const PAUSE_KEY = 'headstart_recording_pause_between' // '0' when Pause between tasks is unticked
const STALE_MS = 6 * 60 * 60 * 1000 // a recording never stopped is not carried on after this

function parse(raw) {
  try {
    return JSON.parse(raw) ?? []
  } catch {
    return []
  }
}

const rawRecordings = (lessonId) => localStorage.getItem(keyOf(lessonId))
// One never started is empty: it waits for Start as long as a recording may run, then is forgotten.
const worthKeeping = (rec) => rec.startedAt || Date.now() - rec.id < STALE_MS
const listed = (raw) => parse(raw).filter(worthKeeping)
export const readRecordings = (lessonId) => listed(rawRecordings(lessonId))

/** False when the browser would not store it. */
export function writeRecordings(lessonId, list) {
  try {
    localStorage.setItem(keyOf(lessonId), JSON.stringify(list))
  } catch {
    return false
  }
  window.dispatchEvent(new Event(CHANGED))
  return true
}

export function updateRecording(lessonId, id, change) {
  const list = parse(rawRecordings(lessonId)) // all, so a Start button left open for hours works
  const next = list.map((rec) => (rec.id === id ? change(rec, Date.now()) : rec))
  if (next.some((rec, i) => rec !== list[i])) writeRecordings(lessonId, next)
}

/**
 * OBS said what it is doing: its pauses come out of the times. Found not recording, whatever it
 * records next was not started by these.
 */
export function obsSaid(lessonId, output, lengthMs) {
  for (const { id, stoppedAt } of readRecordings(lessonId)) {
    if (stoppedAt) continue
    updateRecording(lessonId, id, (rec, now) => {
      const next = followObs(rec, output, now, lengthMs)
      if (output !== 'off' || !rec.obs) return next
      return { ...next, obs: false, obsStopped: !!rec.startedAt } // so it still says OBS stopped
    })
  }
}

function subscribe(onChange) {
  window.addEventListener('storage', onChange) // the strip or the lesson, whichever is not this
  window.addEventListener(CHANGED, onChange) // this page
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(CHANGED, onChange)
  }
}

export function useRecordings(lessonId) {
  const raw = useSyncExternalStore(subscribe, () => rawRecordings(lessonId))
  return useMemo(() => listed(raw), [raw])
}

/** Recording now, or waiting for Start. */
export const isGoing = (rec) =>
  !rec.stoppedAt && (!rec.startedAt || Date.now() - rec.startedAt < STALE_MS)

// Is a lesson being recorded in any tab of this browser (paused counts)? Names stay off the Stream
// Deck while it is.
const anyRecording = () =>
  Object.keys(localStorage)
    .filter((key) => key.startsWith(keyOf('')))
    .some((key) => parse(localStorage.getItem(key)).some((rec) => rec.startedAt && isGoing(rec)))
export const useAnyRecording = () => useSyncExternalStore(subscribe, anyRecording)

export const rememberTab = (id) => sessionStorage.setItem(TAB_KEY, String(id))
/** The recording this tab was showing before a reload, if it is still going. */
export const tabRecording = (lessonId) =>
  readRecordings(lessonId).find(
    (r) => String(r.id) === sessionStorage.getItem(TAB_KEY) && isGoing(r)
  )

export const readPauseBetween = () => localStorage.getItem(PAUSE_KEY) !== '0'
export const savePauseBetween = (on) => localStorage.setItem(PAUSE_KEY, on ? '1' : '0')
