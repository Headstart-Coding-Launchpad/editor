import { useEffect, useRef, useState } from 'react'
import ActivityCorrect from '../ui/ActivityCorrect.jsx'
import TypingHistoryLine from './TypingHistoryLine.jsx'
import { showsTypingHistory, typingHistoryForMode } from '../../shared/typingHistory.js'
import { normalizeKeyEvent } from '../../shared/input/index.js'
import { prefersReducedMotion } from '../../shared/motion.js'
import { useKeysOn } from './useKeysOn.js'
import {
  FALLING_ROUND_ID,
  aimedToken,
  bufferOnTrack,
  createFallingGame,
  fallingDurationMs,
  fallingResult,
  fallingScreen,
  stepFallingGame,
  typeFallingKey,
} from './fallingWords.js'

// The falling_words round. The game runs in memory (fallingWords.js); the activity state gets
// the small round result, written when a token is cleared or missed (discrete, so every tutor
// card sees it) and once more, with done, when the time runs out. It also gets `screen`, what is
// on the student's screen (fallingScreen), when a word appears or goes, on each key and pause, and
// every SCREEN_REFRESH_MS of play: a continuous change, sent only while the tutor watches, for
// the tutor's live copy (sketch OK'd 17 Dec 2026). The round pauses whenever the tab is hidden or
// the play area loses focus.

const MAX_FRAME_MS = 250
const SCREEN_REFRESH_MS = 1000

// requestAnimationFrame, with a timer fallback where there is none (some test environments).
const nextFrame = (callback) =>
  typeof window.requestAnimationFrame === 'function'
    ? window.requestAnimationFrame(callback)
    : window.setTimeout(() => callback(Date.now()), 16)
const cancelFrame = (id) =>
  typeof window.cancelAnimationFrame === 'function'
    ? window.cancelAnimationFrame(id)
    : window.clearTimeout(id)

function Stats({ result }) {
  return (
    <p className="act-row" aria-live="polite" data-testid="falling-stats">
      <span className="act-badge">Score {result.score ?? 0}</span>
      <span className="act-badge">Cleared {result.cleared ?? 0}</span>
      <span className="act-badge">Missed {result.missed ?? 0}</span>
      <span className="act-badge">Accuracy {Math.round((result.accuracy ?? 1) * 100)}%</span>
      <span className="act-badge">{result.cpm ?? 0} characters a minute</span>
    </p>
  )
}

// The falling tokens, on the student's play area or the tutor's copy; the one being typed is
// marked, with what has been typed of it.
function FallingTokens({ tokens, buffer, testId }) {
  const aimed = aimedToken(tokens, buffer)
  return tokens.map((token) => {
    const isAimed = aimed?.id === token.id
    return (
      <span
        key={token.id}
        className={`act-falling-token${isAimed ? ' act-falling-token--aimed' : ''}`}
        style={{ left: `${token.x * 100}%`, top: `calc(${token.y} * (100% - 2.2em))` }}
        data-testid={testId}
      >
        {isAimed ? (
          <>
            <span className="act-char--ok">{buffer}</span>
            {token.text.slice(buffer.length)}
          </>
        ) : (
          token.text
        )}
      </span>
    )
  })
}

// Tutor only (sketch OK'd 17 Dec 2026): the student's play area, redrawn from their last screen
// snapshot. Between snapshots the words keep falling at the speed the student's game gave them;
// a paused game stands still. The clock restarts only when the snapshot itself changes (not when
// some other part of the state does), timed by this tab, as the two clocks may differ. A playing
// game that sends nothing for STALE_AFTER_MS (the child's tab closed or asleep) stands still too,
// and says how long it has been.
const STALE_AFTER_MS = 3 * SCREEN_REFRESH_MS

