// Pure logic for the Keyboard activity: task validation and grading for type_text, find_key,
// symbols and shortcuts. The student view records input with src/shared/input and stores a
// small per-item result; this file only reads those results. Node-safe.

import {
  DEFAULT_LAYOUT,
  describeCharKeys,
  getKeyForChar,
  isReservedCombo,
  isSupportedLayout,
  keyName,
  modKeyName,
  normalizeCombo,
} from '../../shared/input/index.js'
import { gradeEditItem, validateEditItem } from './editText.js'
import { TYPE_CODE_LANGUAGES, gradeTypeCodeItem, validateTypeCodeItem } from './typeCode.js'
import { coreCountOf, validateCoreItems } from '../round.js'
import { FALLING_ROUND_ID, gradeFallingRound, validateFallingWordsTask } from './fallingWords.js'

export const KEYBOARD_MODES = [
  'type_text',
  'find_key',
  'symbols',
  'shortcuts',
  'edit_text',
  'type_code',
  'falling_words',
]

// The items a task is marked on. falling_words has no authored items: its one round is stored
// as a single item so every mode's results read the same way.
export function keyboardItems(task) {
  if (task?.mode === 'falling_words') return [{ id: FALLING_ROUND_ID }]
  return Array.isArray(task?.items) ? task.items : []
}

// Named keys a find_key item may ask for, besides any typeable character.
export const NAMED_KEYS = [
  'Enter',
  'Backspace',
  'Tab',
  'Shift',
  'Space',
  'CapsLock',
  'Delete',
  'Escape',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
]

// Modes whose task may set `showKey` (request 133): the target big, its keys lit from the start.
// They are also the modes that show the keyboard picture on a laptop.
export const SHOW_KEY_MODES = ['find_key', 'symbols']

// Where a `key:<key>` highlight can glow in a mode (request 133): 'all' (the keyboard picture on a
// laptop, the on-screen keyboard on a tablet), 'touch' (only tablets' on-screen keyboard: type_text
// and shortcuts) or 'none' (edit_text and type_code ask tablets for a real keyboard, and
// falling_words has no keyboard on screen).
export function keyboardHighlightReach(mode) {
  if (SHOW_KEY_MODES.includes(mode)) return 'all'
  return mode === 'type_text' || mode === 'shortcuts' ? 'touch' : 'none'
}

const MAX_TEXT_LENGTH = 200

const capitalsIn = (text) => [...text].filter((c) => c !== c.toLowerCase()).length

// Modes whose results feed typing history (src/shared/typingHistory.js), so `showHistory` means
// something there.
const SHOW_HISTORY_MODES = ['type_text', 'type_code', 'falling_words']

function validateShowHistory(task, where, errors, warnings) {
  const usesHistory = SHOW_HISTORY_MODES.includes(task.mode)
  if (task.showHistory != null && typeof task.showHistory !== 'boolean') {
    errors.push(`${where}: showHistory must be true or false.`)
  } else if (task.showHistory === true && !usesHistory) {
    warnings.push(
      `${where}: showHistory only works on type_text, type_code and falling_words tasks, so it is ignored here.`
    )
  }
  const items = Array.isArray(task.items) ? task.items : []
  items.forEach((item, i) => {
    if (item?.showHistory == null) return
    if (typeof item.showHistory !== 'boolean') {
      errors.push(`${where} item ${i + 1}: showHistory must be true or false.`)
    } else if (!['type_text', 'type_code'].includes(task.mode)) {
      warnings.push(
        `${where} item ${i + 1}: showHistory on an item only works on type_text and type_code tasks, so it is ignored here.`
      )
    }
  })
}

