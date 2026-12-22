#!/usr/bin/env node
// Tutor privacy pre-deploy check (feature/tutor-privacy). The new rules shut two doors that the
// old rules left open, so run this before `firebase deploy --only firestore:rules,database`:
//
//   1. database.rules.json drops the `handle == null` branch: a tutor (role 'teacher') with no
//      handle claim can no longer run any live class. They need a link name in Admin > Accounts.
//   2. firestore.rules lets a tutor use a class roster only when the class's `tutorIds` names
//      them: a class with no `tutorIds` becomes admin only.
//
// It ends with a verdict, and exits 0 only for SAFE:
//   SAFE      everything was read and nobody would be locked out;
//   CHECK     a tutor who added students to a class is not in its tutorIds (on purpose or not);
//   NOT SAFE  a tutor would be locked out, or something could not be read (a failed read, no
//             admin account or no classes at all, which means the wrong project or database).
//
//   node scripts/privacy-precheck.mjs                 # dry run (default): reads and lists, writes nothing
//   node scripts/privacy-precheck.mjs --json          # the same, as JSON
//   node scripts/privacy-precheck.mjs --apply --confirm <project id>
//                                                     # also gives each listed class the tutors
//                                                     # suggested for it (see below)
//
// Read only unless --apply AND --confirm naming the project in .firebaserc are both given.
// --apply never touches accounts (a handle is a name an admin chooses: Admin > Accounts), never
// removes a tutor, and writes only `tutorIds` (+ updatedAt) on a live (not archived) class that
// still has no `tutorIds`, set to the suggested tutors: the tutor accounts that added students
// to that class's roster (roster `createdBy`). A class with no suggestion is left for Admin >
// Classes. Uses the CLI service account (cli/.env), like scripts/firestore-copy.mjs.
// It reads the Firestore database that firebase.json names for firestore.rules.
// Pre-deploy checklist: docs/agents/runtime-model.md (Tutor privacy rules deploy).

import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { normaliseHandle } from '../src/shared/sessionKey.js'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** Staff accounts from Auth: [{ uid, email, role, handle }] (role 'teacher' or 'admin' only). */
export function staffAccounts(authUsers) {
  return authUsers
    .map((u) => ({
      uid: u.uid,
      email: u.email ?? '',
      role: u.customClaims?.role ?? null,
      handle: u.customClaims?.handle ?? null,
      disabled: !!u.disabled,
    }))
    .filter((u) => u.role === 'teacher' || u.role === 'admin')
}

/**
 * Accounts with no handle claim. Tutors are blockers (no live class at all after the deploy);
 * admins are listed for information only (the admin rule branch still lets them in).
 * `mismatch` lists accounts whose users/{uid} mirror disagrees with the claim.
 */
export function findMissingHandles(staff, userDocs = {}) {
  const tutors = staff.filter((u) => u.role === 'teacher' && !u.handle)
  const admins = staff.filter((u) => u.role === 'admin' && !u.handle)
  const mismatch = staff.filter((u) => (userDocs[u.uid]?.handle ?? null) !== (u.handle ?? null))
  return { tutors, admins, mismatch }
}

/**
 * Classes with no `tutorIds` field (an empty list counts as set: an admin chose it).
 * `rosterCreators[classId]` is the list of roster `createdBy` uids; the suggestion keeps only
 * enabled tutor accounts, so an admin's own additions never become a tutor.
 */
export function findClassesWithoutTutors(classes, rosterCreators, staff) {
  const tutorUids = new Set(
    staff.filter((u) => u.role === 'teacher' && !u.disabled).map((u) => u.uid)
  )
  return classes
    .filter((cls) => !Array.isArray(cls.tutorIds))
    .map((cls) => ({
      id: cls.id,
      name: cls.name ?? cls.id,
      archived: !!cls.archived,
      suggestedTutorIds: [...new Set(rosterCreators[cls.id] ?? [])]
        .filter((uid) => tutorUids.has(uid))
        .sort(),
    }))
    .sort((a, b) => a.id.localeCompare(b.id))
}

/**
 * Live classes with a tutorIds list that leaves out an enabled tutor who added students to the
 * roster: `tutorIds` here are the tutors left out.
 */
export function findUnlistedTutors(classes, rosterCreators, staff) {
  const tutorUids = new Set(
    staff.filter((u) => u.role === 'teacher' && !u.disabled).map((u) => u.uid)
  )
  return classes
    .filter((cls) => !cls.archived && Array.isArray(cls.tutorIds))
    .map((cls) => ({
      id: cls.id,
      name: cls.name ?? cls.id,
      tutorIds: [...new Set(rosterCreators[cls.id] ?? [])]
        .filter((uid) => tutorUids.has(uid) && !cls.tutorIds.includes(uid))
        .sort(),
    }))
    .filter((cls) => cls.tutorIds.length > 0)
}

