import { webcrypto } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TeacherSessionControls from '../../components/TeacherSessionControls'
import TeacherTimers from '../../components/TeacherTimers'
import { ClassRecordingControls } from '../ClassRecordingBar'
import { useAnyRecording } from '../recordingStore'
import { useClassRecorder } from '../useClassRecorder'
import { fakeObs } from './fakeObs'

// Recording a live class for catch-up (sketch 2, Ryan OK 31 Dec 2026). The Fun moment: he presses
// Start Session and one "Your go" per task, and the file holds only him explaining and showing how
// it's done. The tutor's real top row against a pretend OBS.

const KEY = 'headstart_obs_password'
const TASKS = [
  { id: 1, title: 'Say hello' },
  { id: 2, title: 'Say goodbye' },
]
const TUTOR_LIVE = { active: true, source: 'teacher' }
const CHILD_LIVE = { active: true, source: 'student', sourceStudentName: 'Test Child' }

let obs
let recorder
let session
let page
let anyRecording
const started = () => setSession({ state: 'active', startedAt: Date.now() })

function Tutor({ session }) {
  recorder = useClassRecorder({
    sessionKey: 'deck-class',
    session,
    lesson: { title: 'Deck class' },
    startSession: started,
  })
  anyRecording = useAnyRecording()
  return (
    <>
      <TeacherSessionControls
        session={session}
        onStartSession={started}
        onGoLive={() => setSession({ teacherLive: TUTOR_LIVE })}
        onEndSession={() => {
          recorder?.stop()
          setSession({ state: 'ended' })
        }}
        recorder={recorder}
      />
      <TeacherTimers session={session} task={TASKS[0]} tasks={TASKS} recorder={recorder} />
    </>
  )
}
function setSession(change) {
  session = { ...session, ...change }
  act(() => page.rerender(<Tutor session={session} />))
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(KEY, 'pw')
  obs = fakeObs()
  vi.stubGlobal('WebSocket', obs.WebSocket)
  if (!globalThis.crypto?.subtle) vi.stubGlobal('crypto', webcrypto)
  session = { state: 'waiting', currentTaskId: 1, students: {} }
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const open = () => (page = render(<Tutor session={session} />))
const button = (name) => screen.getByRole('button', { name })
const click = (name) => userEvent.click(button(name))
const status = () => screen.getByRole('status', { name: 'Class recording' })
const says = (words) => waitFor(() => expect(status()).toHaveTextContent(words))
const marks = () =>
  recorder
    .report()
    .files.at(-1)
    .marks.map(({ taskId, is }) => `${taskId} ${is}`)
async function startClass() {
  open()
  await says('OBS ready: will record')
  await click('Start Session')
  await says('explaining')
}

describe('recording a live class', () => {
  it('films him explaining and showing how it is done, for one press a task', async () => {
    await startClass()
    expect(obs.sent).toEqual(['StartRecord'])
    expect(obs.used.name).toMatch(/^Class - Deck class /)

    await click('Your go ▶')
    await says('Their go · not recording')
    expect(obs.state).toBe('PAUSED')
    expect(screen.getByText(/Restarts by itself on/)).toBeInTheDocument()

    await click('📡 Go Live')
    await says("how it's done")
    expect(obs.state).toBe('RESUMED')
    expect(screen.queryByRole('button', { name: 'Your go ▶' })).toBeNull()

    setSession({ teacherLive: null })
    await says('Their go')
    setSession({ currentTaskId: 2 })
    await says('explaining')
    expect(obs.state).toBe('RESUMED')

    await click('Your go ▶')
    await says('Their go')
    await click('● Record demo')
    await says("how it's done")

    await click('End Session')
    await waitFor(() => expect(obs.sent.at(-1)).toBe('StopRecord'))
    expect(marks()).toEqual([
      '1 explain',
      '1 theirGo',
      '1 demo',
      '1 theirGo',
      '2 explain',
      '2 theirGo',
      '2 demo',
    ])
    expect(recorder.report().files[0].stoppedAt).toBeGreaterThan(0)
  })

  it('pauses itself while a child’s work is up, and comes back', async () => {
    await startClass()
    setSession({ teacherLive: CHILD_LIVE })
    await says('Child’s work up · not recording')
    await waitFor(() => expect(obs.state).toBe('PAUSED'))
    expect(screen.getByText('Comes back when you take it down.')).toBeInTheDocument()
    setSession({ teacherLive: null })
    await says('explaining')
    setSession({
      students: { a: { currentCode: 'x' } },
      showIt: { studentIds: ['a'], taskId: 1, startedAt: 5 },
    })
    await says('Child’s work up')
    setSession({ showIt: null })
    await says('explaining')
    setSession({ shownResponses: { r: { taskId: 1, anonymousId: 'a', text: 'My answer' } } })
    await says('Child’s work up')
    expect(JSON.stringify(recorder.report())).not.toMatch(/Test Child|My answer/)
  })

  it('a child’s work shown during their go goes back to their go, not to recording', async () => {
    await startClass()
    await click('Your go ▶')
    setSession({ teacherLive: CHILD_LIVE })
    await says('Child’s work up')
    setSession({ teacherLive: null })
    await says('Their go')
    expect(obs.sent).toEqual(['StartRecord', 'PauseRecord'])
  })

  it('paused by hand it stays paused, and nags after two minutes', async () => {
    await startClass()
    await click('❚❚ Pause')
    await says('PAUSED 0:0')
    setSession({ currentTaskId: 2 })
    setSession({ teacherLive: TUTOR_LIVE })
    await says('PAUSED')
    expect(obs.state).toBe('PAUSED')
    expect(screen.queryByRole('alert')).toBeNull()

    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 121_000 })
    const banner = await screen.findByRole('alert')
    expect(banner).toHaveTextContent(/Still not recording \(2 min \d+\)/)
    expect(screen.getAllByRole('button', { name: '● Record again' })).toHaveLength(1)
    await userEvent.click(within(banner).getByRole('button', { name: '● Record again' }))
    await waitFor(() => expect(obs.state).toBe('RESUMED'))
  })

  it('Stop ends the file, and Record starts another one of the same class', async () => {
    await startClass()
    await click('❚❚ Pause')
    await says('PAUSED')
    await click('■ Stop')
    await says('Not recording')
    await waitFor(() => expect(obs.state).toBe('STOPPED'))
    await click('● Record')
    await says('explaining')
    expect(recorder.report().files).toHaveLength(2)
  })

  it('carries on after a reload, with nothing asked of OBS twice', async () => {
    await startClass()
    page.unmount()
    open()
    await says('explaining')
    expect(obs.sent).toEqual(['StartRecord', 'PauseRecord', 'ResumeRecord'])
    expect(anyRecording).toBe(true) // names stay off the Stream Deck and the presentation
  })
})

