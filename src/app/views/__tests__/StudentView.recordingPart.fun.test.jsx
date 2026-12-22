import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import StudentView from '../StudentView'
import { runPython } from '../../../modules/python/pyodide'
import { useTaskRecording } from '../../components/RecordingPartPlayer'

// The Fun moment for solo recording parts (sketch OK'd by Ryan 21 Dec 2026): a child working
// alone opens a task and "▶ Watch this part of the lesson" is docked under the task card. They
// play it, it stops at the end of the part with "Watch again", and the next task shows its own
// part. Real StudentView (solo) → LessonTaskContent; only Firebase hooks, Pyodide and YouTube's
// player are mocked.

const mocks = vi.hoisted(() => ({ session: null, identity: null }))

vi.mock('../../../modules/python/pyodide', () => ({
  initPyodide: () => Promise.resolve(),
  isPyodideReady: () => true,
  runPython: vi.fn(() => Promise.resolve({ status: 'success' })),
  stopPython: vi.fn(),
  provideInput: vi.fn(),
  updateGpioInputs: vi.fn(),
  getStopCount: () => 0,
  isPythonRunning: () => false,
}))
vi.mock('../../../shared/lessonService', () => ({
  fetchLessonById: vi.fn(() => Promise.resolve(null)),
  findSoloCompanion: vi.fn(() => Promise.resolve(null)),
  applyLessonOverride: (lesson, overrideTasks) =>
    overrideTasks ? { ...lesson, tasks: overrideTasks } : lesson,
}))
vi.mock('../../../shared/useLessonStorageAssets', () => ({
  useLessonStorageAssets: () => ({
    storageAssets: [],
    folderAssets: [],
    loading: false,
    error: null,
    refresh: () => Promise.resolve(),
  }),
}))
vi.mock('../../../shared/useTypeAssets', () => ({
  useTypeAssets: () => ({
    typeStorageAssets: [],
    defaultSprites: [],
    defaultBackdrops: [],
    loading: false,
    error: null,
  }),
}))
vi.mock('../../hooks/usePeerHelp', async () => {
  const { peerHelpModuleMock } = await import('../../hooks/__tests__/peerHelpMock.js')
  return peerHelpModuleMock
})
vi.mock('../../hooks/useSession', () => ({ useSession: () => mocks.session }))
vi.mock('../../hooks/useIdentity', () => ({ useIdentity: () => mocks.identity }))

// YouTube's IFrame player: a clock the test moves, and the state events the real one sends.
class FakePlayer {
  static all = []
  constructor(host, options) {
    this.options = options
    this.time = options.playerVars.start ?? 0
    this.destroyed = false
    this.frame = document.createElement('iframe')
    host.replaceWith(this.frame)
    FakePlayer.all.push(this)
  }
  getCurrentTime = () => this.time
  seekTo = vi.fn((time) => {
    this.time = time
  })
  playVideo = vi.fn(() => this.send(1))
  pauseVideo = vi.fn(() => this.send(2))
  destroy = vi.fn(() => {
    this.destroyed = true
    this.frame.remove()
  })
  send(state) {
    this.options.events.onStateChange({ data: state })
  }
}
const onlyPlayer = () => {
  const alive = FakePlayer.all.filter((player) => !player.destroyed)
  expect(alive).toHaveLength(1)
  return alive[0]
}

const task = (id, title, extra) => ({
  id,
  title,
  explainer: `Do task ${id}.`,
  starterCode: 'print("hi")',
  ...extra,
})
const LESSON = {
  id: 'loops-solo',
  title: 'Loops',
  type: 'python',
  recordingUrl: 'https://youtu.be/aaaaaaaaaaa',
  tasks: [
    task(1, 'Count to five', { recordingPart: { start: '1:00', end: '1:42' } }),
    task(2, 'Times table', { recordingPart: { start: 200, end: 260 } }),
    task(3, 'Free build'),
  ],
}

function openSolo(lesson = LESSON) {
  mocks.identity = {
    identity: { anonymousId: 'student-1', displayName: 'Sam' },
    loaded: true,
    createIdentity: vi.fn(),
    updateTimestamp: vi.fn(),
    updateDisplayName: vi.fn(),
  }
  mocks.session = { session: null, loading: false, connected: true }
  render(
    <StudentView
      lessonId={lesson.id}
      lesson={lesson}
      forceSolo
      previewMode
      allowUnrestrictedTaskNavigation
    />
  )
  return userEvent.setup()
}

