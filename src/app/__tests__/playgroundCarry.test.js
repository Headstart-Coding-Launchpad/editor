import { afterEach, describe, expect, it } from 'vitest'
import {
  CARRY_LABEL,
  applyPlaygroundCarry,
  lessonEndCarry,
  openLessonEndPlayground,
  readPlaygroundCarry,
} from '../playgroundCarry'

// Lesson end -> playground carry (Ryan, 9 Dec 2026): "Keep playing with my code" takes the
// child's final code into the playground, and never loses work already there.

const ANON = 'kid-1'
const SLOT = `headstart___playground__python_1_${ANON}`
const BACKUP = `headstart___playground__python_module_python_sandbox_${ANON}`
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
  lessonEndCarry({
    lesson: l,
    tasks: l.tasks,
    lessonId: 'quiz-1',
    anonymousId: ANON,
    type: 'python',
    ...extra,
  })

afterEach(() => localStorage.clear())

describe('lessonEndCarry', () => {
  it('offers nothing (the old Open Playground) when no lesson code is saved', () => {
    expect(carryFor()).toBeNull()
    save(`headstart_quiz-1_2_${ANON}`, { code: '   ' })
    expect(carryFor()).toBeNull()
  })

  it.each(['html', 'scratch', 'electronics'])('offers nothing for a %s lesson', (type) => {
    save(`headstart_quiz-1_2_${ANON}`, { code: 'print(1)' })
    expect(carryFor({ lesson: { ...lesson, type }, type })).toBeNull()
  })

  it('takes the last code task with saved code, skipping a trailing info task', () => {
    save(`headstart_quiz-1_1_${ANON}`, { code: 'print("one")' })
    save(`headstart_quiz-1_2_${ANON}`, { code: 'print("two")' })
    const carry = carryFor()
    expect(carry).toMatchObject({ label: CARRY_LABEL, task: 2, pick: false })
    expect(carry.path).toBe(
      '#/playground/python?kit=blank&from=quiz-1&task=2&title=Build+a+Quiz+Game'
    )
  })

  it('walks back to the furthest task reached when the last one has no save', () => {
    save(`headstart_quiz-1_1_${ANON}`, { code: 'print("one")' })
    expect(carryFor().task).toBe(1)
  })

  it("prefers the live lesson's newest code (the task last edited)", () => {
    save(`headstart_quiz-1_1_${ANON}`, { code: 'print("newest")' })
    save(`headstart_quiz-1_2_${ANON}`, { code: 'print("older")' })
    expect(carryFor({ newestTaskId: 1 }).task).toBe(1)
    // A newest id that is not one of this lesson's code tasks is ignored.
    expect(carryFor({ newestTaskId: 3 }).task).toBe(2)
  })

  it('opens the Turtle and Arcade playgrounds without a kit', () => {
    save(`headstart_quiz-1_2_${ANON}`, { code: 'import turtle' })
    const turtle = carryFor({ lesson: { ...lesson, type: 'turtle' }, type: 'turtle' })
    expect(turtle.path).toMatch(/^#\/playground\/turtle\?from=quiz-1&task=2/)
  })

  it('asks (pick) when the playground already has the child’s own work', () => {
    save(`headstart_quiz-1_2_${ANON}`, { code: 'print("lesson")' })
    save(SLOT, { code: 'print("my playground")' })
    expect(carryFor()).toMatchObject({ pick: true })
    expect(carryFor().path).toContain('&pick=1')
  })

  it('needs no choice when the playground holds only the lesson code already', () => {
    save(`headstart_quiz-1_2_${ANON}`, { code: 'print("lesson")' })
    save(SLOT, { code: 'print("lesson")' })
    expect(carryFor()).toMatchObject({ pick: false })
  })
})

describe('openLessonEndPlayground', () => {
  it('writes the lesson code into an empty playground and opens it', () => {
    save(`headstart_quiz-1_2_${ANON}`, { code: 'print("quiz")', output: 'quiz', runStatus: 'ok' })
    openLessonEndPlayground(carryFor(), 'python', ANON)
    expect(read(SLOT)).toEqual({ code: 'print("quiz")', output: '', runStatus: null })
    expect(window.location.hash).toBe(
      '#/playground/python?kit=blank&from=quiz-1&task=2&title=Build+a+Quiz+Game'
    )
  })

  it('leaves existing playground work alone when there is a choice to make', () => {
    save(`headstart_quiz-1_2_${ANON}`, { code: 'print("lesson")' })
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
  const params = new URLSearchParams('kit=blank&from=quiz-1&task=2&title=Build+a+Quiz+Game&pick=1')
  const carry = () => readPlaygroundCarry(params, 'python')

  it('reads the carry from the link', () => {
    expect(carry()).toEqual({
      from: 'quiz-1',
      task: '2',
      title: 'Build a Quiz Game',
      pick: true,
      type: 'python',
    })
    expect(readPlaygroundCarry(new URLSearchParams('kit=blank'), 'python')).toBeNull()
    expect(readPlaygroundCarry(params, 'scratch')).toBeNull()
  })

  it('"Use lesson code" first keeps the playground code under the personal-sandbox key', () => {
    save(`headstart_quiz-1_2_${ANON}`, { code: 'print("lesson")' })
    save(SLOT, { code: 'print("mine")', output: 'mine' })
    applyPlaygroundCarry(carry(), ANON, 'lesson')
    expect(read(BACKUP)).toEqual({ code: 'print("mine")', output: 'mine' })
    expect(read(SLOT)).toEqual({ code: 'print("lesson")', output: '', runStatus: null })
  })

  it('"Start empty instead" clears the slot, keeping any edits made since', () => {
    save(`headstart_quiz-1_2_${ANON}`, { code: 'print("lesson")' })
    save(SLOT, { code: 'print("lesson")' })
    applyPlaygroundCarry(carry(), ANON, 'empty')
    expect(localStorage.getItem(SLOT)).toBeNull()
    expect(localStorage.getItem(BACKUP)).toBeNull() // the lesson code is safe in the lesson

    save(SLOT, { code: 'print("lesson")\nprint("more")' })
    applyPlaygroundCarry(carry(), ANON, 'empty')
    expect(read(BACKUP).code).toBe('print("lesson")\nprint("more")')
  })

  it('carries an Arcade design with the code', () => {
    save(`headstart_quiz-1_1_${ANON}`, {
      code: 'fox = Sprite("fox.png")',
      arcadeDesign: { sprites: ['fox'] },
    })
    const arcade = carryFor({ lesson: { ...lesson, type: 'arcade' }, type: 'arcade' })
    openLessonEndPlayground(arcade, 'arcade', ANON)
    expect(read(`headstart___playground__arcade_1_${ANON}`)).toMatchObject({
      code: 'fox = Sprite("fox.png")',
      arcadeDesign: { sprites: ['fox'] },
    })
  })
})
