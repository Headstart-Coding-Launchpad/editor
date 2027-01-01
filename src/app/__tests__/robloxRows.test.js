import { describe, expect, it } from 'vitest'
import { gradePanelWork, robloxRow, robloxTaskLine } from '../robloxRows.js'

const lesson = {
  id: 'pads',
  type: 'composed',
  tasks: [
    {
      id: 1,
      taskType: 'quiz',
      title: 'Recap',
      options: [
        { id: 'a', text: '`WalkSpeed = 40`' },
        { id: 'b', text: 'JumpPower = 40' },
      ],
      check: { type: 'answer_equals', value: 'a' },
    },
    { id: 2, taskType: 'information', title: 'Watch', explainer: 'A property is a fact.' },
    {
      id: 3,
      moduleType: 'roblox',
      title: 'Speed',
      steps: [{ text: 'Open' }, { text: 'Type' }, { text: 'Play' }],
    },
    {
      id: 4,
      taskType: 'quiz',
      quizType: 'short_answer',
      title: 'Prove it',
      check: { type: 'answer_contains', value: 'fast' },
    },
  ],
}
const [quiz, info, studio, short] = lesson.tasks
const panel = (over) => ({ anonymousId: 'm', client: 'studio', online: true, ...over })
const web = (over) => ({ anonymousId: 'l', online: true, ...over })
const online = { status: 'online', presence: 'online', stuck: null }
const row = (student, task, state = online) => robloxRow(student, { lesson, task, state })

describe('robloxRow on a Roblox task', () => {
  it('shows the steps ticked and Says done, not Finished', () => {
    // Firebase gives a list back for small number keys, and an object otherwise.
    const steps = [null, null, null, { ticks: [true, true, false] }]
    expect(row(panel({ panelSteps: steps }), studio)).toMatchObject({
      stub: '2/3 steps',
      state: { status: 'online' },
      words: { text: '' },
    })
    const done = panel({ panelSteps: { 3: { ticks: [true, true, true], doneAt: 5 } } })
    expect(row(done, studio)).toMatchObject({
      stub: '3/3 steps',
      state: { status: 'says_done' },
      words: { text: 'Says done' },
    })
  })

  it('says where a stuck child is, and help beats Says done', () => {
    const help = { status: 'help', presence: 'online' }
    const at = (ticks, doneAt = null) =>
      row(panel({ needsHelp: true, panelSteps: { 3: { ticks, doneAt } } }), studio, help)
    expect(at([true, false, false]).note).toBe('Stuck after step 1 of 3')
    expect(at([false, false, false]).note).toBe('Stuck at step 1 of 3')
    expect(at([true, true, true], 5)).toMatchObject({
      note: 'All 3 steps ticked',
      state: { status: 'help' },
    })
    expect(at([true, true, true], 5).words).toBeUndefined()
  })

  it('says a website student is on the website, and never Away: they are in Studio', () => {
    const away = { status: 'away', presence: 'away', stuck: null }
    expect(row(web({ windowFocused: false }), studio, away)).toMatchObject({
      stub: 'on the website',
      state: { status: 'online', presence: 'online' },
    })
  })
})

