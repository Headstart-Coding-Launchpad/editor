import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// R4 (deep review), first slice: Pyodide comes from one outside CDN, so the first `load_error` of a
// load gets one silent retry in a fresh worker; a second one behaves as a load error always has.

class FakeWorker {
  static all = []
  constructor() {
    this.posted = []
    this.terminated = false
    FakeWorker.all.push(this)
  }
  postMessage(message) {
    this.posted.push(message)
  }
  terminate() {
    this.terminated = true
  }
  say(data) {
    this.onmessage?.({ data })
  }
  die() {
    this.onerror?.(new Event('error'))
  }
}

const blip = { type: 'load_error', msg: 'TypeError: Failed to fetch' }

let py
let health

beforeEach(async () => {
  vi.resetModules()
  vi.useFakeTimers()
  FakeWorker.all = []
  vi.stubGlobal('Worker', FakeWorker)
  py = await import('../pyodide.js')
  health = await import('../pythonHealth.js')
})

afterEach(() => {
  health.setPythonStuck(false)
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

// Lets the delay before the retry pass.
const wait = () => vi.advanceTimersByTimeAsync(py.PYTHON_RETRY_DELAY_MS)

describe('one silent retry after a Python load error (R4)', () => {
  it('retries in a fresh worker after a delay, and the waiting load and Run just carry on', async () => {
    let settled = false
    const loading = py.initPyodide().finally(() => (settled = true))
    const out = []
    const run = py.runPython('print(1)', { onOutput: (text) => out.push(text) })
    FakeWorker.all[0].say(blip)
    expect(FakeWorker.all[0].terminated).toBe(true)
    expect(FakeWorker.all).toHaveLength(1)
    // A call during the delay waits on the same load: no extra worker.
    const again = py.initPyodide()
    expect(py.isPyodideReady()).toBe(false)
    await wait()
    expect(FakeWorker.all).toHaveLength(2)
    expect(FakeWorker.all[1].posted).toEqual([{ type: 'init' }])
    expect(settled).toBe(false)
    FakeWorker.all[1].say({ type: 'ready' })
    await expect(loading).resolves.toBeUndefined()
    await expect(again).resolves.toBeUndefined()
    await vi.waitFor(() =>
      expect(FakeWorker.all[1].posted.some((m) => m.type === 'run')).toBe(true)
    )
    FakeWorker.all[1].say({ type: 'done', status: 'success' })
    await expect(run).resolves.toMatchObject({ status: 'success' })
    expect(out).toEqual([])
    expect(health.isPythonStuck()).toBe(false)
  })

  it('a second load error rejects as before, and a later Run tries (and retries) again', async () => {
    const loading = py.initPyodide()
    const failed = expect(loading).rejects.toThrow('Failed to fetch')
    const run = py.runPython('print(1)', {})
    FakeWorker.all[0].say(blip)
    await wait()
    FakeWorker.all[1].say(blip)
    await failed
    await expect(run).resolves.toEqual({ status: 'stopped' })
    await wait()
    expect(FakeWorker.all).toHaveLength(2)
    expect(health.isPythonStuck()).toBe(false)
    expect(py.isPyodideReady()).toBe(false)
    // The next load is a new one, with its own single retry.
    py.initPyodide().catch(() => {})
    FakeWorker.all[2].say(blip)
    await wait()
    expect(FakeWorker.all).toHaveLength(4)
  })

  it('a Run after a load that failed for good starts a new load, never a throw', async () => {
    py.initPyodide().catch(() => {})
    FakeWorker.all[0].say(blip)
    await wait()
    FakeWorker.all[1].say(blip)
    const run = py.runPython('print(1)', {})
    expect(FakeWorker.all).toHaveLength(3)
    FakeWorker.all[2].say({ type: 'ready' })
    await vi.waitFor(() =>
      expect(FakeWorker.all[2].posted.some((m) => m.type === 'run')).toBe(true)
    )
    FakeWorker.all[2].say({ type: 'done', status: 'success' })
    await expect(run).resolves.toMatchObject({ status: 'success' })
  })

  it('the slow and stuck timers count from the first attempt', async () => {
    py.initPyodide().catch(() => {})
    await vi.advanceTimersByTimeAsync(60 * 1000)
    FakeWorker.all[0].say(blip)
    await wait()
    await vi.advanceTimersByTimeAsync(
      py.PYTHON_READY_TIMEOUT_MS - 60 * 1000 - py.PYTHON_RETRY_DELAY_MS
    )
    expect(health.getPythonHealthLevel()).toBe('slow')
    await vi.advanceTimersByTimeAsync(py.PYTHON_STUCK_TIMEOUT_MS - py.PYTHON_READY_TIMEOUT_MS)
    expect(health.getPythonHealthLevel()).toBe('stuck')
  })

  it('Stop during the delay settles the waiting Run and leaves no second replacement', async () => {
    const loading = py.initPyodide()
    const run = py.runPython('print(1)', {})
    FakeWorker.all[0].say(blip)
    py.stopPython()
    await expect(loading).resolves.toBeUndefined()
    await expect(run).resolves.toEqual({ status: 'stopped' })
    // Stop's own pre-warm, as for any Stop mid-load; the cancelled retry adds nothing.
    expect(FakeWorker.all).toHaveLength(2)
    await wait()
    expect(FakeWorker.all).toHaveLength(2)
    expect(FakeWorker.all[1].terminated).toBe(false)
  })

  it('the dropped worker can no longer affect the new one', async () => {
    py.initPyodide().catch(() => {})
    FakeWorker.all[0].say(blip)
    await wait()
    FakeWorker.all[0].say(blip)
    FakeWorker.all[0].say({ type: 'ready' })
    FakeWorker.all[0].die()
    expect(py.isPyodideReady()).toBe(false)
    expect(FakeWorker.all[1].terminated).toBe(false)
    expect(health.isPythonStuck()).toBe(false)
  })

  it('a retry worker that errors is the second failure: no stuck flag, Run can retry', async () => {
    const loading = py.initPyodide()
    const failed = expect(loading).rejects.toThrow('Python could not load')
    FakeWorker.all[0].say(blip)
    await wait()
    FakeWorker.all[1].die()
    await failed
    expect(FakeWorker.all[1].terminated).toBe(true)
    expect(health.isPythonStuck()).toBe(false)
  })

  it('giving up after the slow timer clears "taking a while"', async () => {
    py.initPyodide().catch(() => {})
    await vi.advanceTimersByTimeAsync(py.PYTHON_READY_TIMEOUT_MS - 10 * 1000)
    FakeWorker.all[0].say(blip)
    await vi.advanceTimersByTimeAsync(15 * 1000)
    expect(health.getPythonHealthLevel()).toBe('slow')
    FakeWorker.all[1].say(blip)
    expect(FakeWorker.all[1].terminated).toBe(true)
    expect(health.getPythonHealthLevel()).toBe('ok')
  })
})
