// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { buildLessonFork, classOpenTo, makeClassRecord, makeForkLessonId } from '../lessonForks'

describe('lesson fork helpers', () => {
  it('builds deterministic class fork ids and titles', () => {
    expect(makeForkLessonId('python-l3-09', 'Maple Class')).toBe('python-l3-09-maple-class')
    expect(makeClassRecord({ name: 'Maple Class' })).toMatchObject({
      id: 'maple-class',
      name: 'Maple Class',
      archived: false,
    })
  })

  it('copies a stock lesson as a published class fork with task lineage', () => {
    const fork = buildLessonFork(
      {
        id: 'python-l3-09',
        title: 'Dictionaries',
        type: 'python',
        description: 'Practice dictionaries',
        stage: 'published',
        tasks: [
          { id: 1, title: 'Intro', taskType: 'information', explainer: 'Hi' },
          {
            id: 'g-1',
            type: 'group',
            title: 'Practice',
            subtasks: [{ id: 2, title: 'Code', starterCode: '' }],
          },
        ],
      },
      { id: 'maple', name: 'Maple' },
      123
    )

    expect(fork).toMatchObject({
      id: 'python-l3-09-maple',
      title: 'Dictionaries - Maple',
      stage: 'published',
      fork: {
        sourceLessonId: 'python-l3-09',
        classId: 'maple',
        className: 'Maple',
        createdAt: 123,
        updatedAt: 123,
        taskLinks: [
          { taskId: 1, sourceTaskId: 1, relation: 'copied' },
          { taskId: 2, sourceTaskId: 2, relation: 'copied' },
        ],
      },
    })
  })
})

describe('class tutors (tutor privacy)', () => {
  const maple = { id: 'maple', name: 'Maple', tutorIds: ['tutor-a'] }
  const oak = { id: 'oak', name: 'Oak' }

  it('opens a class to an admin, and to a tutor only when named in tutorIds', () => {
    expect(classOpenTo(maple, { uid: 'ryan', isAdmin: true })).toBe(true)
    expect(classOpenTo(oak, { uid: 'ryan', isAdmin: true })).toBe(true)
    expect(classOpenTo(maple, { uid: 'tutor-a' })).toBe(true)
    expect(classOpenTo(maple, { uid: 'tutor-b' })).toBe(false)
    expect(classOpenTo(oak, { uid: 'tutor-a' })).toBe(false)
    expect(classOpenTo(maple, { uid: null })).toBe(false)
  })

  it('never writes tutorIds through a class record, so saving a class keeps its tutors', () => {
    expect(makeClassRecord({ ...maple })).not.toHaveProperty('tutorIds')
  })
})
