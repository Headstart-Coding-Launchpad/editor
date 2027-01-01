# TESTING.md — Head Start Coding Classroom REPL Platform

Testing strategy, tool choices, and conventions. Read this before writing or modifying any tests.

---

## Tool Choices

| Concern | Tool | Reason |
|---|---|---|
| Test runner | **Vitest** | Native Vite integration — zero config overhead, same transform pipeline as dev/build |
| DOM environment | **jsdom** | `modules/checks.js` exercises `querySelectorAll` / CSS style reads; jsdom is more complete than happy-dom for this |
| Component/hook testing | **@testing-library/react** | Tests behaviour not implementation; natural event simulation |
| E2E | **Playwright** | The child's flows run on the no-session `#/shot` page (no Firebase), so they need no emulator and run in CI on every push. The pretend class (a tutor and two students) runs on the local Firebase emulators: `npm run test:class` |
| Coverage | **Vitest built-in (v8)** | No separate Istanbul setup needed |

---

## Three Test Layers

### Layer 1 — Unit Tests

**What:** Pure functions and utilities with no React or external dependencies.

**Files to cover:**

| File | Key targets |
|---|---|
| `src/modules/checks.js` | `evaluateSingleCheck` (all 37+ check types dispatched via module evaluators), `evaluateCheckResults`, `normalizeChecks`, `checkRequiresRun`, `checkAllowedForSubmit` |
| `src/shared/checkHelpers.js` | `wildcardContains`, `wildcardEquals`, `normalizeOutput`, `normalizeExactOutput`, `countOutputLines`, `parseCheckValue`, `deepEqual` |
| `src/shared/taskUtils.js` | `flattenTasks`, priority helpers, stage role/reveal helpers, estimated-duration helpers, `findTaskById`, `findGroupForTask`, `getProgressItems`, `updateTaskInTasks`, grouped-task title normalization |
| `src/shared/codemirror.js` | `getTabSize`, `getLanguageExtension`, `createBaseExtensions` |
| `src/shared/CodeEditor.jsx` | `errorLineField`/`setErrorLine` StateField set/clear behaviour, tested against an `EditorState` directly (no EditorView/DOM — see "What NOT to Test") |
| `src/modules/html/iframe.js` | `getMime` (pure lookup), `buildIframeSrc` string-rewriting logic (mock Blob + URL.createObjectURL), `resolveIframeErrorLocation` runtime-error → `{file, line}` mapping (inline-script offset, external-script direct mapping, stale-loadId/unrecognised-filename rejection) |
| `src/modules/python/pyodide.worker.js` | `formatPythonError` traceback → `{ text, line }` parsing (innermost `<student>` frame, no-frame fallback) — the only export from this file that's unit-tested; see the coverage-exclusion note below |
| `src/shared/assetPaths.js` | Absolute asset URL encoding and base-path handling |
| `src/shared/storageAssets.js` | Firebase Storage folder inventory merged with optional schema metadata |
| `src/shared/workspaceData.js` | Scratch state parsing/cloning and decoded HTML file conversion |
| `src/shared/launchpadCodeFile.js` | `.launchpad` Python code-file creation, parsing, schema validation, and filename generation |
| `src/shared/topicLibrary.js` | Topic normalization/search, wiki-link expansion and builder link suggestion detection |
| `src/shared/topicAudit.js` | Topic-link parsing across draft/final/grouped tasks, proposal matching, unused proposals, and stage/publication blocking |
| `src/shared/lessonService.js` | Firestore lesson fetch/list helpers, including static JSON fallback for unavailable lesson reads |
| `src/builder/lessonUtils.js` | Lesson validation messages and exported task JSON normalisation |
| `cli/structured-input.mjs`, `cli/yaml-converter.mjs` | JSON/YAML file-extension handling, stdin auto-detection, lesson YAML shorthand conversion, and lesson YAML round-trip preservation |
| `src/app/studentStorage.js` | Exact localStorage key formats plus saved task/file snapshot reads and writes |
| `src/app/studentTaskContent.js` | Student saved-work and carry-through selection precedence across Python, HTML, Scratch, filesystem, and electronics |
| `src/app/studentLiveDisplay.js` | Teacher-live viewing eligibility, displayed workspace selection, and live HTML file conversion |
| `src/app/studentCodeExports.js` | Browser-saved Python task selection for individual/all-code backups |
| `src/app/teacherLivePayload.js` | Decoded teacher-live payload construction from a student snapshot |

**Placement:** `src/modules/__tests__/checks.test.js`, `src/shared/__tests__/taskUtils.test.js`, etc.

**Coverage target:** 90%+ line coverage on `modules/checks.js` and `taskUtils.js`; 80%+ on `iframe.js`.

---

### Layer 2 — Component / Integration Tests

