// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ records: new Map(), set: vi.fn(), deleted: [] }))

function mockCollection(path) {
  return {
    doc: (id) => ({
      get: async () => {
        const data = state.records.get(`${path}/${id}`)
        return { exists: data != null, id, data: () => data }
      },
      set: async (value) => {
        state.set(path, id, value)
        state.records.set(`${path}/${id}`, value)
      },
      delete: async () => {
        state.deleted.push(`${path}/${id}`)
        state.records.delete(`${path}/${id}`)
      },
      collection: (child) => mockCollection(`${path}/${id}/${child}`),
    }),
    get: async () => {
      const prefix = `${path}/`
      const docs = [...state.records.keys()]
        .filter((key) => key.startsWith(prefix) && !key.slice(prefix.length).includes('/'))
        .map((key) => ({
          id: key.slice(prefix.length),
          data: () => state.records.get(key),
          ref: { delete: async () => state.deleted.push(key) && state.records.delete(key) },
        }))
      return { docs, size: docs.length }
    },
  }
}

vi.mock('./firebase.mjs', () => ({
  db: { collection: (name) => mockCollection(name) },
}))

import yaml from 'js-yaml'
import {
  buildLessonListRows,
  deleteLesson,
  getLesson,
  getSessionShareLinks,
  listLessons,
  publishYamlLesson,
  shareLinksFromReports,
  summariseSessionReports,
  summariseTimingRuns,
  upsertLesson,
} from './lessons.mjs'

const draft = {
  id: 'cli-draft',
  type: 'python',
  title: 'CLI draft',
  description: 'In progress',
  draft: true,
  tasks: [{ id: 41, title: 'First task', intent: 'Create a simple variable.' }],
}

describe('CLI draft lesson upsert', () => {
  beforeEach(() => {
    state.records.clear()
    state.set.mockReset()
    state.deleted.length = 0
  })

  it('creates and updates an incomplete YAML-shaped draft while preserving task identity and audit fields', async () => {
    const created = await upsertLesson(draft)
    expect(created).toMatchObject({ success: true, version: 1, noOp: false })
    const stored = state.records.get('lessons/cli-draft')
    expect(stored).toMatchObject({
      draft: true,
      version: 1,
      tasks: [{ id: 41, intent: draft.tasks[0].intent }],
    })

    const updated = await upsertLesson({
      ...draft,
      tasks: [{ ...draft.tasks[0], intent: 'Create and print a simple variable.' }],
    })
    expect(updated).toMatchObject({ success: true, version: 2, noOp: false })
    const changed = state.records.get('lessons/cli-draft').tasks[0]
    expect(changed.id).toBe(41)
    expect(changed.intentLastChangedAt).toEqual(expect.any(String))
    expect(changed.taskLastChangedAt).toBe(stored.tasks[0].taskLastChangedAt)
  })

  it('does not write a new version for a no-op upsert', async () => {
    await upsertLesson(draft)
    const result = await upsertLesson(draft)
    expect(result).toMatchObject({ success: true, version: 1, noOp: true })
    expect(state.set).toHaveBeenCalledTimes(1)
  })

  it('refuses final publishing while a lesson remains a draft', async () => {
    const yaml = `
id: cli-draft
type: python
title: CLI draft
description: In progress
draft: true
tasks:
  - title: First task
    intent: Create a simple variable.
`
    const result = await publishYamlLesson(yaml)
    expect(result.success).toBe(false)
    expect(result.errors).toContain(
      'Draft lessons cannot be published. Clear draft only after full validation passes.'
    )
    expect(state.set).not.toHaveBeenCalled()
  })
})

