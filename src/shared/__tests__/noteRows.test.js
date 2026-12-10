import { describe, expect, it } from 'vitest'
import { rewrapAllowed } from '../noteRows'

// A line hint's pill whose wrap keeps flipping must stop re-measuring, or the page freezes
// (a child's Python task, Ryan 8 Dec).
describe('rewrapAllowed', () => {
  it('allows 6 rewraps a second per editor, then stops until the second is up', () => {
    const view = {}
    const results = Array.from({ length: 8 }, (_, i) => rewrapAllowed(view, 1000 + i))
    expect(results).toEqual([true, true, true, true, true, true, false, false])
    expect(rewrapAllowed(view, 2001)).toBe(true)
  })

  it('counts each editor on its own', () => {
    const a = {}
    const b = {}
    for (let i = 0; i < 7; i++) rewrapAllowed(a, 5000)
    expect(rewrapAllowed(a, 5000)).toBe(false)
    expect(rewrapAllowed(b, 5000)).toBe(true)
  })
})
