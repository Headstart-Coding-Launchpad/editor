// Node-safe half of the Roblox Studio module (see ../defineModule.js). UI lives in index.js.
//
// The child works in Roblox Studio, so this module has no editor, Run or sandbox (a `check` is
// judged by the panel in Studio, ./checks.js): the
// website shows the steps (StepsCard), as the LaunchPad panel in Studio does, and the work slot
// is always an empty string. The panel's copy of the lesson and the lesson-level rules are in
// src/shared/roblox/. Authoring: docs/authoring/roblox.md.
import { defineModule } from '../defineModule.js'
import { never, noUpdates } from '../moduleAuthoring.js'
import {
  codeCheckContext,
  codeResetTarget,
  codeStringWire,
  codeWorkSlot,
  recordStorage,
} from '../moduleContract.js'
import { codeStagesField } from '../../shared/taskFields.js'
import { validateRobloxChecks } from './checks.js'
import { isHttpsUrl } from '../../shared/quizPictureOptions.js'

const MAX_STEPS = 6
const MAX_EXPLAINER = 140
const STEP_FIELDS = ['text', 'code', 'image']
// Planned for the next step of the Roblox work: allowed, but nothing reads them yet.
const LATER_FIELDS = ['target', 'complete', 'copyCode', 'copyAfter', 'starterCode', 'codeStages']
const NOT_USED = 'Not used in Roblox tasks yet.'

const isFilled = (value) => typeof value === 'string' && value.trim() !== ''
const noWork = () => ''

function validateStep(step, where, errors, warnings) {
  if (!isFilled(step?.text)) {
    errors.push(`${where} has no text (each step is { text, code?, image? })`)
    return
  }
  if (step.code != null && !isFilled(step.code)) errors.push(`${where} code must be text`)
  if (step.image != null && !isHttpsUrl(step.image)) {
    errors.push(`${where} image must be an https URL (lessons assets upload gives one)`)
  }
  const unused = Object.keys(step).filter((key) => !STEP_FIELDS.includes(key))
  if (unused.length) {
    warnings.push(
      `${where} has ${unused.join(', ')}, which Roblox tasks do not use yet — it is ignored`
    )
  }
}

function validateTask(task, { n, errors, warnings }) {
  const steps = Array.isArray(task.steps) ? task.steps : []
  if (steps.length === 0) errors.push(`Task ${n} is a Roblox task but has no steps`)
  if (steps.length > MAX_STEPS) {
    errors.push(`Task ${n} has more than ${MAX_STEPS} steps — split it into two tasks`)
  }
  steps.forEach((step, i) => validateStep(step, `Task ${n} step ${i + 1}`, errors, warnings))
  if (task.checkIt != null && !isFilled(task.checkIt)) {
    errors.push(`Task ${n} checkIt must be text (what the child sees when it works)`)
  }
  if (task.stuck != null && !(Array.isArray(task.stuck) && task.stuck.every(isFilled))) {
    errors.push(`Task ${n} stuck must be a list of short texts`)
  }
  if (task.image != null && !isHttpsUrl(task.image)) {
    errors.push(`Task ${n} image must be an https URL (lessons assets upload gives one)`)
  }
  validateRobloxChecks(task, n, errors, warnings)
  const explainer = String(task.explainer ?? '').trim()
  if (explainer.includes('\n') || explainer.length > MAX_EXPLAINER) {
    warnings.push(
      `Task ${n} explainer is more than one line — the Studio panel shows it as one line above the steps`
    )
  }
  const later = LATER_FIELDS.filter((field) => task[field] != null)
  if (later.length) {
    warnings.push(
      `Task ${n} has ${later.join(', ')}, which Roblox tasks do not use yet — it is ignored`
    )
  }
}

function printTask(task, { esc }) {
  const field = (label, html) =>
    `<div class="field"><div class="field-label">${label}</div>${html}</div>`
  const steps = (task.steps ?? []).map((step) => {
    const code = step.code ? `<pre class="code-block">${esc(step.code)}</pre>` : ''
    return `<li>${esc(step.text ?? '')}${code}</li>`
  })
  const lines = (items) =>
    `<div class="field-value">${items.map((item) => esc(item)).join('<br>')}</div>`
  return [
    steps.length ? field('Steps in Roblox Studio', `<ol>${steps.join('')}</ol>`) : '',
    task.checkIt ? field('Check it', lines([task.checkIt])) : '',
    task.stuck?.length ? field('If stuck', lines(task.stuck)) : '',
  ].join('')
}

