import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sdk = vi.hoisted(() => ({
  initializeApp: vi.fn(() => ({})),
  connectAuthEmulator: vi.fn(),
  connectDatabaseEmulator: vi.fn(),
  connectFirestoreEmulator: vi.fn(),
  connectStorageEmulator: vi.fn(),
}))

vi.mock('firebase/app', () => ({ initializeApp: sdk.initializeApp }))
vi.mock('firebase/database', () => ({
  getDatabase: vi.fn(() => 'database'),
  connectDatabaseEmulator: sdk.connectDatabaseEmulator,
}))
vi.mock('firebase/firestore', () => ({
  getFirestore: vi.fn(() => 'firestore'),
  connectFirestoreEmulator: sdk.connectFirestoreEmulator,
}))
vi.mock('firebase/functions', () => ({ getFunctions: vi.fn(() => 'functions') }))
vi.mock('firebase/storage', () => ({
  getStorage: vi.fn(() => 'storage'),
  connectStorageEmulator: sdk.connectStorageEmulator,
}))
vi.mock('firebase/auth', () => ({
  initializeAuth: vi.fn(() => 'auth'),
  connectAuthEmulator: sdk.connectAuthEmulator,
  browserLocalPersistence: 'local',
  browserSessionPersistence: 'session',
  indexedDBLocalPersistence: 'indexedDB',
}))

const connectors = [
  sdk.connectAuthEmulator,
  sdk.connectDatabaseEmulator,
  sdk.connectFirestoreEmulator,
  sdk.connectStorageEmulator,
]

const loadFirebase = () => import('../../shared/firebase')

// The pretend-class browser test's switch (npm run test:class): the emulators or nothing, never a
// quiet fall back to the live project.
describe('shared/firebase emulator switch', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.stubEnv('DEV', true)
    vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'demo-hsc-test')
  })
  afterEach(() => vi.unstubAllEnvs())

  it('does nothing without the flag, even on a dev server with a demo project', async () => {
    await loadFirebase()
    for (const connect of connectors) expect(connect).not.toHaveBeenCalled()
  })

  it('connects auth, database, firestore and storage to this machine with the flag', async () => {
    vi.stubEnv('VITE_FIREBASE_EMULATORS', 'true')
    await loadFirebase()
    expect(sdk.connectAuthEmulator.mock.calls[0].slice(0, 2)).toEqual([
      'auth',
      'http://127.0.0.1:9099',
    ])
    expect(sdk.connectDatabaseEmulator).toHaveBeenCalledWith('database', '127.0.0.1', 9000)
    expect(sdk.connectFirestoreEmulator).toHaveBeenCalledWith('firestore', '127.0.0.1', 8080)
    expect(sdk.connectStorageEmulator).toHaveBeenCalledWith('storage', '127.0.0.1', 9199)
  })

  it.each([
    ['a real project', { VITE_FIREBASE_PROJECT_ID: 'some-live-project' }],
    ['no project', { VITE_FIREBASE_PROJECT_ID: '' }],
    ['a production build', { DEV: false }],
  ])('throws before Firebase starts with the flag and %s', async (_, env) => {
    vi.stubEnv('VITE_FIREBASE_EMULATORS', 'true')
    for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value)
    await expect(loadFirebase()).rejects.toThrow(/VITE_FIREBASE_EMULATORS/)
    expect(sdk.initializeApp).not.toHaveBeenCalled()
  })
})
