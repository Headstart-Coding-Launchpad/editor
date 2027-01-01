import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { watchPresentation } from '../deck/presentationLink'
import { useLatestRef } from '../hooks/useLatestRef'
import {
  RECORDS,
  classNow,
  classObsSaid,
  doing,
  finish,
  followClass,
  forReport,
  isClassScene,
  linkLost,
  newClassRecording,
  pauseByHand,
  recordNow,
  storeOf,
  yourGo,
} from './classRecording'
import { createObs } from './obs'
import {
  holdRecording,
  isGoing,
  readRecordings,
  updateRecording,
  useRecordings,
  writeRecordings,
} from './recordingStore'

const LOOK_AGAIN_MS = 10_000 // the link dropped while recording: tried again this often

/**
 * Records the live class with OBS (docs/architecture/class-recording.md), for the tutor view. null
 * when OBS was never linked in this browser: then nothing here runs. No answer from OBS ever stops
 * or delays the class.
 */
export function useClassRecorder({ sessionKey, session, lesson, startSession }) {
  const [obs] = useState(() => createObs({ watchScene: true }))
  const state = useSyncExternalStore(obs.subscribe, obs.get)
  const { saved, linked, output } = state
  const store = storeOf(sessionKey)
  const list = useRecordings(store)
  const rec = list.find(isGoing) ?? null
  const id = rec?.id
  const wants = rec && (RECORDS[doing(rec)] ? 'on' : 'paused')
  const wrongScene = linked && !isClassScene(state.scene)
  const [starting, setStarting] = useState(false)
  const [stopped, setStopped] = useState(false) // by this page: it says so if OBS goes on
  const filmed = useRef(null) // the presentation window
  const windowOpen = useRef(false)
  const asked = useRef(false) // Start was asked for and OBS has not said yes yet, or no
  const dropped = useRef(false) // stopped since: a start still on its way is not to film
  const working = useRef(false) // OBS has been asked to pause or go on
  const seen = session?.state ? { ...classNow(session), wrongScene } : null
  const latest = useLatestRef(seen)

  const going = useCallback(() => readRecordings(store).find(isGoing), [store])
  const change = useCallback(
    (fn) => {
      const now = going()
      if (now) updateRecording(store, now.id, fn)
    },
    [store, going]
  )

  // Leaving the teacher view or closing the tab pauses OBS: nothing here would pause it again for
  // a child's work. Coming back carries it on.
  useEffect(() => {
    const leave = () => {
      if (!going() || obs.get().output !== 'on') return
      change((r, now) => classObsSaid(r, 'paused', now, { asked: true }))
      working.current = true // so the pause is not taken for a press in OBS
      obs.pause().finally(() => (working.current = false))
    }
    const warn = (event) => going() && event.preventDefault()
    window.addEventListener('beforeunload', warn)
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('beforeunload', warn)
      window.removeEventListener('pagehide', leave)
      leave()
      obs.close()
    }
  }, [obs, going, change])

  useEffect(
    () =>
      obs.onOutput((said, lengthMs) => {
        if (said === 'on' && asked.current && !going()) {
          asked.current = false
          if (dropped.current) return void obs.stop()
          const first = newClassRecording(latest.current, Date.now())
          writeRecordings(store, [first, ...readRecordings(store)])
        } else {
          const how = { lengthMs, asked: working.current || lengthMs !== undefined }
          change((r, now) => classObsSaid(r, said, now, how))
        }
      }),
    [obs, store, going, change, latest]
  )

  // Linked when the class opens, when he comes back to this window, and as soon as it can be again.
  useEffect(() => {
    if (!saved || linked) return undefined
    const look = () => obs.get().busy || obs.relink()
    look()
    window.addEventListener('focus', look)
    const timer = id && setInterval(look, LOOK_AGAIN_MS)
    return () => {
      window.removeEventListener('focus', look)
      clearInterval(timer)
    }
  }, [obs, saved, linked, id])

  useEffect(() => {
    if (!saved || !window.BroadcastChannel) return undefined
    filmed.current = watchPresentation(sessionKey, {
      onOpen: (is) => (windowOpen.current = is),
      onUsed: () => {},
    })
    return () => filmed.current.stop()
  }, [saved, sessionKey])

  useEffect(() => (id ? holdRecording(id) : undefined), [id])
  useEffect(() => {
    if (id && !linked) change(linkLost)
  }, [id, linked, change])

  const stop = useCallback(() => {
    dropped.current = true
    if (asked.current) setStopped(true)
    if (!going()) return
    change(finish)
    setStopped(true)
    obs.stop()
  }, [obs, going, change])

  const { taskId, sandbox, live, childWork } = seen ?? {}
  // Ended from here or anywhere else, even with OBS still starting.
  const over = session?.state === 'ended' || (!!id && session?.state === 'waiting')
  useEffect(() => {
    if (over) stop()
    else if (id && taskId !== undefined) {
      const now = { taskId, sandbox, live, childWork, ...(linked && { wrongScene }) }
      change((r, at) => followClass(r, now, at))
    }
  }, [over, id, taskId, sandbox, live, childWork, linked, wrongScene, stop, change])

  // OBS does what the class needs; if it will not, it is asked again only when that changes.
  const sync = useCallback(async () => {
    if (working.current) return
    working.current = true
    const next = () => {
      const now = going()
      const { linked: is, output: does } = obs.get()
      const need = now && (RECORDS[doing(now)] ? 'on' : 'paused')
      return now && is && does !== 'off' && does !== need ? need : null
    }
    for (let last = null, need = next(); need && need !== last; need = next()) {
      last = need
      await (need === 'on' ? obs.resume() : obs.pause())
    }
    working.current = false
  }, [obs, going])
  useEffect(() => {
    if (wants && linked && output !== wants) sync()
  }, [wants, linked, output, sync])

  async function start() {
    if (starting || going() || latest.current?.childWork) return
    dropped.current = false
    setStarting(true)
    if (!obs.get().linked) await obs.relink()
    // Only before it records: a scene he picks during it stands, and pauses it.
    if (!dropped.current && !isClassScene(obs.get().scene)) await obs.toScene('Class')
    const { linked: is, output: does, scene } = obs.get()
    if (!dropped.current && is && does === 'off' && isClassScene(scene)) {
      asked.current = true
      const answer = (ours) => ours || (asked.current = false)
      await obs.start(answer, { title: `Class - ${lesson?.title ?? ''}` })
    }
    setStarting(false)
  }

  if (!saved && !state.problem) return null
  return {
    rec,
    state,
    starting,
    stopped,
    wrongScene,
    childWork,
    classState: session?.state,
    /** Start Session: the class starts whatever OBS does. */
    startClass() {
      if (!going()) writeRecordings(store, [])
      setStopped(false)
      startSession()
      start()
    },
    /** Record, Record again and Record demo. */
    record() {
      if (!going()) return start()
      change(recordNow)
      return sync()
    },
    pause: () => change(pauseByHand),
    yourGo: () => change(yourGo),
    stop,
    lookAgain: obs.relink,
    /** In the presentation window, the one filmed; with none open, `here()` (this window's own). */
    async goLive(here) {
      const act = { do: 'live.start', taskId }
      const done = windowOpen.current && (await filmed.current.ask(act)).ok
      if (!done) here()
    },
    report: () => forReport(readRecordings(store), session),
  }
}
