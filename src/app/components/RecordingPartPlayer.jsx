import { useCallback, useEffect, useRef, useState } from 'react'
import { formatClock } from '../../shared/timeAgo'
import { loadYouTubeIframeApi } from './youTubeIframeApi'
import { getTaskRecording } from '../../shared/recordingPart'

// The YouTube player states used here (YT.PlayerState).
const ENDED = 0
const PLAYING = 1
const PAUSED = 2
const BUFFERING = 3
const CLOCK_MS = 200

// A call the player may not be ready for (still loading, or already gone).
function ask(playerRef, method, ...args) {
  try {
    return playerRef.current?.[method]?.(...args)
  } catch {
    return undefined
  }
}

/**
 * One task's part of the lesson recording (`recordingPart`, src/shared/recordingPart.js), docked
 * in the task column in solo mode. It plays `part.start` to `part.end`, stops there and shows
 * Watch again in the player's place (so YouTube's suggestions never show). Key it by task.
 *
 * Nothing of ours ever sits over the YouTube player, and it keeps its own controls (YouTube's
 * terms: no overlays, at least 200px each way). Nothing plays by itself.
 *
 * The first play of a part (`openedKey`, remembered in `openedRef`) opens the big view, because
 * code in the video is unreadable docked: the same frame resized, so it goes on playing.
 * `placeRef` keeps the place for a remount (the task column folded and reopened, a tablet turned
 * round): `{ key, time }`. `turnText` is the line under Watch again.
 */
