// Node-safe half of the Arcade Kit module (see ../defineModule.js). UI lives in index.js.
import { defineModule } from '../defineModule.js'
import { codeStagesField } from '../../shared/taskFields.js'
import {
  codeStarterPresent,
  collectFeedbackChecks,
  validateCodeChecks,
  validateTaskChecks,
  warnCompleteCode,
} from '../moduleTaskValidation.js'
import { normalizeChecks } from '../checks.js'
import { warnArcadeUnevaluatedChecks } from '../../shared/checkAuthoringValidation.js'
import { cloneArcadeDesign, designForCodeTab, mergeCarriedArcadeDesign } from './design.js'
import {
  codeCheckContext,
  codeHasComplete,
  codeResetTarget,
  codeStringWire,
  codeWorkSlot,
  completeCodeOf,
  recordStorage,
  starterCodeOf,
  TEACHER_EDIT_CODE_COPY,
  alwaysPersonalSandbox,
} from '../moduleContract.js'
import {
  codeCopyStarterToComplete,
  codeDefaultTypeFields,
  MARKUP_COPY_CODE_PLACEHOLDER,
  never,
} from '../moduleAuthoring.js'
import { printCodeStringTask } from '../printHelpers.js'
import { validateStageChange } from '../../shared/stageChangeValidation.js'

// The work-slot value: the code plus the sprite/sound design that rides alongside it.
const EMPTY_ARCADE_WORK = Object.freeze({ code: '', arcadeDesign: null })

// The Arcade playground (the Game kit): a sprite the arrow keys already move.
const PLAYGROUND_STARTER_CODE = `from headstart_arcade import game, Sprite, keys

player = Sprite("player.png", x=72, y=52)

def update():
    player.x += keys.horizontal * 2
    player.y += keys.vertical * 2

def draw():
    game.clear("dark_blue")
    player.draw()

game.run()
`

// An 8x8 smiling face for the Game kit's player.png ("." is see-through).
const PLAYGROUND_PLAYER_ROWS = [
  '..yyyy..',
  '.yyyyyy.',
  'yykyykyy',
  'yykyykyy',
  'yyyyyyyy',
  'ykyyyyky',
  '.ykkkky.',
  '..yyyy..',
]
const PLAYGROUND_PLAYER_COLOURS = { y: 'yellow', k: 'black', '.': null }

function playgroundDesign() {
  const pixels = PLAYGROUND_PLAYER_ROWS.join('')
    .split('')
    .map((cell) => PLAYGROUND_PLAYER_COLOURS[cell])
  return {
    version: 1,
    sprites: [{ id: 'sprite-player', name: 'player.png', width: 8, height: 8, frames: [pixels] }],
    maps: [],
  }
}

