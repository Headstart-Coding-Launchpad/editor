import { useLayoutEffect, useMemo, useRef } from 'react'
import { addPieces } from './addPieces'

/** The middle of the strip: ADD THIS, the words to say, and the big button. Nothing here moves. */
export default function StripScript({ line, lastTask, width, onStep, big }) {
  const then = line?.next ?? (lastTask ? "that's the end, press Stop" : 'go to the next task')
  const next = { label: 'Next line ▶', hint: 'Alt+Shift+→', act: () => onStep(1), off: !line?.next }
  return (
    <div style={s.middle}>
      <div style={s.add} role="group" aria-label="Add this">
        <div style={s.label}>ADD THIS</div>
        {line?.add ? (
          <AddCode key={line.number} add={line.add} before={line.before} width={width} />
        ) : (
          <p style={s.none}>Nothing to type</p>
        )}
      </div>
      <div style={s.words}>
        <Fitted style={s.say} sizes={SAY_SIZES} fit={`${line?.say} ${width}`}>
          {line ? line.say : <span style={s.none}>No script for this task</span>}
        </Fitted>
        <Fitted style={s.then} sizes={THEN_SIZES} fit={`${then} ${width}`}>
          {line && `Then: ${line.next ? `“${then}”` : then}`}
        </Fitted>
      </div>
      <div style={s.buttons}>
        <BigButton {...(big || next)} />
        <div style={s.small}>
          <SmallButton
            label="◀ Back"
            hint="Alt+Shift+←"
            act={() => onStep(-1)}
            off={!line || line.number === 1}
          />
          {big && <SmallButton {...next} label="Next ▶" />}
        </div>
      </div>
    </div>
  )
}

/** A key, small on its button. */
export const Hint = ({ keys, style }) => (
  <span aria-hidden="true" style={{ ...s.hint, ...style }}>
    {keys}
  </span>
)

// Off with aria-disabled, never `disabled`: a press on it must not take the typing away.
const BigButton = ({ label, hint, act, off, red }) => (
  <button
    type="button"
    aria-disabled={!!off}
    onClick={off ? undefined : act}
    style={{ ...s.big, ...(red && s.red), ...(off && s.off) }}
  >
    {label}
    {hint && <Hint keys={hint} />}
  </button>
)

const SmallButton = ({ label, hint, act, off }) => (
  <button
    type="button"
    aria-disabled={!!off}
    onClick={off ? undefined : act}
    style={{ ...s.back, ...(off && s.off) }}
  >
    {label} <Hint keys={hint} style={s.beside} />
  </button>
)

// The smallest is what the length limits in taskScript.js are measured at.
const SAY_SIZES = [28, 25, 22, 20, 18, 17]
const ADD_SIZES = [20, 18, 16, 15, 14]
const THEN_SIZES = [16, 15, 14]

/** Text in a box of fixed size, at the biggest size that fits. It never scrolls. */
function Fitted({ style, sizes, fit, onFit, children }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const box = ref.current
    let gone = false
    function shrink() {
      if (gone) return
      for (const size of sizes) {
        box.style.fontSize = `${size}px`
        if (box.scrollHeight <= box.clientHeight && box.scrollWidth <= box.clientWidth) break
      }
      onFit?.(box)
    }
    shrink()
    document.fonts?.ready.then(shrink) // the real font may come after the first line is drawn
    return () => (gone = true)
  }, [sizes, fit, onFit])
  return (
    <div ref={ref} style={style}>
      {children}
    </div>
  )
}

// More code than the box holds (validation warns): what is new is what shows.
function showFresh(box) {
  const fresh = box.querySelector('b')
  if (fresh) box.scrollTop = Math.max(0, fresh.offsetTop - box.offsetTop - 20)
}

/** The code to type: what is new since the last `add` bold, the rest grey. */
function AddCode({ add, before, width }) {
  const lines = useMemo(() => addPieces(before, add), [before, add])
  return (
    <Fitted style={s.code} sizes={ADD_SIZES} fit={`${add} ${width}`} onFit={showFresh}>
      {lines.map((pieces, i) => (
        <div key={i}>
          {pieces.map((p, j) =>
            p.fresh ? (
              <b key={j} style={s.fresh}>
                {p.text}
              </b>
            ) : (
              p.text
            )
          )}
          {'\n'}
        </div>
      ))}
    </Fitted>
  )
}

const text = { margin: 0, overflow: 'hidden', overflowWrap: 'anywhere' }
const s = {
  middle: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 364fr) minmax(0, 620fr) minmax(0, 316fr)',
    gap: 14,
    padding: '8px 14px',
    minHeight: 0,
  },
  add: {
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
    padding: '5px 10px',
    background: '#f4f1ff',
    borderRadius: 8,
  },
  label: { fontSize: 12, fontWeight: 800, letterSpacing: 1, lineHeight: 1.2, color: '#6d28d9' },
  code: {
    ...text,
    flex: 1,
    minHeight: 0,
    fontFamily: 'var(--font-code)',
    fontVariantLigatures: 'none',
    lineHeight: 1.18,
    whiteSpace: 'pre',
    color: '#6b7280',
  },
  fresh: { color: '#111827' },
  none: { margin: 0, color: '#6b7280' },
  words: { display: 'flex', flexDirection: 'column', minHeight: 0, textAlign: 'center' },
  say: { ...text, flex: 1, minHeight: 0, lineHeight: 1.25, color: '#222' },
  then: {
    ...text,
    flex: 'none',
    height: 40,
    lineHeight: '20px',
    color: '#555',
    display: '-webkit-box',
    WebkitBoxOrient: 'vertical',
    WebkitLineClamp: 2,
  },
  buttons: { display: 'flex', flexDirection: 'column', gap: 6, minHeight: 0 },
  big: {
    height: 64,
    border: 0,
    borderRadius: 10,
    background: 'var(--colour-action)',
    color: '#fff',
    fontSize: 22,
    fontWeight: 700,
    lineHeight: 1.2,
  },
  red: { background: '#dc2626' },
  off: { opacity: 0.45, cursor: 'default' },
  small: { display: 'flex', justifyContent: 'space-between' },
  back: { padding: '6px 4px', border: 0, background: 'none', color: '#444', fontSize: 14 },
  hint: { display: 'block', fontSize: 12, fontWeight: 600, opacity: 0.85 },
  beside: { display: 'inline', marginLeft: 4 },
}
