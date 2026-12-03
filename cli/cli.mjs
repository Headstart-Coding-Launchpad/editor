#!/usr/bin/env node
import { config as loadEnv } from 'dotenv'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
loadEnv({ path: resolve(__dirname, '.env') })

import yargs from 'yargs'
import { hideBin } from 'yargs/helpers'
import yaml from 'js-yaml'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { extname, basename, relative, sep } from 'node:path'
import {
  parseJson,
  parseJsonOrYaml,
  parseLessonJsonOrYaml,
  parseTopicJsonOrYaml,
  parseTopicLibraryJsonOrYaml,
} from './structured-input.mjs'
import { validateLessonTopics } from '../src/shared/topicAudit.js'

const MIME_MAP = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.json': 'application/json',
  '.txt': 'text/plain',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
}

async function readStdin() {
  if (process.stdin.isTTY) process.stderr.write('Reading from stdin… (Ctrl+D when done)\n')
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  return Buffer.concat(chunks).toString('utf-8')
}

async function readText(filePath) {
  return filePath ? readFile(filePath, 'utf-8') : readStdin()
}

async function writeText(filePath, text) {
  await mkdir(dirname(filePath), { recursive: true })
  await writeFile(filePath, text, 'utf-8')
}

function currentOutputFormat() {
  if (process.argv.includes('--yaml')) return 'yaml'
  const formatIndex = process.argv.findIndex((arg) => arg === '--format' || arg === '-f')
  if (formatIndex !== -1) return process.argv[formatIndex + 1] === 'yaml' ? 'yaml' : 'json'
  const inlineFormat = process.argv.find((arg) => arg.startsWith('--format='))
  return inlineFormat?.split('=')[1] === 'yaml' ? 'yaml' : 'json'
}

function yamlDump(data) {
  return yaml.dump(data, {
    lineWidth: 100,
    noRefs: true,
    sortKeys: false,
    quotingType: '"',
  })
}

function print(data, options = {}) {
  if (currentOutputFormat() === 'yaml') {
    process.stdout.write(options.yamlText ?? yamlDump(data))
    if (!(options.yamlText ?? '').endsWith('\n')) process.stdout.write('\n')
    return
  }
  process.stdout.write(JSON.stringify(data, null, 2) + '\n')
}

function printRelativePath(path) {
  const rel = relative(process.cwd(), path)
  return rel && !rel.startsWith('..') ? rel : path
}

function replaceArtifactSegment(inputPath, fromSegment, toSegment, extension) {
  if (!inputPath) return null
  const parts = resolve(inputPath).split(/[\\/]/)
  const index = parts.lastIndexOf(fromSegment)
  if (index === -1) return null
  parts[index] = toSegment
  parts[parts.length - 1] = parts.at(-1).replace(/\.[^.]+$/i, extension)
  return parts.join(sep)
}

function inferJsonPath(yamlPath, lessonId) {
  return (
    replaceArtifactSegment(yamlPath, 'YAML Files', 'JSON Files', '.json') ??
    resolve(`${lessonId}.json`)
  )
}

function inferYamlPath(jsonPath, lessonId) {
  return (
    replaceArtifactSegment(jsonPath, 'JSON Files', 'YAML Files', '.yaml') ??
    resolve(`${lessonId}.yaml`)
  )
}

async function preflightYamlLesson(file) {
  const checks = []
  const add = (ok, name, detail = '') => checks.push({ ok, name, detail })

  if (!file) {
    add(false, 'YAML file provided', 'Pass a lesson YAML path')
    return { valid: false, checks }
  }

  const { parseYamlLesson } = await loadYaml()
  const { validateLessonForMcp } = await loadValidate()

  let lesson = null
  try {
    lesson = parseYamlLesson(await readText(file))
    add(true, 'YAML converts', lesson.id)
  } catch (e) {
    add(false, 'YAML converts', e.message)
    return { valid: false, checks }
  }

  const validation = validateLessonForMcp(lesson)
  add(
    validation.valid,
    'lesson validates',
    validation.valid ? `${validation.warnings.length} warning(s)` : validation.errors.join('; ')
  )

  const { listTopics } = await loadTopics()
  const topics = await listTopics()
  const topicValidation = validateLessonTopics(lesson, topics)
  const linkedTopicIds = topicValidation.audit.references.map((reference) => reference.id)
  const missingTopicIds = topicValidation.audit.missing.map((reference) => reference.id)
  add(
    topicValidation.valid,
    'topic requirements pass',
    missingTopicIds.length
      ? `${missingTopicIds.join(', ')} (${topicValidation.errors.join('; ')})`
      : `${linkedTopicIds.length} link id(s)`
  )

  return {
    valid: checks.every((check) => check.ok),
    lessonId: lesson.id,
    checks,
    warnings: [...validation.warnings, ...topicValidation.warnings],
    errors: [...validation.errors, ...topicValidation.errors],
    topicAudit: topicValidation.audit,
  }
}

function fatal(msg) {
  process.stderr.write(`Error: ${msg}\n`)
  process.exit(1)
}

// Wraps a yargs handler: catches thrown errors and exits cleanly.
function cmd(fn) {
  return async (argv) => {
    try {
      await fn(argv)
    } catch (e) {
      fatal(e.message)
    }
  }
}

// Lazy module imports — Firebase initialises on first load.
const loadLessons = () => import('./lessons.mjs')
const loadTopics = () => import('./topics.mjs')
const loadAssets = () => import('./assets.mjs')
const loadTypeAssets = () => import('./type-assets.mjs')
const loadFeedback = () => import('./feedback.mjs')
const loadReviewNotes = () => import('./reviewNotes.mjs')
const loadTopicUtils = () => import('./topic-utils.mjs')
const loadLevels = () => import('./levels.mjs')
const loadClasses = () => import('./classes.mjs')

// validate and yaml-to-json don't touch Firebase, so import directly.
const loadValidate = () => import('./validate.mjs')
const loadYaml = () => import('./yaml-converter.mjs')
const loadCheckTests = () => import('./check-tests.mjs')
const loadCapabilities = () => import('./capabilities.mjs')
const loadScratchRenderInput = () => import('./scratch-render-input.mjs')
const loadScratchRender = () => import('./scratch-render.mjs')
const loadLessonScreenshotInput = () => import('./lesson-screenshot-input.mjs')
const loadLessonScreenshot = () => import('./lesson-screenshot.mjs')
const loadLessonReady = () => import('./lesson-ready.mjs')

// `lessons ready`: validate as published, fetch assets, run the tasks, one report.
async function runLessonReady(lesson, { base, run, assets, taskId, inputs }) {
  const ready = await loadLessonReady()
  const appBase = base ?? (await loadLessonScreenshot()).DEFAULT_BASE
  const validation = ready.validateAsPublished(lesson)
  const refs = ready.collectAssetRefs(lesson, { base: appBase })
  const assetResult = assets
    ? await ready.checkAssets(refs)
    : {
        status: refs.length ? ready.NOT_CHECKED : ready.PASS,
        checked: 0,
        broken: [],
        notChecked: refs.map(({ ref, where }) => ({ ref, where, reason: '--no-assets' })),
      }
  let plans = ready.planTasks(lesson, { inputs })
  if (taskId != null) {
    plans = plans.filter((p) => String(p.id) === String(taskId))
    if (plans.length === 0) throw new Error(`Task ${taskId} is not in lesson ${lesson.id}`)
  }
  let results = {}
  let network = null
  let runInfo = null
  if (run && plans.some((p) => p.runs.some((r) => !r.skip))) {
    const { runPlannedTasks } = await import('./lesson-ready-run.mjs')
    ;({
      results,
      network,
      run: runInfo,
    } = await runPlannedTasks({
      lesson,
      plans,
      base: appBase,
      log: (line) => process.stderr.write(`${line}\n`),
    }))
  } else if (!run) {
    for (const p of plans) {
      results[p.id] = Object.fromEntries(
        p.runs.map((r) => [
          ready.runKey(r),
          { status: ready.NOT_CHECKED, reason: 'not run (--no-run)' },
        ])
      )
    }
  }
  const tasks = plans.map((p) => ready.judgeTask(p, results[p.id] ?? {}))
  return ready.buildReadyReport({
    lesson,
    validation,
    assets: assetResult,
    tasks,
    base: appBase,
    network,
    run: runInfo,
  })
}

