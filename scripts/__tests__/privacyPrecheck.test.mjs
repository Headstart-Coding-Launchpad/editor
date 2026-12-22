// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import firebaseJson from '../../firebase.json'
import {
  findClassesWithoutTutors,
  rulesDatabaseId,
  findMissingHandles,
  planClassWrites,
  run,
  staffAccounts,
} from '../privacy-precheck.mjs'

const authUsers = [
  { uid: 'ryan', email: 'r@x.test', customClaims: { role: 'admin', handle: 'ryan' } },
  { uid: 'adm2', email: 'a2@x.test', customClaims: { role: 'admin' } },
  { uid: 'sam', email: 's@x.test', customClaims: { role: 'teacher', handle: 'sam' } },
  { uid: 'jo', email: 'j@x.test', customClaims: { role: 'teacher' } },
  {
    uid: 'old',
    email: 'o@x.test',
    customClaims: { role: 'teacher', handle: 'old' },
    disabled: true,
  },
  { uid: 'kid', email: '', customClaims: null },
]
const userDocs = { ryan: { handle: 'ryan' }, sam: { handle: 'sam' }, jo: {}, adm2: {}, old: {} }
const classes = [
  { id: 'c-given', name: 'Given', tutorIds: ['sam'] },
  { id: 'c-empty', name: 'Chosen none', tutorIds: [] },
  { id: 'c-open', name: 'Open' },
  { id: 'c-nobody', name: 'Nobody' },
  { id: 'c-arch', name: 'Old', archived: true },
]
const rosterCreators = {
  'c-open': ['sam', 'sam', 'ryan', 'old'],
  'c-nobody': ['ryan'],
  'c-arch': ['sam'],
}
const data = () => ({ authUsers, userDocs, classes, rosterCreators })

describe('privacy pre-deploy check', () => {
  it('lists tutors with no handle as blockers and admins with none for information', () => {
    const staff = staffAccounts(authUsers)
    expect(staff.map((u) => u.uid)).not.toContain('kid')
    const found = findMissingHandles(staff, userDocs)
    expect(found.tutors.map((u) => u.uid)).toEqual(['jo'])
    expect(found.admins.map((u) => u.uid)).toEqual(['adm2'])
    expect(found.mismatch.map((u) => u.uid)).toEqual(['old'])
  })

  it('lists classes with no tutorIds, suggesting enabled tutors who added students', () => {
    const found = findClassesWithoutTutors(classes, rosterCreators, staffAccounts(authUsers))
    expect(found).toEqual([
      { id: 'c-arch', name: 'Old', archived: true, suggestedTutorIds: ['sam'] },
      { id: 'c-nobody', name: 'Nobody', archived: false, suggestedTutorIds: [] },
      { id: 'c-open', name: 'Open', archived: false, suggestedTutorIds: ['sam'] },
    ])
    // Only live classes with a suggestion would be written.
    expect(planClassWrites(found)).toEqual([{ classId: 'c-open', tutorIds: ['sam'] }])
  })

  it('writes nothing on a dry run (the default)', async () => {
    const writeClassTutors = vi.fn()
    const log = vi.fn()
    const report = await run([], { projectId: 'p1', loadData: data, writeClassTutors, log })
    expect(writeClassTutors).not.toHaveBeenCalled()
    expect(report.plan).toHaveLength(1)
    expect(report).not.toHaveProperty('written')
    expect(log.mock.calls[0][0]).toContain('dry run, nothing written')
  })

  it('refuses --apply without --confirm naming the project, before reading anything', async () => {
    const loadData = vi.fn(data)
    const writeClassTutors = vi.fn()
    for (const argv of [['--apply'], ['--apply', '--confirm', 'other'], ['--apply', '--confirm']]) {
      await expect(
        run(argv, { projectId: 'p1', loadData, writeClassTutors, log: vi.fn() })
      ).rejects.toThrow(/--confirm p1/)
    }
    expect(loadData).not.toHaveBeenCalled()
    expect(writeClassTutors).not.toHaveBeenCalled()
  })

  it('with --apply --confirm writes only the planned classes', async () => {
    const writeClassTutors = vi.fn(async () => true)
    const report = await run(['--apply', '--confirm', 'p1', '--json'], {
      projectId: 'p1',
      loadData: data,
      writeClassTutors,
      log: vi.fn(),
    })
    expect(writeClassTutors.mock.calls).toEqual([['c-open', ['sam']]])
    expect(report.written).toEqual([{ classId: 'c-open', tutorIds: ['sam'] }])
  })
})

