import { afterEach, describe, expect, it, vi } from 'vitest'
import { codeTrailKey, codeTrailOf, createLiveCodeTrail, sameContent } from '../liveCodeTrail'

const OWNER = { lessonId: 'l1', anonymousId: 'kid' }
const KEY = codeTrailKey('l1', 'kid')
const trail = (session = 5, extra = {}) => createLiveCodeTrail({ ...OWNER, session, ...extra })
const stored = () => JSON.parse(localStorage.getItem(KEY))
const work = (code) => ({ work: code, meta: {} })
const starter = (code) => ({ ...work(code), record: { code } })

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('what a task opens from', () => {
  it('a first visit has nothing; a saved task opens its own save, on a fresh page too', () => {
    const first = trail()
    first.visit(1)
    expect(first.sourcesFor(1, 'python')).toEqual([])
    first.opened(1, starter('# start'))
    first.edited('python', 1)
    first.saved(1)
    expect(trail().sourcesFor(1, 'python')).toEqual([1])
  })

  it('a task left opens the newest code, then its own; forward again too', () => {
    const t = trail()
    for (const id of [1, 2]) {
      t.visit(id)
      t.edited('python', id)
      t.saved(id)
    }
    t.visit(1)
    expect(t.sourcesFor(1, 'python')).toEqual([2, 1])
    const again = trail()
    expect(again.sourcesFor(1, 'python')).toEqual([2, 1])
    again.visit(2)
    expect(again.sourcesFor(2, 'python')).toEqual([2, 2])
    // Another module's newest code is never offered.
    expect(again.sourcesFor(2, 'turtle')).toEqual([2, 2])
    expect(again.sourcesFor(3, 'python')).toEqual([])
  })

  it('a task saved without typing (a tutor edit, Reset) opens its own save after a reload', () => {
    const t = trail()
    t.visit(1)
    t.edited('python', 1)
    t.saved(1)
    t.visit(2)
    t.saved(2)
    expect(trail().sourcesFor(2, 'python')).toEqual([2])
    expect(trail().newest('python')).toBe(1)
  })

  it('a class that moved on while the page was closed counts as leaving the task', () => {
    trail().visit(1)
    const back = trail()
    back.visit(2)
    back.visit(1)
    expect(back.sourcesFor(1, 'python')).toEqual([1, 1])
  })
})

describe('what a task opened with', () => {
  it('stands in for its save until the task is really saved', () => {
    const t = trail()
    t.visit(1)
    t.opened(1, starter('# start'))
    expect(t.openedRecord(1)).toEqual({ code: '# start' })
    expect(trail().openedRecord(1)).toEqual({ code: '# start' })
    t.saved(1)
    expect(t.openedRecord(1)).toBeNull()
    expect(trail().openedRecord(1)).toBeNull()
  })

  it('has nothing to save while unchanged, whatever the line ends', () => {
    const t = trail()
    t.visit(1)
    t.opened(1, starter('a\r\nb'))
    expect(t.isAsOpened(1, work('a\nb'))).toBe(true)
    expect(t.isAsOpened(1, work('a\nbc'))).toBe(false)
    expect(t.isAsOpened(2, work('a\nb'))).toBe(false)
    // Typed, then typed back again: that is a change.
    t.saved(1)
    expect(t.isAsOpened(1, work('a\nb'))).toBe(false)
  })

  it("another task's code is borrowed until edited, and is never the task's record", () => {
    const t = trail()
    t.visit(1)
    t.opened(1, { ...work('newest = 2'), borrowed: true })
    expect(t.isBorrowed(1)).toBe(true)
    expect(t.openedRecord(1)).toBeNull()
    t.edited('python', 1)
    expect(t.isBorrowed(1)).toBe(false)
  })

  it('files: reads one by name, and names the ones a save leaves out', () => {
    const t = trail()
    const html = { name: 'index.html', content: 'a' }
    const css = { name: 'style.css', content: 'b' }
    t.visit(1)
    t.opened(1, {
      work: [html, css],
      meta: {},
      record: { files: { 'index.html': { content: 'a' }, 'style.css': { content: 'b' } } },
    })
    expect(t.openedRecord(1, 'style.css')).toEqual({ content: 'b' })
    expect(t.openedRecord(1, '__activity_state__')).toBeNull()
    expect(t.otherFiles(1, [html])).toEqual([css])
    t.saved(1)
    expect(t.otherFiles(1, [html])).toEqual([])
  })
})