it('goes on filming in the class sandbox, but for no task', async () => {
  await startClass()
  setSession({ state: 'sandbox' })
  await says('explaining')
  setSession({ state: 'active' })
  await click('Your go ▶')
  setSession({ state: 'sandbox' })
  setSession({ state: 'active' })
  await says('Their go')
  expect(obs.sent).toEqual(['StartRecord', 'PauseRecord'])
  expect(marks()).toEqual([
    '1 explain',
    'null explain',
    '1 explain',
    '1 theirGo',
    'null theirGo',
    '1 theirGo',
  ])
})

describe('nothing is left filming', () => {
  it('End Session while OBS is starting stops it once it starts', async () => {
    obs.hold = true
    open()
    await says('OBS ready: will record')
    await click('Start Session')
    await waitFor(() => expect(obs.sent).toEqual(['StartRecord']))
    await click('End Session')
    obs.hold = false
    act(() => obs.output('STARTED'))
    await waitFor(() => expect(obs.state).toBe('STOPPED'))
    expect(recorder.report()).toBeNull()
  })

  it('End Session while still looking for OBS never starts it', async () => {
    obs.mute = true
    open()
    await click('Start Session')
    await click('End Session')
    await act(async () => obs.hello())
    await waitFor(() => expect(recorder.starting).toBe(false))
    expect(recorder.state.linked).toBe(true)
    expect(obs.sent).toEqual([])
    expect(obs.state).toBe('STOPPED')
  })

  it('leaving the teacher view mid-class pauses OBS', async () => {
    await startClass()
    page.unmount()
    expect(obs.sent).toEqual(['StartRecord', 'PauseRecord'])
    expect(obs.state).toBe('PAUSED')
  })

  it('closing the tab is warned about, and pauses OBS', async () => {
    await startClass()
    const leaving = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(leaving)
    expect(leaving.defaultPrevented).toBe(true)
    expect(obs.state).toBe('STARTED') // the tutor may stay
    act(() => void window.dispatchEvent(new Event('pagehide')))
    expect(obs.state).toBe('PAUSED')
  })

  it('does not offer to record while a child’s work is up', async () => {
    await startClass()
    await click('❚❚ Pause')
    await click('■ Stop')
    await says('Not recording')
    setSession({ teacherLive: CHILD_LIVE })
    await says('Not recording · child’s work is up')
    expect(screen.queryByRole('button', { name: '● Record' })).toBeNull()
    await act(async () => recorder.record())
    expect(obs.sent.filter((sent) => sent === 'StartRecord')).toHaveLength(1)
    setSession({ teacherLive: null })
    await click('● Record')
    await says('explaining')
  })

  it('hides the Live chip only while how it is done is really being recorded', async () => {
    const css = readFileSync('src/index.css', 'utf8')
    expect(css).toContain('.class-rec--demo ~ .teacher-go-live__chip {')
    await startClass()
    expect(status()).not.toHaveClass('class-rec--demo')
    await click('Your go ▶')
    await click('● Record demo')
    await says("how it's done")
    expect(status()).toHaveClass('class-rec--demo')
    act(() => obs.toScene('Desktop'))
    await says('Wrong OBS scene')
    expect(status()).not.toHaveClass('class-rec--demo')
  })

  it('starts the clock at nought, however long the page has been open', () => {
    vi.useFakeTimers({ now: 1_000_000 })
    const recorder = { state: { linked: true, output: 'on' }, classState: 'active' }
    const { rerender } = render(<ClassRecordingControls recorder={recorder} />)
    vi.setSystemTime(1_090_000)
    const rec = { startedAt: 1_090_000, obsAhead: 0, pauses: [], marks: [{ is: 'explain' }] }
    rerender(<ClassRecordingControls recorder={{ ...recorder, rec }} />)
    expect(status()).toHaveTextContent('REC 00:00')
  })
})

