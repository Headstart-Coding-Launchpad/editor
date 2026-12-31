import { webcrypto } from 'node:crypto'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RecordingStrip from '../../recording/RecordingStrip'
import { newRecording, reachTask } from '../../recording/recording'
import { readRecordings, updateRecording, writeRecordings } from '../../recording/recordingStore'
import { fakeObs } from '../../recording/__tests__/fakeObs'
import { useDeckLink } from '../useDeckLink'
import { createDeckTab } from '../deckTab'

// Recording a lesson from a Stream Deck (Ryan's layout, 31 Dec 2026), on the real strip and a
// pretend OBS. The Fun moment: on a task's last line the same key turns green, and one press takes
// the lesson to the next task with every time right.

vi.mock('../../../auth/useAuth', () => ({
  useAuth: () => ({ user: { uid: 'ryan' }, role: 'admin' }),
}))
vi.mock('../useDeckLink', () => ({ useDeckLink: vi.fn() }))
vi.mock('../deckTab', () => ({ createDeckTab: vi.fn() }))

const LESSON = {
  title: 'Loops',
  tasks: [
    { id: 1, title: 'Count', script: [{ say: 'One.' }, { say: 'Two.' }] },
    { id: 2, title: 'No script' },
    { id: 3, title: 'Last', script: [{ say: 'Bye.' }] },
  ],
}

let obs, shown, run, close, lessonNext
beforeEach(() => {
  localStorage.clear()
  obs = fakeObs()
  vi.stubGlobal('WebSocket', obs.WebSocket)
  if (!globalThis.crypto?.subtle) vi.stubGlobal('crypto', webcrypto)
  writeRecordings('loops-1', [newRecording(LESSON, 'loops-1', Date.now())])
  shown = null
  close = vi.fn()
  useDeckLink.mockReturnValue({ names: true })
  createDeckTab.mockImplementation(({ uid, run: answer }) => {
    expect(uid).toBe('ryan')
    run = answer
    return { show: (summary) => (shown = summary), close }
  })
  // The lesson below the strip: a page of its own in a frame, with its own Next.
  const frame = document.body.appendChild(document.createElement('iframe'))
  frame.setAttribute('data-recorded-lesson', '')
  const next = frame.contentDocument.body.appendChild(frame.contentDocument.createElement('button'))
  next.setAttribute('data-nav', 'next')
  lessonNext = vi.fn(() => goTo(rec().visits.at(-1).taskId + 1))
  next.addEventListener('click', lessonNext)
})
afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

const rec = () => readRecordings('loops-1')[0]
const goTo = (taskId) => updateRecording('loops-1', rec().id, (r, now) => reachTask(r, taskId, now))
const open = () =>
  render(<RecordingStrip lessonId="loops-1" recordingId={rec().id} onClose={() => {}} />)
const press = async (what, seen) => {
  let answer
  await act(async () => (answer = await run({ do: what, seen })))
  return answer
}
async function openWithObs() {
  localStorage.setItem('headstart_obs_password', 'pw')
  open()
  await screen.findByText(/OBS linked/)
  await waitFor(() => expect(shown).toBeTruthy())
}
const later = (ms) => vi.spyOn(Date, 'now').mockReturnValue(Date.now() + ms)