**What:** React hooks and UI components tested with @testing-library/react. Mock all external dependencies (Firebase, localStorage, Web Workers, matchMedia) at the module boundary.

**Files to cover:**

| File | Key scenarios |
|---|---|
| `src/shared/useIsMobile.js` | Renders correctly at mobile/desktop breakpoints; responds to matchMedia change |
| `src/app/hooks/useIdentity.js` | Creates identity on first use; restores from localStorage; `createIdentity`, `updateTimestamp`, `updateDisplayName` methods; handles corrupted JSON gracefully |
| `src/app/hooks/useSession.js` | Firebase methods mocked — test that correct Firebase calls are made for each teacher/student action |
| `src/shared/fileKeys.js` | `encodeFileKey`/`decodeFileKey` helpers for Realtime Database-safe file keys |
| `src/app/views/LandingPage.jsx` | Renders; navigates to `/lesson/:id` on submit |
| `src/app/views/CodeFileWorkspace.jsx` | Opens a validated `.launchpad` task list, switches tasks, runs code through the shared Python runtime, and warns learners to download edits |
| `src/app/components/WaitingRoom.jsx` | Title and description rendering; animated dot progression |
| `src/app/components/JoinChoiceScreen.jsx` | Session-state message variants; Wait/Solo callbacks |
| `src/app/components/NameEntry.jsx` | Submit with unique name; duplicate-suffix confirmation step; solo link; waiting-room mode |
| `src/app/components/ExplainerPanel.jsx` | Collapsible toggle; aria-expanded; non-collapsible mode; content passes to MarkdownRenderer |
| `src/app/components/CopyCodePanel.jsx` | Renders task `copyCode` only when non-empty; preserves whitespace; blocks copy/selection-adjacent browser actions |
| `src/app/components/SupportStagePanel.jsx` | Renders the current opt-in stage or complete-solution reference; hides content until revealed; blocks copy/selection-adjacent browser actions |
| `src/app/components/IframePreview.jsx` | Displays iframe console entries and reports runtime errors (with `filename`/`lineno`/`loadId` location) to the student support-stage flow and error-line highlight |
| `src/app/components/TopBar.jsx` | Solo/Live/Sandbox badge logic; displayName visibility; right slot; desktop mode |
| `src/app/components/TaskProgressDots.jsx` | Renders past/current/locked dots; click on past dot fires callback; locked dot is not clickable |
| `src/app/components/CheckFeedbackBanner.jsx` | Renders pass state; renders fail + hint; renders "see complete code" when unlocked; floating-popup close button and 45s auto-dismiss timer; help pointer text on fail only |
| `src/app/components/QuizTask.jsx` | Multiple-choice renders all options; selecting an answer fires callback; match/fill-blank drag interactions |
| `src/app/components/InformationTask.jsx` | Information/introduction content and duration rendering |
| `src/app/components/SessionEndedScreen.jsx` | Session-end browser-storage warning and all-code backup action |
| `src/app/components/TeacherTimers.jsx` | Elapsed/countdown rendering and expired task state |
| `src/app/components/TeacherSessionControls.jsx` | Navigation, share-link callbacks, and state-specific teacher session actions |
| `src/app/components/EditLessonModal.jsx` | Role-based footer actions (teacher: session-only; admin: session-only + permanent), save validation gate, active-task delete confirmation; builder's `TaskList`/`TaskEditor`/`GroupEditor` are stubbed at the module boundary |
| `src/modules/filesystem/FilesystemTask.jsx` | Folder navigation, image preview rendering, and browse interaction callbacks |
| `src/modules/arcade/ArcadePreview.jsx` | Does not create a game iframe until Run is chosen; console remains available for runtime output and errors |
| `src/modules/arcade/design.js` | Normalises portable pixel/map data, produces generated image assets, and emits tilemap Python with properties and object spawns |
| `src/shared/markdown.jsx` | `MarkdownRenderer` renders headings, tables, code fences, callouts and topic-library interaction; `InlineMarkdown` renders inline-only |
| `src/builder/components/ExplainerEditor.jsx` | Markdown topic picker and recognised-term link prompt |
| `src/builder/App.jsx` | Shows restore prompt when localStorage has saved lesson; auto-saves on lesson change; `beforeunload` fires when dirty |

**Placement:** `src/app/hooks/__tests__/`, `src/app/components/__tests__/`, `src/app/views/__tests__/`, `src/shared/__tests__/`, `src/builder/__tests__/`

**Mock strategy:**

