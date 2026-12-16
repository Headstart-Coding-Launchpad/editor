import React, { useRef, useEffect, useState } from 'react'
import { useTypewriterOutput } from '../hooks/useTypewriterOutput'
import { useChartsLoading } from '../../shared/stage/chartsStatus.js'
import { CHARTS_LOADING_MESSAGE } from '../../shared/stage/charts.js'
import ErrorHelp from './ErrorHelp'
import { explainPythonError } from '../../shared/pythonErrors.js'

const CODE_FONT_STYLE = {
  fontFamily: "'JetBrains Mono', monospace",
  fontVariantLigatures: 'none',
  fontFeatureSettings: '"liga" 0, "calt" 0',
}

// Extended_Pictographic covers emoji-representable code points without also
// matching plain digits/punctuation that carry the emoji presentation only
// when followed by U+FE0F (which Extended_Pictographic already accounts for).
const EMOJI_PATTERN = /\p{Extended_Pictographic}/u

// Exported for unit testing. Splits text into alternating plain/emoji runs
// (grapheme-cluster aware, so multi-codepoint sequences like flags or
// ZWJ-joined emoji stay whole) so emoji can be rendered a bit larger than
// the surrounding monospace text without touching the plain-text runs.
export function splitEmojiRuns(text) {
  if (!text || typeof Intl === 'undefined' || typeof Intl.Segmenter !== 'function') {
    return [{ text, emoji: false }]
  }
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  const runs = []
  for (const { segment } of segmenter.segment(text)) {
    const isEmoji = EMOJI_PATTERN.test(segment)
    const last = runs[runs.length - 1]
    if (last && last.emoji === isEmoji) {
      last.text += segment
    } else {
      runs.push({ text: segment, emoji: isEmoji })
    }
  }
  return runs
}

// The header's status: what the program is doing now. A program paused on input() is waiting
// for the student, not "Not run". `mirror`: the tutor's read-only copy of a student's output.
// `loadingCharts`: the run is waiting for matplotlib to load (charts, src/shared/stage/charts.js).
export function outputStatus({
  runStatus,
  running,
  waitingForInput,
  mirror = false,
  loadingCharts = false,
}) {
  if (waitingForInput) {
    return {
      colour: '#f59e0b',
      label: mirror ? 'Waiting for an answer' : 'Waiting for your answer',
    }
  }
  if (running && loadingCharts) return { colour: '#60a5fa', label: CHARTS_LOADING_MESSAGE }
  if (running) return { colour: '#60a5fa', label: 'Running…' }
  if (runStatus === 'success') return { colour: '#22c55e', label: 'Ran OK' }
  if (runStatus === 'error') return { colour: '#ef4444', label: 'Error' }
  return { colour: '#d1d5db', label: 'Not run yet' }
}

// The grey line in an empty output: never "Run your code…" under a "Ran OK".
// `drew`: the Stage or a chart shows the result, so a silent run is not "nothing happened".
export function outputPlaceholder({
  runStatus,
  running,
  waitingForInput,
  loadingCharts = false,
  drew = false,
}) {
  if (running && loadingCharts && !waitingForInput) return CHARTS_LOADING_MESSAGE
  if (running || waitingForInput) return null
  if (runStatus === 'success' && drew) return null
  if (runStatus === 'success') return "Your code ran. It didn't print anything."
  return 'Run your code to see output here.'
}

