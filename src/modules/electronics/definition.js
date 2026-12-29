// Node-safe half of the Electronics module (see ../defineModule.js); UI and runtime: index.js.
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
  COMPONENT_PINS,
  DEFAULT_AVAILABLE_COMPONENTS,
  DEFAULT_CIRCUIT,
  cloneCircuit,
  evaluateElectronicsCheck,
  getMicrocontrollerCode,
  normalizeMicrocontrollerPins,
  parseCircuit,
  pinRef,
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
import { MARKUP_COPY_CODE_PLACEHOLDER } from '../moduleAuthoring.js'

// Wires join by exact `componentId.pin` string (Micro Controller pins as the app normalises them).
const mcPins = (c) => c?.type === 'microcontroller' && normalizeMicrocontrollerPins(c.pins)
const pinsOf = (c) => mcPins(c) || [...(c?.pins ?? []), ...(COMPONENT_PINS[c?.type] ?? [])]
function warnUnconnectableWires(task, n, warnings) {
  const stages = (task.codeStages ?? []).map((s, i) => [`stage "${s?.label ?? i + 1}"`, s?.circuit])
  const boards = [['starter', task.starterCircuit], ...stages, ['complete', task.completeCircuit]]
  const seen = new Set()
  for (const [where, circuit] of boards) {
    const key = JSON.stringify(circuit ?? null)
    if (seen.has(key) || !Array.isArray(circuit?.wires) || !circuit.components?.flatMap) continue
    seen.add(key)
    const refs = new Set(circuit.components.flatMap((c) => pinsOf(c).map((p) => pinRef(c?.id, p))))
    circuit.wires.forEach((wire, i) =>
      ['from', 'to'].forEach((end) => {
        const ref = wire?.[end]
        if (typeof ref === 'string' && refs.has(ref)) return
        const why = !ref
          ? 'is missing'
          : typeof ref === 'object'
            ? 'is written as an object, not a "componentId.pin" string'
            : `names ${ref}, not a part and pin on this board`
        warnings.push(
          `Task ${n} ${where} board wire ${wire?.id ?? i + 1}: "${end}" ${why}, so the wire connects nothing`
        )
      })
    )
  }
}
const needsResistor = ({ type, includes, with: other, component }) =>
  ['circuit_path_includes', 'circuit_same_loop'].includes(type) &&
  [includes, other, component].some((part) => part?.type === 'resistor')
