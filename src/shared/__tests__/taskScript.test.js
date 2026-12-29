// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { validateLessonForMcp } from '../../../cli/validate.mjs'
import { lessonToYamlText, parseYamlLesson } from '../../../cli/yaml-converter.mjs'
import { normalizeTasksForExport, validateLesson } from '../../builder/lessonUtils.js'
import { commonTaskFields } from '../../builder/taskFormat.js'
import { decodeLessonFromFirestore, encodeLessonForFirestore } from '../lessonBlocksCodec.js'
import { buildLessonFork } from '../lessonForks.js'
import { getTaskScript } from '../taskScript.js'

const SCRIPT = [
  { say: 'We will count.', add: 'for n in range(3):\n    print(n)' },
  { say: 'What happens?' },
]
const lessonWith = (script) => ({
  id: 'loops',
  type: 'python',
  title: 'Loops',
  description: 'Counting.',
  tasks: [
    { id: 1, taskType: 'information', title: 'Hello', explainer: 'Hi.', script },
    {
      type: 'group',
      id: 'g',
      title: 'G',
      subtasks: [{ id: 2, title: 'Go', explainer: 'Go.', script }],
    },
  ],
})
const scripts = (lesson) => [lesson.tasks[0].script, lesson.tasks[1].subtasks[0].script]
const about = (list) => list.filter((m) => m.includes('script'))
const validate = (script) => {
  const { errors, warnings } = validateLessonForMcp(lessonWith(script))
  return { errors: about(errors), warnings: about(warnings) }
}

describe('the recording script of a task', () => {
  it('is kept by the CLI, the Builder save, a format switch, a class fork and Firestore', () => {
    const lesson = lessonWith(SCRIPT)
    const both = [SCRIPT, SCRIPT]
    expect(validate(SCRIPT)).toEqual({ errors: [], warnings: [] })
    expect(about(validateLesson(lesson).errors)).toEqual([])
    expect(scripts(parseYamlLesson(lessonToYamlText(lesson)))).toEqual(both)
    expect(scripts({ tasks: normalizeTasksForExport(lesson.tasks) })).toEqual(both)
    expect(commonTaskFields(lesson.tasks[0]).script).toEqual(SCRIPT)
    expect(scripts(buildLessonFork(lesson, { id: 'maple', name: 'Maple' }))).toEqual(both)
    const stored = encodeLessonForFirestore(lesson)
    expect(JSON.stringify(stored)).not.toContain('We will count') // sealed with the answers
    expect(scripts(decodeLessonFromFirestore(stored))).toEqual(both)
  })

  it.each([
    ['Hello', 'script must be a list of { say, add? } lines'],
    [['Hello'], 'script line 1 must be { say, add? }'],
    [[{ say: 'Hi' }, { add: 'x' }], 'script line 2 needs say: the words to say, as text'],
    [[{ say: ' ' }], 'script line 1 needs say: the words to say, as text'],
    [[{ say: 'Hi', add: ['x'] }], 'script line 1 add must be text: the code to type'],
  ])('rejects %j', (script, message) => {
    expect(validate(script).errors).toEqual([`Task 1 ${message}`, `Task 2 ${message}`])
  })

  it('warns about what will not fit the strip, and unknown fields', () => {
    const [say, wide, tall, extra] = [
      [{ say: 'a'.repeat(221) }],
      [{ say: 'Hi', add: 'x'.repeat(41) }],
      [{ say: 'Hi', add: 'x\n'.repeat(6) + 'x' }],
      [{ say: 'Hi', note: 'x' }],
    ].map((script) => validate(script).warnings[0])
    expect(say).toContain('Task 1 script line 1 say is over 220 characters')
    expect(wide).toContain('Task 1 script line 1 add is over 6 lines or 40 characters a line')
    expect(tall).toBe(wide)
    expect(extra).toBe('Task 1 script line 1 has unknown fields (note); they are ignored')
    const fits = [{ say: 'a'.repeat(220), add: `${'x'.repeat(40)}\n`.repeat(6) }]
    expect(validate(fits)).toEqual({ errors: [], warnings: [] })
  })

  it('shows only lines with words', () => {
    expect(getTaskScript({ script: [{ say: '' }, null, { say: 'Hi', add: '' }] })).toEqual([
      { say: 'Hi' },
    ])
    expect(getTaskScript({ script: 'Hi' })).toEqual([])
    expect(getTaskScript(undefined)).toEqual([])
  })
})
