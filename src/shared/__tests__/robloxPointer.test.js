import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { findPointedLine, makePointer, readPointer } from '../roblox/pointer.js'

// The panel's Lua is held to the same cases by hand (tests/roblox/run.mjs).
const { cases } = JSON.parse(readFileSync('src/shared/__tests__/robloxPointer.cases.json', 'utf8'))

describe('pointing at a line', () => {
  it.each(cases)('%s', (_name, pointer, code, near, line) => {
    expect(findPointedLine(pointer, code, near)).toBe(line)
  })

  it('keeps the line’s own words, or for a blank line the words above it', () => {
    const at = { file: 'Pad', code: 'a()\r\n\n\nb()', taskId: 3, at: 1767200000000 }
    const same = { file: 'Pad', taskId: '3', at: 1767200000000 }
    expect(makePointer({ ...at, line: 1 })).toEqual({
      ...same,
      id: expect.any(String),
      line: 1,
      text: 'a()',
    })
    expect(makePointer({ ...at, line: 3 })).toMatchObject({
      line: 3,
      text: '',
      above: 'a()',
      gap: 2,
    })
    expect(makePointer({ ...at, code: '\na()', line: 1 })).not.toHaveProperty('above')
  })

  it('hears only an answer to this pointer, on this task', () => {
    const teacherPointer = { id: 'b', line: 5, taskId: '1', at: 10 }
    const studentPointer = { to: 'a', state: 'done', line: 2, at: 4 }
    expect(readPointer({ teacherPointer, studentPointer }, 1)).toMatchObject({
      state: 'sent',
      line: 5,
      at: 10,
    })
    expect(
      readPointer(
        { teacherPointer, studentPointer: { to: 'b', state: 'seen', line: 6, at: 12 } },
        1
      )
    ).toMatchObject({ state: 'seen', line: 6, at: 12 })
    expect(readPointer({ teacherPointer }, 2)).toBeNull()
    expect(readPointer({}, 1)).toBeNull()
  })
})