export default defineModule({
  type: 'arcade',
  meta: {
    teacherEditCopy: TEACHER_EDIT_CODE_COPY,
    label: 'Arcade Kit',
    order: 1,
    shortLabel: 'Arcade Kit',
    icon: '🕹️',
    pickerHint: 'Workspace · Experimental',
    language: 'python',
    playground: true,
    surfaceLabels: { stageReference: 'Python' },
    // The calm screen's big primary button (CalmCodeRow) and the docked hint's "then tap …".
    runWord: 'Play',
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
    // Tutor code highlights on the code in the 'view' mirror (TeacherLiveView), as on Python.
    highlights: true,
    downloadCode: false,
    fixedExplainer: false,
    topicLibrary: true,
    // The calm code screen (LessonTaskContent; CalmCodeRow in the workspace).
    calmCodeScreen: true,
    studentMirror: 'view',
    cardSummary: 'output',
    teacherEditor: { surface: 'view', workspace: 'code', design: true },
    sideExplainer: true,
    modulePanes: true,
    teacherLiveReference: true,
    unifiedStages: true,
    sandboxState: 'code',
    // The game runs in the workspace's own iframe (ArcadePreview), which reports "Run game"
    // back through handleArcadeRun.
    run: 'workspace',
  },
  getDisplayState: (task, stage, liveState, tab) =>
    tab === 'complete'
      ? (task?.completeCode ?? '')
      : tab?.startsWith('stage_')
        ? (stage?.code ?? '')
        : typeof liveState === 'string'
          ? liveState
          : (task?.starterCode ?? ''),
  makeCodeTaskFields: (task) => {
    const starterCode =
      task.starterCode ??
      'from headstart_arcade import game, Sprite, keys\n\n# Write update() and draw(), then call game.run().\n\ngame.run()\n'
    return {
      starterCode,
      carryCodeFrom: task.carryCodeFrom ?? null,
      codeStages: task.codeStages ?? [
        {
          label: 'Starter',
          role: 'starter',
          code: starterCode,
          arcadeDesign: cloneArcadeDesign(task.arcadeDesign),
        },
      ],
    }
  },
  makeNewStage: (task, existing) =>
    existing.length === 0
      ? {
          label: 'Starter',
          role: 'starter',
          code: task.starterCode ?? '',
          arcadeDesign: cloneArcadeDesign(task.arcadeDesign),
        }
      : {
          label: `Support ${existing.filter((stage) => stage.role === 'support').length + 1}`,
          role: 'support',
          code: '',
        },
  initCompleteTab: (task, { onUpdate }) => {
    if (task.completeCode == null) onUpdate({ ...task, completeCode: task.starterCode ?? '' })
  },
  initStageTab: null,
  defaultCheck: () => [{ type: 'code_contains', value: '' }],
  taskFields: [
    { name: 'starterCode', type: 'string', authored: true },
    { name: 'completeCode', type: 'string', authored: true },
    { name: 'arcadeDesign', type: 'object', authored: true, description: 'Sprites and tilemaps.' },
    { name: 'completeArcadeDesign', type: 'object', authored: true },
    codeStagesField([
      { name: 'code', type: 'string', authored: true },
      { name: 'arcadeDesign', type: 'object', authored: true },
    ]),
    { name: 'copyCode', type: 'string', authored: true, description: 'Read-only code to copy.' },
    {
      name: 'copyAfter',
      type: 'string',
      authored: true,
      description:
        'The text of the line the copyCode lines go after: the Copy code panel shows it dimmed above them.',
    },
    {
      name: 'copyBefore',
      type: 'string',
      authored: true,
      description:
        'For a change at the top: the text of the line the copyCode lines go before. Not with copyAfter.',
    },
    {
      name: 'showBlocks',
      type: 'boolean',
      description: 'Coloured block brackets in the Python editor (default true; false hides them).',
    },
    { name: 'arcadeTools', type: 'string', values: ['none', 'sprites', 'tilemaps', 'both'] },
    { name: 'carryCodeFrom', type: 'string' },
  ],
  carryThroughField: 'carryCodeFrom',
  completeField: 'completeCode',
  carryThroughLabel: 'Carry code from task',
  // Also patches codeStages[0].code (see python/definition.js's getCarryThroughUpdates for why).
  getCarryThroughUpdates: (source, targetTask) => {
    const code = source.completeCode ?? source.starterCode ?? ''
    const updates = { starterCode: code }
    if (targetTask?.codeStages?.length)
      updates.codeStages = targetTask.codeStages.map((stage, i) =>
        i === 0 ? { ...stage, code } : stage
      )
    return updates
  },
  getNewStarterUpdates: () => ({ starterCode: '' }),
  supportsInteractionMode: false,
  supportsIncorrectChecks: true,
  supportsTests: false,
  supportsVariableChecks: false,
  supportsDomChecks: false,
  // The game runs in its own iframe with no captured text output, so only code checks can
  // be evaluated (on Run game — see handleArcadeRun in useStudentCodeState.js).
  supportsOutputChecks: false,
  supportsCopyCode: true,
  stageLabels: { starterLabel: 'Starter', completeLabel: 'Complete' },
  explainerInlineCodeLanguages: ['python'],
  explainerCodeBlockLanguages: ['python'],
  defaultState: '',
  initialState: (task) => task.starterCode ?? '',
  serializeState: (state) => state,
  deserializeState: (raw) => (typeof raw === 'string' ? raw : ''),
  // ── Contract v2 (see ../moduleContract.js) ───────────────────────────────────
  // ── Builder authoring hooks (see ../defineModule.js, "authoring") ─────────────
  authoring: {
    defaultTypeFields: codeDefaultTypeFields,
    missingStarter: never,
    copyStarterToComplete: codeCopyStarterToComplete,
    printTask: printCodeStringTask,
    sandboxStarterEditor: 'code',
    // The Builder's Run has always taken the preview path for arcade; its workspace runs itself.
    builderRun: 'preview',
    copyCodePlaceholder: MARKUP_COPY_CODE_PLACEHOLDER,
    sharedTypeAssets: true,
  },

  lifecycle: {
    // The Game kit (Python playground chooser): a player sprite already moves with the arrow keys,
    // and its picture is in the Design Studio to redraw.
    playgroundTask: () => ({
      id: 1,
      title: 'Arcade playground',
      starterCode: PLAYGROUND_STARTER_CODE,
      arcadeDesign: playgroundDesign(),
      arcadeTools: 'both',
    }),
    hasPersonalSandbox: alwaysPersonalSandbox,
    resetTarget: codeResetTarget,
    hasComplete: codeHasComplete,
    teacherCompleteTab: () => false,
    sandboxStarter: (lesson, task) => lesson?.sandboxStarter ?? task?.starterCode ?? '',
    composedSandboxFields: (firstTask) => ({ sandboxStarter: firstTask?.starterCode ?? '' }),
  },
  // The sprite/sound design rides alongside the code in both records.
  storage: recordStorage({
    workKey: 'code',
    taskMeta: ['output', 'runStatus', 'arcadeDesign'],
    sandboxMeta: ['arcadeDesign'],
  }),
  wire: codeStringWire({
    liveExtras: ({ arcadeDesign } = {}) => ({
      arcadeDesign,
      turtleResult: null,
      inspector: null,
      variablesPanel: null,
      stage: null,
    }),
  }),
  // Generic work slot (useStudentCodeState): `{ code, arcadeDesign }`. Storage and wire take
  // the code as the work and the design as the record's `arcadeDesign` field (stored()).
  checking: { trigger: 'run', buildContext: codeCheckContext },
  workSlot: codeWorkSlot({
    starter: (task) => ({
      code: starterCodeOf(task),
      arcadeDesign: designForCodeTab(task, 'starter'),
    }),
    stage: (task, stageIndex) => ({
      code: task?.codeStages?.[stageIndex]?.code ?? '',
      arcadeDesign: designForCodeTab(task, `stage_${stageIndex}`),
    }),
    // Show complete loads the complete design with the code, like Show stage and remote reset.
    complete: (task) => ({
      code: completeCodeOf(task),
      arcadeDesign: designForCodeTab(task, 'complete'),
    }),
    sandbox: (lesson) => ({ code: lesson?.sandboxStarter ?? '', arcadeDesign: null }),
    fromResetTarget: (target, task, action) => ({
      code: target.code,
      arcadeDesign: designForCodeTab(task, action),
    }),
    empty: () => EMPTY_ARCADE_WORK,
    stored: (value) => ({
      work: value?.code ?? '',
      meta: { arcadeDesign: value?.arcadeDesign ?? null },
    }),
    // A stored design is cloned; a missing one keeps the fallback's (the starter design on task
    // load, none in the personal sandbox, the current one for a teacher edit or push).
    fromStored: (stored, fallback) => ({
      code: stored?.work ?? fallback.code,
      arcadeDesign: stored?.meta?.arcadeDesign
        ? cloneArcadeDesign(stored.meta.arcadeDesign)
        : fallback.arcadeDesign,
    }),
    // The design has no other save on a teacher reset.
    remoteResetPersists: true,
    // A task with carryCodeFrom brings the child's drawn sprites and tilemaps (selectTaskMeta).
    carryMeta: ({ chain, carried, own }) => ({
      arcadeDesign: mergeCarriedArcadeDesign({
        authored: chain.map((task) => designForCodeTab(task, 'starter')),
        carried: carried?.arcadeDesign,
        own: own?.arcadeDesign,
      }),
    }),
  }),

  // ── Validation (shared by the Builder and the CLI; see ../moduleTaskValidation.js) ──
  validateTask: (task, { n, errors, warnings }) => {
    validateTaskChecks(task, (checks, kind) => validateCodeChecks(checks, n, errors, kind))
    validateStageChange(task, n, errors, warnings)
    // Arcade games always run (there is no Submit button), so submit mode would do nothing.
    if (task.interactionMode != null && task.interactionMode !== 'run') {
      warnings.push(
        `Task ${n} has interactionMode ${task.interactionMode}, but Arcade tasks always run — it is ignored`
      )
    }
    warnArcadeUnevaluatedChecks(
      [...normalizeChecks(task.check), ...collectFeedbackChecks(task)],
      n,
      warnings
    )
    warnCompleteCode(task, n, warnings)
  },
  hasStarterContent: codeStarterPresent,
})
