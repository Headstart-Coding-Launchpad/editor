import React from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import LessonPanel from '../LessonPanel'
import { resetAdminSnapshots } from '../adminSnapshots'

vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db, ...path) => ({
    __collection: path[path.length - 1],
    __path: path.join('/'),
  })),
  collectionGroup: vi.fn((_db, name) => ({ __collectionGroup: name })),
  query: vi.fn((q) => q),
  orderBy: vi.fn(),
  limit: vi.fn((n) => ({ __limit: n })),
  onSnapshot: vi.fn(() => vi.fn()),
  getDocs: vi.fn(() => Promise.resolve({ docs: [], size: 0 })),
  deleteDoc: vi.fn(() => Promise.resolve()),
  setDoc: vi.fn(() => Promise.resolve()),
  updateDoc: vi.fn(() => Promise.resolve()),
  doc: vi.fn((_db, col, id, subcol, subid) => ({
    __collection: col,
    __id: id,
    __subcollection: subcol,
    __subid: subid,
  })),
}))

vi.mock('../../shared/firebase', () => ({
  db: {},
  auth: {},
  firestore: {},
}))

vi.mock('../../shared/lessonLinks', () => ({
  getLessonLinks: (id) => ({
    join: `http://localhost/#/lesson/${id}`,
    solo: `http://localhost/#/lesson/${id}?solo=true`,
    teacher: `http://localhost/#/lesson/${id}?teacher=true`,
    preview: `http://localhost/#/lesson/${id}?preview=true`,
  }),
}))

import {
  collection,
  collectionGroup,
  deleteDoc,
  getDocs,
  limit,
  onSnapshot,
  setDoc,
  updateDoc,
} from 'firebase/firestore'

let snapshotCallbacks = {}
let errorCallbacks = {}

function fireLessons(lessons) {
  act(() => {
    snapshotCallbacks.lessons?.({
      docs: lessons.map((l) => ({ id: l.id, data: () => l })),
    })
  })
}

function fireLevels(levels = []) {
  act(() => {
    snapshotCallbacks.lessonLevels?.({
      docs: levels.map((l) => ({ id: l.id, data: () => l })),
    })
  })
}

function fireClasses(classes = []) {
  act(() => {
    snapshotCallbacks.classes?.({
      docs: classes.map((c) => ({ id: c.id, data: () => c })),
    })
  })
}

function fireReports(reports = []) {
  act(() => {
    snapshotCallbacks.sessionReports?.({
      docs: reports.map((r) => ({
        id: r.id,
        data: () => r,
        ref: { parent: { parent: { id: r.lessonId } } },
      })),
    })
  })
}

function fireFeedback(feedback = []) {
  act(() => {
    snapshotCallbacks.feedback?.({
      docs: feedback.map((f) => ({
        id: f.id,
        data: () => f,
        ref: { parent: { parent: { id: f.lessonId } } },
      })),
    })
  })
}

// A lesson's reports and feedback are listened to only once its row is opened, so tests fire
// them again after opening it.
let lastDetail = { reports: [], feedback: [] }
function fireLessonDetail() {
  fireReports(lastDetail.reports)
  fireFeedback(lastDetail.feedback)
}

function fireAll({ lessons = [], levels = [], classes = [], reports = [], feedback = [] } = {}) {
  lastDetail = { reports, feedback }
  fireLessons(lessons)
  fireLevels(levels)
  fireClasses(classes)
  fireReports(reports)
  fireFeedback(feedback)
}

async function openFirstLevel(user) {
  const levelToggle = screen
    .getAllByRole('button', { name: /lesson/i })
    .find((button) => button.hasAttribute('aria-expanded'))
  if (levelToggle.getAttribute('aria-expanded') === 'false') {
    await user.click(levelToggle)
  }
}

async function openLesson(user, name = /Intro to Python/i) {
  const lessonToggle = screen.getByRole('button', { name })
  if (lessonToggle.getAttribute('aria-expanded') === 'false') {
    await user.click(lessonToggle)
  }
}

// Share Links, Delete and Fork for class wait behind the opened lesson's More button.
async function openMore(user) {
  await user.click(screen.getByRole('button', { name: /^More: / }))
}