describe('recording a lesson from the deck', () => {
  it('starts, pauses, carries on and stops, as the strip does', async () => {
    await openWithObs()
    expect(shown).toMatchObject({
      kind: 'recording',
      task: { number: 1, of: 3, kind: 'Code' },
      line: { number: 1, of: 2 },
      then: 'line',
      take: 1,
      cuts: 0,
      rec: { state: 'off' },
      obs: 'on',
    })
    expect((await press('rec.pause')).ok).toBe(false)
    await press('rec.start')
    await waitFor(() => expect(shown.rec).toEqual({ state: 'on', since: rec().startedAt }))
    expect(shown.canPause).toBe(true)
    expect((await press('rec.resume')).ok).toBe(false) // a late press never does the opposite
    await press('rec.pause')
    await waitFor(() => expect(shown.rec.state).toBe('paused'))
    expect(shown.rec.ms).toBeGreaterThanOrEqual(0)
    await press('rec.resume')
    await waitFor(() => expect(shown.rec.state).toBe('on'))
    expect(obs.sent).toEqual(['StartRecord', 'PauseRecord', 'ResumeRecord'])
    await press('rec.stop')
    expect(rec().stoppedAt).toBeTruthy()
    await waitFor(() => expect(obs.sent.at(-1)).toBe('StopRecord'))
    expect(close).toHaveBeenCalled() // the times are on screen: nothing left for the keys
  })

  it('moves the script; the last line turns Next line into Next task', async () => {
    await openWithObs()
    await press('rec.start')
    await waitFor(() => expect(shown.rec.state).toBe('on'))
    expect((await press('task.next', '1:1')).ok).toBe(false) // still lines to say
    await press('line.next', '1:1')
    expect(shown).toMatchObject({ line: { number: 2, of: 2 }, then: 'task' })
    expect((await press('line.next', '1:1')).ok).toBe(false) // the second press of a double one
    expect((await press('task.next', '1:2')).ok).toBe(false) // green for less than a second
    expect(lessonNext).not.toHaveBeenCalled()

    later(1100)
    expect((await press('task.next', '1:2')).ok).toBe(true)
    expect(lessonNext).toHaveBeenCalledTimes(1)
    expect(rec().visits.map((v) => v.taskId)).toEqual([1, 2])
    // No script here: NEXT TASK straight away, but not for the same press.
    expect(shown).toMatchObject({ task: { number: 2 }, then: 'task' })
    expect(shown).not.toHaveProperty('line')
    expect((await press('task.next', '2:0')).ok).toBe(false)
    later(1100)
    await press('task.next', '2:0')
    expect(shown).toMatchObject({ task: { number: 3 }, then: 'end' })
    later(1100)
    expect((await press('task.next', '3:1')).ok).toBe(false)
    expect(lessonNext).toHaveBeenCalledTimes(2)
  })

  it('goes back a line, marks your go and restarts the task', async () => {
    await openWithObs()
    expect((await press('go')).ok).toBe(false)
    expect((await press('restart', '1')).ok).toBe(false)
    await press('rec.start')
    await waitFor(() => expect(shown.rec.state).toBe('on'))
    await press('line.next', '1:1')
    await press('line.back', '1:2')
    expect(shown.line.number).toBe(1)
    expect(await press('go')).toEqual({ ok: true, say: 'MARKED' })
    expect(rec().goes[1]).toBeTruthy()
    expect((await press('restart', '2')).ok).toBe(false) // not the task he was looking at
    await press('restart', '1')
    expect(shown).toMatchObject({ take: 2, cuts: 1, line: { number: 1 } })
  })

  it('without OBS it records, says so, and cannot pause', async () => {
    open()
    await waitFor(() => expect(shown?.obs).toBe('off'))
    await press('rec.start')
    expect(shown.rec.state).toBe('on')
    expect(shown.canPause).toBe(false)
    expect(await press('rec.pause')).toEqual({ ok: false, say: 'OBS IS NOT LINKED' })
  })

  it('says to look at OBS when something is wrong there', async () => {
    await openWithObs()
    act(() => obs.drop())
    await waitFor(() => expect(shown.obs).toBe('problem'))
  })

  it('holds no script words, titles or anything about a child', async () => {
    await openWithObs()
    expect(JSON.stringify(shown)).not.toMatch(/One\.|Two\.|Count|Loops|mkv|Videos/)
  })
})

it('with no deck linked the strip is exactly as it was', async () => {
  useDeckLink.mockReturnValue(null)
  open()
  await userEvent.click(screen.getByRole('button', { name: 'Start recording' }))
  expect(createDeckTab).not.toHaveBeenCalled()
})