describe('robloxRow on a Roblox task with a check', () => {
  const task = { ...studio, check: { type: 'script_no_error', script: 'PadScript' } }
  const child = (over) => panel({ panelVersion: '1.3', ...over })
  const at = (over, status) => row(child(over), task, { status, presence: 'online', stuck: null })

  it('says how the check went, as on the website', () => {
    expect(at({}, 'online')).toMatchObject({ stub: '0/3 steps', words: { text: '' } })
    expect(at({ checkPassed: false }, 'failed')).toMatchObject({ words: { text: 'Not yet' } })
    const typo = 'Line 5 has a typo. Look for a missing bracket or quote.'
    expect(at({ checkPassed: false, lastRunError: typo }, 'error')).toMatchObject({
      words: { text: 'Typo', title: typo },
    })
    const panelSteps = { 3: { ticks: [true, true, false], doneAt: 5 } }
    const passed = { state: { status: 'finished' }, stub: '2/3 steps', words: { text: 'Passed' } }
    expect(at({ checkPassed: true, panelSteps }, 'finished')).toMatchObject(passed)
    // Back on the task later: the check fields are gone, the pass is not.
    expect(at({ panelSteps }, 'online')).toMatchObject(passed)
    expect(at({ needsHelp: true }, 'help')).toMatchObject({ note: 'Stuck at step 1 of 3' })
  })

  it('keeps Says done for an older panel, which cannot check', () => {
    const panelSteps = { 3: { ticks: [true, true, true], doneAt: 5 } }
    expect(at({ panelVersion: '1.2', panelSteps }, 'online').words.text).toBe('Says done')
  })

  it('counts who passed in the task list', () => {
    const students = [child({ panelSteps: { 3: { ticks: [true], doneAt: 5 } } }), web()]
    expect(robloxTaskLine(lesson, task, students, true)).toBe('1 passed · 2 here')
    expect(robloxTaskLine(lesson, task, students, false)).toBe('1 passed')
  })

  it('does not count an older panel’s “I’ve done it” as passed', () => {
    const panelSteps = { 3: { ticks: [true], doneAt: 5 } }
    const older = child({ panelVersion: '1.2', panelSteps })
    const students = [child({ panelSteps }), older]
    expect(robloxTaskLine(lesson, task, students, true)).toBe('1 passed · 1 says done · 2 here')
    expect(robloxTaskLine(lesson, task, students, false)).toBe('1 passed · 1 says done')
    expect(robloxTaskLine(lesson, task, [older], false)).toBe('1 says done')
    expect(robloxTaskLine(lesson, task, [web()], false)).toBe(null)
  })
})

describe('robloxRow on a quiz', () => {
  const answered = (over) => ({ currentAnswer: 'a', lastRunStatus: 'submitted', ...over })

  it('shows each child’s answer with Right or Not yet, panel or website', () => {
    for (const make of [panel, web]) {
      expect(
        row(make(answered({ checkPassed: true })), quiz, { status: 'finished' })
      ).toMatchObject({ stub: 'WalkSpeed = 40', words: { text: 'Right' } })
      expect(
        row(make(answered({ currentAnswer: 'b', checkPassed: false })), quiz, { status: 'failed' })
      ).toMatchObject({ stub: 'JumpPower = 40', words: { text: 'Not yet' } })
      expect(row(make({}), quiz)).toMatchObject({ stub: 'not answered yet', words: { text: '' } })
    }
  })

  it('shows a choice before it is locked in, and never Not yet before it is marked', () => {
    const picking = panel({ currentDraft: { taskId: 1, text: 'JumpPower = 40', at: 1 } })
    expect(row(picking, quiz)).toMatchObject({
      stub: 'JumpPower = 40',
      words: { text: 'choosing' },
    })
    expect(row(panel(answered()), quiz, { status: 'failed' })).toMatchObject({
      state: { status: 'online' },
      words: { text: 'Submitted' },
    })
  })

  it('shows a short answer as it is typed, and again as it is changed after a miss', () => {
    const currentDraft = { taskId: 4, text: 'how fast you wa', at: 1 }
    const typing = { stub: 'how fast you wa', words: { text: 'not submitted' } }
    expect(row(panel({ currentDraft }), short)).toMatchObject(typing)
    const missed = panel(answered({ currentAnswer: 'jump', checkPassed: false, currentDraft }))
    expect(row(missed, short, { status: 'failed' })).toMatchObject({
      ...typing,
      state: { status: 'online' },
    })
    expect(row(panel({ currentDraft, needsHelp: true }), short, { status: 'help' }).mark).toBe(
      'not submitted'
    )
  })
})

