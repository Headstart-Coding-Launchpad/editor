import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetTyped, noteTyped, typedAt } from '../ownTyping'

const WHERE = { lessonId: 'l', actorId: 'a', session: 10 }
const KEY = 'headstart_l_typed_a'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('ownTyping', () => {
  it('holds only task times, stamped with the class', () => {
    noteTyped(WHERE, 1, 100)
    noteTyped(WHERE, 2, 200)
    expect(JSON.parse(localStorage.getItem(KEY))).toEqual({
      session: 10,
      tasks: { 1: 100, 2: 200 },
    })
    forgetTyped(WHERE, 1)
    expect(typedAt(WHERE, 1)).toBeNull()
    expect(typedAt(WHERE, 2)).toBe(200)
  })

  it('reads another class, no class and a damaged record as empty', () => {
    noteTyped(WHERE, 1, 100)
    expect(typedAt({ ...WHERE, session: 11 }, 1)).toBeNull()
    noteTyped({ ...WHERE, session: undefined }, 2, 100)
    expect(typedAt(WHERE, 2)).toBeNull()
    localStorage.setItem(KEY, 'not json')
    expect(typedAt(WHERE, 1)).toBeNull()
  })

  it('drops every mark when one cannot be removed, rather than keep a wrong one', () => {
    noteTyped(WHERE, 1, 100)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    forgetTyped(WHERE, 1)
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('never throws when storage is blocked', () => {
    for (const method of ['getItem', 'setItem', 'removeItem']) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new Error('blocked')
      })
    }
    expect(() => {
      noteTyped(WHERE, 1, 100)
      forgetTyped(WHERE, 1)
    }).not.toThrow()
    expect(typedAt(WHERE, 1)).toBeNull()
  })
})