export default function RecordingPartPlayer(props) {
  const { videoId, part, placeRef, openedRef, openedKey, turnText } = props
  const { start, end } = part
  const placeKey = `${videoId}:${start}:${end}`
  // On a landscape phone there is no room to dock: a pill that opens the big view.
  const [compact] = useState(() => !!window.matchMedia?.('(max-height: 500px)')?.matches)
  const [view, setView] = useState(compact ? 'hidden' : 'docked') // 'docked' | 'big' | 'hidden'
  const [phase, setPhaseState] = useState('ready') // ready | playing | paused | ended | error
  const [time, setTime] = useState(start)
  const [attempt, setAttempt] = useState(0)
  const hostRef = useRef(null)
  const playerRef = useRef(null)
  const phaseRef = useRef('ready')
  // Watch again: the clock still reads the end until YouTube has moved, which is not a new end.
  const rewindingRef = useRef(false)

  const setPhase = useCallback((next) => {
    phaseRef.current = next
    setPhaseState(next)
  }, [])
  const finish = useCallback(() => {
    setPhase('ended')
    setTime(end)
    if (placeRef) placeRef.current = null
    ask(playerRef, 'pauseVideo')
  }, [end, placeRef, setPhase])

  useEffect(() => {
    let cancelled = false
    let played = false
    const saved = placeRef?.current
    const from = saved?.key === placeKey ? saved.time : start
    setTime(from)
    setPhase('ready')
    loadYouTubeIframeApi().then((YT) => {
      if (cancelled) return
      if (!YT || !hostRef.current) {
        setPhase('error')
        return
      }
      playerRef.current = new YT.Player(hostRef.current, {
        videoId,
        width: '100%',
        height: '100%',
        host: 'https://www.youtube-nocookie.com',
        playerVars: {
          start: Math.floor(from),
          end: Math.ceil(end),
          fs: 0,
          iv_load_policy: 3,
          playsinline: 1,
          rel: 0,
          enablejsapi: 1,
        },
        events: {
          onStateChange: ({ data }) => {
            if (cancelled) return
            const now = phaseRef.current
            const starting = data === PLAYING || (data === BUFFERING && now === 'ready')
            if (starting && !openedRef.current.has(openedKey)) {
              openedRef.current.add(openedKey)
              setView('big')
            }
            if (data === PLAYING) {
              played = true
              // Never on past the end by itself: only Watch again leaves 'ended'.
              if (now === 'ended') ask(playerRef, 'pauseVideo')
              else setPhase('playing')
            } else if (data === ENDED) {
              if (now !== 'ended') finish()
            } else if (data === BUFFERING) {
              // The first tap took, on a slow connection: show it at once, so no second tap.
              if (now === 'ready') setPhase('playing')
            } else if (now === 'playing') {
              // Refused before it ever played (an iPad): back to a tap on YouTube's own frame.
              if (!played) {
                openedRef.current.delete(openedKey) // It never played: still a first play.
                setPhase('ready')
              } else if (data === PAUSED) setPhase('paused')
            }
          },
          onError: () => !cancelled && setPhase('error'),
        },
      })
    })
    return () => {
      cancelled = true
      const now = ask(playerRef, 'getCurrentTime')
      // A player never played has no place of its own: keep the one it was given.
      if (placeRef && ['playing', 'paused'].includes(phaseRef.current)) {
        placeRef.current = now > start && now < end ? { key: placeKey, time: now } : null
      }
      ask(playerRef, 'destroy')
      playerRef.current = null
    }
    // One player per part, and a new one for Try again (`attempt`).
  }, [videoId, start, end, placeKey, placeRef, openedRef, openedKey, attempt, setPhase, finish])

  // YouTube has no "reached this time" event, so the part's clock is read once it has played,
  // paused too: its own seek bar can leave the part.
  const started = phase === 'playing' || phase === 'paused'
  useEffect(() => {
    if (!started) return undefined
    const timer = setInterval(() => {
      const now = ask(playerRef, 'getCurrentTime')
      if (typeof now !== 'number') return
      if (now < end) rewindingRef.current = false
      else if (!rewindingRef.current) return finish()
      if (now < start - 1) ask(playerRef, 'seekTo', start, true)
      setTime(rewindingRef.current ? start : Math.min(end, Math.max(start, now)))
    }, CLOCK_MS)
    return () => clearInterval(timer)
  }, [started, start, end, finish])

  const hide = useCallback(() => {
    ask(playerRef, 'pauseVideo')
    setView('hidden')
  }, [])
  const leaveBig = useCallback(() => (compact ? hide() : setView('docked')), [compact, hide])

  const big = view === 'big'
  useEffect(() => {
    if (!big) return undefined
    const onKey = (event) => event.key === 'Escape' && leaveBig()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [big, leaveBig])

  function watchAgain() {
    rewindingRef.current = true
    if (placeRef) placeRef.current = null
    setPhase('playing')
    setTime(start)
    ask(playerRef, 'seekTo', start, true)
    ask(playerRef, 'playVideo')
  }
  const playOrPause = () =>
    ask(playerRef, phaseRef.current === 'playing' ? 'pauseVideo' : 'playVideo')

  const length = formatClock(Math.round(end - start))
  const title = '▶ Watch this part of the lesson'
  const carded = phase === 'ended' || phase === 'error'

  return (
    <>
      {view === 'hidden' && (
        <button
          type="button"
          className="recording-part-pill"
          onClick={() => setView(compact ? 'big' : 'docked')}
        >
          ▶ Watch this part · {length}
        </button>
      )}
      {big && <div className="recording-part-backdrop" />}
      <section
        aria-label={title}
        className={`recording-part${big ? ' recording-part--big' : ''}`}
        hidden={view === 'hidden'}
      >
        <header className="recording-part-header">
          <h3>{title}</h3>
          <button
            type="button"
            onClick={() => (big ? leaveBig() : setView('big'))}
            // The end card has its own Back to my task.
            aria-label={big ? (carded ? 'Make video smaller' : undefined) : 'Make video bigger'}
          >
            {big ? (carded ? '⤡' : '⤡ Back to my task') : '⤢'}
          </button>
          <button type="button" onClick={hide} aria-label="Hide video">
            &ndash;
          </button>
        </header>
        <div className="recording-part-video">
          {/* YT.Player() swaps the inner div for its iframe, so React only owns the outer one. */}
          <div key={attempt} className="recording-part-frame" hidden={carded}>
            <div ref={hostRef} />
          </div>
          {phase === 'ended' && (
            <div className="recording-part-card" role="status">
              <strong>That&apos;s the end of this part 👍</strong>
              <button type="button" onClick={watchAgain}>
                ↺ Watch again
              </button>
              {big ? (
                <button type="button" className="recording-part-back" onClick={leaveBig}>
                  Back to my task
                </button>
              ) : (
                turnText && <span>{turnText}</span>
              )}
            </div>
          )}
          {phase === 'error' && (
            <div className="recording-part-card" role="status">
              <strong>The video can&apos;t load right now.</strong>
              <button type="button" onClick={() => setAttempt((count) => count + 1)}>
                Try again
              </button>
            </div>
          )}
        </div>
        <footer className="recording-part-footer">
          {phase === 'ended' ? (
            <p>
              <b>Finished</b> {length} / {length}
            </p>
          ) : (
            phase !== 'error' && (
              <button
                type="button"
                onClick={playOrPause}
                aria-label={phase === 'playing' ? 'Pause video' : 'Play video'}
              >
                {phase === 'playing' ? '❚❚' : '▶'}
              </button>
            )
          )}
          {phase === 'ready' && (
            <p>
              <b>This part is {length}</b> <span>tap ▶ to start</span>
            </p>
          )}
          {started && (
            <>
              <progress aria-hidden="true" max={end - start} value={time - start} />
              <p>
                {formatClock(time - start)} / {length}
              </p>
            </>
          )}
        </footer>
      </section>
    </>
  )
}

/** Solo: this task's player, or null. Folding its column away and back keeps its place. */
// eslint-disable-next-line react-refresh/only-export-components -- a hook beside its component
export function useTaskRecording({ task, recordingUrl, off, turnText }) {
  const placeRef = useRef(null)
  const openedRef = useRef(new Set()) // Tasks whose video has had its first, big, play.
  const recording = off ? null : getTaskRecording(task, recordingUrl)
  return (
    recording && (
      <RecordingPartPlayer
        key={`recording-${task.id}`}
        {...recording}
        placeRef={placeRef}
        openedRef={openedRef}
        openedKey={task.id}
        turnText={turnText}
      />
    )
  )
}

/** The task card with its video: 'column' (under the card), 'beside' or 'flow' (index.css). */
export function RecordingDock({ children, player, layout, style }) {
  if (!player) return children
  return (
    <div className={`recording-dock recording-dock--${layout}`} style={style}>
      {children}
      {player}
    </div>
  )
}
