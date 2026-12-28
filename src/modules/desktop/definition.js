// Node-safe half of the Desktop module (see ../defineModule.js). UI lives in index.js.
import { defineModule } from '../defineModule.js'
import { codeStagesField } from '../../shared/taskFields.js'
import {
  anyCheckHasValue,
  validateStageStates,
  validateTaskChecks,
  warnCompleteDesktop,
} from '../moduleTaskValidation.js'
import { validateFilesystemChecks } from '../../shared/checkAuthoringValidation.js'
import {
  makeDefaultDesktop,
  normaliseDesktop,
  serializeDesktop,
  deserializeDesktop,
} from './desktopState.js'
import {
  jsonWire,
  recordStorage,
  stageForAction,
  personalSandboxWhenLessonHas,
} from '../moduleContract.js'
import { INPUT_CHECK_TYPES } from '../../shared/input/checks.js'
import { noUpdates } from '../moduleAuthoring.js'
import { printNothing } from '../printHelpers.js'

export default defineModule({
  type: 'desktop',
  meta: {
    label: 'Desktop',
    order: 6,
    shortLabel: 'Desktop',
    icon: '🖥️',
    pickerHint: 'Windowed desktop',
    language: null,
    playground: false,
  },
  capabilities: {
    // Never sets `runStatus` (the recording player's ending has no Run to wait for).
    noRunSignal: true,
    stageReveal: 'offer',
    teacherStageReveal: false,
    highlights: false,
    downloadCode: false,
    fixedExplainer: false,
    topicLibrary: true,
    studentMirror: 'view',
    sideExplainer: false,
    modulePanes: false,
    teacherLiveReference: false,
    unifiedStages: false,
    sandboxState: 'desktop',
    teacherFillHeight: true,
    // Nothing to run: the card says whether the desktop changed, not "No run yet" (HSC Audit 13).
    cardSummary: 'fs',
  },

  getDisplayState: (task, stage, liveState, tab) => {
    if (tab === 'complete') return task?.completeDesktop ?? makeDefaultDesktop(task?.availableApps)
    if (tab?.startsWith('stage_')) return stage?.desktop ?? makeDefaultDesktop(task?.availableApps)
    return liveState
  },

  // ── Authoring ────────────────────────────────────────────────────────────────
  makeCodeTaskFields: (task) => ({
    starterDesktop:
      task.starterDesktop ?? makeDefaultDesktop(task.availableApps ?? ['fileManager']),
    carryDesktopFrom: task.carryDesktopFrom ?? null,
    availableApps: task.availableApps ?? ['fileManager'],
  }),

  makeNewStage: (task, existing) => ({
    label: `Stage ${existing.length + 1}`,
    role: 'support',
    desktop: task.starterDesktop
      ? { ...task.starterDesktop }
      : makeDefaultDesktop(task.availableApps),
  }),

  initCompleteTab: null,
  initStageTab: null,

  defaultCheck: () => [{ type: 'fs_path', operator: 'exists', itemType: 'file', path: '' }],

  taskFields: [
    { name: 'starterDesktop', type: 'object', authored: true },
    { name: 'completeDesktop', type: 'object', authored: true },
    codeStagesField([{ name: 'desktop', type: 'object', required: true, authored: true }]),
    { name: 'siteGraph', type: 'object', authored: true, description: 'Simulated Browser pages.' },
    { name: 'availableApps', type: 'array', description: 'Default [fileManager].' },
    { name: 'startsInDir', type: 'string' },
    { name: 'carryDesktopFrom', type: 'string' },
  ],
  carryThroughField: 'carryDesktopFrom',
  completeField: 'completeDesktop',
  carryThroughLabel: 'Carry desktop from task',
  getCarryThroughUpdates: (sourceTask) => ({
    starterDesktop:
      sourceTask.completeDesktop ??
      sourceTask.starterDesktop ??
      makeDefaultDesktop(sourceTask.availableApps),
  }),
  getNewStarterUpdates: () => ({
    starterDesktop: makeDefaultDesktop(),
  }),

  // ── Feature flags ────────────────────────────────────────────────────────────
  supportsInteractionMode: false,
  supportsIncorrectChecks: true,
  supportsTests: false,
  supportsVariableChecks: false,
  supportsDomChecks: false,

  stageLabels: { starterLabel: 'Starter', completeLabel: 'Complete' },
  explainerInlineCodeLanguages: [],
  explainerCodeBlockLanguages: [],

  // ── State helpers ────────────────────────────────────────────────────────────
  defaultState: makeDefaultDesktop(),
  initialState: (task) =>
    normaliseDesktop(
      task.starterDesktop ?? makeDefaultDesktop(task.availableApps ?? ['fileManager'])
    ),
  serializeState: (state) => serializeDesktop(state),
  deserializeState: (raw) => deserializeDesktop(raw),

  // ── Contract v2 (see ../moduleContract.js) ───────────────────────────────────
  // ── Builder authoring hooks (see ../defineModule.js, "authoring") ─────────────
  authoring: {
    defaultTypeFields: (prevTask) => ({
      starterDesktop:
        prevTask?.completeDesktop ??
        prevTask?.starterDesktop ??
        makeDefaultDesktop(prevTask?.availableApps),
      carryDesktopFrom: prevTask?.id ?? null,
      availableApps: prevTask?.availableApps ?? ['fileManager'],
    }),
    missingStarter: (task) => !task.starterDesktop,
    missingStarterLabel: 'starter desktop',
    copyStarterToComplete: noUpdates,
    // Desktop tasks have never printed a module section; kept as-is.
    printTask: printNothing,
    // The Sandbox starter modal has always shown the starter-files editor for desktop lessons
    // (the fallback editor); kept as-is.
    sandboxStarterEditor: 'files',
    builderRun: 'preview',
  },

  lifecycle: {
    hasPersonalSandbox: personalSandboxWhenLessonHas('sandboxStarterDesktop'),
    resetTarget: (task, action, ctx = {}) => {
      const { stage } = stageForAction(task, action)
      if (action === 'complete') {
        return { desktop: task.completeDesktop ?? task.starterDesktop ?? ctx.desktop }
      }
      if (action === 'starter') return { desktop: task.starterDesktop ?? ctx.desktop }
      return { desktop: stage?.desktop ?? task.starterDesktop ?? ctx.desktop }
    },
    hasComplete: (task) => !!task?.completeDesktop,
    teacherCompleteTab: (task) => !!task?.completeDesktop,
    sandboxStarter: (lesson, task) => {
      if (lesson?.sandboxStarterDesktop != null) {
        try {
          return normaliseDesktop(JSON.parse(JSON.stringify(lesson.sandboxStarterDesktop)))
        } catch {}
      }
      const desktop =
        task?.starterDesktop ?? makeDefaultDesktop(task?.availableApps ?? ['fileManager'])
      try {
        return normaliseDesktop(JSON.parse(JSON.stringify(desktop)))
      } catch {
        return makeDefaultDesktop()
      }
    },
    composedSandboxFields: (firstTask) => ({
      sandboxStarterDesktop: firstTask?.starterDesktop ?? null,
    }),
  },
  storage: recordStorage({ workKey: 'desktop' }),
  wire: jsonWire(),
  // Generic work slot (useStudentCodeState): the desktop is re-checked on every change; fs
  // checks see the desktop's own tree. `interaction.input` is the in-memory input summary the
  // Desktop workspace records (src/shared/input/targetSummary.js) for the input_* checks.
  checking: {
    trigger: 'change',
    buildContext: (desktop, interaction) => ({
      fs: desktop.fs,
      desktop,
      ...interaction,
      input: interaction?.input ?? null,
    }),
  },
  // The Desktop records how the student works (gestures, shortcuts, Shift vs Caps Lock), so its
  // tasks can use the shared input_* checks.
  inheritsCheckTypes: INPUT_CHECK_TYPES,
  workSlot: {
    starterField: 'starterDesktop',
    sandboxField: 'sandboxStarterDesktop',
    stageField: 'desktop',
    empty: (task) => makeDefaultDesktop(task?.availableApps),
    normalise: normaliseDesktop,
  },

  // ── Validation (shared by the Builder and the CLI; see ../moduleTaskValidation.js) ──
  validateTask: (task, { n, errors, warnings }) => {
    validateStageStates(task, n, errors, { stateKey: 'desktop', stateLabel: 'desktop' })
    validateTaskChecks(task, (checks, kind) => validateFilesystemChecks(checks, n, errors, kind))
    warnCompleteDesktop(task, n, warnings)
  },
  hasStarterContent: null,
  hasCheckValue: anyCheckHasValue,
})
