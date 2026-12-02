// The exported project (.sb3, pictures, share link) shows the stage as the child saved it.
import { describe, expect, it } from 'vitest'
import { resolveScratchProject } from '../export/projectModel.js'

const task = {
  id: 't1',
  allowRemoveSprite: true,
  allowRemoveStarterSprites: true,
  sprites: [
    { id: 'a', name: 'Ant', type: 'cat', x: 10, y: 20 },
    { id: 'b', name: 'Bee', type: 'cat' },
  ],
  backdrops: [{ name: 'plain' }, { name: 'beach' }],
}
const saved = JSON.stringify({
  __meta__: {
    stage: {
      taskId: 't1',
      sprites: { a: { x: -40, y: 5, costume: null } },
      backdropName: 'beach',
      removedSprites: ['b'],
    },
  },
})

describe('resolveScratchProject with a saved stage', () => {
  it('uses the saved positions, backdrop and removed sprites', () => {
    const project = resolveScratchProject(task, saved)
    expect(project.sprites.map((sp) => sp.id)).toEqual(['a'])
    expect(project.spriteStates.a).toMatchObject({ x: -40, y: 5 })
    expect(project.backdropName).toBe('beach')
  })

  it('live positions win over the saved ones', () => {
    const live = { spriteStates: { a: { x: 1, y: 2 } }, backdropName: 'plain' }
    const project = resolveScratchProject(task, saved, live)
    expect(project.spriteStates.a).toMatchObject({ x: 1, y: 2 })
    expect(project.backdropName).toBe('plain')
  })

  it('an old save shows the task start', () => {
    const project = resolveScratchProject(task, JSON.stringify({ a: null }))
    expect(project.sprites.map((sp) => sp.id)).toEqual(['a', 'b'])
    expect(project.spriteStates.a).toMatchObject({ x: 10, y: 20 })
    expect(project.backdropName).toBe('plain')
  })
})