function TutorScreen({ words, screen }) {
  const [since, setSince] = useState(0)
  const isPaused = !!screen.paused
  const content = JSON.stringify([screen.timeMs, screen.buffer, isPaused, screen.tokens])
  useEffect(() => {
    setSince(0)
    if (isPaused) return undefined
    const start = Date.now()
    const id = window.setInterval(() => setSince(Date.now() - start), 100)
    return () => window.clearInterval(id)
  }, [content, isPaused])
  const stale = !screen.paused && since >= STALE_AFTER_MS
  const fell = Math.min(since, STALE_AFTER_MS)
  const tokens = (Array.isArray(screen.tokens) ? screen.tokens : [])
    .map(([wordIndex, x, y, fallMs], i) => ({
      id: i,
      text: String(words[wordIndex] ?? ''),
      x: Number(x) || 0,
      y: Math.round((Number(y) + (fallMs > 0 ? fell / fallMs : 0)) * 1000) / 1000,
    }))
    .filter((token) => token.text && token.y < 1)
  const buffer = String(screen.buffer ?? '')
  return (
    <>
      <p className="act-falling-words-head" data-testid="falling-mirror-head">
        On their screen now ·{' '}
        {screen.paused
          ? '⚠ not clicked in (game paused)'
          : stale
            ? `⚠ no update for ${Math.floor(since / 1000)}s (their tab may be closed)`
            : '✓ clicked in, playing'}
      </p>
      <div className="act-falling-mirror" data-testid="falling-mirror">
        <FallingTokens tokens={tokens} buffer={buffer} testId="falling-mirror-token" />
      </div>
      <p className="act-falling-buffer" data-testid="falling-mirror-typed">
        <span className="act-edit-label">They typed: </span>
        <code>{buffer || ' '}</code>
      </p>
    </>
  )
}

// Tutor only (sketch OK'd 3 Dec 2026), with counts as words repeat; no counts: the plain list.
function TutorWordLists({ words, result }) {
  const count = (key, i) => result[key]?.[i] ?? 0
  const groups = result.gotByWord
    ? [
        ['missed', '✗ Missed (practise these)', '✗ ', (i) => count('missedByWord', i)],
        ['got', '✓ Got', '✓ ', (i) => count('gotByWord', i)],
        ['unseen', 'Not seen yet', '', (i) => +!(count('missedByWord', i) + count('gotByWord', i))],
      ]
    : [['all', null, '', () => 1]]
  return groups.map(([id, heading, mark, countOf]) => {
    const shown = words.map((word, i) => [word, countOf(i), i]).filter(([, n]) => n > 0)
    return shown.length ? (
      <div
        key={id}
        className={`act-falling-words act-falling-words--${id}`}
        data-testid={heading ? `falling-words-${id}` : undefined}
      >
        {heading && <p className="act-falling-words-head">{heading}</p>}
        {shown.map(([word, n, i]) => (
          <code key={i} className="act-falling-chip">
            {mark}
            {word}
            {n > 1 && <small>×{n}</small>}
          </code>
        ))}
      </div>
    ) : null
  })
}

