import { db } from './firebase.mjs'
import { validateLessonForMcp } from './validate.mjs'
import { parseYamlLesson } from './yaml-converter.mjs'
import { auditLessonTopics, validateLessonTopics } from '../src/shared/topicAudit.js'
import { buildLessonFork, makeForkLessonId } from '../src/shared/lessonForks.js'
import {
  LEVEL_COLLECTION,
  migrateLessonLevel,
  normalizeLevelRecord,
} from '../src/shared/lessonLevels.js'
import { getLessonNumber, sortLessons } from '../src/shared/lessonOrder.js'
import { getClass } from './classes.mjs'
import { applyLessonAuditMetadata } from '../src/shared/lessonAudit.js'
import {
  decodeLessonFromFirestore,
  encodeLessonForFirestore,
} from '../src/shared/lessonBlocksCodec.js'
import { lessonNeedsSealing } from '../src/shared/lessonSeal.js'
import { buildSoloExport, SOLO_LOG_ROOT } from '../src/shared/soloLog.js'
import { decodeSessionReportFromFirestore, reportToYamlText } from '../src/shared/lessonReport.js'
import { flattenTaskTree } from '../src/shared/taskUtils.js'
import { LESSON_CHECKS_COLLECTION } from '../src/shared/lessonCheck.js'
import {
  crossLessonCarrySourceWarnings,
  crossLessonSourceIds,
} from '../src/shared/roster/crossLessonCarry.js'

export { validateLessonForMcp as validateLesson }

// Task indexes in the CLI address the lesson exactly as stored, so this counts every
// task (including legacy draft tasks the classroom hides), matching findTaskByFlatIndex.
const flattenTasks = flattenTaskTree

// Scratch block trees and Arcade designs are stored as JSON strings in Firestore, and task
// answers are sealed into `_sealed` (see src/shared/lessonBlocksCodec.js and lessonSeal.js).
// Every CLI read decodes and every write encodes, so validation, verify and audit comparisons
// see the same plain objects the web app does.
function readLessonDoc(snap) {
  return decodeLessonFromFirestore(snap.data())
}

function writeLessonDoc(id, lesson) {
  return db.collection('lessons').doc(id).set(encodeLessonForFirestore(lesson))
}

// Write when the content changed, or when the stored lesson predates answer sealing (so an
// unchanged republish still converts it).
function shouldWriteLesson(audited, existingSnap) {
  return audited.material || (!!existingSnap?.exists && lessonNeedsSealing(existingSnap.data()))
}

function buildSkeletonTaskList(tasks) {
  const result = []
  let flatIndex = 0
  for (const item of tasks) {
    if (item.type === 'group') {
      for (const sub of item.subtasks ?? []) {
        flatIndex++
        result.push({
          flatIndex,
          title: sub.title ?? '',
          taskType: sub.taskType ?? null,
          estimatedMinutes: sub.estimatedMinutes ?? null,
          group: item.title ?? null,
        })
      }
    } else {
      flatIndex++
      result.push({
        flatIndex,
        title: item.title ?? '',
        taskType: item.taskType ?? null,
        estimatedMinutes: item.estimatedMinutes ?? null,
        group: null,
      })
    }
  }
  return result
}

function findTaskByFlatIndex(tasks, flatIndex) {
  let count = 0
  for (let outerIdx = 0; outerIdx < tasks.length; outerIdx++) {
    const item = tasks[outerIdx]
    if (item.type === 'group') {
      for (let innerIdx = 0; innerIdx < (item.subtasks?.length ?? 0); innerIdx++) {
        count++
        if (count === flatIndex) return { outerIdx, innerIdx }
      }
    } else {
      count++
      if (count === flatIndex) return { outerIdx, innerIdx: null }
    }
  }
  return null
}

function replaceTaskAtFlatIndex(tasks, flatIndex, newTask) {
  const loc = findTaskByFlatIndex(tasks, flatIndex)
  if (!loc) return null
  return tasks.map((item, i) => {
    if (i !== loc.outerIdx) return item
    if (loc.innerIdx === null) return newTask
    return {
      ...item,
      subtasks: item.subtasks.map((sub, j) => (j === loc.innerIdx ? newTask : sub)),
    }
  })
}

