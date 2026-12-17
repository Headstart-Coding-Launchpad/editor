# Activities: Host, Data Flow and Write Rules

How a hosted activity (`taskType: 'activity'` + `activityType`, or a legacy quiz) runs in the
classroom. The plan
and the Workspace-module-vs-Activity decision test are in
[modular-activities-plan.md](modular-activities-plan.md); authoring pages are in
`docs/authoring/activities/` ([binary](../authoring/activities/binary.md),
[keyboard](../authoring/activities/keyboard.md), [mouse](../authoring/activities/mouse.md),
[classifier](../authoring/activities/classifier.md),
[next_word](../authoring/activities/next_word.md),
[real_or_ai](../authoring/activities/real_or_ai.md),
[station](../authoring/activities/station.md)). Quizzes are authored from
[quiz-tasks.md](../authoring/quiz-tasks.md).

Status: every activity in `src/activities/` runs through the host: Binary, Keyboard, Mouse,
Classifier, Next Word, Real or AI and Station, and the seven quizzes (`quiz_code_lines`, `quiz_confidence`,
`quiz_fill_blank`, `quiz_match`, `quiz_multiple_choice`, `quiz_poll`, `quiz_short_answer`; see
[Quizzes](#quizzes-legacy-activities)). The Builder authors every activity from the registry and
previews it through the host (see [Builder](#builder)), and YAML has the `type: <activity>`
shorthand. `code_arrange` is an activity **hosted by a workspace module** rather than by
`ActivityHost` (step 4.9, see [Code Arrange](#code-arrange-an-activity-hosted-in-a-module)); it has
no page of its own under `docs/authoring/activities/`.

## Pieces

| Piece | File | Job |
|---|---|---|
| Pure definition | `src/activities/<id>/definition.js` | Contract from `defineActivity.js`: `initialState`, `solutionState`, `serialize` / `deserialize` (tolerant), `serializeShared` (optional: the form written to Firebase / `teacherLive` / the attempt log, default `serialize`; an activity holding private data keeps it out, see the classifier), `storage`, `classifyChange`, `completion`, `showIt` (optional: `'side'` default or `'single'`, how Show it opens the activity's builds; use `'single'` for a big view; see `src/shared/showIt.js`), `passMessage` (optional: the student's pass banner text, default `Correct!`; set it on auto-completing activities where passing means finishing, not being right), `grade`, `isGraded`, `buildSubmission`, `badgeResult` (optional: `(task, state) → { core, tries, right, misses, … }`, a pure summary of a passing submission for the live badge rules; plain numbers, booleans and null only, never text the student typed; `state` is `deserialize` of the stored submission; see `docs/authoring/badges.md` → Activity badges), `getProgress`, `summarize`, `requires`, `touchFallback`, `teacherEditable`, `submitsAnswers`, `tileHighlights` (tutor "look again" tile highlights from StudentModal; see `src/shared/tutorTileHighlights.js`), `history` (typing history across lessons: `modes`, `results`, `shows`; see `src/shared/typingHistory.js`; the UI gets the pushed node as its `history` prop), `previewState`, `report` (`typeFields`, `normalizeSubmission`, `summaryFields`), `printHtml`, `validateTask`, `fields` (the task shape as data: `modeField`, task fields with `required` / `authored` / `values` / `modes` / `itemFields`; see `src/shared/fieldSpec.js`, listed by `lessons capabilities`). Node-safe (CLI, validation, reports, print). |
| Pure registry | `src/activities/registry.pure.js` | `getTaskActivity(task)` (unknown `activityType` / `quizType` → `unknown` fallback), `isHostedActivityTask` (ActivityHost tasks), `getModuleHostedActivity` / `isModuleHostedActivityTask` (activities with `hostModules`), `isLegacyQuizTask`, `allowsStudentBroadcast`. |
| UI | `src/activities/<id>/ui.jsx` | `{ StudentView, TeacherLiveView?, CardSummary?, ownsLayout?, BuilderEditor?, BuilderIcon?, builderHint?, builderConvert? }` (see [Builder](#builder)). Views are controlled: `state`, `onChange(nextOrUpdater)`, `onSubmit(state?)`, `readOnly`, `device`, `teacher`, `result` (`{ submitted, passed }` of the answer shown). |
| UI registry | `src/activities/registry.js` | Merges definition + UI (`getTaskActivityUi`, `getModuleHostedActivityUi`). Never imported by the CLI. |
| State hook | `src/app/hooks/useActivityState.js` | Owned by `useStudentCodeState` (exposed as `cs.activity`). All persistence, sync, grading, reset and teacher-edit rules. |
| Host | `src/activities/ActivityHost.jsx` | Chooses which state to show and applies the device rules. `ActivityView` is the presentational surface reused by the teacher. |
| Helpers | `src/activities/state.js`, `src/activities/device.js` | Reading serialised state (card summary, modal, broadcast); device badge; effective capabilities. |

`StudentView` routes an activity or quiz task to `LessonTaskContent` with `isActivityTask`, which
renders `ActivityHost` in the full-width quiz layout. Activity tasks are not code tasks
(`isCodeTask` is false): no Run, personal sandbox, share (`canTaskAllowSharing`), carry-through,
explainer rail or stage references.

## Data flow

```
ActivityHost ── state ──> <Activity>.StudentView
     ^                          │ onChange(next | prev => next), onSubmit()
     │                          v
     └──── cs.activity <── useActivityState
                                │ commit: save aux file (every change)
                                │ classifyChange(prev, next, task)
                                ├─ 'discrete'  → currentAnswer, debounced 300ms (always, live lesson)
                                ├─ 'continuous'→ currentAnswer, throttled 250ms, only while
                                │                session.activeStudentView === this student
                                └─ submit      → grade() → applyCheckFeedback,
                                                 writeStudentRun({ answer, status, checkPassed }),
                                                 logAttempt (graded activities)
```

Nothing new is stored in Firebase: the serialised state (JSON) goes on
`students/{id}/currentAnswer`, the same string field quiz answers use. The device's own copy (the
aux file) uses `serialize`; everything that leaves the device uses `serializeShared`, which
defaults to the same string. The classifier overrides it so its drawings never leave the device
(counts, trained and the test result only).

## Write rules (enforced once, in `useActivityState`)

- **Every change** is saved locally to the per-task aux file
  `headstart_{lessonId}_{taskId}___activity_state___{anonymousId}` as `{ content }`, through
  `createStudentPersistence` (an in-memory store in presentation and Builder preview).
- **Discrete** changes (a bit toggled, an item finished) write `currentAnswer` after a 300ms
  quiet period whether or not the teacher is watching, so every teacher card stays current.
- **Continuous** changes (keystrokes, typing a number) write `currentAnswer` at most every
  250ms and **only while the teacher is watching this student**. The watch is re-checked when
  the throttled write fires, so a trailing write never lands after the teacher stops watching.
- When the teacher starts watching, the latest state is flushed once.
- Leaving the task cancels pending mirror writes (a late write would land on the next task's
  card). Writes only happen in the live lesson phase; presentation tabs never write
  `students/…`.
- **Submit** (the activity's Check button, or an activity finishing itself): `grade(task,
  state)` → `applyCheckFeedback(passed, suggestion)` (the usual banner), then
  `writeStudentRun(id, { answer, status: 'submitted', checkPassed })` and, in the live lesson,
  `logAttempt` with `buildSubmission` and `teacherAssisted`. `completion: 'auto'` activities
  submit on the first passing discrete change, unless the UI submits final answers itself
  (`submitsAnswers`, the quizzes). `onSubmit(state)` with an explicit state (a quiz's "this
  answer is final") also saves that state and supersedes a pending teacher edit, without the
  debounced mirror write. `completion: 'none'` activities are never marked: only an explicit
  response is recorded (a confidence rating, logged with `passed: true`).
- The session sandbox keeps the quiz rules: answers and runs are mirrored there too, but no
  attempts are logged (in practice the sandbox shows the lesson's workspace, not the task).

## Teacher surfaces

- **StudentCard** summarises `currentAnswer` with the definition's `summarize` (e.g. `2/3
  correct`) plus a device badge (`describeActivityDevice`: touch screen / on-screen keyboard,
  read from the activity's own state).
- **StudentModal / StudentWorkspaceBody** render `ActivityView` read-only from `currentAnswer`.
  With **Edit answers** (only when `teacherEditable`), each teacher change calls
  `pushTeacherAnswerEdit` with the serialised state and `passed: true` only when the edited state
  grades as passed (otherwise `null`, like a partial quiz tile edit). The student's tab applies
  `teacherAnswerEdit` in `useActivityState`, marks the task teacher assisted, and reports a
  result only for a marked edit. The student's own next change clears the edit.
- **Stage** reset options for activities are `Start again` (`remoteResetAction: 'starter'` →
  `initialState`) and `Complete (show answers)` (`'complete'` → `solutionState`)
  (`buildStageOptions`). The `remoteResetPushedAt` already present when the tab first sees its
  student record is treated as history and never re-applied.
- **TeacherEditorPanel** shows the activity's solution state read-only, or the blank task for
  `previewState: 'initial'` (quizzes: the teacher's screen is often projected).
- The teacher's **advance override** (`canRecordAdvanceOverride`) is offered only for marked
  tasks: not for `completion: 'none'` or ungraded (`isGraded(task)` false) activities.

## Go Live

- Broadcasting a **student's** quiz or activity work is not offered (`allowsStudentBroadcast`):
  StudentModal hides "Go Live for All", `TeacherView.handleGoLiveForAll` refuses, and a student
  broadcast still running from an earlier code task stops publishing on these tasks
  (`canPublishTeacherLive`). A running broadcast can always be stopped.
- The **teacher's** own broadcast (Presentation View) publishes the serialised state as
  `teacherLive.answer` on every change (throttled) and when arriving on an activity task; a task
  change nulls `answer` first. Viewers read `displayAnswer` (`deriveStudentLiveDisplay`) and
  `ActivityHost` renders it read-only.

## Devices

`ActivityHost` compares the definition's `requires` (`physicalKeyboard`, `finePointer`, `hover`)
with `useInputCapabilities()` (media queries; a hardware keydown proves a keyboard):

| `touchFallback` | Missing requirement | Result |
|---|---|---|
| `virtual_keyboard` | physical keyboard | Notice + on-screen keyboard (`device.virtualKeyboard`); "I have a keyboard" override |
| `equivalent` | fine pointer / hover | Touch notice; the activity accepts touch equivalents (`device.touch`) |
| `block` | any | "Needs a keyboard / mouse" notice instead of the activity |

A touch-only device with no keyboard evidence counts as having no physical keyboard. Activities
record the device in their state (`state.device`: `touch`, `virtualKeyboard`, and `platform`
`mac` / `chromeos` / `windows` / `other` from `src/shared/input/platform.js`; per-item `source:
'virtual'`) so grading and the teacher badge need no extra Firebase field. The host passes
`device.platform` so activities name keys as the student's keyboard does.

## Quizzes (legacy activities)

Each quiz sub-type is an activity: `quiz_multiple_choice`, `quiz_match`, `quiz_fill_blank`,
`quiz_short_answer`, `quiz_confidence`, `quiz_poll`, `quiz_code_lines` (`src/activities/quiz_<type>/`), built with
`defineQuizActivity` in `src/activities/quiz/quizActivity.js`. Stored lessons are unchanged:
`resolve.js` maps `taskType: 'quiz'` + `quizType` (missing → `multiple_choice`) to the id, and each
definition carries `legacy: { taskType: 'quiz', quizType }`. An unknown `quizType` gets the
`unknown` fallback.

| | multiple_choice | match | fill_blank | short_answer | confidence | poll |
|---|---|---|---|---|---|---|
| State / `currentAnswer` | option id `"b"` | `{"p1":"p2"}` | `{"b1":"d1"}` (tile id) or typed text | free text | `"1"`..`"10"` | option id `"b"` |
| Final answer | option chosen | last tile placed | last tile (drag) / Submit (type) | Submit | rating chosen | option chosen (changeable) |
| `completion` / `isGraded` | on_submit / yes | auto / yes | auto / yes | on_submit / only with a `check` | none / no | none / no |
| Teacher "Edit answers" | no | yes | yes | no | no | no |

- Every change is discrete (debounced 300ms mirror, always); a final answer is submitted by the
  quiz UI (`onSubmit(answer, { passedOverride })`), so the host never auto-submits a quiz.
- Answers **persist** in the `__activity_state__` aux file (since 2.3b; before, a reload or
  task switch lost them). Only the answer comes back: the run status and banner start fresh.
- The UI (`src/activities/quiz/QuizActivityViews.jsx`) hosts the existing quiz components
  through `QuizTask` (`ownsLayout`: no activity header or frame); `CardSummary` renders the
  StudentCard answer (option, match/fill progress text, short answer, rating badge).
- Submissions, item progress, session-report fields (`{ taskType: 'quiz', quizType }`,
  normalised submissions, confidence `ratingDistribution`, poll `optionDistribution`, `pairFailures` / `blankFailures`) and
  print sections come from the definitions; `studentQuizContent.js`, `taskItemProgress.js`,
  `lessonReport.js` and `printLesson.js` are adapters over them, and their output is pinned
  byte-for-byte by the Phase 0 tests. Validation still runs the shared legacy rules
  (`legacyValidation.js`), which each definition's `validateTask` wraps.
- `quiz_code_lines` (click the line): state / `currentAnswer` is the picked line number `"3"`,
  or a JSON array `"[2,3]"` (pick order) for a two-line question. With one answer each tap is the
  final answer (`on_submit`, no Check); with several each tap is a discrete change and Check is the
  final answer (graded against `correctLines` in any order). Its UI is
  `src/app/components/quiz/CodeLinesQuiz.jsx` (via `QuizTask`); its lesson rules live in
  `quiz_code_lines/lines.js`, called by `legacyValidation.js`. Its definition sets
  `retryClearsCheck`: the first change after a Check (Try again) makes the answer a draft again,
  so `useActivityState` clears the run status and check (`writeStudentRun` with `status: null`,
  `checkPassed: null`, one write) and the tutor's view stops marking the new pick. Within one
  visit to the task, `submit` ignores another answer after a pass, or the same answer again (two
  quick taps), so neither logs an attempt; Try again, a tutor reset and leaving the task forget
  the last check, and a tutor's marked edit is never ignored.
- Quiz-only rules kept via `isLegacyQuizTask`: the feedback banner shows only for a quiz with a
  `check` or an auto-marked match / fill-in-the-gaps; the StudentModal hides the stage dropdown
  and Edit Code on quizzes.
- Each quiz sub-type's Builder editor is its `BuilderEditor` (moved unchanged from
  `QuizEditors.jsx`, now a thin re-export); the Builder's quiz preview still uses `QuizTask`
  directly.

## Code Arrange: an activity hosted in a module

`code_arrange` (`src/activities/code_arrange/`) is on the activity contract but runs inside its
host workspace module: the student assembles a program from tiles, and that program is the
python / html task's code, run and checked by the module exactly like any other code task. So it
declares `hostModules: ['python', 'html']`, and:

- `isHostedActivityTask` is **false** for it (it is not an ActivityHost task, `useActivityState`
  ignores it, and it stays a code task: Run, session sandbox, share, carry source, module
  lifecycle). `getModuleHostedActivity(task)` / `isModuleHostedActivityTask(task)` find it;
  `allowsStudentBroadcast` keeps student Go Live for it.
- `LessonTaskContent` renders the UI's `ModuleWorkspace` (`CodeArrangeTaskContainer`) in place of
  the module's StudentWorkspace. It is a thin adapter over `useStudentCodeState` (`cs`): each
  complete arrangement is pushed through `cs.handleCodeChange` (python) or `cs.handleFileChange`
  on the entry file (html), Run is `cs.handleRun`, and the teacher's remote Run, reset and stages
  are the module's.
- The arrangement itself keeps its legacy storage (no Firebase model change): the definition's
  `storage` (`__code_arrange_slots__` aux file), `serialize` / `deserialize` (a JSON slot map
  `{ slotId: tileId }`; anything else loads as an empty board) and `liveChannel:
  'codeArrangeSlots'` (`students/{id}/currentCodeArrangeSlots` on every placement, watched or
  not; `teacherLive.codeArrangeSlots` / `codeArrangeCursor` while broadcasting; the watch-start
  flush; `teacherAnswerEdit.codeArrangeSlots` for Edit answers). `studentStateField(definition)`
  (`state.js`) maps the channel to the student record field.
- Teacher surfaces: `TeacherLiveView` is the StudentModal board (from the live slot mirror,
  editable with Edit answers); `TeacherEditorPanel` shows the solution through the read-only
  `StudentView`. The StudentCard / StudentModal badge is `getProgress` ("X/N slots filled",
  `progressUnit: 'slots'`, never correctness).
- Validation still runs the shared legacy rules (`validateCodeArrangeTask` via
  `getLegacyTaskValidation`, then the host module's own `validateTask`); the definition's
  `validateTask` wraps the same rules. Reports keep `{ taskType: 'code' }` with the code
  submission (`report.typeFields`, `normalizeCodeSubmission`); `printHtml` prints nothing of its
  own. `grade` only answers "is this the authored arrangement" — the classroom marks it by
  running the program.
- The Builder offers it as the **Arrange** format where `availableIn(lesson)` allows (composed
  lessons only), converts with the UI's `builderConvert` and edits with its `BuilderEditor`; the
  module picker lists its `hostModules`.

## Builder

The Builder's task-format grid is **Code / Information / Quiz / Activity** (+ **Arrange** in
composed lessons, from `getModuleHostedActivityDefinitions()` and each definition's
`availableIn`). Everything past the grid comes from the registries, so a new activity needs no
Builder change:

- `getTaskFormat(task)` (`registry.pure.js`) picks the format; `TaskEditor` makes no inline
  task-type comparisons for quizzes or activities.
- **Quiz** shows the quiz-type picker (`getQuizActivityDefinitions()`: label from the definition,
  `BuilderIcon` / `builderHint` from the UI). Choosing a type calls the UI's `builderConvert`
  (`src/activities/quiz/quizBuilder.js`), which keeps the legacy `taskType: 'quiz'` + `quizType`
  shape and the fields the types share, exactly as before.
- **Activity** opens the gallery (`getGalleryActivityDefinitions()`: icon, label, description);
  nothing changes until one is picked. `convertTaskToActivity` (`src/builder/taskFormat.js`)
  keeps the common fields (`COMMON_TASK_FIELDS`: title, description, explainer, priority,
  authoring metadata…) and takes the rest from the definition's `defaultTask`, so fields of the
  previous format are stripped. Leaving an activity for another format also keeps only the
  common fields.
- `ActivitySection` renders the description field, the activity's `BuilderEditor({ task,
  onUpdate, lessonType })` and a student preview. Editors are built from
  `src/activities/ui/builderKit.jsx`: `useActivityValidation` runs the definition's
  `validateTask` and `splitValidation` shows each message next to the item or target it names
  (`Task n item i: …`), task-level messages at the top. An activity without a `BuilderEditor`
  shows a "edit this task in YAML" note.
- `ActivityPreview` (`src/activities/ActivityPreview.jsx`) plays the task through the real
  `ActivityHost` with in-memory state (kept per task while the page is open, restarted when the
  task is edited). Check grades with the definition and shows the verdict; **Start again** and
  **Show answers** load `initialState` / `solutionState`. Nothing is written to Firebase or
  localStorage.
- `TaskList` icons and tooltips come from the registry (activity emoji, "Binary activity",
  "Match quiz").

## YAML

`cli/yaml-converter.mjs` maps `type: <activity>` (any non-legacy definition's `yaml.type`) to
`taskType: 'activity'` + `activityType`, and exports known activities back to the shorthand
(placed right after `title`). An unknown `activityType` keeps its explicit fields; quizzes keep
`type: quiz`. A `type:` equal to the lesson type is still a code task.

## Live badges

An activity opts into badges with `badgeResult(task, state)` (default `null`). The live timeline
(`src/badges/liveTimeline.js`) calls it for each passing `attemptLog` entry and stores the answer
as the `attempt` event's `result`; the rules `firstInClassOnActivity` and `activityRoundPass`
(`src/badges/rules.js`) read it. Activities are found by id through `buildBadgeLessonIndex`
(`activityId`), never `lesson.type`. Because activities are marked as you go, the log holds the
state at the pass: a badge can only use what was in the submission then. A new field for a badge
goes in the activity state (loading an old save must still work, so read it as "absent = 0"),
stays out of `serializeShared` if it is large, and gets a test with the activity's others. Today:
Classifier (`core`, `tries`, `right`, `misses`, `taught`, `readyAt`), Next Word (`core`, `tries`,
`right`, `ownWords`, `generated`), Real or AI (`core`, `tries`, `right`), Keyboard (`core`,
`tries`, `accuracy`, `missed`), Mouse (`core`, `tries`, `misses`).

## Reports

`lessonReport.js` reports every hosted task through its definition: quizzes keep
`{ taskType: 'quiz', quizType }` (unchanged, pinned by the Phase 0 tests); activities report
`{ taskType: 'activity', activityType }` (they reported as code before 2.4). The default
`report.normalizeSubmission` parses the JSON attempt submission back into the state object.
Activities also get `itemProgress: { correct, total }` per student (from the latest attempt,
via `getProgress`) and `avgItemProgress` (mean share of items right) in the task summary;
`TeacherReportModal` shows "2/3 items right" and "…, 75% of items right".

## Carry slots

An activity can be carried between lessons for a roster-matched student (the station is the first user; `docs/architecture/station-activity.md`). It declares `carrySlot` on `defineActivity`:

```js
carrySlot: {
  id: 'station',                    // lowercase identifier, names the roster work `slot__station`
  extract: (state) => ({ v: 1, scene: state.scene }),   // what is saved (null: nothing to save yet)
  apply: (task, carried) => fullState,                  // the state a task starts from
}
```

It reuses the tutor-mediated roster route of `carryCodeFromLesson` (`src/shared/roster/crossLessonCarry.js`); students never read or write Firestore:

- **Save.** `collectRosterWorkCandidates` (`rosterWorkChanges.js`) offers, for each matched student on the class's current slot task, `extract(deserialize(currentAnswer))` under the fixed work id `slot__<slotId>` (`makeRosterSlotWorkId`, not lesson/task keyed: the latest wins). `useRosterWorkSaver` debounces and hashes it like any roster work (kind `activity_slot`).
- **Load.** A slot task is a carry (`getCrossLessonCarry`: `kind: 'activity_slot'`, no source lesson or task), so `collectCarryInboxRequests` / `useCarryInboxWriter` / `fillCarryInbox` read `slot__<slotId>` for each matched, joined student as soon as they are matched and write the inbox entry (`kind: 'activity_slot'`) and the status (`found` | `none`). The tutor's hold chip and "Use the starter" work unchanged.
- **Student.** `useStudentCodeState` runs `useCrossLessonCarry` for the task (own state = the activity's aux file exists). A live student with none holds: `LessonTaskContent` shows `CarryHoldNotice` ("Fetching your saved work…") instead of the activity. On `found`, `useActivityState` sets the state to `carrySlot.apply(task, carried)` and saves it as their own (a reload never waits again). On `none` / `starter` / `missing` it stays `initialState(task)`. Solo, the presentation window, the Builder preview, sandboxes and "No class" sessions never wait.
- Rules: `carryInbox` accepts `kind: 'activity_slot'`; sizes are capped as for code. No localStorage scan across lessons.

## Highlight targets

An activity may declare `highlightTargets` on `defineActivity`, the same specs as a module's
`capabilities.highlightTargets` (`{ id, label, options?, optionNames?, example? }`, no panes),
so a task's `highlight` field and the tutor's Highlight menu can make one of its controls glow
(`src/shared/controlHighlight.js`). A hosted activity task's scope is `activity:<id>`
(`highlightScopeForTask`); every function there that takes a module type takes the scope too.
StudentView runs the highlight for such a task outside the sandbox (no reveal panes), and
StudentModal / TeacherView list its targets, filtered by the activity's optional
`highlightReach(task)` (`'all'` by default, `'touch'` labels them "(tablets only)", `'none'` offers
none; `tutorHighlightTargets`). The UI marks each control with
`data-highlight-target`. Only the Keyboard declares any (`key:<key>`, `keyboard/keyTargets.js`,
request 133); `highlight` on another activity is an error ("the <activity> activity has no
highlight targets").

## Unknown activities

A task whose `activityType` this bundle doesn't know resolves to the `unknown` definition: the
host shows a friendly "not available" notice, it is never graded (`completion: 'none'`), and the
teacher cannot record an advance override for it. Validation reports it as an error, so it only
reaches students from a lesson authored against a newer version.

## Adding an activity

Start from the kit rather than by hand. Claude Code's `new-activity` skill
(`.claude/skills/new-activity/SKILL.md`) walks the whole loop, from an authoring request to the
real-browser checks.

```bash
npm run new:activity -- <id> "<Label>" [--category computing|digital_skills|quiz|code] [--dry-run]
```

`scripts/new-activity.mjs` copies `src/activities/_template/` into `src/activities/<id>/`,
replacing the placeholders (`template_activity`, `TemplateActivity`, `Template Activity`), and:

- adds the definition import to `registry.pure.js` (before the `unknown` fallback in
  `ACTIVITIES`) and the UI import to `registry.js` (`ACTIVITY_UIS`);
- writes `docs/authoring/activities/<id>.md` from `_template/doc.md.tmpl`, with a complete
  example lesson that passes CLI validation;
- adds the `docs/README.md` index entry, `docs/CODEBASE_MAP.md` rows and a `### <Label>`
  section in `docs/authoring/validation-errors.md` for the starter messages;
- prints the next steps.

It validates the id (lowercase identifier, not reserved, not already used), refuses to
overwrite any file, works out every edit before writing anything, and `--dry-run` prints the plan
(created files, and the lines added to each updated file) without writing. The untouched
scaffold is a working "type the answer" activity, so `npm test`, `npm run docs:check`, ESLint,
`npm run format:check` and `npx vite build` pass straight after it runs; every place to change
is marked `TODO(new-activity)`. `_`-prefixed folders are skipped by the registry, interface and
validation-doc tests, and the template's StudentView click-through skips itself until the
activity is registered. The generator is tested by `scripts/__tests__/newActivity.test.mjs`.

Then, in the new folder:

1. `<id>.js` (pure logic: validation, solutions, grading, hints) and `definition.js` (the
   contract above; `activityInterface.test.js` checks it). Classify changes carefully: anything
   per-keystroke or per-pointer-move must be `'continuous'`. Set `requires` / `touchFallback`.
2. `ui.jsx`: keep controls ≥ 44px, keyboard accessible, and honour `prefers-reduced-motion`
   (`act-` CSS namespace, `docs/UI_STYLE_GUIDE.md`).
3. Tests: pure tests, UI tests with `src/test/activityUiHarness.jsx`, and the real `StudentView`
   click-through (`__tests__/studentView.test.jsx`).
4. Rewrite `docs/authoring/activities/<id>.md` (keep a complete example; validated by
   `authoringDocExamples.test.js`) and the activity's rows in `validation-errors.md`; add a
   CHANGELOG entry.
5. Verify pointer, drag, keyboard and touch behaviour, and the teacher surfaces, in a real
   browser — jsdom can't.

Workspace modules have the matching kit: `npm run new:module -- <type> "<Label>"` and the
`new-module` skill ([lesson-type-modules.md](lesson-type-modules.md#adding-a-module)). Both
generators share `scripts/scaffold-utils.mjs`.
