import React from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import StudentWorkspace from '../StudentWorkspace.jsx'
import TeacherLiveView from '../TeacherLiveView.jsx'
import StudentModal from '../../../app/components/StudentModal'
import { prepareClassroomLesson } from '../../../app/studentTaskContent'
import { chooseLockedLines, getTaskLockSets } from '../../../shared/lockedLines'
import { DEFAULT_CIRCUIT, makeComponent, serializeCircuit } from '../circuit.js'

// Fun moment (Electronics parity with Python for the Mini Electronics trial, row 1688, Ryan's
// "Yes to all" 21 Dec 2026): in Lesson 3 Sam adds the safety key under last week's countdown.
// On the MicroPython tab the "What to change" box shows the four lines to type, placed after
// `green.on()`. The pin set-up lines at the top are locked, so a slip can't break them. He
// misspells `engine`, presses Run, and instead of a bare NameError he is asked "Want some help
// with this?" and gets it in plain words. His tutor sees the same locked lines and the same
// copy text, and can change that text for him, as on Python.
// CodeMirror is replaced by a spy that keeps the last props of each editor; the real
// PythonEditor, ElectronicsWorkspace, OutputPanel and both workspaces sit between it and the
// screens.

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
vi.mock('../../../shared/resultPane/useWorkspaceLayout.js', () => ({
  useWorkspaceLayout: () => ({ ref: () => {}, layout: 'side', inset: 0 }),
}))

const SETUP = [
  'from machine import Pin',
  'from utime import sleep_ms',
  '',
  'green = Pin("GP2", Pin.OUT)',
  'key = Pin("GP4", Pin.IN, Pin.PULL_DOWN)',
  'engine = Pin("GP5", Pin.OUT)',
  '',
  'green.on()',
]
const PIN_LINES = SETUP.filter((line) => line.includes('= Pin('))
// The author's starter: each pin line under a #@lock marker.
const AUTHORED = SETUP.flatMap((line) => (PIN_LINES.includes(line) ? ['#@lock', line] : [line]))
  .join('\n')
  .concat('\n')
const SHOWN = SETUP.join('\n').concat('\n')
const COPY = ['if key.value() == 1:', '    engine.on()', 'else:', '    print("Safety is on")'].join(
  '\n'
)

function boardWith(code) {
  const pico = makeComponent('microcontroller', 1, { row: 4, col: 2 })
  const engine = { ...makeComponent('motor', 1, { row: 13, col: 20 }), id: 'engine' }
  return {
    ...DEFAULT_CIRCUIT,
    components: [{ ...pico, props: { ...pico.props, code } }, engine],
  }
}

// The lesson as the classroom loads it (markers stripped, lock sets kept), as for every module.
function safetyKeyLesson() {
  return prepareClassroomLesson({
    id: 'mini-electronics-3',
    type: 'electronics',
    tasks: [
      {
        id: 1,
        title: 'The Safety Key',
        microcontroller: { enabled: true, boardType: 'pico', starterCode: '' },
        starterCircuit: boardWith(AUTHORED),
        codeStages: [{ label: 'Starter', role: 'starter', circuit: boardWith(AUTHORED) }],
        copyCode: COPY,
        copyAfter: 'green.on()',
      },
    ],
  })
}

function makeCs(code, extra = {}) {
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
    teacherHighlights: [],
    dismissHighlight: vi.fn(),
    ...extra,
  }
}

