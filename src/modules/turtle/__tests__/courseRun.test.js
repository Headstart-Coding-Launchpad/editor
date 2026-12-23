// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import {
  courseCardChip,
  courseMapHeading,
  mergeCourseRunResults,
  runTurtleTask,
  summarizeCourseResult,
} from '../courseRun.js'
import definition from '../definition.js'
import { judgeRun } from '../../../app/hooks/runJudge.js'
import { buildTurtleProgram } from '../shim.js'
import { getTaskCourse } from '../course.js'

const MAP_A = '#>.G#'
const MAP_B = '#>..G#\n#.*..#'

function mapRun(status, outcome = {}) {
  return {
    status,
    variables: { x: { type: 'int', json: '1' } },
    turtle: {
      state: { x: 1, y: 2, heading: 0 },
      commands: [{ type: 'line', x1: 0, y1: 0, x2: 1, y2: 2 }],
      calls: [{ name: 'forward', args: [] }],
      course: {
        type: 'grid',
        vehicle: 'rover',
        goalReached: true,
        crashed: false,
        crash: null,
        pickups: 0,
        pickupsTotal: 0,
        moves: 2,
        stopped: null,
        message: null,
        ...outcome,
      },
    },
  }
}

describe('runTurtleTask', () => {
  it('runs an ordinary task once, with the first-run options', async () => {
    const runPython = vi.fn(async () => ({ status: 'success' }))
    const onOutput = vi.fn()
    await runTurtleTask(
      'turtle.forward(10)',
      { id: 1 },
      {
        runPython,
        onOutput,
        firstRunOptions: { capture: { panel: true } },
      }
    )
    expect(runPython).toHaveBeenCalledTimes(1)
    expect(runPython.mock.calls[0][0]).toBe(buildTurtleProgram('turtle.forward(10)'))
    expect(runPython.mock.calls[0][1]).toEqual({
      onOutput,
      capture: { panel: true, lineOffset: 2 },
    })
  })

  it('tells every run how many lines come before the code, for error line numbers', async () => {
    const runPython = vi.fn(async () => mapRun('success'))
    const course = { type: 'grid', vehicle: 'rover', maps: [MAP_A, MAP_B] }
    const firstRunOptions = { capture: null }
    await runTurtleTask('turtle.forward()', { id: 1 }, { runPython, firstRunOptions })
    await runTurtleTask('turtle.forward()', { id: 7, course }, { runPython, firstRunOptions })
    expect(runPython.mock.calls.map((call) => call[1].capture?.lineOffset)).toEqual([2, 2, 2])
  })

  it('runs a course once per map, setting up each map on line 2, headed in the output', async () => {
    const task = { id: 7, course: { type: 'grid', vehicle: 'rover', maps: [MAP_A, MAP_B] } }
    const runPython = vi.fn(async () => mapRun('success'))
    const onOutput = vi.fn()
    const result = await runTurtleTask('turtle.forward()', task, {
      runPython,
      onOutput,
      firstRunOptions: { record: { lineOffset: 2 } },
    })
    expect(runPython).toHaveBeenCalledTimes(2)
    const [first, second] = runPython.mock.calls
    const course = getTaskCourse(task)
    expect(first[0].split('\n')[1]).toBe(
      `_turtle_course_setup(${JSON.stringify(JSON.stringify({ type: 'grid', vehicle: 'rover', map: MAP_A, index: 0, count: 2, taskId: '7' }))})`
    )
    expect(first[0].split('\n').slice(2).join('\n')).toBe('turtle.forward()')
    expect(second[0]).toContain(JSON.stringify(JSON.stringify(course.maps[1])).slice(1, 20))
    // Slow-mo / the name-tag panel follow map 1 only.
    expect(first[1].record).toEqual({ lineOffset: 2 })
    expect(second[1]).not.toHaveProperty('record')
    expect(onOutput.mock.calls.map((call) => call[0])).toEqual([
      courseMapHeading(0, 2),
      courseMapHeading(1, 2),
    ])
    expect(result.status).toBe('success')
    expect(result.turtle.course).toMatchObject({ type: 'grid', vehicle: 'rover', taskId: '7' })
    expect(result.turtle.course.maps).toHaveLength(2)
  })

  it('heads nothing for a single map', async () => {
    const onOutput = vi.fn()
    await runTurtleTask(
      '',
      { course: { type: 'grid', map: MAP_A } },
      {
        runPython: async () => mapRun('success'),
        onOutput,
      }
    )
    expect(onOutput).not.toHaveBeenCalled()
  })

  it('stops after a map whose run errors; the rest are not run', async () => {
    const runPython = vi.fn(async () => mapRun('error', { goalReached: false }))
    const result = await runTurtleTask(
      '',
      { course: { type: 'grid', maps: [MAP_A, MAP_B] } },
      {
        runPython,
      }
    )
    expect(runPython).toHaveBeenCalledTimes(1)
    expect(result.status).toBe('error')
    expect(result.turtle.course.maps[1]).toMatchObject({
      status: 'not_run',
      goalReached: false,
      pickupsTotal: 1,
      commands: [],
    })
  })

  it('carries on after a crash (not an error)', async () => {
    const runPython = vi.fn(async () =>
      mapRun('success', {
        crashed: true,
        goalReached: false,
        crash: { message: 'Bump.', x: 0, y: 0 },
      })
    )
    const result = await runTurtleTask(
      '',
      { course: { type: 'grid', maps: [MAP_A, MAP_B] } },
      {
        runPython,
      }
    )
    expect(runPython).toHaveBeenCalledTimes(2)
    expect(result.status).toBe('success')
  })

  it('is stopped when any map is stopped, or Stop is pressed between maps', async () => {
    const stopped = await runTurtleTask(
      '',
      { course: { type: 'grid', maps: [MAP_A, MAP_B] } },
      {
        runPython: async () => ({ status: 'stopped' }),
      }
    )
    expect(stopped.status).toBe('stopped')

    let stops = 0
    const runPython = vi.fn(async () => {
      stops += 1
      return mapRun('success')
    })
    const between = await runTurtleTask(
      '',
      { course: { type: 'grid', maps: [MAP_A, MAP_B] } },
      {
        runPython,
        getStopCount: () => stops,
      }
    )
    expect(runPython).toHaveBeenCalledTimes(1)
    expect(between.status).toBe('stopped')
  })
})

