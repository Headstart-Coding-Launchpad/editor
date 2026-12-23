// Activity contract. An activity is a bounded exercise that can sit anywhere in a lesson (quiz
// sub-types, code_arrange, Binary, Keyboard, Mouse). Each activity has a pure definition.js
// (this contract; imported by the CLI, validation, reports and print) and a separate UI part.
// See docs/architecture/modular-activities-plan.md ("Activity contract").
//
// Pure: no JSX, React or DOM.

import { normaliseFieldSpecs } from '../shared/fieldSpec.js'
import { validateHighlightTargets } from '../modules/defineModule.js'

export const ACTIVITY_CATEGORIES = ['quiz', 'code', 'computing', 'digital_skills']
export const COMPLETION_MODES = ['on_submit', 'auto', 'none']
export const ACTIVITY_STATE_FILENAME = '__activity_state__'

const REQUIRED_FUNCTIONS = ['defaultTask', 'validateTask', 'initialState', 'grade']

function fail(id, message) {
  throw new Error(`defineActivity(${id ?? '?'}): ${message}`)
}

const jsonSerialize = (state) => JSON.stringify(state ?? null)

// Session reports read the attempt log, where a submission is stored as JSON text: show it as
// the structured state again (anything that isn't a JSON object or array is kept as it is).
function parseJsonSubmission(task, submission) {
  if (typeof submission !== 'string' || !submission) return submission ?? null
  try {
    const parsed = JSON.parse(submission)
    return parsed && typeof parsed === 'object' ? parsed : submission
  } catch {
    return submission
  }
}

// `fields` (optional) declares the activity's authored task shape as data (see
// ../shared/fieldSpec.js), so `lessons capabilities` and the docs checks read it instead of prose:
//   fields: {
//     modeField?: 'mode',   // the task field whose `values` are the activity's modes
//     task: [FieldSpec],    // task-level fields besides title/description/explainer/hint
//   }
// Tests check that every `required` field really is required by validateTask.
function normaliseFields(id, fields) {
  if (fields == null) return null
  if (typeof fields !== 'object') fail(id, 'fields must be an object')
  const modeField = fields.modeField ?? null
  const modeSpec = modeField ? (fields.task ?? []).find((f) => f.name === modeField) : null
  if (modeField && !modeSpec?.values?.length) {
    fail(id, `fields.modeField "${modeField}" must name a task field with values`)
  }
  const modes = modeSpec ? [...modeSpec.values] : []
  const task = normaliseFieldSpecs(fields.task ?? [], {
    where: 'fields.task',
    modes,
    fail: (message) => new Error(`defineActivity(${id}): ${message}`),
  })
  return Object.freeze({ modeField, modes: Object.freeze(modes), task })
}

// `carrySlot` (optional) lets the tutor's client carry this activity's state between lessons for a
// roster-matched student (docs/architecture/activities.md, "Carry slots"):
//   { id: 'station',                    // lowercase identifier; names the roster work `slot__<id>`
//     extract(state) → object | null,   // what is saved (null: nothing worth saving yet)
//     apply(task, carried) → state }    // the full activity state for a task, from what was saved
function normaliseCarrySlot(id, slot) {
  if (slot == null) return null
  if (typeof slot !== 'object') fail(id, 'carrySlot must be an object')
  if (typeof slot.id !== 'string' || !/^[a-z][a-z0-9_]*$/.test(slot.id)) {
    fail(id, 'carrySlot.id must be a lowercase identifier (letters, digits, underscores)')
  }
  for (const key of ['extract', 'apply']) {
    if (typeof slot[key] !== 'function') fail(id, `carrySlot.${key} must be a function`)
  }
  return Object.freeze({ id: slot.id, extract: slot.extract, apply: slot.apply })
}