function appendTaskToList(tasks, task, groupTitle) {
  if (!groupTitle) return [...tasks, task]
  let found = false
  const updated = tasks.map((item) => {
    if (item.type === 'group' && item.title === groupTitle) {
      found = true
      return { ...item, subtasks: [...(item.subtasks ?? []), task] }
    }
    return item
  })
  if (!found) updated.push({ type: 'group', title: groupTitle, subtasks: [task] })
  return updated
}

function summarize(id, lesson) {
  const tasks = lesson.tasks ?? []
  return {
    id,
    title: lesson.title ?? '',
    type: lesson.type ?? '',
    flatTaskCount: flattenTasks(tasks).length,
  }
}

async function fetchTopicLibrary() {
  const snap = await db.collection('topicLibrary').get()
  return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }))
}

// Soft check of each cross-lesson carry's source (carryCodeFromLesson / carryBlocksFromLesson):
// the named lesson and task exist and save the same kind of work. A source that can't be read
// is skipped rather than failing the publish.
async function crossLessonSourceWarnings(lesson) {
  const sources = new Map()
  for (const id of crossLessonSourceIds(lesson)) {
    try {
      const snap = await db.collection('lessons').doc(id).get()
      sources.set(id, snap.exists ? readLessonDoc(snap) : null)
    } catch {
      // Unchecked: left out of the map.
    }
  }
  return sources.size ? crossLessonCarrySourceWarnings(lesson, sources) : []
}

async function publishLesson(lesson, { allowDraft = true } = {}) {
  const migrated = migrateLessonLevel(lesson)
  const existingSnap = migrated.lesson.id
    ? await db.collection('lessons').doc(migrated.lesson.id).get()
    : null
  const existingLesson = existingSnap?.exists ? readLessonDoc(existingSnap) : null
  const lessonToPublish =
    existingLesson?.storageAssets && migrated.lesson.storageAssets === undefined
      ? { ...migrated.lesson, storageAssets: existingLesson.storageAssets }
      : migrated.lesson
  const { valid, errors, warnings } = validateLessonForMcp(lessonToPublish)
  if (!valid) return { success: false, valid, errors, warnings }
  if (!allowDraft && lessonToPublish.draft === true) {
    return {
      success: false,
      valid: false,
      errors: ['Draft lessons cannot be published. Clear draft only after full validation passes.'],
      warnings,
    }
  }
  const topicValidation =
    lessonToPublish.draft === true
      ? { valid: true, errors: [], warnings: [] }
      : validateLessonTopics(lessonToPublish, await fetchTopicLibrary())
  if (!topicValidation.valid) {
    return {
      success: false,
      valid: false,
      errors: topicValidation.errors,
      warnings: [...warnings, ...topicValidation.warnings],
      topicAudit: topicValidation.audit,
    }
  }
  if (migrated.level) {
    await db
      .collection(LEVEL_COLLECTION)
      .doc(migrated.level.id)
      .set(migrated.level, { merge: true })
  }
  const sourceWarnings = await crossLessonSourceWarnings(lessonToPublish)
  const audited = applyLessonAuditMetadata(existingLesson, lessonToPublish)
  if (shouldWriteLesson(audited, existingSnap))
    await writeLessonDoc(lessonToPublish.id, audited.lesson)
  const snap = await db.collection('lessons').doc(lessonToPublish.id).get()
  const published = snap.exists ? summarize(snap.id, readLessonDoc(snap)) : null
  return {
    success: true,
    valid,
    id: lessonToPublish.id,
    warnings: [...warnings, ...topicValidation.warnings, ...sourceWarnings],
    version: audited.lesson.version ?? 0,
    noOp: !audited.material,
    level: migrated.level ?? null,
    published,
  }
}