describe('mergeCourseRunResults', () => {
  it("keeps map 1's run for the usual checks and adds every map's outcome and drawing", () => {
    const course = getTaskCourse({
      course: { type: 'grid', vehicle: 'rover', maps: [MAP_A, MAP_B] },
    })
    const merged = mergeCourseRunResults(
      course,
      [mapRun('success'), mapRun('success', { goalReached: false, pickups: 1, pickupsTotal: 1 })],
      12
    )
    expect(merged.variables).toEqual({ x: { type: 'int', json: '1' } })
    expect(merged.turtle.calls).toEqual([{ name: 'forward', args: [] }])
    expect(merged.turtle.course.taskId).toBe('12')
    expect(merged.turtle.course.maps[0]).toMatchObject({
      index: 0,
      status: 'success',
      goalReached: true,
      commands: [expect.objectContaining({ type: 'line' })],
      state: { x: 1, y: 2, heading: 0 },
    })
    expect(merged.turtle.course.maps[1]).toMatchObject({ index: 1, goalReached: false, pickups: 1 })
  })
})

describe('course summaries for the tutor', () => {
  const twoMaps = (second) =>
    mergeCourseRunResults(
      getTaskCourse({ course: { type: 'grid', maps: [MAP_A, MAP_B] } }),
      [mapRun('success'), second],
      5
    ).turtle

  it('counts maps reached, crashes and pickups', () => {
    expect(
      summarizeCourseResult(
        twoMaps(
          mapRun('success', { crashed: true, goalReached: false, pickups: 1, pickupsTotal: 1 })
        )
      )
    ).toEqual({ maps: 2, reached: 1, crashed: 1, pickups: 1, pickupsTotal: 1 })
    expect(summarizeCourseResult({ commands: [] })).toBeNull()
  })

  it('shows "2/3 maps"-style chips with several maps', () => {
    const task = { id: 5, course: { type: 'grid', maps: [MAP_A, MAP_B] } }
    expect(courseCardChip(task, twoMaps(mapRun('success')))).toMatchObject({
      label: '2/2 maps',
      tone: 'good',
    })
    expect(
      courseCardChip(task, twoMaps(mapRun('success', { crashed: true, goalReached: false })))
    ).toMatchObject({
      label: '1/2 maps',
      tone: 'bad',
      title: expect.stringMatching(/crashed on 1/),
    })
  })

  it('shows "Reached goal" or "Crashed" with one map, and nothing for another task', () => {
    const task = { id: 9, course: { type: 'grid', map: MAP_A } }
    const one = (outcome) =>
      mergeCourseRunResults(getTaskCourse(task), [mapRun('success', outcome)], 9).turtle
    expect(courseCardChip(task, one({}))).toMatchObject({ icon: '🏁', label: 'Reached goal' })
    expect(
      courseCardChip(
        task,
        one({
          goalReached: false,
          crashed: true,
          crash: { message: 'The rover hit a wall at row 1, column 3.' },
        })
      )
    ).toMatchObject({
      icon: '💥',
      label: 'Crashed',
      title: 'The rover hit a wall at row 1, column 3.',
    })
    expect(courseCardChip(task, one({ goalReached: false }))).toMatchObject({
      label: 'Not at goal',
    })
    expect(courseCardChip({ ...task, id: 10 }, one({}))).toBeNull()
    expect(courseCardChip({ id: 9 }, one({}))).toBeNull()
  })
})

