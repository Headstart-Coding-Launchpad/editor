// Roblox lessons: the child works in Roblox Studio, with the steps on the website or in the
// LaunchPad panel (a Studio plugin); one class can mix the two. The web app does the lesson logic:
// `buildPanelLesson` turns a lesson into the small, plain-text copy the panel shows. It never holds
// an answer, a quiz option's feedback or a picture. Authoring: docs/authoring/roblox.md. Pure and
// Node-safe. (Module definitions must not import this file: it reads them through
// composedLesson.js.)
import { getActivityId } from '../../activities/resolve.js'
import { listAwardableBadges } from '../../badges/badgeDisplay.js'
import { CLASS_WALL_TITLE } from '../../badges/badgeSummary.js'
import { getModuleDefinition } from '../../modules/definitions.js'
import {
  buildRobloxChecks,
  checkedSteps,
  starterThings,
  validateChecksOnStarter,
  validateRobloxChecks,
} from '../../modules/roblox/checks.js'
import { getTaskModuleType, isCodeTask, lessonTypeLabel } from '../composedLesson.js'
import { quizHasPictureOptions } from '../quizPictureOptions.js'
import { BADGE_SUMMARY_INFORMATION_TYPE, filterTasksByMode, flattenTasks } from '../taskUtils.js'
import { isPlainObject } from '../textUtils.js'
import { MIN_PANEL_VERSION } from './classCode.js'
import { plainLine } from './plainLine.js'
import { slideBlocks } from './slide.js'
import { buildPanelStarter, validateStudio } from './starter.js'

// The most the panel's copy of a lesson may take, as a JSON string.
export const PANEL_LESSON_MAX = 100_000

