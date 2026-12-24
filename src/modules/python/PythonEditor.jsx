import React, { useEffect, useMemo, useRef, useState } from 'react'
import { CodeEditor } from '../../shared/CodeEditor'
import { useIsTouchDevice } from '../../shared/useIsTouchDevice'
import { useShowTouchKeys } from '../../shared/useShowTouchKeys'
import { useBlockGuidesOn } from '../../shared/blockGuidesSetting'
import { BlocksButton, EmojiButton } from './EditorToolButtons'
import { applySlowMoMarker } from './slowMo/editorMarker.js'
import { describeRunCount } from '../../shared/runCounts.js'
import { PYTHON_KEY_ROW, pythonKeyRows } from './keyRow.js'
import { useElementSize } from '../../shared/useElementSize'
import { CONTROL_HIGHLIGHT_REVEAL_EVENT } from '../../shared/controlHighlight.js'
import PythonAsleepPrompt from '../../shared/PythonAsleepPrompt'

// The tap-to-insert symbol row on touch/iPad (and the keys a tutor's `key:(` highlight can make
// glow) is one shared list in ./keyRow.js.
// Touch keys are 44px square (Apple's minimum tap size).
const TOUCH_KEY = 44
const KEYS_BY_SYMBOL = new Map(PYTHON_KEY_ROW.map((key) => [key.symbol, key]))
// The calm key row: one key and its gap, the room "More keys" takes, and the main keys an
// unmeasured row (a first render, jsdom) gets.
const KEY_STEP = TOUCH_KEY + 4
const MORE_KEYS_ROOM = 140
const DEFAULT_MAIN_KEYS = 10

