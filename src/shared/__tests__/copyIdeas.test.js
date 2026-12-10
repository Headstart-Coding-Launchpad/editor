import { describe, expect, it } from 'vitest'
import { copyIdeasOf } from '../copyIdeasOf.js'
import { validateStageChange } from '../stageChangeValidation.js'
import { copyAnchorRows } from '../stageChange.js'
import { taskKeyCode } from '../../modules/python/keyRow.js'
import { givenCodeOf } from '../emojiInCode.js'
import { withCopyCodeOverride } from '../copyCodeOverrides.js'
import { buildPrintHtml } from '../../builder/printLesson.js'
import { convertToCodeArrange } from '../../activities/code_arrange/codeArrangeBuilder.js'
import { toQuizTask } from '../../activities/quiz/quizBuilder.js'

// Idea tabs (Ryan 3 Dec 2026): `copyIdeas`, 2 to 4 ideas, each a tab in the What to change box.

function run(task, options = { changeView: true }) {
  const errors = []
  const warnings = []
  validateStageChange(task, 1, errors, warnings, options)
  return { errors, warnings }
}

const starter = { label: 'Starter', role: 'starter', code: 'size = 100\nsize -= step' }
const idea = (title, copyCode, extra = {}) => ({ emoji: '🚀', title, copyCode, ...extra })
const two = [
  idea('Bigger', 'size = 200'),
  idea('Spin', 'turn += 10', { copyAfter: 'size -= step' }),
]

describe('copyIdeasOf', () => {
  it('gives the ideas with code to show, at most 4, or null', () => {
    expect(copyIdeasOf({ copyIdeas: two }, 'python')).toEqual(two)
    expect(copyIdeasOf({}, 'python')).toBeNull()
    expect(copyIdeasOf({ copyIdeas: [idea('Empty', '  ')] }, 'python')).toBeNull()
    const six = Array.from({ length: 6 }, (_, i) => idea(`Idea ${i}`, `x = ${i}`))
    expect(copyIdeasOf({ copyIdeas: six }, 'python')).toHaveLength(4)
  })

  it("is null when the task shows its own copyCode (or a tutor's Type this out text)", () => {
    expect(copyIdeasOf({ copyIdeas: two, copyCode: 'print(1)' }, 'python')).toBeNull()
    expect(copyIdeasOf({ copyIdeas: two, copyCode: '   ' }, 'python')).toEqual(two)
  })

  it("the ideas' code counts for the key row and as code the task gave (emoji)", () => {
    const task = { copyIdeas: [idea('A', 'x = "🐉"'), idea('B', 'y = [1]')] }
    expect(taskKeyCode(task)).toContain('y = [1]')
    expect(givenCodeOf(task)).toContain('x = "🐉"')
  })
})

describe('validateStageChange: copyIdeas', () => {
  it('accepts 2 to 4 ideas, each placed by a starter line', () => {
    expect(run({ codeStages: [starter], copyIdeas: two })).toEqual({ errors: [], warnings: [] })
  })

  it('needs 2 to 4 ideas, each with a title and copyCode, and not with copyCode', () => {
    expect(run({ copyIdeas: [two[0]] }).errors).toEqual([
      'Task 1 copyIdeas must be a list of 2 to 4 ideas',
    ])
    expect(run({ copyIdeas: [...two, ...two, two[0]] }).errors).toEqual([
      'Task 1 copyIdeas must be a list of 2 to 4 ideas',
    ])
    expect(run({ copyIdeas: [{ emoji: '🎨', copyCode: ' ' }, 'nope'] }).errors).toEqual([
      'Task 1 idea 1 needs a title',
      'Task 1 idea 1 needs copyCode',
      'Task 1 idea 2 must be an object with emoji, title and copyCode',
    ])
    expect(run({ copyIdeas: two, copyCode: 'x' }).errors).toEqual([
      'Task 1 has both copyCode and copyIdeas; use one',
    ])
  })

  it('checks each idea like copyCode: place lines, title length, emoji, unknown fields', () => {
    const ideas = [
      idea('A title that is far too long for a tab', 'x', { copyAfter: 'nope', copyBefore: 'no' }),
      { title: 'Spin', copyCode: 'turn += 10', colour: 'red' },
    ]
    expect(run({ codeStages: [starter], copyIdeas: ideas })).toEqual({
      errors: ['Task 1 idea 1 has both copyAfter and copyBefore; use one'],
      warnings: [
        'Task 1 idea 1 title is over 24 characters, so its tab may wrap',
        'Task 1 idea 1 copyAfter "nope" is not a line of the starter code, so students may not find it',
        'Task 1 idea 1 copyBefore "no" is not a line of the starter code, so students may not find it',
        'Task 1 idea 2 has unknown fields (colour); they are ignored',
        'Task 1 idea 2 has no emoji',
      ],
    })
  })

  it('is Python only: elsewhere it is ignored, with a warning', () => {
    expect(run({ copyIdeas: two }, { changeView: false })).toEqual({
      errors: [],
      warnings: ['Task 1 copyIdeas works in Python lessons only; it is ignored'],
    })
  })
})

