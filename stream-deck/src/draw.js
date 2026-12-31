// A face (faces.js) as a 144 x 144 picture, the size a Stream Deck key takes. Plain attributes and
// one font name: the Stream Deck app draws SVG itself, and need not know all a browser does.

const TONES = {
  tell: ['#1a1a22', '#fff', '#a9a9b8'],
  dark: ['#0a0a0d', '#fff', '#a9a9b8'],
  act: ['#6321cc', '#fff'],
  wants: ['#fca605', '#1a1a22'],
  rec: ['#9b1c1c', '#fff'],
  live: ['#dc2626', '#fff'],
  good: ['#15803d', '#fff'],
  amber: ['#b45309', '#fff'],
  grey: ['#3a3a47', '#fff'],
}
const GOLD = '#fca605'
const line = (colour, width = 6) =>
  `fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`

// Each in a 48 x 48 box; `c` is the face's own colour.
const ICONS = {
  next: (c) => `<path fill="${c}" d="M10 4 42 24 10 44Z"/>`,
  back: (c) => `<path fill="${c}" d="M38 4 6 24 38 44Z"/>`,
  skip: (c) => `<path fill="${c}" d="M4 4 34 24 4 44ZM36 4h9v40h-9Z"/>`,
  tick: (c) => `<path ${line(c, 9)} d="M6 26 18 38 42 10"/>`,
  dot: () => '<circle cx="24" cy="26" r="17" fill="#ef4444"/>',
  ring: () => `<circle cx="24" cy="26" r="15" ${line('#ef4444')}/>`,
  stop: (c) => `<rect x="4" y="4" width="40" height="40" rx="5" fill="${c}"/>`,
  pause: (c) => `<path fill="${c}" d="M5 2h14v44H5ZM29 2h14v44H29Z"/>`,
  flag: (c) => `<path fill="${c}" d="M6 0h5v4h34l-8 13 8 13H11v18H6Z"/>`,
  again: (c) =>
    `<path ${line(c)} d="M38 15A18 18 0 1 0 42 27"/><path fill="${c}" d="M29 17 45 19 43 3Z"/>`,
  clock: (c) =>
    `<circle cx="24" cy="27" r="19" ${line(c)}/><path ${line(c)} d="M24 16v11l8 5M19 2h10"/>`,
  live: (c) =>
    `<circle cx="24" cy="24" r="5" fill="${c}"/><path ${line(c, 4)} d="M14 14a15 15 0 0 0 0 20M34 14a15 15 0 0 1 0 20M6 6a26 26 0 0 0 0 36M42 6a26 26 0 0 1 0 36"/>`,
  wave: (c) =>
    `<path fill="${c}" d="M24 2a5 5 0 0 1 5 5c8 2 11 9 11 18l4 9H4l4-9c0-9 3-16 11-18a5 5 0 0 1 5-5ZM17 38h14a7 7 0 0 1-14 0Z"/>`,
  medal: () =>
    `<path fill="${GOLD}" d="M8 0h10l8 16-7 4ZM40 0H30l-8 16 7 4Z"/><circle cx="24" cy="31" r="16" fill="${GOLD}"/><path fill="#1a1a22" d="m24 21 3 7h7l-6 5 2 7-6-4-6 4 2-7-6-5h7Z"/>`,
}

// A name can be cut through an emoji, and half of one cannot go in a picture's address.
const escape = (text) =>
  String(text)
    .toWellFormed()
    .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

function text([words, size, faint, colour], y, [, ink, faded = ink]) {
  // Long names and titles shrink to the key.
  const fits = Math.min(size, 128 / (String(words).length * 0.6))
  const fill = colour === 'gold' ? GOLD : faint ? faded : ink
  return write(words, y, fits, fill)
}
const write = (words, y, size, fill) =>
  `<text x="72" y="${y}" font-family="Segoe UI" font-weight="700" font-size="${size}" text-anchor="middle" fill="${fill}">${escape(words)}</text>`

/**
 * The picture, labelled with the words on it. `held` is how much of a hold is done, 0 to 1. `said`
 * is an answer to show over the face.
 */
export function draw(face, { held = 0, said } = {}) {
  const shown = said ? { tone: 'wants', lines: said.map((word) => [word, 19]) } : face
  const tone = TONES[shown?.tone ?? 'dark']
  const parts = [`<rect width="144" height="144" fill="${tone[0]}"/>`]
  if (shown) {
    const { icon, ring, bar, lines, quietHold } = shown
    const strip = shown.hold && !quietHold
    if (held) parts.push(`<rect width="${144 * held}" height="144" fill="#fff" opacity=".3"/>`)
    if (icon)
      parts.push(
        `<g transform="translate(46 ${strip ? 10 : 14}) scale(1.08)">${ICONS[icon](tone[1])}</g>`
      )
    const round = 2 * Math.PI * 46
    if (ring != null)
      parts.push(
        `<g transform="rotate(-90 72 62)" fill="none" stroke-width="10"><circle cx="72" cy="62" r="46" stroke="#3a3a47"/><circle cx="72" cy="62" r="46" stroke="#22c55e" stroke-dasharray="${round * ring} ${round}"/></g>`
      )
    // Lines share what is left of the key under an icon, or all of it.
    const top = icon ? 66 : ring != null ? 38 : 8
    const bottom = strip ? 120 : bar != null ? 120 : 138
    const heights = lines.map(([, size]) => size * 1.25)
    const spare = (bottom - top - heights.reduce((a, b) => a + b, 0)) / (lines.length + 1)
    let y = top
    if (ring != null) {
      parts.push(text(lines[0], 73, tone), text(lines[1], 134, tone))
    } else
      lines.forEach((line, i) => {
        y += Math.max(0, spare) + heights[i]
        parts.push(text(line, y - heights[i] * 0.24, tone))
      })
    if (bar != null)
      parts.push(
        `<rect x="18" y="122" width="108" height="8" rx="4" fill="#3a3a47"/><rect x="18" y="122" width="${108 * bar}" height="8" rx="4" fill="#a78bfa"/>`
      )
    if (strip)
      parts.push(
        `<rect y="122" width="144" height="22" opacity=".35"/>`,
        write('HOLD', 138, 14, '#fff')
      )
  }
  const label = escape((shown?.lines ?? []).map(([words]) => words).join(' '))
  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144" aria-label="${label}">${parts.join('')}</svg>`
}
