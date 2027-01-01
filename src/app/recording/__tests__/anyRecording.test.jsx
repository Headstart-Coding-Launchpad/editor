import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { pretendLocks } from '../../../test/pretendLocks'
import { newRecording, startRecording, stopRecording } from '../recording'
import { holdRecording, updateRecording, useAnyRecording, writeRecordings } from '../recordingStore'

// Children's names stay off the Stream Deck while a lesson is recorded (stream-deck.md). A window
// closed without Stop must not keep them off all day; a reload must not let one through.

const LESSON = { title: 'Loops', tasks: [{ id: 1, title: 'Count' }] }
const start = (id = 'loops-1') => {
  const rec = startRecording(newRecording(LESSON, id, Date.now()), Date.now())
  writeRecordings(id, [rec])
  return rec
}
const wait = (ms) => act(() => vi.advanceTimersByTimeAsync(ms))
const lets = []
const openStrip = (rec) => {
  const close = holdRecording(rec.id)
  lets.push(close)
  return close
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  vi.stubGlobal('navigator', Object.create(navigator, { locks: { value: pretendLocks() } }))
})
afterEach(() => {
  cleanup()
  lets.splice(0).forEach((close) => close())
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('is on from Start to Stop, for as long as the strip is open', async () => {
  const { result } = renderHook(useAnyRecording)
  expect(result.current).toBe(false)
  let rec
  act(() => void (rec = start()))
  expect(result.current).toBe(true)
  openStrip(rec)
  await wait(3 * 60 * 60 * 1000)
  expect(result.current).toBe(true)
  act(() => updateRecording('loops-1', rec.id, (r, now) => stopRecording(r, now)))
  expect(result.current).toBe(false)
})

it('goes off within two minutes of the window being closed without Stop', async () => {
  const rec = start()
  const close = openStrip(rec)
  const { result } = renderHook(useAnyRecording)
  await wait(60_000)
  close()
  await wait(50_000)
  expect(result.current).toBe(true) // it may only be reloading
  await wait(70_000)
  expect(result.current).toBe(false)
})

it('stays on through a reload, and comes straight back when a closed one is carried on', async () => {
  const rec = start()
  const close = openStrip(rec)
  const { result } = renderHook(useAnyRecording)
  await wait(60_000)
  close()
  await wait(40_000)
  const closeAgain = openStrip(rec)
  await wait(40_000)
  expect(result.current).toBe(true)
  closeAgain()
  await wait(120_000)
  expect(result.current).toBe(false)
  vi.useRealTimers() // what one tab tells another does not run on the pretend clock
  await act(async () => {
    openStrip(rec)
    await new Promise((resolve) => setTimeout(resolve, 100))
  })
  expect(result.current).toBe(true)
})

it('one left behind does not hide another that is still going', async () => {
  start('left-1')
  const { result } = renderHook(useAnyRecording)
  await wait(120_000)
  expect(result.current).toBe(false)
  let rec
  act(() => void (rec = start('loops-1')))
  expect(result.current).toBe(true)
  openStrip(rec)
  await wait(120_000)
  expect(result.current).toBe(true)
})

it('without browser locks counts every recording not stopped', async () => {
  vi.stubGlobal('navigator', Object.create(navigator, { locks: { value: undefined } }))
  openStrip(start())
  const { result } = renderHook(useAnyRecording)
  await wait(600_000)
  expect(result.current).toBe(true)
})

it('a class recording keeps them off until it is stopped, strip or no strip', async () => {
  writeRecordings('class abc', [{ id: 1, startedAt: Date.now(), stoppedAt: null }])
  const { result } = renderHook(useAnyRecording)
  await wait(10 * 60 * 1000)
  expect(result.current).toBe(true)
  act(() => updateRecording('class abc', 1, (r, now) => ({ ...r, stoppedAt: now })))
  expect(result.current).toBe(false)
})
