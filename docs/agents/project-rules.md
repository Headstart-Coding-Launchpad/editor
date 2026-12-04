# Agent Reference: Project Rules

Load this when a task touches architecture, shared modules, admin, CLI, dependencies, or platform-wide constraints.

## Product Principles

### Tutor visibility: tutors see everything and can always help

Set by Ryan on 2026-10-09 as a key principle for how the product is designed:

> **Tutors see what every student is doing at all times, whether it's submitted or not, and can do something to help.**

Lessons are live and taught in small groups. The tutor's job is to spot a student who is stuck or going the wrong way *before* they give up or submit, then step in. Any part of the platform the tutor can't see becomes a blind spot where a student struggles alone. ("Tutor" is the product word. The code says "teacher".)

**What it means for design.** For every feature that takes student input, shows student progress or gives students a new place to work, answer these questions before building it:

1. **Can the tutor see it live?** It appears on the student card or in StudentModal, not only after submission or in the session report.
2. **Can they see work before it's submitted?** Drafts, half-arranged tiles, unrun code and partial answers all count. A state kept only in the student's browser is a gap.
3. **Can they see the context?** Which task it belongs to, what the student is looking at, whether they've stalled.
4. **What can the tutor do about it?** There must be at least one action: nudge, highlight, pin a hint, edit the work, force a tab, send code, or award a badge.
5. **Is it in the record?** The session report should show what the tutor saw (for example `lastDraft` for a student who never submitted).

A feature that answers "no" to 1, 2 or 4 is incomplete. Ship it only with the gap written down and agreed with the user.

**How it fits the other rules.**

- The `activeStudentView` write rule still applies (see [classroom-behaviours.md](classroom-behaviours.md)). Per-keystroke data goes to Firebase only while the tutor is viewing that student. Otherwise sync it with a debounce, on a meaningful step (run, check, tile drop), or as a small summary, and don't leave it in the browser.
- What the tutor sees is see-only unless the feature gives them an explicit action. Seeing a draft never marks it, scores it or turns it into a badge signal.
- Students stay login-less. Visibility uses the existing anonymous-ID session paths, never new student auth.

**Agreed gaps.**

- **Playgrounds are private** (Ryan, 2026-11-05, playground kit chooser sketch). `/playground/:type` (the Python kit chooser and its kits, Turtle, Arcade, Electronics, Scratch) is solo, local-only and outside any session: the tutor sees nothing live, nothing before submit, and has no action there. Help topics opens there are not logged either. A later "Show my tutor" could go through shared workspaces; not planned.

**Examples already built:** live short-answer and gap drafts ("✏️ Typing, not submitted"), tutor highlights on arrange and drag-and-drop tiles, badge suggestions that always name their task, the stale-pane badge, the teacher pane highlight/force commands, the tutor hint chip and the "student sees" banner. The six requests filed on 2026-10-09 in `docs/authoring/authoring-requests/` closed the gaps found when the principle was set.

## Tech Stack

| Concern | Solution |
|---|---|
| Framework | React functional components and hooks only; no class components |
| Build tool | Vite |
| Hosting | GitHub Pages |
| Real-time sync | Firebase Realtime Database for classroom session state |
| Auth | Firebase Authentication email/password for teachers and admins only |
| Database | Firebase Firestore for `lessons/` and `users/` |
| Cloud Functions | Firebase Cloud Functions for account management with custom claims |
| Python execution | Pyodide in a Web Worker for classroom and builder |
| Web output | Sandboxed iframe with Blob URL virtual filesystem |
| Scratch blocks | Custom scratch-blocks / Blockly fork with hand-rolled interpreter |
| Code editor | CodeMirror 6 |
| Markdown | `react-markdown` and `rehype-highlight` |
| Styling | CSS custom properties in `src/index.css` |
| Zip files | `fflate` (approved 2026-10-14), loaded with `import()` only when Export work builds a `.zip` or `.sb3` |
| Env vars | App: `.env` in the repo root (Vite default). CLI: `cli/.env` (`GOOGLE_APPLICATION_CREDENTIALS`). Both gitignored |

Do not add any new dependency without asking first (the rule lives in `CLAUDE.md`).

## Architecture Constraints

- No backend server or API should be added.
- Teachers and admins authenticate through Firebase Auth; `?teacher=true` is only a redirect hint to `/login`.
- Students remain login-less.
- Do not add auth requirements to student operations.
- Do not hardcode student limits.
- Do not add pip install support.
- Do not add file I/O support.
- Do not deviate from Firebase data model, localStorage key formats, URLs, or session-state semantics.

## Repository Shape

```text
/
├── src/
│   ├── app/        # Classroom components, views, hooks
│   ├── builder/    # Lesson builder components, views, hooks
│   ├── admin/      # Admin portal
│   ├── auth/       # Auth context and protected route
│   ├── modules/    # Lesson type modules (one folder per type + registry.js)
│   └── shared/     # Shared modules; do not duplicate this logic
├── cli/            # Lesson, topic, feedback, and asset CLI
├── functions/      # Firebase Cloud Functions
├── index.html      # App entry
└── vite.config.js
```

