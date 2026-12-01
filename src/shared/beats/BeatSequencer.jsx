import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { beatGain, DEFAULT_BEAT_VOLUME, useBeatSound } from './beatSoundSettings.js'
import { BEAT_NOISES, describeBeatSong, stepHit } from './patterns.js'
import { installBeatAudioUnlock, playBeat, playNoise, setBeatGain } from './player.js'
import { downloadWav, renderBeatWav, tooLongToSave, TOO_LONG_TO_SAVE } from './render.js'

/**
 * Beat Maker's step sequencer (docs/authoring/beats.md), shown in the Stage pane when a run
 * called play(): each pattern a row of squares, lit where there's an x, with a playhead sweeping
 * across in time. The grid is enough on its own: with the sound off everything can still be seen.
 *
 * - `song`: readBeatSong's `{ parts, autoPlay }`.
 * - `autoPlay`: start playing as soon as it shows (the student's own Run). Never on the tutor's
 *   views, so a class of beats doesn't play at once.
 * - `controls`: 'full' (Play/Stop, sound on/off, volume, Save my beat), 'play' (Play/Stop and
 *   sound on/off: the tutor's modal and Show it), or 'none' (the tutor's small card).
 *   'full' also has the 🐮 Noises list: tap a noise to hear it and see how to type it.
 */
const INSTRUMENT_COLOURS = Object.freeze({
  kick: '#e11d48',
  snare: '#f59e0b',
  hat: '#0ea5e9',
  clap: '#8b5cf6',
})
const NOISE_BY_NAME = Object.fromEntries(BEAT_NOISES.map((noise) => [noise.name, noise]))

const NUMBERS_UP_TO = 32

