// @vitest-environment node
// The colour tap's rules (./colourTap.js): which grid square shows at a point, and what the
// pop-up says about it; the grid command's `written` / `name` (./commands.js) through sync.
import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { createStageRecorder, readStageCallPayload, validateStageCall } from '../commands.js'
import { colourSquareAt, describeColourSquare } from '../colourTap.js'
import { nearestCssName } from '../colours.js'
import { STAGE_MODULE_PY } from '../stagePy.js'
import { compactStageForSync, readStageResult } from '../sync.js'

// grid(rows, **kwargs), with `options` as the worker passes them (label, tuples).
function gridOf(rows, kwargs = {}, options = {}) {
  const { command, error } = validateStageCall('grid', [rows], kwargs, options)
  expect(error).toBeUndefined()
  return command
}

// What the pop-up says for the square at stage point (x, y), or null.
function say(commands, x, y) {
  const square = colourSquareAt(commands, x, y)
  return square ? describeColourSquare(square) : null
}

describe('grid written and name', () => {
  it('keeps each colour as written, the hex as "=", and the list name', () => {
    const grid = gridOf(['orange', '#e3b37f', '#E3B37F', 'orange'], { width: 2 }, { label: 'fox' })
    expect(grid.colours).toEqual(['#ffa500', '#e3b37f'])
    // '#e3b37f' and '#E3B37F' are one colour written two ways: unknown.
    expect(grid.written).toEqual(['orange', '?'])
    expect(grid.name).toBe('fox')
    expect(gridOf([['#123456']]).written).toEqual(['='])
    expect(gridOf([['#123456']])).not.toHaveProperty('name')
  })

  it('keeps palette numbers and True as numbers and booleans; tuples make hex unknown', () => {
    expect(gridOf([[0, 1, 1]], { palette: ['white', 'red'] }).written).toEqual([0, 1])
    expect(gridOf([[true, 8]]).written).toEqual([true, 8])
    expect(gridOf([['#ff0000', 'navy']], {}, { tuples: true }).written).toEqual(['?', 'navy'])
    expect(readStageCallPayload({ args: [], tuples: true }).tuples).toBe(true)
    expect(readStageCallPayload([1]).tuples).toBe(false)
  })

  it('travels through sync (arrays read back from objects) and stays out of the share link', () => {
    const recorder = createStageRecorder()
    recorder.call('grid', [['red', '#00ff00']], { width: 2 }, { label: 'pixels' })
    const synced = compactStageForSync(recorder.commands)
    expect(synced.commands[0]).toMatchObject({ written: ['red', '='], name: 'pixels' })
    const raw = JSON.parse(JSON.stringify(synced))
    raw.commands[0].written = { 0: 'red', 1: '=' }
    expect(readStageResult(raw).commands[0].written).toEqual(['red', '='])
    const shared = compactStageForSync(recorder.commands, { tapNotes: false }).commands[0]
    expect(shared).not.toHaveProperty('written')
    expect(shared).not.toHaveProperty('name')
  })
})