async function clearLessonChildCollection(lessonId, collectionName) {
  const snap = await db.collection('lessons').doc(lessonId).collection(collectionName).get()
  await Promise.all(snap.docs.map((doc) => doc.ref.delete()))
  return snap.size
}

async function clearLessonRunData(lessonId) {
  const [reportsDeleted, feedbackDeleted, reviewNotesDeleted] = await Promise.all([
    clearLessonChildCollection(lessonId, 'sessionReports'),
    clearLessonChildCollection(lessonId, 'feedback'),
    clearLessonChildCollection(lessonId, 'reviewNotes'),
  ])
  return { reportsDeleted, feedbackDeleted, reviewNotesDeleted }
}

// Lesson list rows, in the shared LaunchPad order (src/shared/lessonOrder.js): by level, then
// lessonNumber, with each Solo Challenge (companionOf) straight after its parent.
export function buildLessonListRows(docs, levels = []) {
  const rows = docs.map(({ id, data: d }) => {
    const taskCount = (d.tasks ?? []).reduce(
      (acc, t) => acc + (t.type === 'group' ? (t.subtasks?.length ?? 0) : 1),
      0
    )
    return {
      id,
      title: d.title ?? '',
      type: d.type ?? '',
      draft: d.draft === true,
      version: d.version ?? 0,
      level: d.level ?? null,
      levelId: d.levelId ?? null,
      levelRef: d.levelRef ?? null,
      lessonNumber: getLessonNumber(d),
      soloOnly: d.soloOnly === true,
      companionOf: d.companionOf ?? null,
      fork: d.fork
        ? {
            sourceLessonId: d.fork.sourceLessonId,
            classId: d.fork.classId,
            className: d.fork.className ?? '',
          }
        : null,
      taskCount,
    }
  })
  // levelRef is only needed to group by level; keep the output shape unchanged otherwise.
  return sortLessons(rows, { levels }).map(({ levelRef: _levelRef, ...row }) => row)
}

async function fetchLevelRecords() {
  try {
    const snap = await db.collection(LEVEL_COLLECTION).get()
    return snap.docs.map((doc) => normalizeLevelRecord({ id: doc.id, ...doc.data() }))
  } catch {
    // Level order is cosmetic here; without it levels group by id.
    return []
  }
}

// Light mode reads only the fields the sort and the six output columns need (never `tasks`).
const LIGHT_LIST_FIELDS = [
  'title',
  'draft',
  'version',
  'levelId',
  'levelRef',
  'level',
  'lessonNumber',
  'soloOnly',
  'companionOf',
]
const LIGHT_LIST_COLUMNS = ['id', 'title', 'draft', 'version', 'levelId', 'companionOf']

export async function listLessons({ light = false } = {}) {
  const ref = db.collection('lessons')
  const [snap, levels] = await Promise.all([
    (light ? ref.select(...LIGHT_LIST_FIELDS) : ref).get(),
    fetchLevelRecords(),
  ])
  const rows = buildLessonListRows(
    snap.docs.map((doc) => ({ id: doc.id, data: doc.data() })),
    levels
  )
  if (!light) return rows
  return rows.map((row) => Object.fromEntries(LIGHT_LIST_COLUMNS.map((k) => [k, row[k]])))
}

export async function getLesson(id) {
  const snap = await db.collection('lessons').doc(id).get()
  if (!snap.exists) throw new Error(`Lesson '${id}' not found`)
  const data = readLessonDoc(snap)
  return {
    id: snap.id,
    ...data,
    draft: data.draft === true,
    version: data.version ?? 0,
    lessonNumber: getLessonNumber(data),
  }
}

