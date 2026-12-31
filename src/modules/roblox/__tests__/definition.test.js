import { describe, expect, it } from 'vitest'
import { getModuleDefinition } from '../../definitions.js'
import { PLAYGROUND_LESSON_TYPES } from '../../../shared/composedLesson.js'

const definition = getModuleDefinition('roblox')
const task = {
  id: 1,
  steps: [{ text: 'Type <this>', code: 'if a < b then' }],
  checkIt: 'You zoom.',
  stuck: ['Look up', 'Ask'],
}

describe('Roblox Studio module definition', () => {
  it('offers nothing to run, edit, reset or play with on the website', () => {
    expect(definition.capabilities).toMatchObject({ studioPanel: true, run: 'none' })
    expect(definition.capabilities.teacherEditor).toBeNull()
    expect(definition.lifecycle.hasPersonalSandbox({ sandboxStarter: 'x' })).toBe(false)
    expect(definition.lifecycle.hasComplete({ completeCode: 'x' })).toBe(false)
    expect(definition.workSlot.taskReset).toBe(false)
    expect(definition.workSlot.starter(task)).toBe('')
    expect(PLAYGROUND_LESSON_TYPES).not.toContain('roblox')
  })

  it('prints the steps, the check line and the hints, escaped', () => {
    const esc = (text) => text.replace(/</g, '&lt;').replace(/>/g, '&gt;')
    const html = definition.authoring.printTask(task, { esc })
    expect(html).toContain('Type &lt;this&gt;')
    expect(html).toContain('if a &lt; b then')
    expect(html).toContain('You zoom.')
    expect(html).toContain('Look up<br>Ask')
    expect(definition.authoring.printTask({ id: 1 }, { esc })).toBe('')
  })
})