export default function FallingWordsView({
  task,
  state,
  onChange,
  onSubmit,
  readOnly = false,
  teacher = false,
  device = {},
  // The student's typing history (src/shared/typingHistory.js), shown with `showHistory`.
  history = null,
}) {
  const saved = state?.items?.[FALLING_ROUND_ID] ?? {}
  const historyLine = (result, done) =>
    showsTypingHistory(task, null) ? (
      <TypingHistoryLine
        modeHistory={typingHistoryForMode(history, task?.mode)}
        result={result}
        finished={done}
      />
    ) : null
  const durationMs = fallingDurationMs(task)
  const [game, setGame] = useState(null)
  const [paused, setPaused] = useState(false)
  const [reducedMotion] = useState(() => prefersReducedMotion())
  const gameRef = useRef(null)
  const lastFrameRef = useRef(null)
  const areaRef = useRef(null)
  const panelRef = useRef(null)
  const submittedRef = useRef(false)
  const pausedRef = useRef(paused)
  pausedRef.current = paused
  // The last screen sent: its words, buffer and pause, and the game time it was taken at.
  const screenRef = useRef({ key: null, at: 0 })
  const playing = !!game && !game.over
  // This render's closures, for the effects below that must run only on a change of something else.
  const latestRef = useRef({})
  latestRef.current = { screenFor, save, onChange, state, readOnly, teacher }

  // "Clicked in" for the tutor's tile: the play area has the keys (only while playing). Not for
  // a round already over, until Play again.
  useKeysOn(panelRef, {
    enabled: !readOnly && !teacher && !device.virtualKeyboard,
    finished: !playing && !!saved.done,
    state,
    onChange,
  })

  // The screen to send for `next`, or undefined when the last one sent still holds. A finished
  // round sends null once: nothing is left to copy.
  function screenFor(next) {
    if (next.over) {
      if (screenRef.current.key === 'over') return undefined
      screenRef.current = { key: 'over', at: next.elapsedMs }
      return null
    }
    const isPaused = pausedRef.current
    const key = `${isPaused}|${next.buffer}|${next.tokens.map((t) => t.id).join(',')}`
    const fresh = next.elapsedMs - screenRef.current.at < SCREEN_REFRESH_MS
    if (key === screenRef.current.key && fresh) return undefined
    screenRef.current = { key, at: next.elapsedMs }
    return fallingScreen(next, isPaused)
  }

  function save(next, { result = true, screen } = {}) {
    onChange?.((prev) => ({
      ...(prev ?? { v: 1 }),
      ...(device.platform
        ? { device: { ...(prev?.device ?? {}), platform: device.platform } }
        : {}),
      ...(result
        ? { items: { ...(prev?.items ?? {}), [FALLING_ROUND_ID]: fallingResult(next) } }
        : {}),
      ...(screen !== undefined ? { screen } : {}),
    }))
  }

  // Applies a new game state; saves the result when something a teacher's card shows changed,
  // and the screen when what the student sees changed.
  function update(next) {
    const prev = gameRef.current
    gameRef.current = next
    setGame(next)
    const result =
      !prev || prev.cleared !== next.cleared || prev.missed !== next.missed || next.over
    const screen = screenFor(next)
    if (result || screen !== undefined) save(next, { result, screen })
    if (next.over && !submittedRef.current) {
      submittedRef.current = true
      onSubmit?.()
    }
  }

  // The frame loop runs only while playing and not paused.
  useEffect(() => {
    if (!playing || paused || readOnly) return undefined
    let frame = null
    lastFrameRef.current = null
    const tick = (now) => {
      const last = lastFrameRef.current ?? now
      lastFrameRef.current = now
      const current = gameRef.current
      if (!current || current.over) return
      update(stepFallingGame(current, Math.min(MAX_FRAME_MS, now - last)))
      frame = nextFrame(tick)
    }
    frame = nextFrame(tick)
    return () => cancelFrame(frame)
    // update() only reads refs and stable setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, paused, readOnly])

  // A screen left from a round this tab is no longer playing (a reload) is cleared, so the
  // tutor's copy never shows words that are not there.
  useEffect(() => {
    const now = latestRef.current
    if (now.readOnly || now.teacher || !now.state?.screen || gameRef.current) return
    now.onChange?.((prev) => (prev?.screen ? { ...prev, screen: null } : prev))
  }, [])

  // A pause (or carrying on) changes the tutor's copy straight away.
  useEffect(() => {
    const current = gameRef.current
    const now = latestRef.current
    if (readOnly || !current || current.over) return
    const screen = now.screenFor(current)
    if (screen !== undefined) now.save(current, { result: false, screen })
  }, [paused, readOnly])

  // The play area takes the keys as soon as a round starts.
  useEffect(() => {
    if (playing) areaRef.current?.focus?.({ preventScroll: true })
  }, [playing])

  // Pause when the student switches tab or window.
  useEffect(() => {
    if (!playing) return undefined
    const onVisibility = () => {
      if (document.hidden) setPaused(true)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [playing])

  function start() {
    submittedRef.current = false
    const fresh = createFallingGame({
      words: task?.words ?? [],
      durationMs,
      seed: Date.now(),
      reducedMotion,
    })
    setPaused(false)
    pausedRef.current = false
    gameRef.current = null // so the fresh round's empty result is always saved
    screenRef.current = { key: null, at: 0 }
    update(fresh)
    areaRef.current?.focus?.({ preventScroll: true })
  }

  function resume() {
    if (playing) setPaused(false)
  }

  function onKeyDown(domEvent) {
    if (!playing) return
    const event = normalizeKeyEvent(domEvent)
    if (event.key === 'Tab') return
    if (paused) setPaused(false)
    const { game: next, handled } = typeFallingKey(gameRef.current, event)
    if (handled) {
      domEvent.preventDefault()
      update(next)
    }
  }

  if (device.virtualKeyboard && !readOnly) {
    return (
      <div className="act-panel" data-testid="keyboard-activity">
        <p className="act-hint" role="status" data-testid="keyboard-needs-keyboard">
          ⌨️ This one needs a real keyboard: the on-screen keyboard hides most symbols.
        </p>
      </div>
    )
  }

  // Calm layout (sketch OK'd 21 Nov 2026). The student's play area is there from the start with
  // one big Start inside; before a round only the timer shows (no word list: the words are seen
  // as they fall), Score / Cleared / Missed only while playing. The tutor sees the word list and
  // the saved result (written on each clear or miss and at the end, so no words in flight).
  const result = game ? fallingResult(game) : saved
  const finished = game ? game.over : !!saved.done
  const tokens = game?.tokens ?? []
  // The tutor's live copy of the student's screen, while their round is playing.
  const mirror = readOnly && teacher && !finished && state?.screen ? state.screen : null
  const stats = (readOnly ? result.cleared != null : finished) && <Stats result={result} />
  const playingLine = readOnly && result.cleared != null && !finished && (
    <p role="status">
      Playing: {Math.round(Math.max(result.timeMs ?? 0, mirror?.timeMs ?? 0) / 1000)}s of{' '}
      {Math.round(durationMs / 1000)}s
    </p>
  )
  const justMissed =
    !reducedMotion && game?.lastEvent?.kind === 'missed' && game.elapsedMs - game.lastEvent.at < 300

  return (
    <div className="act-panel" data-testid="keyboard-activity" ref={panelRef}>
      <div className="act-falling-head">
        <p className="act-prompt">Type the falling words before they reach the bottom</p>
        {!readOnly && (game || !finished) && (
          <p className="act-row" aria-live="off">
            <span className="act-badge" data-testid="falling-time">
              ⏱ {Math.max(0, Math.ceil((durationMs - (game?.elapsedMs ?? 0)) / 1000))}s
            </span>
            {playing && (
              <>
                <span className="act-badge">Score {game.score}</span>
                <span className="act-badge">Cleared {game.cleared}</span>
                <span className="act-badge">Missed {game.missed}</span>
              </>
            )}
          </p>
        )}
      </div>
      {mirror && (
        <>
          <TutorScreen words={task?.words ?? []} screen={mirror} />
          {/* The scores straight under the copy, so they stay in view in the Student View. */}
          {stats}
          {playingLine}
        </>
      )}
      {readOnly && <TutorWordLists words={task?.words ?? []} result={teacher ? result : {}} />}
      {!readOnly && (
        <>
          <div
            ref={areaRef}
            className={`act-falling-area${justMissed ? ' act-falling-area--miss' : ''}`}
            role={playing ? 'application' : undefined}
            tabIndex={playing ? 0 : -1}
            aria-label="Falling words: type each word before it reaches the bottom"
            data-keyboard-practice={playing ? 'true' : undefined}
            data-testid="falling-area"
            onKeyDown={onKeyDown}
            onFocus={resume}
            onPointerDown={resume}
            onBlur={() => playing && setPaused(true)}
            onPaste={(e) => e.preventDefault()}
          >
            <FallingTokens tokens={tokens} buffer={game?.buffer ?? ''} testId="falling-token" />
            {paused && playing && (
              <div className="act-falling-paused" role="status">
                Paused: click here to carry on
              </div>
            )}
            {!playing && (
              <div className={`act-falling-paused${game ? '' : ' act-falling-paused--start'}`}>
                {game?.over && <span role="status">Time&apos;s up!</span>}
                <button
                  type="button"
                  className="btn-primary act-btn act-falling-start"
                  onClick={start}
                  data-testid="falling-start"
                >
                  {saved.cleared != null
                    ? 'Play again'
                    : `Start (${Math.round(durationMs / 1000)} seconds)`}
                </button>
              </div>
            )}
          </div>
          <p className="act-falling-buffer" aria-live="off">
            <span className="act-edit-label">You typed: </span>
            <code
              className={game && !bufferOnTrack(game) ? 'act-char--bad' : undefined}
              data-testid="falling-buffer"
            >
              {game?.buffer || ' '}
            </code>
          </p>
        </>
      )}
      {!playing && historyLine(result, finished)}
      {!mirror && stats}
      {!mirror && playingLine}
      {finished && <ActivityCorrect>Round complete!</ActivityCorrect>}
    </div>
  )
}