// Solo study log for one lesson (src/shared/soloLog.js), read from the Realtime Database with the
// service account. Anonymised like a session report: "Student N", no names, ids or code. Needs the
// database URL: FIREBASE_DATABASE_URL, or the project's default `<project>-default-rtdb` one.
export async function getLessonSoloLog(id) {
  const lesson = await getLesson(id)
  const { getDatabaseWithUrl } = await import('firebase-admin/database')
  const { getApp } = await import('firebase-admin/app')
  const projectId = getApp().options.projectId
  const url =
    process.env.FIREBASE_DATABASE_URL ||
    (projectId ? `https://${projectId}-default-rtdb.firebaseio.com` : null)
  if (!url) throw new Error('Set FIREBASE_DATABASE_URL in cli/.env to read the solo log')
  const snap = await getDatabaseWithUrl(url, getApp()).ref(`${SOLO_LOG_ROOT}/${id}`).get()
  return buildSoloExport({
    lessonId: id,
    lessonTitle: lesson.title ?? null,
    lessonLog: snap.val() ?? {},
    lessonTasks: lesson.tasks ?? null,
  })
}

export async function getLessonSkeleton(id) {
  const snap = await db.collection('lessons').doc(id).get()
  if (!snap.exists) throw new Error(`Lesson '${id}' not found`)
  const data = readLessonDoc(snap)
  const { tasks, ...meta } = data
  return {
    id: snap.id,
    ...meta,
    draft: data.draft === true,
    version: data.version ?? 0,
    taskCount: flattenTasks(tasks ?? []).length,
    tasks: buildSkeletonTaskList(tasks ?? []),
  }
}

export async function getTask(lessonId, taskIndex) {
  const snap = await db.collection('lessons').doc(lessonId).get()
  if (!snap.exists) throw new Error(`Lesson '${lessonId}' not found`)
  const tasks = readLessonDoc(snap).tasks ?? []
  const loc = findTaskByFlatIndex(tasks, taskIndex)
  if (!loc)
    throw new Error(
      `Task index ${taskIndex} is out of range (lesson has ${flattenTasks(tasks).length} tasks)`
    )
  const task =
    loc.innerIdx === null ? tasks[loc.outerIdx] : tasks[loc.outerIdx].subtasks[loc.innerIdx]
  return { lessonId, taskIndex, task }
}

export async function upsertTask(lessonId, taskIndex, task) {
  const snap = await db.collection('lessons').doc(lessonId).get()
  if (!snap.exists) throw new Error(`Lesson '${lessonId}' not found`)
  const lesson = { id: snap.id, ...readLessonDoc(snap) }
  const updatedTasks = replaceTaskAtFlatIndex(lesson.tasks ?? [], taskIndex, task)
  if (!updatedTasks) {
    throw new Error(
      `Task index ${taskIndex} is out of range (lesson has ${flattenTasks(lesson.tasks ?? []).length} tasks)`
    )
  }
  const updatedLesson = { ...lesson, tasks: updatedTasks }
  const { errors, warnings } = validateLessonForMcp(updatedLesson)
  if (errors.length > 0) return { success: false, errors, warnings }
  const audited = applyLessonAuditMetadata(lesson, updatedLesson)
  if (shouldWriteLesson(audited, snap)) await writeLessonDoc(lessonId, audited.lesson)
  return {
    success: true,
    lessonId,
    taskIndex,
    warnings,
    version: audited.lesson.version ?? 0,
    noOp: !audited.material,
  }
}

export async function appendTask(lessonId, task, groupTitle) {
  const snap = await db.collection('lessons').doc(lessonId).get()
  if (!snap.exists) throw new Error(`Lesson '${lessonId}' not found`)
  const lesson = { id: snap.id, ...readLessonDoc(snap) }
  const updatedTasks = appendTaskToList(lesson.tasks ?? [], task, groupTitle)
  const updatedLesson = { ...lesson, tasks: updatedTasks }
  const { errors, warnings } = validateLessonForMcp(updatedLesson)
  if (errors.length > 0) return { success: false, errors, warnings }
  const audited = applyLessonAuditMetadata(lesson, updatedLesson)
  if (shouldWriteLesson(audited, snap)) await writeLessonDoc(lessonId, audited.lesson)
  return {
    success: true,
    lessonId,
    taskIndex: flattenTasks(updatedTasks).length,
    warnings,
    version: audited.lesson.version ?? 0,
    noOp: !audited.material,
  }
}

export async function upsertLesson(lesson) {
  return publishLesson(lesson)
}

