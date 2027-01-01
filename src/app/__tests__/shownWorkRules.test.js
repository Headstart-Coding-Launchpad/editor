// The emulator rules tests (tests/rules) need Java, so this checks the one rule expression
// that lets a shown child update their broadcast by evaluating it against plain objects.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const rules = JSON.parse(
  readFileSync(resolve(process.cwd(), 'database.rules.json'), 'utf8').replace(/^\s*\/\/.*$/gm, '')
).rules

const snapshot = (value, up = null) => ({
  val: () => value ?? null,
  exists: () => value != null,
  child: (key) => snapshot(value?.[key], snapshot(value, up)),
  parent: () => up,
})

const live = { active: true, source: 'student', sourceStudentId: 'kid', sourceStudentName: 'Sam' }

function childMayWrite(before, after, uid = 'kid') {
  const expression = rules.sessions.$lessonId.teacherLive?.['.write']
  if (!expression) return false // the session-level rule is teachers only
  const session = snapshot({ teacherLive: before, students: { kid: { displayName: 'Sammy' } } })
  const evaluate = new Function('auth', 'data', 'newData', `return ${expression}`)
  return evaluate({ uid }, session.child('teacherLive'), snapshot(after))
}

describe('teacherLive rule: a child whose work is shown to the class', () => {
  it('lets that child update their shown work, in either mode', () => {
    expect(childMayWrite(live, { ...live, code: 'print(2)', taskId: 2 })).toBe(true)
    const panel = { ...live, mode: 'panel' }
    expect(childMayWrite(panel, { ...panel, code: 'x' })).toBe(true)
    // Renamed by the tutor while shown.
    expect(childMayWrite(live, { ...live, sourceStudentName: 'Sammy' })).toBe(true)
  })

  it('refuses everything else', () => {
    expect(childMayWrite(live, { ...live, code: 'x' }, 'other')).toBe(false)
    expect(childMayWrite(null, live)).toBe(false)
    expect(childMayWrite(live, null)).toBe(false)
    const tutor = { active: true, source: 'teacher' }
    expect(childMayWrite(tutor, live)).toBe(false)
    const panel = { ...live, mode: 'panel' }
    expect(childMayWrite(panel, live)).toBe(false)
    for (const change of [
      { active: false },
      { source: 'teacher' },
      { sourceStudentId: 'other' },
      { sourceStudentName: 'Teacher' },
      { mode: 'panel' },
      { layout: 'stage' },
      { publisher: 'dashboard' },
    ]) {
      expect(childMayWrite(live, { ...live, ...change })).toBe(false)
    }
  })
})