export function validateKeyboardTask(task, n) {
  const errors = []
  const warnings = []
  const where = `Task ${n}`
  if (!KEYBOARD_MODES.includes(task?.mode)) {
    errors.push(`${where}: keyboard mode must be one of ${KEYBOARD_MODES.join(', ')}.`)
    return { errors, warnings }
  }
  const layout = task.layout ?? DEFAULT_LAYOUT
  if (!isSupportedLayout(layout)) {
    errors.push(`${where}: keyboard layout "${layout}" is not supported (use "uk").`)
    return { errors, warnings }
  }
  if (task.minAccuracy != null && !(task.minAccuracy > 0 && task.minAccuracy <= 1)) {
    errors.push(`${where}: minAccuracy must be a number above 0 and at most 1.`)
  }
  if (task.targetWpm != null && !(Number.isFinite(task.targetWpm) && task.targetWpm > 0)) {
    errors.push(`${where}: targetWpm must be a positive number.`)
  }
  if (task.minKept != null && !(task.minKept > 0 && task.minKept <= 1)) {
    errors.push(`${where}: minKept must be a number above 0 and at most 1.`)
  }
  if (task.targetCpm != null && !(Number.isFinite(task.targetCpm) && task.targetCpm > 0)) {
    errors.push(`${where}: targetCpm must be a positive number.`)
  }
  if (
    task.mode === 'type_code' &&
    task.language != null &&
    !TYPE_CODE_LANGUAGES.includes(task.language)
  ) {
    errors.push(`${where}: type_code language must be one of ${TYPE_CODE_LANGUAGES.join(', ')}.`)
  }
  validateShowHistory(task, where, errors, warnings)
  // showKey (request 133): find_key and symbols only.
  if (task.showKey != null) {
    if (typeof task.showKey !== 'boolean') errors.push(`${where}: showKey must be true or false.`)
    else if (!SHOW_KEY_MODES.includes(task.mode)) {
      warnings.push(
        `${where}: showKey only works in find_key and symbols modes; it is ignored here.`
      )
    }
  }
  // highlight: "key:…" (request 133 part B) glows on the keyboard picture (laptops, find_key and
  // symbols) or tablets' on-screen keyboard (those and type_text, shortcuts).
  const reach = keyboardHighlightReach(task.mode)
  if (task.highlight != null && reach === 'touch') {
    warnings.push(
      `${where}: highlight only shows on the on-screen keyboard (tablets) in ${task.mode} mode; laptops have no keyboard picture here.`
    )
  } else if (task.highlight != null && reach === 'none') {
    warnings.push(
      `${where}: highlight shows nowhere in ${task.mode} mode (no keyboard picture, and no on-screen keyboard on tablets); remove it.`
    )
  }
  if (task.mode === 'falling_words') {
    if (task.coreItems != null) {
      warnings.push(
        `${where}: coreItems is ignored for falling_words (it is one round, not a list of items).`
      )
    }
    errors.push(...validateFallingWordsTask(task, where, (c) => !!getKeyForChar(c, layout)))
    return { errors, warnings }
  }
  const items = Array.isArray(task.items) ? task.items : []
  if (items.length === 0) errors.push(`${where}: keyboard task needs at least one item.`)
  else {
    const coreError = validateCoreItems(task, where, items.length)
    if (coreError) errors.push(coreError)
  }
  const seen = new Set()
  items.forEach((item, i) => {
    const label = `${where} item ${i + 1}`
    if (item?.id == null || item.id === '') errors.push(`${label}: needs an id.`)
    else if (seen.has(String(item.id)))
      errors.push(`${label}: id "${item.id}" is used more than once.`)
    seen.add(String(item?.id))

    if (task.mode === 'type_text') {
      const text = String(item?.text ?? '')
      if (!text) errors.push(`${label}: text is required.`)
      else if (text.length > MAX_TEXT_LENGTH) {
        errors.push(`${label}: text must be at most ${MAX_TEXT_LENGTH} characters.`)
      } else {
        const untypeable = [...new Set([...text].filter((c) => !getKeyForChar(c, layout)))]
        if (untypeable.length) {
          errors.push(
            `${label}: can't be typed on a ${layout.toUpperCase()} keyboard: ${untypeable.join(' ')}`
          )
        }
      }
    } else if (task.mode === 'find_key') {
      const key = item?.key
      if (!NAMED_KEYS.includes(key) && !(typeof key === 'string' && getKeyForChar(key, layout))) {
        errors.push(`${label}: key must be a character or one of ${NAMED_KEYS.join(', ')}.`)
      }
    } else if (task.mode === 'symbols') {
      const char = item?.char
      if (typeof char !== 'string' || [...char].length !== 1 || !getKeyForChar(char, layout)) {
        errors.push(
          `${label}: char must be one character that can be typed on a ${layout.toUpperCase()} keyboard.`
        )
      }
    } else if (task.mode === 'type_code') {
      errors.push(...validateTypeCodeItem(item, label, (c) => !!getKeyForChar(c, layout)))
    } else if (task.mode === 'edit_text') {
      const isTypeable = (c) => !!getKeyForChar(c, layout)
      errors.push(...validateEditItem(item, label, isTypeable, MAX_TEXT_LENGTH))
    } else if (task.mode === 'shortcuts') {
      const combo = normalizeCombo(item?.combo)
      const parts = combo.split('+')
      const key = parts[parts.length - 1]
      if (!combo || parts.length < 2 || ['mod', 'alt', 'shift'].includes(key)) {
        errors.push(`${label}: combo must be a shortcut like "Ctrl+C".`)
      } else if (parts.slice(0, -1).every((mod) => mod === 'shift') && isTypedKey(key)) {
        // Shift with a character key just types it (Shift+A is "A"), so it is never a shortcut.
        errors.push(
          `${label}: "${item.combo}" just types a character. Use Ctrl, Cmd or Alt, or Shift with a key like Tab or an arrow key.`
        )
      } else if (isReservedCombo(combo)) {
        errors.push(
          `${label}: "${item.combo}" is kept by the browser, so students can't press it here. Teach it with a quiz question instead.`
        )
      }
      if (!item?.prompt)
        warnings.push(`${label}: add a prompt telling students what the shortcut does.`)
    }
  })
  return { errors, warnings }
}

