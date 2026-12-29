import { webcrypto } from 'node:crypto'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sendShortcutsUp } from '../keys'
import RecordingStrip from '../RecordingStrip'
import { cuttingFile, newRecording, reachTask } from '../recording'
import { readRecordings, updateRecording, writeRecordings } from '../recordingStore'
import { fakeObs } from './fakeObs'

// The strip above the lesson (Ryan, sketch OK 28 Dec 2026): what to say and type, line by line,
// and a recording that waits between tasks. The Fun moment: he moves to the next task, OBS pauses
// by itself, he reads and sets up, presses Record, and the times still match the file.

const LOOP = 'for n in range(1, 6):'
const LESSON = {
  title: 'Loops: part 1/2',
  tasks: [
    {
      id: 1,
      title: 'Count to five',
      script: [
        { say: 'We will count to five.', add: LOOP },
        { say: 'Now print each number.', add: `${LOOP}\n    print(n)` },
        { say: 'What will happen?' },
      ],
    },
    {
      id: 2,
      title: 'Count in twos',
      carryCodeFrom: 1,
      script: [{ say: 'Count in twos.', add: 'for n in range(1, 6, 2):\n    print(n)' }],
    },
    { id: 3, title: 'The end' },
  ],
}

let obs
beforeEach(() => {
  localStorage.clear()
  obs = fakeObs()
  vi.stubGlobal('WebSocket', obs.WebSocket)
  if (!globalThis.crypto?.subtle) vi.stubGlobal('crypto', webcrypto)
  writeRecordings('loops-1', [newRecording(LESSON, 'loops-1', Date.now())])
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const rec = () => readRecordings('loops-1')[0]
const open = () =>
  render(<RecordingStrip lessonId="loops-1" recordingId={rec().id} onClose={() => {}} />)
const button = (name) => screen.getByRole('button', { name })
const click = (name) => userEvent.click(button(name))
const goTo = (taskId) =>
  act(() => updateRecording('loops-1', rec().id, (r, now) => reachTask(r, taskId, now)))
const add = () => screen.getByRole('group', { name: 'Add this' })
const bold = () => [...add().querySelectorAll('b')].map((b) => b.textContent)
async function recordWithObs() {
  localStorage.setItem('headstart_obs_password', 'pw')
  open()
  await screen.findByText(/OBS linked/)
  await click('Start recording')
  await screen.findByText(/OBS recording/)
}

describe('the script', () => {
  it('shows the words, what comes next and what to type, and follows the task', async () => {
    open()
    // Before Start, to rehearse.
    expect(screen.getByText('We will count to five.')).toBeInTheDocument()
    expect(screen.getByText('Then: “Now print each number.”')).toBeInTheDocument()
    expect(screen.getByText('Line 1 of 3')).toBeInTheDocument()
    expect(bold()).toEqual([LOOP])
    await click('Next ▶')
    expect(screen.getByText('Now print each number.')).toBeInTheDocument()

    await click('Start recording')
    expect(screen.getByText('We will count to five.')).toBeInTheDocument()
    await click('Next line ▶')
    // The line typed before is grey, the new one bold.
    expect(add()).toHaveTextContent(LOOP)
    expect(bold()).toEqual(['    print(n)'])
    await click('Next line ▶')
    expect(add()).toHaveTextContent('Nothing to type')
    expect(screen.getByText('Then: go to the next task')).toBeInTheDocument()
    await click('Next line ▶')
    expect(screen.getByText('Line 3 of 3')).toBeInTheDocument()
    await click('◀ Back')
    expect(screen.getByText('Line 2 of 3')).toBeInTheDocument()
    await click('↺ Restart task')
    expect(screen.getByText('Line 1 of 3')).toBeInTheDocument()

    goTo(2)
    expect(screen.getByText('Task 2 of 3 · Count in twos')).toBeInTheDocument()
    expect(bold()).toEqual([', 2']) // against the code carried from task 1
    goTo(3)
    expect(screen.getByText('No script for this task')).toBeInTheDocument()
    expect(button('Your go')).toBeVisible()
    goTo(1)
    expect(screen.getByText('Line 1 of 3')).toBeInTheDocument()
  })

  it('works by keyboard while typing, by physical key, and never types or takes the focus', async () => {
    const lessonOff = sendShortcutsUp()
    render(<textarea aria-label="editor" />)
    open()
    const editor = screen.getByLabelText('editor')
    editor.focus()
    const typed = vi.fn()
    editor.addEventListener('keydown', typed)
    const press = (init) => fireEvent.keyDown(editor, init)
    const alt = (code, more) => press({ code, altKey: true, shiftKey: true, ...more })
    const line = (n) => expect(screen.getByText(`Line ${n} of 3`)).toBeInTheDocument()

    expect(press({ code: 'PageDown', key: 'PageDown' })).toBe(false) // prevented
    line(2)
    alt('ArrowRight')
    line(3)
    alt('ArrowLeft')
    line(2)
    press({ code: 'PageUp' })
    line(1)
    alt('ArrowRight', { repeat: true })
    line(1)
    alt('KeyR', { key: 'Ř' }) // Start
    expect(screen.getByRole('timer')).toBeInTheDocument()
    alt('KeyG')
    expect(Object.keys(rec().goes)).toEqual(['1'])
    alt('KeyT')
    expect(rec().visits.at(-1)).toMatchObject({ taskId: 1, restart: true })
    expect(typed).not.toHaveBeenCalled()
    // Ordinary typing and other shortcuts are left alone.
    expect(press({ code: 'KeyR', key: 'r' })).toBe(true)
    expect(press({ code: 'PageDown', ctrlKey: true })).toBe(true)
    expect(typed).toHaveBeenCalledTimes(2)

    await click('Next line ▶')
    expect(editor).toHaveFocus()
    lessonOff()
  })
})

describe('pausing', () => {
  it('pauses on a new task, records again on Record, and keeps the times of the file', async () => {
    await recordWithObs()
    const t0 = rec().startedAt
    const clock = vi.spyOn(Date, 'now')
    const at = (seconds) => clock.mockReturnValue(t0 + seconds * 1000)
    at(60)
    goTo(2)
    await screen.findByText('PAUSED · Task 2 of 3 · Count in twos')
    expect(obs.sent).toEqual(['StartRecord', 'PauseRecord'])
    expect(screen.queryByRole('button', { name: /Pause$|Your go|Next line/ })).toBeNull()

    at(100) // forty seconds of reading
    await click('● Record')
    await screen.findByText('Task 2 of 3 · Count in twos')
    at(110)
    await click('Your go')
    expect(screen.getByRole('status', { name: 'This task' })).toHaveTextContent('at 1:10')
    // Paused and resumed in OBS itself.
    at(120)
    act(() => obs.output('PAUSED'))
    await screen.findByText(/^PAUSED/)
    at(150)
    act(() => obs.output('RESUMED'))
    at(160)
    await click('↺ Restart task')
    at(200)
    await click('■ Stop')
    await click('Stop now')
    await screen.findByText('Recording finished · 2:10')

    const file = JSON.parse(cuttingFile(rec()))
    expect(file).toMatchObject({ recordPressedMs: t0, obsFileStartMs: t0, pausedMs: 70000 })
    expect(file.stoppedMs).toBe(t0 + 130000)
    expect(file.cuts).toMatchObject([{ taskId: 2, startMs: t0 + 60000, endMs: t0 + 90000 }])
    expect(file.tasks).toMatchObject([
      { taskId: 1, startSeconds: 0, endMs: t0 + 60000 },
      { taskId: 2, startSeconds: 90, endMs: t0 + 130000 },
    ])
  })

  it('goes straight on when Pause between tasks is unticked, and remembers it', async () => {
    await recordWithObs()
    await userEvent.click(screen.getByLabelText('Pause between tasks'))
    goTo(2)
    expect(obs.sent).toEqual(['StartRecord'])
    cleanup()
    open()
    expect(screen.getByLabelText('Pause between tasks')).not.toBeChecked()
    await screen.findByText(/OBS recording/)
    await click('❚❚ Pause')
    await screen.findByRole('button', { name: '● Record' })
  })

  it('never pauses without OBS, or once the link has dropped', async () => {
    const page = open()
    await click('Start recording')
    goTo(2)
    expect(screen.queryByText(/Pause/)).toBeNull()
    expect(rec().pauses).toEqual([])
    page.unmount()

    writeRecordings('loops-1', [newRecording(LESSON, 'loops-1', Date.now())])
    await recordWithObs()
    act(() => obs.drop())
    goTo(2)
    expect(obs.sent).toEqual(['StartRecord'])
    expect(rec().pauses).toEqual([])
    expect(screen.queryByRole('button', { name: /Pause$/ })).toBeNull()
  })

  it('leaves a recording he started in OBS to him, but still follows its pauses', async () => {
    obs.state = 'STARTED'
    obs.lengthMs = 30000
    localStorage.setItem('headstart_obs_password', 'pw')
    open()
    await screen.findByText(/already recording/)
    await click('Start recording')
    await screen.findByText(/pause and stop it in OBS/)
    goTo(2)
    expect(obs.sent).toEqual([])
    act(() => obs.output('PAUSED'))
    await screen.findByText(/^PAUSED/)
    expect(screen.queryByRole('button', { name: '● Record' })).toBeNull()
    // Half a minute was already in its file.
    expect(rec().obsAhead).toBe(30000)
  })

  it('says so when the link was down while OBS stopped or paused', async () => {
    await recordWithObs()
    const t0 = rec().startedAt
    act(() => obs.drop())
    vi.spyOn(Date, 'now').mockReturnValue(t0 + 60000)
    obs.lengthMs = 20000
    await click('Try again')
    await screen.findByText(/the times may not match its file/)
  })
})

describe("the OBS file's name and folder", () => {
  const NAME = 'Loops part 1 2 %CCYY-%MM-%DD %hh-%mm-%ss'
  const stop = async () => {
    await click('■ Stop')
    await click('Stop now')
    await screen.findByText(/Recording finished/)
  }

  it('names the file after the lesson, saves to his folder, and puts both back after', async () => {
    localStorage.setItem('headstart_obs_password', 'pw')
    open()
    await userEvent.type(screen.getByLabelText(/Save to folder/), 'D:/Lessons')
    await screen.findByText(/OBS linked/)
    await click('Start recording')
    await screen.findByText(/OBS recording/)
    expect(obs.used).toEqual({ name: NAME, folder: 'D:/Lessons' })
    await stop()
    await waitFor(() => expect(obs.settings).toEqual({ name: '%CCYY own', folder: 'C:/Videos' }))
    expect(localStorage.getItem('headstart_obs_put_back')).toBeNull()
    cleanup()
    writeRecordings('loops-1', [newRecording(LESSON, 'loops-1', Date.now())])
    open()
    expect(screen.getByLabelText(/Save to folder/)).toHaveValue('D:/Lessons')
  })

  it('puts them back the next time OBS links, if the window closed first', async () => {
    await recordWithObs()
    cleanup()
    act(() => obs.output('STOPPED'))
    expect(obs.settings.name).toBe(NAME)
    open()
    await waitFor(() => expect(obs.settings.name).toBe('%CCYY own'))
  })

  it('records all the same when OBS will not take them, and says so', async () => {
    obs.cannot = ['SetProfileParameter', 'GetRecordDirectory']
    localStorage.setItem('headstart_obs_folder', 'D:/Lessons')
    await recordWithObs()
    const strip = within(screen.getByRole('region'))
    expect(strip.getByText(/would not take the lesson name.*would not save to your/)).toBeVisible()
    expect(obs.used).toEqual({ name: '%CCYY own', folder: 'C:/Videos' })
  })
})

it('forgets an unanswered Stop, so a later press on it cannot end the recording by mistake', async () => {
  open()
  await click('Start recording')
  await screen.findByRole('button', { name: '■ Stop' })
  vi.useFakeTimers()
  try {
    fireEvent.click(button('■ Stop'))
    expect(button('Stop now')).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(10000))
    expect(screen.queryByRole('button', { name: 'Stop now' })).toBeNull()
    expect(button('■ Stop')).toBeInTheDocument()
    expect(rec().stoppedAt ?? null).toBeNull()
  } finally {
    vi.useRealTimers()
  }
})

it('keeps a press from taking the typing only until Stop, so the times can be selected', async () => {
  open()
  const press = (el) => fireEvent.mouseDown(el) // false: cancelled
  expect(press(screen.getByRole('banner'))).toBe(false)
  await click('Start recording')
  expect(press(screen.getByRole('timer'))).toBe(false)
  await click('■ Stop')
  await click('Stop now')
  expect(press(screen.getByRole('table'))).toBe(true)
  expect(press(screen.getByText(/Times are places in the recording/))).toBe(true)
})

it.each([
  ['Restart task', () => click('↺ Restart task')],
  ['a task change', () => goTo(2)],
])('takes %s while Stop is asking as Keep going', async (_, carryOn) => {
  open()
  await click('Start recording')
  await click('■ Stop')
  await carryOn()
  expect(screen.queryByRole('button', { name: 'Stop now' })).toBeNull()
  expect(button('■ Stop')).toBeInTheDocument()
  expect(rec().stoppedAt ?? null).toBeNull()
})