describe('CLI lesson Firestore encoding', () => {
  beforeEach(() => {
    state.records.clear()
    state.set.mockReset()
    state.deleted.length = 0
  })

  // Deep enough that a raw object tree would exceed Firestore's 20-level nesting cap.
  function deepBlocks(depth) {
    let block = { type: 'motion_movesteps', fields: { STEPS: 10 } }
    for (let i = 0; i < depth; i++) block = { type: 'motion_movesteps', next: { block } }
    return { blocks: { languageVersion: 0, blocks: [block] } }
  }

  const scratchLesson = {
    id: 'deep-scratch',
    type: 'composed',
    title: 'Deep Scratch',
    description: 'A long script',
    tasks: [{ id: 1, moduleType: 'scratch', title: 'Move', starterBlocks: deepBlocks(30) }],
  }

  it('stores Scratch block trees as JSON strings, like the web app', async () => {
    const result = await upsertLesson(scratchLesson)
    expect(result.success).toBe(true)
    const stored = state.records.get('lessons/deep-scratch')
    expect(typeof stored.tasks[0].starterBlocks).toBe('string')
    expect(JSON.parse(stored.tasks[0].starterBlocks)).toEqual(scratchLesson.tasks[0].starterBlocks)
  })

  it('decodes stored block strings on read, so re-publishing unchanged work is a no-op', async () => {
    await upsertLesson(scratchLesson)
    const read = await getLesson('deep-scratch')
    expect(read.tasks[0].starterBlocks).toEqual(scratchLesson.tasks[0].starterBlocks)

    const republished = await upsertLesson(scratchLesson)
    expect(republished).toMatchObject({ success: true, noOp: true })
    expect(state.set).toHaveBeenCalledTimes(1)
  })

  const pythonLesson = {
    id: 'sealed-python',
    type: 'python',
    title: 'Sealed',
    description: 'Answers are sealed',
    tasks: [
      {
        id: 1,
        title: 'Say hi',
        explainer: 'Print hi',
        starterCode: '# start',
        completeCode: 'print("SECRET-ANSWER")',
        check: { type: 'output', operator: 'contains', value: 'SECRET-ANSWER' },
      },
    ],
  }

  it('seals task answers on write and unseals them on read (verify sees plain content)', async () => {
    const result = await upsertLesson(pythonLesson)
    expect(result.success).toBe(true)
    const stored = state.records.get('lessons/sealed-python')
    expect(JSON.stringify(stored)).not.toContain('SECRET-ANSWER')
    expect(stored.tasks[0]._sealed).toMatch(/^v1:/)
    expect(stored.tasks[0].starterCode).toBe('# start')

    const read = await getLesson('sealed-python')
    expect(read.tasks[0]).toMatchObject(pythonLesson.tasks[0])
    expect(read.tasks[0]._sealed).toBeUndefined()
    expect(await upsertLesson(pythonLesson)).toMatchObject({ success: true, noOp: true })
    expect(state.set).toHaveBeenCalledTimes(1)
  })

  it('converts a lesson stored before sealing on an unchanged republish, without a new version', async () => {
    await upsertLesson(pythonLesson)
    const { tasks, ...stored } = state.records.get('lessons/sealed-python')
    const [{ _sealed, ...plainTask }] = tasks
    state.records.set('lessons/sealed-python', {
      ...stored,
      tasks: [{ ...plainTask, ...pythonLesson.tasks[0] }],
    })
    state.set.mockReset()

    const result = await upsertLesson(pythonLesson)
    expect(result).toMatchObject({ success: true, noOp: true, version: stored.version })
    expect(state.set).toHaveBeenCalledTimes(1)
    const resealed = state.records.get('lessons/sealed-python')
    expect(JSON.stringify(resealed)).not.toContain('SECRET-ANSWER')
    expect(resealed.version).toBe(stored.version)
  })

  it('clears session reports, feedback and review notes when deleting a lesson, like the web app', async () => {
    await upsertLesson(scratchLesson)
    state.records.set('lessons/deep-scratch/sessionReports/r1', { id: 'r1' })
    state.records.set('lessons/deep-scratch/feedback/f1', { id: 'f1' })
    state.records.set('lessons/deep-scratch/reviewNotes/n1', { status: 'done' })

    const result = await deleteLesson('deep-scratch')

    expect(result).toMatchObject({
      success: true,
      cleared: { reportsDeleted: 1, feedbackDeleted: 1, reviewNotesDeleted: 1 },
    })
    expect(state.deleted).toEqual(
      expect.arrayContaining([
        'lessons/deep-scratch/sessionReports/r1',
        'lessons/deep-scratch/feedback/f1',
        'lessons/deep-scratch/reviewNotes/n1',
        'lessons/deep-scratch',
      ])
    )
  })

  it('removes the lesson check record with the lesson, and only that lesson’s (forks keep theirs)', async () => {
    await upsertLesson(scratchLesson)
    state.records.set('lessonChecks/deep-scratch', { result: 'ready' })
    state.records.set('lessonChecks/deep-scratch-maple', { result: 'ready' })

    const result = await deleteLesson('deep-scratch')

    expect(result.cleared).toMatchObject({ lessonCheckDeleted: true })
    expect(state.records.has('lessonChecks/deep-scratch')).toBe(false)
    expect(state.records.has('lessonChecks/deep-scratch-maple')).toBe(true)
    expect(state.deleted).not.toContain('lessonChecks/deep-scratch-maple')
  })

  it('deleting a fork removes only the fork’s check record', async () => {
    await upsertLesson({ ...scratchLesson, id: 'deep-scratch-maple' })
    state.records.set('lessonChecks/deep-scratch', { result: 'ready' })
    state.records.set('lessonChecks/deep-scratch-maple', { result: 'ready' })

    await deleteLesson('deep-scratch-maple')

    expect(state.records.has('lessonChecks/deep-scratch-maple')).toBe(false)
    expect(state.records.has('lessonChecks/deep-scratch')).toBe(true)
  })
})

