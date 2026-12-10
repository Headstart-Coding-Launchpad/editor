import React from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import StudentModal from '../StudentModal'
import ElectronicsStudentWorkspace from '../../../modules/electronics/StudentWorkspace'
import { prepareClassroomLesson } from '../../studentTaskContent'
import { teacherHighlightsFor } from '../../../shared/teacherHighlightsEditor'
import { encodeFileKey } from '../../../shared/fileKeys'
import {
  DEFAULT_CIRCUIT,
  getMicrocontrollerCode,
  makeComponent,
  serializeCircuit,
} from '../../../modules/electronics/circuit'

// Fun moment (Electronics parity step 1, sketch OK'd by Ryan 10 Dec 2026): Sam blinks an LED
// from a Pico. On the MicroPython tab the author's `#>` line reads as a 💡 hint under
// `led = Pin(15, Pin.OUT)`, never as raw text. The tutor opens Sam's card, goes to the
// MicroPython tab, drags across that line and sends a 💡: Sam sees it on that line of his own
// editor and taps Got it. On the Breadboard tab the tutor has no code bar to use.
// CodeMirror is replaced by a spy that keeps the last props of each editor; the real
// PythonEditor, ElectronicsWorkspace and both workspaces sit between it and the screens.

const editors = vi.hoisted(() => ({ last: null }))
vi.mock('../../../shared/CodeEditor', () => ({
  CodeEditor: React.forwardRef(function MockCodeEditor(props, _ref) {
    editors.last = props
    return <textarea data-testid="code-editor" value={props.value ?? ''} readOnly />
  }),
}))
vi.mock('../../../shared/firebase', () => ({ db: {}, auth: {}, firestore: {} }))
vi.mock('../../../shared/markdown', () => ({
  MarkdownRenderer: ({ content }) => <div>{content}</div>,
}))
vi.mock('../../../shared/TopicLibraryView', () => ({ TopicLibraryDialog: () => null }))
// The composed-lesson case below shows a Turtle task too (no canvas in jsdom).
vi.mock('../../../modules/turtle/draw.js', async (importOriginal) => ({
  ...(await importOriginal()),
  drawTurtleCommands: () => {},
  sizeCanvasToDisplay: () => false,
}))
vi.mock('../../../shared/resultPane/useWorkspaceLayout.js', () => ({
  useWorkspaceLayout: () => ({ ref: () => {}, layout: 'side', inset: 0 }),
}))

beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = vi.fn(() => null)
})

const HINT = 'Pin 15 is where the LED wire goes'
const AUTHORED = [
  'from machine import Pin',
  'import time',
  '',
  `#> ${HINT}`,
  'led = Pin(15, Pin.OUT)',
  'while True:',
  '    led.value(1)',
  '    time.sleep(0.5)',
].join('\n')
const SHOWN = AUTHORED.replace(`#> ${HINT}\n`, '')
const LED_LINE = 'led = Pin(15, Pin.OUT)'

function boardWith(code) {
  const pico = makeComponent('microcontroller', 1, { row: 2, col: 2 })
  return { ...DEFAULT_CIRCUIT, components: [{ ...pico, props: { ...pico.props, code } }] }
}

// The lesson as the classroom loads it (the hint markers stripped, as for every module).
function blinkLesson() {
  const authored = {
    id: 'lesson-1',
    type: 'electronics',
    tasks: [
      {
        id: 1,
        title: 'Blink the LED',
        microcontroller: { enabled: true, boardType: 'pico', starterCode: '' },
        starterCircuit: boardWith(AUTHORED),
        codeStages: [{ label: 'Starter', role: 'starter', circuit: boardWith(AUTHORED) }],
      },
    ],
  }
  return prepareClassroomLesson(authored)
}

function tutorCard(lesson) {
  return {
    student: {
      anonymousId: 'sam',
      displayName: 'Sam',
      online: true,
      checkPassed: false,
      currentCode: serializeCircuit(boardWith(SHOWN)),
      currentOutput: '',
      lastRunStatus: null,
      currentFiles: null,
      currentAnswer: null,
      currentActivity: null,
      currentActiveFile: null,
      currentSelection: null,
    },
    lesson,
    session: { state: 'active', currentTaskId: 1 },
    isLive: true,
    onAddHighlight: vi.fn(),
    onRemoveHighlight: vi.fn(),
    onClose: vi.fn(),
    onRemoteReset: vi.fn(),
  }
}

function childCs(code, teacherHighlights = []) {
  return {
    code,
    output: '',
    runStatus: null,
    running: false,
    checkPassed: false,
    handleCodeChange: vi.fn(),
    handleRun: vi.fn(),
    handleStop: vi.fn(),
    handleSubmit: vi.fn(),
    handleResetCode: vi.fn(),
    readSavedTaskCode: vi.fn(() => null),
    publishOutputCollapsed: vi.fn(),
    teacherHighlights,
    dismissHighlight: vi.fn(),
  }
}

function renderChild(lesson, cs, props = {}) {
  return render(
    <ElectronicsStudentWorkspace
      lesson={lesson}
      task={lesson.tasks[0]}
      cs={cs}
      viewingTaskId={null}
      isViewingPrev={false}
      isForcedTeacherLive={false}
      isTeacherEditing={false}
      {...props}
    />
  )
}

