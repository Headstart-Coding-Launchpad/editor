import { webcrypto } from 'node:crypto'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RecordingStrip from '../RecordingStrip'
import { cuttingFile, newRecording } from '../recording'
import { readRecordings, writeRecordings } from '../recordingStore'
import { fakeObs } from './fakeObs'

// The optional OBS link in the recording strip: the real strip against a pretend OBS (obs-websocket v5).

const LESSON = { title: 'Loops', tasks: [{ id: 1, title: 'Count to five' }] }
const KEY = 'headstart_obs_password'
const FILE = 'C:/Videos/loops.mkv'

let obs
let onClose
beforeEach(() => {
  localStorage.clear()
  obs = fakeObs()
  vi.stubGlobal('WebSocket', obs.WebSocket)
  if (!globalThis.crypto?.subtle) vi.stubGlobal('crypto', webcrypto)
  onClose = vi.fn()
  writeRecordings('loops-1', [newRecording(LESSON, 'loops-1', Date.now())])
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const open = () =>
  render(<RecordingStrip lessonId="loops-1" recordingId={rec().id} onClose={onClose} />)
const button = (name) => screen.getByRole('button', { name })
const click = (name) => userEvent.click(button(name))
const rec = () => readRecordings('loops-1')[0]
async function stop() {
  await click('■ Stop')
  await click('Stop now')
}
async function link(password = 'pw') {
  await userEvent.type(screen.getByLabelText(/OBS password/), password)
  await click('Link OBS')
}
async function openLinked() {
  localStorage.setItem(KEY, 'pw')
  const page = open()
  await screen.findByText(/OBS linked/)
  return page
}

describe('OBS link', () => {
  it('links once, records with OBS from Start to Stop, and keeps the file OBS saved', async () => {
    open()
    await link()
    await screen.findByText(/OBS linked/)
    expect(localStorage.getItem(KEY)).toBe('pw')
    expect(screen.queryByLabelText(/OBS password/)).toBeNull()
    expect(obs.sent).toEqual([])

    obs.hold = true // OBS has been asked but has not started yet
    await click('Start recording')
    await waitFor(() => expect(obs.sent).toEqual(['StartRecord']))
    expect(rec().startedAt).toBeNull()
    expect(button('Cancel')).toBeDisabled()
    const started = Date.now()
    act(() => obs.output('STARTED'))
    await screen.findByText(/OBS recording/)
    expect(rec().startedAt).toBeGreaterThanOrEqual(started)
    expect(rec().visits).toEqual([{ taskId: 1, at: rec().startedAt }])

    obs.hold = false
    await stop()
    expect(await screen.findByText(new RegExp(FILE))).toBeInTheDocument()
    expect(obs.sent).toEqual(['StartRecord', 'StopRecord'])
    expect(JSON.parse(cuttingFile(rec())).obsFile).toBe(FILE)
  })

  it('Start picks the Recording scene first, if OBS has one', async () => {
    obs.scenes.push('recording ')
    await openLinked()
    expect(obs.switched).toEqual([])
    await click('Start recording')
    await screen.findByText(/OBS recording/)
    expect(obs.switched).toEqual(['recording '])
    act(() => obs.toScene('Desktop'))
    await click('❚❚ Pause')
    await waitFor(() => expect(obs.state).toBe('PAUSED'))
    await click('● Record')
    await waitFor(() => expect(obs.state).toBe('RESUMED'))
    expect(obs.switched).toEqual(['recording '])
  })

  it.each([
    ['there is no Recording scene', () => {}],
    [
      'OBS refuses',
      () => obs.scenes.push('Recording') && obs.cannot.push('SetCurrentProgramScene'),
    ],
    ['OBS says nothing', () => obs.silent.push('GetSceneList')],
  ])('Start records on the scene it is on, and says nothing, when %s', async (_, given) => {
    given()
    await openLinked()
    await click('Start recording')
    await screen.findByText(/OBS recording/, {}, { timeout: 4000 })
    expect(obs.scene).toBe('Class')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText(/scene/i)).toBeNull()
  })

  it('leaves the scene alone when OBS is already recording at Start', async () => {
    obs.scenes.push('Recording')
    obs.state = 'STARTED'
    localStorage.setItem(KEY, 'pw')
    open()
    await screen.findByText(/OBS is already recording/)
    await click('Start recording')
    await screen.findByText(/already going/)
    expect(obs.switched).toEqual([])
  })

  it('a wrong password is said plainly and not kept', async () => {
    open()
    await link('nope')
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong OBS password')
    expect(localStorage.getItem(KEY)).toBeNull()
    expect(screen.getByLabelText(/OBS password/)).toBeInTheDocument()
  })

  it('without a link, Start never touches OBS and the download has no obsFile', async () => {
    open()
    await click('Start recording')
    expect(screen.getByRole('timer')).toBeInTheDocument()
    expect(screen.queryByText(/OBS (is|recording|has|did)/)).toBeNull()
    await stop()
    expect(obs.sockets).toHaveLength(0)
    expect(JSON.parse(cuttingFile(rec()))).not.toHaveProperty('obsFile')
  })

  it('OBS not open: Start says so and offers to start without it', async () => {
    localStorage.setItem(KEY, 'pw')
    obs.closed = true
    open()
    await screen.findByRole('alert')
    await click('Start recording')
    await waitFor(() => expect(button('Start recording')).toHaveAttribute('aria-disabled', 'false'))
    expect(screen.getByRole('alert')).toHaveTextContent(/OBS did not answer/)
    expect(rec().startedAt).toBeNull()
    await click('Start without OBS')
    expect(screen.getByRole('timer')).toBeInTheDocument()
    expect(rec().startedAt).toBeTruthy()
  })

  it('OBS opened after the strip: Start links and records', async () => {
    localStorage.setItem(KEY, 'pw')
    obs.closed = true
    open()
    await screen.findByRole('alert')
    obs.closed = false
    await click('Start recording')
    await screen.findByText(/OBS recording/)
    expect(obs.sent).toEqual(['StartRecord'])
  })

  it('after Start without OBS a late OBS start is not ours: Stop leaves it and says so', async () => {
    await openLinked()
    obs.hold = true
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 200 })
    await userEvent
      .setup({ advanceTimers: vi.advanceTimersByTime })
      .click(button('Start recording'))
    await act(() => vi.advanceTimersByTimeAsync(5000))
    vi.useRealTimers()
    expect(screen.getByRole('alert')).toHaveTextContent(/OBS did not answer/)
    await click('Start without OBS')
    expect(rec().obs).toBeFalsy()
    act(() => obs.output('STARTED'))
    expect(await screen.findByText(/stop it in OBS/)).toBeInTheDocument()
    act(() => obs.output('STOPPED'))
    expect(screen.queryByText(/OBS has stopped recording/)).toBeNull()
    act(() => obs.output('STARTED'))
    obs.hold = false
    await stop()
    expect(await screen.findByText(/OBS is still recording/)).toBeInTheDocument()
    expect(obs.sent).toEqual(['StartRecord'])
  })

  it('OBS stopped and started again by hand is no longer ours: Stop leaves it', async () => {
    await openLinked()
    await click('Start recording')
    await screen.findByText(/OBS recording/)
    act(() => obs.output('STOPPED'))
    expect(rec().obs).toBeFalsy()
    expect(screen.getByRole('alert')).toHaveTextContent('OBS has stopped recording')
    act(() => obs.output('STARTED'))
    await screen.findByText(/stop it in OBS/)
    await stop()
    expect(await screen.findByText(/OBS is still recording/)).toBeInTheDocument()
    expect(obs.sent).toEqual(['StartRecord'])
  })

  it('a claim carried to a new recording is dropped when OBS is found off', async () => {
    localStorage.setItem(KEY, 'pw')
    writeRecordings('loops-1', [{ ...newRecording(LESSON, 'loops-1', Date.now()), obs: true }])
    open()
    await screen.findByText(/OBS linked/)
    expect(rec().obs).toBeFalsy()
    act(() => obs.output('STARTED'))
    await click('Start recording')
    await screen.findByText(/stop it in OBS/)
    await stop()
    expect(await screen.findByText(/OBS is still recording/)).toBeInTheDocument()
    expect(obs.sent).toEqual([])
  })

  it('Cancel with the link dropped links again and stops OBS before forgetting', async () => {
    obs.state = 'STARTED'
    localStorage.setItem(KEY, 'pw')
    writeRecordings('loops-1', [{ ...newRecording(LESSON, 'loops-1', Date.now()), obs: true }])
    open()
    await screen.findByText(/OBS is already recording/)
    act(() => obs.drop())
    await click('Cancel')
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(obs.sent).toEqual(['StopRecord'])
    expect(readRecordings('loops-1')).toEqual([])
  })

  it('Cancel that cannot confirm OBS stopped stays open; a second press cancels anyway', async () => {
    obs.state = 'STARTED'
    localStorage.setItem(KEY, 'pw')
    writeRecordings('loops-1', [{ ...newRecording(LESSON, 'loops-1', Date.now()), obs: true }])
    open()
    await screen.findByText(/OBS is already recording/)
    obs.closed = true
    act(() => obs.drop())
    await click('Cancel')
    expect(await screen.findByText(/Could not check that OBS has stopped/)).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    expect(readRecordings('loops-1')).toHaveLength(1)
    await click('Cancel anyway')
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(readRecordings('loops-1')).toEqual([])
  })

  it('says why when OBS refuses to start', async () => {
    await openLinked()
    obs.refuse = 'No disk space'
    await click('Start recording')
    expect(await screen.findByText(/No disk space/)).toBeInTheDocument()
    expect(rec().startedAt).toBeNull()
    expect(button('Start without OBS')).toBeEnabled()
  })

  it('OBS already recording is left alone at Start and at Stop, and he is told', async () => {
    obs.state = 'STARTED'
    localStorage.setItem(KEY, 'pw')
    open()
    expect(await screen.findByText(/OBS is already recording/)).toBeInTheDocument()
    await click('Start recording')
    expect(await screen.findByText(/already going/)).toBeInTheDocument()
    await stop()
    expect(await screen.findByText(/OBS is still recording/)).toBeInTheDocument()
    expect(obs.sent).toEqual([])
    act(() => obs.output('STOPPED'))
    expect(await screen.findByText(new RegExp(FILE))).toBeInTheDocument()
    // His next OBS recording is nothing to do with this lesson.
    act(() => obs.output('STARTED'))
    act(() => obs.output('STOPPED', 'C:/Videos/other.mkv'))
    expect(rec().obsFile).toBe(FILE)
  })

  it('shows OBS stopping, pausing or dropping mid-recording, and keeps the lesson times', async () => {
    await openLinked()
    await click('Start recording')
    await screen.findByText(/OBS recording/)
    act(() => obs.output('PAUSED'))
    expect(screen.getByText(/^PAUSED/)).toBeInTheDocument()
    act(() => obs.output('RESUMED'))
    expect(screen.queryByText(/^PAUSED/)).toBeNull()
    await screen.findByText(/OBS recording/)
    act(() => obs.output('STOPPED'))
    expect(screen.getByRole('alert')).toHaveTextContent('OBS has stopped recording')
    expect(rec().obsFile).toBe(FILE)
    act(() => obs.drop())
    expect(screen.getByRole('alert')).toHaveTextContent(/link to OBS dropped.*times keep going/)
    expect(screen.getByRole('timer')).toBeInTheDocument()
    expect(rec().stoppedAt).toBeNull()
    await click('Try again')
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('OBS has stopped'))
  })

  it('a strip reopened mid-recording links again without a second OBS recording, and can stop it', async () => {
    const page = await openLinked()
    await click('Start recording')
    await screen.findByText(/OBS recording/)
    page.unmount()
    open()
    await screen.findByText(/OBS recording/)
    expect(obs.sockets).toHaveLength(2)
    expect(obs.sent).toEqual(['StartRecord'])
    await stop()
    await waitFor(() => expect(obs.sent).toEqual(['StartRecord', 'StopRecord']))
  })

  it('Cancel before Start sends nothing to OBS; Forget removes the password', async () => {
    await openLinked()
    await click('Forget OBS')
    expect(localStorage.getItem(KEY)).toBeNull()
    expect(screen.getByLabelText(/OBS password/)).toBeInTheDocument()
    await link()
    await screen.findByText(/OBS linked/)
    await click('Cancel')
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(readRecordings('loops-1')).toEqual([])
    expect(obs.sent).toEqual([])
  })

  it('Try again after OBS refused or never answered clears the problem, and Start asks again', async () => {
    await openLinked()
    obs.refuse = 'No disk space'
    await click('Start recording')
    await screen.findByText(/No disk space/)
    obs.refuse = null
    await click('Try again')
    await screen.findByText(/OBS linked/)
    expect(screen.queryByRole('alert')).toBeNull()

    obs.hold = true
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 200 })
    await userEvent
      .setup({ advanceTimers: vi.advanceTimersByTime })
      .click(button('Start recording'))
    await act(() => vi.advanceTimersByTimeAsync(5000))
    vi.useRealTimers()
    expect(screen.getByRole('alert')).toHaveTextContent(/OBS did not answer/)
    obs.hold = false
    await click('Try again')
    await screen.findByText(/OBS linked/)
    await click('Start recording')
    await screen.findByText(/OBS recording/)
    expect(obs.sent).toEqual(['StartRecord', 'StartRecord', 'StartRecord'])
  })

  it('a Start OBS refused is not ours: Stop leaves the OBS recording he started by hand', async () => {
    await openLinked()
    obs.refuse = 'No disk space'
    await click('Start recording')
    await screen.findByText(/No disk space/)
    expect(rec().obs).toBeFalsy()
    await click('Start without OBS')
    act(() => obs.output('STARTED'))
    await screen.findByText(/already going/)
    await stop()
    expect(await screen.findByText(/OBS is still recording/)).toBeInTheDocument()
    expect(obs.sent).toEqual(['StartRecord'])
  })

  it('Start waits while OBS is being linked for the first time', async () => {
    obs.mute = true // Chrome is still asking to allow local network access
    open()
    await link()
    expect(button('Start recording')).toHaveAttribute('aria-disabled', 'true')
    await click('Start recording')
    expect(rec().startedAt).toBeNull()
    act(() => obs.hello())
    await screen.findByText(/OBS linked/)
    await click('Start recording')
    await screen.findByText(/OBS recording/)
    expect(obs.sent).toEqual(['StartRecord'])
  })

  it('a new recording made while OBS still records an earlier one can stop it', async () => {
    // Record lesson pressed in a second tab: RecordingPreview hands OBS over to the new one.
    obs.state = 'STARTED'
    localStorage.setItem(KEY, 'pw')
    writeRecordings('loops-1', [{ ...newRecording(LESSON, 'loops-1', Date.now()), obs: true }])
    open()
    expect(await screen.findByText(/Start keeps it going/)).toBeInTheDocument()
    await click('Start recording')
    await screen.findByText(/OBS recording/)
    await stop()
    await waitFor(() => expect(obs.sent).toEqual(['StopRecord']))
  })
})
