import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import StudentWorkspace from '../StudentWorkspace'

// jsdom has no real canvas 2D context (getContext returns null) — stub it so the
// component's `if (ctx) drawTurtleCommands(...)` guard actually runs in tests.
beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({}))
})

vi.mock('../../python/PythonEditor', () => ({
  default: ({ code }) => <div>python-editor:{code}</div>,
}))

const drawTurtleCommands = vi.fn()
vi.mock('../draw.js', async (importOriginal) => ({
  ...(await importOriginal()),
  drawTurtleCommands: (...args) => drawTurtleCommands(...args),
  sizeCanvasToDisplay: () => false,
}))

// The layout comes from the workspace's measured size, which jsdom never has: the tests pick
// it (side by side, or below on a phone, unless a test says otherwise).
const layoutState = vi.hoisted(() => ({ layout: null }))
vi.mock('../../../shared/resultPane/useWorkspaceLayout.js', () => ({
  useWorkspaceLayout: ({ isMobile }) => ({
    ref: () => {},
    layout: layoutState.layout ?? (isMobile ? 'below' : 'side'),
    inset: 0,
  }),
}))

function makeCs(overrides = {}) {
  return {
    code: 'turtle.forward(10)',
    running: false,
    pyodideStatus: 'ready',
    output: '',
    runStatus: null,
    checkPassed: false,
    checkAttempted: false,
    errorLine: null,
    inPersonalSandbox: false,
    turtleResult: null,
    handleRun: vi.fn(),
    handleStop: vi.fn(),
    handleCodeChange: vi.fn(),
    handleResetCode: vi.fn(),
    readSavedTaskCode: vi.fn(),
    ...overrides,
  }
}

