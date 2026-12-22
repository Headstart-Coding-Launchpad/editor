import { beforeEach, describe, expect, it } from 'vitest'
import { rekeySavedWork } from '../carryOver'

// A storage with room for a fixed number of characters, like a full device.
function tinyStorage(limit, seed = {}) {
  const map = new Map(Object.entries(seed))
  const size = () => [...map].reduce((sum, [k, v]) => sum + k.length + v.length, 0)
  return {
    get length() {
      return map.size
    },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    removeItem: (k) => void map.delete(k),
    setItem(k, v) {
      const before = map.get(k)
      map.set(k, v)
      if (size() <= limit) return
      if (before === undefined) map.delete(k)
      else map.set(k, before)
      throw new Error('QuotaExceededError')
    },
  }
}

beforeEach(() => localStorage.clear())

describe('rekeySavedWork', () => {
  it('moves task, file and sandbox work, and leaves other ids and device settings', () => {
    localStorage.setItem('headstart_l_t_old', 'task')
    localStorage.setItem('headstart_l_t_index.html_old', 'file')
    localStorage.setItem('headstart_l_personalsandbox_old', 'sandbox')
    localStorage.setItem('headstart_l_t_other', 'theirs')
    localStorage.setItem('headstart_sounds_muted', '1')
    expect(rekeySavedWork(localStorage, 'old', 'new')).toBe(3)
    expect(localStorage.getItem('headstart_l_t_new')).toBe('task')
    expect(localStorage.getItem('headstart_l_t_index.html_new')).toBe('file')
    expect(localStorage.getItem('headstart_l_personalsandbox_new')).toBe('sandbox')
    expect(localStorage.getItem('headstart_l_t_other')).toBe('theirs')
    expect(localStorage.getItem('headstart_sounds_muted')).toBe('1')
  })

  it('never overwrites work already under the new id, and keeps the old copy', () => {
    localStorage.setItem('headstart_l_t_old', 'older')
    localStorage.setItem('headstart_l_t_new', 'newer')
    expect(rekeySavedWork(localStorage, 'old', 'new')).toBe(0)
    expect(localStorage.getItem('headstart_l_t_new')).toBe('newer')
    expect(localStorage.getItem('headstart_l_t_old')).toBe('older')
  })

  it('puts the work back when the device is too full to move it', () => {
    const storage = tinyStorage(24, { headstart_l_t_old: 'hello' })
    expect(rekeySavedWork(storage, 'old', 'a-much-longer-id')).toBe(0)
    expect(storage.getItem('headstart_l_t_old')).toBe('hello')
  })

  it('does nothing without two different ids', () => {
    localStorage.setItem('headstart_l_t_old', 'x')
    expect(rekeySavedWork(localStorage, 'old', 'old')).toBe(0)
    expect(rekeySavedWork(localStorage, undefined, 'new')).toBe(0)
    expect(localStorage.getItem('headstart_l_t_old')).toBe('x')
  })

  it("leaves a tutor's unfinished timing run where it is", () => {
    localStorage.setItem('headstart_timingrun_lesson_old', 'run')
    expect(rekeySavedWork(localStorage, 'old', 'new')).toBe(0)
    expect(localStorage.getItem('headstart_timingrun_lesson_old')).toBe('run')
  })
})
