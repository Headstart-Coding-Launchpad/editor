import { describe, expect, it } from 'vitest'
import { findQuickNote, placeQuickNote, quickNoteGroups } from '../tutorQuickNotes'

const code = 'for turn in range(3):\n    score = 1\nprint(turn)\n'
const at = (text) => code.indexOf(text)

describe('placeQuickNote (where a ready message lands)', () => {
  it('pins at a spot and highlights a selection', () => {
    const spot = { from: at('score') + 2, to: at('score') + 2 }
    expect(placeQuickNote(code, spot, findQuickNote('Add it here'))).toEqual({
      from: spot.from,
      to: spot.from,
      kind: 'pin',
      emoji: '✍️',
      note: 'Add it here',
    })
    const range = { from: at('turn)'), to: at('turn)') + 4 }
    expect(placeQuickNote(code, range, findQuickNote('Check your spelling'))).toEqual({
      ...range,
      emoji: '🔤',
      note: 'Check your spelling',
    })
  })

  it('stores an indent message as a pin at the start of the code on its line, even after a drag', () => {
    const indent = findQuickNote('Just indent this line')
    const lineStart = at('print')
    for (const pending of [
      { from: lineStart + 3, to: lineStart + 3 },
      { from: lineStart + 2, to: lineStart + 8 },
    ]) {
      expect(placeQuickNote(code, pending, indent)).toMatchObject({
        from: lineStart,
        to: lineStart,
        kind: 'pin',
        emoji: '➡️',
      })
    }
    // On an indented line the pin goes after the spaces.
    expect(
      placeQuickNote(
        code,
        { from: at('score'), to: at('score') },
        findQuickNote('Move this back a step')
      )
    ).toMatchObject({ from: at('score'), kind: 'pin', emoji: '⬅️' })
  })

  it('finds line 1 when the code starts with a blank line', () => {
    const text = 'XXprint(1)'.replace('XX', String.fromCharCode(10))
    expect(
      placeQuickNote(text, { from: 0, to: 0 }, findQuickNote('Just indent this line'))
    ).toMatchObject({ from: 0 })
  })

  it('puts "after this line" at the end of the last line picked', () => {
    const range = { from: at('for'), to: at('print') } // ends at the start of line 3
    expect(placeQuickNote(code, range, findQuickNote('Put it after this line'))).toMatchObject({
      from: at('\nprint'),
      to: at('\nprint'),
      kind: 'pin',
      emoji: '⤵️',
    })
  })
})

describe('quickNoteGroups', () => {
  const words = (language) =>
    quickNoteGroups(language).flatMap((group) => group.notes.map((note) => note.words))

  it('keeps the sketch order of groups and hides loop and colon wording for HTML', () => {
    expect(quickNoteGroups('python').map((group) => group.label)).toEqual([
      'Symbols',
      'Where it goes',
      'Spaces & spelling',
      'Indent',
      'More',
    ])
    expect(words('python')).toEqual(
      expect.arrayContaining(['Not inside the loop', 'Just add a colon :'])
    )
    expect(words('html')).not.toContain('Not inside the loop')
    expect(words('html')).not.toContain('Just add a colon :')
    expect(words('html')).toContain('Add quote marks')
  })

  it('keeps every message short (it fits a pin, at most 80 characters)', () => {
    for (const w of words('python')) expect(w.length).toBeLessThanOrEqual(40)
  })
})
