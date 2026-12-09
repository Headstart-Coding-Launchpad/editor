import { afterEach, describe, expect, it } from 'vitest'
import {
  CARRY_LABEL,
  applyPlaygroundCarry,
  arrivalState,
  lessonEndCarry,
  openLessonEndPlayground,
  readPlaygroundCarry,
} from '../playgroundCarry'
import { getModuleDefinition } from '../../modules/definitions'

// Lesson end -> playground carry (Ryan, 9 Dec 2026): "Keep playing with my code" takes the
// child's final code into the playground, and never loses work already there.

const ANON = 'kid-1'
const SLOT = `headstart___playground__python_1_${ANON}`
const BACKUP = `headstart___playground__python_module_python_sandbox_${ANON}`
const LESSON_SAVE = `headstart_quiz-1_2_${ANON}`
const save = (key, record) => localStorage.setItem(key, JSON.stringify(record))
const read = (key) => JSON.parse(localStorage.getItem(key))
const lesson = {
  id: 'quiz-1',
  title: 'Build a Quiz Game',
  type: 'python',
  tasks: [
    { id: 1, title: 'One', starterCode: '' },
    { id: 2, title: 'Two', starterCode: '' },
    { id: 3, title: 'Recap', taskType: 'information' },
  ],
}
const carryFor = ({ lesson: l = lesson, ...extra } = {}) =>
  lessonEndCarry({ lesson: l, tasks: l.tasks, lessonId: 'quiz-1', anonymousId: ANON, ...extra })
const linkCarry = (search, type = 'python') =>
  readPlaygroundCarry(new URLSearchParams(search), type)
const PICK = 'kit=blank&from=quiz-1&task=2&title=Build+a+Quiz+Game&pick=1'
const CARRIED = 'kit=blank&from=quiz-1&task=2&title=Build+a+Quiz+Game'

afterEach(() => localStorage.clear())