// A combo key part that types a character rather than doing something ('a', '2', 'space').
function isTypedKey(key) {
  return key.length === 1 || key === 'space'
}

// Named keys by their lower-case combo part ('delete' → 'Delete').
const NAMED_BY_PART = Object.fromEntries(
  [...NAMED_KEYS, 'Home', 'End'].map((key) => [key.toLowerCase(), key])
)

// A combo part as it's labelled on the student's keyboard ('mod' → Ctrl, or Cmd on a Mac).
export function describeComboPart(part, platform) {
  if (part === 'mod') return modKeyName(platform)
  if (NAMED_BY_PART[part]) return keyName(NAMED_BY_PART[part], platform)
  return part.length === 1 ? part.toUpperCase() : part
}

// What the student has to press, in words ("Shift + 2"), for prompts and hints. `platform`
// (src/shared/input/platform.js) names keys as the student's own keyboard does.
export function describeItem(task, item, platform) {
  const layout = task?.layout ?? DEFAULT_LAYOUT
  switch (task?.mode) {
    case 'symbols':
      return describeCharKeys(item.char, layout)
    case 'find_key':
      return NAMED_KEYS.includes(item.key)
        ? keyName(item.key, platform)
        : describeCharKeys(item.key, layout)
    case 'shortcuts':
      return normalizeCombo(item.combo)
        .split('+')
        .map((part) => describeComboPart(part, platform))
        .join(' + ')
    default:
      return null
  }
}