```js
// Firebase — vi.mock at top of test file
vi.mock('firebase/database', () => ({ ref: vi.fn(), onValue: vi.fn(), set: vi.fn(), update: vi.fn(), remove: vi.fn(), onDisconnect: vi.fn(() => ({ set: vi.fn(), remove: vi.fn() })) }))

// localStorage — use the jsdom built-in; reset between tests:
beforeEach(() => localStorage.clear())

// matchMedia — inject into window before tests
Object.defineProperty(window, 'matchMedia', { value: vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) })

// crypto.randomUUID
vi.spyOn(crypto, 'randomUUID').mockReturnValue('test-uuid-1234')

// Blob + URL.createObjectURL
global.URL.createObjectURL = vi.fn(() => 'blob:mock')
global.URL.revokeObjectURL = vi.fn()
```

**Coverage target:** 70%+ branch coverage on hooks; 80%+ on components.

#### `useStudentCodeState` characterization suite

`src/app/hooks/__tests__/useStudentCodeState.*.test.js` (`load`, `changes`, `run`, `reset`, `sandbox`, `live`, `persistence`) pins the hook's current behaviour for all eight module types ahead of the module-registry refactor (`docs/architecture/modular-activities-plan.md`, step 0.2): exact localStorage keys and JSON records, and the exact arguments passed to the session writers (`writeStudentRun`, `writeStudentCode`, `logAttempt`, `updateTeacherLive`, …). Treat a failure there as a behaviour change to confirm, not a test to update casually.

- **Harness:** `src/test/studentCodeStateHarness.js` — `renderStudentCodeState({ lesson, currentTaskId, phase, session, teacherPresentation, previewMode, … })` renders the hook with every writer as a `vi.fn` (`h.writers.*`), feeds composed lessons through `getEffectiveLessonForTask` like `StudentView`, and exposes `update` / `updateStudent` / `updateSession` for re-renders; plus storage-key helpers (`taskKey`, `fileKey`, `personalSandboxKey`), `mockModuleRun(type, script)` and `mockHtmlPreview()`.
- **Module mocks:** `src/test/studentCodeStateMocks.js` holds dependency-free `vi.mock` factories (Pyodide, `useTypeAssets`, `useLessonStorageAssets`); each test file declares the three `vi.mock` calls itself.
- **Fixtures:** `src/test/fixtures/studentCodeStateLessons.js` — one lesson per module type (starter / stage / complete content all distinct, a carry task) plus a composed lesson.
- **Known bugs** are recorded with `it.fails(...)`; when a fix lands the test starts passing and Vitest fails it, so flip it to `it(...)` in the same PR.
- **Generic work slot:** `useStudentCodeState.workSlot.test.js` covers what the slot adds on top of the pinned bytes (plan step 4.3): a composed lesson switching python → filesystem → desktop → filesystem never publishes, mirrors or shares the previous module's work, and handlers read the work they have just set (`workRef`), e.g. Desktop's change-then-interaction in one event. `src/modules/__tests__/moduleWorkSlot.test.js` holds the `checking` / `workSlot` definition groups to their `defineModule` rules. `useStudentCodeState.codeWorkSlot.test.js` covers the code modules on the slot (plan step 4.4): a composed python → arcade → electronics → python lesson never publishes a leftover code, design or file map; `handleRun` dispatches on `capabilities.run` (runtime / preview / nothing for workspace and none modules); and `runWithRuntime` stopping mid-run (Stop, a task change, and an Electronics circuit update read back at once and saved on stop). `src/modules/__tests__/moduleRunCapability.test.js` pins each module's `capabilities.run` and `runResult` and their agreement with the UI half's `runtime`. `useStudentCodeState.filesScratchWorkSlot.test.js` covers html and scratch on the slot (plan step 4.5): a composed python → html → scratch → html lesson never publishes (or shares) a leftover code, file map or active file; a Scratch workspace's unmount flush after the lesson moved on is saved to its own task without replacing the new module's work; html's preview iframe is only built by Run (file edits, tab changes and `handleWorkChange` never rebuild it); `handleWorkChange` saves only a files module's changed files; and Scratch's `reportRun` path (reported or saved work, suggestion else first hint, pushed restores never set as reported work).

#### Module parity and click-through safety net

Both suites iterate the module registry (`getLessonModules()`), so registering a new module type makes them fail until the rest of the app knows about it.