describe('lessonEndCarry', () => {
  it('offers nothing (the old Open Playground) when no lesson code is saved', () => {
    expect(carryFor()).toBeNull()
    save(LESSON_SAVE, { code: '   ' })
    expect(carryFor()).toBeNull()
  })

  it.each(['html', 'scratch', 'electronics'])('offers nothing for a %s lesson', (type) => {
    save(LESSON_SAVE, { code: 'print(1)' })
    expect(carryFor({ lesson: { ...lesson, type } })).toBeNull()
  })

  it('takes the last code task with saved code, skipping a trailing info task', () => {
    save(`headstart_quiz-1_1_${ANON}`, { code: 'print("one")' })
    save(LESSON_SAVE, { code: 'print("two")' })
    const carry = carryFor()
    expect(carry).toMatchObject({ label: CARRY_LABEL, task: 2, pick: false, type: 'python' })
    expect(carry.path).toBe(`#/playground/python?${CARRIED}`)
  })

  it('walks back to the furthest task reached when the last one has no save', () => {
    save(`headstart_quiz-1_1_${ANON}`, { code: 'print("one")' })
    expect(carryFor().task).toBe(1)
  })

  it("prefers the live lesson's newest code (the task last edited)", () => {
    save(`headstart_quiz-1_1_${ANON}`, { code: 'print("newest")' })
    save(LESSON_SAVE, { code: 'print("older")' })
    expect(carryFor({ newestTaskIdFor: () => 1 }).task).toBe(1)
    // A newest id that is not one of this lesson's code tasks is ignored.
    expect(carryFor({ newestTaskIdFor: () => 3 }).task).toBe(2)
  })

  it('opens the Turtle and Arcade playgrounds without a kit', () => {
    save(LESSON_SAVE, { code: 'import turtle' })
    const turtle = carryFor({ lesson: { ...lesson, type: 'turtle' } })
    expect(turtle.path).toMatch(/^#\/playground\/turtle\?from=quiz-1&task=2/)
  })

  it('asks (pick) when the playground already has the child’s own work', () => {
    save(LESSON_SAVE, { code: 'print("lesson")' })
    save(SLOT, { code: 'print("my playground")' })
    expect(carryFor()).toMatchObject({ pick: true })
    expect(carryFor().path).toContain('&pick=1')
  })

  it('needs no choice when the playground holds only the lesson code already', () => {
    save(LESSON_SAVE, { code: 'print("lesson")' })
    save(SLOT, { code: 'print("lesson")' })
    expect(carryFor()).toMatchObject({ pick: false })
  })
})

describe('openLessonEndPlayground', () => {
  it('writes the lesson code into an empty playground and opens it', () => {
    save(LESSON_SAVE, { code: 'print("quiz")', output: 'quiz', runStatus: 'ok' })
    openLessonEndPlayground(carryFor(), 'python', ANON)
    expect(read(SLOT)).toEqual({ code: 'print("quiz")', output: '', runStatus: null })
    expect(window.location.hash).toBe(`#/playground/python?${CARRIED}`)
  })

  it('leaves existing playground work alone when there is a choice to make', () => {
    save(LESSON_SAVE, { code: 'print("lesson")' })
    save(SLOT, { code: 'print("mine")' })
    openLessonEndPlayground(carryFor(), 'python', ANON)
    expect(read(SLOT)).toEqual({ code: 'print("mine")' })
    expect(window.location.hash).toContain('pick=1')
  })

  it('keeps the old Open Playground with no carry', () => {
    openLessonEndPlayground(null, 'python', ANON)
    expect(window.location.hash).toBe('#/playground/python')
  })
})

describe('the playground side', () => {
  it('reads the carry from the link, only with a lesson and a task', () => {
    expect(linkCarry(PICK)).toEqual({
      from: 'quiz-1',
      task: '2',
      title: 'Build a Quiz Game',
      pick: true,
      type: 'python',
    })
    expect(linkCarry('kit=blank')).toBeNull()
    expect(linkCarry('kit=blank&from=quiz-1')).toBeNull()
    expect(linkCarry(PICK, 'scratch')).toBeNull()
  })

  it('a hand-made or stale link (no lesson code saved) shows nothing and changes nothing', () => {
    save(SLOT, { code: 'print("mine")' })
    expect(arrivalState(linkCarry(PICK), ANON)).toBeNull()
    expect(arrivalState(linkCarry(CARRIED), ANON)).toBeNull()
    expect(applyPlaygroundCarry(linkCarry(PICK), ANON, 'lesson')).toBeNull()
    expect(applyPlaygroundCarry(linkCarry(CARRIED), ANON, 'empty')).toBeNull()
    expect(read(SLOT)).toEqual({ code: 'print("mine")' })
    expect(localStorage.getItem(BACKUP)).toBeNull()
  })

  it('offers Start empty instead only when the lesson code really went in', () => {
    save(LESSON_SAVE, { code: 'print("lesson")' })
    expect(arrivalState(linkCarry(CARRIED), ANON)).toBeNull()
    save(SLOT, { code: 'print("mine")' })
    expect(arrivalState(linkCarry(CARRIED), ANON)).toBeNull()
    save(SLOT, { code: 'print("lesson")', output: '', runStatus: null })
    expect(arrivalState(linkCarry(CARRIED), ANON)).toBe('carried')
  })

  it('"Use lesson code" first keeps the playground code as a sandbox record', () => {
    save(LESSON_SAVE, { code: 'print("lesson")' })
    save(SLOT, { code: 'print("mine")', output: 'mine' })
    expect(arrivalState(linkCarry(PICK), ANON)).toBe('pick')
    expect(applyPlaygroundCarry(linkCarry(PICK), ANON, 'lesson')).toBe('kept')
    expect(read(BACKUP)).toEqual({ code: 'print("mine")' })
    expect(read(SLOT)).toEqual({ code: 'print("lesson")', output: '', runStatus: null })
  })

  it('never overwrites a backup holding different work: nothing changes, only Keep is offered', () => {
    save(LESSON_SAVE, { code: 'print("lesson")' })
    save(BACKUP, { code: 'print("first playground")' })
    save(SLOT, { code: 'print("second playground")' })
    expect(arrivalState(linkCarry(PICK), ANON)).toBe('blocked')
    expect(applyPlaygroundCarry(linkCarry(PICK), ANON, 'lesson')).toBe('blocked')
    expect(read(BACKUP)).toEqual({ code: 'print("first playground")' })
    expect(read(SLOT)).toEqual({ code: 'print("second playground")' })
    // The same work already in the backup is fine.
    save(BACKUP, { code: 'print("second playground")' })
    expect(applyPlaygroundCarry(linkCarry(PICK), ANON, 'lesson')).toBe('kept')
  })

  it('"Start empty instead" clears the slot, keeping any edits made since', () => {
    save(LESSON_SAVE, { code: 'print("lesson")' })
    save(SLOT, { code: 'print("lesson")' })
    expect(applyPlaygroundCarry(linkCarry(CARRIED), ANON, 'empty')).toBe('applied')
    expect(localStorage.getItem(SLOT)).toBeNull()
    expect(localStorage.getItem(BACKUP)).toBeNull() // the lesson code is safe in the lesson

    save(SLOT, { code: 'print("lesson")\nprint("more")' })
    expect(applyPlaygroundCarry(linkCarry(CARRIED), ANON, 'empty')).toBe('kept')
    expect(read(BACKUP).code).toBe('print("lesson")\nprint("more")')
  })

  it('"Start empty instead" refuses when the edits cannot be kept', () => {
    save(LESSON_SAVE, { code: 'print("lesson")' })
    save(BACKUP, { code: 'print("older")' })
    save(SLOT, { code: 'print("lesson")\nprint("more")' })
    expect(applyPlaygroundCarry(linkCarry(CARRIED), ANON, 'empty')).toBe('blocked')
    expect(read(SLOT).code).toBe('print("lesson")\nprint("more")')
  })
})

describe('Arcade', () => {
  const ARCADE_SLOT = `headstart___playground__arcade_1_${ANON}`
  const ARCADE_BACKUP = `headstart___playground__arcade_module_arcade_sandbox_${ANON}`
  const starter = getModuleDefinition('arcade').lifecycle.playgroundTask()
  const arcadeLesson = { ...lesson, type: 'arcade' }

  it('carries the design with the code', () => {
    save(`headstart_quiz-1_1_${ANON}`, {
      code: 'fox = Sprite("fox.png")',
      arcadeDesign: { sprites: ['fox'] },
    })
    openLessonEndPlayground(carryFor({ lesson: arcadeLesson }), 'arcade', ANON)
    expect(read(ARCADE_SLOT)).toMatchObject({
      code: 'fox = Sprite("fox.png")',
      arcadeDesign: { sprites: ['fox'] },
    })
  })

  it('counts redrawn art as the child’s own work, even with the starter code', () => {
    save(LESSON_SAVE, { code: 'fox = Sprite("fox.png")', arcadeDesign: { sprites: ['fox'] } })
    save(ARCADE_SLOT, { code: starter.starterCode, arcadeDesign: starter.arcadeDesign })
    expect(carryFor({ lesson: arcadeLesson }).pick).toBe(false)

    const redrawn = { ...starter.arcadeDesign, sprites: [] }
    save(ARCADE_SLOT, { code: starter.starterCode, arcadeDesign: redrawn })
    const carry = carryFor({ lesson: arcadeLesson })
    expect(carry.pick).toBe(true)
    expect(applyPlaygroundCarry(carry, ANON, 'lesson')).toBe('kept')
    expect(read(ARCADE_BACKUP)).toEqual({ code: starter.starterCode, arcadeDesign: redrawn })
  })
})