export default function BeatSequencer({ song, autoPlay = false, controls = 'full', compact }) {
  const { muted, volume, setMuted, setVolume } = useBeatSound()
  const [position, setPosition] = useState(null)
  const [playing, setPlaying] = useState(false)
  const [silent, setSilent] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  // Where the Noises list shows (fixed, so the Stage pane can't clip it), or null when closed.
  const [noisesAt, setNoisesAt] = useState(null)
  const noisesButtonRef = useRef(null)
  const handleRef = useRef(null)
  const gainRef = useRef(beatGain({ muted, volume }))
  gainRef.current = beatGain({ muted, volume })
  const description = useMemo(() => describeBeatSong(song), [song])

  useEffect(() => {
    installBeatAudioUnlock()
  }, [])

  const stop = useCallback(() => {
    handleRef.current?.stop()
    handleRef.current = null
  }, [])

  const start = useCallback(() => {
    stop()
    if (!song?.parts?.length) return
    setPlaying(true)
    setSilent(false)
    let handle = null
    handle = playBeat(song, {
      gain: gainRef.current,
      onStep: setPosition,
      onSound: (audible) => setSilent(!audible),
      onEnd: () => {
        if (handle && handleRef.current === handle) handleRef.current = null
        setPlaying(false)
        setPosition(null)
      },
    })
    handleRef.current = handle
  }, [song, stop])

  // A new run's beat plays straight away; leaving the task, a new Run or Stop (which all take
  // the beat away) stops it.
  useEffect(() => {
    if (autoPlay && song?.autoPlay) start()
    return stop
  }, [autoPlay, song, start, stop])

  useEffect(() => {
    if (handleRef.current) setBeatGain(beatGain({ muted, volume }))
  }, [muted, volume])

  const closeNoises = useCallback((refocus) => {
    setNoisesAt(null)
    if (refocus) noisesButtonRef.current?.focus({ preventScroll: true })
  }, [])

  function turnSoundOn() {
    setMuted(false)
    if (!(volume > 0)) setVolume(DEFAULT_BEAT_VOLUME)
  }

  async function save() {
    if (tooLongToSave(song)) return setSaveError(TOO_LONG_TO_SAVE)
    setSaving(true)
    setSaveError('')
    try {
      const bytes = await renderBeatWav(song)
      if (bytes) downloadWav(bytes, 'my-beat.wav')
      else setSaveError("This browser can't save sound files.")
    } catch {
      setSaveError("Your beat couldn't be saved. Try again.")
    } finally {
      setSaving(false)
    }
  }

  if (!song?.parts?.length) return null
  const showNumbers = !compact && song.parts.every((part) => part.length <= NUMBERS_UP_TO)
  // The tutor's small card is 64px high (4px padding each end, 1px gaps): rows shrink to fit.
  const rows = song.parts.reduce((total, part) => total + part.rows.length, 0)
  const fit = controls === 'none' ? Math.max(1, Math.min(11, (57 - rows) / rows)) : undefined
  const status = !playing
    ? song.autoPlay
      ? ''
      : 'stop() ended this beat. Press Play to hear it anyway.'
    : muted
      ? 'Sound is off: watch the grid.'
      : silent
        ? 'No sound yet: press Play again to hear it.'
        : ''

  return (
    <div style={s.wrap} data-testid="beat-sequencer">
      {controls !== 'none' && (
        <div style={s.toolbar(controls)}>
          <button
            type="button"
            className="btn-ghost-outline"
            style={{ ...s.button, ...(playing ? s.buttonOn : null) }}
            onClick={playing ? stop : start}
            data-testid="beat-play"
          >
            {playing ? '■ Stop' : '▶ Play'}
          </button>
          <button
            type="button"
            className="btn-ghost-outline"
            style={s.button}
            aria-pressed={!muted}
            onClick={() => setMuted(!muted)}
            title={muted ? 'Turn the beat sound on' : 'Turn the beat sound off'}
            data-testid="beat-mute"
          >
            {muted ? '🔇 Sound off' : '🔊 Sound on'}
          </button>
          {controls === 'full' && (
            <>
              <label className="beat-after-noises" style={s.volume}>
                <span style={s.volumeLabel}>Volume</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={Math.round(volume * 100)}
                  onChange={(event) => setVolume(Number(event.target.value) / 100)}
                  disabled={muted}
                  aria-label="Beat volume"
                  style={s.slider}
                />
              </label>
              <button
                type="button"
                className="btn-ghost-outline beat-after-noises"
                style={s.button}
                onClick={save}
                disabled={saving}
                data-testid="beat-save"
              >
                {saving ? 'Saving…' : '💾 Save my beat'}
              </button>
              <button
                type="button"
                className="btn-ghost-outline"
                style={s.noisesButton}
                aria-label="Noises"
                title="Noises"
                ref={noisesButtonRef}
                aria-expanded={!!noisesAt}
                onClick={(event) => setNoisesAt(noisesAt ? null : placeNoises(event.currentTarget))}
                data-testid="beat-noises"
              >
                🐮<span className="beat-noises-word"> Noises</span>
              </button>
            </>
          )}
        </div>
      )}
      {noisesAt && controls === 'full' && (
        <NoiseList
          at={noisesAt}
          gain={gainRef.current}
          buttonRef={noisesButtonRef}
          onTurnOn={turnSoundOn}
          onClose={closeNoises}
        />
      )}
      {(status || saveError) && (
        <p style={s.status} aria-live="polite">
          {saveError || status}
        </p>
      )}
      <div style={fit ? s.cardParts : s.parts} role="img" aria-label={description}>
        {song.parts.map((part, partIndex) => (
          <BeatPart
            key={partIndex}
            part={part}
            heading={song.parts.length > 1 ? `Part ${partIndex + 1} · tempo ${part.tempo}` : null}
            tempoNote={song.parts.length > 1 ? null : `tempo ${part.tempo}`}
            playStep={position && position.part === partIndex ? position.step : null}
            showNumbers={showNumbers}
            compact={compact}
            fit={fit}
          />
        ))}
      </div>
    </div>
  )
}

// Under the Noises button, or above it when there's no room below (a tablet's lower Stage), always
// inside the screen: a window too short for either gets its whole height. The list scrolls.
function placeNoises(button) {
  const box = button.getBoundingClientRect()
  const { innerWidth, innerHeight } = window
  const width = Math.min(420, innerWidth - 16)
  const left = Math.max(8, Math.min(box.right - width, innerWidth - width - 8))
  const below = innerHeight - box.bottom - 14
  const above = box.top - 14
  if (below >= 332 || (below >= above && below >= 200))
    return { left, width, top: box.bottom + 6, maxHeight: below }
  if (above >= 200) return { left, width, bottom: innerHeight - box.top + 6, maxHeight: above }
  return { left, width, top: 8, maxHeight: innerHeight - 16 }
}

