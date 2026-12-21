import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as store from '../studentStorage'
import { applyPlaygroundCarry } from '../playgroundCarry'
import { getModuleDefinition } from '../../modules/definitions'

// Deep Review R9: full or blocked browser storage must never crash the student screen.
const stored = new Map()
let full = () => false
let blocked = false

const fail = () => {
  throw new DOMException('no room', 'QuotaExceededError')
}

beforeEach(() => {
  stored.clear()
  full = () => false
  blocked = false
  vi.stubGlobal('localStorage', {
    getItem: (key) => (blocked ? fail() : (stored.get(key) ?? null)),
    setItem: (key, value) => (blocked || full(key) ? fail() : stored.set(key, String(value))),
    removeItem: (key) => (blocked ? fail() : stored.delete(key)),
  })
})
afterEach(() => vi.unstubAllGlobals())

const writers = [
  ['code', (v) => store.saveCode('l', 1, 'a', v), () => store.loadSavedCode('l', 1, 'a')],
  [
    'file',
    (v) => store.saveFile('l', 1, 'i.html', 'a', v),
    () => store.loadSavedFile('l', 1, 'i.html', 'a'),
  ],
  [
    'file record',
    (v) => store.saveFileRecord('l', 1, 'r.html', 'a', v),
    () => store.loadSavedFileRecord('l', 1, 'r.html', 'a'),
  ],
  ['fs', (v) => store.saveFsState('l', 2, 'a', v), () => store.loadSavedFs('l', 2, 'a')],
  [
    'desktop',
    (v) => store.saveDesktopState('l', 3, 'a', v),
    () => store.loadSavedDesktop('l', 3, 'a'),
  ],
  [
    'sandbox code',
    (v) => store.savePersonalSandboxCode('l', 'a', v),
    () => store.loadPersonalSandboxCode('l', 'a'),
  ],
  [
    'sandbox file',
    (v) => store.savePersonalSandboxFileRecord('l', 'i.html', 'a', v),
    () => store.loadPersonalSandboxFileRecord('l', 'i.html', 'a'),
  ],
  [
    'sandbox fs',
    (v) => store.savePersonalSandboxFs('l', 'a', v, 'fs'),
    () => store.loadPersonalSandboxCode('l', 'a', 'fs')?.fs,
  ],
  [
    'sandbox desktop',
    (v) => store.savePersonalSandboxDesktop('l', 'a', v, 'd'),
    () => store.loadPersonalSandboxDesktop('l', 'a', 'd'),
  ],
  ['layout tab', (v) => store.saveLayoutTab('s', v.n), () => store.loadLayoutTab('s')],
  [
    'side quest',
    (v) => store.saveSideQuestWork('l', 1, 0, 'a', v),
    () => store.loadSideQuestWork('l', 1, 0, 'a'),
  ],
]

describe('full or blocked storage', () => {
  it.each(writers)('%s: the latest work stays readable this visit', (_name, save, load) => {
    const [first, second, third] = ['1', '2', '3'].map((n) => ({ n }))
    const expected = (v) => (_name === 'layout tab' ? v.n : v)
    save(first)
    full = () => true
    expect(() => save(second)).not.toThrow()
    expect(load()).toEqual(expected(second))
    full = () => false
    save(third)
    expect(load()).toEqual(expected(third))
    // The fallback is gone: storage is what is read again.
    blocked = true
    expect(load() ?? null).toBeNull()
  })

  it('readers and writers do not throw when storage is blocked', () => {
    blocked = true
    expect(store.loadSavedCode('l', 9, 'a')).toBeNull()
    expect(store.loadLayoutTab('other')).toBeNull()
    store.saveCode('l', 9, 'a', { code: 'x' })
    expect(store.loadSavedCode('l', 9, 'a')).toEqual({ code: 'x' })
  })

  it('never overwrites playground work whose backup could not be stored', () => {
    const task = getModuleDefinition('python').lifecycle.playgroundTask()
    const slot = ['__playground__python', task.id, 'a']
    store.saveCode(...slot, { code: 'print("mine")' })
    store.saveCode('lesson', 1, 'a', { code: 'print("lesson")' })
    full = (key) => key.includes('module_python_sandbox')
    const link = { from: 'lesson', task: 1, type: 'python' }
    expect(applyPlaygroundCarry(link, 'a')).toBe('blocked')
    expect(store.loadSavedCode(...slot)).toEqual({ code: 'print("mine")' })
    // The copy that was never stored is not an existing backup once there is room again.
    full = () => false
    store.saveCode(...slot, { code: 'print("newer")' })
    expect(applyPlaygroundCarry(link, 'a')).toBe('kept')
  })

  it('emptying the playground also drops an unsaved copy of it', () => {
    const task = getModuleDefinition('python').lifecycle.playgroundTask()
    const slot = ['__playground__python', task.id, 'b']
    store.saveCode('lesson', 1, 'b', { code: 'print("lesson")' })
    full = () => true
    store.saveCode(...slot, { code: 'print("lesson")' })
    applyPlaygroundCarry({ from: 'lesson', task: 1, type: 'python' }, 'b', 'empty')
    expect(store.loadSavedCode(...slot)).toBeNull()
  })
})
