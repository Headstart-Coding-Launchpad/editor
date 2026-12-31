import { readFileSync } from 'node:fs'
import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'
import { lessonToYamlText, parseYamlLesson } from '../../../cli/yaml-converter.mjs'
import { validateLessonForMcp } from '../../../cli/validate.mjs'
import { validateLesson } from '../../builder/lessonUtils'
import { getModuleDefinition } from '../../modules/definitions.js'
import { evaluateSingleCheck } from '../../modules/checks.js'
import { buildPanelLesson } from '../roblox/lesson.js'
import { hasLine } from '../roblox/luaLines.js'

// The Fun moment, from the lesson file: the author writes what the child must have made, and the
// panel gets something it can look for, with the author's hint beside it.
const YAML = `
id: race
type: composed
title: Race
description: Build a race.
studio:
  folder: Race
  starter:
    - class: Part
      name: Start Line
      size: [10, 1, 2]
      position: [0, 0.5, 0]
      children:
        - class: Script
          name: CountdownScript
          source: |
            local sign = script.Parent.Gui.Words
            -- your loop goes here
tasks:
  - title: Count down to GO
    moduleType: roblox
    steps:
      - text: Open CountdownScript
      - text: "Type the loop:"
        code: |
          for count = 3, 1, -1 do
              sign.Text = count
              task.wait(1)
          end
      - text: "Then your GO line, under end:"
        code: sign.Text = "GO!"
      - text: Press Play
    check:
      - type: script_line
        script: CountdownScript
        in: Start Line
        line: for count = 3, 1, -1 do
        hint: "Your loop needs three numbers: start at 3, stop at 1, step -1."
      - type: script_line
        script: CountdownScript
        line: sign.Text = "<any>"
        after: for count = 3, 1, -1 do
        hint: Put your GO line under \`end\`, so it happens once.
`
const lesson = () => parseYamlLesson(YAML)
const withCheck = (check) => {
  const value = lesson()
  value.tasks[0].check = check
  return value
}
const problems = (check, kind = 'errors') =>
  [validateLesson, validateLessonForMcp].map((validate) =>
    validate(withCheck(check))[kind].join('\n')
  )
const expectClean = (check) => expect(problems(check)).toEqual(['', ''])
const expectProblem = (check, text, kind) => {
  for (const found of problems(check, kind)) expect(found).toContain(text)
}
const sent = (check) => buildPanelLesson(withCheck(check)).tasks[0].checks