// The Noises list: every noise as a button that plays it, and how to type the last one tapped.
// Escape, a press outside, a page scroll or a resize closes it (the place it was given is stale).
function NoiseList({ at, gain, buttonRef, onTurnOn, onClose }) {
  const [picked, setPicked] = useState('moo')
  const listRef = useRef(null)
  const pickedRef = useRef(null)
  useEffect(() => {
    pickedRef.current?.focus({ preventScroll: true })
    const inside = (node) => !!listRef.current?.contains(node)
    function onKey(event) {
      if (event.key !== 'Escape') return
      // Used up here, so the tutor's task preview doesn't act on it too.
      event.preventDefault()
      event.stopPropagation()
      onClose(true)
    }
    function onDown({ target }) {
      if (!inside(target) && !buttonRef.current?.contains(target)) onClose(false)
    }
    const onMove = () => onClose(inside(document.activeElement))
    const onScroll = (event) => !inside(event.target) && onMove()
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onMove)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown, true)
      document.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onMove)
    }
  }, [buttonRef, onClose])
  return (
    <div ref={listRef} role="dialog" aria-label="Tap a noise to hear it" style={s.noisesPlaced(at)}>
      <div style={s.noisesTitle}>Tap a noise to hear it</div>
      {!(gain > 0) && (
        <div style={s.noisesOff}>
          Sound is off
          <button
            type="button"
            className="btn-ghost-outline"
            style={s.button}
            onClick={() => {
              onTurnOn()
              pickedRef.current?.focus({ preventScroll: true })
            }}
          >
            Turn it on
          </button>
        </div>
      )}
      <div style={s.noiseGrid}>
        {BEAT_NOISES.map(({ name, emoji }) => (
          <button
            key={name}
            type="button"
            className="btn-ghost-outline"
            ref={picked === name ? pickedRef : null}
            style={s.button}
            aria-pressed={picked === name}
            onClick={() => {
              setPicked(name)
              playNoise(name, gain)
            }}
          >
            {`${emoji} ${name}`}
          </button>
        ))}
      </div>
      <div style={s.noisesHow}>Put it in play() like this:</div>
      <code style={s.noisesCode}>{`${picked}="x......."`}</code>
    </div>
  )
}

function BeatPart({ part, heading, tempoNote, playStep, showNumbers, compact, fit }) {
  const columns = `minmax(${compact ? 8 : 44}px, auto) repeat(${part.length}, minmax(0, 1fr))`
  const steps = Array.from({ length: part.length }, (_, i) => i)
  return (
    <div style={s.part}>
      {(heading || (tempoNote && !compact)) && (
        <div style={s.partHeading}>{heading ?? tempoNote}</div>
      )}
      <div style={{ ...s.grid, gridTemplateColumns: columns, gap: compact ? 1 : 3 }}>
        {showNumbers && (
          <>
            <span aria-hidden="true" />
            {steps.map((i) => (
              <span
                key={i}
                aria-hidden="true"
                style={{ ...s.number, ...(i === playStep ? s.numberOn : null) }}
              >
                {i}
              </span>
            ))}
          </>
        )}
        {part.rows.map((row) => (
          <BeatRow key={row.name} {...{ row, steps, playStep, compact, fit }} />
        ))}
      </div>
    </div>
  )
}

function BeatRow({ row, steps, playStep, compact, fit }) {
  const noise = NOISE_BY_NAME[row.name]
  const colour = noise?.colour ?? INSTRUMENT_COLOURS[row.name]
  const label = noise
    ? compact
      ? noise.emoji
      : `${noise.emoji} ${row.name}`
    : compact
      ? row.name[0].toUpperCase()
      : row.name
  return (
    <>
      <span
        data-row={row.name}
        style={{
          ...s.label,
          fontSize: compact ? Math.min(9, fit ?? 9) : 13,
          lineHeight: fit && `${fit}px`,
          paddingRight: compact ? 2 : 6,
          color: colour,
        }}
        aria-hidden="true"
        title={row.name}
      >
        {label}
      </span>
      {steps.map((i) => {
        const { hit, accent } = stepHit(row.steps, i)
        const repeat = i >= row.steps.length
        const now = i === playStep
        const shade = Math.floor(i / 4) % 2 === 0 ? '#f3f4f6' : '#e5e7eb'
        return (
          <span
            key={i}
            aria-hidden="true"
            data-hit={hit ? '1' : undefined}
            data-row-cell={row.name}
            style={{
              ...s.cell,
              maxWidth: fit ?? 34,
              borderRadius: noise ? '50%' : compact ? 2 : 5,
              background: hit ? colour : shade,
              borderColor: hit ? colour : '#d1d5db',
              borderStyle: repeat ? 'dashed' : 'solid',
              opacity: repeat ? 0.55 : 1,
              boxShadow: accent ? 'inset 0 0 0 3px rgba(255,255,255,0.65)' : undefined,
              ...(now ? (hit ? s.cellHitNow : s.cellNow) : null),
            }}
          >
            {hit && noise && !compact ? <span style={s.cellEmoji}>{noise.emoji}</span> : null}
          </span>
        )
      })}
    </>
  )
}

