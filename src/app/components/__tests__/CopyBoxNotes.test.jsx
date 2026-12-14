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
    render(<CopyCodePanel calm code="while energy > 0:" after="steps = 0" starter={TRAIL} />)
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