const HEADER = '▶ Watch this part of the lesson'
const tick = (ms) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))

describe('solo: each task plays its own part of the lesson', { timeout: 20000 }, () => {
  beforeEach(() => {
    localStorage.clear()
    FakePlayer.all = []
    window.YT = { Player: FakePlayer }
  })
  afterEach(() => {
    cleanup()
    delete window.YT
  })

  it('plays the part, stops at its end with Watch again, and the next task has its own', async () => {
    const user = openSolo()
    const card = await screen.findByRole('region', { name: HEADER })
    expect(within(card).getByText(HEADER)).toBeInTheDocument()
    expect(card).toHaveTextContent('This part is 0:42')
    expect(screen.queryByText('Class recording')).toBeNull()
    // Docked in the task column, after the task card.
    const taskCard = screen.getByTestId('task-instructions')
    expect(taskCard.compareDocumentPosition(card)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)

    await waitFor(() => onlyPlayer())
    const first = onlyPlayer()
    expect(first.options.playerVars).toMatchObject({ start: 60, end: 102 })
    expect(first.options.playerVars.autoplay).toBeFalsy()
    expect(first.playVideo).not.toHaveBeenCalled()

    // The child taps the video itself (YouTube's own frame).
    act(() => first.send(1))
    first.time = 80
    await waitFor(() => expect(card).toHaveTextContent('0:20 / 0:42'))
    expect(within(card).queryByRole('button', { name: /Watch again/ })).toBeNull()

    first.time = 102.1
    const again = await within(card).findByRole('button', { name: /Watch again/ })
    expect(first.pauseVideo).toHaveBeenCalled()
    expect(card).toHaveTextContent("That's the end of this part")

    await user.click(again)
    expect(first.seekTo).toHaveBeenLastCalledWith(60, true)
    expect(within(card).queryByRole('button', { name: /Watch again/ })).toBeNull()

    // The first play opened the big view: back to the task before moving on.
    await user.click(within(card).getByRole('button', { name: /Back to my task/ }))

    // Next task: the old video is gone and this task's part is ready, not playing.
    await user.click(screen.getByRole('button', { name: /^Next/ }))
    await waitFor(() => expect(first.destroyed).toBe(true))
    const nextCard = await screen.findByRole('region', { name: HEADER })
    expect(nextCard).toHaveTextContent('This part is 1:00')
    await waitFor(() =>
      expect(onlyPlayer().options.playerVars).toMatchObject({ start: 200, end: 260 })
    )
    expect(onlyPlayer().playVideo).not.toHaveBeenCalled()
  })

  it('opens big on the first play of each part, once, without reloading the video', async () => {
    const user = openSolo()
    let card = await screen.findByRole('region', { name: HEADER })
    const isBig = () => card.classList.contains('recording-part--big')
    await waitFor(() => onlyPlayer())
    const first = onlyPlayer()
    expect(isBig()).toBe(false)

    // A tap on YouTube's own play button in the docked frame.
    act(() => first.send(3))
    act(() => first.send(1))
    expect(isBig()).toBe(true)
    expect(onlyPlayer()).toBe(first)
    expect(first.playVideo).not.toHaveBeenCalled()
    expect(first.pauseVideo).not.toHaveBeenCalled()

    await user.click(within(card).getByRole('button', { name: /Back to my task/ }))
    expect(isBig()).toBe(false)
    expect(onlyPlayer()).toBe(first)
    act(() => first.send(2))
    await user.click(within(card).getByRole('button', { name: 'Play video' }))
    expect(isBig()).toBe(false)

    // The next task's part is a first play again; going back to a watched one is not.
    await user.click(screen.getByRole('button', { name: /^Next/ }))
    await waitFor(() => expect(onlyPlayer().options.playerVars.start).toBe(200))
    card = screen.getByRole('region', { name: HEADER })
    expect(isBig()).toBe(false)
    act(() => onlyPlayer().send(1))
    expect(isBig()).toBe(true)
    await user.click(within(card).getByRole('button', { name: /Back to my task/ }))
    await user.click(screen.getByRole('button', { name: /Prev/ }))
    await waitFor(() => expect(onlyPlayer().options.playerVars.start).toBe(60))
    card = screen.getByRole('region', { name: HEADER })
    act(() => onlyPlayer().send(1))
    expect(isBig()).toBe(false)
  })

  it('still opens big next time when the first play was refused (iPad)', async () => {
    const user = openSolo()
    const card = await screen.findByRole('region', { name: HEADER })
    await waitFor(() => onlyPlayer())
    act(() => onlyPlayer().send(3))
    act(() => onlyPlayer().send(-1))
    await user.click(within(card).getByRole('button', { name: /Back to my task/ }))
    act(() => onlyPlayer().send(1))
    expect(card).toHaveClass('recording-part--big')
  })

  it('shows no player on a task with no part, in a lesson that has parts', async () => {
    const user = openSolo()
    await screen.findByRole('region', { name: HEADER })
    await user.click(screen.getByRole('button', { name: /^Next/ }))
    await user.click(screen.getByRole('button', { name: /^Next/ }))
    await waitFor(() => expect(screen.queryByRole('region', { name: HEADER })).toBeNull())
    expect(screen.queryByText('Class recording')).toBeNull()
    expect(FakePlayer.all.every((player) => player.destroyed)).toBe(true)
  })

  it('keeps the floating Class recording player for a lesson with no parts', async () => {
    openSolo({ ...LESSON, tasks: [task(1, 'Count to five'), task(2, 'Times table')] })
    expect(await screen.findByText('Class recording')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: HEADER })).toBeNull()
  })

  it('carries on from the same place when the task column is folded and opened again', async () => {
    const user = openSolo()
    await screen.findByRole('region', { name: HEADER })
    await waitFor(() => onlyPlayer())
    const first = onlyPlayer()
    act(() => first.send(1))
    first.time = 75.4
    await tick(300)
    await user.click(screen.getByRole('button', { name: 'Collapse Explainer' }))
    expect(first.destroyed).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Show Explainer' }))
    await waitFor(() => expect(onlyPlayer().options.playerVars.start).toBe(75))
  })

  it('says so when YouTube cannot load, and Try again brings the video', async () => {
    delete window.YT
    const user = openSolo()
    await screen.findByRole('region', { name: HEADER })
    const script = await waitFor(() => {
      const found = document.querySelector('script[src*="youtube.com/iframe_api"]')
      expect(found).not.toBeNull()
      return found
    })
    act(() => script.onerror())
    expect(await screen.findByText("The video can't load right now.")).toBeInTheDocument()
    window.YT = { Player: FakePlayer }
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => onlyPlayer())
    expect(screen.queryByText("The video can't load right now.")).toBeNull()
  })

  it('goes back to a tap on the video when the first play is refused (iPad)', async () => {
    openSolo()
    const card = await screen.findByRole('region', { name: HEADER })
    await waitFor(() => onlyPlayer())
    act(() => onlyPlayer().send(3))
    expect(card).toHaveTextContent('0:00 / 0:42')
    act(() => onlyPlayer().send(-1))
    expect(card).toHaveTextContent('This part is 0:42')
  })

  it('hides to a small tab, pausing the video, and comes back', async () => {
    const user = openSolo()
    const card = await screen.findByRole('region', { name: HEADER })
    await waitFor(() => onlyPlayer())
    act(() => onlyPlayer().send(1))
    await user.click(screen.getByRole('button', { name: 'Hide video' }))
    expect(onlyPlayer().pauseVideo).toHaveBeenCalled()
    expect(card).not.toBeVisible()
    await user.click(screen.getByRole('button', { name: '▶ Watch this part · 0:42' }))
    expect(card).toBeVisible()
  })

  it('puts nothing over the YouTube player: its own controls, and the end card in its place', async () => {
    openSolo()
    const card = await screen.findByRole('region', { name: HEADER })
    await waitFor(() => onlyPlayer())
    const player = onlyPlayer()
    expect(player.options.playerVars).not.toHaveProperty('controls')
    expect(player.options.playerVars).not.toHaveProperty('disablekb')
    const video = card.querySelector('.recording-part-video')
    const frame = card.querySelector('.recording-part-frame')
    for (const state of [null, 1, 2]) {
      if (state) act(() => player.send(state))
      expect([...video.children]).toEqual([frame])
    }
    act(() => player.send(0))
    expect(frame).not.toBeVisible()
    expect(within(card).getByRole('button', { name: /Watch again/ })).toBeVisible()
  })

  it('keeps the part limits when the child seeks with the video paused', async () => {
    openSolo()
    const card = await screen.findByRole('region', { name: HEADER })
    await waitFor(() => onlyPlayer())
    const player = onlyPlayer()
    act(() => player.send(1))
    act(() => player.send(2))
    player.time = 10
    await waitFor(() => expect(player.seekTo).toHaveBeenLastCalledWith(60, true))
    player.time = 500
    expect(await within(card).findByRole('button', { name: /Watch again/ })).toBeInTheDocument()
  })

  it('keeps the place when the player comes and goes twice without being played', async () => {
    const user = openSolo()
    await screen.findByRole('region', { name: HEADER })
    await waitFor(() => onlyPlayer())
    act(() => onlyPlayer().send(1))
    onlyPlayer().time = 75.4
    await tick(300)
    for (let i = 0; i < 2; i++) {
      await user.click(screen.getByRole('button', { name: 'Collapse Explainer' }))
      await user.click(screen.getByRole('button', { name: 'Show Explainer' }))
      await waitFor(() => expect(onlyPlayer().options.playerVars.start).toBe(75))
    }
  })
})

