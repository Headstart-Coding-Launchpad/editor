import { useMemo, useSyncExternalStore } from 'react'

// A lesson's recordings, newest first, in this browser's localStorage: the lesson window and the
// pop-out both read and write them there, so either can close or reload without losing a time.
const CHANGED = 'headstart-recordings'
const keyOf = (lessonId) => `headstart_recordings_${lessonId}`
const TAB_KEY = 'headstart_recording_tab' // sessionStorage: the recording this tab is showing
const STALE_MS = 6 * 60 * 60 * 1000 // a recording never stopped is not carried on after this

function parse(raw) {
  try {
    return JSON.parse(raw) ?? []
  } catch {
    return []
  }
}

const rawRecordings = (lessonId) => localStorage.getItem(keyOf(lessonId))
export const readRecordings = (lessonId) => parse(rawRecordings(lessonId))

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
  const list = readRecordings(lessonId)
  const next = list.map((rec) => (rec.id === id ? change(rec, Date.now()) : rec))
  if (next.some((rec, i) => rec !== list[i])) writeRecordings(lessonId, next)
}

function subscribe(onChange) {
  window.addEventListener('storage', onChange) // the other window
  window.addEventListener(CHANGED, onChange) // this one
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(CHANGED, onChange)
  }
}

export function useRecordings(lessonId) {
  const raw = useSyncExternalStore(subscribe, () => rawRecordings(lessonId))
  return useMemo(() => parse(raw), [raw])
}

export const isGoing = (rec) => !rec.stoppedAt && Date.now() - rec.startedAt < STALE_MS

export const rememberTab = (id) => sessionStorage.setItem(TAB_KEY, String(id))
/** The recording this tab was showing before a reload, if it is still going. */
export const tabRecording = (lessonId) =>
  readRecordings(lessonId).find(
    (r) => String(r.id) === sessionStorage.getItem(TAB_KEY) && isGoing(r)
  )
