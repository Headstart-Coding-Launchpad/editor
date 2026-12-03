// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { validateLesson } from '../../builder/lessonUtils'
import { validateLessonForMcp } from '../../../cli/validate.mjs'
import { buildCapabilities } from '../../../cli/capabilities.mjs'
import { builtInOnly } from './helpers/builtInModules.js'

// Which modules a core (or shared Python) check works on is declared on the check definition
// (`appliesTo`), so `lessons capabilities` and the Turtle validator follow the runtime.

const capabilities = buildCapabilities({ requests: [] })

const modulesListing = (type) =>
  builtInOnly(capabilities.modules.filter((m) => m.checkTypes.includes(type)).map((m) => m.type))
    .slice()
    .sort()

const CODE_MODULES = ['arcade', 'electronics', 'html', 'python', 'turtle']
const OUTPUT_MODULES = ['electronics', 'html', 'python', 'turtle']
const RUN_STATUS_MODULES = ['electronics', 'python', 'turtle']

describe('lessons capabilities lists checks on the modules that evaluate them', () => {
  it.each([
    ['code', CODE_MODULES],
    ['output', OUTPUT_MODULES],
    ['output_line_count', OUTPUT_MODULES],
    ['output_not_empty', OUTPUT_MODULES],
    ['output_empty', OUTPUT_MODULES],
    ['code_no_error', RUN_STATUS_MODULES],
    ['variable_equals', ['python', 'scratch', 'turtle']], // Scratch's is its own check
    ['variable_exists', ['python', 'turtle']],
    ['code_structure', ['python']],
  ])('%s', (type, modules) => {
    expect(modulesListing(type)).toEqual(modules)
  })
})

const turtleLesson = (check) => ({
  id: 'turtle-demo',
  type: 'turtle',
  title: 'Demo',
  description: 'Draw',
  tasks: [{ id: 1, title: 'Draw', starterCode: 'import turtle', check }],
})

describe.each([
  ['Builder', validateLesson],
  ['CLI', validateLessonForMcp],
])('Turtle accepts the checks its runs honour (%s)', (_name, validate) => {
  it.each([
    { type: 'code_no_error' },
    { type: 'output', operator: 'contains', value: 'done' },
    { type: 'output_contains', value: 'done' },
    { type: 'output_line_count', operator: 'equals', value: 2 },
    { type: 'output_not_empty' },
    { type: 'output_empty' },
    { type: 'variable_exists', name: 'sides' },
    { type: 'variable_equals', name: 'sides', value: '4' },
  ])('accepts $type', (check) => {
    expect(validate(turtleLesson(check)).errors).toEqual([])
  })

  it.each([
    [{ type: 'output', operator: 'contains' }, 'no check value'],
    [{ type: 'variable_equals', value: '4' }, 'no variable name'],
    [{ type: 'stage_pixel', x: 1, y: 1, colour: 'red' }, 'unknown type'],
    [{ type: 'answer', operator: 'contains', value: 'x' }, 'unknown type'],
    [{ type: 'html_element', selector: 'p' }, 'unknown type'],
  ])('rejects %o', (check, message) => {
    expect(validate(turtleLesson(check)).errors.join('\n')).toContain(message)
  })
})
