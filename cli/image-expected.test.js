// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { validateLessonForMcp } from './validate.mjs'
import { buildReadyReport, validateAsPublished } from './lesson-ready.mjs'
import { lessonToYamlText, parseYamlLesson } from './yaml-converter.mjs'
import { buildCapabilities } from './capabilities.mjs'
import { normalizeTasksForExport } from '../src/builder/lessonUtils.js'
import { commonTaskFields } from '../src/builder/taskFormat.js'
import {
  decodeLessonFromFirestore,
  encodeLessonForFirestore,
} from '../src/shared/lessonBlocksCodec.js'

const info = (id, extra = {}) => ({
  id,
  taskType: 'information',
  title: `Slide ${id}`,
  explainer: 'Look at this.',
  ...extra,
})

const lessonOf = (tasks, extra = {}) => ({
  id: 'pictures-demo',
  type: 'python',
  title: 'Pictures',
  description: 'Tasks that expect pictures.',
  tasks,
  ...extra,
})

const PICTURE = '![A cat](https://example.test/cat.png?alt=media)\n\nLook at this.'
const missing = (list) => list.filter((m) => m.includes('imageExpected'))

const report = (lesson) =>
  buildReadyReport({
    lesson,
    validation: validateAsPublished(lesson),
    assets: { status: 'pass', checked: 0, broken: [], notChecked: [] },
    tasks: [],
  })

describe('imageExpected: a task that expects a picture', () => {
  it('stops lessons ready, naming every marked task that shows none', () => {
    const lesson = lessonOf([
      info(1, { imageExpected: true }),
      {
        type: 'group',
        id: 'g',
        title: 'G',
        subtasks: [info(7, { imageExpected: true }), info(8, { imageExpected: true })],
      },
      info(9, { imageExpected: true, explainer: PICTURE }),
    ])
    const result = report(lesson)
    expect(result.result).toBe('not_ready')
    expect(result.exitCode).toBe(1)
    const [error, ...more] = missing(result.steps.validate.errors)
    expect(more).toEqual([])
    expect(error).toContain('task 1 "Slide 1", task 7 "Slide 7", task 8 "Slide 8"')
    expect(error).not.toContain('task 9')
    expect(missing(result.steps.validate.warnings)).toEqual([])
  })

  it('is only a warning in lessons validate, so a lesson can be uploaded before its pictures', () => {
    for (const draft of [false, true]) {
      const result = validateLessonForMcp(
        lessonOf([info(1, { imageExpected: true, intent: 'Show a cat.' })], { draft })
      )
      expect(result.valid).toBe(true)
      expect(missing(result.warnings)).toHaveLength(1)
    }
  })

  it('leaves unmarked lessons as they were', () => {
    for (const extra of [{}, { imageExpected: false }]) {
      const lesson = lessonOf([info(1, extra)])
      expect(validateLessonForMcp(lesson).warnings).toEqual([])
      expect(report(lesson).result).toBe('ready')
    }
  })

  it('counts only a picture the task shows', () => {
    const shows = (extra) =>
      missing(validateAsPublished(lessonOf([info(1, { imageExpected: true, ...extra })])).errors)
        .length === 0
    expect(shows({ explainer: PICTURE })).toBe(true)
    // The attach script uses the whole suggestion line as alt text.
    expect(shows({ explainer: '![A list [1, 2] on screen](https://example.test/a.png)' })).toBe(
      true
    )
    expect(shows({ informationType: 'recap', leftContent: PICTURE })).toBe(true)
    expect(shows({ leftContent: PICTURE })).toBe(false)
    expect(shows({ informationType: 'introduction', explainer: PICTURE })).toBe(false)
    expect(shows({ explainer: '```markdown\n![A cat](https://example.test/cat.png)\n```' })).toBe(
      false
    )
    expect(shows({ explainer: 'Type `![A cat](cat.png)` to add one.' })).toBe(false)
    expect(shows({ explainer: '<!-- ![A cat](https://example.test/cat.png) -->' })).toBe(false)
    expect(shows({ explainer: '![A cat]()' })).toBe(false)
    expect(shows({ intent: PICTURE })).toBe(false)
    expect(shows({ options: [{ id: 'a', image: 'https://example.test/a.png', alt: 'A' }] })).toBe(
      true
    )
  })

  it('warns about a value that is not true or false, and still expects the picture', () => {
    const lesson = lessonOf([info(1, { imageExpected: 'yes' })])
    expect(validateLessonForMcp(lesson).warnings).toContain(
      'Task 1 imageExpected must be true or false'
    )
    expect(report(lesson).result).toBe('not_ready')
  })

  it('survives YAML conversion, upload and a Builder save', () => {
    const yamlText = `
id: pictures-demo
type: python
title: Pictures
description: Tasks that expect pictures.
tasks:
  - type: information
    title: Slide
    explainer: Look.
    imageExpected: true
  - type: binary
    title: Bits
    imageExpected: true
`
    const lesson = parseYamlLesson(yamlText)
    const marks = (l) => l.tasks.map((t) => t.imageExpected)
    expect(marks(lesson)).toEqual([true, true])
    expect(marks(parseYamlLesson(lessonToYamlText(lesson)))).toEqual([true, true])
    expect(marks(decodeLessonFromFirestore(encodeLessonForFirestore(lesson)))).toEqual([true, true])
    expect(marks({ tasks: normalizeTasksForExport(lesson.tasks) })).toEqual([true, true])
    // Switching an activity task to another format keeps only the shared fields.
    expect(commonTaskFields(lesson.tasks[1]).imageExpected).toBe(true)
  })

  it('is listed in lessons capabilities for lesson tooling', () => {
    expect(buildCapabilities().taskFields.common.fields).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'imageExpected', type: 'boolean' })])
    )
  })
})