describe('CLI lessonNumber', () => {
  beforeEach(() => {
    state.records.clear()
    state.set.mockReset()
    state.deleted.length = 0
  })

  const numberedDraft = {
    ...draft,
    id: 'numbered-draft',
    levelId: 'python-level-1',
    lessonNumber: 9,
  }

  it('stores lessonNumber on upsert and keeps it on a new version that sets it again', async () => {
    await upsertLesson(numberedDraft)
    expect(state.records.get('lessons/numbered-draft').lessonNumber).toBe(9)

    const updated = await upsertLesson({ ...numberedDraft, title: 'Renamed draft' })
    expect(updated).toMatchObject({ success: true, version: 2 })
    expect(state.records.get('lessons/numbered-draft')).toMatchObject({
      lessonNumber: 9,
      title: 'Renamed draft',
    })
  })

  it('keeps a stored lessonNumber when a new version leaves the field out', async () => {
    await upsertLesson(numberedDraft)
    const { lessonNumber: _omitted, ...withoutNumber } = numberedDraft
    const result = await upsertLesson({ ...withoutNumber, title: 'New version' })
    expect(result).toMatchObject({ success: true, version: 2 })
    expect(state.records.get('lessons/numbered-draft').lessonNumber).toBe(9)
  })

  it('rejects an invalid lessonNumber without writing', async () => {
    const result = await upsertLesson({ ...numberedDraft, lessonNumber: 0 })
    expect(result.success).toBe(false)
    expect(result.errors).toContain(
      'lessonNumber must be a positive whole number (1, 2, 3 …) when provided'
    )
    expect(state.set).not.toHaveBeenCalled()
  })

  it('returns lessonNumber from lessons get (null when unset)', async () => {
    await upsertLesson(numberedDraft)
    await upsertLesson(draft)
    await expect(getLesson('numbered-draft')).resolves.toMatchObject({ lessonNumber: 9 })
    await expect(getLesson('cli-draft')).resolves.toMatchObject({ lessonNumber: null })
  })

  // The request's example: a lesson, its Solo Challenge, and a Solo Project after Lesson 6.
  const listFixture = [
    {
      id: 'z5h1q9vb4e',
      title: 'Solo Project 1',
      type: 'python',
      soloOnly: true,
      levelId: 'python-level-1',
      lessonNumber: 6,
    },
    {
      id: 'm8d2r6tw1c',
      title: 'Boolean Flags — Solo Challenge',
      type: 'python',
      soloOnly: true,
      companionOf: 'k3f9x2qp7a',
    },
    {
      id: 'k3f9x2qp7a',
      title: 'Boolean Flags',
      type: 'python',
      levelId: 'python-level-1',
      lessonNumber: 9,
    },
    {
      id: 'a-lesson-six',
      title: 'Lesson Six',
      type: 'python',
      levelId: 'python-level-1',
      lessonNumber: 6,
    },
    {
      id: 'l2-first',
      title: 'Level two',
      type: 'python',
      levelId: 'python-level-2',
      lessonNumber: 1,
    },
    { id: 'no-level', title: 'Aaa no level', type: 'python' },
  ]

  it('lists lessons by level order, then lessonNumber, with companions after their parent', async () => {
    for (const item of listFixture) state.records.set(`lessons/${item.id}`, item)
    // Level 2 is stored first but ordered after Level 1.
    state.records.set('lessonLevels/python-level-2', { title: 'Level 2', order: 2 })
    state.records.set('lessonLevels/python-level-1', { title: 'Level 1', order: 1 })

    const rows = await listLessons()
    expect(rows.map((row) => row.id)).toEqual([
      'a-lesson-six',
      'z5h1q9vb4e',
      'k3f9x2qp7a',
      'm8d2r6tw1c',
      'l2-first',
      'no-level',
    ])
  })

  it('includes lessonNumber and companionOf on every list row (JSON and YAML)', async () => {
    for (const item of listFixture) state.records.set(`lessons/${item.id}`, item)

    const rows = await listLessons()
    for (const row of rows) {
      expect(row).toHaveProperty('lessonNumber')
      expect(row).toHaveProperty('companionOf')
      expect(row).not.toHaveProperty('levelRef')
    }
    expect(rows.find((row) => row.id === 'k3f9x2qp7a')).toMatchObject({
      lessonNumber: 9,
      companionOf: null,
      soloOnly: false,
    })
    expect(rows.find((row) => row.id === 'm8d2r6tw1c')).toMatchObject({
      lessonNumber: null,
      companionOf: 'k3f9x2qp7a',
      soloOnly: true,
    })

    const json = JSON.parse(JSON.stringify(rows))
    expect(json[0]).toEqual(expect.objectContaining({ lessonNumber: 6, companionOf: null }))
    const yamlRows = yaml.load(yaml.dump(rows))
    expect(yamlRows.find((row) => row.id === 'm8d2r6tw1c')).toMatchObject({
      lessonNumber: null,
      companionOf: 'k3f9x2qp7a',
    })
  })

  it('buildLessonListRows reports an invalid stored lessonNumber as null', () => {
    const rows = buildLessonListRows([
      { id: 'bad', data: { title: 'Bad', lessonNumber: '3' } },
      { id: 'good', data: { title: 'Good', lessonNumber: 3 } },
    ])
    expect(rows.map((row) => [row.id, row.lessonNumber])).toEqual([
      ['good', 3],
      ['bad', null],
    ])
  })
})

