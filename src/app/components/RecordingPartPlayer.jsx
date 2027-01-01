import { useCallback, useEffect, useRef, useState } from 'react'
import { formatClock } from '../../shared/timeAgo'
import { loadYouTubeIframeApi } from './youTubeIframeApi'
import { getTaskRecording } from '../../shared/recordingPart'
import { RecordingPartBar, RecordingPartSpeeds } from './RecordingPartControls'

// The YouTube player states used here (YT.PlayerState).
const ENDED = 0
const PLAYING = 1
const PAUSED = 2
const BUFFERING = 3
const CLOCK_MS = 200
const SPEEDS = [0.75, 1, 1.25, 1.5]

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
 * With `part.pause` it is two parts (`ending` is which): the intro stops there for the child's go
 * (a card in the player's place), and "Watch how it's done" plays the rest big. It is quiet until
 * `passed`. `goneRef` remembers for this visit which part each task has finished.
 *
 * The first play of a part (`openedKey`, remembered in `openedRef`) opens the big view, because
 * code in the video is unreadable docked: the same frame resized, so it goes on playing.
 * `placeRef` keeps the place for a remount (the task column folded and reopened, a tablet turned
 * round): `{ key, time, ending }`. `memoRef` keeps how it looked. `turnText` is the line under
 * Watch again. `noRun`: nothing here can be run or checked, so the ending is offered big.
 * `rateRef` keeps the child's speed for the next task's player.
 */
export default function RecordingPartPlayer(props) {
  const { videoId, part, placeRef, openedRef, goneRef, openedKey, turnText } = props
  const { passed, hasCheck, noRun, onNext, memoRef, rateRef } = props
  const { start, pause, end } = part
  const two = pause != null
  const placeKey = `${videoId}:${start}:${pause}:${end}`
  const saved = placeRef?.current?.key === placeKey ? placeRef.current : null
  // A tablet turned round remounts the player in the same commit, so this is read before the old
  // one is gone. A later return (`left`) keeps the view only: nothing plays by itself.
  const [was] = useState(() =>
    memoRef?.current?.key === openedKey ? { ...memoRef.current } : null
  )
  const live = !was?.left && ['playing', 'paused'].includes(was?.phase)
  const gone = two && !saved && !live ? goneRef?.current.get(openedKey) : undefined // 'go' | 'done'
  const [ending, setEndingState] = useState(
    live ? was.ending : saved ? !!saved.ending : gone === 'done'
  )
  const endingRef = useRef(ending)
  // Where the part now playing starts and stops.
  const from = ending ? pause : start
  const to = two && !ending ? pause : end
  // The intro has only just stopped, in the big view: "Your turn!", once.
  const [fresh, setFresh] = useState(!!was?.fresh)
  const [tapped, setTapped] = useState(false) // Our start button: iPad may refuse it.
  // On a landscape phone there is no room to dock: a pill that opens the big view.
  const [compact] = useState(() => !!window.matchMedia?.('(max-height: 500px)')?.matches)
  const [view, setView] = useState(() => {
    if (was && !(compact && was.view === 'docked')) return was.view
    return compact ? 'hidden' : 'docked' // or 'big'
  })
  const resumeRef = useRef(live && was.phase === 'playing' && view !== 'hidden')
  const [phase, setPhaseState] = useState(gone ? 'ended' : 'ready') // | playing | paused | error
  const [time, setTime] = useState(from)
  const [attempt, setAttempt] = useState(0)
  const hostRef = useRef(null)
  const playerRef = useRef(null)
  const phaseRef = useRef(phase)
  // Watch again: the clock still reads the end until YouTube has moved, which is not a new end.
  const rewindingRef = useRef(false)
  // Where the child's bar has sent the video: `held` while it is moving, else waited for `until`.
  const seekRef = useRef(null)
  const [rate, setRate] = useState(1)
  const [rates, setRates] = useState([]) // Those of ours this video can play at.
  const [speedsOpen, setSpeedsOpen] = useState(false)
  const speedRef = useRef(null)

  const setPhase = useCallback((next) => {
    phaseRef.current = next
    setPhaseState(next)
  }, [])
  const setEnding = useCallback((next) => {
    endingRef.current = next
    setEndingState(next)
  }, [])
  const finish = useCallback(() => {
    setPhase('ended')
    setSpeedsOpen(false)
    if (two) goneRef?.current.set(openedKey, endingRef.current ? 'done' : 'go')
    setFresh(two && !endingRef.current)
    if (placeRef) placeRef.current = null
    ask(playerRef, 'pauseVideo')
  }, [two, goneRef, openedKey, placeRef, setPhase])

  useEffect(() => {
    let cancelled = false
    let played = false
    const place = placeRef?.current
    const at = place?.key === placeKey ? place.time : endingRef.current ? pause : start
    setTime(at)
    setRate(1)
    // A part already finished this visit comes back to its card.
    if (!two || phaseRef.current !== 'ended') setPhase('ready')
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
          start: Math.floor(at),
          end: Math.ceil(end),
          fs: 0,
          iv_load_policy: 3,
          playsinline: 1,
          rel: 0,
          enablejsapi: 1,
        },
        events: {
          onReady: ({ target }) => {
            if (!cancelled && resumeRef.current) target.playVideo()
            resumeRef.current = false
          },
          onStateChange: ({ data }) => {
            if (cancelled) return
            const now = phaseRef.current
            const starting = data === PLAYING || (data === BUFFERING && now === 'ready')
            if (starting && !openedRef.current.has(openedKey)) {
              openedRef.current.add(openedKey)
              setView('big')
            }
            if (data === PLAYING) {
              if (!played && rateRef.current !== 1)
                ask(playerRef, 'setPlaybackRate', rateRef.current)
              played = true
              const can = ask(playerRef, 'getAvailablePlaybackRates') ?? []
              setRates(SPEEDS.filter((speed) => can.includes(speed)))
              // Never on past the end by itself: only Watch again leaves 'ended'.
              if (now === 'ended') ask(playerRef, 'pauseVideo')
              else setPhase('playing')
            } else if (data === ENDED) {
              if (now !== 'ended' && !seekRef.current?.held) finish()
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
          onPlaybackRateChange: ({ data }) => {
            if (cancelled) return
            rateRef.current = data
            setRate(data)
          },
          onError: () => !cancelled && setPhase('error'),
        },
      })
    })
    return () => {
      cancelled = true
      if (memoRef?.current) memoRef.current.left = true
      const now = ask(playerRef, 'getCurrentTime')
      // A player never played has no place of its own: keep the one it was given.
      if (placeRef && ['playing', 'paused'].includes(phaseRef.current)) {
        const ending = endingRef.current
        const inside = now > (ending ? pause : start) && now < end
        placeRef.current = inside ? { key: placeKey, time: now, ending } : null
      }
      ask(playerRef, 'destroy')
      playerRef.current = null
    }
    // One player per part, and a new one for Try again (`attempt`).
  }, [
    videoId,
    start,
    pause,
    end,
    two,
    placeKey,
    placeRef,
    openedRef,
    openedKey,
    memoRef,
    rateRef,
    attempt,
    setPhase,
    finish,
  ])

  useEffect(() => {
    if (memoRef) memoRef.current = { key: openedKey, view, phase, ending, fresh }
  }, [memoRef, openedKey, view, phase, ending, fresh])

  // YouTube has no "reached this time" event, so the part's clock is read once it has played,
  // paused too: its own seek bar can leave the part.
  const started = phase === 'playing' || phase === 'paused'
  useEffect(() => {
    seekRef.current = null
    if (!started) return undefined
    const timer = setInterval(() => {
      const now = ask(playerRef, 'getCurrentTime')
      if (typeof now !== 'number') return
      const seek = seekRef.current
      // Held at the end of the bar, the video plays on: back, never into the next part.
      if (seek?.held) return now >= to && ask(playerRef, 'seekTo', seek.at, false)
      if (seek && Math.abs(now - seek.at) > 1 && Date.now() < seek.until) return
      seekRef.current = null
      if (now < to) rewindingRef.current = false
      else if (!rewindingRef.current) return finish()
      if (now < from - 1) ask(playerRef, 'seekTo', from, true)
      setTime(rewindingRef.current ? from : Math.min(to, Math.max(from, now)))
    }, CLOCK_MS)
    return () => clearInterval(timer)
  }, [started, from, to, finish])

  const hide = useCallback(() => {
    ask(playerRef, 'pauseVideo')
    setView('hidden')
  }, [])
  const leaveBig = useCallback(() => {
    setFresh(false)
    if (compact) hide()
    else setView('docked')
  }, [compact, hide])

  const big = view === 'big'
  useEffect(() => {
    if (!big) return undefined
    const onKey = (event) => event.key === 'Escape' && leaveBig()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [big, leaveBig])

  /** Play a part from its start: the intro where it is, the ending (`toEnding`) big. */
  function watch(toEnding = false) {
    const at = toEnding ? pause : start
    rewindingRef.current = true
    if (placeRef) placeRef.current = null
    setEnding(toEnding)
    setFresh(false)
    if (toEnding) setView('big')
    setPhase('playing')
    setTime(at)
    ask(playerRef, 'seekTo', at, true)
    ask(playerRef, 'playVideo')
  }
  /** The bar is moving: the video follows, short of the end so that it can't finish the part. */
  function slide(seconds) {
    // Already in the last second: a move forward must not take it back.
    const cap = Math.max(from, to - 1, Math.min(time, to - 0.1))
    const at = Math.min(cap, from + Math.max(0, seconds))
    seekRef.current = { at, held: true }
    setTime(at)
    ask(playerRef, 'seekTo', at, false)
  }
  function drop() {
    if (!seekRef.current?.held) return
    const { at } = seekRef.current
    seekRef.current = { at, until: Date.now() + 3000 }
    ask(playerRef, 'seekTo', at, true)
  }
  function pickSpeed(speed) {
    ask(playerRef, 'setPlaybackRate', speed)
    setSpeedsOpen(false)
    speedRef.current?.focus()
  }
  const playOrPause = () =>
    ask(playerRef, phaseRef.current === 'playing' ? 'pauseVideo' : 'playVideo')

  const clock = (seconds) => formatClock(Math.round(seconds))
  const length = clock(to - from)
  const title = '▶ Watch this part of the lesson'
  const carded = phase === 'ended' || phase === 'error'
  const inGo = two && !ending && phase === 'ended'
  const done = two && ending && phase === 'ended'
  // The child's code has passed and the ending is still to come.
  const due = two && passed && !ending
  const howItsDone = two && `▶ Watch how it’s done · ${clock(end - pause)}`
  const choice = (label, onClick, style = 'quiet') => (
    <button type="button" className={`recording-part-${style}`} onClick={onClick}>
      {label}
    </button>
  )
  const again = (label) => choice(`↺ ${label}`, () => watch())
  const offer = (label, onClick, note) => (
    <div className="recording-part-offer">
      {choice(label, onClick, 'primary')}
      {note && <span>{note}</span>}
    </div>
  )

  return (
    <>
      {view === 'hidden' && (
        <button
          type="button"
          className="recording-part-pill"
          onClick={() => (due ? watch(true) : setView(compact ? 'big' : 'docked'))}
        >
          {due ? howItsDone : `▶ Watch this part · ${clock(end - start)}`}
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
          {inGo && (
            <div className="recording-part-card" role="status">
              {fresh && big && !passed ? (
                <>
                  <strong>Your turn!</strong>
                  <span>Have a go. The rest of the lesson waits for you.</span>
                  {choice('Start my go', leaveBig, 'primary')}
                  {again('Watch that again')}
                </>
              ) : passed ? (
                <>
                  <strong>{hasCheck ? 'Your code works! 🎉' : 'Ready for the next bit?'}</strong>
                  {choice(howItsDone, () => watch(true), 'primary')}
                  {again('Watch the start again')}
                </>
              ) : (
                <>
                  <strong>Your turn! Have a go.</strong>
                  {again('Watch the start again')}
                  {choice(howItsDone, () => watch(true), noRun ? 'primary' : 'quiet')}
                </>
              )}
            </div>
          )}
          {done && (
            <div className="recording-part-card" role="status">
              <strong>That part is finished!</strong>
              {onNext
                ? choice('Next task →', onNext, 'primary')
                : big && choice('Back to my task', leaveBig, 'primary')}
              {choice('↺ Watch how it’s done again', () => watch(true))}
              {again('Watch the start again')}
            </div>
          )}
          {!two && phase === 'ended' && (
            <div className="recording-part-card" role="status">
              <strong>That&apos;s the end of this part 👍</strong>
              <button type="button" onClick={() => watch()}>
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
        {two &&
          phase === 'ready' &&
          offer(
            ending || passed ? howItsDone : `▶ Start the video · ${length}`,
            () => {
              setTapped(true)
              if (due) watch(true)
              else ask(playerRef, 'playVideo')
            },
            tapped && 'If it doesn’t start, tap ▶ on the video.'
          )}
        {due && started && offer(howItsDone, () => watch(true))}
        <footer
          className="recording-part-footer"
          hidden={two && (phase === 'ready' || phase === 'ended')}
        >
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
              <RecordingPartBar at={time - from} length={to - from} onSlide={slide} onDrop={drop} />
              <p>
                {formatClock(time - from)} / {length}
              </p>
              {rates.length > 1 && (
                <button
                  ref={speedRef}
                  type="button"
                  className="recording-part-speed"
                  aria-label={`Speed ${rate}x`}
                  aria-expanded={speedsOpen}
                  onClick={() => setSpeedsOpen(!speedsOpen)}
                >
                  <span>Speed </span>
                  {rate}x {speedsOpen ? '▴' : '▾'}
                </button>
              )}
            </>
          )}
        </footer>
        {started && speedsOpen && rates.length > 1 && (
          <RecordingPartSpeeds rates={rates} rate={rate} onPick={pickSpeed} />
        )}
        {/* Docked and playing, the video needs the room: the steps wait. */}
        {two && (big || !started) && (
          <RecordingSteps at={done ? 4 : ending || passed ? 3 : phase === 'ended' ? 2 : 1} />
        )}
      </section>
    </>
  )
}

/** "1 Watch · 2 Your go · 3 How it's done": the step the child is `at`, the ones before ticked. */
function RecordingSteps({ at }) {
  return (
    <ol className="recording-part-steps">
      {['Watch', 'Your go', 'How it’s done'].map((name, index) => (
        <li key={name} aria-current={at === index + 1 ? 'step' : undefined}>
          {at > index + 1 ? '✓' : index + 1} {name}
        </li>
      ))}
    </ol>
  )
}

/** Solo: this task's player, or null. Folding its column away and back keeps its place. */
// eslint-disable-next-line react-refresh/only-export-components -- a hook beside its component
export function useTaskRecording(options) {
  const { task, recordingUrl, cs, isQuizLike, useSideExplainer, runWord } = options
  const off = cs.inPersonalSandbox || options.isViewingCompletionScreen
  const placeRef = useRef(null)
  const goneRef = useRef(new Map()) // Two parts: 'go' or 'done', by task.
  const openedRef = useRef(new Set()) // Tasks whose video has had its first, big, play.
  const memoRef = useRef(null) // How the player looked: view and phase, for a remount.
  const rateRef = useRef(1) // The speed they chose, for the next task's player.
  const recording = off ? null : getTaskRecording(task, recordingUrl)
  if (!recording) return recording
  const press = task.interactionMode === 'submit' ? 'Submit' : runWord
  // Two parts: the ending turns big on a pass; with nothing to pass, once a Run has finished.
  // With nothing to run either, it is offered big from the start of their go.
  const canRun = !options.moduleCaps?.noRunSignal && !options.isInformationTask
  // A Roblox task's check is the Studio panel's: it never passes here.
  const checked = task.check && !options.moduleCaps?.studioPanel
  const hasCheck = !!(checked || task.tests?.length || isQuizLike)
  return (
    <RecordingPartPlayer
      key={`recording-${task.id}`}
      {...recording}
      placeRef={placeRef}
      openedRef={openedRef}
      memoRef={memoRef}
      goneRef={goneRef}
      rateRef={rateRef}
      openedKey={task.id}
      turnText={`Now it's your turn${useSideExplainer ? `. Press ${press}` : ''}!`}
      hasCheck={hasCheck}
      passed={hasCheck ? !!cs.checkPassed : !!cs.runStatus}
      noRun={!hasCheck && !canRun}
      onNext={options.onNextTask}
    />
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
