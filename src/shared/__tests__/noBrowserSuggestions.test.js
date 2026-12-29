import { describe, expect, it } from 'vitest'
import { noBrowserSuggestions } from '../noBrowserSuggestions'

const focus = (html) => {
  document.body.innerHTML = html
  const box = document.body.firstElementChild
  box.focus()
  return box.getAttribute('autocomplete')
}

describe('noBrowserSuggestions', () => {
  noBrowserSuggestions()

  it('switches off past entries on a box as it is focused', () => {
    expect(focus('<input>')).toBe('off')
    expect(focus('<input type="number">')).toBe('off')
    expect(focus('<input type="search">')).toBe('off')
  })

  it('leaves sign-in boxes and boxes with their own setting alone', () => {
    expect(focus('<input type="email">')).toBeNull()
    expect(focus('<input type="password">')).toBeNull()
    expect(focus('<input autocomplete="username">')).toBe('username')
  })
})
