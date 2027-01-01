import { describe, expect, it } from 'vitest'
import {
  CLASS_CODE_PATTERN,
  PANEL_SILENT_MS,
  isOldPanel,
  randomClassCode,
  withPanelPresence,
} from '../roblox/classCode.js'

describe('the class code', () => {
  it('is 4 capital consonants, never a vowel or a digit', () => {
    for (const at of [0, 0.3, 0.6, 0.999999]) {
      expect(randomClassCode(() => at)).toMatch(CLASS_CODE_PATTERN)
    }
    expect('KMTR').toMatch(CLASS_CODE_PATTERN)
    for (const bad of ['KMT', 'KMTRS', 'KMTA', 'KMTQ', 'KMTY', 'kmtr', 'KM1R']) {
      expect(bad).not.toMatch(CLASS_CODE_PATTERN)
    }
  })
})

describe('an old panel', () => {
  it('is one below the version the website needs, number by number, or with none', () => {
    const old = (panelVersion, oldest) => isOldPanel({ client: 'studio', panelVersion }, oldest)
    expect(old('1.0')).toBe(true)
    expect(old(undefined)).toBe(true)
    expect(old('1.9', '1.10')).toBe(true)
    expect(old('1.10', '1.9')).toBe(false)
    expect(old('1.1.0', '1.1')).toBe(false)
    expect(isOldPanel({ displayName: 'Leo' })).toBe(false)
  })
})

describe('a panel that has gone quiet', () => {
  const now = 1_000_000
  const session = (panelSeenAt) => ({
    state: 'active',
    students: {
      mia: { displayName: 'Mia', client: 'studio', online: true, panelSeenAt },
      leo: { displayName: 'Leo', online: true },
    },
  })

  it('is offline after 45 s, and the website students are left alone', () => {
    const quiet = withPanelPresence(session(now - PANEL_SILENT_MS - 1), now)
    expect(quiet.students.mia.online).toBe(false)
    expect(quiet.students.leo.online).toBe(true)
    const heard = session(now - PANEL_SILENT_MS)
    expect(withPanelPresence(heard, now)).toBe(heard)
  })

  it('changes nothing in a class with no panel', () => {
    const web = { students: { leo: { online: true } } }
    expect(withPanelPresence(web, now)).toBe(web)
    expect(withPanelPresence(null, now)).toBe(null)
  })
})
