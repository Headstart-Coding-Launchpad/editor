# docs/ — Documentation Index

What every file in this directory covers and when to reach for it. Use this to find the right doc for a task rather than guessing or reading files speculatively.

**Update rule:** When a doc file is added, removed, renamed, or substantially changes scope, update this index in the same PR.

## Root docs (`docs/`)

### [PRODUCT.md](PRODUCT.md)
What LaunchPad is: mission, principles, what it is not, student vs tutor screen rules, and the key engineering rules in one place, linking to CLAUDE.md and project-rules.md.

**Load when:** designing a feature or screen, or deciding whether something belongs in LaunchPad at all.

### [CODEBASE_MAP.md](CODEBASE_MAP.md)
One-line role for every source file in the repo — entry points, all React components, hooks, shared modules, Cloud Functions, scripts, CLI, and config files. Use this as a navigation index: search for a heading or file name to find what you need without loading the whole map.

**Load when:** you need to locate a file, understand what a file does, or check what exists before creating something new.

### [FEATURES.md](FEATURES.md)
Feature reference for the whole platform — lesson types, task types, quiz variants, completion checks, session features, teacher tools, student UI, lesson builder, admin portal, feedback, and CLI. Describes *what* the product does, not *how* it's implemented.

**Load when:** you need to understand product capabilities before making a change, or when checking whether a feature already exists.

### [MODULE_FEATURE_MATRIX.md](MODULE_FEATURE_MATRIX.md)
At-a-glance capability matrix for every lesson module, including landing-page playgrounds, lesson sandboxes, teacher/student collaboration, code stages, checks, and carry-through.

**Load when:** you need to compare module capabilities or check whether a classroom feature is available for a particular lesson type.

### [ARCADE_KIT_STATUS.md](ARCADE_KIT_STATUS.md)
Current implementation record for the experimental Arcade Kit lesson type: supported API, asset model, integration details, test status, known limitations, and the recommended next milestones.

**Load when:** evaluating Arcade Kit for a lesson, implementing Arcade Kit behavior, or deciding what needs to be completed before production use.

### [UI_STYLE_GUIDE.md](UI_STYLE_GUIDE.md)
Style guide for app UI elements: theme tokens, typography, buttons, forms, tabs, panels, modals, status feedback, accessibility, reusable primitives, and recommendations for keeping classroom, builder, and admin UI consistent.

**Load when:** adding or changing UI elements, creating a reusable component, or reviewing whether a new interface follows existing app patterns.

### [TESTING.md](TESTING.md)
Testing strategy, tool choices, test file conventions, and what to test when behaviour changes. Read this before writing or significantly modifying tests.

**Load when:** writing tests, deciding what to test, or understanding why the test suite is structured the way it is.

### [LICENSES.md](LICENSES.md)
All third-party open-source libraries used in the project, their versions, and their licenses. Must be updated whenever a library is added, removed, or upgraded to a new major version.

**Load when:** adding or removing a dependency, or auditing third-party license compliance.

---

## Architecture docs (`docs/architecture/`)

These docs explain design intent and cross-system coupling. Use them before changing behavior that may affect more than one surface.

### [architecture/feature-impact-map.md](architecture/feature-impact-map.md)
Change-type map for finding adjacent code, docs, and tests that usually move together. This is the primary guardrail for keeping feature work from leaving related docs or behavior stale.

**Load when:** starting feature work, changing runtime contracts, adding source files, or deciding which docs/tests a change should update.