describe('when OBS is not right, the class goes on', () => {
  it('closed: says so, starts the class, and records once it is open', async () => {
    obs.closed = true
    open()
    await says('OBS is closed: won’t record')
    await click('Start Session')
    await says('Not recording · OBS is closed')
    expect(button('End Session')).toBeInTheDocument()
    expect(recorder.report()).toBeNull()
    obs.closed = false
    await click('Try again')
    await says('Not recording')
    await click('● Record')
    await says('explaining')
  })

  it('with no Class scene it never records, and pauses if he changes scene', async () => {
    obs.scene = 'Desktop'
    obs.scenes = ['Desktop']
    open()
    await says('Wrong OBS scene: won’t record')
    await click('Start Session')
    await says('Not recording · pick “Class” in OBS')
    expect(obs.sent).toEqual([])
    act(() => obs.toScene('Class'))
    await click('● Record')
    await says('explaining')
    act(() => obs.toScene('Desktop'))
    await says('Wrong OBS scene · not recording')
    await waitFor(() => expect(obs.state).toBe('PAUSED'))
    act(() => obs.toScene('Class'))
    await says('explaining')
  })

  it('leaves a recording he started himself alone', async () => {
    obs.state = 'STARTED'
    open()
    await says('OBS is already recording: won’t record')
    await click('Start Session')
    await says('Not recording · OBS is already recording')
    await click('End Session')
    expect(obs.sent).toEqual([])
  })

  it('says when OBS stopped, and when the link dropped', async () => {
    await startClass()
    obs.closed = true
    act(() => obs.drop())
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('can’t tell'))
    expect(anyRecording).toBe(true)
    obs.closed = false
    await click('Try again')
    await says('explaining')
    expect(obs.sent).toEqual(['StartRecord'])
    act(() => obs.output('STOPPED'))
    await says('Not recording')
    expect(anyRecording).toBe(false)
  })

  const unsure = () => recorder.report().files[0].unsure

  it('is unsure of the file when OBS closed and never came back before End Session', async () => {
    await startClass()
    expect(unsure()).toBeUndefined()
    obs.closed = true
    act(() => obs.drop())
    setSession({ currentTaskId: 2 })
    await click('End Session')
    expect(unsure()).toBe(true)
  })

  it('is unsure of the file when OBS came back no longer recording', async () => {
    await startClass()
    act(() => obs.drop())
    obs.state = 'STOPPED'
    await click('Try again')
    await says('Not recording')
    expect(unsure()).toBe(true)
  })

  it('is sure of it when the link came back and OBS had gone on', async () => {
    await startClass()
    act(() => obs.drop())
    await click('Try again')
    await says('explaining')
    await click('End Session')
    expect(unsure()).toBeUndefined()
  })

  it('never says it is paused when OBS would not pause', async () => {
    obs.cannotPause = true
    await startClass()
    await click('Your go ▶')
    await waitFor(() => expect(status()).toHaveTextContent('STILL RECORDING'), { timeout: 7000 })
    expect(screen.getByRole('alert')).toHaveTextContent('OBS did not pause')
    expect(marks()).toEqual(['1 explain', '1 theirGo']) // so it can still be cut
  }, 10_000)

  it('a pause or resume done in OBS itself counts the same', async () => {
    await startClass()
    act(() => obs.output('PAUSED'))
    await says('PAUSED')
    act(() => obs.output('RESUMED'))
    await says('explaining')
    expect(obs.sent).toEqual(['StartRecord'])
  })
})

