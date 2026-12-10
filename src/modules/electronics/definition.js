// Node-safe half of the Electronics module (see ../defineModule.js). UI and the MicroPython
// runtime bridge live in index.js.
import { defineModule } from '../defineModule.js'
import { codeStagesField } from '../../shared/taskFields.js'
import {
  anyCheckHasValue,
  validateStageStates,
  validateTaskChecks,
  warnCompleteCircuit,
} from '../moduleTaskValidation.js'
import { validateElectronicsChecks } from '../../shared/checkAuthoringValidation.js'
import { getStarterStage } from '../../shared/taskStages.js'
import { isRunAttemptedCheck, normalizeChecks } from '../checks.js'
import {
  DEFAULT_AVAILABLE_COMPONENTS,
  DEFAULT_CIRCUIT,
  cloneCircuit,
  evaluateElectronicsCheck,
  getMicrocontrollerCode,
  parseCircuit,
  serializeCircuit,
} from './circuit.js'
import {
  codeStringWire,
  identityFromStored,
  identityStored,
  recordStorage,
  stageForAction,
  starterStageOf,
  personalSandboxWhenLessonHas,
} from '../moduleContract.js'
import { printElectronicsTask } from './print.js'

export default defineModule({
  type: 'electronics',
  meta: {
    teacherEditCopy: {
      action: 'Edit Code',
      consent:
        'Your teacher would like to edit your breadboard to help you. You will see their changes live.',
    },
    label: 'Electronics',
    order: 7,
    shortLabel: 'Electronics',
    icon: '⚡',
    pickerHint: 'Workspace',
    language: 'python',
    playground: true,
  },
  capabilities: {
    // Controls a tutor or a task's `highlight` field can pulse (src/shared/controlHighlight.js).
    // Run and Stop share one button, which carries data-highlight-target="run stop".
    highlightTargets: [
      { id: 'run', label: 'Run button' },
      { id: 'stop', label: 'Stop button' },
    ],
    stageReveal: 'offer',
    teacherStageReveal: true,
    // Tutor code highlights on the MicroPython tab, as on Python: the 'view' mirror's code editor
    // (TeacherLiveView) takes them, and the bar shows only while that tab is open.
    highlights: true,
    downloadCode: false,
    fixedExplainer: false,
    topicLibrary: true,
    studentMirror: 'view',
    cardSummary: 'output',
    focusPanes: [
      { id: 'breadboard', label: 'Breadboard' },
      { id: 'code', label: 'MicroPython' },
    ],
    teacherEditor: { surface: 'view', workspace: 'breadboard' },
    sideExplainer: true,
    modulePanes: true,
    teacherLiveReference: true,
    unifiedStages: true,
    sandboxState: 'code',
    teacherFillHeight: true,
    run: 'runtime',
    // Authors hint at MicroPython lines with `#> …` marker lines, stripped from every board's
    // Micro Controller code (src/shared/lineHints.js).
    lineHints: 'python',
  },
  // The MicroPython the tutor's mirror shows on its MicroPython tab (highlights, hint count): the
  // Micro Controller's code, or the task's starter code on a board without one, as
  // ElectronicsWorkspace shows it.
  mirrorCode: (displayState, task) => {
    const circuit = parseCircuit(displayState, DEFAULT_CIRCUIT)
    return circuit.components.some((component) => component.type === 'microcontroller')
      ? getMicrocontrollerCode(circuit)
      : (task?.microcontroller?.starterCode ?? '')
  },
  // MicroPython drives the circuit while it runs (onCodeUpdate), so the work changes mid-run.
  runResult: { errorLine: false, turtle: false, liveCode: true, stage: false },

  getDisplayState: (task, stage, liveState, tab) => {
    if (tab === 'complete')
      return serializeCircuit(task?.completeCircuit ?? task?.starterCircuit ?? DEFAULT_CIRCUIT)
    if (tab?.startsWith('stage_'))
      return serializeCircuit(stage?.circuit ?? task?.starterCircuit ?? DEFAULT_CIRCUIT)
    return liveState
  },

  makeCodeTaskFields: (task) => ({
    starterCircuit: cloneCircuit(task.starterCircuit ?? DEFAULT_CIRCUIT),
    availableComponents: task.availableComponents ?? [...DEFAULT_AVAILABLE_COMPONENTS],
    carryCircuitFrom: task.carryCircuitFrom ?? null,
    microcontroller: task.microcontroller ?? { enabled: false, boardType: null, starterCode: '' },
    codeStages: task.codeStages ?? [
      {
        label: 'Starter',
        role: 'starter',
        circuit: cloneCircuit(task.starterCircuit ?? DEFAULT_CIRCUIT),
      },
    ],
  }),

  makeNewStage: (task, existing) =>
    existing.length === 0
      ? {
          label: 'Starter',
          role: 'starter',
          circuit: cloneCircuit(task.starterCircuit ?? DEFAULT_CIRCUIT),
        }
      : {
          label: `Support ${existing.filter((stage) => stage.role === 'support').length + 1}`,
          role: 'support',
          code: '',
        },

  initCompleteTab: (task, { onUpdate }) => {
    if (!task.completeCircuit)
      onUpdate({ ...task, completeCircuit: cloneCircuit(task.starterCircuit ?? DEFAULT_CIRCUIT) })
  },

  initStageTab: null,
  defaultCheck: () => [{ type: 'circuit_no_short' }],

  taskFields: [
    { name: 'starterCircuit', type: 'object', required: true, authored: true },
    { name: 'completeCircuit', type: 'object', authored: true },
    codeStagesField([{ name: 'circuit', type: 'object', required: true, authored: true }]),
    { name: 'availableComponents', type: 'array' },
    {
      name: 'showBlocks',
      type: 'boolean',
      description: 'Coloured block brackets in the Python editor (default true; false hides them).',
    },
    { name: 'carryCircuitFrom', type: 'string' },
  ],
  carryThroughField: 'carryCircuitFrom',
  completeField: 'completeCircuit',
  carryThroughLabel: 'Carry circuit from task',
  // Also patches codeStages[0].circuit (see python/definition.js's getCarryThroughUpdates for
  // why).
  getCarryThroughUpdates: (sourceTask, targetTask) => {
    const circuit = cloneCircuit(
      sourceTask.completeCircuit ?? sourceTask.starterCircuit ?? DEFAULT_CIRCUIT
    )
    const updates = { starterCircuit: circuit }
    if (targetTask?.codeStages?.length) {
      updates.codeStages = targetTask.codeStages.map((stage, i) =>
        i === 0 ? { ...stage, circuit: cloneCircuit(circuit) } : stage
      )
    }
    return updates
  },
  getNewStarterUpdates: () => ({ starterCircuit: cloneCircuit(DEFAULT_CIRCUIT) }),

  supportsInteractionMode: false,
  supportsIncorrectChecks: true,
  supportsTests: false,
  supportsVariableChecks: false,
  supportsDomChecks: false,

  stageLabels: { starterLabel: 'Starter board', completeLabel: 'Complete board' },
  explainerInlineCodeLanguages: ['python'],
  explainerCodeBlockLanguages: ['python'],

  defaultState: serializeCircuit(DEFAULT_CIRCUIT),
  initialState: (task) => serializeCircuit(task.starterCircuit ?? DEFAULT_CIRCUIT),
  serializeState: (state) => (typeof state === 'string' ? state : serializeCircuit(state)),
  deserializeState: (raw) => serializeCircuit(parseCircuit(raw, DEFAULT_CIRCUIT)),

  // ── Contract v2 (see ../moduleContract.js) ───────────────────────────────────
  // ── Builder authoring hooks (see ../defineModule.js, "authoring") ─────────────
  authoring: {
    defaultTypeFields: (prevTask) => ({
      starterCircuit: prevTask
        ? cloneCircuit(prevTask.completeCircuit ?? prevTask.starterCircuit ?? DEFAULT_CIRCUIT)
        : cloneCircuit(DEFAULT_CIRCUIT),
      carryCircuitFrom: prevTask?.id ?? null,
      microcontroller: prevTask?.microcontroller
        ? { ...prevTask.microcontroller }
        : { enabled: false, boardType: null, starterCode: '' },
    }),
    missingStarter: (task) => !task.starterCircuit,
    missingStarterLabel: 'starter breadboard',
    copyStarterToComplete: (task) => ({
      completeCircuit: cloneCircuit(task.starterCircuit ?? DEFAULT_CIRCUIT),
    }),
    printTask: printElectronicsTask,
    sandboxStarterEditor: 'circuit',
    // The Builder's Run has always taken the preview path for electronics; its workspace runs
    // the MicroPython itself.
    builderRun: 'preview',
  },

  lifecycle: {
    playgroundTask: () => ({
      id: 1,
      title: 'Electronics playground',
      starterCircuit: cloneCircuit(DEFAULT_CIRCUIT),
      microcontroller: { enabled: false, boardType: null, starterCode: '' },
    }),
    hasPersonalSandbox: personalSandboxWhenLessonHas('sandboxStarterCircuit'),
    resetTarget: (task, action, ctx = {}) => {
      const { stage } = stageForAction(task, action)
      if (action === 'complete') {
        return { circuit: task.completeCircuit ?? task.starterCircuit ?? ctx.circuit }
      }
      if (action === 'starter') {
        return {
          circuit: starterStageOf(task)?.circuit ?? task.starterCircuit ?? ctx.circuit,
        }
      }
      return { circuit: stage?.circuit ?? task.starterCircuit ?? ctx.circuit }
    },
    hasComplete: (task) => !!task?.completeCircuit,
    teacherCompleteTab: (task) => !!task?.completeCircuit,
    sandboxStarter: (lesson, task) =>
      serializeCircuit(lesson?.sandboxStarterCircuit ?? task?.starterCircuit ?? DEFAULT_CIRCUIT),
    composedSandboxFields: (firstTask) => ({
      sandboxStarterCircuit: firstTask?.starterCircuit ?? null,
    }),
  },
  // The work is the serialised circuit string, stored under `code` with no run metadata.
  storage: recordStorage({ workKey: 'code' }),
  wire: codeStringWire(),
  // Generic work slot (useStudentCodeState): the serialised circuit string.
  checking: {
    trigger: 'run',
    // `circuit` routes generic `code` checks to the Micro Controller's MicroPython source
    // instead of the raw circuit JSON (see the core `code` check).
    buildContext: (code, extras = {}) => ({ ...extras, code, circuit: code }),
  },
  workSlot: {
    kind: 'state',
    starter: (task) =>
      serializeCircuit(
        getStarterStage(task)?.stage?.circuit ?? task.starterCircuit ?? DEFAULT_CIRCUIT
      ),
    // TeacherView's Starter tab has always shown the task's `starterCircuit`, not a starter
    // stage's circuit. But a task whose board lives only in its starter stage (no
    // `starterCircuit`, or an empty one) showed the tutor an empty board while students started
    // wired (HSC Audit 09), so the stage's board fills in then.
    teacherStarter: (task) => {
      const own = task.starterCircuit
      const stageCircuit = getStarterStage(task)?.stage?.circuit
      const ownIsEmpty = !own || !(own.components?.length > 0)
      const useStage = ownIsEmpty && stageCircuit?.components?.length > 0
      return serializeCircuit((useStage ? stageCircuit : own) ?? DEFAULT_CIRCUIT)
    },
    stage: (task, stageIndex) =>
      serializeCircuit(
        task?.codeStages?.[stageIndex]?.circuit ?? task.starterCircuit ?? DEFAULT_CIRCUIT
      ),
    complete: (task) =>
      serializeCircuit(task.completeCircuit ?? task.starterCircuit ?? DEFAULT_CIRCUIT),
    sandbox: (lesson) => serializeCircuit(lesson?.sandboxStarterCircuit ?? DEFAULT_CIRCUIT),
    fromResetTarget: (target) => serializeCircuit(target.circuit),
    // Before any electronics task has loaded, the circuit is the empty string (as `code` was).
    empty: () => '',
    normalise: (code) => code,
    stored: identityStored,
    fromStored: identityFromStored,
    taskReset: true,
    teacherEdit: true,
  },

  evaluateCheck: evaluateElectronicsCheck,

  // ── Validation (shared by the Builder and the CLI; see ../moduleTaskValidation.js) ──
  validateTask: (task, { n, errors, warnings }) => {
    const starterCircuit = getStarterStage(task)?.stage?.circuit ?? task.starterCircuit
    if (!starterCircuit || !Array.isArray(starterCircuit.components)) {
      errors.push(`Task ${n} has no starter breadboard`)
    }
    validateStageStates(task, n, errors)
    validateTaskChecks(task, (checks, kind) => validateElectronicsChecks(checks, n, errors, kind))
    warnCompleteCircuit(task, n, warnings)
    // The Run button lives in the Code tab, which only exists with a Micro Controller.
    const hasMicrocontroller =
      task.microcontroller?.enabled === true ||
      (Array.isArray(starterCircuit?.components) &&
        starterCircuit.components.some((component) => component?.type === 'microcontroller'))
    if (!hasMicrocontroller && normalizeChecks(task.check).some(isRunAttemptedCheck)) {
      warnings.push(
        `Task ${n} has a run_attempted check but no Micro Controller — an Electronics task only has a Run button when its board has one`
      )
    }
  },
  hasStarterContent: null,
  hasCheckValue: anyCheckHasValue,
})
