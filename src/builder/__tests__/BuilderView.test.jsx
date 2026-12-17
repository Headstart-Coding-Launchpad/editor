import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import BuilderView from '../views/BuilderView'

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  setDoc: vi.fn(),
  getDoc: vi.fn(),
  lessonDoc: { path: 'lessons/incomplete-lesson' },
}))

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}))

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  doc: vi.fn(() => mocks.lessonDoc),
  getDoc: mocks.getDoc,
  getDocs: vi.fn(),
  query: vi.fn(),
  setDoc: mocks.setDoc,
  where: vi.fn(),
  onSnapshot: vi.fn(() => () => {}),
}))

vi.mock('../../shared/firebase', () => ({
  firestore: {},
}))

vi.mock('../../auth/useAuth', () => ({
  useAuth: () => ({ role: 'admin' }),
}))

vi.mock('../../shared/useTypeAssets', () => ({
  useTypeAssets: () => ({ defaultSprites: [] }),
}))

// Errors come from the real validateLesson so the save guard is exercised by the lesson
// under test, not by a hardcoded error that would block every save.
const { validateLesson } = await vi.importActual('../lessonUtils')

vi.mock('../hooks/useBuilderState', () => ({
  useBuilderState: ({ lesson }) => ({
    selectedTaskId: null,
    selectedGroupId: null,
    selectTask: vi.fn(),
    selectGroup: vi.fn(),
    handleLessonUpdate: vi.fn(),
    handleAddTask: vi.fn(),
    handleAddGroup: vi.fn(),
    handleAddSubtask: vi.fn(),
    handleDuplicate: vi.fn(),
    handleDelete: vi.fn(),
    handleDeleteGroup: vi.fn(),
    handleReorder: vi.fn(),
    handleReorderSubtask: vi.fn(),
    ...validateLesson(lesson),
    selectedTask: null,
    selectedGroup: null,
    lessonForEditor: lesson,
    selectedTaskGroup: null,
  }),
}))

vi.mock('../components/LessonMetaPanel', () => ({ default: () => null }))
vi.mock('../components/TaskList', () => ({ default: () => null }))
vi.mock('../components/TaskEditor', () => ({ default: () => null }))
vi.mock('../components/GroupEditor', () => ({ default: () => null }))
vi.mock('../components/ValidationPanel', () => ({ default: () => null }))
vi.mock('../components/TaskFeedbackPanel', () => ({ default: () => null }))
vi.mock('../views/PreviewView', () => ({ default: () => null }))

describe('BuilderView Firestore save', () => {
  beforeEach(() => {
    mocks.navigate.mockReset()
    mocks.setDoc.mockReset().mockResolvedValue(undefined)
    mocks.getDoc.mockReset().mockResolvedValue({ exists: () => false })
    vi.spyOn(window, 'alert').mockImplementation(() => {})
    vi.spyOn(window, 'confirm').mockReturnValue(false)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('refuses legacy draft records instead of silently saving them', async () => {
    const lesson = {
      id: 'incomplete-lesson',
      title: 'Legacy lesson',
      type: 'python',
      tasks: [{ id: 'draft-1', taskType: 'draft', title: 'Legacy draft task' }],
    }
    const onMarkSaved = vi.fn()

    render(
      <BuilderView
        lesson={lesson}
        dirty
        onUpdate={vi.fn()}
        onNew={vi.fn()}
        onMarkSaved={onMarkSaved}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(mocks.setDoc).not.toHaveBeenCalled()
    expect(window.alert).toHaveBeenCalledOnce()
    expect(window.alert.mock.calls[0][0]).toContain(
      'taskType must be information, quiz, code_arrange or activity'
    )
    expect(window.confirm).not.toHaveBeenCalled()
    expect(onMarkSaved).not.toHaveBeenCalled()
    expect(mocks.navigate).not.toHaveBeenCalled()
  })

  it('saves a valid lesson, so the refusal above is caused by the draft record', async () => {
    const lesson = {
      id: 'incomplete-lesson',
      title: 'Valid lesson',
      type: 'python',
      tasks: [
        {
          id: 1,
          title: 'Print',
          explainer: 'Print a word.',
          starterCode: 'print("hi")',
          check: { type: 'output_contains', value: 'hi' },
        },
      ],
    }
    const onMarkSaved = vi.fn()

    render(
      <BuilderView
        lesson={lesson}
        dirty
        onUpdate={vi.fn()}
        onNew={vi.fn()}
        onMarkSaved={onMarkSaved}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(onMarkSaved).toHaveBeenCalledOnce())
    expect(mocks.setDoc).toHaveBeenCalledOnce()
    expect(window.alert).not.toHaveBeenCalled()
  })

  const VALID_TASKS = [
    {
      id: 1,
      title: 'Print',
      explainer: 'Print a word.',
      starterCode: 'print("hi")',
      check: { type: 'output_contains', value: 'hi' },
    },
  ]

  it('never saves a new lesson over another lesson that already has its ID', async () => {
    mocks.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ id: 'score-game', title: 'Someone else', type: 'python', tasks: [] }),
    })
    const onMarkSaved = vi.fn()
    const blank = { id: '', title: '', type: 'python', tasks: VALID_TASKS }
    const view = (lesson) => (
      <BuilderView
        lesson={lesson}
        dirty
        onUpdate={vi.fn()}
        onNew={vi.fn()}
        onMarkSaved={onMarkSaved}
      />
    )
    const { rerender } = render(view(blank))
    // The ID typed (or made) on this new lesson is one another lesson already uses.
    rerender(view({ ...blank, id: 'score-game', title: 'Score Game' }))

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(window.alert).toHaveBeenCalledOnce())
    expect(window.alert.mock.calls[0][0]).toMatch(/already has the ID "score-game"/)
    expect(mocks.setDoc).not.toHaveBeenCalled()
    expect(onMarkSaved).not.toHaveBeenCalled()
  })

  it('saves a new lesson again after its first save, to its own lesson', async () => {
    const onMarkSaved = vi.fn()
    const view = (lesson) => (
      <BuilderView
        lesson={lesson}
        dirty
        onUpdate={vi.fn()}
        onNew={vi.fn()}
        onMarkSaved={onMarkSaved}
      />
    )
    const lesson = { id: '', title: '', type: 'python', tasks: VALID_TASKS }
    const { rerender } = render(view(lesson))
    const named = { ...lesson, id: 'fresh-game', title: 'Fresh Game' }
    rerender(view(named))
    fireEvent.click(screen.getByRole('button', { name: /^Save/ }))
    await waitFor(() => expect(onMarkSaved).toHaveBeenCalledOnce())

    // Now it is the stored lesson: the next save updates it.
    mocks.getDoc.mockResolvedValue({ exists: () => true, data: () => named })
    rerender(view({ ...named, title: 'Fresh Game 2' }))
    fireEvent.click(screen.getByRole('button', { name: /^Save/ }))
    await waitFor(() => expect(onMarkSaved).toHaveBeenCalledTimes(2))
    expect(mocks.setDoc).toHaveBeenCalledTimes(2)
    expect(window.alert).not.toHaveBeenCalled()
  })
})
