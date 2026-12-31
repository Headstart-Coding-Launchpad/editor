import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { hasLine, isOneLine } from '../roblox/luaLines.js'

// The panel's Lua is held to the same cases by hand (docs/architecture/roblox-panel.md, section 8).
const { sources, cases } = JSON.parse(
  readFileSync('src/shared/__tests__/robloxLuaLines.cases.json', 'utf8')
)

describe('finding a line in a child’s script', () => {
  it.each(cases)('%s has %o: %s', (source, wanted, found) => {
    expect(hasLine(sources[source], wanted)).toBe(found)
  })

  it('takes one line at a time', () => {
    expect(isOneLine('  humanoid.WalkSpeed = 40\n')).toBe(true)
    expect(isOneLine('a = 1\nb = 2')).toBe(false)
    expect(isOneLine('-- only a comment')).toBe(false)
    expect(isOneLine(40)).toBe(false)
  })
})
