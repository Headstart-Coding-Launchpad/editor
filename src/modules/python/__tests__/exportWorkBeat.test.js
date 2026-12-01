import { describe, expect, it } from 'vitest'
import pythonExporter from '../exportWork.js'
import { validateBeatCall } from '../../../shared/beats/patterns.js'

describe('Export work with a very long beat', () => {
  it('leaves the sound file out and tells the tutor why', async () => {
    const part = validateBeatCall('play', ['x...'.repeat(16)], { tempo: 10 }).command
    const { files, notes } = await pythonExporter.buildPictures(
      { task: { title: 'Drums' }, work: { stage: { commands: [part, part, part, part] } } },
      { stem: 'drums' }
    )
    expect(files).toEqual([])
    expect(notes).toEqual([expect.stringMatching(/^Drums: .*too long to save/)])
  })
})