export async function deleteLesson(id) {
  const snap = await db.collection('lessons').doc(id).get()
  if (!snap.exists) throw new Error(`Lesson '${id}' not found`)
  // Match the web app's deletePublishedLesson: session reports, feedback and review notes live in
  // subcollections that Firestore does not remove with the parent document.
  // Its lesson check record (lessonChecks/{id}) goes too: only this lesson's, not a fork's.
  const [cleared] = await Promise.all([
    clearLessonRunData(id),
    db.collection(LESSON_CHECKS_COLLECTION).doc(id).delete(),
  ])
  await db.collection('lessons').doc(id).delete()
  return { success: true, id, cleared: { ...cleared, lessonCheckDeleted: true } }
}

// `lessons ready-all`: every lesson as stored and decoded, as Admin reads it ({ id, ...data }),
// so the lesson check fingerprint matches what Admin computes.
export async function listLessonsForCheck() {
  const snap = await db.collection('lessons').get()
  return snap.docs.map((doc) => ({ id: doc.id, ...readLessonDoc(doc) }))
}

// The lessonChecks records, written with the Admin SDK (client writes are refused by the rules).
export function lessonCheckStore() {
  const col = db.collection(LESSON_CHECKS_COLLECTION)
  return {
    listIds: async () => (await col.select().get()).docs.map((doc) => doc.id),
    set: (id, record) => col.doc(id).set(record),
    remove: (id) => col.doc(id).delete(),
    // A check that could not finish: kept on the old record (or alone when there is none).
    mark: (id, attempt) => col.doc(id).set({ lessonId: id, attempt }, { merge: true }),
  }
}

const SOLO_ID_SUFFIX = '-solo'

// One-off backfill for lessons that already follow the informal `<id>-solo` naming
// convention but predate the `companionOf` link field. Dry-run by default (apply=false)
// so an admin can review the plan before writing; never overwrites an existing
// `companionOf` value, and flags `-solo`-suffixed lessons with no matching parent id
// instead of guessing.
export async function linkSoloCompanions({ apply = false } = {}) {
  // Only ids and companionOf are read; select() keeps whole lesson docs off the wire.
  const snap = await db.collection('lessons').select('companionOf').get()
  const byId = new Map(snap.docs.map((doc) => [doc.id, doc.data()]))

  const linked = []
  const alreadyLinked = []
  const orphaned = []

  for (const [id, data] of byId) {
    if (!id.endsWith(SOLO_ID_SUFFIX)) continue
    const parentId = id.slice(0, -SOLO_ID_SUFFIX.length)
    if (data.companionOf) {
      alreadyLinked.push({ id, companionOf: data.companionOf })
      continue
    }
    if (!byId.has(parentId)) {
      orphaned.push({ id })
      continue
    }
    linked.push({ id, companionOf: parentId })
  }

  if (apply) {
    for (const { id, companionOf } of linked) {
      await db.collection('lessons').doc(id).update({ companionOf })
    }
  }

  return { applied: apply, linked, alreadyLinked, orphaned }
}

export async function forkLesson(
  sourceLessonId,
  classId,
  { publish = true, includeLesson = false } = {}
) {
  const source = await getLesson(sourceLessonId)
  const cls = await getClass(classId)
  const fork = buildLessonFork(source, cls)
  if (!publish) {
    return {
      success: true,
      published: false,
      id: fork.id,
      sourceLessonId,
      classId: cls.id,
      lesson: fork,
    }
  }
  const result = await publishLesson(fork, { allowDraft: false })
  if (!result.success) return result
  const cleared = await clearLessonRunData(fork.id)
  return {
    ...result,
    forkId: fork.id,
    sourceLessonId,
    classId: cls.id,
    cleared,
    lesson: includeLesson ? fork : undefined,
  }
}