export default function PythonEditor({
  code,
  onChange,
  onSelectionChange,
  onActivity,
  remoteSelection,
  teacherHighlights,
  onHighlightDismiss,
  // The tutor's read-only mirror of a child's code (Turtle / Arcade / Electronics TeacherLiveView
  // in the student card): `onPick(pos)` for a tapped spot, and `mirror` so clicks never snap off
  // a locked line (see CodeEditor).
  onPick,
  mirror = false,
  readOnly = false,
  pyodideStatus,
  // Python stuck or failed to load ('error'): the prompt's Reload saves the code and reloads
  // (useStudentCodeState.reloadAfterPythonStuck). Without one, Reload just reloads the page.
  onPythonReload,
  // The prompt says "Your code is safe" only when that Reload brings the code back
  // (useStudentCodeState.pythonReloadRestoresCode).
  pythonCodeSafe = false,
  editorStyle,
  errorLine = null,
  lineHints = null,
  // Locked lines (lock sets, getTaskLockSets in src/shared/lockedLines.js), or null.
  lockedLines = null,
  onRunShortcut,
  // The task allows block brackets (taskShowsBlocks in ../../shared/blockGuides.js). When it
  // does, the Blocks button turns them on and off for this device; when not, both are hidden.
  showBlocks = true,
  // Live scrubbing (src/shared/scrub/): getTaskScrub's settings, the preview re-run and the
  // report hook (see CodeEditor).
  scrub = null,
  onScrubPreview,
  onScrubCommit,
  // Slow-mo playback (src/modules/python/slowMo/): `{ line, passes: [{ line, label }] }` marks
  // the line that just ran and each loop's pass, or null.
  slowMoMarker = null,
  // The #@peek "stopped here" band (src/shared/peekBandEditor.js): `{ line, missed }` or null.
  peekBand = null,
  // Linked name tags (src/shared/variableLinksEditor.js): `{ links, active, onActive }` or null.
  variableLinks = null,
  // Run-count boxes and counts on #@count lines (src/shared/runCountsEditor.js): getRunCountWidgets'
  // `{ mode, readOnly, marks }` plus `onChange` / `onCommit`, or null.
  runCounts = null,
  // The calm code screen (Python StudentWorkspace, only inside the calm host): the Emoji and
  // Blocks buttons live in the workspace's code row instead (the same EditorToolButtons), and
  // touch screens get one row of main keys, chosen from `keyCode` (the task's code,
  // taskKeyCode), with "More keys" opening the rest. Off, this editor keeps its own toolbar.
  calm = false,
  // The calm key row without the rest of the calm screen (Electronics' MicroPython tab): this
  // editor keeps its own Emoji and Blocks buttons.
  calmKeys = calm,
  keyCode = '',
  // Filled with `{ insertAtCursor }` so the code row's Emoji button can type into this editor.
  editorApiRef = null,
}) {
  const editorRef = useRef(null)
  useEffect(() => {
    if (!editorApiRef) return undefined
    editorApiRef.current = {
      insertAtCursor: (text) => editorRef.current?.insertAtCursor(text),
    }
    return () => {
      editorApiRef.current = null
    }
  }, [editorApiRef])
  const slowMoKey = useMemo(() => JSON.stringify(slowMoMarker ?? null), [slowMoMarker])
  useEffect(() => {
    applySlowMoMarker(editorRef.current?.getView?.(), JSON.parse(slowMoKey))
  }, [slowMoKey])
  const isTouchDevice = useIsTouchDevice()
  const showSymbolButtons = useShowTouchKeys() && !readOnly
  const showEmojiButton = !readOnly
  const [blockGuidesOn] = useBlockGuidesOn()
  // Non-touch: one "Keys" button folds the emoji key away. Touch (request #125): the symbol row is
  // always showing with the emoji key at its end, so there is no Keys button.
  const [keysOpen, setKeysOpen] = useState(false)
  const touchKeys = showSymbolButtons

  function pressKey({ symbol, indent }) {
    if (indent) editorRef.current?.indentAtCursor()
    else editorRef.current?.insertAtCursor(symbol)
  }
  function renderKey(symbol) {
    const { label, title } = KEYS_BY_SYMBOL.get(symbol) ?? {}
    return (
      <button
        key={symbol}
        type="button"
        style={{ ...s.symbolBtn, ...s.touchKey }}
        aria-label={title ?? symbol}
        // A tutor's `key:(` highlight finds its key by this (src/shared/controlHighlight.js).
        data-highlight-target={`key:${symbol}`}
        onClick={() => pressKey(KEYS_BY_SYMBOL.get(symbol) ?? { symbol })}
      >
        {label ?? symbol}
      </button>
    )
  }

  return (
    <div style={s.wrap} data-testid="editor-panel">
      {pyodideStatus === 'loading' && <div style={s.pyBanner}>⏳ Getting Python ready…</div>}
      {pyodideStatus === 'error' && (
        <PythonAsleepPrompt onReload={onPythonReload} codeSafe={pythonCodeSafe} />
      )}
      {calmKeys && showSymbolButtons && <CalmKeyRow keyCode={keyCode} renderKey={renderKey} />}
      {!calm && (showSymbolButtons || showEmojiButton || showBlocks) && (
        <div style={s.symbolBar} role="toolbar" aria-label="Python editor tools">
          {showEmojiButton && !touchKeys && (
            <button
              type="button"
              style={{ ...s.blocksBtn, ...(keysOpen ? s.blocksBtnOn : null) }}
              aria-pressed={keysOpen}
              title="Show the emoji key"
              onClick={() => setKeysOpen((v) => !v)}
            >
              Keys
            </button>
          )}
          {showSymbolButtons && !calmKeys && PYTHON_KEY_ROW.map(({ symbol }) => renderKey(symbol))}
          {showEmojiButton && (touchKeys || keysOpen) && (
            <EmojiButton
              size={touchKeys ? TOUCH_KEY : undefined}
              insert={(emoji) => editorRef.current?.insertAtCursor(emoji)}
            />
          )}
          {showBlocks && (
            <BlocksButton
              style={{ ...s.blocksBtn, ...(touchKeys ? s.touchKey : null) }}
              onStyle={s.blocksBtnOn}
              iconStyle={s.blocksIcon}
            />
          )}
        </div>
      )}
      <CodeEditor
        ref={editorRef}
        value={code}
        language="python"
        readOnly={readOnly}
        onChange={onChange}
        // The selection only: CodeEditor's second argument ({ user }) is not a file name. The
        // tutor's mirror needs it, though: only the tutor's own selecting makes a pending
        // highlight, not a selection mapped through the child's typing (StudentModal).
        onSelectionChange={
          onSelectionChange &&
          (mirror ? onSelectionChange : (selection) => onSelectionChange(selection))
        }
        onActivity={onActivity}
        onPick={onPick}
        mirror={mirror}
        remoteSelection={remoteSelection}
        teacherHighlights={teacherHighlights}
        onHighlightDismiss={onHighlightDismiss}
        errorLine={errorLine}
        lineHints={lineHints}
        lockedLines={lockedLines}
        peekBand={peekBand}
        variableLinks={variableLinks}
        runCounts={runCounts}
        onRunShortcut={onRunShortcut}
        blockGuides={showBlocks && blockGuidesOn}
        // On a tablet a long line was cut off with no visible sideways scroll: wrap it instead.
        lineWrapping={isTouchDevice}
        scrub={scrub}
        onScrubPreview={onScrubPreview}
        onScrubCommit={onScrubCommit}
        style={{ flex: 1, minHeight: 240, ...editorStyle }}
      />
      {runCounts && <RunCountAnnouncement runCounts={runCounts} />}
    </div>
  )
}

/**
 * The calm key row (touch screens): the main keys in one row, the task's own symbols first, as
 * many as fit; "More keys" opens the rest as a flat strip under the row, in the page (never laid
 * over the code), that stays open until "Fewer keys". A tutor's highlight on a key in the strip
 * rings "More keys" (data-highlight-reveal) and opens the strip.
 */