- `src/modules/__tests__/moduleTypeParity.test.js` checks every registered type against each hand-maintained type list/map outside the registry (`LESSON_MODULE_TYPES`, `PLAYGROUND_LESSON_TYPES`, `SIDE_EXPLAINER_TYPES`, `MODULE_PANES_TYPES`, `TEACHER_LIVE_REFERENCE_TYPES`, TeacherView sandbox branches, `STAGE_OPTION_METADATA`, `TASK_CARRY_FIELDS`, label maps, `editorOptions`, `deriveTaskContext` flags) and the per-module docs. A type missing from a list must have an entry in the `KNOWN_GAPS` allowlist at the top of the file (`Drift:`, `Intentional:` or `Implicit:` plus a reason); an entry that is no longer a gap also fails, so the allowlist only shrinks. Private (non-exported) literals are read from source text with `src/modules/__tests__/helpers/sourceLiterals.js`, not by exporting them. `moduleInterface.test.js` holds every registered module to the module contract. `moduleDefinitions.test.js` also requires every contract v2 `lifecycle` / `storage` / `wire` hook, and `moduleContract.test.js` compares those hooks with verbatim copies of the inline branches they replaced and round-trips each storage adapter against the exact record shapes in `docs/agents/runtime-model.md`; `src/app/hooks/__tests__/createStudentPersistence.work.test.js` proves `saveWork` / `saveSandboxWork` write the same localStorage keys and bytes as the named per-type savers.
- `src/app/views/__tests__/StudentViewModules.test.jsx` renders the real `StudentView` for each module plus a composed Python → Filesystem lesson and clicks the primary action (Run/Stop for Python, Turtle, Electronics and Arcade; Run for HTML; New Folder for Filesystem and Desktop; the green flag for Scratch). It asserts the `writeStudentRun` payload and that no error, unhandled rejection or React error was raised. Only the Pyodide worker, the HTML/Arcade iframe builders and Firebase-backed hooks are mocked; module `StudentWorkspace`s, `useStudentCodeState` and Blockly are real, and jsdom's missing Range rects and canvas 2D context are shimmed. It catches the "passed unit tests, crashed on the first Run click" class of bug, such as a module falling into the wrong `handleRun` branch.

---

### Layer 3 — E2E Tests (Playwright)

**What exists today:** `e2e/` has five spec files and 49 cases, and CI runs all of them. Most drive
what a child does on the no-session `#/shot` page (`src/app/views/ShotView.jsx`, the page `hsc
lessons screenshot` uses): `e2e/fixtures/shot.js` (`openShot`) hands a made-up lesson from
`e2e/fixtures/lessons.js` to the page before it loads, so Pyodide, CodeMirror, Blockly, the task
slide and the quiz cards are the real ones, StudentView runs in preview mode, and nothing is read
from or written to Firebase. Each flow also fails on any uncaught page error.

| File | Cases | What it checks |
|---|---|---|
| `e2e/smoke.spec.js` | 2 | The landing page shows the lesson-code form. The login page shows the sign-in form. |
| `e2e/student-flows.spec.js` | 4 | Python: a wrong Run shows the check's hint, the right one prints and shows Correct! (Pyodide from its CDN). Changing task: Next opens the quiz with the Python task gone after the slide, Previous brings the typed code back. Quiz: a wrong card shows its feedback, the right one Correct!. Lesson complete: Next after the last task shows the celebration. |
| `e2e/scratch-flows.spec.js` | 5 | Calm Scratch with the palette closed: Run moves the cat (x in Sprite settings) and passes. A block dragged out of the palette lands under the pointer and stays. Opening and closing the palette keeps the script still. A script dropped where the closed palette opens stays put (fails without 9e27624a). Next/Previous between Scratch tasks keep the explainer column filled (fails without 61a2cbbb). |
| `e2e/scratch-room.spec.js` | 40 | The roomier Scratch screen, by mouse and touch at 1271x715, 1366x768, 1024x768 and 768x1024: the block list tucks away once a block from it lands and nothing in the script moves, then or when it reopens; a block dropped on the open list is deleted; the task card folds sideways and back with the script still (at 1271 and at 1024, where the blocks change size too), never replaying a fail or Correct! already read in the card; Make a Variable, two sprites, Reset Blocks, a task change and `scratchPaletteClosed`. Side by side: a longer hint shows in full, the card growing for it; a hint and steps too long for the screen share it and each show a ▼; the category colours are outlined buttons their words fit; a script built at the left is clear of the reopened list. Portrait: a short hint under long steps shows in full. |
| `e2e/explainer-real-blocks.spec.js` | 1 | Scratch fences in an explainer are drawn by Blockly and match the workspace's own forever block (size, C-block indent), a fence with an unknown line shows as plain text, no duplicate ids. |

**In CI:** the `smoke` job in `.github/workflows/ci.yml` runs `npx playwright test` (every spec)
in Chromium on one worker, with 2 retries. A failure uploads `test-results/` (screenshots and
retry traces) as the `playwright-report` artifact.

**Run locally:** `npx playwright test --workers=1` (or one file, e.g. `npx playwright test
e2e/scratch-flows.spec.js --workers=1`). Needs Chromium (`npx playwright install chromium`).
On a busy PC keep to one worker. Add a flow by adding a task to a fixture lesson and a test that
opens it with `openShot`; find controls by role, text or `data-testid`, and measure Blockly
blocks with `svg.blocklySvg g.<opcode>` (the palette is `svg.blocklyFlyout`).

**Flows still to cover:**