### [architecture/data-retention-plan.md](architecture/data-retention-plan.md)
Proposal (Hub #303) for how long LaunchPad keeps session reports, class lists, share links and the old US database, and the daily retention sweep (a dry run first; since 26 Nov 2026 it deletes reports and share links, and only counts class lists).

**Load when:** deciding or building data retention or deletion.

### [architecture/firestore-europe-plan.md](architecture/firestore-europe-plan.md)
Plan for moving Firestore from the US (`nam5`) to Europe (Hub P24): where each Firebase service sits now, options (new named database, recreate, new project), location, data copy, downtime, rollback and cost, with the decisions for Ryan.

**Load when:** planning or carrying out the Firestore move, or changing where Firestore is opened.

### [architecture/fun-first.md](architecture/fun-first.md)
The fun-first design guide for student-facing features: 14 principles, anti-patterns, the 10-point pass/fail fun check, and the real-children test.

**Load when:** designing or reviewing any student-facing feature, activity or module, and before shipping one.

### [architecture/lesson-type-modules.md](architecture/lesson-type-modules.md)
Design intent and contract for `src/modules/<type>/` lesson modules, including student, builder, teacher-live, persistence, check editor, runtime, sandbox, and carry-through responsibilities.

**Load when:** adding or changing a lesson type, changing the module interface, or touching registry-driven classroom/builder behavior.

### [architecture/activities.md](architecture/activities.md)
How hosted activities (`taskType: 'activity'`: Binary, Keyboard, Mouse) run in the classroom: `ActivityHost`, `useActivityState`, the UI registry, data flow to `currentAnswer`, the discrete/continuous write rules, teacher card/modal/edit/reset surfaces, teacher-only Go Live, device requirements and fallbacks, and the unknown-activity fallback.

**Load when:** changing the activity host, activity persistence or live sync, teacher views of activities, or adding a new activity.

### [architecture/composed-lessons-spec.md](architecture/composed-lessons-spec.md)
Implemented technical specification for backward-compatible multi-workspace composed lessons, lesson-module-scoped carry-through and sandboxes, plus local-only Python, Arcade Kit, Electronics, and Scratch playgrounds — this is the shipped default multi-workspace mechanism, not a proposal.

**Load when:** implementing or reviewing composed lessons, module-aware task routing, scoped sandbox persistence, or the first standalone playgrounds.

### [architecture/desktop-module-roadmap.md](architecture/desktop-module-roadmap.md)
Status and phased roadmap for the `desktop` lesson module (windowed desktop shell + File Manager, replacing/superseding the plain `filesystem` panel for the Digital Literacy Foundations course). Tracks what Phase 1 shipped and what Phases 2–4 (Text Editor/Image Viewer, simulated Browser/search engine, Paint/hints/accessibility) still need.

**Load when:** picking up or planning further Desktop module work, or checking what's built vs. outstanding.

### [architecture/live-badges-plan.md](architecture/live-badges-plan.md)
Agreed phased plan for live student badges: a teacher-side rules engine over per-student timelines, tutor suggestions/awards, the badge registry and Admin catalogue, `taskActivity` parsing, celebration UI, the Badge Summary information task, and session-report fields. Live only in v1.

**Load when:** working on any badge PR, adding a badge, or changing badge rules, data paths, or the `taskActivity` vocabulary.

### [architecture/motion-system.md](architecture/motion-system.md)
The unified motion system: principles, `--motion-*` tokens, the `motion-*` classes, the `src/shared/motion.js` hooks (`useFirstView`, `usePassMoment`), sound rules, reduced motion, and where each animation is used.

**Load when:** adding or changing any animation, transition or UI sound.

### [architecture/animation-ideas.md](architecture/animation-ideas.md)
Ideas only: places the app could use a celebration-style moment later (all checks passed, first successful run, lesson complete, and so on), under the principle "calm by default, celebrate real achievements, respect reduced motion".

**Load when:** considering new motion or celebration UI, so it stays consistent with the live-badge card and toast.

### [architecture/modular-activities-plan.md](architecture/modular-activities-plan.md)
Accepted phased plan for making lesson capabilities modular: an Activity plugin tier (quiz sub-types, code_arrange, Binary, Keyboard, Mouse), a shared check-type registry and input recorder, workspace module contract v2, the scaffold/skill kit Claude uses to build new activities and modules, and the `docs/authoring/authoring-requests/` intake for lesson agents.

**Load when:** building a new activity or module, working on any phase of the plan, or deciding whether an idea should be an Activity or a workspace module.

### [architecture/requests-2026-10-14-plan.md](architecture/requests-2026-10-14-plan.md)
Agreed build plan for the 20 platform requests filed 2026-10-14: class roster with tutor matching, cross-lesson carry, typing history, export, Scratch fixes, highlight controls, keyboard modes, and the six P6 visual-learning builds (name tags, Stage, Python and Scratch slow-mo, scrubbing, HTML Inspector), with Ryan's decisions and the build waves.

**Load when:** building any of those features, or changing the class roster, saved work or new Firebase data they add.

### [architecture/requests-2026-10-15-plan.md](architecture/requests-2026-10-15-plan.md)
Agreed build plan for the six LG-P6 wave 1b requests filed 2026-10-15: name-tag visuals for lists and dicts, locked lines with hidden setup and puzzle rules, Stage shapes (size-first, rotation, polygons, hue), animated Turtle drawing, Turtle course mode (grid and track), and the Python/Turtle tabbed result layout, with Ryan's decisions and the build waves.

**Load when:** building or changing any of those features.

### [architecture/requests-2026-10-15c-plan.md](architecture/requests-2026-10-15c-plan.md)
Agreed build plan for the five LG-P6 wave 1c requests from Ryan's sandbox click-through: flat pixel lists in `grid(…, width=)`, palette numbers as numbers in the name-tag panel, runnable Code Arrange on Turtle and Stage, student-made course mazes with a paint editor, and the `#@peek` stopped-here band, with Ryan's decisions.

**Load when:** building or changing any of those features.

### [architecture/roblox-panel.md](architecture/roblox-panel.md)
The data contract between the Roblox Studio plugin and the web app: the class code node, the panel's lesson JSON, the student fields the panel writes, quiz marking and the rules.

**Load when:** changing the Studio plugin, the class code, buildPanelLesson, or how the tutor sees a panel student.

### [roblox/studio-checklist.md](roblox/studio-checklist.md)
What to try in real Studio before children use the LaunchPad panel (`public/roblox/LaunchPad.lua`). The one-page install guide for children is `public/roblox/install.html` (live at `/roblox/install.html`).

**Load when:** changing the plugin.

### [architecture/runtime-flows.md](architecture/runtime-flows.md)
High-level route, student phase, persistence, teacher-live, and Firebase ownership diagrams.

**Load when:** changing classroom session behavior, student persistence, teacher live view, or Firebase ownership.

### [architecture/station-activity.md](architecture/station-activity.md)
Design of the Space station activity (Phase 1, Mouse and Keyboard Lessons 1-4): the layout and parts model, task fields, goals and the method each needs, state, helpers, the carry between lessons, interaction, and tutor visibility.

**Load when:** building or changing the station activity, its carry slot or its tutor views.

### [architecture/class-recording.md](architecture/class-recording.md)
Recording a live class with OBS from the tutor's screen: setting OBS up, what records and what pauses it, names, the times kept in the session report and how to cut by them.

**Load when:** changing the class recorder, what the presentation window shows of a child, or working on cutting class recordings.

### [architecture/stream-deck.md](architecture/stream-deck.md)
A tutor's Stream Deck: how it links, what the keys can show (first names and when never), every key press and what it does, the plugin (its keys, building, installing) and the pretend deck.

**Load when:** changing `src/app/deck/`, the `decks` database rules, or a button a key presses (moving the class, Go Live, countdown, badges, nudge, the recording strip), or the plugin in `stream-deck/`.

### [architecture/scratch-block-icons-plan.md](architecture/scratch-block-icons-plan.md)
Accepted implementation reference for the readable emoji/icon cues on Scratch blocks across Markdown, editor pickers, and Blockly labels.

**Load when:** reviewing or implementing the Scratch block icon mapping.

---

## Architecture decision records (`docs/adr/`)

Short records of durable architecture decisions. Update or supersede these when the decision changes.

### [adr/README.md](adr/README.md)
Index of architecture decision records.

**Load when:** looking for why a major architectural choice exists.

### [adr/0001-frontend-only-firebase.md](adr/0001-frontend-only-firebase.md)
Decision to keep the app frontend-only and use Firebase instead of adding a backend server or API.

### [adr/0002-login-less-student-identity.md](adr/0002-login-less-student-identity.md)
Decision to keep students login-less and persist anonymous identity in localStorage.

### [adr/0003-realtime-database-for-live-sessions.md](adr/0003-realtime-database-for-live-sessions.md)
Decision to use Realtime Database for live session state and Firestore for durable content.

### [adr/0004-lesson-type-module-registry.md](adr/0004-lesson-type-module-registry.md)
Decision to isolate code lesson behavior behind the lesson type module registry.

### [adr/0005-worker-based-python-runtime.md](adr/0005-worker-based-python-runtime.md)
Decision to run Pyodide through a Web Worker.

### [adr/0006-sandboxed-iframe-web-preview.md](adr/0006-sandboxed-iframe-web-preview.md)
Decision to render HTML previews with sandboxed Blob-backed iframes.

### [adr/0007-custom-scratch-runtime.md](adr/0007-custom-scratch-runtime.md)
Decision to use the custom Scratch runtime in `src/modules/scratch/`.

### [adr/0008-split-cli-and-builder-validation.md](adr/0008-split-cli-and-builder-validation.md)
Decision to keep CLI validation and Builder validation separate.

### [adr/0009-activity-registry.md](adr/0009-activity-registry.md)
Decision to model bounded exercises (quizzes, code_arrange, Binary, Keyboard, Mouse) as activities in a pure + UI registry, with legacy task types mapped by a resolver and one host for persistence, sync and grading.

### [adr/0010-module-contract-v2-and-work-slot.md](adr/0010-module-contract-v2-and-work-slot.md)
Decision that module definitions describe everything core code needs (meta, capabilities, lifecycle, storage, wire, checking, work slot), that the student hook keeps one generic work slot, and that core code never compares against a type name (ratchet + ESLint rule).

### [adr/0011-live-badges-registry-and-rules.md](adr/0011-live-badges-registry-and-rules.md)
Decision that built-in live badges are a code registry of `defineBadge` definitions with pure, example-tested rules over per-student timelines; rules only suggest, only the tutor's decisions are stored (write-if-absent), and manual-only badges live in an Admin-edited Firestore catalogue whose display fields are copied onto each award.

---

## Agent reference docs (`docs/agents/`)

These are dense technical references for AI agents and developers. Each covers a specific domain of platform knowledge that is not easily derived from the code alone.

### [agents/project-rules.md](agents/project-rules.md)
Product principles (tutor visibility: tutors see all student work, submitted or not, and can act on it), tech stack, architecture constraints, repository shape, shared modules that must not be duplicated, admin portal tabs, and CLI tool overview. The primary source of platform rules.

**Load when:** designing any feature that takes student input or shows student progress, touching architecture, shared modules, the admin portal, the CLI, or anything where you need to understand platform-wide constraints.

### [agents/runtime-model.md](agents/runtime-model.md)
Firebase data model (Firestore collections, Realtime Database paths), localStorage key formats, URL structure, session state machine, and student identity model. Explains how data flows through the live app.

**Load when:** touching Firebase reads/writes, localStorage, routing, session lifecycle, or student identity.

### [agents/classroom-behaviours.md](agents/classroom-behaviours.md)
Live-view behaviour, teacher broadcast, sandbox mode, Pyodide execution lifecycle, code carry-through rules, and other emergent classroom behaviours that aren't obvious from the component code.

**Load when:** touching student/teacher interaction, live code sync, the sandbox, Pyodide, or carry-through between tasks.

### [agents/student-data.md](agents/student-data.md)
Every place LaunchPad keeps something about a student, who can read it and when it is deleted, what is never collected, and where the child-safe defaults (UK Children's Code) stand, with the open gaps.

**Load when:** adding or changing a field about a student, anything that shows student names or work to others (big screen, share links, reports), or a data-protection question.

### [agents/workflows.md](agents/workflows.md)
Git branching conventions, commit style, PR process, how to handle review comments, test expectations, worktree usage, and doc hygiene rules.

**Load when:** creating branches or PRs, working through a code review, or making changes that affect tests or documentation.

---

## Authoring guides (`docs/authoring/`)

Reference material for writing lessons and lesson content. The authoring guide is the starting point; the others are specialist references loaded on demand.

### [authoring/AUTHORING_GUIDE.md](authoring/AUTHORING_GUIDE.md)
The main YAML-first lesson authoring guide: how to structure a lesson YAML file, all task types, required and optional fields, and the CLI publishing workflow. Links to specialist references for checks, quiz types, Scratch, and the JSON schema.

**Load when:** writing a new lesson or making structural edits to an existing one.

### [authoring/CHANGELOG.md](authoring/CHANGELOG.md)
Author-facing changelog for changes that affect how lessons, tasks, topics, checks, assets, or lesson Markdown should be written.

**Load when:** checking what recently changed for lesson authors, or when making a change that alters the lesson authoring contract.

### [authoring/task-types.md](authoring/task-types.md)
Very high-level, non-technical overview of the kinds of tasks a lesson can contain (code, information, quiz, group) — no field names or YAML.

**Load when:** you just need a plain-language explanation of what a task type is, e.g. explaining lesson structure to a non-technical author.

### [authoring/quiz-types.md](authoring/quiz-types.md)
Very high-level, non-technical overview of the quiz styles (multiple choice, match, fill in the blank, short answer, confidence) — no field names or YAML.

**Load when:** you just need a plain-language explanation of what a quiz type is, without the field-level detail in `quiz-tasks.md`.

### [authoring/lesson-schema.md](authoring/lesson-schema.md)
Complete JSON field reference for lessons — every field on the lesson object, task object, group object, and nested structures. The ground truth for field names, types, and valid values.

**Load when:** you need the exact field name or shape for a lesson JSON property, or when validating a generated lesson against the schema.

### [authoring/lesson-schema-yaml.md](authoring/lesson-schema-yaml.md)
Canonical YAML contract for the lesson envelope, Draft workflow, managed version/timestamps, common task fields, information tasks, and task groups. Points to `quiz-tasks.md` and the per-type code task files for the rest.

**Load when:** you need a quick, focused reference for the basic shape of a lesson YAML file without wading through code task or quiz task detail.

### [authoring/legacy-lesson-compatibility.md](authoring/legacy-lesson-compatibility.md)
Inventory of legacy lesson-envelope fields, task content, checks, workspace state, and migrations that the platform still reads.

**Load when:** maintaining, debugging, or migrating an older lesson format; do not use it to author new lessons.

### [authoring/lesson-assets-cli.md](authoring/lesson-assets-cli.md)
Durable CLI contract for listing, uploading, and deleting lesson files in Firebase Storage, including metadata and Markdown URLs.

**Load when:** adding, replacing, listing, or removing a lesson asset.

### [authoring/authoring-requests/README.md](authoring/authoring-requests/README.md)
Intake for capability requests from lesson agents and people: when a lesson needs a new activity, module, check type or activity mode. Includes the request template and how requests move from open to shipped. Individual request files live in the same folder.

**Load when:** a lesson needs something `lessons capabilities` doesn't list, or you are picking up a request to build.

### [authoring/badges.md](authoring/badges.md)
Live badges from the lesson author's side: the built-in badges and their exact rules, which `taskActivity` patterns trigger which badge, badge × module coverage, the envelope's `badgeOptions`, per-task `badgeHints`, and the `taskActivity` pattern vocabulary.

**Load when:** tagging `taskActivity`, tuning badges for a lesson, or checking which badges a task can earn.

### [authoring/validation-errors.md](authoring/validation-errors.md)
Every lesson validation error and warning from the CLI and shared validators, with what it means and how to fix it. A test fails if a validator gains a message that isn't listed.

**Load when:** `lessons validate`, `yaml-to-json`, `upsert` or `publish-yaml` reports errors or warnings.

### [authoring/lesson-backup-cli.md](authoring/lesson-backup-cli.md)
`lessons backup`: the read-only nightly copy of every changed lesson, level, topic and type-assets doc to `D:\LaunchPad-backups\lessons`, what it does not cover (Storage files, anything about children), the folder layout, read counts and how Dev restores a version by hand.

**Load when:** running or changing the lesson backup, or putting back a lost or broken lesson.

### [authoring/feedback-cli.md](authoring/feedback-cli.md)
Reading, adding and archiving teacher feedback (lesson and platform) with the CLI, preview review notes (`lessons notes`: an admin's per-task notes from the lesson preview, and moving them to picked up or done), and a suggested loop for revising a lesson from feedback.

**Load when:** acting on teacher feedback or preview review notes about a lesson.

### [authoring/timing-runs.md](authoring/timing-runs.md)
Tutor timing runs: the admin-preview stopwatch that records seconds per task, the saved `timingRuns` document shape, and `lessons timing` in the CLI.

**Load when:** reading tutor timings to set `estimatedMinutes`, or changing the timing run.

### [authoring/recording.md](authoring/recording.md)
Recording mode: filming a solo lesson from the admin preview with the script and controls in a strip above it, the task field `script`, linking OBS, how task start times are worked out, and the download the video cutter reads.

**Load when:** recording a lesson, writing a task's `script`, or changing recording mode or its download.

### [authoring/session-reports.md](authoring/session-reports.md)
Field reference for session report YAML: every top-level, per-student, per-task and task-summary field with its meaning, units, when it's present and the date it was added; how attempts, retries, overrides (including class-advance overrides) and support reveals are derived; and the two kinds of teacher feedback (`teacherFeedback`, `teacherRating`).

**Load when:** reading or reviewing session reports, writing report tooling, or changing `lessonReport.js` / `reportMetrics.js` / activity `summaryFields`.

### Per-type code task and check references
Completion and feedback checks are documented inside each lesson-type authoring doc so authors can work from one self-contained page per lesson type.

**Load when:** adding or editing checks on any task type.

### [authoring/python.md](authoring/python.md)
Python module code-task authoring reference: task fields, checks, tests, examples, carry-through, and runtime behavior.

**Load when:** authoring or editing a Python module code task.

### [authoring/arcade.md](authoring/arcade.md)
Arcade Kit module code-task authoring reference: the single-file task model, asset names, runtime behaviour, and the available `headstart_arcade` API.

**Load when:** authoring or editing an Arcade Kit module code task.

### [authoring/stage.md](authoring/stage.md)
The Stage guide for lesson writers and tutors: coordinates (top-left origin, y down, centre anchors), every `stage` call, placing things, colours, grids, common student mistakes, which check to use, and rules for designing Stage tasks (Make It Real).

**Load when:** writing or planning a Python lesson that draws on the Stage, or explaining the Stage to a tutor.

### [authoring/beats.md](authoring/beats.md)
Beat Maker, the `beats` Python module: `play()` / `stop()`, patterns as strings (x hit, . rest), tempo, how shorter patterns and several parts play, the step-sequencer grid on the Stage, mute / volume / Save my beat, the students' mistakes and their messages, which checks to use (sound-off safe), and what the tutor sees.

**Load when:** writing or planning a Python lesson that plays beats, or explaining Beat Maker to a tutor.

### [authoring/turtle.md](authoring/turtle.md)
Turtle module code-task authoring reference: the single-file task model, supported turtle commands, coordinate system, and check types, validation rules, and what is not supported.

**Load when:** authoring or editing a Turtle module code task.

### [authoring/quiz-tasks.md](authoring/quiz-tasks.md)
Detailed reference for all seven quiz sub-types: multiple-choice, match, fill-in-the-blank, short-answer, confidence rating, poll and click the line (`code_lines`). Covers all sub-type-specific fields and YAML syntax.

**Load when:** authoring or editing a quiz task.

### [authoring/activities/binary.md](authoring/activities/binary.md)
Binary activity reference: `make_number`, `to_binary`, `to_decimal`, `add` modes, `bits` and display fields, item fields, marking and hints, teacher tools, and a complete validated example lesson.

**Load when:** authoring or editing a Binary activity task.

### [authoring/activities/keyboard.md](authoring/activities/keyboard.md)
Keyboard activity reference: `type_text` (Shift vs Caps Lock, accuracy, optional WPM), `find_key`, `symbols` (UK layout), `shortcuts` (browser-reserved combos rejected), `hardwareOnly`, the on-screen keyboard fallback, and a complete validated example lesson.

**Load when:** authoring or editing a Keyboard activity task.

### [authoring/activities/mouse.md](authoring/activities/mouse.md)
Mouse activity reference: stage targets (positions, sizes), click / double-click / right-click / drag / scroll / hover items, the `touch` policy and touch equivalents, marking and hints, and a complete validated example lesson.

**Load when:** authoring or editing a Mouse activity task.

### [authoring/activities/real_or_ai.md](authoring/activities/real_or_ai.md)
Real or AI activity reference: task and item fields, marking and hints, teacher tools, and a complete validated example lesson.

**Load when:** authoring or editing a Real or AI activity task.

### [authoring/activities/next_word.md](authoring/activities/next_word.md)
Next Word activity reference (AI Level 1): texts, pasted text, predict-then-reveal items, how words are counted, marking against the chosen text (ties), temperature, teacher tools and a complete validated example lesson.

**Load when:** authoring or editing a Next Word activity task.

### [authoring/activities/classifier.md](authoring/activities/classifier.md)
Classifier activity reference (teach a few things by drawing, a k-nearest-neighbours pad that guesses live, the fool-it round): task fields, `panels`, the round (core then bonus), the older Test button test sets, authoring teacher test drawings, marking and hints, privacy (what is synced), teacher tools, and a complete validated example lesson.

**Load when:** authoring or editing a Classifier activity task.

### [authoring/activities/station.md](authoring/activities/station.md)
Space station activity reference: task and item fields, marking and hints, teacher tools, and a complete validated example lesson.

**Load when:** authoring or editing a Space station activity task.

### [authoring/activities/learning_tree.md](authoring/activities/learning_tree.md)
Learning Tree activity reference: features, labels and test items, how the ID3 tree is built, marking and hints, teacher tools, and a complete validated example lesson.

**Load when:** authoring or editing a Learning Tree activity task.

### [authoring/activities/recommender.md](authoring/activities/recommender.md)
Recommender activity reference: rating items to get a feed, Why? and the filter-bubble meter, marking, teacher tools, report fields, and a complete validated example lesson.

**Load when:** authoring or editing a Recommender activity task.

### [authoring/activities/network_playground.md](authoring/activities/network_playground.md)
Network Playground activity reference: dataset, layers and target fields, how training and marking work, teacher tools, and a complete validated example lesson.

**Load when:** authoring or editing a Network Playground activity task.

### [authoring/activities/game_agent.md](authoring/activities/game_agent.md)
Game agent activity reference (reinforcement learning on a grid): map, rewards, tries, how the robot learns, marking and hints, teacher tools, and a complete validated example lesson.

**Load when:** authoring or editing a Game agent activity task.

### [authoring/activities/rps_mind_reader.md](authoring/activities/rps_mind_reader.md)
Mind Reader activity reference: rock-paper-scissors against a small neural network that locks in its pick and learns the student's moves; rounds, lookBack, panels, passAt, teacher tools and a complete validated example lesson.

**Load when:** authoring or editing a Mind Reader activity task.

### [authoring/python-tasks.md](authoring/python-tasks.md)
Python code task field reference: `starterCode`, `completeCode`, role-based `codeStages`, `carryCodeFrom`, `interactionMode`, and the `tests` array (automated `input()`-driven test cases). Includes a minimal full-lesson example.

**Load when:** authoring or editing a Python code task, especially one with `tests`.

### [authoring/html.md](authoring/html.md)
HTML module code-task authoring reference: task fields, file model, element checks, assets, examples, and preview behavior.

**Load when:** authoring or editing an HTML module code task.

### [authoring/html-tasks.md](authoring/html-tasks.md)
HTML code task field reference: `starterFiles`, `completeFiles`, `entryFile`, role-based `codeStages`, and carry-through-by-filename behaviour. Includes a minimal full-lesson example.

**Load when:** authoring or editing an HTML code task.

### [authoring/filesystem.md](authoring/filesystem.md)
Filesystem module code-task authoring reference: task fields, flat path-map state, filesystem checks, examples, and explorer behavior.

**Load when:** authoring or editing a Filesystem module code task.

### [authoring/filesystem-tasks.md](authoring/filesystem-tasks.md)
Filesystem code task field reference: the flat path-map state model, `starterFs`, `completeFs`, role-based `codeStages`, `carryFsFrom`, and `startsInDir`. Includes a minimal full-lesson example.

**Load when:** authoring or editing a filesystem code task.

### [authoring/desktop.md](authoring/desktop.md)
Desktop module code-task authoring reference: the windowed desktop shell around the File Manager app, `starterDesktop`/`completeDesktop` state shape (`{ fs, recycleBin, windows }`), Desktop-only check types (`fs_recycle_bin`, `window_state`, `windows_arranged_side_by_side`), and known first-release limitations.

**Load when:** authoring or editing a Desktop module code task.

### [authoring/electronics.md](authoring/electronics.md)
Electronics module code-task field reference: editable breadboard circuit shape, `starterCircuit`, `completeCircuit`, role-based `codeStages`, `carryCircuitFrom`, checks, and MicroPython code tab fields.

**Load when:** authoring or editing an electronics breadboard task.

### [authoring/roblox.md](authoring/roblox.md)
Roblox Studio tasks: steps, check line, hints, the `studio` starter, what the Studio panel shows, and a complete validated example lesson.

**Load when:** authoring a Roblox lesson, or changing `src/modules/roblox/` or `src/shared/roblox/`.

### [authoring/scratch.md](authoring/scratch.md)
Scratch module code-task fields, sprite and backdrop objects, block opcodes accepted by the interpreter, toolbox configuration, and Scratch check field names.

**Load when:** authoring or editing a Scratch lesson, or working on Scratch-related checks.

### [authoring/scratch-toolbox-xml.md](authoring/scratch-toolbox-xml.md)
How to write a Scratch toolbox XML string: XML structure, all categories with their colours, every available block opcode, and common toolbox patterns with copy-paste examples.

**Load when:** writing a Scratch task `toolbox` field by hand, or troubleshooting a missing block in the student palette.

### [authoring/lesson-screenshot-cli.md](authoring/lesson-screenshot-cli.md)
`hsc lessons screenshot`: PNGs of lesson tasks as students and tutors see them (code, Run, inputs, crops, tablet size), single or batch from a spec. Student views need no session and work on Drafts; tutor, grid and Shared work views run on a throwaway copy.

**Load when:** taking screenshots for lesson images, or changing the screenshot command or the panels it crops.

### [authoring/lessons-ready-cli.md](authoring/lessons-ready-cli.md)
`hsc lessons ready`: is a lesson ready for class? Validates it as published (Draft flag ignored), fetches every asset URL, runs each Python and Turtle task's starter and complete code in a browser (starter must not pass, complete must pass, setupCode clean, hints shown) and judges Scratch block checks per stage. JSON report plus a plain summary; anything not run is "not checked", never "ready".

**Load when:** checking a lesson before class, reading a `lessons ready` report, or changing the command or the banner and output panel it reads.

### [authoring/scratch-render-cli.md](authoring/scratch-render-cli.md)
`hsc scratch render`: draw a lesson's Scratch script as the classroom shows it and save a standalone SVG plus a block map with a stable id on each block.

**Load when:** you need a picture of real Scratch blocks (videos, slides, docs) or are changing the render command.

### [authoring/scratch-markdown-blocks.md](authoring/scratch-markdown-blocks.md)
Complete author-facing Scratch block rendering reference: every supported block, its opcode, the exact Markdown text that renders it, shapes, aliases, input notation, and C-block nesting syntax.

**Load when:** writing a Scratch block in an `explainer`, `description`, or `syntax` field, or checking how a block should render in authored Markdown.

### [authoring/markdown-renderer.md](authoring/markdown-renderer.md)
Supported Markdown features in the shared renderer: callout syntax, fenced code blocks, topic wiki-links (`[[id]]`), Scratch block pills, tables, and inline Markdown vs full Markdown contexts.

**Load when:** writing `explainer`, `description`, or `syntax` field content, or working on the Markdown renderer itself.

### [authoring/TOPIC_LIBRARY_SCHEMA.md](authoring/TOPIC_LIBRARY_SCHEMA.md)
Schema reference for the topic library: Firestore structure, all field definitions, YAML authoring format, and how topics are linked from Markdown via `[[wiki-links]]`.

**Load when:** writing or editing topics, or when working on anything that reads from `topicLibrary` in Firestore.

---

## Archive (`docs/archive/`)

Historical plans. They are kept for context only. Do not load them for current behaviour.

### [archive/Platform Asks - v2.md](archive/Platform%20Asks%20-%20v2.md)
A second list of platform asks. Historical plan, superseded by the root `Platform Asks.md` and `archive/Platform Tasks.md`.

### [archive/Platform Tasks.md](archive/Platform%20Tasks.md)
Implementation plan for the platform asks, from July 2026. Historical plan, superseded by the shipped features in `FEATURES.md`.

### [archive/Shared Workspaces - Implementation Plan.md](archive/Shared%20Workspaces%20-%20Implementation%20Plan.md)
Plan for student-initiated workspace sharing with teacher approval, from September 2026. Historical plan, superseded by the shipped feature (see `FEATURES.md` and `agents/runtime-model.md`).