export function CalmKeyRow({ keyCode, renderKey, keyList, label = 'Python keys', reveal }) {
  const [rowRef, rowSize] = useElementSize()
  const [moreOpen, setMoreOpen] = useState(false)
  const capacity =
    rowSize.width > 0 ? Math.floor((rowSize.width - MORE_KEYS_ROOM) / KEY_STEP) : DEFAULT_MAIN_KEYS
  const { main, more } = useMemo(
    () => pythonKeyRows(keyCode, capacity, keyList),
    [keyCode, capacity, keyList]
  )
  const moreKey = more.join(' ')
  useEffect(() => {
    function onReveal(event) {
      const target = String(event?.detail?.target ?? '')
      if (target.startsWith('key:') && moreKey.split(' ').includes(target.slice(4))) {
        setMoreOpen(true)
      }
    }
    window.addEventListener(CONTROL_HIGHLIGHT_REVEAL_EVENT, onReveal)
    return () => window.removeEventListener(CONTROL_HIGHLIGHT_REVEAL_EVENT, onReveal)
  }, [moreKey])
  // `reveal`: a symbol to keep in sight, re-checked when measuring moves keys behind "More keys".
  useEffect(() => {
    if (reveal && moreKey.split(' ').includes(reveal)) setMoreOpen(true)
  }, [reveal, moreKey])
  return (
    <div style={s.calmKeys}>
      <div ref={rowRef} style={s.calmKeyRow} role="toolbar" aria-label={label}>
        {main.map(renderKey)}
        {more.length > 0 && (
          <button
            type="button"
            style={s.moreKeysBtn}
            aria-expanded={moreOpen}
            data-highlight-reveal="key"
            onClick={() => setMoreOpen((open) => !open)}
          >
            {moreOpen ? 'Fewer keys ▴' : 'More keys ▾'}
          </button>
        )}
      </div>
      {moreOpen && more.length > 0 && (
        <div style={s.moreKeysStrip} role="group" aria-label="More keys">
          {more.map(renderKey)}
        </div>
      )}
    </div>
  )
}

/**
 * Says each counted line's count once a Run reports it ("Line 3 ran 4 times. You predicted 4:
 * right."), in a polite live region: the widgets inside the editor are read in place, but a
 * screen reader only announces text that changes in a region already on the page. Only on a
 * task with run counts (it is there from when the task opens, so the first counts are heard).
 */
function RunCountAnnouncement({ runCounts }) {
  const text = (runCounts?.marks ?? [])
    .filter((mark) => Number.isInteger(mark.count))
    .map((mark) =>
      describeRunCount({
        line: mark.line,
        count: mark.count,
        value: runCounts.mode === 'predict' ? mark.value : '',
        correct: mark.correct,
      })
    )
    .join(' ')
  return (
    <p role="status" aria-live="polite" style={s.srOnly} data-testid="run-count-announcement">
      {text}
    </p>
  )
}

const s = {
  srOnly: {
    position: 'absolute',
    width: 1,
    height: 1,
    padding: 0,
    margin: -1,
    overflow: 'hidden',
    clip: 'rect(0, 0, 0, 0)',
    whiteSpace: 'nowrap',
    border: 0,
  },
  wrap: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    minHeight: 240,
    gap: 6,
  },
  pyBanner: {
    background: '#f0eafa',
    color: 'var(--colour-primary)',
    fontFamily: 'var(--font-body)',
    fontWeight: 600,
    fontSize: '0.88rem',
    padding: '6px 12px',
    borderRadius: 6,
    border: '1px solid #e9d5ff',
  },
  symbolBar: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 6,
    flexShrink: 0,
  },
  symbolBtn: {
    minWidth: 32,
    height: 32,
    padding: '0 8px',
    fontFamily: "'JetBrains Mono', monospace",
    fontSize: '0.9rem',
    color: 'var(--colour-text)',
    background: '#fff',
    border: '1px solid #e5e7eb',
    borderRadius: 6,
    cursor: 'pointer',
  },
  touchKey: { minWidth: TOUCH_KEY, height: TOUCH_KEY, marginLeft: 0 },
  calmKeys: { display: 'flex', flexDirection: 'column', gap: 4, flexShrink: 0 },
  calmKeyRow: { display: 'flex', alignItems: 'center', gap: 4, minWidth: 0, overflow: 'hidden' },
  moreKeysBtn: {
    marginLeft: 'auto',
    flexShrink: 0,
    minHeight: TOUCH_KEY,
    padding: '0 12px',
    fontFamily: 'var(--font-body)',
    fontSize: 13,
    fontWeight: 700,
    color: 'var(--colour-primary)',
    background: '#fff',
    border: '1px solid #cdbdec',
    borderRadius: 6,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  // In the flow, under the main row: it pushes the editor down rather than covering it.
  moreKeysStrip: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 4,
    padding: 4,
    background: '#fbf9ff',
    border: '1px solid #e6e0f0',
    borderRadius: 6,
  },
  blocksBtn: {
    marginLeft: 'auto',
    height: 32,
    padding: '0 10px',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    fontFamily: 'var(--font-body)',
    fontSize: '0.85rem',
    fontWeight: 600,
    color: 'var(--colour-text)',
    background: '#fff',
    border: '1px solid #e5e7eb',
    borderRadius: 6,
    cursor: 'pointer',
  },
  blocksBtnOn: {
    color: 'var(--colour-primary)',
    background: '#f0eafa',
    borderColor: '#d8c4f5',
  },
  blocksIcon: {
    fontFamily: "'JetBrains Mono', monospace",
    color: '#7c3aed',
    fontWeight: 700,
  },
}