describe('CLI sessions share-links', () => {
  const report = {
    lessonId: 'L1',
    lessonTitle: 'Name Tags',
    sessionId: '1760976000000',
    startedAt: 1760976000000,
    shareLinks: [
      {
        studentKey: 's_abc',
        kind: 'python',
        taskId: 3,
        taskTitle: 'Hello',
        shareId: 'id1',
        url: 'https://x/#/share/id1',
        expiresAt: 1763568000000,
      },
      { studentKey: 's_def', error: 'too big' },
    ],
  }

  it('lists made links with ISO dates and counts the ones not made', () => {
    expect(shareLinksFromReports([report, { sessionId: 'old', startedAt: 1 }])).toEqual([
      {
        lessonId: 'L1',
        lessonTitle: 'Name Tags',
        sessionId: '1760976000000',
        sessionStartedAt: '2025-10-20T16:00:00.000Z',
        links: [
          {
            studentKey: 's_abc',
            kind: 'python',
            taskTitle: 'Hello',
            url: 'https://x/#/share/id1',
            expiresAt: '2025-11-19T16:00:00.000Z',
          },
        ],
        notMade: 1,
      },
    ])
  })

  it('reads one session by id and needs a lesson or --since', async () => {
    state.records.set('lessons/L1/sessionReports/1760976000000', report)
    const rows = await getSessionShareLinks({ lessonId: 'L1', session: '1760976000000' })
    expect(rows[0].links).toHaveLength(1)
    await expect(getSessionShareLinks({})).rejects.toThrow(/lesson id or --since/)
    await expect(getSessionShareLinks({ since: 'nope' })).rejects.toThrow(/Bad --since/)
  })
})

describe('summariseSessionReports', () => {
  it('lists newest first and filters by --since', () => {
    const docs = [
      { id: '1000', startedAt: 1000, endedAt: 2000, students: [{}, {}] },
      { id: '5000', startedAt: 5000, endedAt: 6000, students: [{}] },
    ]
    expect(summariseSessionReports(docs).map((r) => r.startedAt)).toEqual([5000, 1000])
    expect(summariseSessionReports(docs)[1].studentCount).toBe(2)
    expect(summariseSessionReports(docs, { since: new Date(3000).toISOString() })).toHaveLength(1)
    expect(() => summariseSessionReports(docs, { since: 'nope' })).toThrow(/Bad --since/)
  })
})

describe('summariseTimingRuns', () => {
  const docs = [
    {
      id: 'a',
      finishedAt: 1000,
      totalSeconds: 60,
      tasks: [{ taskId: 't1', seconds: 60, visits: 1 }],
    },
    { id: 'b', finishedAt: 5000, totalSeconds: 90, lessonTitle: 'L', tasks: [] },
  ]

  it('lists newest first with per-task seconds', () => {
    const runs = summariseTimingRuns(docs)
    expect(runs.map((r) => r.runId)).toEqual(['b', 'a'])
    expect(runs[1].tasks[0]).toMatchObject({ taskId: 't1', seconds: 60, visits: 1 })
  })

  it('returns only the newest run with latest', () => {
    expect(summariseTimingRuns(docs, { latest: true }).map((r) => r.runId)).toEqual(['b'])
  })
})
