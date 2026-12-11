const animationKey = (a) => `${a.animationName} ${a.effect?.pseudoElement ?? ''}`

// A static DOM copy of what a panel shows now (no React tree: no effects, timers or callbacks),
// returned as the ref callback that shows it. Copied iframes reload, without dialogs or Arcade games.
export function takePicture(panel) {
  if (!panel) return undefined
  const originals = [...panel.querySelectorAll('*')]
  const copy = panel.cloneNode(true)
  const copies = [...copy.querySelectorAll('*')]
  const scrolled = []
  // The copy sits before the live panel in the page, so its ids would be found first: rename them
  // and the references to them (url(#id), href="#id", for="id").
  const rename = (id) => `${id}~was`
  const ids = new Set(copies.filter((el) => el.id).map((el) => el.id))
  originals.forEach((from, i) => {
    const to = copies[i]
    if (to.id) to.id = rename(to.id)
    for (const { name, value } of [...to.attributes]) {
      if (name === 'id') continue
      const next =
        name === 'for' && ids.has(value)
          ? rename(value)
          : value.replace(/url\(\s*#([^)\s]+)\s*\)/g, (m, id) =>
              ids.has(id) ? `url(#${rename(id)})` : m
            )
      const link = /^(xlink:)?href$/.test(name) && value.startsWith('#') && ids.has(value.slice(1))
      if (link) to.setAttribute(name, `#${rename(value.slice(1))}`)
      else if (next !== value) to.setAttribute(name, next)
    }
    if (from.tagName === 'AUDIO' || from.tagName === 'VIDEO') to.removeAttribute('autoplay')
    if (from.scrollTop || from.scrollLeft) scrolled.push([to, from.scrollTop, from.scrollLeft])
    if (from.tagName === 'CANVAS' && from.width && from.height) {
      to.getContext('2d')?.drawImage(from, 0, 0)
    } else if (from.tagName === 'TEXTAREA' || from.tagName === 'SELECT') {
      to.value = from.value
    } else if (from.type === 'radio') {
      to.removeAttribute('name') // or it would share a group with the new task's radios
    } else if (from.tagName === 'IFRAME' && from.hasAttribute('sandbox')) {
      to.setAttribute('sandbox', from.getAttribute('sandbox').replace('allow-modals', '').trim())
      if (to.matches('[sandbox*=allow-scripts]')) to.removeAttribute('srcdoc') // don't rerun: a box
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