export default function OutputPanel({
  title = 'Output',
  output = '',
  runStatus = null,
  inputPrompt = null,
  onInputSubmit,
  onInputChange,
  // Read-only mirror mode: a teacher watching a student sees the student's
  // own not-yet-submitted input() text, but must never be able to edit it —
  // this renders the same prompt row as plain text instead of a live <input>,
  // driven entirely by the given value rather than local state.
  inputReadOnly = false,
  mirroredInputValue = '',
  shown = true, // false while its tab is hidden: focus() does nothing there, so it waits
  checkPassed = false,
  hasCheck = false,
  // Display mode (Show it): no "Ran OK" / "Error" status dot, which would mark the build.
  hideStatus = false,
  // Show it: the output is the point, so print it big.
  large = false,
  running = false,
  openOnRun = true,
  openOnOutput = false,
  fill = false,
  collapsible = true,
  defaultCollapsed = true,
  leadingActions = null,
  rightActions = null,
  // The student's own panel: plain-words help under a crashed run (ErrorHelp, Hub #225), with
  // their code to sharpen a few fixes. Off for mirrors, Show it and previews.
  errorHelp = false,
  code = '',
  // The Stage drew something this run: no "didn't print anything" line under the picture.
  drew = false,
  // Off: show the output at once (a share page's saved output), not typed out.
  typewriter = true,
  // A page that titles its panels (the share page): the title as an h2 with this id.
  titleId = null,
}) {
  const [inputValue, setInputValue] = useState('')
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed)
  const [showRaw, setShowRaw] = useState(false)
  const displayedOutput = useTypewriterOutput(output, { enabled: typewriter })

  const preRef = useRef(null)
  const inputRef = useRef(null)
  const prevRunningRef = useRef(running)
  const prevOutputRef = useRef(output)
  const contentCollapsed = collapsible && isCollapsed

  // A new run starts with Python's own message folded away again.
  useEffect(() => {
    setShowRaw(false)
  }, [output])

  useEffect(() => {
    if (openOnRun && running && !prevRunningRef.current) {
      setIsCollapsed(false)
    }
    prevRunningRef.current = running
  }, [running, openOnRun])

  useEffect(() => {
    if (openOnOutput && output && output !== prevOutputRef.current) {
      setIsCollapsed(false)
    }
    prevOutputRef.current = output
  }, [output, openOnOutput])

  // A program that asks for input() before printing anything still needs
  // the panel open, otherwise the prompt row is hidden inside it.
  useEffect(() => {
    if (openOnOutput && inputPrompt !== null) setIsCollapsed(false)
  }, [inputPrompt, openOnOutput])

  useEffect(() => {
    if (preRef.current) preRef.current.scrollTop = preRef.current.scrollHeight
  }, [displayedOutput, inputPrompt])

  // A run stopped (or finished) mid-prompt must not leave the student's
  // half-typed answer sitting in the box for the next input() prompt.
  useEffect(() => {
    if (inputPrompt === null) setInputValue('')
  }, [inputPrompt])

  useEffect(() => {
    if (shown && inputPrompt !== null && !contentCollapsed && !inputReadOnly) {
      inputRef.current?.focus()
    }
  }, [inputPrompt, contentCollapsed, inputReadOnly, shown])

  function handleInputSubmit(e) {
    e.preventDefault()
    onInputSubmit?.(inputValue)
    setInputValue('')
  }

  function handleInputValueChange(e) {
    setInputValue(e.target.value)
    onInputChange?.(e.target.value)
  }

  // This page's own Python is loading matplotlib (never shown on a tutor's mirror).
  const loadingCharts = useChartsLoading() && running && !inputReadOnly
  const { colour: statusColour, label: statusLabel } = outputStatus({
    runStatus,
    running,
    waitingForInput: inputPrompt !== null,
    mirror: inputReadOnly,
    loadingCharts,
  })
  const placeholder = outputPlaceholder({
    runStatus,
    running,
    waitingForInput: inputPrompt !== null,
    loadingCharts,
    drew,
  })
  // Plain words first; Python's own message folds under "What Python said".
  const showHelp =
    errorHelp &&
    runStatus === 'error' &&
    !running &&
    !contentCollapsed &&
    !!explainPythonError(output, { code })
  const showCursor = running || (output && displayedOutput !== output)
  return (
    <div
      data-tp-pane="output"
      style={{
        ...s.panel,
        ...(fill ? s.panelFill : {}),
        minHeight: contentCollapsed ? 'auto' : fill ? 0 : 140,
        maxHeight: contentCollapsed ? 'auto' : fill ? 'none' : 300,
        // A long help ladder is taller than the panel: the whole panel scrolls, header pinned.
        ...(showHelp ? s.panelScroll : {}),
      }}
      className="card"
      data-testid="output-panel"
    >
      <div
        style={{
          ...s.header,
          borderRadius: contentCollapsed ? '10px' : '10px 10px 0 0',
          cursor: collapsible ? 'pointer' : 'default',
          userSelect: 'none',
        }}
        onClick={collapsible ? () => setIsCollapsed((prev) => !prev) : undefined}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, alignSelf: 'stretch' }}>
          {leadingActions && <div style={s.leadingActions}>{leadingActions}</div>}
          {titleId ? (
            <h2 id={titleId} style={s.headerTitle}>
              {title}
            </h2>
          ) : (
            <span style={s.headerLabel}>{title}</span>
          )}
          {collapsible && <span style={s.toggleIcon}>{isCollapsed ? 'Show' : 'Hide'}</span>}
        </div>
        <div
          style={{ display: 'flex', alignItems: 'center', gap: 8 }}
          onClick={(e) => e.stopPropagation()}
        >
          {!hideStatus && <span style={{ ...s.statusDot, background: statusColour }} />}
          {!hideStatus && <span style={s.statusLabel}>{statusLabel}</span>}
          {rightActions && <div style={s.trailingActions}>{rightActions}</div>}
        </div>
      </div>

      {showHelp && <ErrorHelp key={output} output={output} code={code} />}
      {showHelp && (
        <button
          type="button"
          className="btn-ghost-outline"
          style={s.rawToggle}
          aria-expanded={showRaw}
          onClick={() => setShowRaw((v) => !v)}
        >
          {showRaw ? 'Hide what Python said' : 'What Python said'}
        </button>
      )}
      {!contentCollapsed && (!showHelp || showRaw) && (
        <pre
          ref={preRef}
          style={{ ...s.pre, ...(large ? s.preLarge : {}), ...(showHelp ? s.preUnderHelp : {}) }}
        >
          {displayedOutput
            ? splitEmojiRuns(displayedOutput).map((run, index) =>
                run.emoji ? (
                  <span key={index} style={s.emoji}>
                    {run.text}
                  </span>
                ) : (
                  <React.Fragment key={index}>{run.text}</React.Fragment>
                )
              )
            : placeholder && <span style={s.placeholder}>{placeholder}</span>}
          {showCursor && <span className="terminal-cursor" />}

          {inputPrompt !== null && inputReadOnly && (
            <div style={s.inputRow}>
              <span style={s.prompt}>&gt;</span>
              <span style={s.input}>{mirroredInputValue}</span>
              <span className="terminal-cursor" />
            </div>
          )}

          {inputPrompt !== null && !inputReadOnly && (
            <form onSubmit={handleInputSubmit} style={s.inputRow}>
              <span style={s.prompt}>&gt;</span>
              <input
                ref={inputRef}
                style={s.input}
                value={inputValue}
                onChange={handleInputValueChange}
                placeholder="Type your input…"
                autoFocus
              />
              {/* Enter still submits; this button covers on-screen keyboards
                  (e.g. iPad Safari) where Enter/Return may not be reachable
                  or wired to submit a form the way it is on a hardware keyboard. */}
              <button type="submit" style={s.inputSubmitBtn} aria-label="Submit input">
                ↵
              </button>
            </form>
          )}
        </pre>
      )}
    </div>
  )
}

