import React from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import StudentModal from '../StudentModal'
import TurtleStudentWorkspace from '../../../modules/turtle/StudentWorkspace'
import ArcadeStudentWorkspace from '../../../modules/arcade/StudentWorkspace'
import { teacherHighlightsFor } from '../../../shared/teacherHighlightsEditor'
import { encodeFileKey } from '../../../shared/fileKeys'

// Tutor code highlights on Turtle and Arcade, exactly as on Python (Ryan, 8 Dec 2026): the tutor
// drags across the child's code in the student card and the child sees the highlight in their
// own editor. CodeMirror is replaced by a spy that keeps the last props of each editor; the
// real PythonEditor sits between it and both workspaces, so its forwarding is tested too.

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
vi.mock('../../../modules/turtle/draw.js', async (importOriginal) => ({
  ...(await importOriginal()),
  drawTurtleCommands: () => {},
  sizeCanvasToDisplay: () => false,
}))
vi.mock('../../../shared/resultPane/useWorkspaceLayout.js', () => ({
  useWorkspaceLayout: () => ({ ref: () => {}, layout: 'side', inset: 0 }),
}))
vi.mock('../../../modules/arcade/ArcadePreview', () => ({
  default: () => <div data-testid="arcade-preview" />,
}))
vi.mock('../../../modules/arcade/ArcadeDesignStudio', () => ({
  default: () => <div>arcade-design-studio</div>,
}))
vi.mock('../../../shared/useLessonStorageAssets', () => ({
  useLessonStorageAssets: () => ({ storageAssets: [] }),
}))
vi.mock('../../../shared/useTypeAssets', () => ({
  useTypeAssets: () => ({ typeStorageAssets: [] }),
}))

beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = vi.fn(() => null)
})

const CODE = 'import turtle\nt = turtle.Turtle()\nt.forward(100)\n'

function tutorCard(type) {
  return {
    student: {
      anonymousId: 'student-1',
      displayName: 'Jamie',
      online: true,
      checkPassed: false,
      currentCode: CODE,
      currentOutput: '',
      lastRunStatus: 'success',
      currentFiles: null,
      currentAnswer: null,
      currentActivity: null,
      currentActiveFile: null,
      currentSelection: null,
    },
    lesson: { type, tasks: [{ id: 1, title: 'Task 1' }] },
    session: { state: 'active', currentTaskId: 1 },
    isLive: true,
    onAddHighlight: vi.fn(),
    onRemoveHighlight: vi.fn(),
    onClose: vi.fn(),
    onRemoteReset: vi.fn(),
  }
}

function childCs(teacherHighlights) {
  return {
    code: CODE,
    arcadeDesign: {},
    running: false,
    pyodideStatus: 'ready',
    output: '',
    runStatus: null,
    checkPassed: false,
    errorLine: null,
    inPersonalSandbox: false,
    turtleResult: null,
    handleRun: vi.fn(),
    handleStop: vi.fn(),
    handleCodeChange: vi.fn(),
    handleResetCode: vi.fn(),
    handleArcadeDesignChange: vi.fn(),
    readSavedTaskCode: vi.fn(),
    teacherHighlights,
    dismissHighlight: vi.fn(),
  }
}

const WORKSPACES = { turtle: TurtleStudentWorkspace, arcade: ArcadeStudentWorkspace }

describe.each(['turtle', 'arcade'])('tutor code highlights on %s', (type) => {
  it("reach the child's editor, and the tutor keeps the drawing / game view", () => {
    // Tutor: the student card keeps the module's own view, with the highlight bar above it.
    const props = tutorCard(type)
    const { unmount } = render(<StudentModal {...props} />)
    if (type === 'turtle') expect(screen.getByRole('img')).toBeInTheDocument()
    else expect(screen.getByText('Student game art & map')).toBeInTheDocument()
    expect(screen.getByTestId('highlight-composer')).toBeInTheDocument()

    // The tutor drags across `t.forward(100)` in the mirrored code and marks it.
    const from = CODE.indexOf('t.forward')
    const to = from + 't.forward(100)'.length
    act(() => editors.last.onSelectionChange({ from, to }, { user: true }))
    fireEvent.click(screen.getByRole('button', { name: 'Give an idea' }))
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(props.onAddHighlight).toHaveBeenCalledWith(
      'student-1',
      expect.objectContaining({ file: '', from, to, emoji: '💡' })
    )
    unmount()

    // What pushTeacherHighlight stores, read back the way the child's useStudentCodeState does
    // (a code module's activeFile is '').
    const sent = props.onAddHighlight.mock.calls[0][1]
    const stored = { h1: { ...sent, file: encodeFileKey(sent.file), note: sent.note || null } }
    const Workspace = WORKSPACES[type]
    const cs = childCs(teacherHighlightsFor(stored, ''))
    render(
      <Workspace
        task={{}}
        lessonId="lesson-1"
        lesson={{ id: 'lesson-1', tasks: [], storageAssets: [] }}
        cs={cs}
        isMobile={false}
        isViewingPrev={false}
        isForcedTeacherLive={false}
        isTeacherEditing={false}
      />
    )
    expect(editors.last.teacherHighlights).toEqual([
      expect.objectContaining({ id: 'h1', from, to, emoji: '💡' }),
    ])
    // "Got it" on the child's side removes it, the same call as on Python.
    editors.last.onHighlightDismiss('h1')
    expect(cs.dismissHighlight).toHaveBeenCalledWith('h1')
  })

  it("do not come back as pending when the child's typing moves the mirror's selection", () => {
    render(<StudentModal {...tutorCard(type)} />)
    act(() => editors.last.onSelectionChange({ from: 0, to: 6 }, { user: true }))
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    // CodeMirror maps the old selection through the child's edit: not the tutor's own drag.
    act(() => editors.last.onSelectionChange({ from: 1, to: 7 }, { user: false }))
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
  })

  it('store as the one code file even when the card was opened on an HTML task', () => {
    const props = tutorCard(type)
    const htmlCard = {
      ...props,
      lesson: { type: 'html', tasks: [{ id: 1, title: 'Web', entryFile: 'index.html' }] },
    }
    const { rerender } = render(<StudentModal {...htmlCard} />)
    rerender(<StudentModal {...props} />)
    act(() => editors.last.onSelectionChange({ from: 0, to: 6 }, { user: true }))
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(props.onAddHighlight).toHaveBeenCalledWith(
      'student-1',
      expect.objectContaining({ file: '' })
    )
  })

  it('are hidden from the child while the tutor broadcasts or edits (as on Python)', () => {
    const Workspace = WORKSPACES[type]
    const cs = childCs([{ id: 'h1', from: 0, to: 6, emoji: '💡', note: null }])
    render(
      <Workspace
        task={{}}
        lessonId="lesson-1"
        lesson={{ id: 'lesson-1', tasks: [], storageAssets: [] }}
        cs={cs}
        isMobile={false}
        isViewingPrev={false}
        isForcedTeacherLive
        isTeacherEditing={false}
        displayCode={CODE}
      />
    )
    expect(editors.last.teacherHighlights ?? []).toEqual([])
  })
})