// Grade one item from the result the student view stored for it:
//   type_text: { typed, accuracy, wpm, shiftCapitals, capsLockCapitals, source }
//   find_key:  { pressed }
//   symbols:   { typedChar, shift }
//   shortcuts: { performed, via }   (via: 'keyboard' | 'menu')
//   edit_text: { text, orig, caret, anchor, used, source, done }   (see editText.js)
//   type_code: { mode, typed, accuracy, cpm, wpm, corrections, timeMs, source, done }
//   falling_words (one item, 'round'): { mode, cleared, missed, gotByWord, missedByWord, score, accuracy, cpm, wpm,
//              corrections, timeMs, source, done }   (see fallingWords.js)
// The typing modes (type_text, type_code, falling_words) all record mode, cpm, wpm, accuracy,
// corrections, timeMs and done, so typing history can read them the same way.
// `platform` names the keys in hints as the student's keyboard does (Mac, Chromebook).
export function gradeKeyboardItem(task, item, result = {}, { platform } = {}) {
  const hardwareOk = !item.hardwareOnly || result.source !== 'virtual'
  switch (task?.mode) {
    case 'edit_text':
      return gradeEditItem(task, item, result, platform)
    case 'type_code':
      return gradeTypeCodeItem(task, item, result)
    case 'falling_words':
      return gradeFallingRound(result)
    case 'type_text': {
      const typed = String(result.typed ?? '')
      const minAccuracy = task.minAccuracy ?? 1
      const accurate =
        typed === item.text ||
        (typed.length >= item.text.length && (result.accuracy ?? 0) >= minAccuracy)
      if (!accurate) return { correct: false, hint: 'Check your typing matches the line exactly.' }
      const needsShift =
        (item.requireShiftForCapitals ?? task.requireShiftForCapitals) && capitalsIn(item.text) > 0
      if (needsShift && (result.capsLockCapitals ?? 0) > 0) {
        return {
          correct: false,
          hint: `Try holding Shift for capital letters instead of ${platform === 'chromeos' ? 'Caps Lock (Alt + Search)' : 'Caps Lock'}.`,
        }
      }
      if (task.targetWpm && (result.wpm ?? 0) < task.targetWpm) {
        return {
          correct: false,
          hint: `Nearly! Try again a little faster (aim for ${task.targetWpm} words a minute).`,
        }
      }
      if (!hardwareOk) return { correct: false, hint: 'Use a real keyboard for this one.' }
      return { correct: true, hint: null }
    }
    case 'find_key':
      return result.pressed && hardwareOk
        ? { correct: true, hint: null }
        : { correct: false, hint: `Look for the ${describeItem(task, item, platform)} key.` }
    case 'symbols': {
      const key = getKeyForChar(item.char, task.layout ?? DEFAULT_LAYOUT)
      if (result.typedChar === item.char && (!key?.shift || result.shift) && hardwareOk) {
        return { correct: true, hint: null }
      }
      return { correct: false, hint: `Press ${describeItem(task, item)}.` }
    }
    case 'shortcuts':
      if (result.performed && result.via === 'keyboard' && hardwareOk)
        return { correct: true, hint: null }
      return result.performed
        ? { correct: false, hint: `Use the keys this time: ${describeItem(task, item, platform)}.` }
        : { correct: false, hint: `Press ${describeItem(task, item, platform)}.` }
    default:
      return { correct: false, hint: null }
  }
}

export function gradeKeyboardTask(task, state = {}) {
  const items = keyboardItems(task)
  // The student's platform (recorded by the view) names keys in the hints.
  const options = { platform: state?.device?.platform }
  const results = items.map((item) =>
    gradeKeyboardItem(task, item, state?.items?.[item.id], options)
  )
  const correct = results.filter((r) => r.correct).length
  // The goal is the core items (all of them unless task.coreItems says fewer); the rest are bonus.
  const core = task?.mode === 'falling_words' ? items.length : coreCountOf(task, items.length)
  const firstWrong = results.find((r) => !r.correct)
  return {
    total: items.length,
    correct,
    core,
    done: items.length > 0 && correct >= core,
    hint: firstWrong?.hint ?? null,
  }
}

// Live badges (the activity's `badgeResult`), for the Keyboard Ace badge: the core items done and,
// for the typing modes (type_text, type_code, falling_words, whose results hold `accuracy`), the
// lowest accuracy among them, as the 0 to 1 number the student sees as a percentage. `accuracy` is
// null for the other modes (no measure) and for shown answers (`solution`). `missed` is the
// falling words that reached the bottom (0 in the other modes). Speed is never read.
export function keyboardBadgeResult(task, state = {}) {
  const { core } = gradeKeyboardTask(task, state)
  const options = { platform: state?.device?.platform }
  const done = keyboardItems(task)
    .map((item) => ({ item, result: state?.items?.[item.id] ?? {} }))
    .filter(({ item, result }) => gradeKeyboardItem(task, item, result, options).correct)
    .slice(0, core)
  const measured = ['type_text', 'type_code', 'falling_words'].includes(task?.mode)
  const accuracies = done.map(({ result }) => Number(result.accuracy))
  const usable =
    measured &&
    done.length > 0 &&
    done.every(({ result }) => !result.solution) &&
    accuracies.every((value) => Number.isFinite(value))
  return {
    core,
    tries: done.length,
    accuracy: usable ? Math.min(...accuracies) : null,
    missed: done.reduce((sum, { result }) => sum + (Number(result.missed) || 0), 0),
  }
}