// The console shows the runtime's headings and crash messages; checks judge only what the
// student's program printed (and the answers typed to it).
describe('output checks on a course run', () => {
  const crash = 'The rover hit a wall at row 1, column 1.'
  async function runCourse(maps, { prints = '', crashes = false, catches = false } = {}) {
    const task = { id: 7, course: { type: 'grid', vehicle: 'rover', maps } }
    let console_ = ''
    const result = await runTurtleTask('turtle.forward()', task, {
      onOutput: (text) => {
        console_ += text
      },
      runPython: async (_program, { onOutput }) => {
        if (prints) onOutput(prints, 'stdout', null)
        if (!crashes) return mapRun('success')
        const run = mapRun('success', { goalReached: false, crashed: true, message: crash })
        // A bare `except:` swallows the stop: the worker then prints nothing of its own.
        if (catches) return run
        onOutput(`${crash}\n`, 'stdout', null)
        return { ...run, turtle: { ...run.turtle, printedHalt: `${crash}\n` } }
      },
    })
    const passes = (check) =>
      judgeRun({
        task: { ...task, check },
        definition,
        code: 'turtle.forward()',
        status: result.status,
        outputRaw: console_,
        result,
        panelContext: {},
        alreadySolved: false,
        isFreePlay: false,
      }).passed
    return { console_, passes }
  }

  it('headings alone are no output', async () => {
    const { console_, passes } = await runCourse([MAP_A, MAP_B])
    expect(console_).toBe(courseMapHeading(0, 2) + courseMapHeading(1, 2))
    expect(passes({ type: 'output_empty' })).toBe(true)
    expect(passes({ type: 'output_not_empty' })).toBe(false)
    expect(passes({ type: 'output', operator: 'contains', value: 'Map' })).toBe(false)
  })

  it('counts only the student’s lines, with headings and crashes left on screen', async () => {
    const { console_, passes } = await runCourse([MAP_A, MAP_B], { prints: 'go\n', crashes: true })
    expect(console_).toContain(courseMapHeading(1, 2))
    expect(console_).toContain(crash)
    expect(passes({ type: 'output_line_count', value: 2 })).toBe(true)
    expect(passes({ type: 'output', operator: 'contains', value: 'wall' })).toBe(false)
  })

  it('a crash message on a single map is no output either', async () => {
    const { console_, passes } = await runCourse([MAP_A], { crashes: true })
    expect(console_).toBe(`${crash}\n`)
    expect(passes({ type: 'output_empty' })).toBe(true)
  })

  it('keeps what the student printed, even words like the runtime’s', async () => {
    const { passes } = await runCourse([MAP_A], { prints: `${crash}\n`, crashes: true })
    expect(passes({ type: 'output', operator: 'contains', value: 'wall' })).toBe(true)
    expect(passes({ type: 'output_line_count', value: 1 })).toBe(true)
  })

  it('keeps the same words when the student caught the stop and printed them', async () => {
    const prints = `Oh no: ${crash}\n`
    const { passes } = await runCourse([MAP_A], { prints, crashes: true, catches: true })
    expect(passes({ type: 'output', operator: 'contains', value: 'wall' })).toBe(true)
  })
})
