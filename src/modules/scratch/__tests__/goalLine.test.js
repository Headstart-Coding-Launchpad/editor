import { describe, expect, it } from 'vitest'
import { goalLine, leadingEmoji } from '../calm/goalLine.js'

describe('the one-line goal of a folded Scratch task', () => {
  it.each([
    [
      '🐼 Wake Up the Panda',
      '**Build a script so a clicked panda says your words.**\n\n- 💬 Choose words.',
      '🐼 Build a script so a clicked panda says your words.',
    ],
    ['Wake up', 'Make the panda talk.', 'Make the panda talk.'],
    ['🐼 Wake up', '🎯 Make the panda talk.', '🎯 Make the panda talk.'],
    ['🐼 Wake up', '![A panda](panda.png)\n\n## Your turn\nGo.', '🐼 Your turn'],
    ['🐼 Wake up', '```scratch\nsay [Hi]\n```\nCopy `say` here.', '🐼 Copy say here.'],
    ['👩‍🚀 Fly', 'Fly to the moon.', '👩‍🚀 Fly to the moon.'],
    ['🐼 Wake up', '', '🐼 Wake up'],
    ['🐼 Wake up', '---', '🐼 Wake up'],
  ])('%s', (title, explainer, goal) => {
    expect(goalLine(title, explainer)).toBe(goal)
  })

  it('takes only the emoji a title starts with (a number is not one)', () => {
    expect(leadingEmoji('🐼 Wake up')).toBe('🐼')
    expect(leadingEmoji('3 cats 🐱')).toBe('')
    expect(leadingEmoji(undefined)).toBe('')
  })
})