describe('work carried from an earlier lesson', () => {
  it('is what a reload opens, untouched; the starter in its place is not', () => {
    const t = trail()
    t.visit(1)
    t.opened(1, starter('# start'))
    expect(trail().sourcesFor(1, 'python')).toEqual([])
    t.opened(1, { ...starter('carried'), carried: true })
    expect(trail().sourcesFor(1, 'python')).toEqual([1])
    expect(trail().openedRecord(1)).toEqual({ code: 'carried' })
    expect(trail(6).sourcesFor(1, 'python')).toEqual([])
  })

  it('a trail stored without the list still reads', () => {
    const t = trail()
    t.visit(1)
    t.opened(1, starter('# start'))
    expect(stored()).not.toHaveProperty('carried')
    expect(trail().openedRecord(1)).toEqual({ code: '# start' })
  })
})

describe('one class, one child', () => {
  it('ignores and then replaces the trail of another class', () => {
    const old = trail(5)
    old.visit(1)
    old.edited('python', 1)
    old.saved(1)
    const next = trail(6)
    expect(next.sourcesFor(1, 'python')).toEqual([])
    expect(stored().session).toBe(5)
    next.visit(1)
    expect(stored()).toMatchObject({ session: 6, last: {}, open: null })
  })

  it('two children on one device have a trail each', () => {
    trail().visit(1)
    const sibling = createLiveCodeTrail({ lessonId: 'l1', anonymousId: 'sib', session: 5 })
    sibling.visit(2)
    expect(stored().at).toBe('1')
    expect(JSON.parse(localStorage.getItem(codeTrailKey('l1', 'sib'))).at).toBe('2')
  })

  it('codeTrailOf keeps the same trail, also once the session has gone', () => {
    const ref = { current: null }
    const t = codeTrailOf(ref, { ...OWNER, session: 5 })
    expect(codeTrailOf(ref, { ...OWNER, session: 5 })).toBe(t)
    expect(codeTrailOf(ref, { ...OWNER, session: undefined })).toBe(t)
    const next = codeTrailOf(ref, { ...OWNER, session: 6 })
    expect(next).not.toBe(t)
    expect(ref.current).toBe(next)
    expect(codeTrailOf(ref, { ...OWNER, anonymousId: 'sib', session: 6 })).not.toBe(next)
  })

  it('a second tab still on the starter does not hide what the first one saved', () => {
    const [typing, idle] = [trail(), trail()]
    typing.visit(1)
    typing.opened(1, starter('# start'))
    typing.edited('python', 1)
    typing.saved(1)
    idle.visit(1)
    idle.opened(1, starter('# start'))
    expect(trail().sourcesFor(1, 'python')).toEqual([1])
    expect(trail().openedRecord(1)).toBeNull()
  })
})

describe('the lesson open in two tabs', () => {
  it('typing again in the first one makes its task the newest again', () => {
    const [one, two] = [trail(), trail()]
    one.edited('python', 1)
    two.edited('python', 3)
    one.edited('python', 1)
    expect(stored().last.python).toBe(1)
    expect(trail().newest('python')).toBe(1)
  })

  it('typing on writes the trail once, not for every key', () => {
    const t = trail()
    t.edited('python', 1)
    const write = vi.spyOn(Storage.prototype, 'setItem')
    for (let key = 0; key < 5; key += 1) t.edited('python', 1)
    expect(write).not.toHaveBeenCalled()
  })
})

describe('storage that cannot be used', () => {
  it('is never written for a preview or a session with no createdAt', () => {
    trail(5, { persist: false }).visit(1)
    trail(null).visit(1)
    expect(localStorage.length).toBe(0)
  })

  it.each(['not json', '[]', '{"session":5}', '{"session":5,"left":{},"last":{},"opened":{}}'])(
    'a broken record (%s) reads as none',
    (raw) => {
      localStorage.setItem(KEY, raw)
      const t = trail()
      expect(t.sourcesFor(1, 'python')).toEqual([])
      t.visit(1)
      expect(stored().at).toBe('1')
    }
  )

  it('full: carries on in memory, and drops the stored trail, now out of date', () => {
    const t = trail()
    t.visit(1)
    t.opened(1, starter('# start'))
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    t.edited('python', 1)
    t.saved(1)
    expect(t.sourcesFor(1, 'python')).toEqual([1])
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('blocked: nothing throws', () => {
    for (const method of ['getItem', 'setItem', 'removeItem']) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new Error('blocked')
      })
    }
    const t = trail()
    t.visit(1)
    t.edited('python', 1)
    t.saved(1)
    expect(t.sourcesFor(1, 'python')).toEqual([1])
  })
})

it('sameContent compares values by content', () => {
  expect(sameContent({ a: ['x\r\ny'] }, { a: ['x\ny'] })).toBe(true)
  expect(sameContent('', null)).toBe(false)
})