| Flow | Why critical |
|---|---|
| **Solo student, HTML lesson** | Edit files, Run, the iframe renders; verifies the virtual filesystem and Blob URL pipeline |
| **Lesson builder, create and export** | Choose lesson type, add a task, add a check, validate, download JSON |

**Firebase-dependent flows** go in the pretend class (next section). Still to cover there: remote
reset, Go Live, ending a session and restarting it.

**Placement:** `e2e/` at the project root; shared helpers and fixture lessons in `e2e/fixtures/`.

**Config:** `playwright.config.js`. It always starts its own Vite dev server on port 5179
(`reuseExistingServer: false`) with a demo Firebase config (`DEMO_FIREBASE_ENV`). Vite prefers
variables already in the environment over a `.env` file, so a run can never reach the live project
or reuse someone else's dev server. Screenshots on failure, traces on the first retry, 1 retry
locally and 2 in CI, Chromium only, one worker in CI.

---

### The pretend class (two-sided browser tests)

`npm run test:class` runs a whole class in real Chromium: one tutor and two students, each in a
browser of their own, on the local Firebase emulators with the real security rules. Use it for
anything that needs both sides: what the tutor sees of a student, what reaches students when the
tutor acts, and work that could be lost on the way.

**Needs:** Java 21 on PATH (`java -version`), `firebase-tools` installed globally, and Chromium
(`npx playwright install chromium`). The command starts the emulators (auth 9099, database 9000,
firestore 8080, storage 9199) and its own Vite dev server (5180), and stops them afterwards. Don't
run it with `npm run test:rules`: they use the same ports. The CLI may print "Your credentials are no
longer valid"; a `demo-` project needs no login, so ignore it. Not in CI yet.

One file or one test: `npm run test:class -- safety`, `npm run test:class -- -g "reload"`. On a
failure, `test-results/` has a picture of each person's screen and a trace.

| File | What it checks |
|---|---|
| `e2e/class/flows.class.js` | Both students join by the class link and the tutor sees them. Code shows in the Student View as it is typed, with nothing run, and only for the student being watched. A pass changes that student's status and nobody else's. The class moves on together and the first task keeps its code. A reload gives the student their own code back. |
| `e2e/class/reload.class.js` | What a reload gives back by kind of task: quiz answers, Scratch blocks, and Turtle, Arcade, web page and carried Python code typed on in this class (a web page in solo too). **Known bug:** an unsent short answer is not kept in the browser. |
| `e2e/class/comeback.class.js` | Own code comes back after closing the tab and opening the class link, after Back then Forward, and when the class returns to a task worked on before a reload. |
| `e2e/class/rejoin.class.js` | The class link works after the tutor reloads, after their connection drops for a moment, after one of two dashboard tabs closes and during their sandbox, and closes when the session ends with two tabs open. |
| `e2e/class/removed.class.js` | The same name on a second device (works). **Known bugs:** a removed student comes back with no name on the tutor's list; students stay on the end screen when an ended class is restarted. |
| `e2e/class/scratchRoom.class.js` | While a Scratch student's block list tucks away and their task card folds, the script in the tutor's Student View and on a student's screen in the tutor's Go Live stays still; the tutor's Show Instructions opens the folded card. A tutor's new hint opens it too, readable in full, once per hint. |
| `e2e/class/tutorEdit.class.js` | After a reload a tutor's finished edit replaces neither what the student typed after it nor the lesson's first task. |
| `e2e/class/lateRun.class.js` | A slow run is stopped when the class moves on (works). **Known bug:** a run result that arrives late shows as a pass of the next task on the tutor's screen. |
| `e2e/class/trouble.class.js` | Work done offline arrives later, and a new token or a second sign-in leaves the dashboard alone (both work). **Known bugs:** a run the database refuses is dropped in silence; a full browser storage replaces the page with "Something went wrong" when the class moves on. |
| `e2e/class/roblox.class.js` | A Roblox class with one child in the Studio panel (its writes over REST, as `docs/architecture/roblox-panel.md`) and one on the website: the class code, ticks, stuck, on it, says done, the quiz marked, and the code gone at End Session; and the panel's quizzes, written hint, slides and a badge beside a child on the old 1.0 panel; a child's script and check, live in the tutor's window; and the tutor pointing at a line, from sent to changed. `SHOT_DIR=folder` saves pictures. |
| `e2e/class/deck.class.js` | Linking a pretend Stream Deck by its code in Admin > Accounts (wrong and old codes refused) and unlinking it. A class and a recording run from it (`dev/pretend-deck/`), with a pretend OBS: every key, a name on its key and off it again, nothing left after the class ends or its tab closes, and nothing written with no deck linked. Pictures of the keys land in `test-results/`. With `DECK=plugin` the same tests press the keys of the real plugin (below). |
| `e2e/class/liveRecording.class.js` | A class recorded with a pretend OBS, from the top row and the deck: what records and what pauses it, a child's work and names kept out of the presentation, a forgotten pause, a reload, the times in the report, and the report saying what was not filmed; and OBS closed or on another scene. `SHOT_DIR=folder` saves the pictures. |
| `e2e/class/safety.class.js` | The real rules refuse a student's forbidden writes (Realtime Database and Firestore `london`) and allow their own. A browser in the class cannot reach the internet, by request or WebSocket. |