describe('copyAnchorRows swaps (an idea that changes a line)', () => {
  const code = [
    'from stage import *',
    'pic = load_image("rocket")',
    'new = input("Colour? ")',
  ].join('\n')
  const typed = { code: 'pic = load_image("spaceship")', after: 'from stage import *' }

  it('a small swap of the line beside the place line is one Change row, placed by the next', () => {
    const rows = copyAnchorRows({ ...typed, starter: code, swaps: true })
    expect(rows.rows).toEqual([
      expect.objectContaining({ type: 'change', text: 'pic = load_image("spaceship")' }),
    ])
    expect(rows.beside).toEqual({ lines: ['new = input("Colour? ")'], position: 'before' })
  })

  it('without swaps (copyCode, existing lessons) it stays a new line, as before', () => {
    const rows = copyAnchorRows({ ...typed, starter: code })
    expect(rows.rows).toEqual([{ type: 'add', text: 'pic = load_image("spaceship")' }])
    expect(rows.beside).toEqual({ lines: ['pic = load_image("rocket")'], position: 'before' })
  })

  it('an idea of several lines only adds: a new branch never overwrites its neighbour', () => {
    const branches = [
      'if colour == "red":',
      '    colour = "orange"',
      'elif colour == "green":',
      '    colour = "lime"',
    ].join('\n')
    const rows = copyAnchorRows({
      code: 'elif colour == "blue":\n    colour = "pink"',
      after: 'colour = "orange"',
      starter: branches,
      swaps: true,
    })
    expect(rows.rows.map((row) => row.type)).toEqual(['add', 'add'])
    expect(rows.beside).toEqual({ lines: ['elif colour == "green":'], position: 'before' })
  })
})

describe('copyIdeasOf: Python typed code tasks only', () => {
  it('is null on another module, a quiz, a Code Arrange or an information task', () => {
    const task = { copyIdeas: two }
    expect(copyIdeasOf(task, 'python')).toEqual(two)
    expect(copyIdeasOf(task, 'turtle')).toBeNull()
    for (const taskType of ['quiz', 'code_arrange', 'information', 'activity']) {
      expect(copyIdeasOf({ ...task, taskType }, 'python')).toBeNull()
    }
  })

  it("a tutor's Type this out text, even an empty one, replaces the ideas", () => {
    const task = { id: 3, copyIdeas: two }
    expect(copyIdeasOf(withCopyCodeOverride(task, { 3: '' }, null), 'python')).toBeNull()
    expect(withCopyCodeOverride(task, null, { 3: 'x = 1' })).toEqual({ id: 3, copyCode: 'x = 1' })
    expect(withCopyCodeOverride(task, null, { 4: '' })).toBe(task)
  })

  it('the printed lesson shows each idea; Arrange and quiz conversions drop them', () => {
    const lesson = (type, ideas) => ({
      id: 'l',
      title: 'L',
      type,
      tasks: [{ id: 1, copyIdeas: ideas }],
    })
    const html = buildPrintHtml(lesson('python', [...two, { copyCode: 'x = 1' }]))
    expect(html).toContain('🚀 Bigger')
    expect(html).toContain('turn += 10')
    // An untitled idea prints no "undefined"; ideas print only where they would show.
    expect(html).toContain('x = 1')
    expect(html).not.toContain('undefined')
    expect(buildPrintHtml(lesson('turtle', two))).not.toContain('turn += 10')
    expect(convertToCodeArrange({ copyIdeas: two, moduleType: 'python' })).not.toHaveProperty(
      'copyIdeas'
    )
    expect(toQuizTask({ copyIdeas: two })).not.toHaveProperty('copyIdeas')
  })
})