// Ryan, 1 Jan 2027: "Can you change to that scene automatically?"
describe('picks the Class scene itself', () => {
  async function startOn(scene) {
    obs.scene = scene
    open()
    await says('Wrong OBS scene: won’t record')
    await click('Start Session')
  }

  it('at Start Session, whatever its capitals and spaces, before OBS records', async () => {
    obs.scenes = ['Desktop', ' CLASS ']
    await startOn('Desktop')
    await says('explaining')
    expect(obs.switched).toEqual([' CLASS '])
    expect(obs.sent).toEqual(['StartRecord'])
    expect(marks()).toEqual(['1 explain'])
  })

  it('at a Record press', async () => {
    await startClass()
    await click('❚❚ Pause')
    await click('■ Stop')
    await waitFor(() => expect(obs.state).toBe('STOPPED'))
    act(() => obs.toScene('Desktop'))
    await act(async () => recorder.record())
    await says('explaining')
    expect(obs.switched).toEqual(['Class'])
  })

  it('never again while it records: the scene he picks stands, and pauses it', async () => {
    await startOn('Desktop')
    await says('explaining')
    act(() => obs.toScene('Desktop'))
    await says('Wrong OBS scene · not recording')
    await waitFor(() => expect(obs.state).toBe('PAUSED'))
    setSession({ currentTaskId: 2 })
    setSession({ teacherLive: TUTOR_LIVE })
    await act(async () => recorder.record())
    await says('Wrong OBS scene · not recording')
    page.unmount() // nor after a reload
    open()
    await says('Wrong OBS scene · not recording')
    expect(obs.switched).toEqual(['Class'])
    expect(obs.scene).toBe('Desktop')
    expect(obs.state).toBe('PAUSED')
  })

  it('asks nothing of OBS when it is on the Class scene already', async () => {
    await startClass()
    expect(obs.switched).toEqual([])
  })

  it('leaves the scene alone while OBS records something else', async () => {
    obs.state = 'STARTED'
    obs.scene = 'Desktop'
    open()
    await says('OBS is already recording: won’t record')
    await click('Start Session')
    await says('Not recording · OBS is already recording')
    expect(obs.switched).toEqual([])
  })

  it('when OBS refuses, warns as before', async () => {
    obs.cannot = ['SetCurrentProgramScene']
    await startOn('Desktop')
    await says('Not recording · pick “Class” in OBS')
    expect(obs.switched).toEqual(['Class'])
    expect(obs.sent).toEqual([])
  })

  it.each(['GetSceneList', 'SetCurrentProgramScene'])(
    'when OBS never answers %s, the class has started and it warns as before',
    async (request) => {
      obs.silent = [request]
      await startOn('Desktop')
      expect(button('End Session')).toBeInTheDocument()
      await waitFor(() => expect(status()).toHaveTextContent('pick “Class” in OBS'), {
        timeout: 4000,
      })
      expect(obs.sent).toEqual([])
    }
  )

  it('End Session while it looks for the scene never starts it', async () => {
    obs.silent = ['GetSceneList']
    await startOn('Desktop')
    await click('End Session')
    await waitFor(() => expect(recorder.starting).toBe(false), { timeout: 4000 })
    expect(obs.sent).toEqual([])
  })
})

it('changes nothing for a tutor who never linked OBS', async () => {
  localStorage.clear()
  open()
  expect(recorder).toBeNull()
  expect(screen.queryByRole('status', { name: 'Class recording' })).toBeNull()
  await click('Start Session')
  expect(button('End Session')).toBeInTheDocument()
  expect(obs.sockets).toEqual([])
})
