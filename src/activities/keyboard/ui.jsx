import React, { useEffect, useRef, useState } from 'react'
import KeyboardBuilderEditor from './KeyboardBuilderEditor.jsx'
import RoundProgress, { BonusBanner, RoundFinished } from '../ui/RoundProgress.jsx'
import TutorItemPicker from '../ui/TutorItemPicker.jsx'
import { useRoundFlow } from '../ui/useRoundFlow.js'
import { coreCountOf } from '../round.js'
import ActivityCorrect, { SpinTick } from '../ui/ActivityCorrect.jsx'
import OnScreenKeyboard, { charsByCode, codesForKey } from './OnScreenKeyboard.jsx'
import { spokenChar } from './keyTargets.js'
import TypeCodeBlock from './TypeCodeBlock.jsx'
import FallingWordsView from './FallingWordsView.jsx'
import { useKeysOn } from './useKeysOn.js'
import {
  NAMED_KEYS,
  SHOW_KEY_MODES,
  describeComboPart,
  describeItem,
  gradeKeyboardItem,
  gradeKeyboardTask,
  keyboardItems,
} from './keyboard.js'
import { applyEditKey, initialEditModel } from './editText.js'
import { applyTypeCodeKey, normaliseCode, typeCodeStats } from './typeCode.js'
import TypingHistoryLine from './TypingHistoryLine.jsx'
import { showsTypingHistory, typingHistoryForMode } from '../../shared/typingHistory.js'
import {
  DEFAULT_LAYOUT,
  comboOf,
  createInputRecorder,
  getKeyForChar,
  isModifierKey,
  keyLabel,
  keyName,
  normalizeCombo,
  normalizeKeyEvent,
  typedCharacters,
  typingStats,
} from '../../shared/input/index.js'

// Keyboard activity UI. Input is recorded from a focused practice area (hardware keys) or the
// on-screen keyboard (source 'virtual'); raw events stay in memory and each item stores a small
// result that keyboard.js grades:
//   type_text: { mode, typed, accuracy, cpm, wpm, corrections, timeMs, shiftCapitals,
//                capsLockCapitals, source, done }
//   find_key:  { pressed, source, tries? }
//   symbols:   { typedChar, shift, source, tries? }   (tries: presses it took, saved once on
//              finish, only when the task has showKey; readers must treat it as optional)
//   shortcuts: { performed, via: 'keyboard' | 'menu', source }
//   edit_text: { text, orig, caret, anchor, used, source, done }   (see editText.js)
//   type_code: { mode, typed, accuracy, cpm, wpm, corrections, timeMs, source, done }
//   falling_words: one 'round' item, run by FallingWordsView.jsx (see fallingWords.js)
// The state also carries keysOn (useKeysOn.js): whether the student's key presses reach the
// practice area, for the tutor's "Clicked in" label. Keystrokes are continuous changes (synced
// only while the teacher watches); finishing an item, and clicking in or out, is discrete (see
// classifyChange in definition.js).

const MISSES_BEFORE_HINT = 2
const NATIVE_TEXT_COMBOS = new Set([
  'mod+c',
  'mod+x',
  'mod+v',
  'mod+a',
  'mod+z',
  'mod+y',
  'mod+shift+z',
])
const CLIPBOARD_COMBOS = { copy: 'mod+c', cut: 'mod+x', paste: 'mod+v' }
// A Tab shortcut (Shift+Tab) is practised in a row of fields, so focus has somewhere to move.
const TAB_FIELDS = ['First name', 'Last name', 'Class']

const MODE_PROMPTS = {
  type_text: () => 'Type this line',
  find_key: (task, item, platform) =>
    item.prompt ?? `Find and press the ${describeItem(task, item, platform)} key`,
  symbols: (task, item) => item.prompt ?? `Type the ${item.char} symbol`,
  shortcuts: (task, item, platform) =>
    item.prompt ?? `Use the shortcut ${describeItem(task, item, platform)}`,
  edit_text: (task, item) => item.prompt ?? 'Fix the mistakes in this line',
  type_code: (task, item) => item.prompt ?? 'Type this code, spaces and all',
}

// Modes the on-screen keyboard can't do: edit_text needs arrow keys and Delete; type_code needs
// Tab and the symbols it hides (falling_words shows its own note).
const REAL_KEYBOARD_NOTES = {
  edit_text: '⌨️ This one needs a real keyboard with arrow keys and a Delete key.',
  type_code:
    '⌨️ This one needs a real keyboard: the on-screen keyboard hides Tab and most symbols.',
}

