// The tutor's ready messages for a code highlight or pin (sketch OK'd 2 Dec 2026), in the short,
// kind words tutors use in class (Lesson Gen's count of 28 lessons: position, indent, brackets,
// commas, quotes, new lines). Stored in the existing teacherHighlights fields: the emoji picks the
// shape the child sees (NOTE_SHAPES, drawn by teacherHighlightsEditor.js). Pure, writes nothing.

// Child-side shapes, by emoji: a tag at the line's end, an arrow at the pin, or a dashed line.
// `indent`: the line is shaded instead, neighbouring ones share one note (these words and their
// number), and the child indenting the line clears its mark.
export const NOTE_SHAPES = {
  '➡️': { tag: 'move in →', indent: 'Indent these' },
  '⬅️': { tag: '← move back', pin: 'Out' },
  '⬆️': { tag: '↑ move up' },
  '⬇️': { tag: '↓ move down' },
  '⤵️': { after: true },
}

// `line`: stored as a pin on the line, whatever was picked: 'start' = where its code starts,
// 'end' = the end of the last line picked. `only`: the code languages it is shown for (loops and
// colons are Python's, so HTML hides them).
const GROUPS = [
  {
    label: 'Symbols',
    icon: '🔣',
    notes: [
      { words: 'You need a bracket here' },
      { words: 'Take that bracket out' },
      { words: 'Just add a comma' },
      { words: 'Add quote marks' },
      { words: 'No quotes needed' },
      { words: 'Just add a colon :', only: ['python'] },
    ],
  },
  {
    label: 'Where it goes',
    short: 'Where',
    icon: '📍',
    notes: [
      { words: 'Add it here', emoji: '✍️' },
      { words: 'Put it after this line', emoji: '⤵️', line: 'end' },
      { words: 'Move this down', emoji: '⬇️' },
      { words: 'Move this up', emoji: '⬆️' },
      { words: 'Not inside the loop', emoji: '⬅️', line: 'start', only: ['python'] },
    ],
  },
  {
    label: 'Spaces & spelling',
    short: 'Spaces',
    icon: '🔤',
    notes: [
      { words: 'Start a new line here' },
      { words: 'Take a space away' },
      { words: 'Capital letter?' },
      { words: 'Small letter here' },
      { words: 'Check your spelling' },
      { words: 'Make it match the other one' },
    ],
  },
  {
    label: 'Indent',
    icon: '➡️',
    notes: [
      { words: 'Just indent this line', emoji: '➡️', line: 'start' },
      { words: 'Move this back a step', emoji: '⬅️', line: 'start' },
      { words: 'Move this all the way left', emoji: '⬅️', line: 'start' },
      { words: 'Line it up with the one above', emoji: '📏', line: 'start' },
    ],
  },
  {
    label: 'More',
    icon: '⋯',
    notes: [
      { words: 'Look at this line', emoji: '👀' },
      { words: 'Something is missing', emoji: '❓' },
    ],
  },
].map((group) => ({
  ...group,
  notes: group.notes.map((note) => ({ emoji: group.icon, ...note })),
}))

/** The groups for a code language (the module definition's `language`; HTML has no loops). */
export function quickNoteGroups(language) {
  const shown = (note) => !note.only || note.only.includes(language)
  return GROUPS.map((group) => ({ ...group, notes: group.notes.filter(shown) }))
}

export const findQuickNote = (words) =>
  GROUPS.flatMap((group) => group.notes).find((note) => note.words === words) ?? null

/**
 * Where a ready message lands on `text`, from the tutor's pending spot or range: a line message
 * is a pin on its line; else a spot is a pin and a range a highlight. The teacherHighlights entry.
 */
export function placeQuickNote(text, { from, to }, { words, emoji, line }) {
  const lineStart = (pos) => (pos <= 0 ? 0 : text.lastIndexOf('\n', pos - 1) + 1)
  let at = from === to ? from : null
  if (line === 'start') {
    const start = lineStart(from)
    at = start + /^[ \t]*/.exec(text.slice(start))[0].length
  } else if (line === 'end') {
    // A range ending at the very start of a line (a whole line with its newline) ends the line before.
    const last = to > from && lineStart(to) === to ? to - 1 : to
    const end = text.indexOf('\n', last)
    at = end === -1 ? text.length : end
  }
  if (at === null) return { from, to, emoji, note: words }
  return { from: at, to: at, kind: 'pin', emoji, note: words }
}

/** As placeQuickNote, but an indent message dragged over several lines marks each one with code. */
export function quickNoteMarks(text, { from, to }, note) {
  const marks = []
  if (NOTE_SHAPES[note.emoji]?.indent) {
    for (let at = from; at < to;) {
      const next = text.indexOf('\n', at) + 1 || text.length
      const mark = placeQuickNote(text, { from: at, to: at }, note)
      // A drag that starts at the very end of a line takes none of that line.
      if (text[at] !== '\n' && /\S/.test(text.slice(mark.from, next))) marks.push(mark)
      at = next
    }
  }
  return marks.length ? marks : [placeQuickNote(text, { from, to }, note)]
}
