import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import CopyCodePanel from '../CopyCodePanel'
import StudentModalLeftColumn from '../student-modal/StudentModalLeftColumn'
import { copyAnchorRows } from '../../../shared/stageChange'
import { copyDistanceFor } from '../../../shared/typingStats'
import { taskKeyCode } from '../../../modules/python/keyRow'
import { printCopyCode } from '../../../modules/printHelpers'
import { validateStageChange } from '../../../shared/stageChangeValidation'

// Fun moments (platform requests 151 and 158, sketch OK'd by Ryan 14 Dec 2026): the child types
// one block line and the What to change box says which lines they already have to push in with
// Tab; and a dashed "some code goes here" row shows where their own lines go, never the marker.

const box = () => screen.getByRole('region', { name: 'What to change' })
const labels = () =>
  within(box())
    .getAllByRole('listitem')
    .map((row) => row.getAttribute('aria-label'))

const TRAIL =
  'energy = 3\nsteps = 0\n\nprint("One step along the trail")\nsteps = steps + 1\nenergy = energy - 1\n'

describe('the Indent note in the copy box (request 151)', () => {
  it('names the starter lines the new while line wraps, at their new indent', () => {
    const complete = TRAIL.replace('\nprint', '\nwhile energy > 0:\nprint').replace(
      /^(?=print|steps = steps|energy = energy)/gm,
      '    '
    )
    render(
      <CopyCodePanel
        calm
        code="while energy > 0:"
        after="steps = 0"
        {...{ complete }}
        starter={TRAIL}
      />
    )
    const note = within(box()).getByRole('group', { name: 'Select these 3 lines and press Tab' })
    expect(within(note).getByText('Select these 3 lines and press Tab')).toBeInTheDocument()
    expect(within(note).getAllByText('Indent')).toHaveLength(3)
    expect(labels()).toEqual([
      'unchanged anchor: steps = 0',
      'added: while energy > 0:',
      'indent changed: print("One step along the trail")',
      'indent changed: steps = steps + 1',
      'indent changed: energy = energy - 1',
    ])
    expect(within(note).getAllByRole('listitem')[0].textContent).toMatch(/^ {4}print\(/)
  })

  // Lesson p9yy200ls0 task 12: copyBefore the footprint, and the score line stays out of the loop.
  const T12_STARTER =
    '#@lock\nimport random\n#@lock\nfrom stage import *\nenergy = 6\nx = 30\nscore = 0\nstamp("👣", x=x, y=200, size=30)\nx = x + 60\nenergy = energy - 1\ntext(f"Gem points {score}", "gold", y=360, size=28)\n'
  const T12_COMPLETE =
    '#@lock\nimport random\n#@lock\nfrom stage import *\nenergy = 6\nx = 30\nscore = 0\nwhile energy > 0:\n    stamp("👣", x=x, y=200, size=30)\n    x = x + 60\n    energy = energy - 1\ntext(f"Gem points {score}", "gold", y=360, size=28)\n'
  const t12 = { code: 'while energy > 0:\n', before: 'stamp("👣", x=x, y=200, size=30)' }

  it('takes the lines from the Complete stage, so a line that stays out is not in the note', () => {
    render(<CopyCodePanel calm {...t12} starter={T12_STARTER} complete={T12_COMPLETE} />)
    screen.getByRole('group', { name: 'Select these 3 lines and press Tab' })
    expect(labels()).toEqual([
      'unchanged anchor: score = 0',
      'added: while energy > 0:',
      'indent changed: stamp("👣", x=x, y=200, size=30)',
      'indent changed: x = x + 60',
      'indent changed: energy = energy - 1',
    ])
  })

  it('without starter code holding the lines (carried code), shows the typed line only', () => {
    render(<CopyCodePanel calm {...t12} starter="" complete={T12_COMPLETE} />)
    expect(screen.queryByRole('group')).not.toBeInTheDocument()
    expect(labels()).toEqual(['added: while energy > 0:', 'unchanged anchor: ' + t12.before])
  })

  it('one line is "Select this line and press Tab" (Turtle)', () => {
    const starter = 'from turtle import *\nsize = 100\nforward(size)\ndone()\n'
    const complete =
      'from turtle import *\nsize = 100\nfor i in range(5):\n    forward(size)\ndone()\n'
    render(
      <CopyCodePanel calm code="for i in range(5):" after="size = 100" {...{ starter, complete }} />
    )
    screen.getByRole('group', { name: 'Select this line and press Tab' })
  })

  it('a repeated line elsewhere is never taken for an indent', () => {
    const starter = 'x = 1\nprint(x)\nfor i in range(2):\n    print(x)\n'
    const complete = 'x = 1\nif x:\n    y = 2\nprint(x)\nfor i in range(2):\n    print(x)\n'
    const rows = copyAnchorRows({ code: 'if x:\n    y = 2', after: 'x = 1', starter, complete })
    expect(rows.indent).toBeUndefined()
    const typedBody = copyAnchorRows({ code: 'if x:', after: 'x = 1', starter, complete })
    expect(typedBody.indent).toBeUndefined()
  })

  it('a line that does not open a block gives no note', () => {
    expect(copyAnchorRows({ code: 'x = 2', after: 'steps = 0', starter: TRAIL }).indent).toBe(
      undefined
    )
  })
})

const ROLL =
  'import random\nenergy = 10\nwhile energy > 0:\n    roll = random.randint(1, 6)\n    if roll == 6:\n        print("A short cut!")\n        energy = energy + 2\n    energy = energy - 1\n'
const ELIF = '    elif roll == 1:\n        #@yours\n'

describe('the "some code goes here" row (request 158)', () => {
  it('shows a placeholder row at the marker indent, never the marker', () => {
    render(<CopyCodePanel calm code={ELIF} after="energy = energy + 2" starter={ROLL} />)
    const row = within(box()).getByRole('listitem', { name: 'some code goes here' })
    expect(row.textContent).toBe('        some code goes here')
    expect(document.body.textContent).not.toContain('#@yours')
    expect(labels()).toEqual([
      'unchanged anchor: energy = energy + 2',
      'added: elif roll == 1:',
      'some code goes here',
      'unchanged anchor: energy = energy - 1',
    ])
  })

  it("shows it in a box with no place line, and in a tutor's own text", () => {
    render(<CopyCodePanel code={'if roll == 1:\n    #@yours'} />)
    expect(screen.getByText('some code goes here')).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('#@yours')
  })

  it("the tutor's student window shows the words, not the marker", () => {
    render(
      <StudentModalLeftColumn
        task={{ id: 1, title: 'Rocks' }}
        lessonType="python"
        copyCode={ELIF}
      />
    )
    expect(screen.getByText('some code goes here')).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('#@yours')
  })

  it('never reaches the key row, typing statistics, printed lesson or the lesson checker', () => {
    expect(taskKeyCode({ copyCode: ELIF })).not.toContain('@')
    expect(copyDistanceFor(ELIF, '    elif roll == 1:\n')).toBe(0)
    const printed = printCopyCode({ copyCode: ELIF }, (text) => text)
    expect(printed).toContain('# some code goes here')
    expect(printed).not.toContain('#@yours')
    const errors = []
    const warnings = []
    validateStageChange(
      {
        copyCode: ELIF,
        copyAfter: 'energy = energy + 2',
        codeStages: [{ role: 'starter', code: ROLL }],
      },
      1,
      errors,
      warnings,
      { changeView: true }
    )
    expect([...errors, ...warnings]).toEqual([])
  })
})

// Review findings on 9b452f1b: a wrong instruction to a child is worse than no note.
describe('the Indent note only says what the Complete stage shows', () => {
  const LOOP = 'size = 100\nfor i in range(4):\n    forward(size)\ndone()\n'
  const indentOf = (args) => copyAnchorRows(args).indent?.lines

  it('a header that replaces or extends one already there never indents the old block', () => {
    const args = { code: 'for i in range(8):', after: 'size = 100', starter: LOOP }
    expect(indentOf(args)).toBeUndefined()
    expect(indentOf({ ...args, complete: LOOP.replace('4', '8') })).toBeUndefined()
  })

  it('gives no note without a Complete stage, or one that does not hold the typed line', () => {
    const args = { code: 'while energy > 0:', after: 'steps = 0', starter: TRAIL }
    expect(indentOf(args)).toBeUndefined()
    expect(indentOf({ ...args, complete: TRAIL })).toBeUndefined()
  })

  it("a Complete stage that can't be matched never indents an unrelated next line", () => {
    const starter = "total = 0\nprint('done')\n"
    const complete = "total = 0\nfor n in range(3):\n    total += n\nprint('done')\n"
    const args = { code: 'for i in range(3):', after: 'total = 0', starter, complete }
    expect(indentOf(args)).toBeUndefined()
  })

  it('an elif, else or except line never takes the next line into its branch', () => {
    const starter = "if x:\n    a()\nprint('done')\n"
    for (const code of ['elif y:', 'else:', 'except:']) {
      expect(indentOf({ code, after: 'a()', starter })).toBeUndefined()
    }
  })

  const BODY = 'x = 1\na()\nb()\nc()\n'
  const wrap = { code: 'if x:', after: 'x = 1', starter: BODY }

  it('a new line in the middle of the block does not cut the list short', () => {
    const complete = 'x = 1\nif x:\n    a()\n    new()\n    b()\nc()\n'
    expect(indentOf({ ...wrap, complete })).toEqual(['    a()', '    b()'])
  })

  it('shows no note when the list cannot be complete (a block line was also edited)', () => {
    const complete = 'x = 1\nif x:\n    a()\n    b(2)\n    c()\n'
    expect(indentOf({ ...wrap, complete })).toBeUndefined()
  })

  it('with copyBefore on the first line, that line is not also the place marker', () => {
    const rows = copyAnchorRows({
      code: 'while True:',
      before: 'a()',
      starter: 'a()\nb()\n',
      complete: 'while True:\n    a()\n    b()\n',
    })
    expect(rows.indent.lines).toEqual(['    a()', '    b()'])
    expect(rows.anchor).toBeNull()
  })

  const wrapOne = { after: 'x = 1', starter: 'x = 1\na()\n' }

  it('reads a block line with a trailing comment, and not a comment ending in ":"', () => {
    const complete = 'x = 1\nif x:  # only then\n    a()\n'
    expect(indentOf({ ...wrapOne, code: 'if x:  # only then', complete })).toEqual(['    a()'])
    expect(indentOf({ ...wrapOne, code: 'if x:  # "#" then', complete })).toEqual(['    a()'])
    const note = 'x = 1\n# then:\n    a()\n'
    expect(indentOf({ ...wrapOne, code: '# then:', complete: note })).toBeUndefined()
  })

  it('a comment part way through the block does not cut the list short', () => {
    const complete = 'if x:\n    a()\n# c\n    b()'
    expect(
      indentOf({ code: 'if x:', after: 's = 0', starter: 's = 0\na()\n# c\nb()', complete })
    ).toBeUndefined()
  })

  it('shows no note when a line has to move two steps, which one Tab cannot do', () => {
    const code = 'for i in range(3):\n    if x:'
    const complete = 's = 0\nfor i in range(3):\n    if x:\n        a()'
    expect(indentOf({ code, after: 's = 0', starter: 's = 0\na()', complete })).toBeUndefined()
  })

  it('an earlier #@yours line does not stop the Complete match', () => {
    const code = 'if x:\n    #@yours\nwhile x:'
    const complete = 'x = 1\nif x:\n    mine()\n    more()\nwhile x:\n    a()\nb()\n'
    expect(indentOf({ ...wrapOne, starter: 'x = 1\na()\nb()\n', code, complete })).toEqual([
      '    a()',
    ])
    const before = { code, before: 'a()', starter: 'a()\nb()\n', complete }
    expect(indentOf(before)).toEqual(['    a()'])
  })

  it("the tutor's idea tabs box shows the same note as the child's", () => {
    const task = {
      id: 1,
      title: 'Loops',
      codeStages: [
        { role: 'starter', code: 'x = 1\na()\nb()\n' },
        { role: 'complete', code: 'x = 1\nif x:\n    a()\nb()\n' },
      ],
      copyIdeas: [
        { title: 'One', copyCode: 'if x:', copyAfter: 'x = 1' },
        { title: 'Two', copyCode: 'y = 2', copyAfter: 'x = 1' },
      ],
    }
    render(<StudentModalLeftColumn task={task} lessonType="python" ideasKey="t4" />)
    screen.getByRole('group', { name: 'Select this line and press Tab' })
  })
})
