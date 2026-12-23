// Speech bubbles. Returns a function that takes the bubble down again, which does nothing once
// another script has put up a newer one (a restarted script, or one running beside it).
const latest = new WeakMap() // sprite state → token of the bubble it shows

export function showBubble(state, onUpdate, text, type) {
  const token = {}
  latest.set(state, token)
  state.bubble = text
  if (type) state.bubbleType = type
  onUpdate({ ...state })
  return () => {
    if (latest.get(state) !== token) return
    state.bubble = ''
    onUpdate({ ...state })
  }
}