// A lesson or block file for `scratch render`: JSON, lesson YAML, or plain YAML blocks.
async function readScratchSource(file) {
  const text = await readText(file)
  if (/\.ya?ml$/i.test(file ?? '')) {
    const data = yaml.load(text)
    if (Array.isArray(data?.tasks)) {
      const { parseYamlLesson } = await loadYaml()
      return parseYamlLesson(text)
    }
    return data
  }
  return JSON.parse(text)
}

await yargs(hideBin(process.argv))
  .scriptName('hsc')
  .usage('$0 <command> <subcommand> [args]')
  .option('format', {
    alias: 'f',
    choices: ['json', 'yaml'],
    default: 'json',
    describe: 'Output data as JSON or YAML',
  })
  .option('yaml', {
    type: 'boolean',
    default: false,
    describe: 'Shortcut for --format yaml',
  })

  // ─── LESSONS ────────────────────────────────────────────────────────────────

  .command('lessons', 'Manage lessons in Firestore', (yargs) =>
    yargs

      .command(
        'capabilities',
        'List lesson modules, activities, check types, taskActivity patterns and badges from the registries (no Firebase)',
        {},
        cmd(async () => {
          const { buildCapabilities } = await loadCapabilities()
          print(buildCapabilities())
        })
      )

      .command(
        'list',
        'List all published lessons (--light: only id, title, draft, version, levelId, companionOf; reads far less)',
        (y) =>
          y.option('light', {
            type: 'boolean',
            default: false,
            describe: 'Cheap list: id, title, draft, version, levelId, companionOf (no taskCount)',
          }),
        cmd(async ({ light }) => {
          const { listLessons } = await loadLessons()
          print(await listLessons({ light }))
        })
      )

      .command(
        'backup',
        'Read-only: save a new copy of every lesson (forks too), level, topic and type-assets doc that changed since the last run; never overwrites. Prints read counts',
        (y) =>
          y.option('out', {
            type: 'string',
            describe: 'Backup folder (default D:\\LaunchPad-backups\\lessons)',
          }),
        cmd(async ({ out }) => {
          const [{ db }, backup] = await Promise.all([
            import('./firebase.mjs'),
            import('./lesson-backup.mjs'),
          ])
          const log = (line) => process.stderr.write(`${line}\n`)
          try {
            print(await backup.runLessonBackup({ db, out: out ?? backup.DEFAULT_BACKUP_DIR, log }))
          } catch (e) {
            if (e.result) print(e.result) // a partly failed run still prints its counts
            throw e
          }
        })
      )

      .command(
        'changes',
        'Authoring changelog entries since a date or commit (offline, no sign-in)',
        {
          since: {
            type: 'string',
            demandOption: true,
            describe: 'YYYY-MM-DD (entries dated after it) or a commit (added or edited since)',
          },
          json: { type: 'boolean', describe: 'Print entries as a JSON array' },
        },
        cmd(async ({ since, json }) => {
          const { asksForData, changesSince, formatChanges } = await import('./changes.mjs')
          const entries = changesSince(since)
          if (json || asksForData(process.argv)) print(entries)
          else process.stdout.write(formatChanges(entries))
        })
      )

      .command(
        'get <id>',
        'Fetch the full lesson JSON',
        {},
        cmd(async ({ id }) => {
          const { getLesson } = await loadLessons()
          const lesson = await getLesson(id)
          const { lessonToYamlText } = await loadYaml()
          print(lesson, { yamlText: lessonToYamlText(lesson) })
        })
      )

      .command(
        'skeleton <id>',
        'Fetch lesson metadata and compact task list (no task bodies)',
        {},
        cmd(async ({ id }) => {
          const { getLessonSkeleton } = await loadLessons()
          print(await getLessonSkeleton(id))
        })
      )

      .command(
        'solo-log <id>',
        'Who did this lesson solo (a Solo Challenge, or any lesson opened solo): started, finished, first-attempt passes per student, anonymised ("Student N", no names)',
        {},
        cmd(async ({ id }) => {
          const { getLessonSoloLog } = await loadLessons()
          print(await getLessonSoloLog(id))
        })
      )

      .command(
        'timing <lessonId>',
        'Tutor timing runs (Start timing run in the admin preview), newest first, with seconds per task. Use --yaml for YAML',
        {
          latest: { type: 'boolean', default: false, describe: 'Only the newest run' },
        },
        cmd(async ({ lessonId, latest }) => {
          const { listTimingRuns } = await loadLessons()
          print(await listTimingRuns(lessonId, { latest }))
        })
      )

      .command(
        'notes <id>',
        'Preview review notes an admin left on tasks (?preview=true), oldest first as JSON. With --set <noteId> --status picked_up|done, moves one note on (never backwards)',
        {
          since: { type: 'string', describe: 'Only notes made on or after this ISO date' },
          status: {
            type: 'string',
            describe: 'Filter by status (new, picked_up, done); with --set, the new status',
          },
          set: { type: 'string', describe: 'Note id to move on (needs --status picked_up|done)' },
        },
        cmd(async ({ id, since, status, set }) => {
          const { listReviewNotes, setReviewNoteStatus } = await loadReviewNotes()
          if (set != null) {
            if (!status) throw new Error('--set needs --status picked_up|done')
            print(await setReviewNoteStatus(id, String(set), status))
            return
          }
          print(await listReviewNotes(id, { since, status }))
        })
      )

      .command('reports', 'Session reports left by ended live sessions (anonymised)', (y) =>
        y
          .command(
            'list <lessonId>',
            'Every session report for a lesson, newest first: startedAt, endedAt, studentCount',
            {
              since: {
                type: 'string',
                describe: 'Only sessions started on or after this ISO date',
              },
            },
            cmd(async ({ lessonId, since }) => {
              const { listSessionReports } = await loadLessons()
              print(await listSessionReports(lessonId, { since }))
            })
          )
          .command(
            'get <lessonId> <startedAt>',
            'One session report as the YAML End Session exports (no student names)',
            { yaml: { type: 'boolean', default: true, describe: 'YAML output (the only format)' } },
            cmd(async ({ lessonId, startedAt }) => {
              const { getSessionReportYaml } = await loadLessons()
              process.stdout.write(await getSessionReportYaml(lessonId, String(startedAt)))
            })
          )
          .demandCommand(1, 'Specify a subcommand: list | get')
      )

      .command(
        'validate [file]',
        'Validate a lesson from JSON or YAML — file path or stdin',
        {},
        cmd(async ({ file }) => {
          const { validateLessonForMcp } = await loadValidate()
          const result = validateLessonForMcp(parseLessonJsonOrYaml(file, await readText(file)))
          print(result)
          if (!result.valid) process.exit(1)
        })
      )

      .command(
        'test-checks <lessonPath>',
        'Test checks: named cases from a --cases file (source code, or Scratch blocks / a stage plus edits), or (no --cases) each Scratch task against its own stages, Support stages included',
        {
          cases: {
            type: 'string',
            describe:
              'JSON or YAML file of named task cases: code for source-code tasks; blocks, or a stage plus edits (appendBlock, replaceOpcode, setField, removeBlock), for Scratch tasks. Checks that need a run are reported as skipped',
          },
          task: {
            type: 'string',
            describe: 'Scratch mode only: verify just this task id',
          },
        },
        cmd(async ({ lessonPath, cases, task }) => {
          const { testLessonChecks, testStageChecks, getStageVerifiableTasks } =
            await loadCheckTests()
          const lesson = parseLessonJsonOrYaml(lessonPath, await readText(lessonPath))
          if (!cases) {
            if (getStageVerifiableTasks(lesson).length === 0) {
              throw new Error('--cases is required: the lesson has no Scratch tasks to verify')
            }
            const result = testStageChecks(lesson, { taskId: task })
            print(result)
            if (!result.success) process.exit(1)
            return
          }
          const casesFile = parseJsonOrYaml(cases, await readText(cases))
          const result = testLessonChecks(lesson, casesFile)
          print(result)
          if (!result.success) process.exit(1)
        })
      )

      .command(
        'upsert [file]',
        'Create or update a lesson from JSON or YAML — file path or stdin',
        {},
        cmd(async ({ file }) => {
          const { upsertLesson } = await loadLessons()
          const result = await upsertLesson(parseLessonJsonOrYaml(file, await readText(file)))
          print(result)
          if (!result.success) process.exit(1)
        })
      )

      .command(
        'delete <id>',
        'Permanently delete a lesson from Firestore',
        {},
        cmd(async ({ id }) => {
          const { deleteLesson } = await loadLessons()
          print(await deleteLesson(id))
        })
      )

      .command(
        'link-solo',
        'Backfill companionOf on existing <id>-solo lessons by matching id pairs (dry-run unless --apply)',
        {
          apply: {
            type: 'boolean',
            default: false,
            describe: 'Write the backfilled companionOf field; omit to only print the plan',
          },
        },
        cmd(async ({ apply }) => {
          const { linkSoloCompanions } = await loadLessons()
          print(await linkSoloCompanions({ apply }))
        })
      )

      .command(
        'fork <sourceLessonId>',
        'Create or overwrite a published class fork of a stock lesson',
        {
          'class-id': {
            type: 'string',
            demandOption: true,
            describe: 'Class id; fork lesson id becomes sourceLessonId-classId',
          },
          output: {
            alias: 'o',
            type: 'string',
            describe: 'Write the generated fork lesson to this JSON/YAML file',
          },
          publish: {
            type: 'boolean',
            default: true,
            describe:
              'Publish the generated fork immediately; use --no-publish to only write/print it',
          },
          'include-lesson': {
            type: 'boolean',
            default: false,
            describe: 'Include the generated lesson in command output',
          },
        },
        cmd(
          async ({
            sourceLessonId,
            'class-id': classId,
            output,
            publish,
            'include-lesson': includeLesson,
          }) => {
            const { forkLesson } = await loadLessons()
            const result = await forkLesson(sourceLessonId, classId, {
              publish,
              includeLesson: includeLesson || !publish || Boolean(output),
            })
            if (output) {
              const outputPath = resolve(output)
              const lesson = result.lesson
              if (!lesson) throw new Error('Could not write output without generated lesson data')
              if (['.yaml', '.yml'].includes(extname(outputPath).toLowerCase())) {
                const { lessonToYamlText } = await loadYaml()
                await writeText(outputPath, lessonToYamlText(lesson))
              } else {
                await writeText(outputPath, JSON.stringify(lesson, null, 2))
              }
              result.outputPath = printRelativePath(outputPath)
            }
            print(result, {
              yamlText: result.lesson
                ? yamlDump({ ...result, lesson: result.lesson })
                : yamlDump(result),
            })
            if (!result.success) process.exit(1)
          }
        )
      )

      .command(
        'forks <sourceLessonId>',
        'List forks created from a stock lesson',
        {},
        cmd(async ({ sourceLessonId }) => {
          const { listLessonForks } = await loadLessons()
          print(await listLessonForks(sourceLessonId))
        })
      )

      .command(
        'lineage <id>',
        'Show whether a lesson is stock or a fork and its lineage metadata',
        {},
        cmd(async ({ id }) => {
          const { getLessonLineage } = await loadLessons()
          print(await getLessonLineage(id))
        })
      )

      .command(
        'yaml-to-json [file]',
        'Convert a YAML lesson to JSON - file path or stdin',
        {
          output: {
            alias: 'o',
            type: 'string',
            describe: 'Write the converted lesson JSON to this path',
          },
          'lesson-only': {
            type: 'boolean',
            default: false,
            describe: 'Print only the converted lesson JSON',
          },
        },
        cmd(async ({ file, output, 'lesson-only': lessonOnly }) => {
          const { parseYamlLesson, lessonToYamlObject, lessonToYamlText } = await loadYaml()
          const { validateLessonForMcp } = await loadValidate()
          const lesson = parseYamlLesson(await readText(file))
          const { valid, errors, warnings } = validateLessonForMcp(lesson)
          const result = { lesson, valid, errors, warnings }
          if (output) {
            if (!valid) {
              print(result)
              process.exit(1)
            }
            const outputPath = resolve(output)
            await writeText(outputPath, JSON.stringify(lesson, null, 2))
            result.outputPath = printRelativePath(outputPath)
          }
          const yamlText = lessonOnly
            ? lessonToYamlText(lesson)
            : yamlDump({ ...result, lesson: lessonToYamlObject(lesson) })
          print(lessonOnly ? lesson : result, { yamlText })
          if (!valid) process.exit(1)
        })
      )

      .command(
        'json-to-yaml <file> [output]',
        'Convert a lesson JSON file to concise YAML',
        {},
        cmd(async ({ file, output }) => {
          const { lessonToYamlText } = await loadYaml()
          const lesson = parseJson(await readText(file))
          const yamlText = lessonToYamlText(lesson)
          const outputPath = resolve(output ?? inferYamlPath(file, lesson.id ?? 'lesson'))
          await writeText(outputPath, yamlText)
          print({ success: true, outputPath: printRelativePath(outputPath) })
        })
      )

      .command(
        'preflight <file>',
        'Run YAML validation and check topic links against LaunchPad',
        {},
        cmd(async ({ file }) => {
          const result = await preflightYamlLesson(file)
          print(result)
          if (!result.valid) process.exit(1)
        })
      )

      .command(
        'publish-yaml [file]',
        'Convert YAML and publish to Firestore in one step - file path or stdin',
        {
          'include-lesson': {
            type: 'boolean',
            default: false,
            describe: 'Include the converted lesson JSON in the output',
          },
          json: {
            type: 'string',
            describe: 'Write the converted lesson JSON to this path before publishing',
          },
          'write-json': {
            type: 'boolean',
            default: false,
            describe:
              'Write converted JSON to the inferred matching JSON Files path before publishing',
          },
        },
        cmd(async ({ file, 'include-lesson': includeLesson, json, 'write-json': writeJson }) => {
          const yamlText = await readText(file)
          const { parseYamlLesson, lessonToYamlObject } = await loadYaml()
          const { validateLessonForMcp } = await loadValidate()
          const lesson = parseYamlLesson(yamlText)
          const validation = validateLessonForMcp(lesson)
          if (!validation.valid) {
            print({ success: false, ...validation })
            process.exit(1)
          }
          let outputPath = null
          if (json || writeJson) {
            outputPath = resolve(json ?? inferJsonPath(file, lesson.id))
            await writeText(outputPath, JSON.stringify(lesson, null, 2))
          }

          const { publishYamlLesson } = await loadLessons()
          const result = await publishYamlLesson(yamlText, includeLesson)
          if (includeLesson && result.success) result.lesson = lesson
          if (outputPath) result.outputPath = printRelativePath(outputPath)
          print(result, {
            yamlText:
              includeLesson && result.success
                ? yamlDump({ ...result, lesson: lessonToYamlObject(lesson) })
                : yamlDump(result),
          })
          if (!result.success) process.exit(1)
        })
      )

      .command(
        'screenshot [id]',
        'PNG of a task as a student (or tutor) sees it, for lesson images. Student views need no session and work on Drafts; tutor, grid and Shared work views run on a throwaway copy with the test tutor and made-up students (needs the repo dev dependencies and Playwright Chromium)',
        {
          file: {
            type: 'string',
            describe: 'Read the lesson from this JSON or YAML file instead of Firestore',
          },
          task: { type: 'string', describe: 'Task id to capture' },
          'open-task': {
            type: 'string',
            describe: 'Show this task instead (e.g. the next one), keeping --task for the name',
          },
          spec: {
            type: 'string',
            describe:
              'JSON file listing many shots ([{ task, view, crop, code, run, inputs, ... }]); command-line options are defaults for each',
          },
          view: {
            type: 'string',
            describe:
              'student (default) | student-live | tutor | tutor-grid | student-modal | shared-work',
          },
          crop: {
            type: 'string',
            describe:
              'page (default) | workspace | instructions | editor | output | console | stage',
          },
          device: {
            type: 'string',
            describe: 'desktop (1440x900, default) | tablet (1024x768, touch)',
          },
          width: { type: 'number', describe: 'Viewport width (overrides --device)' },
          height: { type: 'number', describe: 'Viewport height (overrides --device)' },
          scale: {
            type: 'number',
            default: 1,
            describe: 'Device pixel ratio (2 for sharper images)',
          },
          code: {
            type: 'string',
            describe:
              'Code to show instead of the starter: text, or @file. HTML: the entry file. Scratch: blocks JSON',
          },
          'code-stage': {
            type: 'string',
            describe:
              'Show a code stage instead of the starter: complete, starter, a stage label or index',
          },
          run: { type: 'boolean', describe: 'Press Run before the capture' },
          inputs: {
            type: 'string',
            describe: 'Answers to input() prompts, in order, comma-separated (needs --run)',
          },
          click: {
            type: 'array',
            string: true,
            describe: 'Buttons or tabs to click before the capture, by name (repeatable)',
          },
          'tutor-click': {
            type: 'array',
            string: true,
            describe: 'Session views: buttons the tutor clicks before the capture (repeatable)',
          },
          wait: { type: 'number', describe: 'Extra milliseconds before the capture' },
          students: {
            type: 'string',
            describe: 'Session views: made-up student names, comma-separated (each starts "Test")',
          },
          student: {
            type: 'string',
            describe: 'Session views: whose screen or modal to capture (default: the first)',
          },
          out: { type: 'string', describe: 'PNG path for a single shot' },
          'out-dir': { type: 'string', default: '.', describe: 'Folder for the PNGs' },
          base: {
            type: 'string',
            describe: 'LaunchPad URL (default: the live site), e.g. http://localhost:5173/editor/',
          },
        },
        cmd(async (argv) => {
          if (!argv.id && !argv.file) throw new Error('Pass a lesson id or --file <lesson>')
          if (argv.id && argv.file) throw new Error('Pass a lesson id or --file, not both')
          const lesson = argv.file
            ? parseLessonJsonOrYaml(argv.file, await readText(argv.file))
            : await (await loadLessons()).getLesson(argv.id)
          const { normaliseShot, normaliseShots, readSpecCode } = await loadLessonScreenshotInput()
          const readCode = (value, dir) => readSpecCode(value, dir, (p) => readFile(p, 'utf-8'))
          const defaults = {
            view: argv.view,
            crop: argv.crop,
            device: argv.device,
            width: argv.width,
            height: argv.height,
            run: argv.run,
            inputs: argv.inputs?.split(',').map((s) => s.trim()),
            click: argv.click,
            tutorClick: argv['tutor-click'],
            wait: argv.wait,
            students: argv.students?.split(',').map((s) => s.trim()),
            student: argv.student,
            code: await readCode(argv.code, process.cwd()),
            codeStage: argv['code-stage'],
          }
          for (const k of Object.keys(defaults)) if (defaults[k] === undefined) delete defaults[k]
          let shots
          if (argv.spec) {
            const specDir = dirname(resolve(argv.spec))
            const spec = parseJson(await readFile(argv.spec, 'utf-8'))
            const list = Array.isArray(spec) ? spec : spec?.shots
            const withCode = Array.isArray(list)
              ? await Promise.all(
                  list.map(async (s) => ({
                    ...s,
                    ...(s?.code != null ? { code: await readCode(s.code, specDir) } : {}),
                    ...(Array.isArray(s?.students)
                      ? {
                          students: await Promise.all(
                            s.students.map(async (st) =>
                              st && typeof st === 'object'
                                ? { ...st, code: await readCode(st.code, specDir) }
                                : st
                            )
                          ),
                        }
                      : {}),
                  }))
                )
              : list
            shots = normaliseShots(withCode, defaults)
          } else {
            shots = [
              normaliseShot({
                ...defaults,
                task: argv.task,
                openTask: argv['open-task'],
                out: argv.out,
              }),
            ]
          }
          const { captureLessonShots, DEFAULT_BASE } = await loadLessonScreenshot()
          const results = await captureLessonShots({
            lesson,
            shots,
            base: argv.base ?? DEFAULT_BASE,
            outDir: argv['out-dir'],
            scale: argv.scale,
            log: (line) => process.stderr.write(`${line}\n`),
          })
          print(results.map((r) => (r.file ? { ...r, file: printRelativePath(r.file) } : r)))
          if (results.some((r) => r.error)) process.exit(1)
        })
      )

      .command(
        'ready <lesson>',
        'Is the lesson ready for class? Validates it as published (Draft flag ignored), fetches every image and asset URL, and runs each Python and Turtle task in a browser (starter must not pass, complete code must pass, setupCode runs clean, hints shown). Prints a JSON report and a plain summary; exit 0 ready, 1 not ready, 2 nothing failed but something was not checked',
        {
          base: {
            type: 'string',
            describe: 'LaunchPad URL to run tasks on (default: the live site)',
          },
          run: {
            type: 'boolean',
            default: true,
            describe: 'Run tasks in a browser; --no-run reports every run as not checked',
          },
          assets: {
            type: 'boolean',
            default: true,
            describe: 'Fetch asset URLs; --no-assets reports them as not checked',
          },
          task: { type: 'string', describe: 'Only this task id' },
          inputs: {
            type: 'string',
            describe:
              'JSON or YAML file of answers to input() per task: { "<taskId>": ["Ava", "7"] } or { "<taskId>": { starter: [...], complete: [...], support: [...] } } (support: every Support stage run)',
          },
          out: { type: 'string', describe: 'Also write the JSON report to this file' },
        },
        cmd(async (argv) => {
          const { existsSync } = await import('node:fs')
          const lesson = existsSync(argv.lesson)
            ? parseLessonJsonOrYaml(argv.lesson, await readText(argv.lesson))
            : await (await loadLessons()).getLesson(argv.lesson)
          const report = await runLessonReady(lesson, {
            base: argv.base,
            run: argv.run,
            assets: argv.assets,
            taskId: argv.task,
            inputs: argv.inputs ? parseJsonOrYaml(argv.inputs, await readText(argv.inputs)) : {},
          })
          if (argv.out) await writeText(resolve(argv.out), JSON.stringify(report, null, 2))
          print(report)
          const { formatReadySummary } = await loadLessonReady()
          process.stderr.write(`${formatReadySummary(report).join('\n')}\n`)
          // exitCode, not exit(): exiting while fetch's sockets close crashes Node on Windows.
          process.exitCode = report.exitCode
        })
      )

      .command(
        'ready-all',
        'Check every lesson with `lessons ready` for the lesson check badge in Admin > Lessons. A dry run by default (prints each record, writes nothing); --write stores one lessonChecks/{lessonId} record per lesson and removes the records of deleted lessons. Drafts are skipped unless --drafts. Exit 1 if any lesson could not be checked',
        {
          write: {
            type: 'boolean',
            default: false,
            describe: 'Store the records in lessonChecks (default: dry run, writes nothing)',
          },
          base: {
            type: 'string',
            describe: 'LaunchPad URL to run tasks on (default: the live site)',
          },
          run: {
            type: 'boolean',
            default: true,
            describe: '--no-run: report every run as not checked',
          },
          assets: { type: 'boolean', default: true, describe: '--no-assets: do not fetch assets' },
          drafts: { type: 'boolean', default: false, describe: 'Check Draft lessons too' },
          only: { type: 'string', describe: 'Comma-separated lesson ids (no removals then)' },
          out: { type: 'string', describe: 'Also write the JSON result to this file' },
        },
        cmd(async (argv) => {
          const { listLessonsForCheck, lessonCheckStore } = await loadLessons()
          const { checkAllLessons } = await import('./lesson-checks.mjs')
          const { getLessonNumber } = await import('../src/shared/lessonOrder.js')
          const result = await checkAllLessons({
            lessons: await listLessonsForCheck(),
            // The checker sees the lesson as `lessons get` returns it.
            runReady: (lesson) =>
              runLessonReady(
                {
                  ...lesson,
                  draft: lesson.draft === true,
                  version: lesson.version ?? 0,
                  lessonNumber: getLessonNumber(lesson),
                },
                { base: argv.base, run: argv.run, assets: argv.assets, taskId: null, inputs: {} }
              ),
            store: lessonCheckStore(),
            write: argv.write,
            skipped: [!argv.run && '--no-run', !argv.assets && '--no-assets'].filter(Boolean),
            includeDrafts: argv.drafts,
            only: argv.only
              ? argv.only
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
              : null,
            log: (line) => process.stderr.write(`${line}\n`),
          })
          if (argv.out) await writeText(resolve(argv.out), JSON.stringify(result, null, 2))
          print(result)
          process.exitCode = result.errors.length ? 1 : 0
        })
      )

      .command(
        'topics <id>',
        'Audit lesson topic references against the Firestore Topic Library',
        {},
        cmd(async ({ id }) => {
          const { getLessonTopicAudit } = await loadLessons()
          print(await getLessonTopicAudit(id))
        })
      )

      .demandCommand(
        1,
        'Specify a subcommand: list | get | skeleton | validate | ready | ready-all | upsert | delete | fork | forks | lineage | yaml-to-json | json-to-yaml | preflight | publish-yaml | topics | screenshot'
      )
      .help()
  )

  // ─── TASKS ──────────────────────────────────────────────────────────────────

  .command('tasks', 'Manage individual tasks within a lesson', (yargs) =>
    yargs

      .command(
        'get <lessonId> <taskIndex>',
        'Fetch a single task by 1-based flat index',
        {},
        cmd(async ({ lessonId, taskIndex }) => {
          const { getTask } = await loadLessons()
          print(await getTask(lessonId, Number(taskIndex)))
        })
      )

      .command(
        'upsert <lessonId> <taskIndex> [file]',
        'Replace a task by flat index — file path or stdin (JSON or YAML)',
        {},
        cmd(async ({ lessonId, taskIndex, file }) => {
          const { upsertTask } = await loadLessons()
          const result = await upsertTask(
            lessonId,
            Number(taskIndex),
            parseJsonOrYaml(file, await readText(file))
          )
          print(result)
          if (!result.success) process.exit(1)
        })
      )

      .command(
        'append <lessonId> [file]',
        'Append a task to a lesson — file path or stdin (JSON or YAML)',
        {
          group: {
            type: 'string',
            describe: 'Group title to append into (created if it does not exist)',
          },
        },
        cmd(async ({ lessonId, group, file }) => {
          const { appendTask } = await loadLessons()
          const result = await appendTask(
            lessonId,
            parseJsonOrYaml(file, await readText(file)),
            group
          )
          print(result)
          if (!result.success) process.exit(1)
        })
      )

      .demandCommand(1, 'Specify a subcommand: get | upsert | append')
      .help()
  )

  // ─── TOPICS ─────────────────────────────────────────────────────────────────

  .command('topics', 'Manage topics in the topic library', (yargs) =>
    yargs

      .command(
        'list',
        'List all topics',
        {},
        cmd(async () => {
          const { listTopics } = await loadTopics()
          print(await listTopics())
        })
      )

      .command(
        'get <id>',
        'Fetch a topic by ID',
        {},
        cmd(async ({ id }) => {
          const { getTopic } = await loadTopics()
          const topic = await getTopic(id)
          const { topicToYamlText } = await loadYaml()
          print(topic, { yamlText: topicToYamlText(topic) })
        })
      )

      .command(
        'upsert [file]',
        'Create or update one topic from JSON or YAML — file path or stdin',
        {},
        cmd(async ({ file }) => {
          const { upsertTopic } = await loadTopics()
          const result = await upsertTopic(parseTopicJsonOrYaml(file, await readText(file)))
          print(result)
          if (!result.success) process.exit(1)
        })
      )

      .command(
        'upsert-library [file]',
        'Create or update many topics from JSON or YAML — file path or stdin',
        {},
        cmd(async ({ file }) => {
          const { upsertTopicLibrary } = await loadTopics()
          const result = await upsertTopicLibrary(
            parseTopicLibraryJsonOrYaml(file, await readText(file))
          )
          print(result)
          if (!result.success) process.exit(1)
        })
      )

      .command(
        'yaml-to-json [file]',
        'Convert a YAML topic library to JSON - file path or stdin',
        {
          output: {
            alias: 'o',
            type: 'string',
            describe: 'Write the converted topic library JSON to this path',
          },
          'topics-only': {
            type: 'boolean',
            default: false,
            describe: 'Print only the converted topics array',
          },
        },
        cmd(async ({ file, output, 'topics-only': topicsOnly }) => {
          const { parseYamlTopicLibrary } = await loadYaml()
          const { validateTopicLibrary } = await loadTopicUtils()
          const topics = parseYamlTopicLibrary(await readText(file))
          const validation = validateTopicLibrary(topics)
          const result = {
            topics: validation.topics,
            valid: validation.valid,
            errors: validation.errors,
          }
          if (output) {
            if (!validation.valid) {
              print(result)
              process.exit(1)
            }
            const outputPath = resolve(output)
            await writeText(outputPath, JSON.stringify({ topics: validation.topics }, null, 2))
            result.outputPath = printRelativePath(outputPath)
          }
          print(topicsOnly ? validation.topics : result)
          if (!validation.valid) process.exit(1)
        })
      )

      .command(
        'json-to-yaml <file> [output]',
        'Convert topic JSON to topic-library YAML',
        {},
        cmd(async ({ file, output }) => {
          const { topicLibraryToYamlText } = await loadYaml()
          const input = parseJson(await readText(file))
          const yamlText = topicLibraryToYamlText(input)
          const outputPath = resolve(output ?? inferYamlPath(file, 'topic-library'))
          await writeText(outputPath, yamlText)
          print({ success: true, outputPath: printRelativePath(outputPath) })
        })
      )

      .command(
        'publish-yaml [file]',
        'Convert YAML topic library and publish to Firestore - file path or stdin',
        {
          'include-topics': {
            type: 'boolean',
            default: false,
            describe: 'Include the converted topics in the output',
          },
          json: {
            type: 'string',
            describe: 'Write the converted topic library JSON to this path before publishing',
          },
          'write-json': {
            type: 'boolean',
            default: false,
            describe:
              'Write converted JSON to the inferred matching JSON Files path before publishing',
          },
        },
        cmd(async ({ file, 'include-topics': includeTopics, json, 'write-json': writeJson }) => {
          const { parseYamlTopicLibrary } = await loadYaml()
          const { validateTopicLibrary } = await loadTopicUtils()
          const topics = parseYamlTopicLibrary(await readText(file))
          const validation = validateTopicLibrary(topics)
          if (!validation.valid) {
            print({ success: false, errors: validation.errors })
            process.exit(1)
          }

          let outputPath = null
          if (json || writeJson) {
            outputPath = resolve(json ?? inferJsonPath(file, 'topic-library'))
            await writeText(outputPath, JSON.stringify({ topics: validation.topics }, null, 2))
          }

          const { upsertTopicLibrary } = await loadTopics()
          const result = await upsertTopicLibrary(validation.topics)
          if (includeTopics && result.success) result.topics = validation.topics
          if (outputPath) result.outputPath = printRelativePath(outputPath)
          print(result)
          if (!result.success) process.exit(1)
        })
      )

      .command(
        'delete <id>',
        'Permanently delete a topic from the library',
        {},
        cmd(async ({ id }) => {
          const { deleteTopic } = await loadTopics()
          print(await deleteTopic(id))
        })
      )

      .demandCommand(
        1,
        'Specify a subcommand: list | get | upsert | upsert-library | yaml-to-json | json-to-yaml | publish-yaml | delete'
      )
      .help()
  )

  // ─── FEEDBACK ──────────────────────────────────────────────────────────────

  .command(
    'feedback',
    'Read, write, and clear platform and lesson feedback from Firestore',
    (yargs) =>
      yargs

        .command(
          'platform',
          'List platform feedback',
          {
            'lesson-id': {
              type: 'string',
              describe: 'Only include platform feedback linked to this lesson ID',
            },
            'task-id': { type: 'string', describe: 'Only include feedback linked to this task ID' },
            scope: {
              type: 'string',
              choices: ['lesson', 'task'],
              describe: 'Filter by scope: "lesson" (no task) or "task" (task-specific)',
            },
            'include-archived': {
              type: 'boolean',
              default: false,
              describe: 'Include archived feedback items',
            },
          },
          cmd(
            async ({
              'lesson-id': lessonId,
              'task-id': taskId,
              scope,
              'include-archived': includeArchived,
            }) => {
              const { listPlatformFeedback } = await loadFeedback()
              print(await listPlatformFeedback({ lessonId, taskId, scope, includeArchived }))
            }
          )
        )

        .command(
          'lesson <lessonId>',
          'List all feedback saved under one lesson',
          {
            'task-id': { type: 'string', describe: 'Only include feedback linked to this task ID' },
            scope: {
              type: 'string',
              choices: ['lesson', 'task'],
              describe: 'Filter by scope: "lesson" (no task) or "task" (task-specific)',
            },
            'include-archived': {
              type: 'boolean',
              default: false,
              describe: 'Include archived feedback items',
            },
          },
          cmd(
            async ({ lessonId, 'task-id': taskId, scope, 'include-archived': includeArchived }) => {
              const { listLessonFeedback } = await loadFeedback()
              print(await listLessonFeedback(lessonId, { taskId, scope, includeArchived }))
            }
          )
        )

        .command(
          'all [lessonId]',
          'List platform and lesson feedback together',
          {
            'task-id': { type: 'string', describe: 'Only include feedback linked to this task ID' },
            scope: {
              type: 'string',
              choices: ['lesson', 'task'],
              describe: 'Filter by scope: "lesson" (no task) or "task" (task-specific)',
            },
            'include-archived': {
              type: 'boolean',
              default: false,
              describe: 'Include archived feedback items',
            },
          },
          cmd(
            async ({ lessonId, 'task-id': taskId, scope, 'include-archived': includeArchived }) => {
              const { listAllFeedback } = await loadFeedback()
              print(await listAllFeedback({ lessonId, taskId, scope, includeArchived }))
            }
          )
        )

        .command(
          'add-lesson <lessonId>',
          'Add a feedback item to a lesson',
          {
            text: { type: 'string', demandOption: true, describe: 'Feedback text' },
            email: { type: 'string', default: '', describe: 'Teacher email address' },
            'lesson-title': { type: 'string', describe: 'Lesson title (informational)' },
            'task-id': { type: 'string', describe: 'Task ID (makes this task-scoped feedback)' },
            'task-title': { type: 'string', describe: 'Task title (informational)' },
          },
          cmd(
            async ({
              lessonId,
              text,
              email,
              'lesson-title': lessonTitle,
              'task-id': taskId,
              'task-title': taskTitle,
            }) => {
              const { addLessonFeedback } = await loadFeedback()
              print(
                await addLessonFeedback(lessonId, {
                  text,
                  teacherEmail: email,
                  lessonTitle,
                  taskId,
                  taskTitle,
                })
              )
            }
          )
        )

        .command(
          'add-platform',
          'Add a platform feedback item',
          {
            text: { type: 'string', demandOption: true, describe: 'Feedback text' },
            email: { type: 'string', default: '', describe: 'Teacher email address' },
            'lesson-id': { type: 'string', describe: 'Lesson context (optional)' },
            'lesson-title': { type: 'string', describe: 'Lesson title (informational)' },
            'task-id': { type: 'string', describe: 'Task context (optional)' },
            'task-title': { type: 'string', describe: 'Task title (informational)' },
          },
          cmd(
            async ({
              text,
              email,
              'lesson-id': lessonId,
              'lesson-title': lessonTitle,
              'task-id': taskId,
              'task-title': taskTitle,
            }) => {
              const { addPlatformFeedback } = await loadFeedback()
              print(
                await addPlatformFeedback({
                  text,
                  teacherEmail: email,
                  lessonId,
                  lessonTitle,
                  taskId,
                  taskTitle,
                })
              )
            }
          )
        )

        .command(
          'archive-lesson <lessonId> <id>',
          'Archive a single feedback item from a lesson',
          {},
          cmd(async ({ lessonId, id }) => {
            const { archiveLessonFeedbackItem } = await loadFeedback()
            print(await archiveLessonFeedbackItem(lessonId, id))
          })
        )

        .command(
          'archive-platform <id>',
          'Archive a single platform feedback item',
          {},
          cmd(async ({ id }) => {
            const { archivePlatformFeedbackItem } = await loadFeedback()
            print(await archivePlatformFeedbackItem(id))
          })
        )

        .command(
          'clear-lesson <lessonId>',
          'Archive all feedback items from a lesson (supports filters)',
          {
            'task-id': { type: 'string', describe: 'Only archive feedback linked to this task ID' },
            scope: {
              type: 'string',
              choices: ['lesson', 'task'],
              describe: 'Filter by scope before archiving',
            },
          },
          cmd(async ({ lessonId, 'task-id': taskId, scope }) => {
            const { clearLessonFeedback } = await loadFeedback()
            print(await clearLessonFeedback(lessonId, { taskId, scope }))
          })
        )

        .command(
          'clear-platform',
          'Archive all platform feedback items (supports filters)',
          {
            'lesson-id': {
              type: 'string',
              describe: 'Only archive platform feedback linked to this lesson ID',
            },
            'task-id': { type: 'string', describe: 'Only archive feedback linked to this task ID' },
            scope: {
              type: 'string',
              choices: ['lesson', 'task'],
              describe: 'Filter by scope before archiving',
            },
          },
          cmd(async ({ 'lesson-id': lessonId, 'task-id': taskId, scope }) => {
            const { clearPlatformFeedback } = await loadFeedback()
            print(await clearPlatformFeedback({ lessonId, taskId, scope }))
          })
        )

        .demandCommand(
          1,
          'Specify a subcommand: platform | lesson | all | add-lesson | add-platform | archive-lesson | archive-platform | clear-lesson | clear-platform'
        )
        .help()
  )

  // ─── ASSETS ─────────────────────────────────────────────────────────────────

  .command('assets', 'Manage lesson asset files in Firebase Storage', (yargs) =>
    yargs

      .command(
        'list <lessonId>',
        'List assets for a lesson',
        {},
        cmd(async ({ lessonId }) => {
          const { listLessonAssets } = await loadAssets()
          print(await listLessonAssets(lessonId))
        })
      )

      .command(
        'upload <lessonId> <filepath>',
        'Upload a local file as a lesson asset',
        {
          filename: {
            type: 'string',
            describe: "Storage filename (defaults to the file's basename)",
          },
          'mime-type': {
            type: 'string',
            describe: 'MIME type (auto-detected from file extension if omitted)',
          },
        },
        cmd(async ({ lessonId, filepath, filename, 'mime-type': mimeType }) => {
          const resolvedFilename = filename ?? basename(filepath)
          const resolvedMimeType =
            mimeType ?? MIME_MAP[extname(filepath).toLowerCase()] ?? 'application/octet-stream'
          const buffer = await readFile(filepath)
          const { uploadLessonAsset } = await loadAssets()
          print(
            await uploadLessonAsset(
              lessonId,
              resolvedFilename,
              buffer.toString('base64'),
              resolvedMimeType
            )
          )
        })
      )

      .command(
        'delete <lessonId> <filename>',
        'Delete a lesson asset from Firebase Storage',
        {},
        cmd(async ({ lessonId, filename }) => {
          const { deleteLessonAsset } = await loadAssets()
          print(await deleteLessonAsset(lessonId, filename))
        })
      )

      .command(
        'list-type <type>',
        'List shared assets and Scratch defaults for a lesson type',
        {},
        cmd(async ({ type }) => {
          const { listTypeAssets } = await loadTypeAssets()
          print(await listTypeAssets(type))
        })
      )

      .command(
        'upload-type <type> <filepath>',
        'Upload a local file as a shared asset for a lesson type',
        {
          filename: {
            type: 'string',
            describe: "Storage filename (defaults to the file's basename)",
          },
          'mime-type': {
            type: 'string',
            describe: 'MIME type (auto-detected from file extension if omitted)',
          },
        },
        cmd(async ({ type, filepath, filename, 'mime-type': mimeType }) => {
          const resolvedFilename = filename ?? basename(filepath)
          const resolvedMimeType =
            mimeType ?? MIME_MAP[extname(filepath).toLowerCase()] ?? 'application/octet-stream'
          const buffer = await readFile(filepath)
          const { uploadTypeAsset } = await loadTypeAssets()
          print(
            await uploadTypeAsset(
              type,
              resolvedFilename,
              buffer.toString('base64'),
              resolvedMimeType
            )
          )
        })
      )

      .command(
        'set-default-sprites <type> [file]',
        'Replace the WHOLE default Scratch sprite list (omitted presets are deleted; fetch it with list-type first) — file path or stdin (JSON or YAML)',
        {},
        cmd(async ({ type, file }) => {
          const { setDefaultSprites } = await loadTypeAssets()
          print(await setDefaultSprites(type, parseJsonOrYaml(file, await readText(file))))
        })
      )

      .command(
        'upload-backdrop <type> <filepath>',
        'Upload a local image and add it as a default Scratch backdrop in one step',
        {
          id: { type: 'string', describe: 'Backdrop id (auto-generated if omitted)' },
          name: {
            type: 'string',
            describe: 'Backdrop display name (defaults to the generated id)',
          },
          colour: {
            type: 'string',
            describe:
              'Fallback solid colour shown before the image loads (hex, defaults to #ffffff)',
          },
          filename: {
            type: 'string',
            describe: "Storage filename (defaults to the file's basename)",
          },
          'mime-type': {
            type: 'string',
            describe: 'MIME type (auto-detected from file extension if omitted)',
          },
        },
        cmd(async ({ type, filepath, id, name, colour, filename, 'mime-type': mimeType }) => {
          const resolvedFilename = filename ?? basename(filepath)
          const resolvedMimeType =
            mimeType ?? MIME_MAP[extname(filepath).toLowerCase()] ?? 'application/octet-stream'
          const buffer = await readFile(filepath)
          const { uploadDefaultBackdrop } = await loadTypeAssets()
          print(
            await uploadDefaultBackdrop(
              type,
              resolvedFilename,
              buffer.toString('base64'),
              resolvedMimeType,
              { id, name, colour }
            )
          )
        })
      )

      .command(
        'set-default-sounds <type> [file]',
        'Replace the WHOLE default Scratch sound-file list ({ id, name, audio }; omitted sounds are deleted) — file path or stdin (JSON or YAML)',
        {},
        cmd(async ({ type, file }) => {
          const { setDefaultSounds } = await loadTypeAssets()
          print(await setDefaultSounds(type, parseJsonOrYaml(file, await readText(file))))
        })
      )

      .command(
        'upload-sound <type> <filepath>',
        'Upload a local audio file and add it as a default Scratch sound in one step',
        {
          id: { type: 'string', describe: 'Sound id (auto-generated if omitted)' },
          name: {
            type: 'string',
            describe: "Sound display name (defaults to the file's name without extension)",
          },
          filename: {
            type: 'string',
            describe: "Storage filename (defaults to the file's basename)",
          },
          'mime-type': {
            type: 'string',
            describe: 'MIME type (auto-detected from file extension if omitted)',
          },
        },
        cmd(async ({ type, filepath, id, name, filename, 'mime-type': mimeType }) => {
          const resolvedFilename = filename ?? basename(filepath)
          const resolvedMimeType =
            mimeType ?? MIME_MAP[extname(filepath).toLowerCase()] ?? 'application/octet-stream'
          const buffer = await readFile(filepath)
          const { uploadDefaultSound } = await loadTypeAssets()
          print(
            await uploadDefaultSound(
              type,
              resolvedFilename,
              buffer.toString('base64'),
              resolvedMimeType,
              { id, name }
            )
          )
        })
      )

      .demandCommand(
        1,
        'Specify a subcommand: list | upload | delete | list-type | upload-type | set-default-sprites | upload-backdrop | set-default-sounds | upload-sound'
      )
      .help()
  )

  // --- SCRATCH --------------------------------------------------------------

  .command('scratch', 'Scratch tools that need no Firebase (except --lesson)', (yargs) =>
    yargs
      .command(
        'render [file]',
        'Draw a Scratch script as the app shows it and save it as SVG, with a stable id on each block (needs the repo dev dependencies and Playwright Chromium)',
        {
          lesson: {
            type: 'string',
            describe: 'Fetch this lesson id from Firestore instead of a file',
          },
          task: {
            type: 'string',
            describe:
              'Task index (0-based, as tasks get) or task id. Default: first task with blocks',
          },
          field: {
            type: 'string',
            describe:
              'complete | starter | stage:<n> | stack:<prebuiltStack id>. Default: complete, else starter',
          },
          sprite: {
            type: 'string',
            describe: 'Sprite id or name, or "stage". Default: first sprite with blocks',
          },
          out: { type: 'string', describe: 'SVG path. A .json block map is written beside it' },
          'embed-font': {
            type: 'boolean',
            default: true,
            describe: 'Embed Quicksand in the SVG (needs internet). --no-embed-font to skip',
          },
        },
        cmd(
          async ({ file, lesson: lessonId, task, field, sprite, out, 'embed-font': embedFont }) => {
            if (!file && !lessonId)
              throw new Error('Pass a lesson or blocks file, or --lesson <id>')
            const data = lessonId
              ? await (await loadLessons()).getLesson(lessonId)
              : await readScratchSource(file)
            const { buildRenderJob } = await loadScratchRenderInput()
            const job = buildRenderJob({ data, task, field, sprite })
            const { renderScratchSvg } = await loadScratchRender()
            const result = await renderScratchSvg(job, { embedFont })
            const svgPath = resolve(
              out ??
                `${job.source.taskId ?? 'blocks'}-${job.source.spriteId}.svg`.replace(
                  /[^\w.-]+/g,
                  '-'
                )
            )
            const mapPath = svgPath.replace(/\.svg$/i, '') + '.json'
            const map = {
              source: { lessonId: lessonId ?? data?.id ?? null, ...job.source },
              width: result.width,
              height: result.height,
              blocks: result.blocks,
              warnings: result.warnings,
            }
            await writeText(svgPath, result.svg)
            await writeText(mapPath, JSON.stringify(map, null, 2) + '\n')
            print({
              svg: printRelativePath(svgPath),
              map: printRelativePath(mapPath),
              width: result.width,
              height: result.height,
              blocks: result.blocks.length,
              warnings: result.warnings,
            })
          }
        )
      )
      .demandCommand(1, 'Specify a subcommand: render')
      .help()
  )

  // --- LEVELS ---------------------------------------------------------------

  .command('levels', 'Manage reusable lesson level records', (yargs) =>
    yargs

      .command(
        'list',
        'List reusable levels',
        {
          'scope-type': {
            type: 'string',
            choices: ['course', 'module', 'collection', 'type'],
            describe: 'Filter by scope type',
          },
          'scope-id': { type: 'string', describe: 'Filter by scope id' },
        },
        cmd(async ({ 'scope-type': scopeType, 'scope-id': scopeId }) => {
          const { listLevels } = await loadLevels()
          print(await listLevels({ scopeType, scopeId }))
        })
      )

      .command(
        'upsert',
        'Create or update a reusable level',
        {
          id: { type: 'string', describe: 'Level id; defaults to a slug from title and scope' },
          title: { type: 'string', demandOption: true, describe: 'Display title' },
          description: { type: 'string', default: '', describe: 'Description' },
          order: { type: 'number', default: 0, describe: 'Sort order' },
          color: { type: 'string', default: '#7c3aed', describe: 'Badge colour' },
          icon: { type: 'string', default: 'star', describe: 'Icon key' },
          'scope-type': {
            type: 'string',
            choices: ['course', 'module', 'collection', 'type'],
            default: 'type',
            describe: 'Scope type',
          },
          'scope-id': { type: 'string', demandOption: true, describe: 'Scope id' },
        },
        cmd(
          async ({
            id,
            title,
            description,
            order,
            color,
            icon,
            'scope-type': scopeType,
            'scope-id': scopeId,
          }) => {
            const { upsertLevel } = await loadLevels()
            print(
              await upsertLevel({ id, title, description, order, color, icon, scopeType, scopeId })
            )
          }
        )
      )

      .command(
        'delete <id>',
        'Delete a reusable level record',
        {},
        cmd(async ({ id }) => {
          const { deleteLevel } = await loadLevels()
          print(await deleteLevel(id))
        })
      )

      .demandCommand(1, 'Specify a subcommand: list | upsert | delete')
      .help()
  )
  // --- SESSIONS -------------------------------------------------------------

  .command('sessions', 'Read what ended live sessions left behind', (yargs) =>
    yargs
      .command(
        'share-links [lessonId]',
        'Share links made for every student at End Session (no names; a stable studentKey per child)',
        {
          session: { type: 'string', describe: "Only this session (the report's sessionId)" },
          since: { type: 'string', describe: 'Sessions started on or after this date, any lesson' },
        },
        cmd(async ({ lessonId, session, since }) => {
          const { getSessionShareLinks } = await loadLessons()
          print(await getSessionShareLinks({ lessonId, session, since }))
        })
      )
      .demandCommand(1, 'Specify a subcommand: share-links')
      .help()
  )
  // --- CLASSES --------------------------------------------------------------

  .command('classes', 'Manage admin-only durable class records used for lesson forks', (yargs) =>
    yargs

      .command(
        'list',
        'List classes',
        {
          'include-archived': {
            type: 'boolean',
            default: false,
            describe: 'Include archived class records',
          },
        },
        cmd(async ({ 'include-archived': includeArchived }) => {
          const { listClasses } = await loadClasses()
          print(await listClasses({ includeArchived }))
        })
      )

      .command(
        'upsert',
        'Create or update a class record',
        {
          id: { type: 'string', demandOption: true, describe: 'Class id used in fork lesson ids' },
          name: { type: 'string', demandOption: true, describe: 'Class display name' },
        },
        cmd(async ({ id, name }) => {
          const { upsertClass } = await loadClasses()
          print(await upsertClass({ id, name, archived: false }))
        })
      )

      .command(
        'archive <id>',
        'Archive a class record',
        {},
        cmd(async ({ id }) => {
          const { archiveClass } = await loadClasses()
          print(await archiveClass(id))
        })
      )

      .demandCommand(1, 'Specify a subcommand: list | upsert | archive')
      .help()
  )
  .demandCommand(
    1,
    'Specify a command: lessons | tasks | topics | feedback | assets | scratch | levels | classes'
  )
  .help()
  .parseAsync()