describe('a Roblox task’s checks, from YAML to the Studio panel', () => {
  it('validates, and sends each line to look for with its hint and the steps a pass ticks', () => {
    expect(validateLessonForMcp(lesson())).toEqual({ valid: true, errors: [], warnings: [] })
    expect(validateLesson(lesson()).errors).toEqual([])
    const [task] = buildPanelLesson(lesson()).tasks
    expect(task.checks).toEqual([
      {
        kind: 'line',
        name: 'CountdownScript',
        parent: 'Start Line',
        line: 'for count = 3, 1, -1 do',
        hint: 'Your loop needs three numbers: start at 3, stop at 1, step -1.',
      },
      {
        kind: 'line',
        name: 'CountdownScript',
        line: 'sign.Text = "<any>"',
        after: 'for count = 3, 1, -1 do',
        hint: 'Put your GO line under `end`, so it happens once.',
      },
    ])
    expect(task.checkedSteps).toEqual([2, 3])
    expect(parseYamlLesson(lessonToYamlText(lesson()))).toEqual(lesson())
  })

  it('leaves a task with no check as it was', () => {
    const [task] = buildPanelLesson(withCheck(undefined)).tasks
    expect(task).not.toHaveProperty('checks')
    expect(task).not.toHaveProperty('checkedSteps')
  })

  it('knows a new object from the ones the starter has', () => {
    expect(sent({ type: 'object_created', class: 'Part' })).toEqual([
      { kind: 'object', class: 'Part', more: 1 },
    ])
    expect(
      sent({ type: 'object_created', class: 'Part', object: 'Pad', in: 'Race', count: 2 })
    ).toEqual([{ kind: 'object', class: 'Part', name: 'Pad', parent: 'Race', more: 1 }])
    expect(sent({ type: 'object_exists', object: 'CountdownScript', in: 'Start Line' })).toEqual([
      { kind: 'object', name: 'CountdownScript', parent: 'Start Line', more: 0 },
    ])
  })

  it('compares size, place and look with the starter, or with what the author asks for', () => {
    const line = { kind: 'property', class: 'Part', name: 'Start Line' }
    const object = 'Start Line'
    const size = { ...line, property: 'Size', type: 'Vector3' }
    expect(sent({ type: 'object_resized', object })).toEqual([
      { ...size, not: [[10, 1, 2]], within: 0.05 },
    ])
    expect(sent({ type: 'object_resized', object, axis: 'x', atLeast: 20 })).toEqual([
      { ...size, axis: 1, atLeast: 20, atMost: undefined, within: 0.05 },
    ])
    expect(sent({ type: 'object_moved', object })).toEqual([
      { ...line, property: 'Position', type: 'Vector3', not: [[0, 0.5, 0]], within: 2 },
    ])
    // The starter says nothing of its material, so it is a new part's.
    expect(sent({ type: 'object_property', object, property: 'material' })).toEqual([
      {
        ...line,
        property: 'Material',
        type: 'EnumItem',
        enum: 'Material',
        not: ['Plastic'],
        within: 0.01,
      },
    ])
    expect(
      sent({ type: 'object_property', object, property: 'color', value: [255, 0, 0] })
    ).toEqual([{ ...line, property: 'Color', type: 'Color3', is: [255, 0, 0], within: 5 }])
  })

  it('says what is wrong with a check', () => {
    const script = 'CountdownScript'
    const object = 'Start Line'
    expectProblem(
      { type: 'code_contains', value: 'x' },
      'check 1 has type "code_contains", which is not one of: script_line,'
    )
    expectProblem([], 'check is an empty list')
    expectProblem({ type: 'script_line', script }, 'check 1 (script_line) needs line')
    expectProblem(
      { type: 'script_line', script, line: 'a = 1\nb = 2' },
      'line must be one line of Lua'
    )
    expectProblem(
      { type: 'script_line', script, line: 'a = 1', value: 2 },
      'has value, which it does not take (it takes: script, in,'
    )
    expectProblem(
      { type: 'object_property', object, property: 'colour' },
      'cannot be checked on a Part (what can: size,'
    )
    expectProblem(
      { type: 'object_property', object, property: 'size', value: 4 },
      'value must be 3 numbers'
    )
    expectProblem({ type: 'object_resized', object, atLeast: 4 }, 'needs axis')
    expectProblem(
      { type: 'object_property', object, property: 'color', axis: 'x' },
      'has an axis, but color has none'
    )
    expectProblem(
      { type: 'object_moved', object: 'Coin' },
      'the starter does not say what position was'
    )
    expectProblem(
      { type: 'object_exists', object: 'Coin' },
      'looks for "Coin", which is not in the starter',
      'warnings'
    )
    expectProblem({ type: 'object_exists', object: 'Coin' }, 'has no hint', 'warnings')
  })

  it('refuses checks that are right before the child does anything', () => {
    const already = 'already passes on the starter'
    const object = 'Start Line'
    const typed = { type: 'script_line', script: 'CountdownScript', line: 'local sign = <any>' }
    expectProblem(typed, already)
    expectProblem({ type: 'object_exists', object }, already)
    expectProblem({ type: 'object_property', object, property: 'size', value: [11, 1, 2] }, already)
    expectClean([typed, { type: 'object_resized', object }])
  })

  it('lets a “fix the typo” task be written: the validator cannot read typos', () => {
    const value = withCheck({ type: 'script_no_error', script: 'CountdownScript', hint: 'Fix it.' })
    value.studio.starter[0].children[0].source = 'print("hi"'
    expect(validateLessonForMcp(value)).toEqual({ valid: true, errors: [], warnings: [] })
    value.tasks[0].check = [
      value.tasks[0].check,
      { type: 'script_line', script: 'CountdownScript', line: 'print("hi"', hint: 'Keep it.' },
    ]
    expect(validateLesson(value).errors).toEqual([])
  })

  it('does not pass a new SpawnLocation on the new place’s own spawn pad', () => {
    const spawn = { type: 'object_created', class: 'SpawnLocation' }
    expect(sent(spawn)).toEqual([{ kind: 'object', class: 'SpawnLocation', more: 1 }])
    const value = withCheck(spawn)
    value.studio.starter.push({ class: 'SpawnLocation', name: 'Home' })
    // The starter's own takes the default pad away.
    expect(buildPanelLesson(value).tasks[0].checks[0].more).toBe(1)
  })

  it('reports an empty entry in the list of checks without crashing', () => {
    const typed = { type: 'script_line', script: 'CountdownScript', line: 'task.wait(1)' }
    expectProblem([null, typed], 'check 1 has type ""')
    expect(sent([null, typed])).toHaveLength(1)
    expect(buildPanelLesson(withCheck([null, typed])).tasks[0].checkedSteps).toEqual([2])
  })

  // The examples lesson authors copy, on what a child would really type.
  it('has worked examples in the docs that validate and judge as they say', () => {
    const doc = readFileSync('docs/authoring/roblox.md', 'utf8').replace(/\r\n/g, '\n')
    const examples = [...doc.matchAll(/```yaml\n((?:# .*\n)?check:\n[\s\S]*?)```/g)]
    const [count, go, light, build] = examples.map(([, body]) => load(body).check)
    for (const check of [count, go, light]) expectClean(check)
    const value = withCheck(build)
    const part = { class: 'Part', size: [4, 1, 20], position: [0, 0, 9], material: 'Wood' }
    value.studio.starter.push({ ...part, name: 'Track' }, { ...part, name: 'Finish' })
    expect(validateLessonForMcp(value)).toEqual({ valid: true, errors: [], warnings: [] })
    const passes = (check, script) =>
      withCheck(check) && sent(check).every((found) => hasLine(script, found))
    const loop = `for count = 3,1,-1 do -- down
      print(count)
      sign.Text = count
      task.wait( 1 )
    end`
    expect(passes(count, loop)).toBe(true)
    expect(passes(count, loop.replace('3,1,-1', '3, 1'))).toBe(false)
    expect(passes(count, `${loop.replace('sign.Text = count', '')}\nsign.Text = count`)).toBe(false)
    expect(passes(go, `${loop}\nsign.Text = 'Off you go!'`)).toBe(true)
    expect(passes(go, loop.replace('print(count)', 'sign.Text = "GO!"'))).toBe(false)
    const colour = 'pad1.Color = Color3.fromRGB(0, 255,0)'
    expect(passes(light, `${loop}\nsign.Text = "GO!"\n${colour}`)).toBe(true)
    expect(passes(light, `${loop}\n${colour.replace(',0)', ')')}`)).toBe(false)
  })

  it('needs a starter to look in a script', () => {
    const value = withCheck({ type: 'script_no_error', script: 'CountdownScript' })
    delete value.studio
    expect(validateLesson(value).errors.join()).toContain('the lesson has no studio.starter')
  })

  it('never marks a child on the website, who has no Studio to look in', () => {
    const { checking } = getModuleDefinition('roblox')
    expect(checking.evaluateWithoutRun(lesson().tasks[0], '')).toBeNull()
    expect(evaluateSingleCheck(lesson().tasks[0].check[0], '')).toBe(false)
  })
})