/** Tutors whose handle claim the app would not use as written, so their class key never matches. */
export function findBadHandles(staff) {
  return staff.filter(
    (u) => u.role === 'teacher' && u.handle && normaliseHandle(u.handle) !== u.handle
  )
}

/** 'NOT SAFE', 'CHECK' or 'SAFE' (see the header). Disabled accounts can't be locked out. */
export function verdictOf(report, staff) {
  const active = (list) => list.some((u) => !u.disabled)
  const anyTutor = active(staff.filter((u) => u.role === 'teacher'))
  const blocked =
    report.unread.length > 0 ||
    active(report.missingHandles.tutors) ||
    active(report.badHandles) ||
    (anyTutor && report.classes.some((cls) => !cls.archived))
  if (blocked) return 'NOT SAFE'
  return report.unlisted.length > 0 ? 'CHECK' : 'SAFE'
}

/** The Firestore database firebase.json names for firestore.rules. */
export function rulesDatabaseId(firebaseJson) {
  const entry = [firebaseJson.firestore].flat().find((item) => item?.rules === 'firestore.rules')
  if (!entry?.database) throw new Error('firebase.json names no database for firestore.rules.')
  return entry.database
}

/** What --apply would write: live classes with a suggestion only. */
export function planClassWrites(classesWithoutTutors) {
  return classesWithoutTutors
    .filter((cls) => !cls.archived && cls.suggestedTutorIds.length > 0)
    .map((cls) => ({ classId: cls.id, tutorIds: cls.suggestedTutorIds }))
}

export function parseArgs(argv) {
  const at = argv.indexOf('--confirm')
  return {
    apply: argv.includes('--apply'),
    confirm: at === -1 ? null : (argv[at + 1] ?? null),
    json: argv.includes('--json'),
  }
}

function describeReport(report, staff) {
  const emailOf = (uid) => staff.find((u) => u.uid === uid)?.email || uid
  const lines = [`Project: ${report.projectId}  (${report.mode})`, '']
  for (const what of report.unread) lines.push(`COULD NOT VERIFY: ${what}`)
  lines.push(
    `Tutors with no handle claim (BLOCKER, no live class after the deploy): ${report.missingHandles.tutors.length}`
  )
  for (const u of report.missingHandles.tutors)
    lines.push(`  - ${u.email || u.uid}${u.disabled ? ' (disabled)' : ''}`)
  lines.push(`Admins with no handle claim (info only): ${report.missingHandles.admins.length}`)
  for (const u of report.missingHandles.admins) lines.push(`  - ${u.email || u.uid}`)
  lines.push(
    `Accounts whose users/{uid} handle differs from the claim: ${report.missingHandles.mismatch.length}`
  )
  for (const u of report.missingHandles.mismatch) lines.push(`  - ${u.email || u.uid}`)
  lines.push(
    `Tutors whose handle claim is not a valid link name (BLOCKER): ${report.badHandles.length}`
  )
  for (const u of report.badHandles) lines.push(`  - ${u.email || u.uid} "${u.handle}"`)
  lines.push('', `Classes with no tutorIds (admin only after the deploy): ${report.classes.length}`)
  for (const cls of report.classes) {
    const who =
      cls.suggestedTutorIds.map(emailOf).join(', ') || 'no suggestion: set in Admin > Classes'
    lines.push(
      `  - ${cls.id} "${cls.name}"${cls.archived ? ' (archived, left alone)' : ''}: ${who}`
    )
  }
  lines.push(
    '',
    `Tutors who added students to a class not given to them (locked out of it): ${report.unlisted.length}`
  )
  for (const cls of report.unlisted)
    lines.push(`  - ${cls.id} "${cls.name}": ${cls.tutorIds.map(emailOf).join(', ')}`)
  lines.push('', `--apply would set tutorIds on ${report.plan.length} class(es).`)
  if (report.written) lines.push(`Written: ${report.written.length} class(es).`)
  if (report.written?.length) lines.push('Run the check again to confirm.')
  lines.push(
    '',
    'Not checked here: that each tutorIds names every tutor who teaches the class; open tabs',
    'signed in before a link name was added (they keep the old sign-in for up to an hour).',
    `Verdict: ${report.verdict}`
  )
  return lines.join('\n')
}