const starterOf = (task) => task?.starterCircuit ?? DEFAULT_CIRCUIT
const completeOf = (task) => task?.completeCircuit ?? starterOf(task)
const starterStage = (t) => ({
  label: 'Starter',
  role: 'starter',
  circuit: cloneCircuit(starterOf(t)),
})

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
    // Pulsable controls (src/shared/controlHighlight.js); Run and Stop share one button.
    highlightTargets: [
      { id: 'run', label: 'Run button' },
      { id: 'stop', label: 'Stop button' },
    ],
    stageReveal: 'offer',
    teacherStageReveal: true,
    highlights: true, // on the MicroPython tab (TeacherLiveView), the bar only while it is open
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
    lineHints: 'python', // `#> …` markers in every board's Micro Controller code (lineHints.js)
    // MicroPython errors in plain words under the output (ErrorHelp, src/shared/pythonErrors.js);
    // the run's lines are the student's own (MICROPYTHON_LINE_OFFSET), as on Turtle.
    errorHelp: true,
  },
  // The code the tutor's mirror shows: the Micro Controller's, else an enabled task's starter.
  mirrorCode: (displayState, task) => {
    const circuit = parseCircuit(displayState, DEFAULT_CIRCUIT)
    if (circuit.components.some((component) => component.type === 'microcontroller'))
      return getMicrocontrollerCode(circuit)
    return task?.microcontroller?.enabled === true ? (task.microcontroller.starterCode ?? '') : null
  },
  // MicroPython drives the circuit while it runs (onCodeUpdate), so the work changes mid-run.
  runResult: { errorLine: false, turtle: false, liveCode: true, stage: false },

  getDisplayState: (task, stage, liveState, tab) => {
    if (tab === 'complete') return serializeCircuit(completeOf(task))
    if (tab?.startsWith('stage_')) return serializeCircuit(stage?.circuit ?? starterOf(task))
    return liveState
  },

  makeCodeTaskFields: (task) => ({
    starterCircuit: cloneCircuit(task.starterCircuit ?? DEFAULT_CIRCUIT),
    availableComponents: task.availableComponents ?? [...DEFAULT_AVAILABLE_COMPONENTS],
    carryCircuitFrom: task.carryCircuitFrom ?? null,
    microcontroller: task.microcontroller ?? { enabled: false, boardType: null, starterCode: '' },
    codeStages: task.codeStages ?? [starterStage(task)],
  }),

  makeNewStage: (task, existing) =>
    existing.length === 0
      ? starterStage(task)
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
    {
      name: 'ledBurnout',
      type: 'boolean',
      description: 'An LED with no resistor in its loop goes pop (default false).',
    },
    { name: 'carryCircuitFrom', type: 'string' },
    // The MicroPython tab's "What to change" box, as on Python and Turtle.
    {
      name: 'copyCode',
      type: 'string',
      authored: true,
      description:
        'Read-only MicroPython to copy, in the What to change box on the MicroPython tab.',
    },
    {
      name: 'copyAfter',
      type: 'string',
      authored: true,
      description:
        "The text of the line in the Micro Controller's code the copyCode lines go after: the box shows it dimmed above them.",
    },
    {
      name: 'copyBefore',
      type: 'string',
      authored: true,
      description:
        'For a change at the top: the text of the line the copyCode lines go before. Not with copyAfter.',
    },
  ],
  carryThroughField: 'carryCircuitFrom',
  completeField: 'completeCircuit',
  carryThroughLabel: 'Carry circuit from task',
  // Also patches codeStages[0].circuit (see python/definition.js's getCarryThroughUpdates).
  getCarryThroughUpdates: (sourceTask, targetTask) => {
    const circuit = cloneCircuit(completeOf(sourceTask))
    const updates = { starterCircuit: circuit }
    if (targetTask?.codeStages?.length)
      updates.codeStages = targetTask.codeStages.map((stage, i) =>
        i === 0 ? { ...stage, circuit: cloneCircuit(circuit) } : stage
      )
    return updates
  },
  getNewStarterUpdates: () => ({ starterCircuit: cloneCircuit(DEFAULT_CIRCUIT) }),

  supportsInteractionMode: false,
  supportsIncorrectChecks: true,
  supportsTests: false,
  supportsVariableChecks: false,
  supportsDomChecks: false,
  supportsCopyCode: true,

  stageLabels: { starterLabel: 'Starter board', completeLabel: 'Complete board' },
  explainerInlineCodeLanguages: ['python'],
  explainerCodeBlockLanguages: ['python'],

  defaultState: serializeCircuit(DEFAULT_CIRCUIT),
  initialState: (task) => serializeCircuit(task.starterCircuit ?? DEFAULT_CIRCUIT),
  serializeState: (state) => (typeof state === 'string' ? state : serializeCircuit(state)),
  deserializeState: (raw) => serializeCircuit(parseCircuit(raw, DEFAULT_CIRCUIT)),

  // ── Builder authoring hooks (see ../defineModule.js, "authoring") ─────────────
  authoring: {
    defaultTypeFields: (prevTask) => ({
      starterCircuit: cloneCircuit(prevTask ? completeOf(prevTask) : DEFAULT_CIRCUIT),
      carryCircuitFrom: prevTask?.id ?? null,
      microcontroller: prevTask?.microcontroller
        ? { ...prevTask.microcontroller }
        : { enabled: false, boardType: null, starterCode: '' },
    }),
    missingStarter: (task) => !task.starterCircuit,
    missingStarterLabel: 'starter breadboard',
    copyStarterToComplete: (task) => ({ completeCircuit: cloneCircuit(starterOf(task)) }),
    printTask: printElectronicsTask,
    sandboxStarterEditor: 'circuit',
    // The Builder's Run takes the preview path; the workspace runs the MicroPython itself.
    builderRun: 'preview',
    copyCodePlaceholder: MARKUP_COPY_CODE_PLACEHOLDER, // as Turtle's (moduleAuthoring.test.js)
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
      const own =
        action === 'complete'
          ? task.completeCircuit
          : action === 'starter'
            ? starterStageOf(task)?.circuit
            : stageForAction(task, action).stage?.circuit
      return { circuit: own ?? task.starterCircuit ?? ctx.circuit }
    },
    hasComplete: (task) => !!task?.completeCircuit,
    teacherCompleteTab: (task) => !!task?.completeCircuit,
    sandboxStarter: (lesson, task) =>
      serializeCircuit(lesson?.sandboxStarterCircuit ?? starterOf(task)),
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
    // `circuit` routes generic `code` checks to the Micro Controller's MicroPython source.
    buildContext: (code, extras = {}) => ({ ...extras, code, circuit: code }),
  },
  workSlot: {
    kind: 'state',
    starter: (task) => serializeCircuit(getStarterStage(task)?.stage?.circuit ?? starterOf(task)),
    // Tutor's Starter tab: `starterCircuit`, or the starter stage's board if empty (HSC Audit 09).
    teacherStarter: (task) => {
      const own = task.starterCircuit
      const stageCircuit = getStarterStage(task)?.stage?.circuit
      const ownIsEmpty = !own || !(own.components?.length > 0)
      const useStage = ownIsEmpty && stageCircuit?.components?.length > 0
      return serializeCircuit((useStage ? stageCircuit : own) ?? DEFAULT_CIRCUIT)
    },
    stage: (task, i) => serializeCircuit(task?.codeStages?.[i]?.circuit ?? starterOf(task)),
    complete: (task) => serializeCircuit(completeOf(task)),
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
    if (!Array.isArray(starterCircuit?.components))
      errors.push(`Task ${n} has no starter breadboard`)
    validateStageStates(task, n, errors)
    validateTaskChecks(task, (checks, kind) => validateElectronicsChecks(checks, n, errors, kind))
    warnCompleteCircuit(task, n, warnings)
    warnUnconnectableWires(task, n, warnings)
    const checks = normalizeChecks(task.check)
    if (task.ledBurnout != null && typeof task.ledBurnout !== 'boolean')
      errors.push(`Task ${n} ledBurnout must be true or false`)
    else if (task.ledBurnout && checks.length && !checks.some(needsResistor))
      warnings.push(
        `Task ${n} has ledBurnout, but no check needs a resistor in the LED's loop, so a popped LED still passes`
      )
    // The Run button lives in the Code tab, which only exists with a Micro Controller.
    const hasMicrocontroller =
      task.microcontroller?.enabled === true ||
      (Array.isArray(starterCircuit?.components) &&
        starterCircuit.components.some((c) => c?.type === 'microcontroller'))
    if (!hasMicrocontroller && checks.some(isRunAttemptedCheck)) {
      warnings.push(
        `Task ${n} has a run_attempted check but no Micro Controller — an Electronics task only has a Run button when its board has one`
      )
    }
  },
  hasStarterContent: null,
  hasCheckValue: anyCheckHasValue,
})