export default defineModule({
  type: 'roblox',

  meta: {
    label: 'Roblox Studio',
    order: 8,
    shortLabel: 'Roblox Studio',
    icon: '🧱',
    pickerHint: 'Steps to do in Studio',
    language: null,
    playground: false,
    teacherEditCopy: null,
  },

  capabilities: {
    studioPanel: true,
    noRunSignal: true,
    sideExplainer: false, // the explainer is one line above the steps
    modulePanes: false,
    teacherLiveReference: false,
    unifiedStages: false,
    teacherStageReveal: false,
    highlights: false,
    downloadCode: false,
    fixedExplainer: false,
    topicLibrary: false,
    stageReveal: 'offer',
    studentMirror: 'view',
    sandboxState: 'code',
    run: 'none',
  },

  getDisplayState: (_task, _stage, liveState) => liveState,

  // ── Authoring: lesson files hold the steps; the Builder shows them ─────────────
  makeCodeTaskFields: (task) => ({ steps: task.steps ?? [{ text: '' }] }),
  makeNewStage: () => ({ label: 'Starter', role: 'starter' }),
  initCompleteTab: null,
  initStageTab: null,
  defaultCheck: () => null,
  taskFields: [
    {
      name: 'steps',
      type: 'array',
      required: true,
      authored: true,
      description: `1 to ${MAX_STEPS} things to do in Studio, in order.`,
      itemFields: [
        { name: 'text', type: 'string', required: true, authored: true },
        {
          name: 'code',
          type: 'string',
          authored: true,
          description: 'Lua to type; line breaks and indentation are kept.',
        },
        {
          name: 'image',
          type: 'string',
          description: 'https URL, on the web card only: the Studio panel cannot show it.',
        },
      ],
    },
    {
      name: 'checkIt',
      type: 'string',
      authored: true,
      description: 'What the child sees when it works ("You zoom off the pad.").',
    },
    {
      name: 'stuck',
      type: 'array',
      authored: true,
      description: 'Short plain-text hints the child can open when stuck.',
    },
    {
      name: 'image',
      type: 'string',
      description: 'https URL, on the web card only: the Studio panel cannot show it.',
    },
    { name: 'complete', type: 'object', authored: true, description: NOT_USED },
    { name: 'carryCodeFrom', type: 'string', description: NOT_USED },
    { ...codeStagesField([]), description: NOT_USED },
  ],
  carryThroughField: 'carryCodeFrom',
  carryThroughLabel: 'Carry work from task',
  completeField: 'complete',
  getCarryThroughUpdates: noUpdates,
  getNewStarterUpdates: noUpdates,
  authoring: {
    defaultTypeFields: () => ({ steps: [{ text: '' }] }),
    missingStarter: never,
    copyStarterToComplete: noUpdates,
    printTask,
    sandboxStarterEditor: 'code',
    builderRun: 'none',
  },

  supportsInteractionMode: false,
  supportsIncorrectChecks: false,
  supportsTests: false,
  supportsVariableChecks: false,
  supportsDomChecks: false,

  stageLabels: { starterLabel: 'Steps', completeLabel: 'Complete' },
  explainerInlineCodeLanguages: [],
  explainerCodeBlockLanguages: [],

  // ── State: there is no work on the website ───────────────────────────────────────
  defaultState: '',
  initialState: noWork,
  serializeState: noWork,
  deserializeState: noWork,
  lifecycle: {
    resetTarget: codeResetTarget,
    hasComplete: never,
    teacherCompleteTab: never,
    sandboxStarter: noWork,
    composedSandboxFields: noUpdates,
    hasPersonalSandbox: never,
    playgroundTask: null,
  },
  storage: recordStorage({ workKey: 'code' }),
  wire: codeStringWire(),
  // The checks look at the child's place, which only the Studio panel can see: a child on the
  // website is never marked, nor logged as not having passed.
  checking: { trigger: 'run', buildContext: codeCheckContext, evaluateWithoutRun: () => null },
  workSlot: codeWorkSlot({ taskReset: false, teacherEdit: false }),

  validateTask,
  hasStarterContent: null,
  hasCheckValue: never,
})
