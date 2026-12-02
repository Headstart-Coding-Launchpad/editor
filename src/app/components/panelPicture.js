const animationKey = (a) => `${a.animationName} ${a.effect?.pseudoElement ?? ''}`

/**
 * A static copy of what a panel shows right now. DOM only, with no React tree, so nothing in it
 * can run an effect, a timer or a callback. Returns the ref callback that shows it in an empty node.
 * A copied iframe loads its page again (a sandboxed page can't be read from outside); the app has
 * no listener for it, and it may not open dialogs.
 */
export function takePicture(panel) {
  const originals = [...panel.querySelectorAll('*')]
  const copy = panel.cloneNode(true)
  const copies = [...copy.querySelectorAll('*')]
  const scrolled = []
  originals.forEach((from, i) => {
    const to = copies[i]
    if (from.scrollTop || from.scrollLeft) scrolled.push([to, from.scrollTop, from.scrollLeft])
    if (from.tagName === 'CANVAS' && from.width && from.height) {
      to.getContext('2d')?.drawImage(from, 0, 0)
    } else if (from.tagName === 'TEXTAREA' || from.tagName === 'SELECT') {
      to.value = from.value
    } else if (from.type === 'radio') {
      to.removeAttribute('name') // or it would share a group with the new task's radios
    } else if (from.tagName === 'IFRAME' && from.hasAttribute('sandbox')) {
      to.setAttribute('sandbox', from.getAttribute('sandbox').replace('allow-modals', '').trim())
    }
  })
  // A copy's CSS animations start again from the beginning, so note where each one had got to.
  const playing = (panel.getAnimations?.({ subtree: true }) ?? []).map((a) => ({
    target: copies[originals.indexOf(a.effect?.target)],
    key: animationKey(a),
    time: a.currentTime,
  }))

  return function showPicture(node) {
    if (!node) return
    node.setAttribute('inert', '')
    node.append(...copy.childNodes)
    for (const [element, top, left] of scrolled) {
      element.scrollTop = top
      element.scrollLeft = left
    }
    for (const animation of node.getAnimations?.({ subtree: true }) ?? []) {
      const target = animation.effect?.target
      if (!animation.animationName || target === node) continue // the panel's own slide out
      const was = playing.find((p) => p.target === target && p.key === animationKey(animation))
      if (was) animation.currentTime = was.time
      else animation.cancel() // it had already finished
    }
  }
}