/**
 * The whole run with its Firebase access passed in (tests use fakes). Writes only through
 * `writeClassTutors`, and only with --apply and a matching --confirm.
 */
export async function run(argv, { projectId, loadData, writeClassTutors, log = console.log }) {
  const args = parseArgs(argv)
  if (args.apply && args.confirm !== projectId) {
    throw new Error(
      `--apply needs --confirm ${projectId} (the project in .firebaserc). Nothing written.`
    )
  }
  const mode = args.apply ? 'APPLY' : 'dry run, nothing written'
  let data
  try {
    data = await loadData()
  } catch (error) {
    const report = { projectId, mode, verdict: 'NOT SAFE', unread: [error.message] }
    const text = `Verdict: NOT SAFE. Nothing is known, could not read: ${error.message}`
    log(args.json ? JSON.stringify(report, null, 2) : text)
    return report
  }
  const { authUsers, userDocs, classes, rosterCreators } = data
  const staff = staffAccounts(authUsers)
  const unread = []
  if (!staff.some((u) => u.role === 'admin')) unread.push('no admin account in Auth')
  if (classes.length === 0) unread.push('no classes in Firestore')
  const report = {
    projectId,
    mode,
    unread,
    missingHandles: findMissingHandles(staff, userDocs),
    badHandles: findBadHandles(staff),
    classes: findClassesWithoutTutors(classes, rosterCreators, staff),
    unlisted: findUnlistedTutors(classes, rosterCreators, staff),
  }
  report.plan = planClassWrites(report.classes)
  report.verdict = verdictOf(report, staff)
  if (args.apply && unread.length === 0) {
    report.written = []
    for (const item of report.plan) {
      if (await writeClassTutors(item.classId, item.tutorIds)) report.written.push(item)
    }
  }
  log(args.json ? JSON.stringify(report, null, 2) : describeReport(report, staff))
  return report
}

function firebaseDeps() {
  const cliDir = join(repo, 'cli')
  const require = createRequire(join(cliDir, 'package.json'))
  require('dotenv').config({ path: join(cliDir, '.env') })
  const creds = process.env.GOOGLE_APPLICATION_CREDENTIALS
  if (creds && !/^[A-Za-z]:|^\//.test(creds))
    process.env.GOOGLE_APPLICATION_CREDENTIALS = join(cliDir, creds)
  const { initializeApp, applicationDefault } = require('firebase-admin/app')
  const { getAuth } = require('firebase-admin/auth')
  const { getFirestore } = require('firebase-admin/firestore')
  const rc = JSON.parse(readFileSync(join(repo, '.firebaserc'), 'utf8'))
  const projectId = rc.projects.default
  const app = initializeApp({ projectId, credential: applicationDefault() })
  const databaseId = rulesDatabaseId(JSON.parse(readFileSync(join(repo, 'firebase.json'), 'utf8')))
  const db = getFirestore(app, databaseId)

  async function loadData() {
    const authUsers = []
    let pageToken
    do {
      const page = await getAuth(app).listUsers(1000, pageToken)
      authUsers.push(...page.users)
      pageToken = page.pageToken
    } while (pageToken)
    const userDocs = Object.fromEntries(
      (await db.collection('users').get()).docs.map((d) => [d.id, d.data()])
    )
    const classes = (await db.collection('classes').get()).docs.map((d) => ({
      id: d.id,
      ...d.data(),
    }))
    const rosterCreators = {}
    for (const cls of classes) {
      const roster = await db
        .collection('classes')
        .doc(cls.id)
        .collection('roster')
        .select('createdBy')
        .get()
      rosterCreators[cls.id] = roster.docs.map((d) => d.get('createdBy')).filter(Boolean)
    }
    return { authUsers, userDocs, classes, rosterCreators }
  }

  // Only if the class still has no tutorIds when written (a transaction), so an admin's choice
  // made meanwhile in Admin > Classes is never overwritten.
  async function writeClassTutors(classId, tutorIds) {
    const ref = db.collection('classes').doc(classId)
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ref)
      if (!snap.exists || Array.isArray(snap.get('tutorIds'))) return false
      tx.update(ref, { tutorIds, updatedAt: Date.now() })
      return true
    })
  }

  return { projectId, loadData, writeClassTutors }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  // The async wrapper also catches a failed setup (no credentials, bad config).
  Promise.resolve()
    .then(() => run(process.argv.slice(2), firebaseDeps()))
    .then((report) => {
      process.exitCode = report.verdict === 'SAFE' ? 0 : 1
    })
    .catch((err) => {
      console.error(`Verdict: NOT SAFE. ${err.message}`)
      process.exit(1)
    })
}
