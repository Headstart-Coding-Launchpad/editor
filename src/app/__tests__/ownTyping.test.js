import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetTyped, noteReset, noteTyped, typedEdit } from '../ownTyping'

const WHERE = { lessonId: 'l', actorId: 'a', session: 10 }
const KEY = 'headstart_l_typed_a'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('ownTyping', () => {
  it('holds the edit seen on each task, stamped with the class and the last reset', () => {
    noteTyped({ ...WHERE, reset: null, edit: 0 }, 1)
    noteTyped({ ...WHERE, reset: null, edit: 7 }, 2)
    expect(JSON.parse(localStorage.getItem(KEY))).toEqual({
      session: 10,
      reset: null,
      tasks: { 1: 0, 2: 7 },
    })
    forgetTyped({ ...WHERE, reset: null }, 1)
    expect(typedEdit(WHERE, 1)).toBeNull()
    expect(typedEdit(WHERE, 2)).toBe(7)
  })

  it('takes one mark for a newer reset, once', () => {
    for (const task of [1, 2]) noteTyped({ ...WHERE, reset: null, edit: 0 }, task)
    noteReset({ ...WHERE, reset: 5 }, 1)
    expect(typedEdit(WHERE, 1)).toBeNull()
    expect(typedEdit(WHERE, 2)).toBe(0)
    noteTyped({ ...WHERE, reset: 5, edit: 0 }, 1)
    noteReset({ ...WHERE, reset: 5 }, 1)
    expect(typedEdit(WHERE, 1)).toBe(0)
  })

  it('reads another class, no class and a damaged record as empty', () => {
    noteTyped({ ...WHERE, edit: 0 }, 1)
    expect(typedEdit({ ...WHERE, session: 11 }, 1)).toBeNull()
    noteTyped({ ...WHERE, session: undefined, edit: 0 }, 2)
    expect(typedEdit(WHERE, 2)).toBeNull()
    localStorage.setItem(KEY, 'not json')
    expect(typedEdit(WHERE, 1)).toBeNull()
  })

  it('drops every mark when one cannot be removed, rather than keep a wrong one', () => {
    noteTyped({ ...WHERE, edit: 0 }, 1)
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
      noteTyped({ ...WHERE, edit: 0 }, 1)
      forgetTyped(WHERE, 1)
    }).not.toThrow()
    expect(typedEdit(WHERE, 1)).toBeNull()
  })
})
