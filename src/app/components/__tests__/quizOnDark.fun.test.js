import { describe, expect, it } from 'vitest'
import { baseStyles } from '../quiz/quizStyles'

// A chosen answer is white text on a colour. Bold words use --colour-primary.
describe('markdown on a chosen answer', () => {
  it('turns bold, code and body text white', () => {
    for (const name of ['--colour-text', '--colour-primary-dark', '--colour-primary'])
      expect(baseStyles.markdownOnDark[name]).toBe('#ffffff')
  })
})