Use `docs/CODEBASE_MAP.md` to locate specific files. Search or open the relevant section instead of loading the full map by default.

## Adding a New Lesson Type

The app uses a module registry (`src/modules/registry.js`) so that each lesson type is self-contained. To add a new type:

1. Create `src/modules/<type>/` with four files:
   - `StudentWorkspace.jsx` — the student coding view (receives `lesson`, `task`, `cs`, and other display props)
   - `BuilderWorkspace.jsx` — the builder workspace (re-export or wrapper of the builder component)
   - `CheckEditor.jsx` — the check configuration UI (wraps an appropriate `CheckListEditor` variant)
   - `index.js` — the module definition (see the interface table in `docs/CODEBASE_MAP.md`)

2. Add the module to `src/modules/registry.js`:
   ```js
   import newTypeModule from './<type>/index.js'
   const MODULES = { python, html, scratch, filesystem, <type>: newTypeModule }
   ```

3. No changes to `LessonTaskContent.jsx`, `TaskEditor.jsx`, or `TaskOptionsSection.jsx` are required.

The contract test at `src/modules/__tests__/moduleInterface.test.js` will automatically validate the new module's interface.

## Shared Modules

All app sections should import cross-cutting shared logic from `src/shared/` and type-specific runtime logic from `src/modules/<type>/`. Do not duplicate:

- Pyodide execution
- iframe construction
- CodeMirror configuration
- check evaluation
- Markdown rendering
- Firebase file-key encoding
- task flattening/group helpers

Important shared files include `iframe.js`, `CodeEditor.jsx`, `markdown.jsx`, `fileKeys.js`, `taskUtils.js`, `lessonService.js`, and `workspaceData.js`. Important module files include `src/modules/python/pyodide.js`, `src/modules/python/pyodide.worker.js`, `src/modules/scratch/scratch.js`, `src/modules/scratch/scratchPersistence.js`, and `src/modules/checks.js`.

## Admin Portal

The `/admin` route is available only to users with the admin Firebase role.

11 tabs, defined in `src/admin/AdminPortal.jsx`'s `TABS` array:

- Lessons: browse all published Firestore lessons in one library (not grouped by type); expand lessons to view session reports and lesson/task feedback with counts and resolve actions; launch as teacher, preview as a student (`?preview=true` — ephemeral, nothing persists), or copy student links; fork a lesson to a class.
- Levels: manage reusable levels (`LessonPanel.jsx` rendered with `view="levels"`, via `LevelManager`).
- Classes: manage class records used for lesson forks (`LessonPanel.jsx` rendered with `view="classes"`, via `ClassManager`), and each class's roster of students (first name and initial) under **Students** (`ClassRosterEditor.jsx`: add, rename, delete; deleting an entry also deletes its saved work and typing scores), and which tutors a class is open to under **Tutors** (`ClassTutors.jsx`, the class's `tutorIds`; none = admins only). Tutors match joined students to the roster in a session; see "Class roster" in `docs/agents/runtime-model.md`.
- Sessions: Realtime Database `sessions` list filtered to non-`ended` states — lesson, state, paused flag, student/online counts, open duration; "Close Session" removes an abandoned session node.
- Solo & side-quests (`SoloPanel.jsx`): who did the Solo Challenges and who worked on side-quests in live sessions, per lesson and class (anonymised download).
- Topic Library: create, edit, and delete topics with Markdown description and syntax fields.
- Shared Assets: manage lesson-type-wide Firebase Storage files and Scratch default sprites, backdrops and sounds in `lessonTypeAssets/{type}` with storage at `shared/{type}/assets/`.
- Badges: the live badges. Built-in registry badges read-only (emoji, title, blurb, exact rule, rule-backed or tutor-only, auto-awardable); add, edit, archive and restore manual-only catalogue badges in Firestore `badgeCatalogue` (`BadgesPanel.jsx`). Ids can't collide with the registry and emoji must be unique across every badge; archived badges leave the tutor's picker but still render. New built-in badges come from `npm run new:badge` (the `new-badge` skill).
- Shared Work: every name-hidden share link tutors made with StudentModal's "Export work" (Firestore `sharedWork`, newest first; live links by default, "Show expired and revoked links too" for the rest), with the link, module, date, days left and **Revoke** (`SharedWorkPanel.jsx`). Only admins can list links (firestore.rules); a teacher revokes their own from the export dialog.
- Accounts: create teacher/admin accounts, set roles, change other users' passwords, disable/enable, delete via Cloud Functions. Signed-in users change their own password through `/account`.
- Feedback: real-time list of `platformFeedback` plus lesson/task feedback; lesson/task feedback also appears under each lesson.

## CLI Tool

The `cli/` package manages lessons, tasks, topics, feedback, and assets against Firestore and Firebase Storage using Firebase Admin SDK (not browser auth). Agents should use this CLI directly.

