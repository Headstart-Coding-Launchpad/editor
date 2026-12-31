import { readFileSync } from 'node:fs'
import { DEMO_FIREBASE_ENV } from '../../playwright.config.js'
import { encodeLessonForFirestore } from '../../src/shared/lessonBlocksCodec.js'

// The test's own back door to the local emulators (ports: firebase.json): empties them, loads the
// real rules, makes accounts and publishes lessons. Everything the app does goes through the app.
// `Bearer owner` is the emulators' admin; it means nothing to a real Firebase project.

const PROJECT = DEMO_FIREBASE_ENV.VITE_FIREBASE_PROJECT_ID
const NAMESPACE = new URL(DEMO_FIREBASE_ENV.VITE_FIREBASE_DATABASE_URL).hostname.split('.')[0]
const FIRESTORE_DATABASE = 'london'

const AUTH = 'http://127.0.0.1:9099'
const DATABASE = 'http://127.0.0.1:9000'
const FIRESTORE = 'http://127.0.0.1:8080'
const DOCUMENTS = `${FIRESTORE}/v1/projects/${PROJECT}/databases/${FIRESTORE_DATABASE}/documents`

const repoFile = (name) => readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8')

// `token` null sends no sign-in at all.
async function send(method, url, body, token) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const sent = typeof body === 'string' || body === undefined ? body : JSON.stringify(body)
  return fetch(url, { method, headers, body: sent })
}

async function admin(method, url, body, token = 'owner') {
  const response = await send(method, url, body, token)
  if (!response.ok) throw new Error(`${method} ${url}: ${response.status} ${await response.text()}`)
  return response.json()
}

const databaseUrl = (path) => `${DATABASE}/${path}.json?ns=${NAMESPACE}`

/** An empty project with the real rules from the repo root, as they would be deployed. */
export async function resetEmulators() {
  const firestoreDatabase = `${FIRESTORE}/emulator/v1/projects/${PROJECT}/databases/${FIRESTORE_DATABASE}`
  await admin('DELETE', databaseUrl(''))
  await admin('DELETE', `${firestoreDatabase}/documents`)
  await admin('DELETE', `${AUTH}/emulator/v1/projects/${PROJECT}/accounts`)

  // Both loaded here, never left to the CLI: with two Firestore databases in firebase.json it loads
  // no Firestore rules, and the emulator then allows everything. safety.class.js proves they apply.
  await admin('PUT', databaseUrl('.settings/rules'), repoFile('database.rules.json'))
  await admin('PUT', `${firestoreDatabase}:securityRules`, {
    rules: { files: [{ name: 'firestore.rules', content: repoFile('firestore.rules') }] },
  })
}

/** Refuses every student's writes to their own class record, or puts the real rules back. */
export async function refuseStudentWrites(refuse) {
  const real = repoFile('database.rules.json')
  const own = /("students": \{\s*"\$anonymousId": \{\s*"\.write": )"[^"]*"/
  if (!own.test(real)) throw new Error('database.rules.json: the students write rule has moved')
  const rules = real.replace(own, `$1"auth.token.role === 'teacher'"`)
  await admin('PUT', databaseUrl('.settings/rules'), refuse ? rules : real)
}

/**
 * A tutor as Admin > Accounts makes one (functions/index.js): custom claims plus a users doc.
 * Returns the account's uid.
 */
export async function createTutor({ email, password, displayName, handle, role = 'teacher' }) {
  const accounts = `${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts`
  const { localId } = await admin('POST', accounts, { email, password, displayName })
  await admin('POST', `${accounts}:update`, {
    localId,
    customAttributes: JSON.stringify({ role, handle }),
  })
  await setDocument(`users/${localId}`, { email, role, displayName, handle })
  return localId
}

/** Publishes a lesson in the stored form (answers sealed), like the Builder and the CLI. */
export function publishLesson(lesson) {
  return setDocument(`lessons/${lesson.id}`, encodeLessonForFirestore(lesson))
}

/** Links the deck showing this code to a tutor, past the linking screen. */
export async function linkDeck(tutorUid, code) {
  const { deckUid } = await readDatabase(`deckPairing/${code}`)
  return admin('PATCH', databaseUrl(''), {
    [`deckPairing/${code}/ownerUid`]: tutorUid,
    [`decks/${tutorUid}/paired/${deckUid}`]: { label: 'Pretend deck', pairedAt: Date.now() },
  })
}

/** A link code on some deck's keys since `createdAt`. */
export function showDeckCode(code, createdAt) {
  return admin('PUT', databaseUrl(`deckPairing/${code}`), { deckUid: 'some-deck', createdAt })
}

/** Reads a Realtime Database path, past the rules. Check what was stored; flows assert screens. */
export function readDatabase(path) {
  return admin('GET', databaseUrl(path))
}

/** A login-less student's sign-in, made outside any browser: `{ localId, idToken }`. */
export function signInAnonymously() {
  const signUp = `${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`
  return admin('POST', signUp, { returnSecureToken: true }, null)
}

/** Writes with someone's own token, so the rules decide. Returns the HTTP status. */
export async function tryDatabaseWrite(path, value, idToken) {
  return (await send('PUT', `${databaseUrl(path)}&auth=${idToken}`, JSON.stringify(value))).status
}

async function asChild(method, path, value, idToken) {
  const response = await send(method, `${databaseUrl(path)}&auth=${idToken}`, value)
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status}`)
  return response.json()
}

/** Reads and writes with a child's own token, as the Roblox Studio panel does. */
export const readAs = (path, idToken) => asChild('GET', path, undefined, idToken)
export const patchDatabase = (path, value, idToken) => asChild('PATCH', path, value, idToken)
export const pushDatabase = (path, value, idToken) => asChild('POST', path, value, idToken)

export async function tryDocumentWrite(path, data, idToken) {
  return (await send('PATCH', `${DOCUMENTS}/${path}`, toDocument(data), idToken)).status
}

/** A lesson's saved session reports, past the rules. */
export async function readReports(lessonId) {
  const { documents = [] } = await admin('GET', `${DOCUMENTS}/lessons/${lessonId}/sessionReports`)
  return documents.map(({ fields }) => fromFirestoreValue({ mapValue: { fields } }))
}

function fromFirestoreValue(value) {
  const [[kind, is]] = Object.entries(value)
  if (kind === 'mapValue')
    return Object.fromEntries(
      Object.entries(is.fields ?? {}).map(([key, one]) => [key, fromFirestoreValue(one)])
    )
  if (kind === 'arrayValue') return (is.values ?? []).map(fromFirestoreValue)
  return kind === 'integerValue' ? Number(is) : is
}

function setDocument(path, data) {
  return admin('PATCH', `${DOCUMENTS}/${path}`, toDocument(data))
}

const toDocument = (data) => toFirestoreValue(data).mapValue

// Plain data to Firestore's REST form. Undefined fields are left out, as Firestore has none.
function toFirestoreValue(value) {
  if (value === null) return { nullValue: null }
  if (typeof value === 'boolean') return { booleanValue: value }
  if (typeof value === 'string') return { stringValue: value }
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value }
  }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFirestoreValue) } }
  const entries = Object.entries(value).filter(([, field]) => field !== undefined)
  return {
    mapValue: {
      fields: Object.fromEntries(entries.map(([key, field]) => [key, toFirestoreValue(field)])),
    },
  }
}