**The Roblox Studio plugin** has no browser to run in. `node tests/roblox/run.mjs path/to/luau.exe`
runs its real Lua through a class in a pretend Studio: joining, building the start, sending scripts,
**Check my work**, the tutor's hint and the class moving on, with the internet dropping once. Run it by
hand when `public/roblox/LaunchPad.lua` changes, with Roblox's own `luau` (github.com/luau-lang/luau,
Releases; not a dependency, so CI does not run it). Real Studio still needs
`docs/roblox/studio-checklist.md`.

**The Stream Deck plugin** runs in the same tests, as its own process inside a pretend Stream Deck app
(`stream-deck/test/app.js`). Once: `npm install` in `stream-deck/`. Then `npm run build` there after
each change, and `DECK=plugin npm run test:class -- deck.class` here (PowerShell:
`$env:DECK = 'plugin'` first). That build knows only the emulators.

**Why it cannot touch the live project:** the project is the made-up `demo-hsc-test`. The app uses
the emulators only when `VITE_FIREBASE_EMULATORS` is set on a dev server with a `demo-` project id;
set anywhere else, `src/shared/firebase.js` throws before Firebase starts, and a production build
without the flag has none of that code. Chromium is told it can look up no host but this machine and
Pyodide's CDN, and every other request is refused, listed in `classroom.outside`, and fails the test.
(Three known extras are stopped without failing it: the app's Google Fonts stylesheet, Blockly's
default sounds and pictures, and the test picture Firestore asks Google for when it is offline.) Cloud Functions are not
emulated, so Admin > Accounts' account actions cannot be tested here.

**Add a scenario:** write a test in a `*.class.js` file in `e2e/class/` (that ending keeps it out of
`npm run test:e2e` and vitest).

```js
import { test, expect } from './classTest.js'

test('a run still shows when the tutor opens the student later', async ({ classroom }) => {
  const { tutor, one, two } = await classroom.start() // everyone on the first task
  await one.typeCode('print("Hello")')
  await one.run()
  await tutor.openStudent('Student One')
  await expect(tutor.studentCode).toContainText('print("Hello")')
})
```

- Every test starts from empty emulators, one tutor account and the lesson in `e2e/class/lesson.js`.
  For another lesson, pass it: `classroom.start(myLesson)`. For another order of arrival, use
  `classroom.tutor()` and `classroom.student('Student One')` yourself. `test.use({ tutorRole: 'admin' })`
  makes the tutor an admin account.
- `tutor`, `one` and `two` have what a person does (`typeCode`, `run`, `lookBackAt`, `moveClassTo`,
  `openStudent`, `closeStudent`, `editCodeOf`, `removeStudent`, `endSession`, `restartSession`,
  `reload`, `reopenLink`) and `page` for the rest. A lost connection is
  `one.page.context().setOffline(true)`; a closed tab is `one.page.close()`.
- To tell hidden work from lost work, compare the screen with `one.savedWork(lessonId, taskId)`,
  what that browser has stored for the task.
- Assert what is on a screen. Use `readDatabase(classroom.sessionPath + '/students')`
  (`e2e/class/emulators.js`) only for what no screen shows. Wait on something visible, never a
  fixed time. After a task change, call `expectTask(title)` first: the old task stays on the page
  while the new one slides in.
- A flow that shows a product bug keeps its real assertion, with `test.fail(true, 'why')` on the line
  before it, until the bug is fixed. Its pictures are kept in `test-results/` like a failure's.

---

### Activity click-through tests

Activities are tested in jsdom with the real `StudentView`, not in Playwright. The helpers live in `src/test/`:

- `activityUiHarness.jsx` exports `renderActivityUi`, which renders an activity's view inside the host.
- `activityBuilderHarness.jsx` exports `renderBuilderEditor`, for an activity's Builder editor.
- `studentCodeStateHarness.js` holds the shared student identity, localStorage key helpers and fake session writers used by the student-code-state tests.
- `src/test/fixtures/` holds lesson fixtures (`studentCodeStateLessons.js`, `legacyActivityTasks.js`).

The pattern is in `src/activities/next_word/__tests__/studentView.test.jsx`. Render the real `StudentView` for a lesson with one activity task. Mock only the Firebase-backed hooks. Drive the real controls with `userEvent`. Assert the text the child sees and the session writes. Every new activity gets one (the `new-activity` scaffold includes a template).