function renderChild(lesson, cs, props = {}) {
  return render(
    <StudentWorkspace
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

const starterBoard = (lesson) => serializeCircuit(lesson.tasks[0].codeStages[0].circuit)
const lockedPinLines = () =>
  PIN_LINES.map((line) => SHOWN.split('\n').indexOf(line) + 1).sort((a, b) => a - b)
const openMicroPython = () => fireEvent.click(screen.getByRole('button', { name: 'MicroPython' }))

describe('Electronics MicroPython: locked lines, the What to change box and error help', () => {
  it("locks the author's #@lock pin lines on Sam's MicroPython tab, markers never shown", () => {
    const lesson = safetyKeyLesson()
    renderChild(lesson, makeCs(starterBoard(lesson)))
    openMicroPython()
    expect(editors.last.value).toBe(SHOWN)
    expect(editors.last.value).not.toContain('#@lock')
    expect(chooseLockedLines(editors.last.value, editors.last.lockedLines)).toEqual(
      lockedPinLines()
    )
  })

  it('shows the lines to type in the What to change box, placed after green.on()', () => {
    const lesson = safetyKeyLesson()
    renderChild(lesson, makeCs(starterBoard(lesson)))
    // The box is with the code it changes, not over the board.
    expect(screen.queryByRole('region', { name: 'What to change' })).toBeNull()
    openMicroPython()
    const box = screen.getByRole('region', { name: 'What to change' })
    expect(box).toHaveTextContent('engine.on()')
    expect(box).toHaveTextContent('green.on()')
    // One tap folds it to a line, so the editor gets the room back.
    fireEvent.click(within(box).getByRole('button', { name: /What to change/ }))
    expect(screen.getByRole('button', { name: /Show what to change/ })).toBeInTheDocument()
  })

  it('folds the box to one line by itself the first time the check passes', () => {
    const lesson = safetyKeyLesson()
    const cs = makeCs(starterBoard(lesson))
    const { rerender } = renderChild(lesson, cs)
    openMicroPython()
    expect(screen.getByRole('region', { name: 'What to change' })).toHaveTextContent('engine.on()')
    rerender(
      <StudentWorkspace
        lesson={lesson}
        task={lesson.tasks[0]}
        cs={{ ...cs, checkPassed: true }}
        viewingTaskId={null}
        isViewingPrev={false}
        isForcedTeacherLive={false}
        isTeacherEditing={false}
      />
    )
    expect(screen.getByRole('button', { name: /Show what to change/ })).toBeInTheDocument()
  })

  it('keeps a tall box from pushing the editor out of view (it scrolls inside a cap)', () => {
    const lesson = safetyKeyLesson()
    renderChild(lesson, makeCs(starterBoard(lesson)))
    openMicroPython()
    const box = screen.getByRole('region', { name: 'What to change' })
    const cap = box.parentElement
    expect(cap.style.maxHeight).toBe('45%')
    expect(cap.style.overflowY).toBe('auto')
    expect(cap.style.flexShrink).toBe('0')
    expect(cap.parentElement.style.gap).toBe('8px')
    expect(cap.parentElement).toContainElement(screen.getByTestId('code-editor'))
  })

  it('opens the box again on the next task, even when its lines are the same', () => {
    const lesson = safetyKeyLesson()
    const cs = makeCs(starterBoard(lesson))
    const { rerender } = renderChild(lesson, cs)
    openMicroPython()
    const box = screen.getByRole('region', { name: 'What to change' })
    fireEvent.click(within(box).getByRole('button', { name: /What to change/ }))
    expect(screen.getByRole('button', { name: /Show what to change/ })).toBeInTheDocument()
    const nextTask = { ...lesson.tasks[0], id: 2, title: 'The Safety Key again' }
    rerender(
      <StudentWorkspace
        lesson={{ ...lesson, tasks: [lesson.tasks[0], nextTask] }}
        task={nextTask}
        cs={cs}
        viewingTaskId={null}
        isViewingPrev={false}
        isForcedTeacherLive={false}
        isTeacherEditing={false}
      />
    )
    expect(screen.queryByRole('button', { name: /Show what to change/ })).toBeNull()
    expect(screen.getByRole('region', { name: 'What to change' })).toHaveTextContent('engine.on()')
  })

  it('asks "Want some help with this?" after a crash, and explains the NameError in plain words', async () => {
    const lesson = safetyKeyLesson()
    const crashed = makeCs(starterBoard(lesson), {
      output: "Line 9: NameError: name 'engin' is not defined",
      runStatus: 'error',
    })
    renderChild(lesson, crashed)
    openMicroPython()
    const output = screen.getByTestId('output-panel')
    // The output types itself out first, then "Want some help with this?" comes.
    fireEvent.click(
      await within(output).findByRole('button', { name: 'Yes, help me' }, { timeout: 5000 })
    )
    const help = within(output).getByRole('note', { name: 'What went wrong' })
    expect(help).toHaveTextContent("Python doesn't know the name engin")
    expect(help).toHaveTextContent('line 9')
  })

  it('gives no error help on a read-only view (an earlier task, a broadcast)', () => {
    const lesson = safetyKeyLesson()
    const code = starterBoard(lesson)
    renderChild(lesson, makeCs(code), {
      isForcedTeacherLive: true,
      displayCode: code,
      displayOutput: "Line 9: NameError: name 'engin' is not defined",
      displayRunStatus: 'error',
    })
    expect(screen.queryByRole('button', { name: 'Yes, help me' })).toBeNull()
  })

  it("shows the tutor's mirror the same locked lines", () => {
    const lesson = safetyKeyLesson()
    render(
      <TeacherLiveView
        task={lesson.tasks[0]}
        displayState={starterBoard(lesson)}
        readOnly
        showOutput={false}
      />
    )
    openMicroPython()
    expect(chooseLockedLines(editors.last.value, editors.last.lockedLines)).toEqual(
      lockedPinLines()
    )
    // The lock sets are the task's own, as on Turtle (getTaskLockSets).
    expect(getTaskLockSets(lesson.tasks[0]).length).toBeGreaterThan(0)
  })

  it('shows the tutor the copy text Sam can open, which the tutor can change, as on Python', () => {
    const lesson = safetyKeyLesson()
    render(
      <StudentModal
        student={{
          anonymousId: 'sam',
          displayName: 'Sam',
          online: true,
          checkPassed: false,
          currentCode: starterBoard(lesson),
          currentOutput: '',
          lastRunStatus: null,
          currentFiles: null,
          currentAnswer: null,
          currentActivity: null,
          currentActiveFile: null,
          currentSelection: null,
        }}
        lesson={lesson}
        session={{ state: 'active', currentTaskId: 1 }}
        isLive
        onAddHighlight={vi.fn()}
        onRemoveHighlight={vi.fn()}
        onClose={vi.fn()}
        onRemoteReset={vi.fn()}
      />
    )
    expect(screen.getByTestId('student-modal-copy-code')).toHaveTextContent('engine.on()')
  })
})