export async function listLessonForks(sourceLessonId) {
  // Scan only the `fork` field, then read in full just the forks of this source.
  const scan = await db.collection('lessons').select('fork').get()
  const forkIds = scan.docs
    .filter((doc) => doc.data().fork?.sourceLessonId === sourceLessonId)
    .map((doc) => doc.id)
  const snaps = await Promise.all(forkIds.map((id) => db.collection('lessons').doc(id).get()))
  return snaps
    .map((doc) => ({ id: doc.id, ...readLessonDoc(doc) }))
    .filter((lesson) => lesson.fork?.sourceLessonId === sourceLessonId)
    .sort((a, b) =>
      String(a.fork?.className ?? a.title ?? a.id).localeCompare(
        String(b.fork?.className ?? b.title ?? b.id)
      )
    )
    .map((lesson) => ({
      ...summarize(lesson.id, lesson),
      sourceLessonId: lesson.fork.sourceLessonId,
      classId: lesson.fork.classId,
      className: lesson.fork.className ?? '',
    }))
}

export async function getLessonLineage(id) {
  const lesson = await getLesson(id)
  if (!lesson.fork?.sourceLessonId) {
    const forks = await listLessonForks(id)
    return {
      id,
      title: lesson.title ?? '',
      kind: 'stock',
      forkCount: forks.length,
      forks,
    }
  }
  return {
    id,
    title: lesson.title ?? '',
    kind: 'fork',
    expectedId: makeForkLessonId(lesson.fork.sourceLessonId, lesson.fork.classId),
    fork: lesson.fork,
  }
}

export async function getLessonTopicAudit(id) {
  const lesson = await getLesson(id)
  const audit = auditLessonTopics(lesson, await fetchTopicLibrary())
  return {
    lessonId: id,
    lessonTitle: lesson.title ?? '',
    references: audit.references,
    existing: audit.existing,
    missing: audit.missing,
    proposals: lesson.topicProposals ?? [],
    unusedProposals: audit.unusedProposals,
  }
}

export function yamlToLesson(yamlText) {
  const lesson = parseYamlLesson(yamlText)
  const { valid, errors, warnings } = validateLessonForMcp(lesson)
  return { lesson, valid, errors, warnings }
}

export async function publishYamlLesson(yamlText, includeLesson = false) {
  const lesson = parseYamlLesson(yamlText)
  const result = await publishLesson(lesson, { allowDraft: false })
  if (includeLesson && result.success) result.lesson = lesson
  return result
}

// Share links made for every student at End Session (request #77): read from the session
// reports (`shareLinks`), never the share documents. Anonymous: a stable studentKey per child,
// no names. `--since` scans every lesson's reports that started on or after that date.
const SHARE_LINK_REPORT_FIELDS = ['lessonId', 'lessonTitle', 'sessionId', 'startedAt', 'shareLinks']

function isoOrNull(ms) {
  return typeof ms === 'number' && Number.isFinite(ms) ? new Date(ms).toISOString() : null
}

export function shareLinksFromReports(reports) {
  return reports
    .filter((report) => Array.isArray(report.shareLinks) && report.shareLinks.length > 0)
    .sort((a, b) => (a.startedAt ?? 0) - (b.startedAt ?? 0))
    .map((report) => {
      const made = report.shareLinks.filter((link) => link?.url)
      return {
        lessonId: report.lessonId,
        lessonTitle: report.lessonTitle ?? null,
        sessionId: report.sessionId,
        sessionStartedAt: isoOrNull(report.startedAt),
        links: made.map((link) => ({
          studentKey: link.studentKey,
          kind: link.kind,
          taskTitle: link.taskTitle ?? null,
          url: link.url,
          expiresAt: isoOrNull(link.expiresAt),
        })),
        ...(made.length < report.shareLinks.length
          ? { notMade: report.shareLinks.length - made.length }
          : {}),
      }
    })
}