// Two parts (sketch OK'd by Ryan 22 Dec 2026): the intro stops at `pause` and it is the child's
// go; "how it's done" is offered quietly, turns big when their code passes, then a finished card.
const TWO_PART = {
  ...LESSON,
  tasks: [
    task(1, 'Count to five', {
      recordingPart: { start: '1:00', pause: '1:40', end: '2:30' },
      check: { type: 'code', operator: 'contains', value: 'hi' },
    }),
    task(2, 'Times table', { recordingPart: { start: 200, pause: 230, end: 260 } }),
  ],
}

describe('solo: watch, have a go, then see how it is done', { timeout: 20000 }, () => {
  beforeEach(() => {
    localStorage.clear()
    FakePlayer.all = []
    window.YT = { Player: FakePlayer }
  })
  afterEach(() => {
    cleanup()
    delete window.YT
  })

  async function open() {
    const user = openSolo(TWO_PART)
    const card = await screen.findByRole('region', { name: HEADER })
    await waitFor(() => onlyPlayer())
    const button = (name) => within(card).getByRole('button', { name })
    return { user, card, button }
  }
  const isBig = (card) => card.classList.contains('recording-part--big')
  const playTo = (time) => {
    act(() => onlyPlayer().send(1))
    onlyPlayer().time = time
  }

  it('stops the intro at the pause point, then plays the ending big and finishes', async () => {
    const { user, card, button } = await open()
    await user.click(button('▶ Start the video · 0:40'))
    expect(onlyPlayer().playVideo).toHaveBeenCalled()
    expect(isBig(card)).toBe(true)
    onlyPlayer().time = 100.1
    await within(card).findByText('Your turn!')
    expect(onlyPlayer().pauseVideo).toHaveBeenCalled()
    expect(card.querySelector('.recording-part-frame')).not.toBeVisible()

    await user.click(button('Start my go'))
    expect(isBig(card)).toBe(false)
    expect(card).toHaveTextContent('Your turn! Have a go.')
    expect(button('▶ Watch how it’s done · 0:50')).toHaveClass('recording-part-quiet')
    expect(button('↺ Watch the start again')).toBeInTheDocument()

    await user.click(button('▶ Watch how it’s done · 0:50'))
    expect(isBig(card)).toBe(true)
    expect(onlyPlayer().seekTo).toHaveBeenLastCalledWith(100, true)
    onlyPlayer().time = 120
    await waitFor(() => expect(card).toHaveTextContent('0:20 / 0:50'))
    onlyPlayer().time = 150.1
    await within(card).findByText('That part is finished!')
    expect(button('↺ Watch how it’s done again')).toBeInTheDocument()
    expect(button('↺ Watch the start again')).toBeInTheDocument()

    await user.click(button('Next task →'))
    await waitFor(() => expect(onlyPlayer().options.playerVars.start).toBe(200))
    // Back again: still finished, not the intro from the top.
    await user.click(screen.getByRole('button', { name: /Prev/ }))
    expect(await screen.findByText('That part is finished!')).toBeInTheDocument()
  })

  it('turns the ending big and orange when the code passes', async () => {
    const { user, card, button } = await open()
    playTo(105) // Dragged past the pause point: the child's go, the same as reaching it.
    await within(card).findByText('Your turn!')
    await user.click(button('Start my go'))
    await user.click(screen.getByRole('button', { name: 'Run' }))
    await within(card).findByText('Your code works! 🎉')
    expect(button('▶ Watch how it’s done · 0:50')).toHaveClass('recording-part-primary')
    expect(screen.getByRole('button', { name: /^Next/ })).toBeEnabled()
  })

  it('offers the ending under the player when the code passes before the intro ends', async () => {
    const { user, card, button } = await open()
    playTo(70)
    await user.click(button(/Back to my task/))
    await user.click(screen.getByRole('button', { name: 'Run' }))
    await user.click(await within(card).findByRole('button', { name: /Watch how it’s done/ }))
    expect(onlyPlayer().seekTo).toHaveBeenLastCalledWith(100, true)
    expect(isBig(card)).toBe(true)
  })

  it('asks for a tap on the video when our button cannot start it (iPad)', async () => {
    const { user, card, button } = await open()
    onlyPlayer().playVideo.mockImplementation(() => {})
    await user.click(button('▶ Start the video · 0:40'))
    expect(card).toHaveTextContent('tap ▶ on the video')
    expect(isBig(card)).toBe(false)
  })

  it('does not praise a run with no check: it may well have errored', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: /^Next/ }))
    await waitFor(() => expect(onlyPlayer().options.playerVars.start).toBe(200))
    vi.mocked(runPython).mockResolvedValueOnce({ status: 'error' })
    await user.click(screen.getByRole('button', { name: 'Run' }))
    const next = screen.getByRole('region', { name: HEADER })
    act(() => onlyPlayer().send(1))
    onlyPlayer().time = 235
    await within(next).findByRole('button', { name: /Watch the start again/ })
    expect(next).not.toHaveTextContent(/Nice|works|🎉/)
  })

  it('offers the ending big straight away where nothing can be run (an information slide)', async () => {
    const slide = task(1, 'Read this', {
      taskType: 'information',
      recordingPart: { start: 10, pause: 20, end: 40 },
    })
    const user = openSolo({ ...LESSON, tasks: [slide] })
    const card = await screen.findByRole('region', { name: HEADER })
    await waitFor(() => onlyPlayer())
    act(() => onlyPlayer().send(1))
    onlyPlayer().time = 25
    await within(card).findByText('Your turn!')
    await user.click(within(card).getByRole('button', { name: 'Start my go' }))
    expect(within(card).getByRole('button', { name: /Watch how it’s done/ })).toHaveClass(
      'recording-part-primary'
    )
    expect(card).not.toHaveTextContent(/Nice|works|🎉/)
  })
})