export function defineActivity(def) {
  if (!def || typeof def !== 'object') fail(undefined, 'definition must be an object')
  const { id } = def
  if (typeof id !== 'string' || !/^[a-z][a-z0-9_]*$/.test(id)) {
    fail(id, 'id must be a lowercase identifier (letters, digits, underscores)')
  }
  if (typeof def.label !== 'string' || !def.label) fail(id, 'missing required string "label"')
  if (!ACTIVITY_CATEGORIES.includes(def.category)) {
    fail(id, `category must be one of ${ACTIVITY_CATEGORIES.join(', ')}`)
  }
  for (const key of REQUIRED_FUNCTIONS) {
    if (typeof def[key] !== 'function') fail(id, `missing required function "${key}"`)
  }
  if (def.passMessage != null && (typeof def.passMessage !== 'string' || !def.passMessage.trim())) {
    fail(id, 'passMessage must be a non-empty string')
  }
  if (def.showIt != null && !['side', 'single'].includes(def.showIt)) {
    fail(id, "showIt must be 'side' or 'single'")
  }
  const completion = def.completion ?? 'on_submit'
  if (!COMPLETION_MODES.includes(completion)) {
    fail(id, `completion must be one of ${COMPLETION_MODES.join(', ')}`)
  }

  // Defaults keep simple activities small. Legacy quiz definitions (src/activities/quiz/
  // quizActivity.js) override serialize/deserialize to keep the currentAnswer formats already
  // in use.
  const deserialize =
    def.deserialize ??
    ((raw, task) => {
      if (raw == null || raw === '') return def.initialState(task)
      try {
        return JSON.parse(raw) ?? def.initialState(task)
      } catch {
        return def.initialState(task)
      }
    })

  return Object.freeze({
    icon: '',
    description: '',
    legacy: null,
    yaml: { type: id },
    availableIn: () => true,
    hostModules: null,
    requires: {},
    touchFallback: 'equivalent',
    solutionState: null,
    // What the student's pass banner says (default 'Correct!'). For an auto-completing activity
    // where passing means finishing, not being right ('Round done!').
    passMessage: null,
    // True when the activity's own screen already states the pass (a score with a tick), so the
    // host shows no pass banner on top of it.
    quietPass: false,
    // How Show it opens this activity's builds: 'side' (default, up to three side by side) or
    // 'single' (one at a time, full width; for a big view such as a space station). The tutor can
    // switch either way (src/shared/showIt.js).
    showIt: 'side',
    // Task fields that give the answer away, sealed at the Firestore boundary on top of the
    // shared list (check, feedbackChecks, tests, codeStages, complete*): src/shared/lessonSeal.js.
    sealedFields: [],
    serialize: jsonSerialize,
    storage: { persist: true, filename: ACTIVITY_STATE_FILENAME },
    liveChannel: 'answer',
    // (prev, next, task) → 'discrete' | 'continuous' (see useActivityState's write rules).
    classifyChange: () => 'discrete',
    isGraded: () => true,
    // true when the teacher may show a student's answer on the presentation window
    // (src/shared/shownResponses.js): open short answers with `showResponses: teacher_picks`.
    // Graded answers are never broadcast.
    showsResponses: () => false,
    // true when a tutor can tap a placed tile (or blank) on the student's board in StudentModal
    // to highlight it "look again" (src/shared/tutorTileHighlights.js). Only for drag-and-drop
    // boards whose state is a { [targetId]: tileId } map: code_arrange slot mode, Match, Fill in
    // the Gaps drag mode.
    tileHighlights: () => false,
    checks: [],
    // Typing history (src/shared/typingHistory.js): null, or hooks that let the tutor's client
    // keep a matched student's scores across lessons:
    //   { modes(task) → string[] (empty: this task keeps none),
    //     results(task, state) → [{ itemId, mode, cpm, wpm, accuracy, corrections, timeMs,
    //       score?, typed?, solution? }] (finished items only),
    //     shows(task, item) → boolean (the student sees their history beside the item) }
    history: null,
    buildSubmission: (task, state) => state,
    // Live badges (src/badges): null, or (task, state) → a small summary of a passing submission,
    // read by the badge rules as the attempt event's `result`. `state` is what `deserialize`
    // makes of the stored submission (buildSubmission's JSON). Pure; return plain numbers,
    // booleans and null only (e.g. { core, tries, right, misses }), never text the student typed.
    badgeResult: null,
    getProgress: () => null,
    summarize: () => null,
    teacherEditable: true,
    // true when the UI decides itself when an answer is final and calls onSubmit(state) (the
    // quizzes: an option chosen, every tile placed). The host then never auto-submits on
    // change, and a teacher's edit is marked only on those submits.
    submitsAnswers: false,
    // true when the first change after a submit makes it a draft again (click the line's Try again):
    // the host clears the run status and check, and ignores a repeat or an answer after a pass.
    retryClearsCheck: false,
    // What the teacher's own task panel shows: the answers ('solution') or the blank task
    // ('initial', for quizzes, whose teacher screen is often projected).
    previewState: 'solution',
    report: {
      typeFields: () => ({ taskType: 'activity', activityType: id }),
      normalizeSubmission: parseJsonSubmission,
      // Extra per-task summary fields for the session report (e.g. the confidence rating
      // distribution, per-blank failures).
      summaryFields: () => ({}),
    },
    printHtml: null,
    // Where this task's highlightTargets can show: (task) → 'all' (every device), 'touch' (touch
    // screens only; the tutor menu labels them so) or 'none' (the tutor menu offers none). The
    // Keyboard's depends on its mode (keyboardHighlightReach).
    highlightReach: () => 'all',
    ...def,
    fields: normaliseFields(id, def.fields),
    // Carry between lessons (see normaliseCarrySlot): null, or { id, extract, apply }.
    carrySlot: normaliseCarrySlot(id, def.carrySlot),
    // What a task's `highlight` field or the tutor's Highlight menu can make glow on this
    // activity's screen (src/shared/controlHighlight.js), the same { id, label, options?,
    // optionNames? } specs as a module's capabilities.highlightTargets (no panes). The UI marks
    // each control with data-highlight-target. [] (the default): `highlight` is an error.
    highlightTargets: validateHighlightTargets(id, def.highlightTargets ?? [], [], fail),
    completion,
    deserialize,
    // What is written to Firebase / teacherLive (default: the same as `serialize`, which is what
    // the device keeps). An activity holding private data (the classifier's drawings) overrides
    // it to send only a summary; `deserialize` must read both forms.
    serializeShared: def.serializeShared ?? def.serialize ?? jsonSerialize,
  })
}
