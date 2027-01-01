import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { usePanelSession, useRobloxClass } from '../useRobloxClass'

// A small stand-in for the database: a tree of nodes, with transactions that can be refused.
const fb = vi.hoisted(() => ({ nodes: {}, refuse: () => false, drop: () => false, writes: [] }))
vi.mock('../../../shared/firebase', () => ({ db: {} }))
vi.mock('firebase/database', () => {
  const write = (path, value) => {
    if (fb.refuse(path)) return Promise.reject(new Error('PERMISSION_DENIED'))
    fb.writes.push([path, value])
    if (value === null) delete fb.nodes[path]
    else fb.nodes[path] = value
    return Promise.resolve()
  }
  return {
    ref: (_db, path = '') => ({ path }),
    set: ({ path }, value) => write(path, value),
    remove: ({ path }) => write(path, null),
    update: async ({ path }, values) => {
      for (const [key, value] of Object.entries(values)) {
        await write(path ? `${path}/${key}` : key, value)
      }
    },
    serverTimestamp: () => 'SERVER_TIME',
    runTransaction: async ({ path }, change) => {
      if (fb.drop(path)) throw new Error('disconnect')
      const next = change(fb.nodes[path] ?? null)
      if (next !== undefined) await write(path, next)
      return { committed: next !== undefined, snapshot: { val: () => fb.nodes[path] ?? null } }
    },
  }
})

const lesson = {
  type: 'composed',
  title: 'Speed Pads',
  tasks: [
    { id: 1, moduleType: 'roblox', title: 'Speed', steps: [{ text: 'Open PadScript' }] },
    {
      id: 2,
      taskType: 'quiz',
      title: 'Recap',
      options: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
      ],
      check: { type: 'answer_equals', value: 'a' },
    },
  ],
}
const KEY = 'pads~sam'
const CODE_AT = `sessions/${KEY}/classCode`
const waiting = { state: 'waiting', currentTaskId: 1, createdAt: 1 }
const props = (session, over = {}) => ({
  lesson,
  lessonId: 'pads',
  sessionKey: KEY,
  session,
  uid: 'tutor-1',
  serverTimeOffset: 0,
  ...over,
})
const settle = () => act(async () => {})
const codesNow = () => Object.keys(fb.nodes).filter((path) => /^robloxCodes\/\w{4}$/.test(path))

// The hook with a session that follows the database, as useSession's does.
async function open(session, over) {
  const view = renderHook((p) => useRobloxClass(p), { initialProps: props(session, over) })
  const follow = async (next) => {
    const code = fb.nodes[CODE_AT]
    view.rerender(props({ ...next, ...(code ? { classCode: code } : {}) }, over))
    await settle()
  }
  await settle()
  await follow(session)
  return { ...view, follow }
}