function isItemFinished(mode, result) {
  if (!result) return false
  if (['type_text', 'edit_text', 'type_code', 'falling_words'].includes(mode)) return !!result.done
  if (mode === 'find_key') return !!result.pressed
  if (mode === 'symbols') return !!result.typedChar
  return !!result.performed
}

function describeCombo(combo, platform) {
  return String(combo ?? '')
    .split('+')
    .map((part) => describeComboPart(part, platform))
    .join(' + ')
}

// Does a keydown press the key a find_key item asks for?
function pressesKey(event, itemKey, layout) {
  if (itemKey === 'Space') return event.key === ' ' || event.code === 'Space'
  if (NAMED_KEYS.includes(itemKey)) return event.key === itemKey
  const target = getKeyForChar(itemKey, layout)
  if (target && event.code === target.code) return true
  return String(event.key).toLowerCase() === String(itemKey).toLowerCase()
}

// A bare Shift, Ctrl, Alt, Meta or Caps Lock press is never a miss in find_key or symbols: it is
// on its way to the real key (find_key checks its own target first, so a Shift item still counts).
function ignoredPress(event) {
  return isModifierKey(event.key)
}

// showKey (request 133): the target shown big ("(" or "Enter") and, when it needs Shift, the words
// under it ("Shift + 9"). Null words when they would only repeat the target.
function bigTarget(task, item, platform) {
  const raw = task.mode === 'symbols' ? item.char : item.key
  const text = NAMED_KEYS.includes(raw)
    ? keyName(raw, platform)
    : raw === ' '
      ? 'Space'
      : /^[a-z]$/.test(raw ?? '')
        ? raw.toUpperCase()
        : String(raw ?? '')
  const words = describeItem(task, item, platform)
  return {
    text,
    words: words && words !== text ? words : null,
    spoken: spokenTarget(task, raw, platform),
  }
}

// What a screen reader hears for the big target, in plain words: "Press open bracket: Shift
// and 9", "Press comma", "Press Enter", "Press left arrow".
function spokenTarget(task, raw, platform) {
  const char = String(raw ?? '')
  if (char.length !== 1) {
    const name = keyName(char, platform)
      .replace(/^Arrow(\w+)$/, (_, way) => `${way.toLowerCase()} arrow`)
      .replace(/^CapsLock$/, 'Caps Lock')
    return `Press ${name}`
  }
  const layout = task?.layout ?? DEFAULT_LAYOUT
  const key = getKeyForChar(char, layout)
  const plain = key?.shift ? charsByCode(layout)[key.code]?.plain : null
  return `Press ${spokenChar(char)}${plain ? `: Shift and ${spokenChar(plain)}` : ''}`
}

// The calm line after a press that was not the target (showKey only): never "wrong". The right
// key without Shift gets "Hold Shift, then press 9"; anything else names what was pressed.
function calmMissText(task, item, event, glowingCount) {
  const layout = task?.layout ?? DEFAULT_LAYOUT
  if (task.mode === 'symbols') {
    const target = getKeyForChar(item.char, layout)
    const plain = target ? charsByCode(layout)[target.code]?.plain : null
    if (target?.shift && !event.mods.shift && (event.code === target.code || event.key === plain)) {
      return `Hold Shift, then press ${keyLabel(target.code)}`
    }
  }
  const pressed = event.key === ' ' ? 'Space' : event.key
  return `That was ${pressed}. Press the glowing ${glowingCount > 1 ? 'keys' : 'key'}.`
}

// The edit_text line: every character, the text cursor and any Shift selection. Clicking a
// character puts the cursor before it.
function EditLine({ model, readOnly, onPlaceCaret }) {
  const chars = [...model.text]
  const from = model.anchor == null ? model.caret : Math.min(model.anchor, model.caret)
  const to = model.anchor == null ? model.caret : Math.max(model.anchor, model.caret)
  const caret = !readOnly && <span className="act-caret" aria-hidden="true" />
  return (
    <span className="act-edit-line" style={{ whiteSpace: 'pre' }}>
      {chars.map((char, index) => (
        <React.Fragment key={index}>
          {index === model.caret && caret}
          <span
            aria-hidden="true"
            className={index >= from && index < to ? 'act-char--selected' : undefined}
            onPointerDown={readOnly ? undefined : () => onPlaceCaret(index)}
          >
            {char}
          </span>
        </React.Fragment>
      ))}
      {model.caret >= chars.length && caret}
    </span>
  )
}