`src/modules/__tests__/authoringDocExamples.test.js` validates every lesson example in `docs/authoring/`, so a broken example in the authoring docs fails the suite.

---

## File & Naming Conventions

- Unit/component test files: `*.test.js` (or `*.test.jsx` for JSX)
- E2E test files: `*.spec.js`; pretend-class files: `*.class.js`
- Test setup file: `src/test/setup.js`
- All `__tests__` directories mirror the source directory they test
- No co-located test files (keep test files in `__tests__/` subdirectories)
- When adding a source component or test target, consider updating `CODEBASE_MAP.md` and this inventory in the same pull request.

---

## What NOT to Test

- Firebase `onDisconnect` behaviour (requires real network disconnection)
- Pyodide WASM execution (Worker, not unit-testable; test the `src/modules/python/pyodide.js` manager interface only via mock)
- Scratch VM rendering (canvas-based, not suitable for jsdom)
- CodeMirror editor internals (test the config factories, not EditorView itself)
- Lesson JSON schema validity (covered by the builder's own validation logic tests)

---

## Coverage Thresholds

Set in `vitest.config.js` and enforced by `npm run test:coverage`, and in CI by the `coverage` job.
Coverage includes `src/**` and `cli/**/*.mjs`. Web Workers and `cli/cli.mjs` (argument
parsing only) are excluded.

| Scope | Floor | Measured Sept 2026 |
|---|---|---|
| Whole suite | 80% lines, 73% branches, 74% functions, 78% statements | 81.0% / 73.9% / 75.4% / 78.8% (17 Nov 2026) |
| `src/modules/checks.js`, `src/shared/taskUtils.js` | 90% lines, 85% branches | 95% / 88–89% |
| `src/modules/{python,turtle,filesystem,scratch}/checks.js` | 85% lines, 75% branches | 87–100% |
| `src/shared/composedLesson.js` | 90% lines, 75% branches | 96% / 80% |
| `src/builder/lessonUtils.js` | 75% lines, 65% branches | 80% / 69% |

The global floors sit just under the measured suite so coverage can't quietly slip. When a
PR raises coverage, raise the floors in the same PR. Never lower a floor to get a PR green:
add tests instead.

`src/modules/scratch/scratch.js` (the Scratch interpreter) is measured, at about 52% lines.
`pyodide.worker.js` stays excluded because it only runs inside a Web Worker. Its pure
export, `formatPythonError`, is unit-tested directly (see Layer 1 above), and its Python wrapper
(`PYTHON_WRAPPER`) runs under a real CPython in `programWrapper.test.js` (via `wrapperDriver.py`):
`python3` on Linux and CI, `python` or `py` on Windows, 3.10 or newer; skipped where there is none,
but never in CI.

The weakest large files are the best places to add coverage: `TeacherView.jsx`,
`ScratchWorkspace.jsx`, `useStudentCodeState.js`, `ScratchTaskSetup.jsx`, `TaskList.jsx`,
`SharedAssetsPanel.jsx` and `TaskEditorFields.jsx`.

## Security Rules Tests

`tests/rules/` checks `database.rules.json`, `firestore.rules` and `storage.rules` against the
Firebase emulators using `@firebase/rules-unit-testing`. Each test loads the real rules files,
so it tests exactly what gets deployed. The emulators use the offline `demo-hsc-rules` project and
never touch production. The tests cover:

- **Realtime Database:** students can write only their own `students`, `attemptLog`,
  `carryFallbackLog` and `supportRevealLog` entries. Only teachers and admins can write
  session fields, overrides and shared-workspace approvals. Only admins can list `sessions`.
  Pending share snapshots are private to their author and the teacher.
- **Firestore:** content collections are public to read and admin-only to write. `users` has no
  client writes. `feedback` and `sessionReports` are for teachers and admins only. Teachers can
  submit platform feedback but not read it. Anything without a rule is denied.
- **Storage:** asset folders are public to read and admin-only to write. Other paths are denied.

Run with `npm run test:rules`. This needs `firebase-tools` installed globally and Java 21
(the emulators are Java). `npm test` excludes these tests. CI runs them in a separate `rules` job.

Add a test whenever you change a rules file.

## CSS Syntax Check

`src/shared/__tests__/cssSyntax.test.js` checks every `.css` file under `src/` (including `index.css`) for balanced braces and closed comments, ignoring braces in comments and strings. A failure names the file and line. It needs no CSS tooling; a new `.css` file is picked up automatically.

## Type-Branch Ratchet

`src/modules/__tests__/typeBranchRatchet.test.js` counts inline lesson-type and task-type
comparisons (`lesson.type === 'turtle'`, `case 'scratch':`, `['python', 'html'].includes(...)`)
in `src/` and `cli/` outside the plugin folders (`src/modules/`, `src/activities/`). Each file's
count may only go down against `typeBranchBaseline.json`. When a PR removes branches, lower the
baseline in the same PR with `UPDATE_TYPE_BRANCH_BASELINE=1 npx vitest run typeBranchRatchet`.
Never raise a count: route new behaviour through the module or activity registry. See
`docs/architecture/modular-activities-plan.md`.

Since plan step 4.8 every file is at zero (the baseline is `{}`), and the ESLint rule
`no-restricted-syntax` in `eslint.config.js` rejects a new `===` / `!==` / `case` against a type
name outside `src/modules/**`, `src/activities/**` and tests. A match that is genuinely not type
branching goes on the test's `TYPE_BRANCH_ALLOWLIST` (`{ file, pattern, reason }`; a test fails
once the pattern is gone) — prefer a named constant or map. `npm run new:module` adds the new
type to both name lists.

