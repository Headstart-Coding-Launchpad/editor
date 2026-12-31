# Lesson JSON Schema

Full JSON field reference for cross-cutting fields. For YAML authoring see `docs/authoring/AUTHORING_GUIDE.md` or the basic-field reference at `docs/authoring/lesson-schema-yaml.md`. For type-specific code task fields, checks, and minimal examples see the relevant `docs/authoring/<type>.md` guide.

**Quiz sub-types:** `docs/authoring/quiz-tasks.md`
**Drag-and-drop runnable code:** see "Code Arrange Task Fields" below

Lessons live in the Firestore `lessons/` collection. Each document ID is the lesson `id`. Use `node cli/cli.mjs lessons upsert <file>` to save a JSON or YAML lesson.

**Stored form differs from authored form (sealed answers).** Authors always write the plain fields below. When a lesson is saved (Builder or CLI), each task's answer fields are moved into one obfuscated string, `task._sealed = "v1:<base64>"`, and restored when the lesson is read, so `lessons get`, the Builder and exports show the plain shape again. Sealed: `codeStages`, `completeCode`, `completeFiles`, `completeEntryFile`, `completeBlocks`, `completeFs`, `completeDesktop`, `completeCircuit`, `completeArcadeDesign`, `check`, `feedbackChecks`, `incorrectChecks`, `tests`, and the quiz/activity answer fields (multiple choice `options`, match `pairs`, fill-blank `blanks`, code_arrange `lines` and `distractors`). Never write `_sealed` yourself. It is obfuscation, not security. Format: `docs/agents/runtime-model.md` "Sealed Task Answers".