const s = {
  rawToggle: {
    alignSelf: 'flex-start',
    flexShrink: 0,
    minHeight: 36,
    margin: '0 8px 8px',
    fontSize: '0.85rem',
  },
  panelScroll: { overflowY: 'auto' },
  preUnderHelp: { flex: 'none' },
  preLarge: { fontSize: 'clamp(1.1rem, 2.4vw, 2rem)', lineHeight: 1.4 },
  panel: {
    display: 'flex',
    flexDirection: 'column',
    minHeight: 140,
    maxHeight: 300,
    overflow: 'hidden',
  },
  panelFill: {
    flex: 1,
    minHeight: 0,
    maxHeight: 'none',
  },
  header: {
    background: 'var(--colour-primary)',
    color: '#fff',
    padding: '8px 12px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: '10px 10px 0 0',
    flexShrink: 0,
    position: 'sticky',
    top: 0,
    zIndex: 1,
  },
  headerLabel: {
    fontFamily: 'var(--font-title)',
    fontWeight: 700,
    fontSize: '0.85rem',
    letterSpacing: '0.04em',
  },
  headerTitle: {
    fontFamily: 'var(--font-title)',
    fontWeight: 700,
    fontSize: '0.85rem',
    letterSpacing: '0.04em',
    margin: 0,
  },
  leadingActions: {
    display: 'flex',
    alignItems: 'stretch',
    alignSelf: 'stretch',
    marginLeft: -8,
    marginRight: 2,
  },
  trailingActions: {
    display: 'flex',
    alignItems: 'stretch',
    alignSelf: 'stretch',
  },
  toggleIcon: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.72rem',
    opacity: 0.82,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: '50%',
    flexShrink: 0,
  },
  statusLabel: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.8rem',
    opacity: 0.9,
    whiteSpace: 'nowrap',
  },
  placeholder: {
    color: 'var(--colour-muted)',
  },
  pre: {
    flex: 1,
    margin: 0,
    padding: '10px 14px',
    ...CODE_FONT_STYLE,
    fontSize: '14px',
    lineHeight: 1.6,
    overflowY: 'auto',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    background: '#fafafa',
    borderRadius: '0 0 10px 10px',
    minHeight: 0,
  },
  emoji: {
    fontSize: '1.3em',
    lineHeight: 1,
    verticalAlign: 'middle',
  },
  inputRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  prompt: {
    color: 'var(--colour-primary)',
    fontWeight: 700,
  },
  input: {
    flex: 1,
    minWidth: 0, // a narrow column (Electronics) still shows the ↵ button
    ...CODE_FONT_STYLE,
    fontSize: '14px',
    border: 'none',
    borderBottom: '2px solid var(--colour-primary)',
    outline: 'none',
    background: 'transparent',
    color: 'var(--colour-text)',
    padding: '2px 4px',
  },
  inputSubmitBtn: {
    flexShrink: 0,
    width: 28,
    height: 28,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '15px',
    lineHeight: 1,
    border: 'none',
    borderRadius: 6,
    background: 'var(--colour-primary)',
    color: '#fff',
    cursor: 'pointer',
  },
}