**Storage model:**
- Lessons → Firestore `lessons/`
- Reusable levels → Firestore `lessonLevels/`
- Classes → Firestore `classes/` (roster: `classes/{classId}/roster/{rosterId}` with `work` and `typing` subcollections, teacher/admin only)
- Topics → Firestore `topicLibrary/`
- Assets → Firebase Storage under `lessons/{lessonId}/assets/`; `lesson.storageAssets` is optional metadata, not the source-of-truth inventory
- Lesson-type-wide shared assets (files, Scratch default sprites/backdrops) → Firestore `lessonTypeAssets/{type}`, files in Storage under `shared/{type}/assets/` — same data the admin "Shared Assets" panel manages

**CLI credentials:**
- Set `GOOGLE_APPLICATION_CREDENTIALS` to a service account JSON file path, in your shell or in `cli/.env` (gitignored; loaded by `cli/cli.mjs`). A relative path in `cli/.env` resolves from `cli/`.
- `lessons validate`, `lessons yaml-to-json`, `lessons json-to-yaml`, `lessons test-checks` and `lessons ready <file>` work **without** credentials (`lessons ready <id>` reads Firestore). Everything that reads or writes Firestore or Storage needs them, including `lessons preflight`.
- Download from Firebase Console > Project Settings > Service Accounts.
- Do not commit or copy service account keys.

```bash
cd cli && npm install
node cli/cli.mjs <command> <subcommand> [args]
```

Command groups:
- `lessons list [--light]|get|skeleton|validate|test-checks|upsert|delete|fork|forks|lineage|link-solo|yaml-to-json|json-to-yaml|preflight|publish-yaml|topics|screenshot|changes --since` (`screenshot`: PNGs of tasks for lesson images; needs the root dev dependencies and Playwright Chromium, see `docs/authoring/lesson-screenshot-cli.md`) `lessons list --light` returns only id, title, draft, version, levelId, companionOf via a field-select read (cheap; use it for syncs). `lessons backup [--out]` is the read-only nightly versioned copy to `D:\LaunchPad-backups\lessons` (`docs/authoring/lesson-backup-cli.md`).
- `tasks get|upsert|append`
- `topics list|get|upsert|upsert-library|yaml-to-json|json-to-yaml|publish-yaml|delete`
- `feedback platform|lesson|all|add-lesson|add-platform|archive-lesson|archive-platform|clear-lesson|clear-platform`
- `assets list|upload|delete|list-type|upload-type|set-default-sprites|upload-backdrop|set-default-sounds|upload-sound`
- `scratch render` (Scratch script to SVG; needs the root dev dependencies and Playwright Chromium, see `docs/authoring/scratch-render-cli.md`)
- `levels list|upsert|delete`
- `classes list|upsert|archive`

`feedback` never hard-deletes: `archive-lesson`/`archive-platform` (single item) and `clear-lesson`/`clear-platform` (bulk, with optional filters) all set an `archived: true` flag rather than removing the document.

Lesson validation/upsert, task upsert/append, and topic upsert/upsert-library accept JSON or YAML as a file argument or via stdin. `tasks upsert`/`append` parse YAML as plain data: the lesson YAML shorthands (`type: quiz`, `answer:`, `checks:`) are not expanded and no task `id` is assigned, so pass JSON-shaped tasks there. Output is JSON by default; pass `--format yaml` for YAML. Validation failures print `{ valid: false, errors, warnings }` as JSON on stdout and exit 1; unexpected errors print to stderr and exit 1. See `docs/authoring/validation-errors.md` for every message.

`lessons test-checks <lesson> --cases <file>` runs source-code cases (checks that need a run, per `checkNeedsRunResult` / `canEvaluateCheckWithoutRun` in `src/modules/checks.js`, are reported as `skipped`); without `--cases` it verifies each Scratch task's static block checks against its complete, starter and Complete-role stages (`src/modules/scratch/checkVerification.js`, over saved block JSON wrapped by `jsonWorkspace.js` and dispatched per sprite by `checkDispatch.js`, the same dispatch `ScratchWorkspace.jsx` uses). See `docs/authoring/scratch.md#verifying-scratch-checks`.

Scratch toolbox XML validation is skipped server-side (no DOMParser in Node); use the builder preview to catch XML errors.

`assets list-type`/`upload-type` work for any lesson type (shared files only). `set-default-sprites` (accepts a JSON/YAML array or `{ sprites: [...] }`, file or stdin) and `upload-backdrop` (uploads a local image and appends it as a new `defaultBackdrops` entry in one step) are scratch-only — they write `lessonTypeAssets/scratch.defaultSprites`/`defaultBackdrops`, the same fields the Scratch student/builder workspaces read via `useTypeAssets`. `set-default-sounds` (array or `{ sounds: [...] }` of `{ id, name, audio }`) and `upload-sound` (uploads a local audio file and appends it to `defaultSounds`) do the same for the Sounds tab's sound-file library.