// Fail safe: everything the new rules would lock out is named, and "SAFE" is only said when
// everything was read.
describe('privacy pre-deploy check verdict', () => {
  const clean = {
    authUsers: [authUsers[0], authUsers[2]],
    userDocs,
    classes: [classes[0]],
    rosterCreators: { 'c-given': ['sam', 'ryan'] },
  }
  async function check(overrides, argv = []) {
    const writeClassTutors = vi.fn(async () => true)
    const log = vi.fn()
    const loadData = async () => ({ ...clean, ...overrides })
    const report = await run(argv, { projectId: 'p1', loadData, writeClassTutors, log })
    return { report, writeClassTutors, text: log.mock.calls[0][0] }
  }

  it('says SAFE only when nobody would be locked out', async () => {
    const { report, text } = await check({})
    expect(report.verdict).toBe('SAFE')
    expect(text).toContain('Verdict: SAFE')
  })

  it('is NOT SAFE for a tutor with no handle, but not for a disabled account', async () => {
    const noHandle = await check({ authUsers: [...clean.authUsers, authUsers[3]] })
    expect(noHandle.report.verdict).toBe('NOT SAFE')
    const disabled = { ...authUsers[3], disabled: true }
    expect((await check({ authUsers: [...clean.authUsers, disabled] })).report.verdict).toBe('SAFE')
  })

  it('is NOT SAFE for a handle claim the app would not use as written', async () => {
    const odd = { uid: 'cap', email: 'c@x.test', customClaims: { role: 'teacher', handle: 'Cap' } }
    const { report, text } = await check({ authUsers: [...clean.authUsers, odd] })
    expect(report.verdict).toBe('NOT SAFE')
    expect(report.badHandles.map((u) => u.uid)).toEqual(['cap'])
    expect(text).toContain('c@x.test')
  })

  it('is NOT SAFE while tutors would lose a live class with no tutorIds', async () => {
    const { report } = await check({ classes: [classes[0], classes[3]] })
    expect(report.verdict).toBe('NOT SAFE')
  })

  it('says CHECK for a tutor who added students to a class not given to them', async () => {
    const more = {
      uid: 'amy',
      email: 'am@x.test',
      customClaims: { role: 'teacher', handle: 'amy' },
    }
    const { report, text } = await check({
      authUsers: [...clean.authUsers, more],
      rosterCreators: { 'c-given': ['sam', 'amy'] },
    })
    expect(report.verdict).toBe('CHECK')
    expect(report.unlisted).toEqual([{ id: 'c-given', name: 'Given', tutorIds: ['amy'] }])
    expect(text).toContain('am@x.test')
  })

  it.each([
    ['no classes', { classes: [] }],
    ['no admin account', { authUsers: [authUsers[2]] }],
  ])('never says SAFE after reading %s, and writes nothing', async (_name, overrides) => {
    const { report, writeClassTutors } = await check(overrides, ['--apply', '--confirm', 'p1'])
    expect(report.verdict).toBe('NOT SAFE')
    expect(report.unread).toHaveLength(1)
    expect(writeClassTutors).not.toHaveBeenCalled()
  })

  it('says NOT SAFE when a read fails', async () => {
    const log = vi.fn()
    const report = await run([], {
      projectId: 'p1',
      loadData: async () => {
        throw new Error('PERMISSION_DENIED')
      },
      writeClassTutors: vi.fn(),
      log,
    })
    expect(report.verdict).toBe('NOT SAFE')
    expect(log.mock.calls[0][0]).toContain('could not read: PERMISSION_DENIED')
    expect(log.mock.calls[0][0]).not.toContain('Verdict: SAFE')
  })

  it('reads the database that firestore.rules is deployed to', () => {
    expect(rulesDatabaseId(firebaseJson)).toBe('london')
    expect(() => rulesDatabaseId({ firestore: [] })).toThrow(/firestore\.rules/)
  })
})