**Stored form also serialises deep trees (Firestore's 20-level limit).** Firestore rejects a document whose maps and lists nest more than 20 levels deep. Before sealing, the save boundary (`src/shared/lessonBlocksCodec.js`) stores these fields as JSON text and parses them back on read: Scratch `starterBlocks`, `completeBlocks`, `codeStages[].blocks`, `prebuiltStacks[].stack` (task-level and per code stage), and Arcade `arcadeDesign` / `completeArcadeDesign` / `codeStages[].arcadeDesign`. Authors write them as objects (or already-serialised strings, stored as they are). Older lessons with these fields stored as objects still load. `lessons validate` and the Builder measure the lesson as it will be stored and report any remaining path deeper than 20 levels, naming the task and the path ([validation errors](validation-errors.md#lesson-envelope)).

---

## Lesson Envelope

| Field | Required | Type | Notes |
|---|:---:|---|---|
| `id` | Yes | string | Lowercase slug. Used in URLs and export filename. |
| `type` | Yes | string | `composed` for new lessons; legacy lessons may use `python`, `arcade`, `turtle`, `html`, `scratch`, `filesystem`, `desktop`, or `electronics`. |
| `title` | Yes | string | Display title. |
| `description` | Yes | string | Short entry screen summary. |
| `level` | No | string/number | Legacy display fallback for the difficulty badge. New lessons should link a reusable level with `levelId`/`levelRef`; legacy scalar values are migrated automatically when published through the app or CLI. |
| `levelId` | No | string | ID of a reusable record in `lessonLevels/`. |
| `levelRef` | No | object | `{ id, scopeType, scopeId }` reference for the reusable level. `scopeType` is `type`, `module`, `course`, or `collection`. |
| `topicProposals` | No | proposal array | Missing Topic Library entries proposed by the lesson. Each item has `id`, `title`, `description`, and `status` (`proposed` or `deferred`). Task `topicLinks` remain the source of truth for usage. |
| `modules` | No | `{id, type, title?, sandbox?}[]` | Named workspace instances for a composed lesson. Use `moduleId` on code tasks to select one. |
| `sandboxStarter` | No | string (Scratch: object or JSON string) | Python, Arcade Kit or Turtle sandbox starter code, or the Scratch sandbox's starting workspace state. |
| `sandboxStarterFiles` | No | file array | HTML sandbox pre-loaded files. |
| `sandboxToolbox` | No | string | Scratch XML toolbox for the student's personal sandbox. |
| `sandboxSprites` | No | sprite array | Scratch sprites for the student's personal sandbox. |
| `sandboxBackdrops` | No | backdrop array | Scratch backdrops for the student's personal sandbox. |
| `scratchPaletteClosed` | No | boolean | Scratch only (also a composed lesson's Scratch tasks). Scratch lessons start with the block palette **open**, as they always have; existing lessons are unchanged. `true` starts it **closed** behind the **Blocks** button on every Scratch task of the lesson (a calmer screen); check the explainers first, since "drag from the palette" then means "tap **Blocks**, then drag". Optional: unset, `null` or `false` means open. Builder: Lesson Details, **Start with the block palette closed** (unticking removes the field; the box also shows on a lesson without Scratch while the field is set, so a stale value can be cleared). See [scratch.md](scratch.md#calm-screen). |
| `sandboxStarterFs` | No | path map | Filesystem sandbox initial state. |
| `sandboxStarterDesktop` | No | desktop state object | Desktop sandbox initial desktop (`fs`, `recycleBin`, `windows`). See `desktop.md`. |
| `sandboxStarterCircuit` | No | circuit object | Electronics sandbox initial breadboard. |
| `assetsPath` | No | string | Base URL path for asset resolution. |
| `assets` | No | string array | Files shown in the AssetBrowser. |
| `storageAssets` | No | `{name, url, showInEditor?}[]` | Optional metadata for files in Firebase Storage at `lessons/{lessonId}/assets/`. The Storage folder is the asset inventory; this field only preserves per-file settings such as `showInEditor`. Folder-discovered files default to `showInEditor: true`; explicit `false` keeps them out of the web editor rewrite set. |
| `fork` | No | object | Metadata for admin-created class forks. Forked lesson IDs must be `{sourceLessonId}-{classId}` and the fork is still a normal public lesson with its own URL. |
| `recordingUrl` | No | string | Unlisted YouTube link to a recorded live session, authorable on any lesson (including class forks — see Fork Metadata) via the Builder's "Recording" field. Shown to solo students as a small pop-out player, or as one part per task when tasks have a `recordingPart` (see Common Task Fields); not shown during live sessions or teacher presentation. The YouTube video must be set to **Unlisted** (not Private) — students never sign in with Google. Parsed/validated with `src/shared/youtube.js`; only `youtube.com`/`youtu.be` links are accepted. |
| `soloOnly` | No | boolean | Default `false`/absent. When `true`, the lesson is hard-forced to solo mode always — the live/wait choice screen is never offered to students, regardless of which URL they open (even `?solo=true` is redundant, and even if a live session exists for the lesson, students stay in solo mode). Authored via the Builder's "Solo-only lesson" checkbox in `LessonMetaPanel.jsx`, alongside `draft`. See `docs/agents/runtime-model.md` for how this interacts with the URL/session join flow. |
| `videoTaster` | No | boolean | Default `false`/absent. For a lesson linked from a video: done **solo**, its Lesson complete screen has one big "Book a free taster" link for the grown-up in place of the playground button, Solo Challenge and coding moments. Live classes never show it, and a class fork drops it (a duplicate keeps it). Builder: Lesson Details, **Video taster** (unticking stores `false`; it warns when a Solo Challenge is attached). A save or `lessons upsert` that leaves the field out keeps a stored `true`; set `false` to turn it off. |
| `studio` | No | object | Roblox lessons only: `{ folder, starter }`, the parts and scripts the Studio panel builds for the child. See [roblox.md](roblox.md#the-starter-studio-on-the-lesson). |
| `lessonNumber` | No | positive integer | Position of the lesson within its level; orders every lesson list and shows as "9 · Title" (lists) and "Lesson 9" (classroom header). Authored via the Builder's "Lesson number" field in `LessonMetaPanel.jsx` (clearing it stores `null`). See Lesson Numbers. |
| `companionOf` | No | string | Set on a `soloOnly` "solo challenge" lesson to the `id` of the parent lesson it extends (see Solo Companion Metadata). Authored via the Builder's "Solo challenge companion of" text field in `LessonMetaPanel.jsx`, next to the "Solo-only lesson" checkbox. |
| `badgeOptions` | No | object | Tunes the built-in live badge rules for this lesson: `quizMasterThreshold` (0–1, default `0.8`), `quizMasterMinQuizzes` (default `3`), `persistenceMinFails` (default `2`), `readyToCodeSeconds` (default `10`), `earlyBirdMinutes` (default `5`), `sideQuesterMinDone` (default `2`), `wordSmithMinTasks` (default `2`). Lessons never define badges. See [badges.md](badges.md#badgeoptions). |
| `tasks` | Yes | array | Ordered task list. IDs are sequential integers starting at `1`. May contain group objects. |

### Fork Metadata

```json
{
  "fork": {
    "sourceLessonId": "python-l3-09",
    "sourceLessonTitle": "Dictionaries",
    "classId": "maple",
    "className": "Maple",
    "createdAt": 1234567890,
    "updatedAt": 1234567890,
    "taskLinks": [
      { "taskId": 1, "sourceTaskId": 1, "relation": "copied" }
    ]
  }
}
```

Class forks are created by admins through Admin or the CLI. Creating the same fork again overwrites the lesson document, resets the title to `{source title} - {class name}`, keeps `stage: "published"`, and rebuilds 1:1 `taskLinks`. Reports and feedback start empty for the overwritten fork.

### Solo Companion Metadata

```json
{
  "id": "python-l3-09-solo",
  "soloOnly": true,
  "companionOf": "python-l3-09"
}
```

A "solo challenge" lesson is a normal lesson (own `id`, own URL, `soloOnly: true`) that extends another lesson. Setting `companionOf` to the parent lesson's `id` links the two: the Admin lesson list groups the solo lesson under its parent, and students who finish the parent lesson (live or solo) are offered a "Try the Solo Challenge" button that drops them straight into the companion in solo mode. The link is one-directional and lives on the solo lesson only — the parent lesson document is not modified. At most one solo companion is resolved per parent lesson; if more than one lesson sets the same `companionOf`, only one is shown.

Use `node cli/cli.mjs lessons link-solo` to preview a one-time backfill of `companionOf` for existing lessons that already follow the informal `<id>-solo` naming convention (add `--apply` to write it); it never overwrites an existing `companionOf` and flags `-solo`-suffixed lessons with no matching parent id for manual review.

### Lesson Numbers

```yaml
# Main lesson
id: k3f9x2qp7a
title: Boolean Flags
levelId: python-level-1
lessonNumber: 9
---
# Its Solo Challenge: no number needed, sorts straight after its parent
id: m8d2r6tw1c
title: Boolean Flags — Solo Challenge
soloOnly: true
companionOf: k3f9x2qp7a
---
# Half-term Solo Project after Lesson 6: same number as the lesson it follows
id: z5h1q9vb4e
title: Solo Project 1
soloOnly: true
levelId: python-level-1
lessonNumber: 6
```

Lesson ids are random, so the optional `lessonNumber` (a positive whole number) gives a lesson its place in its level. One shared order (`src/shared/lessonOrder.js`) is used by every lesson list: the Admin lesson list, the Builder's "Open from Firestore" picker and `node cli/cli.mjs lessons list`.

- Lessons group by level (level `order`, then title; lessons without a level last). Within a level, numbered lessons come first by `lessonNumber` ascending, then unnumbered lessons by title.
- A lesson with `companionOf` whose parent is in the list sorts directly after its parent (companions of one parent by title), whatever its own level or number. If the parent is missing, it sorts by its own level, number and title. In Admin it lists under its parent's level.
- On a shared number the lesson without `soloOnly` comes first, then its companion, then any other `soloOnly` lesson (a Solo Project), then by title.
- Lists show the number next to the title (`9 · Boolean Flags`); the classroom header (students and teacher) shows `Lesson 9` beside the level badge. Lessons without a number show only the title.
- Validation (Builder and `lessons validate`) rejects `0`, negative numbers, decimals and strings. `null` means no number.
- Like task `intent`, a Builder save or `lessons upsert` that leaves `lessonNumber` out keeps the stored number; set a new value to renumber, or `null` to clear it. Class forks copy it from their source lesson.
- `lessons list` (JSON and YAML) includes `lessonNumber`, `soloOnly` and `companionOf` for every lesson (`null` when unset); `lessons get` includes `lessonNumber` (`null` when unset).

---

## Common Task Fields

| Field | Required | Type | Notes |
|---|:---:|---|---|
| `id` | Yes | integer | Sequential task number. |
| `title` | Yes | string | Short task title. |
| `explainer` | Yes | string | Markdown shown to students. |
| `imageExpected` | No | boolean | `true` says this task should show a picture, for pictures attached after upload. Until it shows one (a Markdown image, `![alt](url)` or `![alt][ref]` with its definition, in `explainer` (an activity with no `explainer`: `description`) or a recap's `leftContent`; an `image` on a quiz option; or a Real or AI image pair), `lessons validate` warns and [`lessons ready`](lessons-ready-cli.md) fails. Code blocks, "See example" fences, table cells, comments, `intent` and an introduction slide's `explainer` don't count. Any task type; students and tutors see nothing. |
| `estimatedMinutes` | No | positive number | Approximate duration in minutes (decimals allowed, e.g. `7.5`); totalled in the builder. |
| `priority` | No | string | `core` (default) or `optional`. Teacher-facing only; students do not see task priority. |
| `peerHints` | No | string[] | Up to 6 short hints (≤ 60 characters) a classmate can send when helping on this task (peer help). Helpers see at most 6 hint cards, the lesson's first, then the platform's. They reach the stuck student without teacher review, so keep them general and kind, never the answer. Code tasks only (Python, Turtle, HTML, Scratch). |
| `sideQuests` | No | object[] | Up to 3 optional, **unchecked** side-quests for students who pass this code task while the class waits. Each is `{ title, kind, explainer, starter }`: `title` required (≤ 60 characters); `kind` one of `challenge` (default), `debug`, `predict` (label and icon only); `explainer` Markdown; `starter` the code (HTML: the `index.html` content). They unlock after the task's own check passes (live: only while the class is still on the task, and not while only one student has joined; solo: after a pass), each opens in its own scratch editor of the task's module, never changes the task's saved code and never feeds `carryCodeFrom`. Python, Turtle and HTML (`capabilities.sideQuests`); a warning elsewhere, where they are ignored. Needs a `check`. See [Side-quests](AUTHORING_GUIDE.md#side-quests). |
| `highlight` | No | string or `{ target }` | A control to pulse on each student's screen once when the task opens: a ring around it until the student uses it, or for 20 seconds (a still outline with reduced motion). Python, Turtle, Arcade, Electronics: `run`, `stop` (one shared Run/Stop button). Python also: `key:<symbol>`, one key on the touch key row (`:` `Tab` (indent), `(` `)` `[` `]` `{` `}` `"` `'` `,` `=` `#` `\` `%` `+` `-` `*` `/` `<` `>` `!` `.` `_`), written in quotes, e.g. `highlight: "key:("` (YAML can misread `#`, `"`, `:` and other symbols unquoted); it needs a tablet or a first touch of the screen (until then there is no key row, so nothing glows; a mouse PC never has one), and validation warns about touch screens. HTML: `run`. Scratch: `green_flag` (or `run`), `stop`, `costumes_tab`, `sounds_tab`, `category:<name>` with `<name>` one of `Motion`, `Looks`, `Sound`, `Events`, `Control`, `Sensing`, `Operators`, `Variables`, `My Blocks` (case doesn't matter). Keyboard activity tasks: `key:<key>`, any character on the UK layout (letters once, any case) or `Space`, `Enter`, `Tab`, `Shift`, in quotes (`highlight: "key:("`); it glows on the keyboard picture (`find_key`, `symbols`) or the on-screen keyboard (tablets: those modes plus `type_text`, `shortcuts`); `type_text` and `shortcuts` warn that laptops show no picture, and `edit_text`, `type_code` and `falling_words` warn that it shows nowhere. Checked against the task's own module (in a composed lesson, its `moduleType`) or, for an activity task, the activity's own targets: an unknown target is an error, and so is `highlight` on a quiz, information or Filesystem/Desktop task, or on any activity other than Keyboard ("the <activity> activity has no highlight targets"). `costumes_tab`/`sounds_tab` warn without `showCostumesTab`/`showSoundsTab`. Tutors can also highlight any of these live. |
| `recordingPart` | No | `{ start, pause?, end }` | This task's part of the lesson's `recordingUrl` video. Each time is seconds (`754`) or a clock time as YouTube shows it, in quotes (`"12:34"`, `"1:02:05"`); `end` must be after `start`, and `pause` (optional) between them. Solo mode only: the task shows "▶ Watch this part of the lesson" docked with its task card, opens big on the first play and plays only that part. Without `pause` it stops at `end` and offers Watch again. With `pause` it is two parts: the intro (`start` to `pause`) stops for the child's go; "Watch how it's done" (`pause` to `end`) is there quietly from the start of the go and turns big when the task's check passes (no check: after the first Run), and a finished card offers Next task or watching again. Next is never blocked. Any task type. Once one task has a part, tasks without one show no player; a lesson with no parts keeps the floating "Class recording" player. Not in live lessons. No Builder control yet, but a Builder save keeps it. With no check, "big" follows the first Run; Scratch, Files, Desktop and information slides have no run to wait for, so it is big from the start. A class fork adds `video` to each copied part (the video it was timed on): if the fork's `recordingUrl` is a different video the part is ignored until retimed and `video` removed. |
| `script` | No | `{ say, add? }[]` | For Ryan recording the lesson, never shown to students: what to say and type on this task, a line at a time, in the strip above the lesson. `say` (required) is the words; `add` is the code as it should look once the line is typed (new parts show bold). Aim for `say` up to 220 characters and `add` up to 6 lines of 40 characters: more may not fit, and validation warns. Any task type. No Builder control, but a Builder save and a class fork keep it. Sealed with the task's answers. See [recording.md](recording.md#the-script). |
| `carryCodeFromLesson` / `carryBlocksFromLesson` | No | `{ lesson, task }` | Start from the student's **own** saved work on a task of an earlier lesson (two-lesson projects). `lesson` is the stock lesson id (never a class fork's), `task` that lesson's task id. `carryCodeFromLesson` on Python, Turtle and HTML (files matched by filename); `carryBlocksFromLesson` on Scratch. The work comes from the class roster through the tutor's screen: an unmatched live student waits ("Waiting for your tutor to find your Lesson N work…") until the tutor matches them or chooses the starter; nothing saved, "No class", solo, presentation and preview use the starter. Can't be combined with `carryCodeFrom` / `carryBlocksFrom` on the same task. See [Two-lesson projects](AUTHORING_GUIDE.md#two-lesson-projects-carry-from-an-earlier-lesson). |
| `allowSharing` | No | boolean | Lets students offer this workspace to the whole class. Off unless set to `true`. The teacher approves every share before classmates see it, and classmates open it as a non-destructive copy they can run and edit without affecting their own work. Not valid on `quiz` or `information` tasks. |
| `mustSee` | No | boolean | `true` marks a task the tutor shouldn't skip (for example the task where students run code to see an error on purpose). In a live session, when the tutor moves the class forward past a `mustSee` task the class hasn't been on yet (Next twice, or jumping from the task list), the app asks "Skip “…”?" with **Go to it** and **Skip anyway**. Being on the task once clears the warning. Any task type; ignored in solo mode. |
| `taskMode` | No | string | `both` (default), `live`, or `solo`. Any other value fails validation (a typo would otherwise hide the task in both modes). |
| `taskType` | No | string | Omit for code tasks. Use `information` or `quiz` for non-code task types, or `code_arrange` for a drag-and-drop runnable-code task (see "Code Arrange Task Fields" below). |
| `moduleType` | Required for composed code | string | Workspace for this code task: `python`, `arcade`, `turtle`, `html`, `scratch`, `filesystem`, `desktop`, `electronics`, or `roblox`. |
| `moduleId` | No | string | ID of a named entry in the lesson `modules` array. It distinguishes separate instances of the same workspace type. |
| `ledBurnout` | No | boolean | Electronics tasks. `true`: an LED powered with no resistor in its loop goes pop (smoke, a cracked LED, a message and an undo button) until it has one. Default `false`. Checks are unchanged. See [electronics.md](electronics.md#leds-that-pop-ledburnout). |
| `showBlocks` | No | boolean | Python, Turtle, Arcade Kit and Electronics (MicroPython) tasks. Default `true`: the editor draws a coloured bracket beside the lines each `:` header controls, with a **Blocks** button students and tutors use to hide them on their device. `false` hides the brackets and the button for this task. Anything other than `true`/`false` fails validation. See [python.md](python.md). |
| `showVariables` | No | object | Python and Turtle tasks: the **name-tag panel**, off unless set. `{ mode, at, hide, predict, target }`: `mode` `view` (default), `predict` (students fill in `predict` names before Run; pair with a `variables_predicted` check; an entry may be `{ name, answer: boolean \| number \| text, choices }` for True / False buttons, a number field, a quoted text box or choice buttons; `predictType: [names]` asks for the type instead, checked by `types_predicted`) or `target` (shows `target: { name: value }`, display only); `at` `end` (default) or `marker` (the first time the program reaches the line after a `#@peek` marker line); `hide` names never shown; `visuals` (default `true`) draws lists and dicts as swatches, bars, pictures, tables and cards; `stageLists` `size` (default), `picture` or `tiles` for a list drawn with the Stage's `grid()`; `lockRun` (predict mode, default `true`) keeps Run disabled until every prediction is in, until the first Run; `placement` (predict mode, Python) `side` (default) or `above`, which shows the tags above the code until the first Run. `link` (default `true`) gives each tag and its variable in the code the same colour and number; `false` turns it off. A warning on other modules, where it is ignored. See [python.md](python.md#name-tag-panel-showvariables). |
| `setupCode` | No | string | Python and Turtle tasks: **hidden setup**, Python run first on every Run in the same program as the student's code (its variables show in the name-tag panel; checks see the whole program's state), never shown in the editor. The student's line numbers are unchanged; an error in it shows students "This task's setup has a problem — tell your tutor." Validation checks brackets, quotes and indentation only. A warning on other modules, where it is ignored. See [python.md](python.md#hidden-setup-setupcode-setupnote). |
| `setupNote` | No | string | Python and Turtle tasks: one short line above the editor saying what `setupCode` made, e.g. `playlist already exists`. |
| `puzzle` | No | object | Python and Turtle tasks: **puzzle rules**, `{ onlyEdit, maxLines, par, noNewLines }`, each optional. `noNewLines: true` stops students adding a line anywhere ([edit zones](python.md#edit-zones-one-line-slots-and-lines-that-stay-first-or-last-slot-lock-first-lock-last-puzzlenonewlines)). `onlyEdit: [lineNums]` locks every non-blank starter line except these (line numbers in the starter as the student sees it); `maxLines` shows a live "3 / 4 lines" counter and is the `max_lines` check's limit (lines of code: not blank, not only a comment); `par` (lines changed or added compared with the starter) is never pass/fail — after a pass students see "Solved in 2 changes (par 1)" or "Solved at par ⭐". Validation errors when the complete code is over `maxLines` and warns when it is over `par`. Lines can also be locked one by one with a `#@lock` marker line above them, kept first or last with `#@lock-first` / `#@lock-last`, and made one-line slots with `#@slot`. See [python.md](python.md#puzzle-rules-puzzle-and-the-max_lines-check). |
| `runCounts` | No | string | Python and Turtle tasks: how many times each `#@count` line ran (the marker on the line above; up to 3). `predict`: a number box at the end of each marked line, Run waits until every box is filled, then "ran 3 times ✓"; `show`: "ran 3 times" after each Run. Works with or without `showVariables`. Checks `runs_predicted` (optional `lines`) and `line_run_count` (`line`, `operator` equals / min / max, `value`). See [python.md](python.md#run-counts-runcounts-count). |
| `layout` | No | object | Python and Turtle tasks: `{ firstPane: picture \| tags \| console }`, the result tab selected when the task opens on a tablet or small screen (where the editor sits beside, or above, one tabbed result pane). Default: what the task is about (Tags in predict / target mode, the Picture for a `stageTarget` or on Turtle). A tab the task doesn't have is ignored. See [python.md](python.md#screen-layout-layout). |
| `stageTarget` | No | object | Python tasks: the **Python Stage**'s target picture, `{ code, ghost }`. `code` is Python that draws the target with the `stage` module (run once, silently); `ghost` (default `true`) starts the faint target shown. Gives the Stage a ghost to draw over and, after Run, a Differences view; needed by `stage_matches_target`. A warning on other modules, where it is ignored. See [python.md](python.md#stage-drawing-beside-the-console). |
| `course` | No | object | Turtle tasks: **course mode**, the turtle becomes a vehicle driven round a map. `{ type, vehicle, map \| maps }`: `type` `grid` (a text map: `#` wall, `.` road, `G` goal, `*` pickup, `>` `<` `^` `v` start; `forward()` moves whole squares, turns are quarter turns) or `track` (`{ start: { x, y, heading }, goal: { x, y, r } \| { rect: [x1, y1, x2, y2] }, walls: [[x1, y1, x2, y2] \| { rect }], pickups: [[x, y]], trackCode }` in turtle coordinates); `vehicle` `turtle` (default), `car`, `rover`, `boat` or `drone`; `maps` (up to 6) runs the code once per map. Adds the sensors `wall_ahead()`, `wall_left()`, `wall_right()`, `at_goal()`, `on_pickup()`, `collected()` and the checks `course_goal_reached`, `course_no_crash`, `course_pickups`, `course_max_moves`. See [turtle.md](turtle.md#course-mode-course). |
| `copyCode` | No | string | Python, Arcade Kit, Turtle, Electronics (its MicroPython tab) or HTML code task snippet shown in a read-only reference panel above the student editor. Students cannot select or copy directly from this panel. Missing or blank values hide it. A line that is only `#@yours` shows as a dashed "some code goes here" row at its indent (see [python-tasks.md](python-tasks.md#change-view)). |
| `copyAfter` / `copyBefore` | No | string | Python, Turtle, Arcade Kit and Electronics (in the Micro Controller's code): the exact text of the line the `copyCode` lines go after (or, at the top, before). The panel shows it dimmed, then the lines in green with **Add**, then (when the starter has one) the starter line on their other side, dimmed; when the last line ends in `:`, the starter lines it wraps as a "Select these lines and press Tab" note (needs a Complete stage). One at most. See [python-tasks.md](python-tasks.md#change-view). |
| `copyIdeas` | No | idea array | Python only: 2 to 4 ideas for a make it your own task, each a tab in the "What to change" box (`emoji`, `title`, `copyCode`, optional `copyAfter` / `copyBefore`). Not with `copyCode`. See [python-tasks.md](python-tasks.md#idea-tabs-copyideas). |
| `arcadeTools` | No | string | Arcade Kit only: `none` (default), `sprites`, `tilemaps`, or `both`; controls which visual editors students receive. |
| `arcadeDesign` / `completeArcadeDesign` | No | object | Arcade Kit only: portable authored pixel-sprite and tilemap data for Starter / Complete. A code stage may instead carry `arcadeDesign`. See `arcade.md`. |
| `taskActivity` | No | string | Author-only tag naming the task's Lesson Format Glossary format and pattern, e.g. `Code Task, Debug Code Task` or `Quiz: What Is the Error?`. Never shown to students. Free text, but `src/shared/taskActivity.js` reads the pattern (badges use it) and validation warns about an unrecognised one; `lessons capabilities` → `taskActivity` lists them, and [badges.md](badges.md) has the table (e.g. `Quiz: Which Construct Fits?`, `Quiz, Poll`). |
| `badgeHints` | No | object | `{ suggest: [badgeId], suppress: [badgeId] }`: treat a real pass here as a pattern badge's trigger, or never suggest a badge from this task. See [badges.md](badges.md#badgehints). |
| `check` | No | object or array | Completion check. Arrays require every check to pass (in Scratch, a run judges every check in the list, block checks included). A code task with **no** `check` never auto-completes and never completes on Run — its check-passed state stays permanently false and it's never logged as passed in teacher reports. This does **not** block the student from advancing to the next task; forward navigation isn't gated by check state. Arcade is a special case: **Run game** evaluates only generic `code` checks and `run_attempted` (there is no captured output or game-state check yet — see `docs/authoring/arcade.md`), so use `code` checks to gate progression on an Arcade task. Turtle tasks may mix `code`, `output`, `code_no_error` and `variable_*` checks with turtle checks (see `docs/authoring/turtle.md`). Demo tasks the student only runs use `type: run_attempted` (passes once Run / Run game / Scratch's green flag is pressed; optional `requireSuccess`) in every module with a Run button — see `docs/authoring/python.md` "Run Attempted Check". |
| `feedbackChecks` | No | object or array | Detect nudges or wrong patterns using the same shape as completion checks. Requires a completion `check`. Supported by all eight workspace modules: Python, Turtle, Arcade Kit, HTML, Scratch, Filesystem, Desktop and Electronics. `mode: blocking` fails the task when matched; `mode: nudge` shows guidance without failing. `show: after_attempt` is the default; `show: on_idle` runs after the learner pauses editing (HTML idle feedback is code-check only). A feedback check may also set a positive `priority` (lower is shown first) and a `stageOffer` to give targeted help. |
| `incorrectChecks` | No | object or array | Legacy alias for blocking `feedbackChecks`. Use `feedbackChecks` in new lessons. |
| `_checkTested` | No | boolean | Builder-only validation flag set when an author has run/tested the completion checks in the builder. It is not read by the student experience. |

---

### Composed module instances

New lessons use `type: "composed"`. Every code task then supplies `moduleType`; information and quiz tasks are lesson-wide. When no `modules` array is authored, LaunchPad derives one module instance per `moduleType`.

Use `modules` with task `moduleId` when a lesson needs named or repeated workspace instances. A module object is `{ id, type, title?, sandbox? }`, where `type` is one of `python`, `arcade`, `turtle`, `html`, `scratch`, `filesystem`, `desktop`, or `electronics`. The module's optional `sandbox` object uses the ordinary type-specific sandbox fields: `sandboxStarter` (Python/Arcade/Turtle), `sandboxStarterFiles` (HTML), `sandboxStarter`/`sandboxToolbox`/`sandboxSprites`/`sandboxBackdrops` (Scratch), `sandboxStarterFs` (Filesystem), `sandboxStarterDesktop` (Desktop), or `sandboxStarterCircuit` (Electronics). Each sandbox is isolated from the others. Without an authored module sandbox, the first code task in that module supplies the starting sandbox state.

When both `moduleId` and `moduleType` are supplied, they must identify the same workspace type. Carry-through can only reference earlier code tasks in the same named module, including when two modules share a type.

Legacy lessons may retain a single `type` of `python`, `arcade`, `turtle`, `html`, `scratch`, `filesystem`, `desktop`, or `electronics`.

---

## Task Format Matrix

| Workspace module type | Code task | Information | Quiz |
|---|---|---|---|---|
| `python` | Python editor + output | Supported | Supported |
| `arcade` | Python game editor + canvas | Supported | Supported |
| `turtle` | Python editor + turtle-graphics canvas | Supported | Supported |
| `html` | Multi-file editor + iframe | Supported | Supported |
| `scratch` | Scratch blocks + stage | Supported | Supported |
| `filesystem` | Virtual file manager | Supported | Supported |
| `desktop` | Windowed desktop shell + File Manager app | Supported | Supported |
| `electronics` | Editable breadboard | Supported | Supported |

In a composed lesson, every code task chooses one row with `moduleType`; `moduleId` optionally selects a named instance of that row's workspace.

`information` and `quiz` tasks ignore code fields such as `starterCode`, `starterFiles`, `starterBlocks`, `starterCircuit`, and carry-through fields.

Python, HTML, Arcade Kit, Turtle, Electronics, and Scratch code stages use `role: starter | support | complete`. The first Starter is the default; teachers may apply any Starter to a class or individual learner. Arcade Kit Starter stages carry `code` plus `arcadeDesign` (sprites and tilemaps); Electronics Starter stages carry `circuit`; Scratch Starter stages carry `blocks` and `prebuiltStacks` (`predefinedBlocks` is legacy). Every Support stage is an offerable read-only reference: Arcade Kit, Turtle, and Electronics currently show code only, while a Scratch Support stage carries `markdown` (the read-only reference the student sees, rendering fenced or inline Scratch blocks; the panel is empty without it) and optionally `blocks` (loaded only when the stage replaces the student's work, and shown on the teacher's stage tab). See `scratch.md` Sprite Object. Complete stages are revealed read-only before the student or teacher explicitly takes them over, using the same preview-then-replace flow as Support stages. A Python Complete stage shows only what changes from the lesson's step before it (the earlier Complete or whole Support stage, else the starter), the same for every student and never compared with the student's own code; `show: full` opts out to the whole program. A Support stage does the same only with `show: change` (read as an excerpt). Either may set `changeNote`, one plain sentence (120 characters or fewer) shown above the change; see [python-tasks.md](python-tasks.md#change-view). Legacy `core`, `extension`, and `solution` roles remain readable for existing lessons.

### Code stage runtime behaviour

- **Labels are shown to students**, not just teachers — a revealed stage's `label` is the panel header the student sees, and it's interpolated into the confirmation text when a stage push would replace their work (e.g. "This will replace your current work with '{label}'").
- **The `check` lives on the task, never on a stage.** Every stage — Starter, Support, or Complete — is graded against the one `check` defined on the task; there is no way to author a stage with its own, differently-graded check. Loading a Complete stage doesn't evaluate the check against it — it force-sets the task to passed directly.
- **Support-stage reveal is offer-based, one at a time, and happens in both live and solo sessions**: after each failed run or check (including runtime/syntax errors), the student is offered the next not-yet-revealed Support stage. They must click to open it. Revealing is non-destructive — it opens a side reference panel and never touches the editor. A teacher can also reveal a Support or Complete stage reference for one student instantly from the student roster, with the same non-destructive effect.
- **Starter/Complete stage pushes from a teacher are destructive but consent-based**: the teacher's push is a request the student must accept or decline before their editor/files are overwritten. This is different from a Support-stage reveal, which needs no confirmation because it doesn't touch the student's own work.
- **Targeted feedback offers** (`stageOffer`, below) can point at either a Support stage or a Complete stage. A `preview` action is always non-destructive; a `replace` action always asks the student to confirm before overwriting their work.

### Solo-mode complete-code self-reveal

A student working in **Solo mode** (no teacher/live session) can destructively overwrite their own code with the task's Complete stage, without any teacher involved. This is distinct from the teacher-driven push covered above and from the read-only `copyCode` panel: it actually replaces the student's saved work and immediately marks the task's `check` as passed, the same as a genuine solve.

- Offered only once the student has exhausted any authored Support stages and failed the check (or a run) at least twice (`checkFailCount >= 2`). It is **not available in a live session** — teachers still use the destructive stage push described above for that.
- Available for every module type that has a Complete stage: Python, HTML, Arcade Kit, Turtle, Scratch, Filesystem, and Electronics.
- **Python, Turtle, and HTML** show a read-only "See complete code?" preview first; only after that preview has been opened does a second offer appear to load it into the editor.
- **Arcade Kit, Scratch, Filesystem, and Electronics** have no preview step — the single offer to load the complete solution is destructive immediately.
- There is **no confirmation dialog** before the destructive load (unlike moving to a stage, which does ask the student to confirm) — the button's label ("Load complete code into my editor", or "Replace my code with this" while a Complete stage's change view shows only its changes) is the only warning.

### Targeted feedback-stage offers

Link a feedback check to a current code stage when that check identifies a specific misconception. `stageIndex` is zero-based and refers to the task's existing `codeStages` order; it can target a `role: complete` stage for a guided solution reveal as well as a Support stage. The matching feedback check with the lowest `priority` is the only one surfaced for that attempt; checks without a priority keep their array order for compatibility. `afterMatches` is the number of matching attempts before the offer appears and defaults to `2`.

```yaml
feedbackChecks:
  - type: code
    operator: not_contains
    value: "for "
    hint: "Use a loop to repeat the greeting."
    priority: 1
    stageOffer:
      stageIndex: 0
      action: preview # preview | replace
      afterMatches: 2
```

`preview` opens the named stage read-only from the feedback banner and keeps the student's work. `replace` offers the named stage from the same banner, but the student must confirm before their work is replaced. A later matching attempt offers the stage again if the student previously declined or did not use it. Removing a stage in the builder removes links to it and keeps later stage links aligned.

When a feedback check matches in the Builder **on a Python code task**, its result area includes a **Student feedback preview**. Use it to exercise the same preview or replacement prompt a learner will receive; replacement previews never alter the lesson's authoring code. This preview is currently Python-only (`TargetedStageOfferPreview`, rendered from `PythonTaskWorkspace.jsx`) — HTML, Scratch, Filesystem, and Electronics tasks support `stageOffer` the same way at runtime, but the Builder has no equivalent preview tool for them yet, so double-check those with the module's real student view instead.

## Draft lessons

Draft is a lesson-level `draft: true` mode, not a task type. Draft tasks remain normal information, quiz, code, or group tasks. Every Draft task needs a title and non-empty author-only Markdown `intent`; Draft allows incomplete learner-facing and task-specific fields but still validates task shapes and type values. Final lessons restore all ordinary validation requirements.

`intent` remains stored after Draft is cleared and is never shown to learners. Do not use lesson stages, `taskType: draft`, intended-type fields, or review-note metadata. The canonical YAML contract and command behaviour are in `docs/authoring/lesson-schema-yaml.md`.

Topic references are collected from task `topicLinks` and from `[[topic-id]]`, `[[topic-id|Custom label]]`, and `#topic/topic-id` links throughout task content, including nested hints and grouped tasks. Final lessons must reference entries in the Topic Library before saving.

## Information Task Fields

| Field | Required | Notes |
|---|:---:|---|
| `taskType` | Yes | Must be `"information"`. |
| `informationType` | No | `standard` (default), `recap`, `introduction`, or `badges` (the Badge Summary, "Today's Coding Moments"; live only, skipped in solo — see [badges.md](badges.md#badge-summary-task)). |
| `title` | Yes | Shown in progress UI. |
| `explainer` | Yes* | Markdown content. Required for `standard` and `recap`. Optional for `introduction` (renders lesson metadata) and `badges` (shown above the class wall). |
| `leftContent` | No | Left-pane Markdown for `recap` only. |

---

## Code Arrange Task Fields

**Authoring YAML note:** the field names below (`taskType`, etc.) are the internal/JSON form this page documents, per the header above. In authoring YAML, use `type: code_arrange` — matching how `docs/authoring/AUTHORING_GUIDE.md` already phrases `type: information`/`type: quiz` for the other two special task types — and `cli/yaml-converter.mjs` converts it to `taskType: code_arrange` on ingest. `type: code_arrange` is preferred, but a literal `taskType: code_arrange` key in the YAML is also carried through as written and works the same.

`taskType: "code_arrange"` is a drag-and-drop runnable-code task, alongside
`information` and `quiz` — not a `quiz` sub-type, since `quiz` tasks must
never carry code/output check fields (see `docs/authoring/quiz-tasks.md`)
and this task type needs exactly those fields. Students assemble a program
line by line and run it for real through the Python or HTML pipeline — the
same Pyodide/HTML run function and the same check evaluator
(`src/modules/checks.js`) an ordinary code task uses, unmodified. Completion
is decided by running the assembled code against the task's ordinary
`check`, not by matching tile identity or order.

Every line in `lines` is authored the same way: as an ordered `parts`
sequence alternating fixed text and blanks — never parsed out of a `___`
marker in a text blob. A blank (`{type: "slot", id, code}`) owns its correct
value; a text segment (`{type: "text", text}`) is fixed, non-draggable
content. A line that's just a single blank with no surrounding text (e.g.
`parts: [{type: "slot", id: "L1", code: "for i in range(5):"}]`) behaves
like a traditional whole draggable line; a line mixing text and blanks
reads like `for i in range(___):`. There is no separate schema branch for
either case — it's purely how many/which parts a line has. A line may also
have no blanks at all (every part `type: "text"`) — it renders as fixed,
non-interactive context, e.g. a variable declaration the student doesn't
need to arrange. At least one blank is still required somewhere in the
task as a whole (across all of its lines combined).

There is exactly one shared tile pool for the whole task: every blank's own
correct code, plus the task-level `distractors` list (`{id, code}[]`). Any
tile in that pool can be dropped into any blank — whatever tile currently
sits in a blank, correct or distractor, is exactly what gets spliced into
the final program and run: a distractor produces a real error or wrong
output, never a silent exclusion.

Supported for `moduleType: python`, `turtle` and `html`.

**Turtle and Stage arrangements.** With `moduleType: turtle`, or a `python` arrangement whose code
imports `stage` (`from stage import *` on a fixed line or in a blank) or that has a `stageTarget`,
the board sits where the code task's editor would, inside that module's own workspace: the Turtle
canvas (animation and Skip, slow-mo, the name-tag panel, course mode's maps, sensors, crashes and
map tabs) or the Stage pane (`stageTarget` ghost and Differences), with the console, and the
same Picture · Tags · Console tabs on smaller screens. The module's own task fields work as on a
code task: `course`, `slowMo`, `showVariables`, `layout`, `setupCode` on Turtle; `stageTarget`,
`slowMo`, `showVariables`, `layout`, `setupCode` on Python. So do its checks: `turtle_*` and
`course_*` checks, or `stage_*` checks, beside `output` / `code` checks. Everything else
(tiles, blanks, distractors, tile feedback, the tutor's board, the report's attempts) is as
below. A plain Python arrangement (no `stage`) keeps its board with the console under it.

`interactionMode`, `tests`, and code carry-through (`carryCodeFrom`) are not
supported for `code_arrange` in this version — omit them. In the Lesson
Builder, choose **Arrange** in the task format picker (composed lessons
only); every line uses the same part-by-part composer (a new line defaults
to a single blank, the whole-line shape, as a starting point).

| Field | Required | Notes |
|---|:---:|---|
| `taskType` | Yes | Must be `"code_arrange"`. |
| `arrangeMode` | No | `slots` (default, the tiles-into-blanks task this table describes) or `indent` (lines fixed in order, the student sets each line's depth; Python and Python Turtle — see "Indent mode" below). |
| `moduleType` | Yes | `python`, `turtle` or `html`. Selects which run pipeline executes the assembled code, and for `turtle` (or a `python` arrangement that imports `stage`) the workspace the board sits in (see "Turtle and Stage arrangements" above). |
| `lines` | Yes | Ordered program lines: `{id, parts}[]`. At least one required. One assembled program line (`parts` joined together) is produced per entry, in order, joined by newlines. |
| `lines[].id` | Yes | Stable string id for the line (Builder list identity/reordering only — not itself a pool tile id). |
| `lines[].parts` | Yes | Ordered sequence alternating fixed text and blanks: `{type: "text", text}` or `{type: "slot", id, code}`. A line may have zero `slot` parts (fixed context); the task as a whole needs at least one `slot` part somewhere across all lines. |
| `lines[].parts[].id` | Slot parts | Stable string id; doubles as the id of that blank's own "correct" tile in the task's shared pool. |
| `lines[].parts[].code` | Slot parts | The exact correct value for this blank. |
| `lines[].parts[].wrongTiles` | No | Slot parts, [tile feedback](#tile-feedback): tiles known to be wrong in this blank, `[{tileId, hint}]`. `tileId` is another blank's id (that blank's own tile) or a distractor's id. The blank turns red with `hint` the moment one is dropped in. |
| `lines[].parts[].alsoAccepts` | No | Slot parts, [tile feedback](#tile-feedback): tile ids that are also fine in this blank (`[tileId]`), never flagged here, e.g. two independent lines that can go either way round. |
| `distractors` | No | Task-level list of extra wrong tiles, shared by every blank in the task: `{id, code, hint?}[]`. `hint` (optional, [tile feedback](#tile-feedback)) is shown the moment that tile is dropped into any blank. |
| `entryFile` / `starterFiles` | HTML only | Same shape as ordinary HTML tasks (see `docs/authoring/html.md`); the assembled lines become `entryFile`'s content, so `entryFile` **must** name one of the `starterFiles` (any placeholder `content`, an empty string is fine) — validation fails otherwise. Without `entryFile`, the first starter file is used. Other files (e.g. `style.css`) are not assembled from tiles. |
| `check` | Yes | Same `output`/`code`/`output_line_count`/`code_no_error`/`code_structure` checks as an ordinary Python task (`code_structure` sees the indentation of the assembled program), or the same `html_element_*`/`output`/`code` checks as an ordinary HTML task, or the `turtle_*` and `course_*` checks of a Turtle task, or the `stage_*` checks of a Python Stage task — see `docs/authoring/python.md` / `docs/authoring/html.md` / `docs/authoring/turtle.md`. The authored solution (every blank holding its own `code`) is checked against the task's `code` checks when the lesson is validated, and a failure is a warning; `output` and element checks need a real run and are not tried. For Python and Turtle, a solution line after a block opener (`…:`) that isn't indented also warns. |
| `feedbackChecks` | No | Same shape as other code tasks. |

**What an arrange attempt records.** Run is only enabled once every blank is filled, and each Run
is logged as one attempt for the task exactly like an ordinary code task (`taskType: code` in the
session report). The attempt's `submission` is the assembled program text built from the tiles
(for HTML, the assembled `entryFile` as part of the files map), the same text the checks ran
against. Running the same program again without
changing a tile adds a retry to the previous attempt rather than a new attempt. A tutor's manual
pass, or the class moving on, without a passing run shows as an override (`overridden_failed` when
the last run failed). Each attempt also records its tile `placements` (blank id -> tile id), so a
wrong-blank guess can be told from a wrong-content one. See [session-reports.md](session-reports.md)
for the report format.

### Tile feedback

Optional, per task: flag a tile the moment it is dropped into a blank where it is **known to be
wrong**, with a hint about why, like fill-in-the-blank's instant red blank. The blank turns red and
the hint shows under the line (no hover, so it works on touch screens).

- **A distractor in any blank** shows its `hint`, or "This piece doesn't belong in this program."
  when it has none.
- **A tile in a blank's `wrongTiles`** shows that entry's `hint` (it overrides the distractor's own
  hint for that blank; with no hint, the distractor's hint or a default is used).
- **A tile in a blank's `alsoAccepts`** is never flagged in that blank.
- **Anything else is never flagged**: a blank's own tile, and another blank's tile that isn't
  listed. Nothing is ever marked right, so arrangements that work another way (independent lines
  swapped) still pass.

Tile feedback never decides completion: Run stays available whatever is flagged, and the task is
still marked by running the program against `check`. It is opt-in: a task flags nothing until it
authors at least one distractor `hint`, `wrongTiles` or `alsoAccepts`, so existing lessons behave
exactly as before; once it does, every distractor is flagged (with the default hint when it has
none). Each flagged drop is logged in the session report as a tile miss (`tileMisses`), never as an
attempt. Validation warns when a `wrongTiles`/`alsoAccepts` `tileId` isn't a blank or distractor id
in the task, or when a tile is in both lists for the same blank (`alsoAccepts` wins). In the Lesson
Builder, each distractor has a hint box and each blank a **Tile feedback** list (Run decides /
Wrong here + hint / Also fine here for every other tile).

```yaml
lines:
  - id: l1
    parts:
      - {type: text, text: "score = "}
      - {type: slot, id: s1, code: "int", wrongTiles: [{tileId: s3, hint: "That one updates a total. Which piece turns typed text into a number?"}]}
      - {type: text, text: "(code_text)"}
  - id: l2
    parts:
      - {type: text, text: "print(f\"Welcome back, "}
      - {type: slot, id: s2, code: "{pet}"}
      - {type: text, text: "!\")"}
  - id: l3
    parts: [{type: slot, id: s3, code: "total += 1"}]
  - id: l4
    parts: [{type: slot, id: s4, code: "a = 1", alsoAccepts: [s5]}]
  - id: l5
    parts: [{type: slot, id: s5, code: "b = 2", alsoAccepts: [s4]}]
distractors:
  - {id: d1, code: "{\"pet\"}", hint: "Quote marks mean 'use exactly this text'. Do you want the word pet, or what the name tag pet is stuck to?"}
```

### Python Example (a whole-line blank + a line with an inline blank, sharing one pool)

```yaml
- title: Print the first five even numbers
  type: code_arrange
  moduleType: python
  explainer: Drag the line into place and fill in the blank to print 0 2 4 6 8, one per line.
  lines:
    - id: L1
      parts:
        - type: text
          text: "for i in range("
        - type: slot
          id: S1
          code: "5"
        - type: text
          text: "):"
    - id: L2
      parts:
        - type: slot
          id: L2
          code: "    print(i * 2)"
  distractors:
    - id: S1d1
      code: "10"
    - id: D1
      code: "    print(i + 2)"
  check:
    type: output
    operator: equals
    value: |
      0
      2
      4
      6
      8
```

### HTML Example

```yaml
- title: Arrange a heading and paragraph
  type: code_arrange
  moduleType: html
  explainer: Build the page by arranging the lines.
  entryFile: index.html
  starterFiles:
    - name: index.html
      type: html
      content: ""
    - name: style.css
      type: css
      content: "h1 { color: navy; }"
  lines:
    - id: L1
      parts:
        - type: slot
          id: L1
          code: "<h1>Hello</h1>"
    - id: L2
      parts:
        - type: slot
          id: L2
          code: "<p>Welcome to my page.</p>"
  distractors:
    - id: D1
      code: "<h2>Hello</h2>"
  check:
    type: html_element
    operator: exists
    selector: h1
```

### Indent mode (`arrangeMode: indent`)

For practising **which block a line belongs to**. The lines are fixed in their authored order and
the student can't reorder, add, remove or edit them; they only change how far each line is
indented, by dragging it sideways (it snaps to whole steps), with its ← → buttons, or with ← →
while it has keyboard focus (↑ ↓ move between lines). Run assembles the program at the chosen
depths (4 spaces per step) and runs it through the normal Python pipeline, so `check`,
`feedbackChecks` (including `code_structure`) and an `IndentationError` all behave exactly as for
any arrange task. Every arrangement is runnable, so Run is available straight away.

With block brackets on (the default), every line ending in `:` gets the same coloured bracket as
the Python editor's, around the lines it currently controls, redrawn as lines move; an
`elif`/`else` level with its `if` shares the `if`'s colour. Students can hide them with the
board's **Blocks** button (remembered on that device); `showBlocks: false` hides both.

**Fix the indent** tasks give some lines a `start` depth that is deliberately wrong; `depth` is
always the correct answer, so a tutor's **Complete (show answers)** and the Builder's **Load
authored solution** can fill it in, and the answer is hidden in the published lesson like other
arrange answers.

| Field | Required | Notes |
|---|:---:|---|
| `arrangeMode` | Yes | `indent`. |
| `moduleType` | Yes | `python` or `turtle` (a Turtle or Stage indent task runs in its workspace like any Turtle or Stage arrangement). |
| `lines` | Yes | Ordered program lines: `{id, code, depth, start?, locked?}[]`. |
| `lines[].id` | Yes | Unique string id. |
| `lines[].code` | Yes | The line's code **without** leading spaces (validation fails if it starts with a space). |
| `lines[].depth` | Yes | The correct depth: a whole number of indent steps from `0` to `4`. |
| `lines[].start` | No | The depth the line starts at (default `0`). |
| `lines[].locked` | No | `true` fixes the line at its `depth`: shown greyed with a 🔒, it can't be moved. At least one line must be unlocked. |
| `showBlocks` | No | `false` hides the block brackets and the Blocks button (default `true`). |
| `check` / `feedbackChecks` | Yes / No | As above. |

`parts`, `distractors`, `entryFile` and `starterFiles` aren't used in this mode (lines with
`parts`, or any distractors, fail validation). The teacher's card shows "2/5 lines moved" (lines
no longer at their start depth); the session report records each Run's assembled program, so
depth mistakes are visible there. In the Builder, pick **Indent** under **Arrange mode**:
switching keeps the program (each line's leading spaces become its depth).

```yaml
- title: Line Up the Warmer Check
  type: code_arrange
  moduleType: python
  arrangeMode: indent
  explainer: Slide each line left or right so "Heating up!" only prints when the mode is warmer.
  lines:
    - { id: L1, code: 'guess = 15', depth: 0, locked: true }
    - { id: L2, code: 'mode = "warmer"', depth: 0, locked: true }
    - { id: L3, code: 'if guess < 20:', depth: 0 }
    - { id: L4, code: 'print("Too low")', depth: 1 }
    - { id: L5, code: 'if mode == "warmer":', depth: 1 }
    - { id: L6, code: 'print("Heating up!")', depth: 2 }
    - { id: L7, code: 'print("Round over")', depth: 0 }
  check: { type: output, operator: equals, value: "Too low
Heating up!
Round over" }
  feedbackChecks:
    - type: code_structure
      operator: not_nested_in
      inner: 'print("Heating up!")'
      outer: 'if mode == "warmer":'
      mode: nudge
      hint: Which line decides whether "Heating up!" prints? Line it up one step to the right of that line.
```

A feedback check **matches when its check passes**, so it describes the mistake: `not_nested_in`
fires when "Heating up!" has slipped out of the `if mode` block. Each `feedbackChecks` entry is a
check itself (`type`, `operator`, … with `hint` alongside), not wrapped in `check:`; an entry with
no `type` is dropped.

A "fix the indent" version of line 6 would be `{ id: L6, code: 'print("Heating up!")', depth: 2, start: 1 }`.

---

## Task Groups

```json
{
  "id": "g-1234567890",
  "type": "group",
  "title": "Loops",
  "subtasks": [...]
}
```

| Field | Required | Notes |
|---|:---:|---|
| `id` | Yes | String (e.g. `"g-1234567890"`) — not an integer. |
| `type` | Yes | Must be `"group"`. |
| `title` | Yes | Group display name. Subtask titles are independent: give each subtask its own `title`. |
| `subtasks` | Yes | Ordered task objects using the same format as top-level tasks. |

Groups may not be nested. `carryCodeFrom` / `carryBlocksFrom` references from within a subtask use the subtask's integer `id`.

---

## Validation Rules

`cli lessons validate|upsert|publish-yaml` (`cli/validate.mjs`, `validateLessonForMcp`) and the Lesson Builder (`src/builder/lessonUtils.js`, `validateLesson`) run **the same rules with the same messages**: both call the shared core in `src/shared/lessonValidation.js`, which hands type-specific rules to each task's workspace module (`validateTask` in `src/modules/<type>/definition.js`, chosen by the task's own `moduleType` in composed lessons) and `taskType: activity` tasks to their activity definition. See ADR 0008 and `docs/authoring/validation-errors.md` for every message.

**Enforced by both the CLI and the builder** (highlights):

- Lesson `id`, `type`, `title`, and at least one task are required; `recordingUrl` must be a YouTube link.
- `badgeOptions` values must be in range, and `badgeHints` must name built-in badges ([badges.md](badges.md)); an unrecognised `taskActivity` pattern is a warning.
- Every task needs a `title`; `estimatedMinutes`, `priority`, `allowSharing` and stage `role`s must be valid.
- Carry fields (`carryCodeFrom`, `carryBlocksFrom`, `carryFsFrom`, `carryCircuitFrom`, `carryDesktopFrom`) must reference an existing, earlier task in the same lesson module.
- Cross-lesson carry (`carryCodeFromLesson`, `carryBlocksFromLesson`) must be `{ lesson, task }` with nothing else, be the task's own module's field (Python/Turtle/HTML: `carryCodeFromLesson`; Scratch: `carryBlocksFromLesson`; no other task type), name another lesson, and not sit beside the task's in-lesson carry field. Whether the named lesson and task exist is checked only by `lessons publish`, as warnings.
- Information tasks need an `explainer` unless `informationType` is `introduction` or `badges`.
- Quiz tasks: multiple-choice needs at least two non-empty options and an `answer_equals` check (picture options, with `image` or `emoji` but not both, need `alt` of up to 200 characters, an `https` image or one emoji, and 2 to 4 options, and may leave `text` empty; pictures on any other quiz type are an error; see [quiz-tasks.md](quiz-tasks.md#picture-options)); match/fill-blank/short-answer quizzes have their own required-field rules; a poll (`quizType: poll`) needs 2–6 options with unique ids, no `check` and no pictures; a click-the-line quiz (`quizType: code_lines`) needs non-empty `code` and `correctLines` (whole line numbers inside the block, no repeats; `pick`, if set, must match their count; see [quiz-tasks.md](quiz-tasks.md#click-the-line)). Code-arrange tasks need lines, blanks, unique ids and a completion check, in the Python or HTML module.
- HTML code tasks should have files with unique filenames and an HTML entry file. Electronics tasks need a starter breadboard (`starterCircuit` or a Starter-role `codeStages` entry — though write `starterCircuit` regardless, or the Builder shows a "no starter breadboard yet" banner the validator does not). Filesystem and Desktop stages need their state.
- Check fields, for the completion check and every feedback check: Python/HTML/Arcade checks (submit mode cannot use run-required checks; DOM checks need a `selector`, attribute checks an `attribute`, style checks a `property`; variable checks a `name`, `variable_dict_key_value` a `key`, `variable_array_nth_item` a valid `index`; value checks a `value`, except `code_no_error`, `run_attempted`, `output_not_empty`, `output_empty`, `element_exists`, `element_attribute`, `element_style_property`, `variable_exists`, and `code_structure`, which needs `operator`, `inner` and `outer` and works only in Python tasks), the Python Stage checks (`stage_matches_target` needs `stageTarget.code` and a `tolerance` from 0 to 1, `stage_shape_count` a known `kind` and whole-number `min`/`max`, `stage_colour_used` and `stage_pixel` a known `colour`, `stage_pixel` one of `x`/`y` from 0 to 399, whole-number `row`/`col`, or a whole-number `index` (all counting from 0), `stage_text_shown` a `text` and an optional `operator` of `contains`, `equals` or `matches_regex`; Python tasks only — see `docs/authoring/python.md` "Stage"), Scratch checks (see `docs/authoring/scratch.md`), Turtle checks, filesystem checks (`fs_*`, including legacy aliases) and Electronics checks (`circuit_*` need a real component/control selector and, for connection checks, an endpoint `pin`). Neither validator inspects Electronics wire endpoints, so a wire naming a missing pin — or written as a `{ component, pin }` object instead of a `componentId.pin` string — passes validation while connecting nothing; see `docs/authoring/electronics.md`.
- `run_attempted` needs a module with a Run button (not Filesystem or Desktop), is a completion check only, takes a boolean `requireSuccess` (a warning where runs report no error: Arcade, HTML, Scratch) and no Scratch `evaluation: after_block_placed`; warnings beside `tests`, and on an Electronics board without a Micro Controller.
- Feedback checks need a completion check, valid `priority` and `stageOffer`; a blocking feedback check without a `hint` is a warning.
- Python `tests` entries need a `check` (missing or unnamed inputs are warnings).
- Warnings when the authored complete solution fails a static check, or when run-time checks still need a run in the Builder.

**CLI only:** `description` is required.

**Builder only** (they need browser APIs or Builder editing state):

- Scratch toolbox XML must parse if provided.
- Duplicate task ids are a warning (the Builder renumbers them on export).
- A completion check that hasn't been run since it was edited (`_checkTested`) is a warning.