describe('robloxRow elsewhere', () => {
  it('changes nothing on other tasks and other lessons', () => {
    expect(row(panel(), info)).toEqual({ state: online })
    const python = { type: 'python', tasks: [{ id: 1, title: 'x' }] }
    expect(robloxRow(web(), { lesson: python, task: python.tasks[0], state: online })).toEqual({
      state: online,
    })
  })
})

describe('robloxTaskLine', () => {
  const said = panel({ panelSteps: { 3: { ticks: [true], doneAt: 5 } } })
  it('counts who says done, now and afterwards', () => {
    const students = [said, panel(), web(), web({ online: false })]
    expect(robloxTaskLine(lesson, studio, students, true)).toBe('1 says done · 3 here')
    expect(robloxTaskLine(lesson, studio, [said, said], true)).toBe('2 say done · 2 here')
    expect(robloxTaskLine(lesson, studio, students, false)).toBe('1 done')
    expect(robloxTaskLine(lesson, studio, [web()], false)).toBe(null)
    expect(robloxTaskLine(lesson, quiz, students, true)).toBe(undefined)
  })
})

describe('gradePanelWork', () => {
  const session = (student, attempts) => ({
    currentTaskId: 1,
    students: { m: { displayName: 'Mia', ...student } },
    attemptLog: attempts ? { m: attempts } : undefined,
  })
  const locked = (answer) => ({
    client: 'studio',
    currentAnswer: answer,
    lastRunStatus: 'submitted',
    lastRunAt: 9,
  })

  it('marks a panel answer and its attempt with the quiz’s own rules', () => {
    // Firebase gives task 1's attempts back in a list.
    const attempts = [null, { k1: { submission: 'b' }, k2: { submission: 'a', loggedAt: 9 } }]
    expect(gradePanelWork(lesson, session(locked('a'), attempts), 'NOW')).toEqual({
      'students/m/checkPassed': true,
      'attemptLog/m/1/k1/passed': false,
      'attemptLog/m/1/k2/passed': true,
      'attemptLog/m/1/k2/passedAt': 'NOW',
    })
    const logged = [null, { k1: { submission: 'b', loggedAt: 10, passed: false } }]
    expect(gradePanelWork(lesson, session(locked('b'), logged), 'NOW')).toEqual({
      'students/m/checkPassed': false,
    })
  })

  it('never marks an answer against a question it was not logged for', () => {
    // Locked in just as the tutor moved on: the attempt is under the last question.
    const late = { 2: { k1: { submission: 'a', loggedAt: 10, passed: true } } }
    expect(gradePanelWork(lesson, session(locked('a'), late), 0)).toEqual({})
    // The same words from an earlier visit to this question do not count either.
    const earlier = [null, { k1: { submission: 'a', loggedAt: 3, passed: true } }]
    expect(gradePanelWork(lesson, session(locked('a'), earlier), 0)).toEqual({})
    expect(gradePanelWork(lesson, session(locked('a')), 0)).toEqual({})
  })

  it('marks a short answer, and a second try at the same question', () => {
    const logs = { 4: { k1: { submission: 'jump', loggedAt: 3, passed: false } } }
    logs[4].k2 = { submission: 'how fast', loggedAt: 9 }
    const again = { ...session(locked('how fast'), logs), currentTaskId: 4 }
    expect(gradePanelWork(lesson, again, 'NOW')).toEqual({
      'students/m/checkPassed': true,
      'attemptLog/m/4/k2/passed': true,
      'attemptLog/m/4/k2/passedAt': 'NOW',
    })
  })

  it('leaves marked work, website students and other tasks alone', () => {
    expect(gradePanelWork(lesson, session({ ...locked('a'), checkPassed: false }), 0)).toEqual({})
    expect(gradePanelWork(lesson, session({ ...locked('a'), client: undefined }), 0)).toEqual({})
    expect(gradePanelWork(lesson, { ...session(locked('a')), currentTaskId: 3 }, 0)).toEqual({})
    expect(gradePanelWork(lesson, null, 0)).toEqual({})
  })
})
