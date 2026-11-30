import React from 'react'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LessonPanel from '../LessonPanel'
import { resetAdminSnapshots } from '../adminSnapshots'
import { lessonFingerprint } from '../../shared/lessonCheck'

// The lesson check badge (Admin > Lessons): the nightly check's result per lesson, from
// lessonChecks/{lessonId}. Made-up lessons; Firestore is faked.

vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db, ...path) => ({ __collection: path[path.length - 1] })),
  collectionGroup: vi.fn((_db, name) => ({ __collection: name })),
  query: vi.fn((q) => q),
  orderBy: vi.fn(),
  limit: vi.fn(),
  onSnapshot: vi.fn(() => vi.fn()),
  getDocs: vi.fn(() => Promise.resolve({ docs: [], size: 0 })),
  deleteDoc: vi.fn(() => Promise.resolve()),
  setDoc: vi.fn(() => Promise.resolve()),
  updateDoc: vi.fn(() => Promise.resolve()),
  writeBatch: vi.fn(() => ({ delete: vi.fn(), commit: vi.fn(() => Promise.resolve()) })),
  doc: vi.fn((_db, col, id) => ({ __collection: col, __id: id })),
}))
vi.mock('../../shared/firebase', () => ({ db: {}, auth: {}, firestore: {} }))
vi.mock('../../shared/lessonLinks', () => ({
  getLessonLinks: (id) => ({
    join: `http://localhost/#/lesson/${id}`,
    solo: `http://localhost/#/lesson/${id}?solo=true`,
    teacher: `http://localhost/#/lesson/${id}?teacher=true`,
    preview: `http://localhost/#/lesson/${id}?preview=true`,
  }),
}))

import { deleteDoc, onSnapshot } from 'firebase/firestore'

const LEVEL = { id: 'py', title: 'Python Explorers', order: 1, color: '#7c3aed', icon: '🚀' }
const lesson = (id, n, title, extra = {}) => ({
  id,
  title,
  lessonNumber: n,
  type: 'python',
  levelId: 'py',
  levelRef: { id: 'py', scopeType: 'global', scopeId: '' },
  tasks: [{ id: 1, title: 'Say hello', starterCode: '' }],
  ...extra,
})
const MOON = lesson('moon-base-greetings', 1, 'Moon Base Greetings')
const COMETS = lesson('counting-comets', 2, 'Counting Comets')
const ROBOT = lesson('robot-choices', 3, 'Robot Choices')
const PIXEL = lesson('pixel-pet-parade', 4, 'Pixel Pet Parade')
const WIRES = lesson('wire-it-up', 5, 'Wire It Up')
const DRAFT = lesson('secret-draft', 6, 'Secret Draft', { draft: true })
// Today at 03:40, whenever the test runs.
const NIGHT = new Date(new Date().setHours(3, 40, 0, 0)).getTime()

const record = (l, extra) => ({
  lessonId: l.id,
  result: 'ready',
  checkedAt: NIGHT,
  fingerprint: lessonFingerprint(l),
  taskCount: 7,
  passedCount: 7,
  failed: [],
  unchecked: [],
  ...extra,
})
const RECORDS = [
  record(MOON),
  record(COMETS, {
    result: 'not_ready',
    passedCount: 5,
    failed: [
      {
        taskId: 3,
        taskNumber: 3,
        title: 'Count to ten',
        reason:
          'The finished answer is marked wrong, so a child who gets it right still cannot pass.',
        childSees: 'Use a for loop to count.',
      },
    ],
    unchecked: [
      {
        taskId: 5,
        taskNumber: 5,
        title: 'Wire the lamp',
        reason: 'cannot try',
        module: 'electronics',
      },
    ],
  }),
  { ...record(ROBOT), fingerprint: 'an-older-version' },
  record(PIXEL, {
    result: 'not_fully_checked',
    passedCount: 5,
    unchecked: [
      {
        taskId: 4,
        taskNumber: 4,
        title: 'Wire the lamp',
        reason: 'the checker cannot try this kind of task yet',
      },
      {
        taskId: 6,
        taskNumber: 6,
        title: 'Test your pet',
        reason: 'the checker cannot press Run Tests yet',
      },
    ],
  }),
  record(WIRES, {
    result: 'not_fully_checked',
    passedCount: 0,
    unchecked: [{ taskId: 1, taskNumber: 1, title: 'Wire', reason: 'cannot try' }],
  }),
]

