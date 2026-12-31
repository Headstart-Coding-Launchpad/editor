// The strip's keyboard shortcuts, by physical key (event.code), so Shift and the keyboard layout
// don't matter. They work while typing in any editor: the lesson hands them up to the strip.
const WITH_ALT_SHIFT = {
  ArrowRight: 'next',
  ArrowLeft: 'back',
  KeyR: 'record',
  KeyG: 'go',
  KeyT: 'restart',
}
const ALONE = { PageDown: 'next', PageUp: 'back' } // what a presentation clicker sends
const FROM_LESSON = 'recording-key'
const LESSON_USED = 'recording-lesson-used'

function actionOf({ code, key, altKey, shiftKey, ctrlKey, metaKey }) {
  if (ctrlKey || metaKey || altKey !== shiftKey) return null
  if (altKey) return WITH_ALT_SHIFT[code] ?? null
  return ALONE[code] ?? ALONE[key] ?? null
}

// First in line, so no editor, Blockly or the browser's own shortcut sees the key too.
function onShortcut(act) {
  const onKey = (e) => {
    const action = actionOf(e)
    if (!action) return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (!e.repeat) act(action)
  }
  window.addEventListener('keydown', onKey, true)
  return () => window.removeEventListener('keydown', onKey, true)
}

/** In the lesson: every shortcut, and a click into it, goes to the strip above. Returns the clean-up. */
export function sendShortcutsUp() {
  const stop = onShortcut((action) => press(window.parent, action))
  const used = () => window.parent.dispatchEvent(new CustomEvent(LESSON_USED))
  window.addEventListener('focus', used)
  return () => {
    stop()
    window.removeEventListener('focus', used)
  }
}

const press = (strip, action) =>
  strip.dispatchEvent(new CustomEvent(FROM_LESSON, { detail: action }))

/** For the Stream Deck (src/app/deck/), in the strip's page: as the shortcut, or `stop`, would. */
export const pressStrip = (action) => press(window, action)

/** Presses the filmed lesson's own Next, so times and cuts are kept as ever. False: it can't yet. */
export function pressLessonNext() {
  const lesson = document.querySelector('iframe[data-recorded-lesson]')?.contentDocument
  const next = lesson?.querySelector('[data-nav="next"]')
  if (!next || next.disabled) return false
  next.click()
  return true
}

/** The lesson under the strip was clicked into. Returns the clean-up. */
export function onLessonUsed(listener) {
  window.addEventListener(LESSON_USED, listener)
  return () => window.removeEventListener(LESSON_USED, listener)
}

/** In the strip: `act(action)` for a shortcut pressed here or in the lesson. Returns the clean-up. */
export function onShortcuts(act) {
  const fromLesson = (e) => act(e.detail)
  const stop = onShortcut(act)
  window.addEventListener(FROM_LESSON, fromLesson)
  return () => {
    stop()
    window.removeEventListener(FROM_LESSON, fromLesson)
  }
}