describe('describeColourSquare', () => {
  // One row of cells 100 wide: cell c's middle is (50 + 100c, 50).
  const row = (cells, kwargs = {}, options = {}) => [
    gridOf([cells], { cell: 100, x: 50 * cells.length, y: 50, ...kwargs }, options),
  ]

  it('says a name as written, with its place in a flat list', () => {
    const commands = [gridOf(['white', 'Orange'], { width: 2, cell: 100 }, { label: 'fox' })]
    expect(say(commands, 250, 200)).toEqual({
      value: '"Orange"',
      code: null,
      close: null,
      noMatch: null,
      where: 'fox[1]',
      rowCol: 'row 0, column 1',
    })
  })

  it('says a hex code, the CSS name it is only close to, and that == the name will not match', () => {
    const text = say(row(['#e3b37f']), 50, 50)
    expect(text.value).toBe('"#e3b37f"')
    expect(text.close).toBe('looks close to burlywood')
    expect(text.noMatch).toBe('== "burlywood" will NOT match')
    // A hex that is exactly a CSS colour is still not that name in Python.
    const exact = say(row(['#FFA500']), 50, 50)
    expect(exact.value).toBe('"#FFA500"')
    expect(exact.close).toBe('looks the same as orange')
    expect(exact.noMatch).toBe('== "orange" will NOT match')
  })

  it('says palette numbers as numbers, rows as name[r][c], and makes up no name', () => {
    const heart = [
      gridOf(
        [
          [0, 1],
          [1, 0],
        ],
        { palette: ['white', 'red'], cell: 100 },
        { label: 'heart' }
      ),
    ]
    expect(say(heart, 150, 250)).toMatchObject({ value: '1', where: 'heart[1][0]' })
    const unnamed = [gridOf([[0, 1]], { palette: ['white', 'red'], cell: 100 })]
    expect(say(unnamed, 250, 200).where).toBeNull()
    expect(say([gridOf(['red', 'blue'], { width: 2, cell: 100 })], 250, 200).where).toBe('item 1')
    expect(say(row([true]), 50, 50).value).toBe('True')
  })

  it('shows only the colour code when the value is not known (older results, tuples)', () => {
    const old = row(['orange'])
    delete old[0].written
    expect(say(old, 50, 50)).toMatchObject({ value: null, code: '#ffa500', close: null })
    expect(say(row(['#ff8800'], {}, { tuples: true }), 50, 50)).toMatchObject({
      value: null,
      code: '#ff8800',
      noMatch: null,
    })
  })
})

describe('colourSquareAt', () => {
  const fox = () => gridOf([['orange', 'white', 'transparent']], { cell: 100, x: 150, y: 50 })

  it('finds the square under the point, and nothing on a see-through cell', () => {
    expect(colourSquareAt([fox()], 150, 50)).toMatchObject({ row: 0, col: 1, hex: '#ffffff' })
    expect(colourSquareAt([fox()], 250, 50)).toBeNull()
    expect(colourSquareAt([fox()], 150, 300)).toBeNull()
  })

  it('finds nothing where something drawn later covers any part of the square', () => {
    const circle = { type: 'circle', x: 50, y: 50, r: 10, colour: '#000000' }
    expect(colourSquareAt([fox(), circle], 50, 50)).toBeNull()
    // Only the square's corner is covered, the pointer is elsewhere in it.
    const corner = { type: 'square', x: 95, y: 95, size: 12, colour: '#000000' }
    expect(colourSquareAt([fox(), corner], 20, 20)).toBeNull()
    const words = { type: 'text', x: 150, y: 50, text: 'Hi', colour: '#000000', size: 16 }
    expect(colourSquareAt([fox(), words], 150, 50)).toBeNull()
    const later = { type: 'background', colour: '#000080' }
    expect(colourSquareAt([fox(), later], 50, 50)).toBeNull()
    // Something drawn elsewhere, or a later grid's see-through cell, covers nothing.
    const away = { type: 'circle', x: 350, y: 350, r: 10, colour: '#000000' }
    const clearCells = gridOf([[null, null]], { cell: 100, x: 100, y: 50 })
    expect(colourSquareAt([fox(), away, clearCells], 50, 50)).toMatchObject({ col: 0 })
  })

  it('reads the top grid where grids overlap, and only after the last clear()', () => {
    const top = gridOf([['navy']], { cell: 100, x: 50, y: 50 })
    expect(colourSquareAt([fox(), top], 50, 50).hex).toBe('#000080')
    expect(colourSquareAt([fox(), { type: 'clear' }], 50, 50)).toBeNull()
  })
})