describe('Turtle StudentWorkspace', () => {
  it('shows the big Draw button and starts a run on click', () => {
    const cs = makeCs()
    render(<StudentWorkspace task={{}} cs={cs} isMobile={false} />)
    fireEvent.click(screen.getByRole('button', { name: 'Draw' }))
    expect(cs.handleRun).toHaveBeenCalledTimes(1)
  })

  it('shows Stop and calls handleStop while running', () => {
    const cs = makeCs({ running: true })
    render(<StudentWorkspace task={{}} cs={cs} isMobile={false} />)
    fireEvent.click(screen.getByText('Stop'))
    expect(cs.handleStop).toHaveBeenCalledTimes(1)
  })

  it('draws the most recent turtle result onto the canvas', () => {
    const commands = [{ type: 'line', x1: 0, y1: 0, x2: 10, y2: 0, color: 'black' }]
    const cs = makeCs({ turtleResult: { state: {}, commands, calls: [] } })
    render(<StudentWorkspace task={{}} cs={cs} isMobile={false} />)
    expect(drawTurtleCommands).toHaveBeenCalledWith(
      expect.anything(),
      commands,
      expect.objectContaining({ background: '#ffffff' })
    )
  })

  it("passes the run's final background colour through to the renderer", () => {
    const cs = makeCs({
      turtleResult: { state: { background: '#000000' }, commands: [], calls: [] },
    })
    render(<StudentWorkspace task={{}} cs={cs} isMobile={false} />)
    expect(drawTurtleCommands).toHaveBeenCalledWith(
      expect.anything(),
      [],
      expect.objectContaining({ background: '#000000' })
    )
  })

  it('ignores its own turtleResult while forced-live, using the broadcast snapshot instead', () => {
    const ownCommands = [{ type: 'line', x1: 0, y1: 0, x2: 10, y2: 0, color: 'black' }]
    const broadcastCommands = [{ type: 'line', x1: 0, y1: 0, x2: 99, y2: 0, color: 'red' }]
    const cs = makeCs({ turtleResult: { state: {}, commands: ownCommands, calls: [] } })
    render(
      <StudentWorkspace
        task={{}}
        cs={cs}
        isMobile={false}
        isForcedTeacherLive
        displayCode="turtle.forward(5)"
        displayTurtleResult={{ state: { background: '#eee' }, commands: broadcastCommands }}
      />
    )
    expect(drawTurtleCommands).toHaveBeenCalledWith(
      expect.anything(),
      broadcastCommands,
      expect.objectContaining({ background: '#eee' })
    )
  })

  it('shows a blank canvas while forced-live if no broadcast turtle result has synced yet', () => {
    const commands = [{ type: 'line', x1: 0, y1: 0, x2: 10, y2: 0, color: 'black' }]
    const cs = makeCs({ turtleResult: { state: {}, commands, calls: [] } })
    render(
      <StudentWorkspace
        task={{}}
        cs={cs}
        isMobile={false}
        isForcedTeacherLive
        displayCode="turtle.forward(5)"
      />
    )
    expect(drawTurtleCommands).toHaveBeenCalledWith(
      expect.anything(),
      [],
      expect.objectContaining({ background: '#ffffff' })
    )
  })

  it('passes the turtle marker state, defaulting to the origin before any run', () => {
    render(<StudentWorkspace task={{}} cs={makeCs()} isMobile={false} />)
    expect(drawTurtleCommands).toHaveBeenLastCalledWith(
      expect.anything(),
      [],
      expect.objectContaining({
        turtle: expect.objectContaining({ x: 0, y: 0, heading: 0, visible: true }),
      })
    )
  })

  it("passes the run's final position, heading and visibility to the marker", () => {
    const cs = makeCs({
      turtleResult: { state: { x: 30, y: -10, heading: 90, visible: false }, commands: [] },
    })
    render(<StudentWorkspace task={{}} cs={cs} isMobile={false} />)
    expect(drawTurtleCommands).toHaveBeenLastCalledWith(
      expect.anything(),
      [],
      expect.objectContaining({
        turtle: expect.objectContaining({ x: 30, y: -10, heading: 90, visible: false }),
      })
    )
  })

  it('folds Output into the one-line console strip under the canvas and reopens it', () => {
    render(<StudentWorkspace task={{}} cs={makeCs()} isMobile={false} />)
    fireEvent.click(screen.getByRole('button', { name: /^Console/ }))
    expect(screen.getByRole('button', { name: 'Collapse Output' }).textContent).toBe('v')
    fireEvent.click(screen.getByRole('button', { name: 'Collapse Output' }))
    expect(screen.getByRole('button', { name: /^Console/ })).toBeTruthy()
  })

  it('redraws onto the new canvas when switching between the mobile and split layouts', () => {
    const commands = [{ type: 'line', x1: 0, y1: 0, x2: 10, y2: 0, color: 'black' }]
    const cs = makeCs({ turtleResult: { state: {}, commands, calls: [] } })
    const { container, rerender } = render(<StudentWorkspace task={{}} cs={cs} isMobile={false} />)
    const desktopCanvas = container.querySelector('canvas')
    drawTurtleCommands.mockClear()

    rerender(<StudentWorkspace task={{}} cs={cs} isMobile />)

    const mobileCanvas = container.querySelector('canvas')
    expect(mobileCanvas).not.toBe(desktopCanvas)
    expect(drawTurtleCommands).toHaveBeenCalledWith(expect.anything(), commands, expect.anything())
  })

  it('disables editing and code changes while viewing previous work', () => {
    const cs = makeCs({ readSavedTaskCode: vi.fn(() => ({ code: 'turtle.left(90)' })) })
    render(<StudentWorkspace task={{}} cs={cs} isMobile={false} isViewingPrev viewingTaskId="t1" />)
    expect(screen.getByText('python-editor:turtle.left(90)')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Draw' })).toBeNull()
  })
})

describe('Turtle StudentWorkspace result tabs on smaller screens (P6-12)', () => {
  afterEach(() => {
    layoutState.layout = null
  })

  const LINE = { type: 'line', x1: 0, y1: 0, x2: 10, y2: 0, color: 'black' }
  // Tabs come with the name tags; without them the calm screen keeps the picture and the strip.
  const TAGS_TASK = { id: 1, showVariables: {} }

  it('shows Picture, Tags and Console tabs beside the editor, opening on the Picture', () => {
    layoutState.layout = 'tabs'
    const onVisiblePanesChange = vi.fn()
    const { container } = render(
      <StudentWorkspace
        task={TAGS_TASK}
        cs={makeCs()}
        isMobile={false}
        onVisiblePanesChange={onVisiblePanesChange}
      />
    )
    expect(screen.getByRole('tab', { name: 'Picture' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Tags' })).toBeInTheDocument()
    expect(container.querySelector('canvas')).toBeVisible()
    expect(onVisiblePanesChange).toHaveBeenLastCalledWith(['code', 'canvas'])
    // The Console is its own tab, so there is no console strip.
    expect(screen.queryByRole('button', { name: /^Console/ })).toBeNull()

    fireEvent.click(screen.getByRole('tab', { name: 'Console' }))
    expect(screen.getByRole('tab', { name: 'Console' })).toHaveAttribute('aria-selected', 'true')
    expect(container.querySelector('canvas')).not.toBeVisible()
    // Hidden, not unmounted: the drawing keeps its canvas.
    expect(container.querySelector('canvas')).toBeInTheDocument()
    expect(onVisiblePanesChange).toHaveBeenLastCalledWith(['code', 'console'])
  })

  it('side by side, reports the Stage and the Console once it is open (Can see)', () => {
    layoutState.layout = 'side'
    const onVisiblePanesChange = vi.fn()
    render(
      <StudentWorkspace
        task={{ id: 1 }}
        cs={makeCs()}
        isMobile={false}
        onVisiblePanesChange={onVisiblePanesChange}
      />
    )
    expect(onVisiblePanesChange).toHaveBeenLastCalledWith(['code', 'canvas'])
    fireEvent.click(screen.getByRole('button', { name: /^Console/ }))
    expect(onVisiblePanesChange).toHaveBeenLastCalledWith(['code', 'canvas', 'console'])
  })

  it('opens predict mode on the Tags tab', () => {
    layoutState.layout = 'tabs'
    render(
      <StudentWorkspace
        task={{ id: 1, showVariables: { mode: 'predict', predict: ['size'] } }}
        cs={makeCs({ variablesPanel: null })}
        isMobile={false}
      />
    )
    expect(screen.getByRole('tab', { name: 'Tags' })).toHaveAttribute('aria-selected', 'true')
  })

  it('goes back to the Picture after a Run and badges the Console lines it printed', () => {
    layoutState.layout = 'tabs'
    const task = TAGS_TASK
    const cs = makeCs()
    const { rerender } = render(<StudentWorkspace task={task} cs={cs} isMobile={false} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Console' }))
    rerender(<StudentWorkspace task={task} cs={{ ...cs, running: true }} isMobile={false} />)
    rerender(
      <StudentWorkspace
        task={task}
        cs={{
          ...cs,
          running: false,
          output: 'one\ntwo\n',
          turtleResult: { state: {}, commands: [LINE], runId: 'r1' },
        }}
        isMobile={false}
      />
    )
    expect(screen.getByRole('tab', { name: 'Picture' })).toHaveAttribute('aria-selected', 'true')
    expect(
      screen.getByRole('tab', { name: 'Console, 2 new lines in the Console' })
    ).toBeInTheDocument()
  })

  it('stacks the editor above the tabs on a phone', () => {
    const { container } = render(<StudentWorkspace task={TAGS_TASK} cs={makeCs()} isMobile />)
    expect(container.querySelector('[data-layout="below"]')).toBeTruthy()
    expect(screen.getByRole('tablist', { name: 'Result panes' })).toBeInTheDocument()
  })
})

describe('Turtle StudentWorkspace map editor (course.studentMap, P6-16)', () => {
  const MAP = '#####\n#>.G#\n#####'
  const ownTask = { id: 3, course: { type: 'grid', vehicle: 'rover', map: MAP, studentMap: true } }

  it('opens the map editor and writes the map into the code', () => {
    const cs = makeCs({ code: 'import turtle\nturtle.forward(2)' })
    render(<StudentWorkspace task={ownTask} cs={cs} isMobile={false} />)
    fireEvent.click(screen.getByRole('button', { name: /More/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Map editor/ }))
    expect(screen.getByRole('dialog', { name: 'Map editor' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Use this map' }))
    expect(cs.handleCodeChange).toHaveBeenCalledWith(
      `import turtle\nturtle.course_map("""\n${MAP}\n""")\nturtle.forward(2)`
    )
    expect(screen.queryByRole('dialog', { name: 'Map editor' })).toBeNull()
  })

  it('has no map editor on a course without studentMap, or when read-only', () => {
    const { unmount } = render(
      <StudentWorkspace
        task={{ id: 4, course: { type: 'grid', map: MAP } }}
        cs={makeCs()}
        isMobile={false}
      />
    )
    expect(screen.queryByRole('button', { name: /Map editor/ })).toBeNull()
    unmount()
    render(
      <StudentWorkspace
        task={ownTask}
        cs={makeCs()}
        isMobile={false}
        isForcedTeacherLive
        displayCode=""
      />
    )
    expect(screen.queryByRole('button', { name: /Map editor/ })).toBeNull()
  })
})

describe('Turtle StudentWorkspace hosting a Code Arrange board (P6-15)', () => {
  afterEach(() => {
    layoutState.layout = null
  })

  it("puts the board in the editor's place, keeping the picture and the Run it is handed", () => {
    const cs = makeCs()
    const arrangeBoard = vi.fn(({ onRun }) => (
      <button type="button" onClick={onRun}>
        board-run
      </button>
    ))
    render(
      <StudentWorkspace task={{ id: 1 }} cs={cs} isMobile={false} arrangeBoard={arrangeBoard} />
    )
    expect(screen.queryByText(/python-editor:/)).not.toBeInTheDocument()
    expect(screen.queryByText('Reset Code')).not.toBeInTheDocument()
    expect(screen.getByRole('img')).toBeInTheDocument()
    fireEvent.click(screen.getByText('board-run'))
    expect(cs.handleRun).toHaveBeenCalledTimes(1)
  })

  it('shows the board inside the result tabs layout on smaller screens', () => {
    layoutState.layout = 'tabs'
    render(
      <StudentWorkspace
        task={{ id: 1, showVariables: {} }}
        cs={makeCs()}
        isMobile={false}
        arrangeBoard={() => <div>the-board</div>}
      />
    )
    expect(screen.getByText('the-board')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Picture' })).toBeInTheDocument()
  })

  it('leaves the remote Run to the board', () => {
    const cs = makeCs({ remoteRunToken: 'token-1', acknowledgeRemoteRun: vi.fn() })
    render(
      <StudentWorkspace
        task={{ id: 1 }}
        cs={cs}
        isMobile={false}
        arrangeBoard={() => <div>the-board</div>}
      />
    )
    // Neither run nor acknowledged here: the board's own trigger handles the token.
    expect(cs.handleRun).not.toHaveBeenCalled()
    expect(cs.acknowledgeRemoteRun).not.toHaveBeenCalled()
  })
})

describe('Turtle input()', () => {
  afterEach(() => {
    layoutState.layout = null
  })

  const typeAnswer = (cs) => {
    const box = screen.getByPlaceholderText('Type your input…')
    fireEvent.change(box, { target: { value: '5' } })
    expect(cs.handleInputChange).toHaveBeenCalledWith('5')
    fireEvent.submit(box.closest('form'))
    expect(cs.handleInputSubmit).toHaveBeenCalledWith('5')
  }
  const waiting = (inputPrompt) =>
    makeCs({
      running: true,
      inputPrompt,
      handleInputSubmit: vi.fn(),
      handleInputChange: vi.fn(),
    })

  it('opens the console with a typing box, even for a prompt that prints nothing', () => {
    const cs = waiting('')
    render(<StudentWorkspace task={{}} cs={cs} isMobile={false} />)
    typeAnswer(cs)
  })

  it('focuses the box once its tab shows', () => {
    // As a browser: focus() does nothing inside a hidden pane (jsdom would allow it).
    const focus = HTMLElement.prototype.focus
    const spy = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function () {
      if (!this.closest('[hidden]')) focus.call(this)
    })
    layoutState.layout = 'tabs'
    const task = { id: 1, showVariables: {} }
    const view = (cs) => <StudentWorkspace task={task} cs={cs} isMobile={false} />
    const { rerender } = render(view(makeCs()))
    rerender(view(waiting('Size? ')))
    expect(screen.getByPlaceholderText('Type your input…')).toHaveFocus()
    spy.mockRestore()
  })

  it('switches to the Console tab to ask', () => {
    layoutState.layout = 'tabs'
    render(
      <StudentWorkspace
        task={{ id: 1, showVariables: {} }}
        cs={waiting('Size? ')}
        isMobile={false}
      />
    )
    expect(screen.getByRole('tab', { name: /Console/ })).toHaveAttribute('aria-selected', 'true')
  })

  it("offers no typing box on the presenter's Go Live screen", () => {
    render(
      <StudentWorkspace
        task={{}}
        cs={waiting('Size? ')}
        isMobile={false}
        isForcedTeacherLive
        displayCode="input()"
      />
    )
    expect(screen.queryByPlaceholderText('Type your input…')).not.toBeInTheDocument()
  })
})

it('offers "Bring back my last code" under the code row', () => {
  const swap = vi.fn()
  render(<StudentWorkspace task={{}} cs={makeCs({ lastCode: { back: true, swap } })} />)
  fireEvent.click(screen.getByRole('button', { name: 'Undo, show today’s code' }))
  expect(swap).toHaveBeenCalledTimes(1)
})