beforeEach(() => {
  fb.nodes = {}
  fb.writes = []
  fb.refuse = () => false
  fb.drop = () => false
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

describe('useRobloxClass: the class code', () => {
  it('makes a code in the waiting room, with the class’s place and the panel’s lesson', async () => {
    const { result } = await open(waiting)
    const { code } = result.current
    expect(code).toMatch(/^[B-Z]{4}$/)
    const node = fb.nodes[`robloxCodes/${code}`]
    expect(node).toMatchObject({
      sessionKey: KEY,
      lessonId: 'pads',
      tutorUid: 'tutor-1',
      live: { state: 'waiting', taskId: 1, paused: false },
    })
    expect(node.expiresAt - node.createdAt).toBe(12 * 3_600_000)
    const panelLesson = JSON.parse(node.lesson)
    expect(panelLesson).toMatchObject({ id: 'pads', tasks: [{ screen: 'studio' }, {}] })
    expect(node.lesson).not.toContain('answer_equals')
  })

  it('does nothing for another lesson, or with no session', async () => {
    const python = { type: 'python', tasks: [{ id: 1, title: 'x' }] }
    const { result } = await open(waiting, { lesson: python })
    await open(null)
    expect(result.current).toMatchObject({ on: false, code: null })
    expect(fb.writes).toEqual([])
  })

  it('publishes the place as the class moves, and the lesson only when it changes', async () => {
    const { result, follow } = await open(waiting)
    fb.writes = []
    await follow({ ...waiting, state: 'active' })
    await follow({ ...waiting, state: 'active', currentTaskId: 2, isPaused: true })
    const path = `robloxCodes/${result.current.code}`
    expect(fb.writes).toEqual([
      [`${path}/live`, { state: 'active', taskId: 1, paused: false }],
      [`${path}/live`, { state: 'active', taskId: 2, paused: true }],
    ])
  })

  it('keeps the code on a reload, and pushes its end back', async () => {
    fb.nodes[CODE_AT] = 'KMTR'
    fb.nodes['robloxCodes/KMTR'] = { sessionKey: KEY, createdAt: 5, expiresAt: Date.now() + 9 }
    const { result } = await open({ ...waiting, classCode: 'KMTR' })
    expect(result.current.code).toBe('KMTR')
    expect(codesNow()).toEqual(['robloxCodes/KMTR'])
    expect(fb.nodes['robloxCodes/KMTR'].createdAt).toBe(5)
    expect(fb.nodes['robloxCodes/KMTR'].expiresAt).toBeGreaterThan(Date.now() + 11 * 3_600_000)
  })

  it('never takes a code another class is using', async () => {
    fb.nodes['robloxCodes/BBBB'] = { sessionKey: 'x~jo', expiresAt: Date.now() + 99_999 }
    const rolls = [0, 0, 0, 0, 0.99, 0.99, 0.99, 0.99]
    vi.spyOn(Math, 'random').mockImplementation(() => rolls.shift() ?? 0.5)
    const { result } = await open(waiting)
    expect(result.current.code).toBe('ZZZZ')
    expect(fb.nodes['robloxCodes/BBBB'].sessionKey).toBe('x~jo')
  })

  it('two of the tutor’s tabs end on one code', async () => {
    const first = renderHook((p) => useRobloxClass(p), { initialProps: props(waiting) })
    const second = renderHook((p) => useRobloxClass(p), { initialProps: props(waiting) })
    await settle()
    const session = { ...waiting, classCode: fb.nodes[CODE_AT] }
    first.rerender(props(session))
    second.rerender(props(session))
    await settle()
    expect(codesNow()).toEqual([`robloxCodes/${session.classCode}`])
    expect(first.result.current.code).toBe(session.classCode)
    expect(second.result.current.code).toBe(session.classCode)
  })

  it('says when no code can be made, and tries again when asked', async () => {
    fb.refuse = (path) => path.startsWith('robloxCodes')
    const { result, follow } = await open(waiting)
    expect(result.current).toMatchObject({ on: true, code: null, failed: true })
    fb.refuse = () => false
    act(() => result.current.retry())
    await settle()
    await follow(waiting)
    expect(result.current).toMatchObject({ failed: false })
    expect(codesNow()).toHaveLength(1)
  })

  it('keeps the class’s code when the claim is cut off, and tries again', async () => {
    vi.useFakeTimers()
    fb.nodes[CODE_AT] = 'KMTR'
    fb.nodes['robloxCodes/KMTR'] = { sessionKey: KEY, createdAt: 5, expiresAt: Date.now() + 9 }
    fb.drop = (path) => path.startsWith('robloxCodes')
    const { result } = await open({ ...waiting, classCode: 'KMTR' })
    expect(fb.nodes[CODE_AT]).toBe('KMTR')
    expect(codesNow()).toEqual(['robloxCodes/KMTR'])
    expect(result.current.code).toBe(null)
    fb.drop = () => false
    await act(() => vi.advanceTimersByTimeAsync(5_000))
    expect(result.current.code).toBe('KMTR')
    vi.useRealTimers()
  })

  it('makes a new code when the class’s own is refused', async () => {
    fb.nodes[CODE_AT] = 'KMTR'
    fb.refuse = (path) => path === 'robloxCodes/KMTR'
    const { result, follow } = await open({ ...waiting, classCode: 'KMTR' })
    await follow({ ...waiting, classCode: 'KMTR' })
    expect(result.current.code).not.toBe('KMTR')
    expect(result.current.code).toMatch(/^[B-Z]{4}$/)
  })

  it('removes the code at End Session, and Restart makes a new one', async () => {
    const { result, follow } = await open({ ...waiting, state: 'active' })
    const { code } = result.current
    await follow({ ...waiting, state: 'ended' })
    await follow({ ...waiting, state: 'ended' })
    expect(codesNow()).toEqual([])
    expect(fb.nodes[CODE_AT]).toBeUndefined()
    expect(result.current.code).toBe(null)
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    await follow({ ...waiting, createdAt: 2 })
    await follow({ ...waiting, createdAt: 2 })
    expect(codesNow()).toHaveLength(1)
    expect(result.current.code).not.toBe(code)
  })
})

describe('useRobloxClass: the panel children', () => {
  const mia = { displayName: 'Mia', client: 'studio', online: true }

  it('tells a panel child the tutor is on it, and never writes to a website child', async () => {
    const students = { m: mia, s: { displayName: 'Sam', online: true } }
    const { result } = await open({ ...waiting, students })
    act(() => {
      result.current.helpSeen('m')
      result.current.helpSeen('s')
      result.current.helpSeen('gone')
    })
    expect(fb.nodes[`sessions/${KEY}/students/m/helpSeenAt`]).toBe('SERVER_TIME')
    expect(Object.keys(fb.nodes).filter((path) => path.endsWith('helpSeenAt'))).toHaveLength(1)
  })

  it('points a panel child at a line, and stops, leaving no old answer', async () => {
    const students = { m: mia, s: { displayName: 'Sam', online: true } }
    const { result } = await open({ ...waiting, students })
    const at = (id) => `sessions/${KEY}/students/${id}`
    fb.nodes[`${at('m')}/studentPointer`] = { to: 'old', state: 'done' }
    await act(async () => {
      result.current.pointAt('m', { id: 'a', line: 5 })
      result.current.pointAt('s', { id: 'a', line: 5 })
    })
    expect(fb.nodes[`${at('m')}/teacherPointer`]).toEqual({ id: 'a', line: 5 })
    expect(fb.nodes).not.toHaveProperty([`${at('m')}/studentPointer`])
    expect(fb.nodes).not.toHaveProperty([`${at('s')}/teacherPointer`])
    await act(async () => result.current.pointAt('m', null))
    expect(fb.nodes).not.toHaveProperty([`${at('m')}/teacherPointer`])
  })

  it('marks a locked-in answer once, even if the write is refused', async () => {
    const students = {
      m: { ...mia, currentAnswer: 'a', lastRunStatus: 'submitted', lastRunAt: 7 },
    }
    const attemptLog = { m: { 2: { k: { submission: 'a', loggedAt: 8 } } } }
    const session = { ...waiting, state: 'active', currentTaskId: 2, students, attemptLog }
    const { follow } = await open(session)
    expect(fb.nodes[`sessions/${KEY}/students/m/checkPassed`]).toBe(true)
    const marks = () => fb.writes.filter(([path]) => path.endsWith('checkPassed')).length
    await follow({ ...session, isPaused: true })
    expect(marks()).toBe(1)
    await follow({ ...session, students: { m: { ...students.m, lastRunAt: 8 } } })
    expect(marks()).toBe(2)
  })
})

describe('usePanelSession', () => {
  afterEach(() => vi.useRealTimers())

  it('shows a silent panel as offline without waiting for a write', () => {
    vi.useFakeTimers({ now: 1_000_000 })
    const session = {
      students: {
        m: { client: 'studio', online: true, panelSeenAt: 1_000_000 },
        s: { online: true },
      },
    }
    const { result } = renderHook(() => usePanelSession(session, 0))
    expect(result.current.session).toBe(session)
    expect(Object.keys(result.current.webSession.students)).toEqual(['s'])
    act(() => vi.advanceTimersByTime(70_000))
    expect(result.current.session.students.m.online).toBe(false)
    expect(result.current.session.students.s.online).toBe(true)
  })

  it('hands back the very same session when there is no panel in the class', () => {
    const session = { students: { s: { online: true } } }
    const { result } = renderHook(() => usePanelSession(session, 0))
    expect(result.current.session).toBe(session)
    expect(result.current.webSession).toBe(session)
  })
})