const PYTHON_LESSON = {
  id: 'py-intro',
  title: 'Intro to Python',
  type: 'python',
  level: 1,
  tasks: [],
}
const HTML_LESSON = { id: 'html-basics', title: 'HTML Basics', type: 'html', level: 1, tasks: [] }
const SCRATCH_LESSON = {
  id: 'scratch-1',
  title: 'Scratch Starter',
  type: 'scratch',
  level: null,
  tasks: [],
}
const ELECTRONICS_LESSON = {
  id: 'electronics-led',
  title: 'LED Circuit',
  type: 'electronics',
  level: 1,
  tasks: [],
}

describe('LessonPanel', () => {
  beforeEach(() => {
    resetAdminSnapshots()
    vi.clearAllMocks()
    snapshotCallbacks = {}
    errorCallbacks = {}

    onSnapshot.mockImplementation((ref, successCb, errorCb) => {
      const key = ref.__collection ?? ref.__collectionGroup
      snapshotCallbacks[key] = successCb
      errorCallbacks[key] = errorCb
      return vi.fn()
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders lessons in one library without module-type tabs', () => {
    render(<LessonPanel />)
    fireAll({ lessons: [PYTHON_LESSON, HTML_LESSON, SCRATCH_LESSON, ELECTRONICS_LESSON] })

    expect(screen.getByText('Lessons')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Python/i })).not.toBeInTheDocument()
  })

  it('does not expose empty module-type filters', () => {
    render(<LessonPanel />)
    fireAll({ lessons: [PYTHON_LESSON, HTML_LESSON] })

    expect(screen.queryByRole('button', { name: /Electronics/i })).not.toBeInTheDocument()
  })

  it('renders the lesson title for each lesson', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({ lessons: [PYTHON_LESSON, HTML_LESSON] })

    await openFirstLevel(user)
    expect(screen.getByText('Intro to Python')).toBeInTheDocument()
    expect(screen.getByText('HTML Basics')).toBeInTheDocument()
  })

  it('orders lessons by id numerically so lesson 10 follows lesson 9', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    const ids = ['py-1-10', 'py-1-2', 'py-1-1', 'py-1-9', 'py-1-11']
    fireAll({
      lessons: ids.map((id) => ({ ...PYTHON_LESSON, id, title: `Lesson ${id}` })),
    })

    await openFirstLevel(user)
    const titles = screen.getAllByText(/^Lesson py-1-/).map((el) => el.textContent)
    expect(titles).toEqual([
      'Lesson py-1-1',
      'Lesson py-1-2',
      'Lesson py-1-9',
      'Lesson py-1-10',
      'Lesson py-1-11',
    ])
  })

  it('orders lessons within a level by lessonNumber and shows "N · Title"', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({
      lessons: [
        { ...PYTHON_LESSON, id: 'k3f9x2qp7a', title: 'Boolean Flags', lessonNumber: 9 },
        { ...PYTHON_LESSON, id: 'aaa-unnumbered', title: 'Aardvark extras' },
        {
          ...PYTHON_LESSON,
          id: 'z5h1q9vb4e',
          title: 'Solo Project 1',
          soloOnly: true,
          lessonNumber: 6,
        },
        { ...PYTHON_LESSON, id: 'zzz-six', title: 'Variables', lessonNumber: 6 },
        { ...PYTHON_LESSON, id: 'bbb-ten', title: 'Lists', lessonNumber: 10 },
      ],
    })

    await openFirstLevel(user)
    const labels = screen
      .getAllByText(/Boolean Flags|Aardvark extras|Solo Project 1|Variables|Lists/)
      .map((el) => el.textContent)
    expect(labels).toEqual([
      '6 · Variables',
      '6 · Solo Project 1',
      '9 · Boolean Flags',
      '10 · Lists',
      'Aardvark extras',
    ])
  })

  it('lists a level-less Solo Challenge under its parent’s level', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({
      lessons: [
        {
          ...PYTHON_LESSON,
          id: 'k3f9x2qp7a',
          title: 'Boolean Flags',
          level: null,
          levelId: 'python-level-1',
          lessonNumber: 9,
        },
        {
          ...PYTHON_LESSON,
          id: 'm8d2r6tw1c',
          title: 'Boolean Flags — Solo Challenge',
          level: null,
          soloOnly: true,
          companionOf: 'k3f9x2qp7a',
        },
      ],
      levels: [{ id: 'python-level-1', title: 'Python Level 1', order: 1 }],
    })

    // Only the level bucket exists: no "No level" bucket for the companion.
    expect(screen.queryByText('No level')).not.toBeInTheDocument()
    await openFirstLevel(user)
    await user.click(screen.getByRole('button', { name: '1 solo challenge' }))
    expect(screen.getByText('9 · Boolean Flags')).toBeInTheDocument()
    expect(screen.getByText('Boolean Flags — Solo Challenge')).toBeInTheDocument()
  })

  it('shows an empty state message when no lessons are loaded', () => {
    render(<LessonPanel />)
    fireAll()

    expect(screen.getByText(/No lessons found/i)).toBeInTheDocument()
  })

  it('renders a Launch as Teacher link pointing to the teacher URL', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({ lessons: [PYTHON_LESSON] })

    await openFirstLevel(user)
    const links = screen.getAllByRole('link', { name: 'Launch as Teacher' })
    expect(links[0].getAttribute('href')).toContain('/lesson/py-intro?teacher=true')
  })

  it('renders a Preview link pointing to the ephemeral preview URL', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({ lessons: [PYTHON_LESSON] })

    await openFirstLevel(user)
    const links = screen.getAllByRole('link', { name: 'Preview' })
    expect(links[0].getAttribute('href')).toContain('/lesson/py-intro?preview=true')
  })

  it('shows a Draft badge for lessons with draft: true', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({ lessons: [PYTHON_LESSON, { ...HTML_LESSON, draft: true }] })

    await openFirstLevel(user)
    expect(screen.getByText('Draft')).toBeInTheDocument()
  })

  it('does not show a Draft badge for lessons without draft: true', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({ lessons: [PYTHON_LESSON] })

    await openFirstLevel(user)
    expect(screen.queryByText('Draft')).not.toBeInTheDocument()
  })

  it('shows a Draft badge on a fork whose own draft flag is true, even if the source lesson is not a draft', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({
      lessons: [
        PYTHON_LESSON,
        {
          ...PYTHON_LESSON,
          id: 'py-intro-maple',
          title: 'Intro to Python - Maple',
          draft: true,
          fork: { sourceLessonId: 'py-intro', classId: 'maple', className: 'Maple' },
        },
      ],
      classes: [{ id: 'maple', name: 'Maple', archived: false }],
    })

    await openFirstLevel(user)
    await user.click(screen.getByRole('button', { name: '1 class fork' }))

    expect(screen.getByText('Draft')).toBeInTheDocument()
  })

  it('opens the builder in a new tab when New Lesson is clicked', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'open').mockReturnValue(null)
    render(<LessonPanel />)
    fireAll()

    await user.click(screen.getByRole('button', { name: /\+ New Lesson/i }))
    expect(window.open).toHaveBeenCalledWith(
      expect.stringContaining('#/builder'),
      '_blank',
      'noopener,noreferrer'
    )
  })

  it('shows the join link URL and label in the share panel', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({ lessons: [PYTHON_LESSON] })

    await openFirstLevel(user)
    await openLesson(user)
    await openMore(user)
    await user.click(screen.getByRole('button', { name: 'Share Links' }))
    expect(screen.getByText('Lesson Link (live or solo)')).toBeInTheDocument()
    expect(screen.getByText('http://localhost/#/lesson/py-intro')).toBeInTheDocument()
  })

  it('shows the solo link URL and label in the share panel', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({ lessons: [PYTHON_LESSON] })

    await openFirstLevel(user)
    await openLesson(user)
    await openMore(user)
    await user.click(screen.getByRole('button', { name: 'Share Links' }))
    expect(screen.getByText('Solo-Only Link')).toBeInTheDocument()
    expect(screen.getByText(/\?solo=true/)).toBeInTheDocument()
  })

  it('floats the share panel outside scrollable lesson containers', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({ lessons: [PYTHON_LESSON] })

    await openFirstLevel(user)
    await openLesson(user)
    await openMore(user)
    await user.click(screen.getByRole('button', { name: 'Share Links' }))

    const panel = screen.getByText('Share lesson links').closest('.teacher-share__panel')
    expect(panel).toHaveStyle({ position: 'fixed' })
  })

  it('does not show report or feedback rows when a lesson has none', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({ lessons: [PYTHON_LESSON] })

    await openFirstLevel(user)
    await openLesson(user)

    expect(screen.queryByRole('button', { name: /Reports/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Feedback/i })).not.toBeInTheDocument()
  })

  it('shows report and feedback rows collapsed below lessons that have them', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({
      lessons: [PYTHON_LESSON],
      reports: [
        {
          id: 'report-1',
          lessonId: 'py-intro',
          lessonTitle: 'Intro report',
          startedAt: Date.UTC(2026, 0, 1),
          students: [{ id: 'student-1' }],
        },
      ],
      feedback: [
        {
          id: 'feedback-1',
          lessonId: 'py-intro',
          taskTitle: 'Variables',
          teacherEmail: 'teacher@example.com',
          submittedAt: Date.UTC(2026, 0, 2),
          text: 'Clarify the example.',
        },
      ],
    })

    await openFirstLevel(user)

    expect(screen.queryByRole('button', { name: 'Share Links' })).not.toBeInTheDocument()
    expect(screen.queryByText('Intro report')).not.toBeInTheDocument()
    expect(screen.queryByText('Clarify the example.')).not.toBeInTheDocument()

    await openLesson(user)
    fireLessonDetail()
    await openMore(user)
    expect(screen.getByRole('button', { name: 'Share Links' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Reports.*1 total/i }))
    expect(screen.getByText('Intro report')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Feedback.*1 open \/ 1 total/i }))
    expect(screen.getByText('Clarify the example.')).toBeInTheDocument()
  })

  it('downloads no session reports or feedback until a lesson is opened', () => {
    render(<LessonPanel />)
    fireAll({ lessons: [PYTHON_LESSON] })

    expect(collectionGroup).not.toHaveBeenCalled()
    expect(snapshotCallbacks.sessionReports).toBeUndefined()
    expect(snapshotCallbacks.feedback).toBeUndefined()
  })

  it("reads only the opened lesson's newest 20 reports, with Load more for the next 20", async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({ lessons: [PYTHON_LESSON] })
    await openFirstLevel(user)
    await openLesson(user)

    expect(collection).toHaveBeenCalledWith({}, 'lessons', 'py-intro', 'sessionReports')
    expect(collection).toHaveBeenCalledWith({}, 'lessons', 'py-intro', 'feedback')
    expect(limit).toHaveBeenLastCalledWith(20)

    fireReports(
      Array.from({ length: 20 }, (_, i) => ({
        id: `r${i}`,
        lessonId: 'py-intro',
        lessonTitle: `Run ${i}`,
        startedAt: 1000 - i,
      }))
    )
    await user.click(screen.getByRole('button', { name: /Reports.*newest 20/i }))
    await user.click(screen.getByRole('button', { name: 'Load more reports' }))
    expect(limit).toHaveBeenLastCalledWith(40)
  })

  it('offers Retry when the next page of lesson reports fails', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({ lessons: [PYTHON_LESSON] })
    await openFirstLevel(user)
    await openLesson(user)
    fireReports(
      Array.from({ length: 20 }, (_, i) => ({
        id: `r${i}`,
        lessonId: 'py-intro',
        lessonTitle: `Run ${i}`,
        startedAt: 1000 - i,
      }))
    )
    await user.click(screen.getByRole('button', { name: /Reports.*newest 20/i }))
    await user.click(screen.getByRole('button', { name: 'Load more reports' }))
    act(() => errorCallbacks.sessionReports?.(new Error('quota')))

    const calls = onSnapshot.mock.calls.length
    await user.click(screen.getByRole('button', { name: 'Retry loading more reports' }))
    expect(onSnapshot.mock.calls.length).toBe(calls + 1)
    expect(limit).toHaveBeenLastCalledWith(40)
  })

  it('shows an error with Retry when the first page of lesson reports fails', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({ lessons: [PYTHON_LESSON] })
    await openFirstLevel(user)
    await openLesson(user)
    act(() => errorCallbacks.sessionReports?.(new Error('quota')))

    expect(screen.getByText(/Could not load session reports: quota/)).toBeInTheDocument()
    const calls = onSnapshot.mock.calls.length
    await user.click(screen.getByRole('button', { name: 'Retry loading reports' }))
    expect(onSnapshot.mock.calls.length).toBe(calls + 1)
    expect(limit).toHaveBeenLastCalledWith(20)
  })

  it('does not download the lessons on the Classes tab', () => {
    render(<LessonPanel view="classes" />)

    expect(snapshotCallbacks.lessons).toBeUndefined()
    expect(snapshotCallbacks.classes).toBeDefined()
  })

  it('shares the lessons download between the Lessons and Levels tabs', () => {
    const first = render(<LessonPanel />)
    fireAll({ lessons: [PYTHON_LESSON] })
    first.unmount()
    render(<LessonPanel view="levels" />)

    const lessonListens = onSnapshot.mock.calls.filter(([ref]) => ref.__collection === 'lessons')
    expect(lessonListens).toHaveLength(1)
    expect(screen.getByText('1 lesson')).toBeInTheDocument()
  })

  it('shows an error when the session reports or feedback listeners fail', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({ lessons: [PYTHON_LESSON] })
    await openFirstLevel(user)
    await openLesson(user)

    act(() => {
      errorCallbacks.sessionReports?.(new Error('reports denied'))
      errorCallbacks.feedback?.(new Error('feedback denied'))
    })

    expect(screen.getByText(/Could not load session reports: reports denied/)).toBeInTheDocument()
    expect(screen.getByText(/Could not load feedback: feedback denied/)).toBeInTheDocument()
  })

  it('shows an error and not a resolved state when resolving feedback fails', async () => {
    const user = userEvent.setup()
    // Other updateDoc calls (the legacy-level migration on load) must still succeed; only the
    // feedback write fails.
    updateDoc.mockImplementation((ref) =>
      ref?.__subcollection === 'feedback'
        ? Promise.reject(new Error('write denied'))
        : Promise.resolve()
    )
    render(<LessonPanel />)
    fireAll({
      lessons: [PYTHON_LESSON],
      feedback: [
        {
          id: 'feedback-1',
          lessonId: 'py-intro',
          taskTitle: 'Variables',
          teacherEmail: 'teacher@example.com',
          submittedAt: Date.UTC(2026, 0, 2),
          text: 'Clarify the example.',
        },
      ],
    })

    await openFirstLevel(user)
    await openLesson(user)
    fireLessonDetail()
    await user.click(screen.getByRole('button', { name: /Feedback.*1 open \/ 1 total/i }))
    await user.click(screen.getByRole('button', { name: 'Resolve' }))

    expect(
      await screen.findByText(/Could not mark the feedback resolved: write denied/)
    ).toBeInTheDocument()
  })

  it('creates a level from the Levels view with emoji and colour values', async () => {
    const user = userEvent.setup()
    render(<LessonPanel view="levels" />)
    fireAll()

    expect(screen.queryByLabelText('What this level applies to')).not.toBeInTheDocument()
    await user.type(screen.getByPlaceholderText('Beginner'), 'Beginner')
    await user.click(screen.getByRole('button', { name: /Use 🚀 icon/i }))
    fireEvent.change(screen.getByLabelText('Level colour'), { target: { value: '#16a34a' } })
    await user.click(screen.getByRole('button', { name: 'Create Level' }))

    expect(setDoc).toHaveBeenCalledWith(
      expect.objectContaining({ __collection: 'lessonLevels', __id: 'lessons-beginner' }),
      expect.objectContaining({
        title: 'Beginner',
        scopeType: 'collection',
        scopeId: 'lessons',
        icon: '🚀',
        color: '#16a34a',
      }),
      { merge: true }
    )
  })

  it('edits a level and updates assigned lesson badge text', async () => {
    const user = userEvent.setup()
    render(<LessonPanel view="levels" />)
    fireAll({
      lessons: [
        {
          ...PYTHON_LESSON,
          level: 'Beginner',
          levelId: 'python-beginner',
          levelRef: { id: 'python-beginner', scopeType: 'type', scopeId: 'python' },
        },
      ],
      levels: [
        {
          id: 'python-beginner',
          title: 'Beginner',
          description: 'First steps',
          scopeType: 'collection',
          scopeId: 'lessons',
          order: 1,
          color: '#16a34a',
          icon: '⭐',
        },
      ],
    })

    await user.click(screen.getByRole('button', { name: 'Edit' }))
    await user.clear(screen.getByLabelText('Level title'))
    await user.type(screen.getByLabelText('Level title'), 'Foundations')
    await user.clear(screen.getByLabelText(/Order/))
    await user.type(screen.getByLabelText(/Order/), '2')
    fireEvent.change(screen.getByLabelText('Level colour'), { target: { value: '#2563eb' } })
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    expect(setDoc).toHaveBeenCalledWith(
      expect.objectContaining({ __collection: 'lessonLevels', __id: 'python-beginner' }),
      expect.objectContaining({
        id: 'python-beginner',
        title: 'Foundations',
        scopeType: 'collection',
        scopeId: 'lessons',
        order: 2,
        color: '#2563eb',
      }),
      { merge: true }
    )
    expect(updateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ __collection: 'lessons', __id: 'py-intro' }),
      {
        level: 'Foundations',
        levelId: 'python-beginner',
        levelRef: { id: 'python-beginner', scopeType: 'collection', scopeId: 'lessons' },
      }
    )
  })

  it('deletes a level and clears that level from assigned lessons', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<LessonPanel view="levels" />)
    fireAll({
      lessons: [
        {
          ...PYTHON_LESSON,
          level: 'Beginner',
          levelId: 'python-beginner',
          levelRef: { id: 'python-beginner', scopeType: 'type', scopeId: 'python' },
        },
      ],
      levels: [
        {
          id: 'python-beginner',
          title: 'Beginner',
          scopeType: 'type',
          scopeId: 'python',
          order: 1,
          color: '#16a34a',
          icon: '⭐',
        },
      ],
    })

    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(updateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ __collection: 'lessons', __id: 'py-intro' }),
      { level: null, levelId: null, levelRef: null }
    )
    expect(deleteDoc).toHaveBeenCalledWith(
      expect.objectContaining({ __collection: 'lessonLevels', __id: 'python-beginner' })
    )
  })

  it('creates a class from the Classes view', async () => {
    const user = userEvent.setup()
    render(<LessonPanel view="classes" />)
    fireAll()

    await user.type(screen.getByPlaceholderText('Maple'), 'Maple Class')
    expect(screen.getByDisplayValue('maple-class')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save Class' }))

    expect(setDoc).toHaveBeenCalledWith(
      expect.objectContaining({ __collection: 'classes', __id: 'maple-class' }),
      expect.objectContaining({
        id: 'maple-class',
        name: 'Maple Class',
        archived: false,
      }),
      { merge: true }
    )
  })

  it('gives a class to a tutor from the Classes view (no tutors: admins only)', async () => {
    const user = userEvent.setup()
    render(<LessonPanel view="classes" />)
    fireAll({ classes: [{ id: 'maple', name: 'Maple', archived: false }] })
    act(() => {
      snapshotCallbacks.users?.({
        docs: [
          { id: 'tutor-a', data: () => ({ displayName: 'Sam', role: 'teacher', handle: 'sam' }) },
          { id: 'ryan-uid', data: () => ({ displayName: 'Ryan', role: 'admin', handle: 'ryan' }) },
        ],
      })
    })

    expect(screen.getByText(/Admins only/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tutors' }))
    expect(screen.queryByRole('checkbox', { name: /Ryan/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: /Sam/ }))

    expect(updateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ __collection: 'classes', __id: 'maple' }),
      expect.objectContaining({ tutorIds: ['tutor-a'] })
    )
  })

  it('shows a class’s tutors and takes one off', async () => {
    const user = userEvent.setup()
    render(<LessonPanel view="classes" />)
    fireAll({ classes: [{ id: 'maple', name: 'Maple', archived: false, tutorIds: ['tutor-a'] }] })
    act(() => {
      snapshotCallbacks.users?.({
        docs: [{ id: 'tutor-a', data: () => ({ displayName: 'Sam', role: 'teacher' }) }],
      })
    })

    expect(screen.getByText(/Tutors: Sam/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tutors' }))
    await user.click(screen.getByRole('checkbox', { name: /Sam/ }))
    expect(updateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ __collection: 'classes', __id: 'maple' }),
      expect.objectContaining({ tutorIds: [] })
    )
  })

  it('never calls a class’s tutor a removed account while the accounts load or fail', async () => {
    const user = userEvent.setup()
    render(<LessonPanel view="classes" />)
    fireAll({ classes: [{ id: 'maple', name: 'Maple', archived: false, tutorIds: ['tutor-a'] }] })
    expect(screen.queryByText(/removed account/)).not.toBeInTheDocument()
    expect(screen.getByText(/Tutors: 1/)).toBeInTheDocument()

    act(() => errorCallbacks.users?.(new Error('offline')))
    await user.click(screen.getByRole('button', { name: 'Tutors' }))
    expect(screen.getByText(/Could not load the tutor accounts/)).toBeInTheDocument()
    expect(screen.queryByText(/Loading tutors/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  it('shows a ticked id with no tutor account as a row that can be unticked', async () => {
    const user = userEvent.setup()
    render(<LessonPanel view="classes" />)
    fireAll({
      classes: [{ id: 'maple', name: 'Maple', archived: false, tutorIds: ['tutor-a', 'gone-1'] }],
    })
    act(() => {
      snapshotCallbacks.users?.({
        docs: [{ id: 'tutor-a', data: () => ({ displayName: 'Sam', role: 'teacher' }) }],
      })
    })

    await user.click(screen.getByRole('button', { name: 'Tutors' }))
    const gone = screen.getByRole('checkbox', { name: /not a tutor account/ })
    expect(gone).toBeChecked()
    await user.click(gone)
    expect(updateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ __collection: 'classes', __id: 'maple' }),
      expect.objectContaining({ tutorIds: ['tutor-a'] })
    )
  })

  it('forks a stock lesson for a class and opens the fork in Builder', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.spyOn(window, 'open').mockReturnValue(null)
    getDocs.mockResolvedValue({ docs: [], size: 0 })
    render(<LessonPanel />)
    fireAll({
      lessons: [
        {
          ...PYTHON_LESSON,
          description: 'Intro lesson',
          tasks: [{ id: 1, title: 'Say hi', starterCode: 'print("hi")' }],
        },
      ],
      classes: [{ id: 'maple', name: 'Maple', archived: false }],
    })

    await openFirstLevel(user)
    await openLesson(user)
    await openMore(user)
    await user.selectOptions(screen.getByRole('combobox'), 'maple')
    await user.click(screen.getByRole('button', { name: /Create py-intro-maple/i }))

    await waitFor(() => {
      expect(setDoc).toHaveBeenCalledWith(
        expect.objectContaining({ __collection: 'lessons', __id: 'py-intro-maple' }),
        expect.objectContaining({
          id: 'py-intro-maple',
          title: 'Intro to Python - Maple',
          stage: 'published',
          fork: expect.objectContaining({
            sourceLessonId: 'py-intro',
            classId: 'maple',
            taskLinks: [{ taskId: 1, sourceTaskId: 1, relation: 'copied' }],
          }),
        })
      )
    })
    expect(window.open).toHaveBeenCalledWith(
      expect.stringContaining('#/builder?load=py-intro-maple'),
      '_blank',
      'noopener,noreferrer'
    )
  })

  it('collapses class forks beneath their stock lesson until expanded', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({
      lessons: [
        PYTHON_LESSON,
        {
          ...PYTHON_LESSON,
          id: 'py-intro-maple',
          title: 'Intro to Python - Maple',
          fork: { sourceLessonId: 'py-intro', classId: 'maple', className: 'Maple' },
        },
      ],
      classes: [{ id: 'maple', name: 'Maple', archived: false }],
    })

    await openFirstLevel(user)

    const forkToggle = screen.getByRole('button', { name: '1 class fork' })
    expect(forkToggle).toHaveAttribute('aria-expanded', 'false')
    expect(
      screen.queryByRole('button', { name: /Intro to Python - Maple/i })
    ).not.toBeInTheDocument()

    await user.click(forkToggle)

    expect(forkToggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: /Intro to Python - Maple/i })).toBeInTheDocument()
    expect(screen.getByText('Maple')).toBeInTheDocument()
  })

  it('collapses a linked solo companion beneath its parent lesson until expanded', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({
      lessons: [
        PYTHON_LESSON,
        {
          ...PYTHON_LESSON,
          id: 'py-intro-solo',
          title: 'Intro to Python - Solo Challenge',
          companionOf: 'py-intro',
        },
      ],
    })

    await openFirstLevel(user)

    const familyToggle = screen.getByRole('button', { name: '1 solo challenge' })
    expect(familyToggle).toHaveAttribute('aria-expanded', 'false')
    expect(
      screen.queryByRole('button', { name: /Intro to Python - Solo Challenge/i })
    ).not.toBeInTheDocument()

    await user.click(familyToggle)

    expect(familyToggle).toHaveAttribute('aria-expanded', 'true')
    expect(
      screen.getByRole('button', { name: /Intro to Python - Solo Challenge/i })
    ).toBeInTheDocument()
    expect(screen.getByText('Solo Challenge')).toBeInTheDocument()
  })

  it('shows both a class-fork and solo-challenge count in one combined toggle', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({
      lessons: [
        PYTHON_LESSON,
        {
          ...PYTHON_LESSON,
          id: 'py-intro-maple',
          title: 'Intro to Python - Maple',
          fork: { sourceLessonId: 'py-intro', classId: 'maple', className: 'Maple' },
        },
        {
          ...PYTHON_LESSON,
          id: 'py-intro-solo',
          title: 'Intro to Python - Solo Challenge',
          companionOf: 'py-intro',
        },
      ],
      classes: [{ id: 'maple', name: 'Maple', archived: false }],
    })

    await openFirstLevel(user)

    expect(
      screen.getByRole('button', { name: '1 class fork · 1 solo challenge' })
    ).toBeInTheDocument()
  })

  it('counts only stock lessons in the level header, not forks or solo challenges', () => {
    render(<LessonPanel />)
    fireAll({
      lessons: [
        PYTHON_LESSON,
        HTML_LESSON,
        {
          ...PYTHON_LESSON,
          id: 'py-intro-maple',
          title: 'Intro to Python - Maple',
          fork: { sourceLessonId: 'py-intro', classId: 'maple', className: 'Maple' },
        },
        {
          ...PYTHON_LESSON,
          id: 'py-intro-solo',
          title: 'Intro to Python - Solo Challenge',
          companionOf: 'py-intro',
        },
      ],
      classes: [{ id: 'maple', name: 'Maple', archived: false }],
    })

    expect(screen.getByText('2 lessons')).toBeInTheDocument()
    expect(screen.queryByText('4 lessons')).not.toBeInTheDocument()
  })

  it('blocks uploaded lessons that fail builder validation', async () => {
    const user = userEvent.setup()
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})
    const { container } = render(<LessonPanel />)
    fireAll()
    const input = container.querySelector('input[type="file"]')
    const file = new File(
      [JSON.stringify({ id: 'bad-lesson', type: 'python', title: '', tasks: [] })],
      'bad-lesson.json',
      { type: 'application/json' }
    )

    await user.upload(input, file)

    expect(alertSpy).toHaveBeenCalledWith(
      expect.stringContaining('Cannot upload lesson until these validation errors are fixed')
    )
    expect(setDoc).not.toHaveBeenCalled()
  })

  it('publishes a valid uploaded lesson through the shared lesson service', async () => {
    const user = userEvent.setup()
    const { container } = render(<LessonPanel />)
    fireAll()
    const input = container.querySelector('input[type="file"]')
    const file = new File(
      [
        JSON.stringify({
          id: 'python-upload',
          type: 'python',
          title: 'Uploaded Python',
          tasks: [{ id: 1, title: 'Say hi', starterCode: 'print("hi")' }],
        }),
      ],
      'python-upload.json',
      { type: 'application/json' }
    )

    await user.upload(input, file)

    expect(setDoc).toHaveBeenCalledWith(
      expect.objectContaining({ __collection: 'lessons', __id: 'python-upload' }),
      expect.objectContaining({ id: 'python-upload', type: 'python', title: 'Uploaded Python' })
    )
  })

  // Admin Lessons (sketch OK'd 17 Dec 2026): Edit on every row, and a search by the heading.
  it('has an always-visible Edit button on each lesson row that opens the Builder', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'open').mockReturnValue(null)
    render(<LessonPanel />)
    fireAll({ lessons: [PYTHON_LESSON, HTML_LESSON] })
    await openFirstLevel(user)
    const row = screen.getByText('Intro to Python').closest('tr')
    await user.click(within(row).getByRole('button', { name: 'Edit' }))
    expect(window.open).toHaveBeenCalledWith(
      expect.stringContaining('#/builder?load=py-intro'),
      '_blank',
      'noopener,noreferrer'
    )
  })

  it('searches lessons by title or ID across every level, opening the levels it finds them in', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    fireAll({ lessons: [PYTHON_LESSON, HTML_LESSON, SCRATCH_LESSON] })
    const search = screen.getByRole('searchbox', { name: 'Search lessons' })
    await user.type(search, 'scratch')
    expect(screen.getByText('Scratch Starter')).toBeInTheDocument()
    expect(screen.queryByText('Intro to Python')).toBeNull()
    await user.clear(search)
    await user.type(search, 'HTML-BAS')
    expect(screen.getByText('HTML Basics')).toBeInTheDocument()
    expect(screen.queryByText('Scratch Starter')).toBeNull()
    await user.clear(search)
    await user.type(search, 'nothing like this')
    expect(screen.getByText('No lessons match “nothing like this”.')).toBeInTheDocument()
  })
})