const s = {
  wrap: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    minHeight: 0,
    minWidth: 0,
    flex: '1 1 auto',
  },
  // A sized container when it holds Noises, so index.css can drop the word on a narrow line.
  toolbar: (controls) => ({
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    containerType: controls === 'full' ? 'inline-size' : undefined,
  }),
  button: {
    minHeight: 44,
    minWidth: 44,
    padding: '0 14px',
    borderRadius: 8,
    border: '1px solid #d1d5db',
    background: '#fff',
    color: '#374151',
    fontFamily: 'var(--font-body)',
    fontWeight: 600,
    fontSize: 13,
    cursor: 'pointer',
  },
  buttonOn: { background: '#eef2ff', borderColor: '#6366f1', color: '#3730a3' },
  get noisesButton() {
    return { ...this.button, padding: '0 10px' }
  },
  noisesPlaced: (at) => ({ ...s.noises, ...at }),
  noises: {
    position: 'fixed',
    zIndex: 20,
    overflowY: 'auto',
    boxSizing: 'border-box',
    padding: 12,
    background: '#fff',
    border: '2px solid #6366f1',
    borderRadius: 12,
    boxShadow: '0 8px 24px rgba(17, 24, 39, 0.18)',
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    fontFamily: 'var(--font-body)',
  },
  noisesTitle: { fontWeight: 700, fontSize: 15, color: '#111827' },
  noiseGrid: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 },
  noisesOff: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: '#92400e' },
  noisesHow: { fontSize: 13, color: '#4b5563' },
  noisesCode: {
    fontFamily: 'var(--font-mono, monospace)',
    fontSize: 14,
    padding: '6px 10px',
    background: '#f3f4f6',
    borderRadius: 6,
  },
  volume: { display: 'flex', alignItems: 'center', gap: 6, minHeight: 44 },
  volumeLabel: { fontFamily: 'var(--font-body)', fontSize: 12, color: '#4b5563' },
  slider: { width: 72 },
  status: {
    margin: 0,
    fontFamily: 'var(--font-body)',
    fontSize: '0.8rem',
    color: '#4b5563',
  },
  parts: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    overflow: 'auto',
    minHeight: 0,
    padding: 4,
  },
  get cardParts() {
    return { ...this.parts, gap: 1 }
  },
  part: { display: 'flex', flexDirection: 'column', gap: 4 },
  partHeading: {
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    fontSize: 12,
    color: '#4b5563',
  },
  grid: { display: 'grid', alignItems: 'center' },
  number: {
    textAlign: 'center',
    fontFamily: 'var(--font-mono, monospace)',
    fontSize: 10,
    color: '#9ca3af',
  },
  numberOn: { color: '#111827', fontWeight: 700 },
  label: {
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    paddingRight: 6,
    whiteSpace: 'nowrap',
  },
  cell: {
    width: '100%',
    justifySelf: 'center',
    boxSizing: 'border-box',
    aspectRatio: '1 / 1',
    borderWidth: 1,
    transition: 'transform 80ms ease-out',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    containerType: 'inline-size',
  },
  // Sized to its circle (cqw: the cell's width), so a small cell never crops it.
  cellEmoji: { fontSize: 'min(15px, 60cqw)', lineHeight: 1 },
  cellNow: { borderColor: '#111827', borderWidth: 2 },
  cellHitNow: { transform: 'scale(1.18)', filter: 'brightness(1.15)', borderColor: '#111827' },
}
