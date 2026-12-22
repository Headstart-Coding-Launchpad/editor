import { useCallback, useEffect, useRef, useState } from 'react'
import { formatClock } from '../../shared/timeAgo'
import { loadYouTubeIframeApi } from './youTubeIframeApi'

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
 * in the task column in solo mode. It plays `part.start` to `part.end`, stops there and covers the
 * video (so YouTube's suggestions never show) with Watch again. Key it by task.
 *
 * Nothing plays by itself. The first tap has to land on YouTube's own frame (iPads refuse a play
 * asked for by the page), so the big ▶ lets taps through; once it has played, a shield over the
 * frame takes them (tap to pause), so a child never lands on YouTube.
 *
 * `placeRef` keeps the place for a remount (the task column folded and reopened, a tablet turned
 * round): `{ key, time }`. `turnText` is the line under Watch again.
 */
export default function RecordingPartPlayer({ videoId, part, placeRef, turnText }) {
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
    ask(playerRef, 'pauseVideo')
  }, [end, setPhase])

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
          controls: 0,
          disablekb: 1,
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
              if (!played) setPhase('ready')
              else if (data === PAUSED) setPhase('paused')
            }
          },
          onError: () => !cancelled && setPhase('error'),
        },
      })
    })
    return () => {
      cancelled = true
      const now = ask(playerRef, 'getCurrentTime')
      const midway = ['playing', 'paused'].includes(phaseRef.current) && now > start && now < end
      if (placeRef) placeRef.current = midway ? { key: placeKey, time: now } : null
      ask(playerRef, 'destroy')
      playerRef.current = null
    }
    // One player per part, and a new one for Try again (`attempt`).
  }, [videoId, start, end, placeKey, placeRef, attempt, setPhase, finish])

  // YouTube has no "reached this time" event, so the part's clock is read while it plays.
  useEffect(() => {
    if (phase !== 'playing') return undefined
    const timer = setInterval(() => {
      const now = ask(playerRef, 'getCurrentTime')
      if (typeof now !== 'number') return
      if (now < end) rewindingRef.current = false
      else if (!rewindingRef.current) return finish()
      setTime(rewindingRef.current ? start : Math.min(end, Math.max(start, now)))
    }, CLOCK_MS)
    return () => clearInterval(timer)
  }, [phase, start, end, finish])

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
    setPhase('playing')
    setTime(start)
    ask(playerRef, 'seekTo', start, true)
    ask(playerRef, 'playVideo')
  }
  const playOrPause = () =>
    ask(playerRef, phaseRef.current === 'playing' ? 'pauseVideo' : 'playVideo')

  const length = formatClock(Math.round(end - start))
  const title = '▶ Watch this part of the lesson'
  const started = phase === 'playing' || phase === 'paused'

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
            aria-label={big ? 'Make video smaller' : 'Make video bigger'}
          >
            {big ? '⤡' : '⤢'}
          </button>
          <button type="button" onClick={hide} aria-label="Hide video">
            &ndash;
          </button>
        </header>
        <div className="recording-part-video">
          {/* YT.Player() swaps the inner div for its iframe, so React only owns the outer one. */}
          <div key={attempt} className="recording-part-frame">
            <div ref={hostRef} />
          </div>
          {phase === 'ready' && (
            // Taps on the middle reach YouTube's frame; its links at the top and foot are covered.
            <div className="recording-part-cover recording-part-cover--ready">
              <span onClick={playOrPause} />
              <b aria-hidden="true">▶</b>
              <span onClick={playOrPause}>
                <i>{length}</i>
              </span>
            </div>
          )}
          {started && (
            <div className="recording-part-cover" onClick={playOrPause}>
              {phase === 'paused' && <b aria-hidden="true">▶</b>}
            </div>
          )}
          {phase === 'ended' && (
            <div className="recording-part-cover recording-part-cover--solid" role="status">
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
            <div className="recording-part-cover recording-part-cover--solid" role="status">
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

/** The task card with its video: 'column' (under the card), 'beside' or 'flow' (index.css). */
export function RecordingDock({ children, player, layout }) {
  if (!player) return children
  return (
    <div className={`recording-dock recording-dock--${layout}`}>
      {children}
      {player}
    </div>
  )
}