export async function getSessionShareLinks({ lessonId, session, since } = {}) {
  const sinceMs = since != null ? Date.parse(since) : null
  if (since != null && !Number.isFinite(sinceMs)) throw new Error(`Bad --since date '${since}'`)
  if (!lessonId && sinceMs == null) throw new Error('Give a lesson id or --since <date>')
  const lessonIds = lessonId
    ? [lessonId]
    : (await db.collection('lessons').select().get()).docs.map((doc) => doc.id)
  const reports = (
    await Promise.all(
      lessonIds.map(async (id) => {
        const col = db.collection('lessons').doc(id).collection('sessionReports')
        if (session != null) {
          const snap = await col.doc(String(session)).get()
          return snap.exists ? [{ lessonId: id, ...snap.data() }] : []
        }
        let q = col.select(...SHARE_LINK_REPORT_FIELDS)
        if (sinceMs != null) q = q.where('startedAt', '>=', sinceMs)
        const snap = await q.get()
        return snap.docs.map((doc) => ({ lessonId: id, sessionId: doc.id, ...doc.data() }))
      })
    )
  ).flat()
  return shareLinksFromReports(reports)
}

// Session reports (#91): the same anonymised YAML End Session exports, readable without the browser.
export function summariseSessionReports(docs, { since } = {}) {
  const sinceMs = since != null ? Date.parse(since) : null
  if (since != null && !Number.isFinite(sinceMs)) throw new Error(`Bad --since date '${since}'`)
  return docs
    .map((d) => ({
      startedAt:
        d.startedAt ??
        (Number.isFinite(Number(d.sessionId ?? d.id)) ? Number(d.sessionId ?? d.id) : null),
      endedAt: d.endedAt ?? null,
      studentCount: Array.isArray(d.students) ? d.students.length : 0,
      sessionId: String(d.sessionId ?? d.id),
    }))
    .filter((r) => sinceMs == null || (typeof r.startedAt === 'number' && r.startedAt >= sinceMs))
    .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))
}

export async function listSessionReports(lessonId, { since } = {}) {
  const snap = await db.collection('lessons').doc(lessonId).collection('sessionReports').get()
  return summariseSessionReports(
    snap.docs.map((d) => ({ id: d.id, ...d.data() })),
    { since }
  )
}

// Tutor timing runs: what a tutor's own walk-through of a lesson took, per task (seconds, as
// recorded; Lesson Gen converts tutor time to class estimates itself). Newest first.
export function summariseTimingRuns(docs, { latest = false } = {}) {
  const runs = docs
    .map((d) => ({
      runId: String(d.id ?? ''),
      lessonId: d.lessonId ?? null,
      lessonTitle: d.lessonTitle ?? '',
      startedAt: d.startedAt ?? null,
      finishedAt: d.finishedAt ?? null,
      totalSeconds: d.totalSeconds ?? 0,
      pausedSeconds: d.pausedSeconds ?? 0,
      tutorEmail: d.tutorEmail ?? null,
      appVersion: d.appVersion ?? null,
      tasks: (Array.isArray(d.tasks) ? d.tasks : []).map((t) => ({
        taskId: t.taskId,
        title: t.title ?? '',
        type: t.type ?? null,
        estimatedMinutes: t.estimatedMinutes ?? null,
        seconds: t.seconds ?? 0,
        visits: t.visits ?? 0,
      })),
    }))
    .sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))
  return latest ? runs.slice(0, 1) : runs
}

export async function listTimingRuns(lessonId, { latest = false } = {}) {
  const snap = await db.collection('lessons').doc(lessonId).collection('timingRuns').get()
  return summariseTimingRuns(
    snap.docs.map((d) => ({ id: d.id, ...d.data() })),
    { latest }
  )
}

export async function getSessionReportYaml(lessonId, startedAt) {
  const col = db.collection('lessons').doc(lessonId).collection('sessionReports')
  let snap = await col.doc(String(startedAt)).get()
  if (!snap.exists && !/^\d+$/.test(String(startedAt))) {
    const ms = Date.parse(startedAt)
    if (Number.isFinite(ms)) snap = await col.doc(String(ms)).get()
  }
  if (!snap.exists) throw new Error(`No session report '${startedAt}' for lesson '${lessonId}'`)
  return reportToYamlText(decodeSessionReportFromFirestore({ id: snap.id, ...snap.data() }))
}