describe('Electronics MicroPython: line hints and tutor highlights, as on Python', () => {
  it("shows the author's #> line as a 💡 hint on Sam's MicroPython, never as raw text", () => {
    const lesson = blinkLesson()
    const task = lesson.tasks[0]
    // Sam starts from the starter board, markers gone.
    const starter = task.codeStages[0].circuit
    expect(getMicrocontrollerCode(starter)).toBe(SHOWN)
    expect(JSON.stringify(task)).not.toContain('#>')

    renderChild(lesson, childCs(serializeCircuit(starter)))
    fireEvent.click(screen.getByRole('button', { name: 'MicroPython' }))
    expect(editors.last.value).toBe(SHOWN)
    expect(editors.last.value).not.toContain('#>')
    // One set per place the starter board is kept (its starter stage, starterCircuit); the
    // editor shows the one that fits.
    const hint = { line: SHOWN.split('\n').indexOf(LED_LINE) + 1, text: HINT, target: LED_LINE }
    expect(editors.last.lineHints.length).toBeGreaterThan(0)
    for (const set of editors.last.lineHints) expect(set).toEqual([hint])
  })

  it('lets the tutor highlight a line on the MicroPython tab, and Sam sees it there', () => {
    const lesson = blinkLesson()
    const props = tutorCard(lesson)
    const { unmount } = render(<StudentModal {...props} />)

    // Breadboard first: no code bar for the tutor.
    expect(screen.queryByTestId('highlight-composer')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'MicroPython' }))
    expect(screen.getByTestId('highlight-composer')).toBeInTheDocument()
    // The tutor's mirror shows Sam's MicroPython with the same 💡 hint.
    expect(editors.last.value).toBe(SHOWN)
    expect(editors.last.lineHints).toContainEqual([expect.objectContaining({ text: HINT })])

    // The tutor drags across the LED line and sends a 💡.
    const from = SHOWN.indexOf(LED_LINE)
    const to = from + LED_LINE.length
    act(() => editors.last.onSelectionChange({ from, to }, { user: true }))
    fireEvent.click(screen.getByRole('button', { name: 'Give an idea' }))
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(props.onAddHighlight).toHaveBeenCalledWith(
      'sam',
      expect.objectContaining({ file: '', from, to, emoji: '💡' })
    )
    unmount()

    // What pushTeacherHighlight stores, read back the way Sam's useStudentCodeState does.
    const sent = props.onAddHighlight.mock.calls[0][1]
    const stored = { h1: { ...sent, file: encodeFileKey(sent.file), note: sent.note || null } }
    const cs = childCs(props.student.currentCode, teacherHighlightsFor(stored, ''))
    renderChild(lesson, cs)
    fireEvent.click(screen.getByRole('button', { name: 'MicroPython' }))
    expect(editors.last.value).toBe(SHOWN)
    expect(editors.last.teacherHighlights).toEqual([
      expect.objectContaining({ id: 'h1', from, to, emoji: '💡' }),
    ])
    // Got it on Sam's side removes it, the same call as on Python.
    editors.last.onHighlightDismiss('h1')
    expect(cs.dismissHighlight).toHaveBeenCalledWith('h1')
  })

  it('gives the tutor the code bar back when Sam moves from the Breadboard tab to a Turtle task', () => {
    // A composed lesson: Electronics then Turtle. The tutor watches Sam on the Breadboard tab
    // (no code bar), then Sam advances to the Turtle task, where the bar shows as on main.
    const electronicsTask = { ...blinkLesson().tasks[0], moduleType: 'electronics' }
    const turtleTask = { id: 2, title: 'Draw a square', moduleType: 'turtle' }
    const lesson = { id: 'lesson-1', type: 'composed', tasks: [electronicsTask, turtleTask] }
    const props = tutorCard(lesson)
    const { rerender } = render(<StudentModal {...props} />)
    expect(screen.getByRole('button', { name: 'MicroPython' })).toBeInTheDocument()
    expect(screen.queryByTestId('highlight-composer')).not.toBeInTheDocument()

    rerender(
      <StudentModal
        {...props}
        student={{ ...props.student, currentCode: 'import turtle\nt = turtle.Turtle()\n' }}
        session={{ state: 'active', currentTaskId: 2 }}
      />
    )
    expect(screen.queryByRole('button', { name: 'MicroPython' })).not.toBeInTheDocument()
    expect(screen.getByTestId('highlight-composer')).toBeInTheDocument()
  })

  it('hides the highlights and hints from Sam while the tutor broadcasts or edits', () => {
    const lesson = blinkLesson()
    const cs = childCs(serializeCircuit(boardWith(SHOWN)), [
      { id: 'h1', from: 0, to: 4, emoji: '💡', note: null },
    ])
    renderChild(lesson, cs, {
      isForcedTeacherLive: true,
      displayCode: serializeCircuit(boardWith(SHOWN)),
    })
    fireEvent.click(screen.getByRole('button', { name: 'MicroPython' }))
    expect(editors.last.teacherHighlights ?? []).toEqual([])
    expect(editors.last.lineHints ?? null).toBeNull()
  })
})