## Module value pins and the kits

Tests that pin exact per-module values (`moduleDefinitions`, `derivedTypeLists`, `registry`,
`moduleRunCapability`, `moduleWorkSlot`) and the legacy-oracle comparisons (`moduleContract`, `moduleAuthoring`, `builderAuthoringParity`,
`teacherSandboxWork`) describe the eight built-in modules
(`src/modules/__tests__/helpers/builtInModules.js`), so a scaffolded module doesn't have to edit
them; the registry-driven tests (`moduleTypeParity`, `StudentViewModules`,
`moduleDefinitionsNode`, `moduleInterface`, `authoringDocExamples`, `validationErrorsDoc`) cover
every registered module. `scripts/__tests__/newActivity.test.mjs` and `newModule.test.mjs` test
the generators (planning against the repo, applying in a temporary copy).

## Continuous Integration

`.github/workflows/ci.yml` runs on pushes to `main` and by hand (`gh workflow run ci.yml --ref
<branch>`); branches are checked by the laptop suite, so a work-in-progress push sends no failure
email (Ryan 17 Dec 2026). Only a green run on `main` deploys. A tip: when one shard
fails, rerun the whole run, not just the failed job, or `coverage` merges the old shard's report.
Its jobs run in parallel:

- **checks:** `npm run docs:check`, `npm run lint` (fails on errors, not warnings),
  `npm run format:check` (Prettier, code only; Markdown is ignored) and `npx vite build`. The
  production build stops a PR passing CI and then breaking the deploy: Rollup rejects a missing
  named export that Vitest silently resolves to `undefined`.
- **test (4 shards):** `vitest run --shard=N/4`, each writing a blob report with its coverage.
  `VITEST_COVERAGE_SHARD=1` switches the coverage floors off, since a shard only sees part
  of the suite.
- **coverage:** waits for the shards, merges their reports with `vitest --merge-reports
  --coverage`, applies the coverage floors and uploads the `coverage` artifact.
- **rules:** the security rules tests (see above).
- **smoke:** Playwright, every spec in `e2e/`, in Chromium with a demo Firebase config: the
  landing and login pages render, and the child's flows (Python Run, task change, quiz, lesson
  complete, Scratch drag, palette and explainer) work in a real browser (see Layer 3). A failure
  uploads the `playwright-report` artifact.

Every job installs through `.github/actions/setup`, which caches `node_modules` against the
lockfile hash and only runs `npm install` when the lockfile changes. It uses `npm install`, not
`npm ci`: the Windows-generated lockfile omits Linux-only optional binaries.

`src/modules/__tests__/nodeEsmImports.test.js` covers the same gap as the build from the test
suite: it loads every pure `cli/*.mjs` file, `src/modules/checks.js`, each
`src/modules/<type>/checks.js` and the shared validation modules in a real Node process, so a
broken import in the CLI's graph fails `npm test`.

`.github/workflows/deploy.yml` runs when CI finishes on a push to `main`, and only if it passed.
It builds the commit CI checked with `npx vite build`, skipping the `prebuild` test run. A manual
run (`workflow_dispatch`) runs `npm test` first, since no CI run vouches for it. After the
build, `scripts/carry-assets.mjs` copies the hashed assets of releases from the last two earlier commits on the
live site into `dist/`, so tabs open across a deploy still load their lazy chunks. It only warns
on failure (see the "Carry earlier assets forward" step's log).

### Test environments

The default environment is jsdom, and setting it up is the largest single cost in the suite.
A test file that touches no DOM, `window`, storage or React rendering starts with

```js
// @vitest-environment node
```

and runs in plain Node. `src/test/setup.js` skips its browser-only setup (Testing Library,
storage reset, `matchMedia` and `ResizeObserver` stubs) there. Add the line to new pure-logic
test files; if a file fails under Node, leave it on jsdom.

---

*Last updated: December 2026: the pretend class (`npm run test:class`), a tutor and two students on the local emulators (Deep Review T1, T6).*