describe('colourSquareAt: how much later drawing covers', () => {
  // One 100 px square, 0 to 100 both ways, then something drawn after it.
  const under = (...later) =>
    colourSquareAt([gridOf([['orange']], { cell: 100, x: 50, y: 50 }), ...later], 50, 50)
  const words = (text, x, size = 40) => ({ type: 'text', x, y: 50, text, colour: '#000000', size })

  it('allows for wide text: emoji, CJK and wide capitals', () => {
    expect(under(words('\u{1F98A}\u{1F98A}\u{1F98A}\u{1F98A}', 195))).toBeNull()
    expect(under(words('\u6F22\u6F22\u6F22\u6F22', 195))).toBeNull()
    expect(under(words('WWWWWW', 210))).toBeNull()
    const stamp = { type: 'stamp', emoji: '\u{1F98A}\u{1F98A}', x: 145, y: 50, size: 40 }
    expect(under(stamp)).toBeNull()
    expect(under(words('Hi', 300))).not.toBeNull()
  })

  const frame = (extra) => ({ outline: '#000000', width: 4, x: 200, y: 200, ...extra })

  it('lets an outline-only shape block only its outline', () => {
    expect(under(frame({ type: 'square', size: 150 }))).not.toBeNull()
    expect(under(frame({ type: 'circle', r: 120 }))).not.toBeNull()
    // The outline crosses the square, or the shape is filled.
    expect(under(frame({ type: 'square', size: 300 }))).toBeNull()
    expect(under(frame({ type: 'circle', r: 150 }))).toBeNull()
    expect(under(frame({ type: 'square', size: 150, colour: '#ff0000' }))).toBeNull()
    // A turned frame is a diamond whose edges stay clear of the corner square.
    expect(under(frame({ type: 'square', size: 150, angle: 45 }))).not.toBeNull()
    expect(under(frame({ type: 'polygon', sides: 4, size: 250 }))).toBeNull()
  })

  it('lets a diagonal line block only the squares near it', () => {
    const line = (x1, y1, x2, y2) => ({ type: 'line', x1, y1, x2, y2, colour: '#000000', width: 4 })
    // Its bounding box holds the square; the line itself passes well clear.
    expect(under(line(0, 300, 300, 0))).not.toBeNull()
    expect(under(line(0, 150, 150, 0))).toBeNull()
    expect(under(line(101, 0, 101, 100))).toBeNull()
    expect(under(line(40, 40, 60, 60))).toBeNull()
  })
})

describe('nearestCssName', () => {
  it('names the nearest CSS colour, exact or close', () => {
    expect(nearestCssName('#ffa500')).toEqual({ name: 'orange', exact: true })
    expect(nearestCssName('#e3b37f')).toEqual({ name: 'burlywood', exact: false })
    expect(nearestCssName('#808080')).toEqual({ name: 'grey', exact: true })
  })
})

function findPython() {
  const names = process.platform === 'win32' ? ['python', 'py', 'python3'] : ['python3', 'python']
  for (const name of names) {
    const probe = spawnSync(name, ['-c', 'import sys; print(sys.version_info >= (3, 8))'], {
      encoding: 'utf8',
      timeout: 15000,
    })
    if (probe.status === 0 && probe.stdout.trim() === 'True') return name
  }
  return null
}
const PYTHON = findPython()

describe.skipIf(!PYTHON)(
  'the stage module sends the list name and whether cells were tuples',
  () => {
    it('grid(fox, width=2) sends label fox; (r, g, b) cells add tuples', () => {
      const harness = `
import json, sys, types
_fake = types.ModuleType('js')
_fake.__hsStageCall = lambda name, payload: print(payload) or ''
sys.modules['js'] = _fake
stage = types.ModuleType('stage')
exec(compile(json.loads(sys.stdin.readline()), '<stage>', 'exec'), stage.__dict__)
from_stage = stage.__dict__
fox = ['orange', '#e3b37f']
from_stage['grid'](fox, width=2)
spy = [(255, 136, 0), 'navy']
from_stage['grid'](spy, width=2)
`
      const result = spawnSync(PYTHON, ['-I', '-c', harness], {
        input: `${JSON.stringify(STAGE_MODULE_PY)}\n`,
        encoding: 'utf8',
        timeout: 30000,
      })
      expect(result.stderr).toBe('')
      const [first, second] = result.stdout
        .trim()
        .split(/\r?\n/)
        .map((line) => JSON.parse(line))
      expect(first).toMatchObject({ label: 'fox', args: [['orange', '#e3b37f']] })
      expect(first).not.toHaveProperty('tuples')
      expect(second).toMatchObject({ label: 'spy', tuples: true, args: [['#ff8800', 'navy']] })
    })
  }
)