function TargetText({ text, typed }) {
  return (
    <p className="act-target-text" aria-label={`Type: ${text}`}>
      {[...text].map((char, index) => {
        const typedChar = typed[index]
        const cls =
          typedChar === undefined
            ? index === typed.length
              ? 'act-char--next'
              : ''
            : typedChar === char
              ? 'act-char--ok'
              : 'act-char--bad'
        return (
          <span key={index} className={cls} aria-hidden="true">
            {char === ' ' && typedChar !== undefined && typedChar !== char ? '␣' : char}
          </span>
        )
      })}
    </p>
  )
}

// Tutor only: has the student clicked into the box, so their key presses count?
export function KeysOnLine({ keysOn }) {
  return (
    <p className={`act-keys-on${keysOn ? '' : ' act-keys-on--off'}`} data-testid="keys-on">
      {keysOn
        ? '✓ Clicked in: their keys reach the box'
        : '⚠ Not clicked in: their key presses are not counting'}
    </p>
  )
}

export function KeyboardStudentView({
  task,
  state,
  onChange,
  onSubmit,
  readOnly = false,
  teacher = false,
  device = {},
  // sessions/{lessonId}/typingHistory/{anonymousId} (src/shared/typingHistory.js) or null.
  history = null,
}) {
  const mode = task?.mode ?? 'type_text'
  const layout = task?.layout ?? DEFAULT_LAYOUT
  const items = keyboardItems(task)
  const [misses, setMisses] = useState({})
  const [lastWrong, setLastWrong] = useState(null)
  const recorderRef = useRef(createInputRecorder())
  const startedAtRef = useRef(null)
  const lastComboRef = useRef({ combo: null, at: 0 })
  const practiceRef = useRef(null)
  // Keys are named as the student's keyboard names them: this device's platform while working,
  // the student's recorded one in the teacher's read-only view.
  const platform = readOnly ? state?.device?.platform : device.platform
  // A tutor (read-only view, or editing a student's answers) never lingers or advances: they
  // follow the student's item or pick one in the tutor-only picker.
  const tutor = readOnly || teacher
  // An item is done once finished and right. The round moves on by itself (useRoundFlow): the
  // student never picks an item. The tutor's read-only view follows the student's item, or shows
  // the one picked in the tutor-only picker.
  const isDone = (item) => {
    const itemResult = state?.items?.[item.id]
    return (
      isItemFinished(mode, itemResult) &&
      gradeKeyboardItem(task, item, itemResult, { platform }).correct
    )
  }
  const core = coreCountOf(task, items.length)
  const flow = useRoundFlow(items, isDone, { readOnly: tutor })
  const [tutorPickId, setTutorPickId] = useState(null)
  const lastItem = items[items.length - 1]
  const current = tutor
    ? (items.find((item) => item.id === tutorPickId) ??
      items.find((item) => !isDone(item)) ??
      lastItem)
    : (flow.current ?? lastItem)
  const result = current ? (state?.items?.[current.id] ?? {}) : {}
  const finished = isItemFinished(mode, result)
  const grade = current ? gradeKeyboardItem(task, current, result, { platform }) : null
  const virtualKeyboard = !!device.virtualKeyboard && !readOnly
  const currentId = current?.id
  const targetCombo = mode === 'shortcuts' ? normalizeCombo(current?.combo) : ''
  const tabPractice = targetCombo.split('+').pop() === 'tab'
  const showKey = SHOW_KEY_MODES.includes(mode) && task?.showKey === true
  const hintKey = mode === 'find_key' ? current?.key : mode === 'symbols' ? current?.char : null
  const pageKeyRef = useRef(null)
  const panelRef = useRef(null)
  // "Clicked in" for the tutor's tile, until the task is done (the card shows it no longer);
  // falling_words reports it from its own view.
  useKeysOn(panelRef, {
    enabled: !tutor && !virtualKeyboard && mode !== 'falling_words',
    finished: gradeKeyboardTask(task, state).done,
    state,
    onChange,
  })

  // A new item starts a new recording and puts the caret back in the practice area.
  useEffect(() => {
    recorderRef.current.reset()
    startedAtRef.current = null
    setLastWrong(null)
    if (!readOnly && practiceRef.current && typeof practiceRef.current.focus === 'function') {
      practiceRef.current.focus({ preventScroll: true })
    }
  }, [currentId, readOnly])

  // A shortcut pressed anywhere on the page, not just in the practice area, still counts, and
  // the browser must not act on it (Ctrl+S would open its save dialog). See pageKeyRef below.
  useEffect(() => {
    if (readOnly || mode !== 'shortcuts') return undefined
    const onPageKeyDown = (domEvent) => pageKeyRef.current?.(domEvent)
    window.addEventListener('keydown', onPageKeyDown)
    return () => window.removeEventListener('keydown', onPageKeyDown)
  }, [mode, readOnly])

  if (!current) return <p>This keyboard task has no items yet.</p>
  if (mode === 'falling_words') {
    return (
      <FallingWordsView
        task={task}
        state={state}
        onChange={onChange}
        onSubmit={onSubmit}
        readOnly={readOnly}
        teacher={teacher}
        device={device}
        history={history}
      />
    )
  }
  // Every rep done (core and bonus): the finish card. Play again clears the items on this device.
  if (!tutor && flow.finished) {
    return (
      <div className="act-panel" data-testid="keyboard-activity">
        {/* The last item's "you went from 40 to 70" stays on the finish card. */}
        {showsTypingHistory(task, current) && (
          <TypingHistoryLine
            modeHistory={typingHistoryForMode(history, mode)}
            result={result}
            finished
          />
        )}
        <RoundFinished total={items.length} onPlayAgain={playAgain} />
      </div>
    )
  }

  // Updates the current item's result from the host's latest state (not this render's), so
  // fast typing never drops a key between renders. Returns the new result.
  function updateResult(produce) {
    let produced = null
    onChange?.((prev) => {
      produced = produce(prev?.items?.[current.id] ?? {})
      return {
        ...(prev ?? { v: 1 }),
        // Recorded so the teacher sees which computer (Mac, Chromebook…) the work was done on.
        ...(device.platform
          ? { device: { ...(prev?.device ?? {}), platform: device.platform } }
          : {}),
        items: { ...(prev?.items ?? {}), [current.id]: produced },
      }
    })
    return produced
  }

  function setResult(next) {
    updateResult(() => next)
  }

  function miss(description, event) {
    setMisses((prev) => ({ ...prev, [current.id]: (prev[current.id] ?? 0) + 1 }))
    setLastWrong(
      showKey && event
        ? calmMissText(task, current, event, codesForKey(hintKey, layout).length)
        : description
    )
  }

  // With showKey, find_key and symbols save how many presses the item took (request 133), once,
  // in the finished result: no extra writes, and the tutor card can say "( took 3 tries". Without
  // showKey the result is exactly as before (no `tries`), so old lessons store the same shape.
  // The count lives in this view's state: a remount (reload, task switch) starts it again at 0.
  function finishWithTries(next) {
    finishItem(showKey ? { ...next, tries: (misses[current.id] ?? 0) + 1 } : next)
  }

  // Marked as you go: finishing the core items passes the task (useActivityState auto-submits
  // on that change), and the round flow moves on to the next item after its done moment.
  function finishItem(next) {
    setResult(next)
  }

  // Play again: clear every item on this device. The task stays passed (a clear is never a
  // submit), so nothing is logged or un-passed.
  function playAgain() {
    recorderRef.current.reset()
    startedAtRef.current = null
    setLastWrong(null)
    setMisses({})
    onChange?.({ v: 1, ...(state?.device ? { device: state.device } : {}), items: {} })
  }

  // ─── Per-mode handling of one normalised keydown ──────────────────────────
  function handleTypeText(event) {
    const text = String(current.text ?? '')
    const printable = event.key.length === 1 && !event.mods.mod && !event.mods.alt
    if (event.key !== 'Backspace' && event.key !== 'Enter' && !printable) return false
    if (startedAtRef.current == null) startedAtRef.current = event.t
    const recorded = recorderRef.current.events()
    const chars = typedCharacters(recorded)
    updateResult((prevResult) => {
      if (prevResult.done) return prevResult
      const typed = String(prevResult.typed ?? '')
      let nextTyped = typed
      let done = false
      if (event.key === 'Backspace') nextTyped = typed.slice(0, -1)
      else if (event.key === 'Enter') done = typed.length > 0
      else nextTyped = typed + event.key
      if (nextTyped.length >= text.length) done = true
      const timeMs = event.t - startedAtRef.current
      const stats = typingStats(text, nextTyped, timeMs)
      return {
        mode: 'type_text',
        typed: nextTyped,
        accuracy: stats.accuracy,
        wpm: stats.wpm,
        cpm: timeMs > 0 ? Math.round(stats.correctChars / (timeMs / 60000)) : 0,
        corrections: (prevResult.corrections ?? 0) + (event.key === 'Backspace' && typed ? 1 : 0),
        timeMs,
        shiftCapitals: chars.filter((c) => c.method === 'shift').length,
        capsLockCapitals: chars.filter((c) => c.method === 'caps_lock').length,
        source: recorded.some((e) => e.source === 'virtual') ? 'virtual' : 'hardware',
        done,
      }
    })
    return true
  }

  function handleTypeCode(event) {
    const target = normaliseCode(current.code, task.language)
    let handled = false
    updateResult((prevResult) => {
      if (prevResult.done) return prevResult
      const typed = String(prevResult.typed ?? '')
      const applied = applyTypeCodeKey(typed, event, task.language)
      if (!applied) return prevResult
      handled = true
      if (startedAtRef.current == null) startedAtRef.current = event.t
      const timeMs = event.t - startedAtRef.current
      const stats = typeCodeStats(target, applied.typed, timeMs)
      const done = applied.typed.length >= target.length
      return {
        mode: 'type_code',
        typed: applied.typed,
        accuracy: stats.accuracy,
        cpm: stats.cpm,
        wpm: stats.wpm,
        corrections: (prevResult.corrections ?? 0) + (applied.correction ? 1 : 0),
        timeMs,
        source:
          prevResult.source === 'virtual' || event.source === 'virtual' ? 'virtual' : 'hardware',
        done,
      }
    })
    return handled
  }

  // The line as the student has left it (their saved result, or the item's start).
  function editModelOf(itemResult) {
    return itemResult?.text != null
      ? {
          text: itemResult.text,
          orig: itemResult.orig ?? '',
          caret: itemResult.caret ?? itemResult.text.length,
          anchor: itemResult.anchor ?? null,
        }
      : initialEditModel(current)
  }

  function handleEditText(event) {
    let handled = false
    updateResult((prevResult) => {
      if (prevResult.done) return prevResult
      const applied = applyEditKey(editModelOf(prevResult), event)
      if (!applied) return prevResult
      handled = true
      const used = new Set(prevResult.used ?? [])
      if (applied.used) used.add(applied.used)
      const done = applied.model.text === String(current.target ?? '')
      return {
        ...applied.model,
        used: [...used],
        source:
          prevResult.source === 'virtual' || event.source === 'virtual' ? 'virtual' : 'hardware',
        done,
      }
    })
    return handled
  }

  function placeCaret(caret) {
    practiceRef.current?.focus?.({ preventScroll: true })
    updateResult((prevResult) =>
      prevResult.done
        ? prevResult
        : { ...prevResult, ...editModelOf(prevResult), caret, anchor: null }
    )
  }

  function handleFindKey(event) {
    if (pressesKey(event, current.key, layout)) {
      finishWithTries({ pressed: true, source: event.source })
    } else if (ignoredPress(event)) {
      // Holding Shift for a shifted key (it glows with showKey) is part of the press, not a miss.
      return false
    } else if (!event.repeat) {
      miss(`You pressed ${event.key === ' ' ? 'Space' : event.key}.`, event)
    }
    return true
  }

  function handleSymbols(event) {
    if (ignoredPress(event) || event.key.length !== 1) return false
    if (event.key === current.char) {
      finishWithTries({ typedChar: event.key, shift: event.mods.shift, source: event.source })
    } else {
      miss(`You typed ${event.key === ' ' ? 'a space' : event.key}.`, event)
    }
    return true
  }

  function handleShortcut(event) {
    const combo = comboOf(event)
    // comboOf only adds a '+' for a real modifier (Shift counts only with a non-typing key).
    if (!combo || !combo.includes('+')) return false
    const target = normalizeCombo(current.combo)
    lastComboRef.current = { combo, at: event.t }
    if (combo === target) {
      finishItem({ performed: true, via: 'keyboard', source: event.source })
      // Native text shortcuts (copy, paste…) still happen in the practice box, and Shift+Tab
      // really moves focus back a field; anything else (Ctrl+S, Ctrl+P…) must not open the
      // browser's own dialog.
      return !NATIVE_TEXT_COMBOS.has(target) && !tabPractice
    }
    miss(`You pressed ${describeCombo(combo, platform)}.`)
    return !NATIVE_TEXT_COMBOS.has(combo)
  }

  // Returns true when the event was handled and the browser's default should be prevented.
  function handleKeyEvent(event) {
    if (readOnly || !current) return false
    recorderRef.current.record(event)
    if (mode === 'type_text') {
      if (finished) return false
      return handleTypeText(event)
    }
    if (mode === 'edit_text') {
      if (finished) return false
      return handleEditText(event)
    }
    if (mode === 'type_code') {
      if (finished) return false
      return handleTypeCode(event)
    }
    if (finished) return false
    if (mode === 'find_key') return handleFindKey(event)
    if (mode === 'symbols') return handleSymbols(event)
    if (mode === 'shortcuts') return handleShortcut(event)
    return false
  }

  // A Mac only sends a Caps Lock keydown when turning it on; turning it off sends just a keyup,
  // so a find_key Caps Lock item also counts the keyup.
  function onPracticeKeyUp(domEvent) {
    if (readOnly || finished || mode !== 'find_key' || current.key !== 'CapsLock') return
    const event = normalizeKeyEvent(domEvent)
    if (event.key === 'CapsLock') finishWithTries({ pressed: true, source: event.source })
  }

  function onPracticeKeyDown(domEvent) {
    const event = normalizeKeyEvent(domEvent)
    // Tab must still be able to leave the practice area unless it is the key being practised.
    const practisesTab =
      (mode === 'find_key' && current.key === 'Tab') || tabPractice || mode === 'type_code'
    if (event.key === 'Tab' && !practisesTab) return
    // type_code keeps Tab for indentation, so Esc lets keyboard users leave the typing area.
    if (mode === 'type_code' && event.key === 'Escape') {
      domEvent.currentTarget.blur?.()
      return
    }
    if (handleKeyEvent(event)) domEvent.preventDefault()
  }

  // Keys pressed outside the practice area (which handles its own): only the current shortcut is
  // caught. Copy/paste and friends act on text, so they only count in the practice box.
  pageKeyRef.current = (domEvent) => {
    if (domEvent.defaultPrevented || domEvent.target?.closest?.('[data-keyboard-practice]')) return
    if (finished || !targetCombo || NATIVE_TEXT_COMBOS.has(targetCombo) || tabPractice) return
    const event = normalizeKeyEvent(domEvent)
    if (comboOf(event) !== targetCombo) return
    if (handleKeyEvent(event)) domEvent.preventDefault()
  }

  // Copy/cut/paste done with the mouse (right-click menu or the browser menu) rather than the
  // shortcut still counts as performed, but via 'menu' so the hint asks for the keys.
  function onClipboard(kind) {
    if (readOnly || mode !== 'shortcuts' || finished) return
    const target = normalizeCombo(current.combo)
    if (CLIPBOARD_COMBOS[kind] !== target) return
    const recent = lastComboRef.current
    if (recent.combo === target && Date.now() - recent.at < 1500) return
    finishItem({ performed: true, via: 'menu', source: 'hardware' })
  }

  function retry() {
    recorderRef.current.reset()
    startedAtRef.current = null
    setLastWrong(null)
    setResult({})
    practiceRef.current?.focus?.({ preventScroll: true })
  }

  const statusFor = (item) => {
    const itemResult = state?.items?.[item.id]
    if (!isItemFinished(mode, itemResult)) return null
    return gradeKeyboardItem(task, item, itemResult, { platform }).correct ? 'done' : 'wrong'
  }
  const isBonus = items.indexOf(current) >= core
  const inBonus = flow.doneCount >= core && core < items.length

  const missCount = misses[current.id] ?? 0
  // With showKey the keys are lit from the start, so the "Look for…" line is not needed.
  const showHint = !finished && !showKey && missCount >= MISSES_BEFORE_HINT
  const lightKeys = !finished && (showKey || showHint)
  const highlightCodes = lightKeys && hintKey ? codesForKey(hintKey, layout) : []
  const target = showKey ? bigTarget(task, current, platform) : null
  const showPicture = !virtualKeyboard && (mode === 'find_key' || mode === 'symbols')
  const needsRealKeyboard = !!REAL_KEYBOARD_NOTES[mode] && virtualKeyboard
  // The tutor's Student View says it beside the box until every item is done (sketch 17 Dec 2026).
  const showKeysOn =
    readOnly && teacher && typeof state?.keysOn === 'boolean' && !items.every(isDone)

  return (
    <div className="act-panel" data-testid="keyboard-activity" ref={panelRef}>
      <RoundProgress done={flow.doneCount} total={items.length} core={core} />
      {tutor && (
        <TutorItemPicker
          items={items}
          currentId={current.id}
          onSelect={setTutorPickId}
          statusFor={statusFor}
        />
      )}
      {!tutor && inBonus && <BonusBanner />}
      <p className="act-prompt">
        {isBonus && <span className="act-badge">Bonus</span>}{' '}
        {MODE_PROMPTS[mode]?.(task, current, platform) ?? 'Keyboard'}
      </p>

      {showsTypingHistory(task, current) && (
        <TypingHistoryLine
          modeHistory={typingHistoryForMode(history, mode)}
          result={result}
          finished={finished}
        />
      )}

      {target && (
        <div className="act-key-target">
          <span
            className={`act-key-target__symbol${[...target.text].length > 1 ? ' act-key-target__symbol--word' : ''}`}
            data-testid="keyboard-target-symbol"
            role="img"
            aria-label={target.spoken}
          >
            <span aria-hidden="true">{target.text}</span>
          </span>
          {target.words && (
            // Already in the symbol's name above, so not read twice.
            <span
              className="act-key-target__keys"
              data-testid="keyboard-target-keys"
              aria-hidden="true"
            >
              {target.words}
            </span>
          )}
        </div>
      )}
      {/* showKey's one polite live region: the new target when an item comes up, then the calm
          line after a miss (the visible line below is not a second live region). */}
      {target && !readOnly && (
        <p className="act-sr-only" aria-live="polite" data-testid="keyboard-announce">
          {finished ? '' : (lastWrong ?? target.spoken)}
        </p>
      )}

      {mode === 'type_text' && (
        <TargetText text={String(current.text ?? '')} typed={String(result.typed ?? '')} />
      )}

      {mode === 'edit_text' && task.showTarget !== false && (
        <p className="act-target-text">
          <span className="act-edit-label">Make it say: </span>
          {String(current.target ?? '')}
        </p>
      )}

      {showKeysOn && <KeysOnLine keysOn={state.keysOn} />}

      {needsRealKeyboard ? (
        <p className="act-hint" role="status" data-testid="keyboard-needs-keyboard">
          {REAL_KEYBOARD_NOTES[mode]}
        </p>
      ) : mode === 'type_code' ? (
        <div
          ref={practiceRef}
          className="act-practice act-practice--code"
          role="textbox"
          aria-multiline="true"
          tabIndex={readOnly ? -1 : 0}
          aria-readonly={readOnly || undefined}
          aria-label={`Typing area: type this ${task.language === 'html' ? 'HTML' : 'Python'} code line by line, pressing Enter at each line end and Tab or spaces to indent. Press Esc to leave. Code: ${normaliseCode(current.code, task.language)}`}
          data-keyboard-practice="true"
          data-testid="keyboard-type-code"
          onKeyDown={onPracticeKeyDown}
          onPaste={(e) => e.preventDefault()}
          onDrop={(e) => e.preventDefault()}
        >
          <TypeCodeBlock
            code={normaliseCode(current.code, task.language)}
            typed={String(result.typed ?? '')}
            language={task.language}
            showCaret={!readOnly && !finished}
          />
        </div>
      ) : mode === 'edit_text' ? (
        <div
          ref={practiceRef}
          className="act-practice act-practice--edit"
          role="textbox"
          tabIndex={readOnly ? -1 : 0}
          aria-readonly={readOnly || undefined}
          aria-label={`Edit box: ${editModelOf(result).text}. Use the arrow keys, Backspace and Delete to fix it.`}
          data-keyboard-practice="true"
          data-testid="keyboard-edit"
          onKeyDown={onPracticeKeyDown}
          onPaste={(e) => e.preventDefault()}
          onDrop={(e) => e.preventDefault()}
        >
          <EditLine
            model={editModelOf(result)}
            readOnly={readOnly || finished}
            onPlaceCaret={placeCaret}
          />
        </div>
      ) : tabPractice ? (
        <div
          className="act-row"
          role="group"
          aria-label="Practice fields: use the shortcut here"
          data-keyboard-practice="true"
          data-testid="keyboard-tab-fields"
        >
          <p style={{ flexBasis: '100%', margin: 0 }}>
            {readOnly ? 'Practice fields' : 'Click in the last box, then use the shortcut.'}
          </p>
          {TAB_FIELDS.map((label, i) => (
            <label key={label} style={{ display: 'grid', gap: 4 }}>
              <span>{label}</span>
              <input
                ref={i === TAB_FIELDS.length - 1 ? practiceRef : undefined}
                type="text"
                className="act-practice act-practice--field"
                readOnly={readOnly}
                onKeyDown={onPracticeKeyDown}
              />
            </label>
          ))}
        </div>
      ) : mode === 'shortcuts' ? (
        <textarea
          data-keyboard-practice="true"
          ref={practiceRef}
          className="act-practice"
          aria-label="Practice box: use the shortcut here"
          defaultValue={
            current.practiceText ?? 'Practise here. Select some of this text and try the shortcut.'
          }
          readOnly={readOnly}
          onKeyDown={onPracticeKeyDown}
          onCopy={() => onClipboard('copy')}
          onCut={() => onClipboard('cut')}
          onPaste={() => onClipboard('paste')}
        />
      ) : (
        <div
          ref={practiceRef}
          className={showKey ? 'act-practice act-practice--compact' : 'act-practice'}
          role="textbox"
          tabIndex={readOnly ? -1 : 0}
          aria-readonly={readOnly || undefined}
          aria-label={
            mode === 'type_text'
              ? 'Typing area: click here and type the line'
              : 'Practice area: click here, then press the key'
          }
          data-keyboard-practice="true"
          data-testid="keyboard-practice"
          onKeyDown={onPracticeKeyDown}
          onKeyUp={onPracticeKeyUp}
        >
          {mode === 'type_text' ? (
            <span style={{ whiteSpace: 'pre-wrap' }}>
              {String(result.typed ?? '') || (readOnly ? '' : 'Click here and start typing…')}
            </span>
          ) : finished ? (
            <span>
              <SpinTick /> Got it!
            </span>
          ) : (
            <span>{readOnly ? 'Waiting for a key press' : 'Click here, then press the key.'}</span>
          )}
        </div>
      )}

      {mode === 'type_text' && (result.typed ?? '') !== '' && (
        <p className="act-row" aria-live="polite">
          <span className="act-badge">Accuracy {Math.round((result.accuracy ?? 1) * 100)}%</span>
          {task.targetWpm ? (
            <span className="act-badge">
              {result.wpm ?? 0} words a minute (aim for {task.targetWpm})
            </span>
          ) : null}
        </p>
      )}

      {mode === 'type_code' && (result.typed ?? '') !== '' && (
        <p className="act-row" aria-live="polite" data-testid="type-code-stats">
          <span className="act-badge">Accuracy {Math.round((result.accuracy ?? 1) * 100)}%</span>
          <span className="act-badge">
            {result.cpm ?? 0} characters a minute
            {task.targetCpm ? ` (aim for ${task.targetCpm})` : ''}
          </span>
          <span className="act-badge">Corrections {result.corrections ?? 0}</span>
        </p>
      )}

      {lastWrong && !finished && (
        // With showKey the live region above says it; without, this line is its own status.
        <p role={target ? undefined : 'status'}>{lastWrong}</p>
      )}
      {showHint && (
        <p className="act-hint" role="status">
          💡 Look for {describeItem(task, current, platform) ?? 'the key'} — it is lit up on the
          keyboard.
        </p>
      )}
      {finished && grade && !grade.correct && grade.hint && (
        <p className="act-hint" role="status">
          💡 {grade.hint}
        </p>
      )}
      {finished && grade?.correct && <ActivityCorrect>Well done!</ActivityCorrect>}

      {(showPicture || virtualKeyboard) && !needsRealKeyboard && (
        <OnScreenKeyboard
          layout={layout}
          interactive={virtualKeyboard}
          highlightCodes={highlightCodes}
          glow={showKey}
          showCtrl={mode === 'shortcuts'}
          platform={platform}
          onKey={(event) => {
            handleKeyEvent(event)
          }}
        />
      )}

      {!readOnly && finished && grade && !grade.correct && (
        <div className="act-row act-row--submit">
          <button type="button" className="btn-ghost-outline act-btn" onClick={retry}>
            Try again
          </button>
        </div>
      )}
    </div>
  )
}

export default {
  StudentView: KeyboardStudentView,
  BuilderEditor: KeyboardBuilderEditor,
}
