// The fun moment (Ryan, 31 Dec: "yes badges 1 2 3"): with Auto-award on, a child who does the
// thing gets the badge with nobody clicking, and a child whose tutor did it does not. Realistic
// `sessions/{lessonId}` snapshots through the live timelines, the rules and pickAutoAwards.
import { describe, expect, it } from 'vitest'
import { evaluateBadgeRules } from '../evaluate.js'
import { buildLiveTimelines, liveBadgeLesson } from '../liveTimeline.js'
import { pickAutoAwards } from '../../app/hooks/useBadgeSuggestions.js'
import nextWord from '../../activities/next_word/definition.js'

const quiz = (id, extra = {}) => ({
  id,
  title: `Question ${id}`,
  taskType: 'quiz',
  quizType: 'multiple_choice',
  check: { type: 'answer_equals', value: 'a' },
  ...extra,
})
const code = (id, title, extra = {}) => ({
  id,
  title,
  taskActivity: 'Code Task',
  check: { type: 'output', operator: 'contains', value: 'hi' },
  ...extra,
})

const LESSON = {
  id: 'auto-badges',
  type: 'python',
  title: 'Auto badges',
  tasks: [
    { id: 1, title: 'Welcome', taskType: 'information', informationType: 'introduction' },
    {
      id: 'g1',
      type: 'group',
      title: 'Remember print()?',
      subtasks: [
        {
          id: 2,
          title: 'Last time',
          taskType: 'information',
          informationType: 'recap',
          leftContent: '## What we will recap',
          explainer: 'print()',
        },
        quiz(3),
        quiz(4),
        quiz(5, { priority: 'optional' }),
      ],
    },
    { id: 6, title: 'How sure are you?', taskType: 'quiz', quizType: 'confidence' },
    code(7, 'Print a name'),
    { id: 8, title: 'Guess the word', taskType: 'activity', activityType: 'next_word', guesses: 2 },
    // Make It Your Own: no check, so no attempt is ever logged for it.
    code(9, 'Your own greeting', { check: undefined, priority: 'optional' }),
  ],
}

let seq = 0
const entry = (submission, at, passed = true, extra = {}) => {
  seq += 1
  return [
    `-N${String(seq).padStart(4, '0')}`,
    {
      submission: typeof submission === 'string' ? submission : JSON.stringify(submission),
      passed,
      attemptNumber: 1,
      retries: 0,
      loggedAt: at,
      ...(passed ? { passedAt: at } : {}),
      ...extra,
    },
  ]
}
const log = (...entries) => Object.fromEntries(entries)
const guessed = (right) =>
  nextWord.serializeShared({
    ...nextWord.initialState(LESSON.tasks[4]),
    guesses: 2,
    right,
    history: right === 2 ? 'rr' : 'rw',
  })

// Everything in the lesson, done by the child themselves.
const everything = () => ({
  3: log(entry('a', 30)),
  4: log(entry('a', 40)),
  5: log(entry('a', 50)),
  6: log(entry(3, 60)),
  7: log(
    entry('prnt("hi")', 70, false, { error: 'NameError' }),
    entry('print("h")', 71, false),
    entry('print("hi")', 72)
  ),
  8: log(entry(guessed(2), 80)),
})

function autoAwards(session, lesson = LESSON) {
  const suggestions = evaluateBadgeRules({
    timelines: buildLiveTimelines({ session, lesson }),
    lesson: liveBadgeLesson(lesson),
    decisions: session.badges ?? {},
    options: { currentTaskId: session.currentTaskId, sessionEnded: session.state === 'ended' },
  })
  return pickAutoAwards(suggestions).map((s) => s.badgeId)
}

function classWith(attempts, rest = {}) {
  return {
    state: 'active',
    currentTaskId: 8,
    students: { alex: { displayName: 'Alex' } },
    attemptLog: { alex: attempts },
    studentSignals: { alex: { firstEdits: { 9: { elapsedMs: 60000, at: 90 } } } },
    ...rest,
  }
}

