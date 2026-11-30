import { describe, expect, it } from 'vitest'
import { makeBuilderUrl } from '../builderLinks'

describe('makeBuilderUrl', () => {
  it('keeps the existing links unchanged', () => {
    expect(makeBuilderUrl({ load: 'moon' })).toMatch(/#\/builder\?load=moon$/)
    expect(makeBuilderUrl({ advanced: true })).toMatch(/#\/builder\?advanced=1$/)
    expect(makeBuilderUrl()).toMatch(/#\/builder$/)
  })

  it('adds the optional task for "Fix task N in Builder"', () => {
    expect(makeBuilderUrl({ load: 'moon', task: 3 })).toMatch(/#\/builder\?load=moon&task=3$/)
    expect(makeBuilderUrl({ load: 'moon', task: null })).toMatch(/\?load=moon$/)
    expect(makeBuilderUrl({ task: 3 })).toMatch(/#\/builder$/)
  })
})
