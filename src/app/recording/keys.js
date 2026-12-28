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

/** In the lesson: every shortcut goes to the strip above it. Returns the clean-up. */
export const sendShortcutsUp = () =>
  onShortcut((action) =>
    window.parent.dispatchEvent(new CustomEvent(FROM_LESSON, { detail: action }))
  )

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
