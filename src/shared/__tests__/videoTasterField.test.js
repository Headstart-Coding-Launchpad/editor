// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { validateLesson } from '../../builder/lessonUtils.js'
import { validateLessonForMcp } from '../../../cli/validate.mjs'
import { lessonToYamlText, parseYamlLesson } from '../../../cli/yaml-converter.mjs'
import { applyLessonAuditMetadata } from '../lessonAudit.js'
import { decodeLessonFromFirestore, encodeLessonForFirestore } from '../lessonBlocksCodec.js'
import { buildLessonFork } from '../lessonForks.js'

// videoTaster: the Builder's "Video taster" tick box, one optional boolean on the lesson.
const MESSAGE = 'videoTaster must be true or false when provided'
const lesson = {
  id: 'talking-robot',
  type: 'python',
  title: 'Build a Talking Robot',
  description: 'Robot',
  tasks: [{ id: 1, taskType: 'information', title: 'Intro', explainer: 'Hello' }],
}
const ticked = { ...lesson, videoTaster: true }

describe.each([
  ['Builder', validateLesson],
  ['CLI', validateLessonForMcp],
])('%s videoTaster validation', (_name, validate) => {
  it.each([true, false, null, undefined])('accepts %s', (videoTaster) => {
    expect(validate({ ...lesson, videoTaster }).errors).not.toContain(MESSAGE)
  })

  it.each([['yes'], [1], [{}]])('rejects %j', (videoTaster) => {
    expect(validate({ ...lesson, videoTaster }).errors).toContain(MESSAGE)
  })
})

describe('videoTaster is kept', () => {
  it('through Firestore and YAML', () => {
    expect(decodeLessonFromFirestore(encodeLessonForFirestore(ticked)).videoTaster).toBe(true)
    expect(parseYamlLesson(lessonToYamlText(ticked)).videoTaster).toBe(true)
  })

  it('is left off a class copy, which is for enrolled children', () => {
    expect('videoTaster' in buildLessonFork(ticked, { name: 'Maple' })).toBe(false)
  })

  it('when a source file has a blank `videoTaster:` (null)', () => {
    const stored = applyLessonAuditMetadata(null, ticked).lesson
    const blank = applyLessonAuditMetadata(stored, { ...stored, videoTaster: null })
    expect(blank).toMatchObject({ material: false, lesson: { videoTaster: true } })
  })

  it('when a save leaves it out (a source file made before the tick)', () => {
    const stored = applyLessonAuditMetadata(null, ticked).lesson
    const { videoTaster: _omitted, ...source } = stored
    expect(applyLessonAuditMetadata(stored, source).material).toBe(false)
    const changed = applyLessonAuditMetadata(stored, { ...source, title: 'New title' })
    expect(changed.lesson).toMatchObject({ videoTaster: true, title: 'New title' })
  })

  it('until it is unticked, and is never invented', () => {
    const stored = applyLessonAuditMetadata(null, ticked).lesson
    const off = applyLessonAuditMetadata(stored, { ...stored, videoTaster: false })
    expect(off).toMatchObject({ material: true, lesson: { videoTaster: false } })
    const plain = applyLessonAuditMetadata(null, lesson).lesson
    expect('videoTaster' in applyLessonAuditMetadata(plain, lesson).lesson).toBe(false)
  })
})