const FENCE = /^[ \t]*(`{3,})[^\n]*\n([\s\S]*?)^[ \t]*\1[ \t]*$/gm

function isStudioTask(lesson, task) {
  if (!isCodeTask(task) || getActivityId(task)) return false
  return !!getModuleDefinition(getTaskModuleType(lesson, task))?.capabilities.studioPanel
}

export function isRobloxLesson(lesson) {
  return flattenTasks(lesson?.tasks ?? []).some((task) => isStudioTask(lesson, task))
}

// A question's words and its fenced code, apart: the panel shows the code in its own box.
function questionParts(task) {
  const blocks = []
  const words = String(task.explainer ?? '').replace(FENCE, (_, _ticks, code) => {
    blocks.push(code.trimEnd())
    return ''
  })
  const code = blocks.join('\n\n')
  return { question: plainLine(words) || String(task.title ?? ''), ...(code ? { code } : {}) }
}

// A task's words with their bold, code and bullets, for a panel from 1.2 on. The plain fields beside
// them are what 1.1 reads.
function richWords(task) {
  const { blocks } = slideBlocks(task.explainer, { alt: true })
  return blocks.length ? { blocks } : {}
}

// The starter's things in one list, for the checks that compare with it.
const starterOf = ({ studio }) =>
  starterThings(buildPanelStarter(studio?.starter), studio?.folder ?? null)

// What "Check my work" looks for, for a panel from 1.3 on (an older one says I've done it), and the
// steps a pass ticks.
function panelChecks(lesson, task) {
  const checks = buildRobloxChecks(task, starterOf(lesson))
  const checked = checkedSteps(task)
  if (!checks.length) return {}
  return { checks, ...(checked.length ? { checkedSteps: checked } : {}) }
}

const filled = (value) => typeof value === 'string' && value.trim() !== ''

// A Roblox task's steps as the panel shows them; the web card (StepsCard) draws the same thing.
export function buildPanelSteps(task) {
  const steps = (Array.isArray(task?.steps) ? task.steps : []).map((step) => ({
    text: plainLine(step?.text),
    ...(filled(step?.code) ? { code: step.code.trimEnd() } : {}),
  }))
  const explainer = plainLine(task?.explainer)
  const stuck = (Array.isArray(task?.stuck) ? task.stuck : []).filter(filled).map(plainLine)
  return {
    ...(explainer ? { explainer } : {}),
    steps,
    ...(filled(task?.checkIt) ? { checkIt: plainLine(task.checkIt) } : {}),
    ...(stuck.length ? { stuck } : {}),
  }
}

// The quizzes the panel can show, by activity id. Anything else is "watch your tutor's screen".
const QUIZ_SCREENS = { quiz_multiple_choice: 'choice', quiz_short_answer: 'answer' }
const quizScreen = (task) =>
  quizHasPictureOptions(task) ? null : (QUIZ_SCREENS[getActivityId(task)] ?? null)

// A text slide's words for the panel, or null when there are none. The first `hero` blocks are a
// recap's purple side.
function panelSlide(task) {
  const left = slideBlocks(task.informationType === 'recap' ? task.leftContent : '')
  const right = slideBlocks(task.explainer)
  const blocks = [...left.blocks, ...right.blocks]
  if (!blocks.length) return null
  const pictures = left.pictures || right.pictures
  const hero = left.blocks.length
  return { blocks, ...(hero ? { hero } : {}), ...(pictures ? { pictures } : {}) }
}

// The slides made from something else than their own words.
const SLIDE_SCREENS = { introduction: 'intro', [BADGE_SUMMARY_INFORMATION_TYPE]: 'moments' }

// What the panel shows for a task: 'studio' (steps), 'choice', 'answer', 'slide', 'intro' (the
// lesson's introduction), 'moments' (the class's badges) or 'watch'.
export function panelScreen(lesson, task) {
  if (isStudioTask(lesson, task)) return 'studio'
  if (task?.taskType !== 'information') return quizScreen(task) ?? 'watch'
  return SLIDE_SCREENS[task.informationType] ?? (panelSlide(task) ? 'slide' : 'watch')
}

// How far a panel child is on a Roblox task, from the ticks they keep in sessions/…/panelSteps.
export function panelProgress(student, task) {
  const saved = student?.panelSteps?.[task?.id]
  const ticks = (task?.steps ?? []).map((_, index) => saved?.ticks?.[index] === true)
  return { ticks, ticked: ticks.filter(Boolean).length, saysDone: !!saved?.doneAt }
}

function buildScreen(lesson, task) {
  const screen = panelScreen(lesson, task)
  if (screen === 'studio') {
    return { screen, ...buildPanelSteps(task), ...richWords(task), ...panelChecks(lesson, task) }
  }
  if (screen === 'watch') return { screen }
  if (screen === 'slide') return { screen, ...panelSlide(task) }
  if (screen === 'intro') {
    return {
      screen,
      heading: lesson.title ?? task.title ?? 'Lesson',
      meta: [lesson.level, lessonTypeLabel(lesson)].filter(Boolean).map(String),
      ...(lesson.description ? { description: lesson.description } : {}),
    }
  }
  if (screen === 'moments') {
    return { screen, heading: task.title?.trim() || CLASS_WALL_TITLE, ...richWords(task) }
  }
  // A broken options list is the quiz validator's to report, not a crash here.
  const options = (Array.isArray(task.options) ? task.options : [])
    .filter(isPlainObject)
    .map(({ id, text }) => ({ id, text: plainLine(text) }))
  const question = { ...questionParts(task), ...richWords(task) }
  return { screen, ...question, ...(screen === 'choice' ? { options } : {}) }
}

// The panel's copy of the lesson, for a live class (solo-only tasks are left out). A quiz in a
// group is counted in its group ("Recap 1 of 2"), everything else in the lesson ("Task 3 of 8").
export function buildPanelLesson(lesson) {
  const items = filterTasksByMode(lesson?.tasks ?? [], 'live')
  const all = flattenTasks(items)
  const label = (task) => {
    const group = items.find((item) => item.type === 'group' && item.subtasks?.includes(task))
    if (!group?.title || !quizScreen(task)) return `Task ${all.indexOf(task) + 1} of ${all.length}`
    return `${group.title} ${group.subtasks.indexOf(task) + 1} of ${group.subtasks.length}`
  }
  return {
    id: lesson?.id ?? null,
    title: lesson?.title ?? '',
    minPanelVersion: MIN_PANEL_VERSION,
    studio: lesson?.studio
      ? { folder: lesson.studio.folder, starter: buildPanelStarter(lesson.studio.starter) }
      : null,
    tasks: all.map((task) => ({
      id: task.id,
      title: task.title ?? '',
      label: label(task),
      ...buildScreen(lesson, task),
    })),
    // How each badge looks, in the picker's order. An Admin badge travels on its own award.
    badges: listAwardableBadges().map(({ id, emoji, title, blurb }) => ({
      id,
      emoji,
      title,
      blurb,
    })),
  }
}

// Lesson-level rules, after each task's own (src/modules/roblox/definition.js). Drafts skip them.
export function validateRobloxLesson(lesson, flat, errors, warnings) {
  if (lesson.draft === true) return
  if (!isRobloxLesson(lesson)) {
    if (lesson.studio != null) {
      warnings.push('The lesson has studio but no Roblox tasks — it is ignored')
    }
    return
  }
  const errorsBefore = errors.length
  if (lesson.studio != null) validateStudio(lesson.studio, errors)
  const starter = errors.length > errorsBefore ? null : starterOf(lesson)
  flat.forEach((task, index) => {
    const n = index + 1
    if (task?.taskType === 'information') return
    if (isStudioTask(lesson, task)) {
      if (starter && validateRobloxChecks(task, n, [], [])) {
        validateChecksOnStarter(task, n, starter, errors, warnings)
      }
      return
    }
    if (!quizScreen(task)) {
      warnings.push(
        `Task ${n} works on the website only — in the Studio panel the child is told to watch the tutor's screen (the panel shows Roblox tasks, and multiple-choice or short-answer quizzes without picture options)`
      )
    } else if (/!\[[^\]]*\]\(/.test(task.explainer ?? '')) {
      warnings.push(
        `Task ${n} question has a picture, which the Studio panel cannot show — its alt text is shown instead`
      )
    }
  })
  if (errors.length > errorsBefore) return
  const size = JSON.stringify(buildPanelLesson(lesson)).length
  if (size > PANEL_LESSON_MAX) {
    errors.push(
      `The lesson is too big for the Studio panel (${size} characters, the most is ${PANEL_LESSON_MAX}) — shorten the starter scripts or the slides`
    )
  }
}