// Turning a tablet round moves the player elsewhere in the tree, remounting it in one commit.
function Turned({ upright }) {
  const player = useTaskRecording({
    task: TWO_PART.tasks[0],
    recordingUrl: TWO_PART.recordingUrl,
    cs: {},
  })
  return upright ? <section>{player}</section> : <div>{player}</div>
}

describe('solo: the video when the tablet is turned round', () => {
  beforeEach(() => {
    FakePlayer.all = []
    window.YT = { Player: FakePlayer }
  })
  afterEach(() => {
    cleanup()
    delete window.YT
  })

  it('stays big and goes on playing the same part', async () => {
    const view = render(<Turned />)
    await waitFor(() => onlyPlayer())
    act(() => onlyPlayer().send(1))
    onlyPlayer().time = 105
    await screen.findByText('Your turn!')
    act(() => screen.getByRole('button', { name: 'Start my go' }).click())
    act(() => screen.getByRole('button', { name: /Watch how it’s done/ }).click())
    onlyPlayer().time = 120
    await tick(300)

    view.rerender(<Turned upright />)
    const card = screen.getByRole('region', { name: HEADER })
    expect(card).toHaveClass('recording-part--big')
    await waitFor(() => expect(onlyPlayer().options.playerVars).toMatchObject({ start: 120 }))
    act(() => onlyPlayer().options.events.onReady({ target: onlyPlayer() }))
    expect(onlyPlayer().playVideo).toHaveBeenCalled()
    expect(card.querySelector('.recording-part-frame')).toBeVisible()
  })
})