let fire = {}
let fail = {}
function emit(key, docs) {
  act(() => fire[key]?.({ docs: docs.map((d) => ({ id: d.id ?? d.lessonId, data: () => d })) }))
}
function showLessons(records = RECORDS) {
  emit('lessons', [MOON, COMETS, ROBOT, PIXEL, WIRES, DRAFT])
  emit('lessonLevels', [LEVEL])
  emit('classes', [])
  if (records) emit('lessonChecks', records)
}
async function openLevel(user) {
  await user.click(screen.getByRole('button', { name: /Python Explorers/ }))
}
const row = (title) => screen.getByRole('button', { name: new RegExp(title) }).closest('tr')

describe('lesson check badge', () => {
  beforeEach(() => {
    resetAdminSnapshots()
    vi.clearAllMocks()
    fire = {}
    fail = {}
    onSnapshot.mockImplementation((ref, ok, err) => {
      fire[ref.__collection] = ok
      fail[ref.__collection] = err
      return vi.fn()
    })
    vi.spyOn(window, 'open').mockImplementation(() => null)
  })
  afterEach(() => vi.restoreAllMocks())

  it('Fun moment: a tutor spots the lesson that failed and goes straight to the broken task', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    showLessons()
    expect(screen.getByText(/Last check: today, 03:40/)).toBeInTheDocument()
    expect(screen.getByText('2 not checked for class')).toBeInTheDocument()
    await openLevel(user)

    const comets = row('Counting Comets')
    expect(within(comets).getByText('Not checked for class')).toHaveClass('lesson-check--failed')
    expect(within(comets).getByText('1 task failed')).toBeInTheDocument()
    // Warn only: Launch still works.
    expect(within(comets).getByRole('link', { name: 'Launch as Teacher' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Counting Comets/ }))
    const card = screen.getByRole('region', { name: '1 task failed the check' })
    expect(card).toHaveTextContent('Task 3 · Count to ten')
    expect(card).toHaveTextContent('a child who gets it right still cannot pass')
    expect(card).toHaveTextContent('The child would see: "Use a for loop to count."')
    expect(card).toHaveTextContent('Checked today, 03:40')
    expect(card).toHaveTextContent('Not fully checked: task 5 (Electronics).')
    expect(card).not.toHaveTextContent('cannot try task')
    await user.click(within(card).getByRole('button', { name: 'Fix task 3 in Builder' }))
    expect(window.open).toHaveBeenCalledWith(
      expect.stringContaining('#/builder?load=counting-comets&task=3'),
      '_blank',
      'noopener,noreferrer'
    )
    // Edit in Builder makes way for Fix task 3; Share, Fork and Delete wait behind More.
    expect(screen.queryByRole('button', { name: /Edit in Builder/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Share Links' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /More: share, fork, delete/ }))
    expect(screen.getByRole('button', { name: 'Share Links' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
  })

  it('shows each state on its row, and none on a draft', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    showLessons()
    await openLevel(user)
    expect(within(row('Moon Base Greetings')).getByLabelText('Checked')).toBeInTheDocument()
    expect(within(row('Moon Base Greetings')).queryByText('Not checked for class')).toBeNull()
    const robot = row('Robot Choices')
    expect(within(robot).getByText('Not checked for class')).toHaveClass('lesson-check--changed')
    expect(within(robot).getByText('changed since')).toBeInTheDocument()
    const pixel = row('Pixel Pet Parade')
    expect(within(pixel).getByLabelText('Checked')).toBeInTheDocument()
    expect(within(pixel).getByText('2 tasks to try yourself')).toBeInTheDocument()
    const wires = row('Wire It Up')
    expect(within(wires).getByText('Check by hand')).toBeInTheDocument()
    expect(within(wires).queryByLabelText('Checked')).toBeNull()
    const draft = row('Secret Draft')
    expect(within(draft).queryByText(/checked|Check by hand/i)).toBeNull()
  })

  it('opens a changed lesson with Preview it yourself, and a partly checked one with Preview the lesson', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    showLessons()
    await openLevel(user)
    await user.click(screen.getByRole('button', { name: /Robot Choices/ }))
    const changed = screen.getByRole('region', { name: 'Changed since it was last checked' })
    expect(within(changed).getByRole('link', { name: /Preview it yourself/ })).toHaveAttribute(
      'href',
      'http://localhost/#/lesson/robot-choices?preview=true'
    )
    await user.click(screen.getByRole('button', { name: /Pixel Pet Parade/ }))
    const partly = screen.getByRole('region', { name: 'Passed. 2 tasks need your eyes' })
    expect(partly).toHaveTextContent(
      'Task 6 · Test your pet: the checker cannot press Run Tests yet'
    )
    expect(within(partly).getByRole('link', { name: /Preview the lesson/ })).toBeInTheDocument()
  })

  it('filters to the lessons not checked for class', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    showLessons()
    await user.click(screen.getByRole('button', { name: 'Not checked for class 2' }))
    await openLevel(user)
    expect(screen.getByRole('button', { name: /Counting Comets/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Robot Choices/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Moon Base Greetings/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'All 6' }))
    expect(screen.getByRole('button', { name: /Moon Base Greetings/ })).toBeInTheDocument()
  })

  it('keeps a flagged Solo Challenge under its level when the filter hides its parent', async () => {
    const user = userEvent.setup()
    // A companion often has no level of its own: it takes its parent's.
    const SOLO = {
      ...lesson('moon-base-solo', 1, 'Moon Base Solo'),
      levelId: undefined,
      levelRef: undefined,
      companionOf: MOON.id,
    }
    render(<LessonPanel />)
    emit('lessons', [MOON, COMETS, ROBOT, PIXEL, WIRES, DRAFT, SOLO])
    emit('lessonLevels', [LEVEL])
    emit('classes', [])
    emit('lessonChecks', RECORDS)
    await user.click(screen.getByRole('button', { name: 'Not checked for class 3' }))
    expect(screen.queryByRole('button', { name: /No level/ })).toBeNull()
    const level = screen.getByRole('button', { name: /Python Explorers/ })
    // The level's own count stays the level's; the flagged count covers the Solo Challenge.
    expect(level).toHaveTextContent('3 not checked for class')
    expect(level).toHaveTextContent('6 lessons')
    await openLevel(user)
    expect(screen.getByRole('button', { name: /Moon Base Solo/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Moon Base Greetings/ })).toBeNull()
  })

  it('says plainly when no lesson is waiting for a check', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    showLessons([MOON, COMETS, ROBOT, PIXEL, WIRES].map((l) => record(l)))
    await user.click(screen.getByRole('button', { name: 'Not checked for class 0' }))
    expect(screen.getByText('No lessons are marked Not checked for class.')).toBeInTheDocument()
    expect(screen.queryByText(/stage filter/)).toBeNull()
  })

  it('words one task and promises only the next check, never a nightly job', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    showLessons([
      ...RECORDS.filter((r) => r.lessonId !== PIXEL.id),
      record(PIXEL, {
        result: 'not_fully_checked',
        passedCount: 5,
        unchecked: [{ taskId: 6, taskNumber: 6, title: 'Test your pet', reason: 'cannot try' }],
      }),
    ])
    expect(screen.getByText(/Last check: today, 03:40/)).toBeInTheDocument()
    await openLevel(user)
    await user.click(screen.getByRole('button', { name: /Pixel Pet Parade/ }))
    expect(
      screen.getByRole('region', { name: 'Passed. 1 task needs your eyes' })
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Robot Choices/ }))
    const changed = screen.getByRole('region', { name: 'Changed since it was last checked' })
    expect(changed).toHaveTextContent('The next check will look at it again.')
    await user.click(screen.getByRole('button', { name: /Counting Comets/ }))
    const failed = screen.getByRole('region', { name: '1 task failed the check' })
    expect(failed).toHaveTextContent('After a fix, the next check will look at it again.')
    expect(document.body).not.toHaveTextContent(/[Tt]onight|nightly/)
  })

  it('stays calm before the rules are released: no badges and one line, never all unchecked', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    showLessons(null)
    act(() =>
      fail.lessonChecks?.(Object.assign(new Error('denied'), { code: 'permission-denied' }))
    )
    expect(screen.getByText('Lesson checks are not available yet.')).toBeInTheDocument()
    await openLevel(user)
    expect(screen.getByRole('button', { name: /Counting Comets/ })).toBeInTheDocument()
    expect(screen.queryByText('Not checked for class')).toBeNull()
    expect(screen.queryByRole('button', { name: /Not checked for class/ })).toBeNull()
  })

  it('deleting a lesson in Admin removes its check record too', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<LessonPanel />)
    showLessons()
    await openLevel(user)
    await user.click(screen.getByRole('button', { name: /Counting Comets/ }))
    await user.click(screen.getByRole('button', { name: /More: share, fork, delete/ }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(deleteDoc).toHaveBeenCalledWith({
      __collection: 'lessonChecks',
      __id: 'counting-comets',
    })
    expect(deleteDoc).toHaveBeenCalledWith({ __collection: 'lessons', __id: 'counting-comets' })
    expect(deleteDoc).not.toHaveBeenCalledWith(
      expect.objectContaining({ __id: 'moon-base-greetings' })
    )
  })

  it('never keeps an old tick when the last check could not finish, and dates checks honestly', async () => {
    const user = userEvent.setup()
    const EARLIER = NIGHT - 3 * 864e5
    const day = new Date(EARLIER).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    render(<LessonPanel />)
    showLessons([
      ...RECORDS.filter((r) => r.lessonId !== MOON.id && r.lessonId !== PIXEL.id),
      record(MOON, { checkedAt: EARLIER, attempt: { at: NIGHT, error: 'browser closed' } }),
      // An --only run today must not make the whole list look checked today.
      record(PIXEL, { checkedAt: NIGHT + 36e5 }),
    ])
    expect(screen.getByText(`Checked from ${day}, 03:40 to today, 04:40`)).toBeInTheDocument()
    expect(screen.queryByText(/Last check:/)).toBeNull()
    await openLevel(user)
    const moon = row('Moon Base Greetings')
    expect(within(moon).queryByLabelText('Checked')).toBeNull()
    expect(within(moon).getByText('Not checked for class')).toHaveClass('lesson-check--unfinished')
    expect(within(moon).getByText('the last check could not finish')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Moon Base Greetings/ }))
    const card = screen.getByRole('region', { name: 'The last check could not finish' })
    expect(card).toHaveTextContent('Earlier result: all tasks passed.')
    expect(card).not.toHaveTextContent('browser closed')
  })

  it('shows no badges before any lesson check has run', async () => {
    const user = userEvent.setup()
    render(<LessonPanel />)
    showLessons([])
    expect(screen.getByText('No lesson check has run yet.')).toBeInTheDocument()
    await openLevel(user)
    expect(screen.queryByText('Not checked for class')).toBeNull()
    await user.click(screen.getByRole('button', { name: /Counting Comets/ }))
    expect(screen.getByRole('button', { name: /Edit in Builder/ })).toBeInTheDocument()
  })
})