describe('badges a child earns with nobody clicking', () => {
  it('awards all six of these to a child who did everything themselves', () => {
    expect(autoAwards(classWith(everything()))).toEqual(
      expect.arrayContaining([
        'code_fixer',
        'persistence',
        'perfect_round',
        'recap_hero',
        'honest_check_in',
        'finisher',
      ])
    )
  })

  it('gives none for the task when the tutor edited it, passed it or showed the answer', () => {
    const forTask7 = ['code_fixer', 'persistence', 'honest_check_in', 'finisher']
    const edited = everything()
    edited[7] = log(
      entry('prnt("hi")', 70, false, { error: 'NameError' }),
      entry('print("h")', 71, false),
      entry('print("hi")', 72, true, { teacherAssisted: true })
    )
    const signals = { firstEdits: { 9: { elapsedMs: 60000, at: 90 } } }
    const cases = {
      edited: classWith(edited),
      passed: classWith(everything(), {
        overrideLog: { alex: { 7: { taskId: 7, overriddenAt: 71, source: 'teacher' } } },
      }),
      shown: classWith(everything(), {
        studentSignals: { alex: { ...signals, completeShown: { 7: { at: 71, via: 'show' } } } },
      }),
      pasted: classWith(everything(), {
        students: { alex: { pasteLog: { 7: { count: 1, firstAt: 71 } } } },
      }),
    }
    for (const [name, session] of Object.entries(cases)) {
      const awarded = autoAwards(session)
      expect(
        awarded.filter((id) => forTask7.includes(id)),
        name
      ).toEqual([])
      expect(awarded, name).toContain('recap_hero')
    }
  })

  // The child typed one '#' and the tutor wrote the rest: no check, so no attempt says so.
  it('Finisher is not earned when the tutor edited a task with no check', () => {
    const session = classWith(everything(), {
      students: { alex: { teacherEditedTasks: { 9: true } } },
    })
    const awarded = autoAwards(session)
    expect(awarded).not.toContain('finisher')
    expect(awarded).toContain('recap_hero')
  })

  // One keystroke is all a task with no check shows: the tutor may still write the rest, or a
  // big paste may follow, and an award can't be taken back by either.
  it('holds Finisher while the class is still on a task with no check', () => {
    const session = classWith(everything(), { currentTaskId: 9 })
    const awarded = autoAwards(session)
    expect(awarded).not.toContain('finisher')
    expect(awarded).toContain('recap_hero')
    // Still suggested, for the tutor to award by hand.
    const suggested = evaluateBadgeRules({
      timelines: buildLiveTimelines({ session, lesson: LESSON }),
      lesson: liveBadgeLesson(LESSON),
      options: { currentTaskId: 9 },
    }).map((s) => s.badgeId)
    expect(suggested).toContain('finisher')
  })

  it('gives it when the class moves off that task, or the session ends on it', () => {
    // Moving on records every unpassed student, after their edit.
    const moved = classWith(everything(), {
      overrideLog: { alex: { 9: { taskId: 9, overriddenAt: 99, source: 'class_advance' } } },
    })
    expect(autoAwards(moved)).toContain('finisher')
    const ended = classWith(everything(), { currentTaskId: 9, state: 'ended' })
    expect(autoAwards(ended)).toContain('finisher')
    const helped = { alex: { teacherEditedTasks: { 9: true } } }
    expect(autoAwards({ ...ended, students: helped })).not.toContain('finisher')
  })

  it('Finisher waits for the optional tasks and the ones with no check', () => {
    const skipped = everything()
    delete skipped[5]
    expect(autoAwards(classWith(skipped))).not.toContain('finisher')
    expect(autoAwards(classWith(everything(), { studentSignals: null }))).not.toContain('finisher')
  })

  it('Recap Hero needs every core recap question right first time', () => {
    const slip = everything()
    slip[4] = log(entry('b', 40, false), entry('a', 41))
    expect(autoAwards(classWith(slip))).not.toContain('recap_hero')
  })

  it('Recap Hero is not for a slide that only says "recap" in its body text', () => {
    const lesson = structuredClone(LESSON)
    lesson.tasks[1].subtasks[0].leftContent = '## New today\n\nNo recap this week.'
    expect(autoAwards(classWith(everything()), lesson)).not.toContain('recap_hero')
  })

  it('Honest Check-in reads the rating the child settled on before the pass', () => {
    const sure = everything()
    sure[6] = log(entry(3, 60), entry(9, 61))
    expect(autoAwards(classWith(sure))).not.toContain('honest_check_in')
    const after = everything()
    after[6] = log(entry(3, 200))
    expect(autoAwards(classWith(after))).not.toContain('honest_check_in')
  })

  it('leaves a sandbox fix for the tutor, but not the task fix that follows it', () => {
    const sandbox = {
      session: {
        runsLog: [
          { at: 5, error: 'NameError', submissionHash: 'x' },
          { at: 6, error: false, submissionHash: 'y' },
        ],
      },
    }
    const only = classWith({}, { studentSignals: { alex: { sandbox } } })
    expect(autoAwards(only)).not.toContain('code_fixer')
    const both = classWith(everything(), { studentSignals: { alex: { sandbox } } })
    expect(autoAwards(both)).toContain('code_fixer')
  })
})

describe('Finisher and Honest Check-in on unchecked and tested tasks', () => {
  const tested = (extra = {}) => ({
    ...LESSON,
    tasks: LESSON.tasks.map((t) =>
      t.id === 7 ? { ...t, check: undefined, tests: [{ name: 'a' }], ...extra } : t
    ),
  })

  it('a task with tests needs them to pass, not one edit', () => {
    const attempts = everything()
    attempts[7] = log(entry('print("h")', 71, false))
    const session = classWith(attempts, {
      studentSignals: {
        alex: {
          firstEdits: {
            7: { elapsedMs: 60000, at: 70 },
            9: { elapsedMs: 60000, at: 90 },
          },
        },
      },
    })
    const awarded = autoAwards(session, tested())
    expect(awarded).not.toContain('finisher')
    expect(awarded).not.toContain('honest_check_in')
  })

  it('passing the tests counts for both', () => {
    const awarded = autoAwards(classWith(everything()), tested())
    expect(awarded).toEqual(expect.arrayContaining(['finisher', 'honest_check_in']))
  })

  it('a paste on an unchecked task after the first keystroke voids Finisher', () => {
    const session = classWith(everything(), {
      students: { alex: { pasteLog: { 9: { count: 1, firstAt: 95 } } } },
    })
    expect(autoAwards(session)).not.toContain('finisher')
  })
})
