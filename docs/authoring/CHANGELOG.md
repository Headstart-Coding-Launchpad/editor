# Lesson Authoring Changelog

Author-facing changes that affect how lessons, tasks, topics, checks, assets, or lesson Markdown should be written.

Use this changelog when a platform or documentation change alters the lesson authoring contract. Keep entries newest first and link to the deeper reference doc when the change needs examples or field-level detail.

## What belongs here

- New, renamed, deprecated, or removed lesson YAML/JSON fields.
- New or changed task types, module types, quiz types, checks, feedback checks, or Markdown syntax.
- CLI validation, conversion, publishing, topic, or asset workflow changes that affect authors.
- Builder behavior changes that alter what lesson authors can save, validate, publish, or migrate.
- Compatibility notes for older lessons when authors need to update source files.

## What does not belong here

- Internal refactors with no author-facing lesson behavior change.
- UI polish that does not affect saved lesson fields or authoring workflow.
- Test-only, tooling-only, or deployment-only changes that authors do not need to know about.

## Entry format

Every new entry ends with one tag line, so lesson agents can tell at a glance what an entry
touches without reading all of it:

```markdown
- Affects: <modules / activities / areas> Â· Existing lessons: <no changes needed | what to change> Â·
  Resolves: authoring-requests/<yyyy-mm-dd>-<slug>.md
```

- **Affects:** module types (`python`, `scratch`, `desktop`, â€¦), activity ids (`keyboard`,
  `quiz_match`, â€¦), or an area (`cli`, `markdown`, `topics`, `all`), comma-separated.
- **Existing lessons:** `no changes needed`, or the change authors must make (for example "add
  `markdown` to blocks-only Support stages").
- **Resolves:** the authoring request(s) the change ships, comma-separated; `none` when there
  isn't one.

Entries written before 2026-09-29 are not tagged.

## 2027-01-01

- **Scratch: letter and number keys.** `when key pressed` and `key pressed?` now offer `a` to `z` and
  `0` to `9` as well as space, the arrows and `any`. A real keyboard is needed. See
  [scratch.md](scratch.md#keys).
- Affects: scratch · Existing lessons: no changes needed · Resolves: none
- **Roblox lessons: the tutor can point at a line.** In the window on a child in the Studio panel, a click on
  any line of their script shows it on that child's panel, with **Show me** to put their cursor there. Lessons
  need nothing for it, and a hint need not say "look at line 5". Children need the new panel file (1.4) from
  launchpadcoding.com/roblox/LaunchPad.lua; a 1.3 panel says it is old and otherwise works as before. The 1.4
  panel also stays on the task, read-only, while the child is in Play (to be confirmed in real Studio). See
  [roblox.md](roblox.md#teacher-tools).
  - Affects: roblox · Existing lessons: no changes needed · Resolves: none
- **Session reports: `recording` marks in the class sandbox have `taskId: null`.** They used to carry the
  task the class had left. `files[].unsure` is now also `true` when OBS closed and the file's end is not
  known. See [session-reports.md](session-reports.md#recording).
- Affects: session reports · Existing lessons: no changes needed · Resolves: none

## 2026-12-31

- **Three more badges find themselves, and seven more can be auto-awarded.** 🏁 Finisher (every task,
  optional ones too), 🦉 Recap Hero (every core recap question right first time) and 🌡️ Honest
  Check-in (a low confidence rating, then a real pass on the next checked task) now have rules. With
  Auto-award on, those three, 💯 Perfect Round, 🔨 Persistence, 🔧 Code Fixer (on tasks) and 🏋️ AI
  Trainer are given without a click. For Recap Hero, put at least two core questions after a recap
  slide in the same group, with "recap" in the slide's heading. See
  [badges.md](badges.md#finisher-recap-hero-and-honest-check-in).
  - Affects: all · Existing lessons: no changes needed · Resolves: none
- **Session reports: new field `recording`.** When a tutor records a live class with OBS, the report
  keeps the times to cut it by: `files[]`, each with `startedAt`, `stoppedAt`, `pauses[]` and `marks[]`
  (`{ at, taskId, is }`: `explain`, `demo`, `theirGo`, `paused`, `childWork`, `wrongScene`). No names.
  See [session-reports.md](session-reports.md#recording).
  - Affects: session reports · Existing lessons: no changes needed · Resolves: none
- **Roblox lessons: checks.** A Roblox task can now have a `check`: a line in a script (and whether it is
  inside, after or before another), a script with no typo, an object that is there, was created, resized
  or moved, or a property such as colour, material or anchored. A child in the Studio panel presses
  **Check my work** and gets your `hint`, or "Correct!"; typos are found by themselves. A check that
  already passes on the starter is an error (except beside `script_no_error`: typos cannot be read there).
  Children need the new panel file (1.3) from
  launchpadcoding.com/roblox/LaunchPad.lua; until then, and on the website, nothing is checked. The tutor
  sees each panel child's scripts live. See [roblox.md](roblox.md#checks).
  - Affects: roblox · Existing lessons: no changes needed; add a `check` where a task has one clear result · Resolves: none
- **Roblox lessons: new task type `moduleType: roblox`.** The child builds in Roblox Studio and
  LaunchPad shows the task: `steps` (1 to 6 `{ text, code?, image? }`), `checkIt`, a `stuck` list of
  hints, an optional `image`, and a one-line `explainer`. The website shows it all as a card, so a
  class can mix children on the website with children on the Studio panel (coming next). The new
  lesson field `studio: { folder, starter }` is the parts and scripts the panel will build, nested
  with `children` and checked against a list of allowed classes and properties. No checks yet. See
  [roblox.md](roblox.md).
  - Affects: roblox (new), quiz_multiple_choice, quiz_short_answer, cli · Existing lessons: no changes needed · Resolves: none
- **Roblox lessons: more in the Studio panel.** Multiple-choice quizzes answer on one tap and say
  "Correct!" or "Not quite right, try again."; short-answer quizzes work, with **Submit Answer**; text
  slides show their words (never pictures, so do not let the words depend on one); **Stuck? See a hint**
  opens `stuck` as on the website, and **✋ Help** replaces "I'm stuck". Tutors can send a written hint
  to a child in the panel. Slide words now count towards the panel's 100,000 characters. Children with
  the first panel need the new file from launchpadcoding.com/roblox/LaunchPad.lua. See
  [roblox.md](roblox.md#what-the-studio-panel-shows).
  - Affects: roblox, information, quiz_multiple_choice, quiz_short_answer · Existing lessons: no changes needed · Resolves: none
- **Roblox lessons: the opening slide, badges and the website's look in the Studio panel.** The
  introduction (`informationType: introduction`) and coding moments (`informationType: badges`) slides
  now show in the panel instead of "Eyes on your tutor", so open and close a Roblox lesson as any
  other. **Bold**, inline `code`, lists and code colours show as on the website; a recap's
  `leftContent` is its purple card. Tutors can award badges to children in the panel. Children need the
  new file (panel 1.2) from launchpadcoding.com/roblox/LaunchPad.lua. See
  [roblox.md](roblox.md#what-the-studio-panel-shows).
  - Affects: roblox, information · Existing lessons: no changes needed · Resolves: none
- **Roblox starter: more properties.** `SurfaceGui` takes `sizingMode`, `canvasSize: [w, h]` and
  `pixelsPerStud`; `SpawnLocation` takes `duration`; `Part` and `SpawnLocation` take `topSurface` and
  `bottomSurface`. A starter with its own spawn now removes the new place's default spawn pad. The
  Builder no longer offers Roblox for a task, and the Sandbox never offers a Roblox module.
  - Affects: roblox · Existing lessons: no changes needed · Resolves: none

## 2026-12-29

- **Scratch: more room to build.** The block palette tucks away once a block dragged out of it lands
  in the script; a category button or **Blocks** brings it back. On a laptop or a sideways tablet the
  task card also folds sideways to a strip, with the goal (the explainer's first line of words) kept
  in one line above the script, so start an explainer with the goal in one short sentence. Where an
  explainer asks for a second block, write "Tap **Looks** (or **Blocks**), then drag…". See
  [scratch.md](scratch.md#calm-screen).
  - Affects: scratch · Existing lessons: no changes needed · Resolves: none

## 2026-12-28

- **A script for recording: new optional task field `script: [{ say, add? }]`.** Recording mode now
  has a strip above the lesson, in place of the pop-out window, that shows the script a line at a
  time: the words to say, the next ones, and the code to type with its new part bold. `say` up to
  220 characters, `add` up to 6 lines of 40 characters (validation warns above that). Students never
  see it. A Builder save and a class fork keep it. With OBS linked, recording pauses between tasks,
  and the times in the download are places in the OBS file. See
  [recording.md](recording.md#the-script).
  - Affects: all, cli · Existing lessons: no changes needed · Resolves: none
- **New address: `https://launchpadcoding.com`** (from the day the site moves). Old
  `headstart-coding-launchpad.github.io/editor/` links are sent on to it. Give new links on the new
  address, with no `/editor`. `launchpadcoding.com/<lessonId>` is a short solo link, the same as
  `/#/go/<lessonId>`.
- Affects: all · Existing lessons: no changes needed · Resolves: none
- **Electronics: LEDs that pop, new optional task field `ledBurnout: true`** (Builder: **LEDs pop
  without a resistor**, under the board). An LED powered with no resistor in its loop puffs smoke
  and shows cracked, with "Pop! Too much power for that LED. Give it a resistor in its loop to slow
  the power down." and an Undo that wire button; with a resistor it mends by itself. Checks are
  unchanged, so a popped LED still counts as powered: add a `circuit_same_loop` check with a
  resistor (validation warns without one). Leave it off where an LED is wired straight to a
  Micro Controller pin. See [electronics.md](electronics.md#leds-that-pop-ledburnout).
  - Affects: electronics, cli · Existing lessons: no changes needed (the pop is off unless set) · Resolves: none
- **Electronics: tapping a dark LED shows the break, on every task.** The leg with no wire or the
  slide switch that is off glows, and a failed Check Circuit does the same. It does not say where
  the wire should go, so hints can still say it.
  - Affects: electronics, cli · Existing lessons: no changes needed (the pop is off unless set) · Resolves: none

- **Scratch: check that the child made a variable.** `{ type: variable_made, variableName: score }`
  ticks as soon as they make it with the Make a Variable button, with no Run (case ignored). The task
  needs its own `allowCreateVariable: true` and must not author
  a variable of that name. A variable carried from an earlier task counts; Reset Blocks takes it away
  again. See [scratch.md](scratch.md#make-a-variable-variable_made), which also says how to list made
  variables in `completeBlocks` and later starters.
  - Affects: scratch · Existing lessons: no changes needed · Resolves: none
- **Scratch: a variable the child made shows on the stage**, name and value at the top left, as in
  Scratch, on that task and any that carry from it. `show variable` / `hide variable` work on it.
  Authored variables are unchanged (`showOnStage` decides). See
  [scratch.md](scratch.md#student-added-sprites-backdrops-and-variables).
  - Affects: scratch · Existing lessons: no changes needed · Resolves: none
- **Scratch: variables the child made work everywhere without authoring them.** The palette's
  blocks now name a variable as soon as it is made (they said `score` whatever it was called), and
  `variable_compare` / `variable_equals` find it whatever case the child typed.
- Affects: scratch · Existing lessons: no changes needed (tasks with `allowCreateVariable: true` now
  show made variables on the stage) · Resolves: none

## 2026-12-24

- **Video taster lessons: new optional lesson field `videoTaster: true`** (Builder: Lesson Details,
  **Video taster**). For a lesson linked from a video. Done solo, its Lesson complete screen has one
  big "Book a free taster" link for the grown-up (tagged with the lesson title), and no playground
  button, Solo Challenge or coding moments. Live classes never show it (nor does solo after one, until the page is reloaded), and a class fork drops it. A save or `lessons upsert`
  that leaves the field out keeps a stored `true`; set `videoTaster: false` to turn it off. The
  Builder warns when a ticked lesson has a Solo Challenge attached. See
  [lesson-schema.md](lesson-schema.md).
  - Affects: all, cli · Existing lessons: no changes needed (off unless set) · Resolves: none

## 2026-12-23

- **Scratch: category buttons.** On a laptop or tablet, buttons beside or above the block palette
  jump it to Events, Motion, Looks and so on. They come from the task's `toolbox`: only categories
  with blocks in them, and none when there is just one. Phones have none, so explainers should name
  the category, not the button. See [scratch.md](scratch.md#calm-screen).
  - Affects: scratch · Existing lessons: no changes needed · Resolves: none

- **`taskActivity: "Quiz: Which Line Is Wrong?"` is now a recognised pattern**
  (`quiz_which_line_is_wrong`), as the Lesson Format Glossary lists it; validate no longer warns.
  - Affects: quiz, cli · Existing lessons: no changes needed · Resolves: none

- **Scratch: scripts run beside each other, as in Scratch.** Clicking a sprite while other scripts
  run now starts its `when this sprite clicked` script, and clicking it again restarts it, as do
  the same key, message or backdrop. Variables
  and sprites are shared live, so a change made by a key or click script is no longer overwritten by
  a running loop, and `stop all` stops every script. A run is judged once, when all of its scripts
  have ended. See [scratch.md](scratch.md#scripts-running-together).
  - Affects: scratch · Existing lessons: no changes needed · Resolves: none

## 2026-12-22

- **Solo: each task can play its own part of the lesson video.** New optional task field
  `recordingPart: { start: "12:34", end: "13:16" }` (seconds or a quoted clock time), a part of
  the lesson's `recordingUrl`. In solo mode the task shows "▶ Watch this part of the lesson"
  docked with its task card; it plays only that part with YouTube's own controls, stops at the
  end and offers Watch again in the player's place. The first play of each part opens the big
  view, so code in the video can be read; Back to my task returns it beside the task card.
  Once any task has a part, tasks without one show no player. There is no Builder control yet; a
  Builder save keeps the field. An optional `pause`
  (`{ start: "12:34", pause: "13:16", end: "15:02" }`, `start` < `pause` < `end`) makes it two
  parts: the intro stops at `pause` for the child's go, then "Watch how it's done" (big once the
  check passes, or after the first Run with no check) and a finished card. Scratch, Files, Desktop
  and information slides with no check have no run to wait for, so the ending is offered big from
  the start of the child's go. A class fork remembers the video each copied part was timed on
  (`recordingPart.video`): change the fork's `recordingUrl` and those parts are ignored. See [lesson-schema.md](lesson-schema.md#common-task-fields).
- Affects: all · Existing lessons: no changes needed (a lesson with `recordingUrl` and no parts
  keeps the floating player) · Resolves: none

- **Scratch: checks for selecting, clicking and adding.** Six new completion checks tick as the
  child does it, with no Run: `sprite_selected`, `sprite_clicked` (a click on the stage),
  `sprite_added`, `costume_added`, `sound_added` and `backdrop_added`. Name the sprite with
  `spriteName` and the costume, sound or backdrop with `value`, or leave them out for any. Only what
  the child does on this task counts, never the starter or carried work. Validation warns when the
  task lacks the flag a check needs (`allowAddSprite`, `showCostumesTab` with `allowAddCostume`,
  `showSoundsTab` with `allowAddSound`, `allowAddBackdrop`). See
  [scratch.md](scratch.md#what-the-child-does-select-click-and-add).
  - Affects: scratch · Existing lessons: no changes needed · Resolves: none
- **Scratch: the blue hint sends the child to the right sprite.** With a `sprite_selected` check it
  says to tap that sprite first, then place the blocks, while another sprite is picked. It also says
  to click the sprite, not "tap Run", when the script of the sprite a check names starts with
  `when this sprite clicked`, unless a check asks for a green flag script on it.
  - Affects: scratch · Existing lessons: no changes needed · Resolves: platform request 169

- **Scratch: the blue hint names what finishes the task.** It said "tap Run" on every task. Now it
  says to click the sprite when the task's blocks only start from `when this sprite clicked`, and
  describes the action on tasks with the checks above.
- Affects: scratch · Existing lessons: no changes needed · Resolves: platform request 165

- **Electronics: check that two parts are in the same loop, and three new LED colours.**
  `circuit_same_loop` with `component`
  and `with` passes when both parts are in one loop from the battery and back, in any order.
  Switches and buttons count as closed, so a switch before or after the LED passes, on or off.
  Parts on different parallel branches, an unfinished loop and a shorted battery fail. In the
  Builder it is Connection, "parts are in the same loop". See
  [electronics.md](electronics.md#two-parts-in-the-same-loop).
  LEDs also come in three more colours: `props.color` can be `yellow`, `white` or `orange`, in
  lessons and in the part panel.
- Affects: electronics, cli (validate) · Existing lessons: no changes needed, but a
  `circuit_path_exists` or `circuit_path_includes` check that refuses a correct board (a switch
  after the LED) can move to `circuit_same_loop`; an LED already written with one of the new colour
  names was drawn red and now shows its colour · Resolves: none

## 2026-12-21

- **Electronics MicroPython: locked lines, the What to change box and error help.** `#@lock`
  (and `#@lock-values`, `#@lock-first`, `#@lock-last`, `#@slot`) in a Micro Controller's code now
  locks the line on the MicroPython tab, for the student and in the tutor's views; before, the
  markers were stripped and ignored. `copyCode` with `copyAfter` / `copyBefore` shows the "What
  to change" box above the MicroPython editor, and the tutor can change its text as on Python. A
  crashed run is explained in plain words under the Output, and that help holds back the check's
  hint, as on Python. `puzzle.noNewLines` now applies on the MicroPython tab too (`onlyEdit` does
  not lock anything there yet); the complete-board lock warning is still Python and Turtle only. The breadboard also opens
  with no part selected for a student (the part panel has a Close; the Builder still opens on the
  first part). See [electronics.md](electronics.md#locked-lines). Docs note: a
  `circuit_path_includes` check needs a closed path, so an open switch between the battery and the
  LED fails a correct board until the switch is on.
- Affects: electronics · Existing lessons: no changes needed, but a lesson that put `#@lock` in
  its MicroPython now gets those lines locked, and a lesson with `puzzle: { noNewLines: true }`
  on an Electronics task will now enforce it on the MicroPython tab · Resolves: none

## 2026-12-19

- **Information slides: code beside a picture is no longer cut off.** On an information task with
  an image and a fenced code block, the image now takes at most 45% of the width (a wide one could
  take nearly all of it). A code line over about 55 characters moves the code box below the image
  instead of scrolling sideways. Slides with no code block look the same. See
  [markdown-renderer.md](markdown-renderer.md#images).
- Affects: markdown, information tasks · Existing lessons: no changes needed · Resolves: none

## 2026-12-18

- **Short solo link: `/#/go/<lessonId>`.** Opens the lesson straight in solo mode (the same as
  `/#/lesson/<lessonId>?solo=true`), with no account or class. Use it for video descriptions.
  Publish the lesson first.
- Affects: all · Existing lessons: no changes needed · Resolves: none

## 2026-12-16

- **Click the Line: blank lines are not shown.** A blank line in `code` (including the one a
  `code: |` block ends with) has no row. The other rows keep their line numbers, so
  `correctLines`, `lineFeedback` and saved answers mean the same as before; a blank line in the
  middle leaves a gap in the numbers. A `correctLines` entry on a blank line is now an error, and
  blank lines no longer count towards the 12-line warning. See
  [quiz-tasks.md](quiz-tasks.md#click-the-line).
- Affects: quiz_code_lines, cli (validate) · Existing lessons: no changes needed · Resolves: none

## 2026-12-15

- **Click the Line: a one-line question has no Check.** When `correctLines` has one line, a tap
  marks it at once: green with "Yes!" and the `explanation`, or amber with one line saying why
  (the right line stays hidden); tapping another line marks that one, and there is no Try again.
  Each marked tap is an attempt, like a wrong Check was; a tap after a pass, or the same line
  twice, is not. Questions with several lines keep Check and Try again. For every question a
  wrong pick shows the line's `lineFeedback`, else `feedback`, else "Try another line."; the
  `explanation` (which names the answer) is shown only with a right answer, and the validator
  warns when a question has neither `lineFeedback` nor `feedback`. See
  [quiz-tasks.md](quiz-tasks.md#click-the-line).
- Affects: quiz_code_lines, cli (validate) · Existing lessons: no changes needed (one-answer
  Click the Line tasks lose the Check button; tasks with no `lineFeedback` or `feedback` now say
  "Try another line." on a wrong pick instead of the `explanation`, so add `lineFeedback` where
  the warning names a task) · Resolves: none (Ryan OK on the sketch, 15 Dec)

- **Electronics: the validator warns about wires that connect nothing.** A wire whose `from` or
  `to` is written as an object (`{ component, pin }`) instead of a `componentId.pin` string, names
  a part or pin the board does not have, or is missing, now gives a warning naming the board and
  wire (starter, each stage, complete). Still not an error: the lesson stays valid. The docs also
  say what the simulator does not model: an LED needs no resistor (a flat 330 ohm load, no
  warning, no burn-out; use `circuit_path_includes` to require one) and a high GPIO pin drives a
  motor, buzzer or LED directly. See [electronics.md](electronics.md#what-the-simulator-does-not-model).
- Affects: electronics, cli (validate) · Existing lessons: no changes needed (fix any wire the
  new warning names; it never connected) · Resolves: none (electronics trial findings)

## 2026-12-14

- **`lessons ready` now marks activities with their own grader.** For a `taskType: activity`
  task the model answer must pass and the untouched activity must not (Make 0 in Binary already
  passes, so it marks nothing). The activity's screen is not played, so the task is still listed
  as not checked ("try it by hand") and never counted as passed in Admin, unless its marking
  fails. No new lesson fields. See [lessons-ready-cli.md](lessons-ready-cli.md).
- Affects: cli, activities · Existing lessons: no changes needed; an activity already passed
  before the child starts, or whose own answer is marked wrong, is now reported as a failure ·
  Resolves: none (Deep Review C1, 10 Nov 2026)

- **Choice quizzes keep their answers on screen.** A tall question goes on the left with the
  answers on the right on a wide screen; its Scratch blocks shrink to fit (to 0.85). Labelled
  scripts (`**Label**` directly above a ` ```scratch ` fence) and a picture on its own line sit
  side by side in the question; a single short line of words between them moves under the row.
  Script answers go four across on a wide screen; on a phone every answer has its own row. See
  [quiz-tasks.md](quiz-tasks.md).
- Affects: quiz_multiple_choice, quiz_poll, markdown (quiz questions) · Existing lessons: no
  changes needed (label each script with a `**Label**` line just above it to keep the label with
  it) · Resolves: none (scroll audit, Ryan OK 14 Dec)

- **Copy code box: Indent note for lines the new line wraps.** When the last `copyCode` line
  ends in `:` and is placed with `copyAfter` / `copyBefore`, the What to change box shows the
  starter lines after the place that now go inside the block as a violet note, "Select these 3
  lines and press Tab", each at its new indent. Worked out from the starter and the Complete
  stage (no new field); the note needs a Complete stage, and shows nothing without one. See
  [python-tasks.md](python-tasks.md#change-view).
- Affects: python, turtle, arcade · Existing lessons: no changes needed (give a wrap step a
  Complete stage, or it has no Indent note) · Resolves: platform request 151 (Ryan, 14 Dec)

- **Copy code box: `#@yours` marks where the child's own lines go.** A `copyCode` line that is
  only `#@yours` shows as a dashed "some code goes here" row at its indent. It is never shown as
  code: the tutor's student window and printed lesson give the words, and the key row and typing
  statistics skip it. See [python-tasks.md](python-tasks.md#change-view).
- Affects: python, turtle, arcade · Existing lessons: no changes needed (a step that puts every
  body line in `copyCode` only to show where the child's lines go can use `#@yours` instead; give
  a wrap step a Complete stage, or it has no Indent note) · Resolves: platform
  request 158 (Ryan, 14 Dec)

## 2026-12-14 - Scratch: the task card starts open on phones and portrait tablets

- A long task no longer starts folded to its title on a portrait tablet or sideways phone. The
  card starts open and scrolls inside its space; only a tap folds it. See [scratch.md](scratch.md).
- More variable readouts than fit down the stage now wrap into a second column instead of running
  off the bottom. They still cover that corner of the stage, so show only the variables a child
  needs to watch.
- Affects: Scratch · Existing lessons: no changes needed ·
  Resolves: scroll audit 14 Dec

## 2026-12-10

- **Electronics: `print()` and `input()` work as in Python.** A Micro Controller program's
  printed lines now show in the Output as soon as they print (before, they were folded away
  under a second "Show"), and `input()` asks with a typing box under the Output (before, the
  question printed and the run waited forever). The answer goes back to the program; Stop clears
  the box. A watching tutor sees the output, question and typed answer, read only.
  See [electronics.md](electronics.md#micropython).
- Affects: electronics · Existing lessons: no changes needed (Electronics tasks can now use
  `input()`) · Resolves: none (Ryan, 10 Dec)
- **Line hints in Electronics MicroPython.** The Micro Controller's code now takes `#> …` line
  hints, as Python does: write them in `props.code` on the starter, stage or complete board, and
  the MicroPython tab shows each as a 💡 row under the next line. The classroom strips them from
  every board, so they are never part of the student's code (not saved, run, checked or carried).
  Before this, a `#>` line showed to students as a plain comment. `#@lock`, `#@peek` and `#@count`
  lines are stripped too but do nothing yet in Electronics. Tutors can also highlight lines of
  the MicroPython code from the student window. See [electronics.md](electronics.md#line-hints).
- Affects: electronics · Existing lessons: no changes needed (a `#>` comment already in a board's
  code now shows as a hint instead of a comment) · Resolves: none (Ryan, Electronics parity
  sketch, 10 Dec)

## 2026-12-09

- **Going back to a task keeps the newest code.** In a live lesson, a Python, Turtle, Arcade or
  HTML task the child has already been on opens with the code of the task of that module they
  last edited, not its starter or carry, so code is never lost going back and forward. A task
  not reached yet still opens with its starter or `carryCodeFrom`. Solo, Scratch and state
  modules are unchanged. Don't write a revisit step that expects the starter back; a tutor reset
  still gives it. See [classroom-behaviours.md](../agents/classroom-behaviours.md#code-carry-through).
- Affects: python, turtle, arcade, html · Existing lessons: no changes needed · Resolves: none
  (Ryan, 9 Dec)

## 2026-12-03

- **`lessons changes --since <date|commit>`: what changed in authoring.** Prints the entries of
  this changelog newer than a date, or added or edited since a platform commit; `--json` gives
  `date`, `title`, `body`, `affects`, `existingLessons` and `resolves` (the last three `null` on
  untagged old entries). Offline, no sign-in. See
  [AUTHORING_GUIDE.md](AUTHORING_GUIDE.md#what-changed-since-last-time-lessons-changes).
- Affects: cli · Existing lessons: no changes needed · Resolves: none (Deep Review C8)

- **Say a picture is expected (`imageExpected: true`).** An optional field on any task, for
  pictures attached after upload. While a marked task shows no picture (a Markdown image in
  `explainer` (an activity with no `explainer`: `description`) or a recap's `leftContent`, a quiz
  option `image`, or a Real or AI image pair), `lessons validate` warns
  (upload still works) and `lessons ready` fails with exit 1, naming the tasks. It is kept by
  YAML/JSON conversion, upload and a Builder save. Mark each task when its picture is planned.
  See [lesson-schema.md](lesson-schema.md#common-task-fields).
- Affects: cli, all task types · Existing lessons: no changes needed (unmarked tasks are checked
  as before) · Resolves: none (Deep Review C6)

- **Turtle tasks accept the run checks their runs already evaluate:** `code_no_error`, `output`,
  `output_line_count`, `output_not_empty`, `output_empty` and the `variable_*` checks (and the
  `output_*` aliases) no longer fail validation as an "unknown type". `lessons capabilities` now
  also lists, per module, the core checks that module evaluates: `code` (Python, Turtle, HTML,
  Arcade, Electronics), the `output` checks (Python, Turtle, HTML, Electronics), `code_no_error`
  (Python, Turtle, Electronics) and `variable_*` on Turtle. See
  [turtle.md](turtle.md#checks). In a Turtle course, output checks judge only what the program
  printed (the "Map 2 of 3" headings and crash messages stay in the console but don't count),
  and Turtle variable checks see only the student's own names. In the Builder a Turtle task
  shows these checks (and any type its editor doesn't know) as a read-only plain-words line
  with an editable Hint and × to remove; editing the hint keeps every other field.
- Affects: turtle, cli (validate, capabilities), builder · Existing lessons: no changes needed ·
  Resolves: none

- **New Scratch Motion block: `point towards` (`motion_pointtowards`).** Turns the sprite to face
  the mouse pointer, another sprite or a random direction, as in Scratch (90 is right, 0 is up;
  the direction it sets is in Scratch's -179 to 180, so facing left reads -90).
  Its menu field is `TOWARDS`: `_mouse_`, `_random_` or a sprite `id`, e.g.
  `{ "type": "motion_pointtowards", "fields": { "TOWARDS": "_mouse_" } }`; in Markdown write
  `point towards [mouse-pointer]`. It sits after `point in direction` in the default palette, so
  tasks with no `toolbox` show it; a custom `toolbox` shows it only once you add it. Checks
  (`block_used`, `fieldValues: { "TOWARDS": "_mouse_" }`), `prebuiltStacks`, `.sb3` export and
  `hsc scratch render` all take it. Also, the "left-right" rotation style now mirrors a sprite
  whenever it points left (Scratch's rule), so `point in direction (-90)` and a bounce off the
  right edge face left; before, only directions between 90 and 270 did. See
  [scratch.md](scratch.md).
- Affects: scratch · Existing lessons: no changes needed (left-right sprites pointing up-left or
  down-right now face the way Scratch shows them) · Resolves: none

- **Idea tabs for make it your own tasks (`copyIdeas`, Python).** Give a task 2 to 4 ideas, each
  `{ emoji, title, copyCode, copyAfter or copyBefore }`, and the "What to change" box shows a tab
  per idea under "Pick one idea (or try them all)", each with its own change, so the choices need
  no comment lines in the code. In a one-line idea, a small swap of the starter line right next to
  the place line shows as one **Change** row; longer ideas only add. Which tab is open is the
  child's own, per task; checks are unchanged. Not with `copyCode`; ignored, with a warning,
  outside Python; never shown on quiz, Code Arrange or information tasks. The tutor sees the same
  tabs; a tutor's Type this out text replaces them, and saving it empty keeps the tabs. The printed
  lesson lists each idea that shows. See [python-tasks.md](python-tasks.md#idea-tabs-copyideas).
- Affects: python, builder, cli · Existing lessons: no changes needed (a make it your own task
  can move its comment ideas into `copyIdeas`) · Resolves: none

- **Falling words is kinder after a miss and no longer takes points off.** A missed token costs no
  points (it cost 5); instead each miss slows the game by a quarter, up to 1.75 times slower (new
  tokens and the ones on screen), and each cleared token eases it a tenth back. The task still
  passes when the round runs out, so no lesson's pass changes; scores from now on read a little
  higher than older ones with misses. The round result gains `gotByWord` and `missedByWord`
  (counts per `words` entry), which the tutor sees live as Missed / Got / Not seen yet, and the
  card reads `8 got · 4 missed` with the missed words. Lesson text that says a miss loses points
  should drop that line. See [keyboard.md](activities/keyboard.md#falling-words-falling_words).
- Affects: keyboard · Existing lessons: no changes needed (reword any text saying a miss costs
  points) · Resolves: none

- **Side-quests are not offered in a live lesson only one student has joined.** They appear when a
  second student joins; solo practice is unchanged. See
  [Side-quests](AUTHORING_GUIDE.md#side-quests).
- Affects: python, turtle, html · Existing lessons: no changes needed · Resolves: none

- **Two new tutor-only badges:** 🦉 Recap Hero (`recap_hero`) and 💭 Understanding the Explainer
  (`understanding_the_explainer`). Awarded by hand only, never suggested; see
  [badges.md](badges.md).
- Affects: badges · Existing lessons: no changes needed · Resolves: none

- **The change boxes say each change as a word in a filled pill, and the Copy code box shows both
  neighbours.** Rows lose their `+`, `-`, `±` and `→` signs: **Add** (green), **Change** (one amber
  row for a small swap inside a line, in place of **Remove** and **Add**), **Remove** (red) and
  **Indent** (violet; the indent note is violet too). The anchors keep their quiet blue "after this
  line" / "before this line". With `copyAfter` / `copyBefore` and a starter, the "What to change" /
  "Type this out" box also shows the starter line on the other side of the typed lines, so they
  read as slotting in between: worked out from the starter, no new field. It is left out when the
  place line matches no single starter line, there is no line on that side, or a `copyCode` line
  repeats or extends either line. Lesson text that says "the green line with +" should say "the
  green **Add** line".
- Affects: python, turtle, arcade · Existing lessons: no changes needed (reword any text naming
  the `+` or `±` signs) · Resolves: none

- **The `copyAfter` / `copyBefore` place line now shows at its indentation in the starter code.**
  Before, a `copyAfter` written without leading spaces showed at the left edge, so the `copyCode`
  lines looked nested under it. When the text matches one starter line (or several indented alike),
  that starter line is shown; otherwise the text shows as written. `copyCode` lines still show as
  written, so they need the indentation they have in the program.
- Affects: python, turtle, arcade · Existing lessons: no changes needed unless a `copyCode` was
  written without its indentation · Resolves: none

## 2026-12-02

- **A tutor's Reveal solution (or auto-reveal) on a Scratch task now shows the child the answer.**
  A Complete stage with `blocks` is drawn as still pictures of its scripts, one per sprite, in the
  blue reference panel above the workspace ("Opened by your teacher"), with the stage's notes under
  them. Before, the child saw nothing while the tutor's Student can see strip said they had. A task
  with `completeBlocks` but no Complete stage in `codeStages` has nothing to reveal, so give it a
  Complete stage to use Reveal solution.
- Affects: scratch · Existing lessons: a Scratch task that relied on `completeBlocks` alone needs a Complete stage with blocks to be revealable · Resolves: none
- **`lessons ready` now checks Python Run Tests and Submit tasks, and most predict-mode tasks.**
  A Python task with `tests` is run by pressing Run Tests, as the child does (each test answers
  `input()` itself); its verdict is the check banner or, with no `check`, the test badges. A
  Python submit-mode task is judged by pressing Submit; one with no check has nothing to judge
  (the tutor marks it). A predict-mode task whose Run waits for predictions is run with the lock
  open, as once the predictions are in, unless a completion check marks the predictions
  (`variables_predicted`, `types_predicted`, `runs_predicted`): those stay not checked, locked
  or not. Check hints and after-run feedback hints on a task with `tests` are noted as
  `never_shown` (the app shows them on neither Run Tests nor Run). No new lesson fields. See [lessons-ready-cli.md](lessons-ready-cli.md).
- Affects: cli, python, turtle · Existing lessons: no changes needed; a Run Tests or Submit task
  whose starter already passes, or whose complete code fails, is now reported as a failure ·
  Resolves: none (Deep Review C1, 10 Nov 2026)

## 2026-12-01

- **Known limit: a tutor's Edit Blocks that reaches a child late lands on the screen they are on
  then.** The edit carries no target task, and adding one would change the Firebase data model.
  Blocks sent to a Scratch task are never applied to a Python, Turtle or Arcade task of a
  composed lesson.
- Affects: scratch, composed lessons · Existing lessons: no changes needed · Resolves: none

- **A Scratch starter kept only in the Starter stage now shows for the tutor too.** A task with
  blocks in `codeStages` (role `starter`) and no `starterBlocks` used to open empty on the tutor's
  Starter tab and in the tutor sandbox. Both now show the stage's blocks. `starterBlocks`, when
  set, still wins there, and a lesson-level `sandboxStarter` still wins in the sandbox.
- Affects: scratch (tutor Starter tab, tutor sandbox) · Existing lessons: no changes needed ·
  Resolves: none (tutor report, 1 Dec 2026)

- **Beat Maker has 12 cartoon noises**: moo, meow, woof, quack, ribbit, boing, laser, zap, coin,
  splash, honk and bell. Give them to `play()` by name only, after the drums:
  `play(kick, snare, hat, tempo=100, moo="..x.....", boing="......x.")`. Each is its own row
  under the drums (circles, its own colour, emoji and name). The positional order (kick,
  snare, hat, clap) is unchanged. A **🐮 Noises** button by Save my beat lists them: tapping one
  plays it and shows how to type it. Check a noise like a drum: `code` `contains` `moo=`. See
  [beats.md](beats.md#noises).
- Affects: python (beats) · Existing lessons: no changes needed · Resolves: none (Ryan, 1 Dec 2026)

- **Beat Maker tempo now goes from 10 to 480** (was 40 to 240), default still 100. At very slow
  speeds keep patterns short: 64 steps at tempo 10 take 96 s a time through. A song over 5
  minutes plays but can't be saved or exported as sound. See
  [beats.md](beats.md).
- Affects: python (beats) · Existing lessons: no changes needed · Resolves: none (Ryan, 1 Dec 2026)

- **Which colour is that? Hover or tap a grid square on the Stage.** Over a `grid()` picture, a
  mouse (or a tap on a tablet) outlines the square and pops up its colour exactly as the list
  holds it (`"orange"`, `"#e3b37f"`, a palette number), its place (`fox[373]`, `heart[2][3]`) and
  its row and column from 0. A hex code also says the CSS name it only looks close to, and that
  `== "burlywood"` will NOT match. Image Lab tasks can now say "hover the fox to find the orange"
  instead of listing the colours. The tutor sees the same in the student modal. Results saved
  before today show the colour code only. See
  [python.md](python.md#stage-drawing-beside-the-console) "Which colour is that?" and
  [stage.md](stage.md#5-pictures-from-lists-grid).
- Affects: python (Stage, Image Lab) · Existing lessons: no changes needed · Resolves: none (Ryan,
  1 Dec 2026, Image Lab class question)

## 2026-11-30

- **`lessons ready-all` and the lesson check badge in Admin > Lessons.** `node cli/cli.mjs
  lessons ready-all` runs `lessons ready` on every lesson (Drafts only with `--drafts`); with
  `--write` it keeps one result per lesson, which Admin > Lessons shows on each row: a quiet tick,
  "N tasks to try yourself", "Check by hand", or "Not checked for class" in red (a task failed,
  with the reason in tutor words and "Fix task N in Builder") or amber (never checked, edited
  since, or the last check could not finish). A warning only: Launch is never blocked. When the
  checker itself has trouble (the site, the network, a busy picture server, no check result
  after any Run) the lesson keeps no tick: it shows amber until a check finishes. Editing a
  lesson turns its badge amber until the next check. See
  [lessons-ready-cli.md](lessons-ready-cli.md#every-lesson-the-lesson-check-badge).
- Affects: cli, all · Existing lessons: no changes needed (fix what the badge shows red) ·
  Resolves: none (Ryan, 30 Nov 2026, "Yes check badge")

- **Turtle: `input()` has its typing box, and `write()` can be bold.** The Turtle screen now asks
  `input()` questions in its console, as the Python screen does (before, the question printed and
  there was nowhere to answer). `write(..., font=("Arial", 24, "bold"))` draws bold text; italic
  and the font family are still ignored. A tutor sees the question and typed answer on the
  student's view, and "Waiting for input" on their card.
- Affects: turtle · Existing lessons: no changes needed (text already written with `"bold"` now
  draws bold) · Resolves: none (Ryan, 27 Nov 2026)

- **Line hints are rows under their line (no marker changes).** A `#>` (Python, Turtle) or
  `<!--> -->` (HTML) hint now shows in full as an amber 💡 row **under** its line, the same shape
  as a tutor's note, its arrow at the start of the line's code. Nothing sits on the code line, so
  the cursor is drawn where the letters go (the end-of-line chip pulled it away, pushed long lines
  off screen and jumped to a second row on tablets). Long hints wrap; there is no "…" or
  tap-to-open. Each hint adds one row of height (about 33 px), so a starter with many hints shows
  fewer code lines at once. A line with a hint and a tutor's pin shows the hint row, then the
  tutor's note. Backspacing a hinted empty line away and pressing Undo brings the hint back.
  Python block brackets gap at a hint row, as at a tutor note.
- Affects: python, turtle, html · Existing lessons: no changes needed · Resolves: none (Ryan, 30
  Nov 2026)

## 2026-11-28

- **Arcade: drawn sprites and tilemaps carry with `carryCodeFrom`.** A carrying task now opens
  with its own starter art, overlaid by name with the child's art from the task the code came
  from, then with anything the child changed in this task. New authored art in the task is
  added, untouched copies of a starter never replace another version of the same name, and art
  only the earlier task has is added, so carried code that names its tilemap still runs. The
  source follows the code's fallback past skipped tasks. Keep a picture's name the same along a
  chain (a rename arrives as a second sprite). Reset shows the task's authored starter art, but
  the child's carried drawings come back when the task is next opened. Once a child has opened
  the later task, redrawing in the earlier task does not update its copy. Cross-lesson carry is
  unchanged. No new lesson fields. See [arcade.md](arcade.md#carrying-drawn-art-carrycodefrom).
- Affects: arcade · Existing lessons: no changes needed · Resolves: none (Ryan, 28 Nov 2026)
- **Arcade: `Sprite("🐱")` draws an emoji.** A sprite (or tile) image made only of emoji, with
  no uploaded asset of that name, draws the emoji cropped to its ink, fitted inside the
  sprite's box (keeping its shape) and centred. `touches()`, tile collision and `pointer.over()`
  use the box, so they match the picture only when the box is roughly the emoji's shape. Emoji
  sprites ignore `frames` and `animate()`. Symbols such as ★ work too (white where the font has no
  colour for them). Skin tones,
  ZWJ sequences and keycaps work; Windows shows flags as two letters. An uploaded asset with the
  same name still wins, and other unknown names still draw nothing. Opening an Arcade task now
  fetches the game's Python files in the background, so the first **Play** starts faster. Also
  documented: `if pointer.down:` alone can miss a quick click; use
  `pointer.just_pressed or pointer.down`. No new lesson fields.
  See [arcade.md](arcade.md).
- Affects: arcade · Existing lessons: no changes needed · Resolves: none (Ryan, 28 Nov 2026)

### Python and Turtle tasks run ordinary Python

- `global`, classes with `__init__`, your own functions in `map` / `sorted(key=)` / `lambda` / generators, a method name shared with your own function, and passing a function in now behave as in normal Python. Lessons may use them.
- `input()` (and Electronics' `sleep()`) still waits at the top level and in ordinary functions and methods. It cannot wait inside `__init__` or another dunder method, a `@property`, a class body, `map`, `sorted(key=)`, a generator, or a function used by one: the run stops with a `RuntimeError` saying so (Python tasks add help under it). `try` / `except` does not catch it. Do not write lessons that ask there: ask first and pass the answer in.
- Limits: which functions wait is worked out from their names, so if a student's method that asks is called something like `get` or `pop`, other code using that name can get the same error where Python cannot wait, even though it never asks. Inside a function, calling an asking method or `lambda` that was handed in or stored in a list or dict (`run(game.play)`, `actions["1"]()`) can stop the same way. Answers collected with `map()` are never asked by `map()`: taking one out later with a call such as `.pop()`, or returning it from a function that waits, asks then; other uses stop with the error. In a program that uses `input()` or `sleep()`, a bare `except:` acts like `except Exception:`.
- As in normal Python, a `return` outside a function is now a `SyntaxError`, and `nonlocal` cannot name a top-level variable (use `global`).
- Affects: python, turtle, electronics · Existing lessons: no changes needed, unless starter or solution code has a top-level `return` or uses `nonlocal` for a top-level variable ·
  Resolves: none

## 2026-11-26

- **`lessons ready` now checks quizzes, `code_arrange` tasks and Support stages.** A graded quiz
  is marked with the quiz's own grader: its model answer must pass and a blank answer must not
  (an answer naming an option the quiz no longer offers fails). Polls, confidence ratings and
  open short answers have nothing to judge; a short answer with a check is not checked (a typed
  answer is not guessed). A Python or Turtle `code_arrange` task runs its model arrangement as
  the host module's code (it must pass), and in indent mode the lines' start depths too (they
  must not pass). A Support stage must not pass the checks (Python and Turtle runs it, Scratch
  judges its blocks; on a `code_arrange` task it runs too): one that does hands the child the
  answer, and fails. A fill-in-the-gaps quiz with more blanks than `___` gaps fails. No new
  lesson fields.
  See [lessons-ready-cli.md](lessons-ready-cli.md).
- Affects: cli, quiz_multiple_choice, quiz_match, quiz_fill_blank, quiz_code_lines, code_arrange,
  python, turtle, scratch · Existing lessons: a Support stage that already passes the checks is
  now reported as a failure; trim it or make it a Complete stage, and a fill-in-the-gaps quiz
  with a blank past its last `___` fails; add the gap or drop the blank · Resolves: none (Deep Review
  C1, 10 Nov 2026)

## 2026-11-25

- **`lessons ready`: is a lesson ready for class?** A new CLI command, `lessons ready <file|id>`,
  validates the lesson as published (the Draft flag ignored), fetches every image and asset URL it
  uses, runs each Python and Turtle task's starter and complete code in a browser (the starter
  must not pass, the complete code must pass, `setupCode` must run clean, each authored hint must
  show in some run) and judges Scratch block checks on each stage. It prints a JSON report and a
  plain summary and exits 0 ready, 1 not ready, 2 nothing failed but something was not checked.
  Anything not run (quizzes, activities, `input()` code without `--inputs`, predict locks, frozen
  modules) is "not checked" with its reason, so a lesson with such tasks is never "ready". No new
  lesson fields; nothing is written to Firebase. See [lessons-ready-cli.md](lessons-ready-cli.md).
- Affects: cli, python, turtle, scratch · Existing lessons: no changes needed · Resolves: none
  (Deep Review C1/C6/C10, 10 Nov 2026)

- **Python Stage tasks open on the Picture tab on smaller screens.** A task that draws on the Stage
  (the code imports `stage` or `matplotlib`, or it has a `stageTarget`) used to open on Tags when it
  had `showVariables`, so a child saw no drawing. It now opens on the Picture; predict / target
  mode without a picture goal still opens on Tags. `layout.firstPane` still wins.
- Affects: python (result tab on tablets and small laptops) · Existing lessons: Stage tasks with
  name tags now open on the Picture tab; set `layout: { firstPane: tags }` to keep the old start
  · Resolves: none (Python Level A Lesson 2 report, Ryan 25 Nov 2026)

- **Calmer guided code editor (no marker changes).** `#@lock`, `#@lock-values`, `#@slot` and `#>`
  mean what they did; only how the editor behaves and looks changed. A `#>` hint is now a small
  "Hint: …" chip at the end of its line (no longer a note box above it), so line numbers stay
  level with the code. A `#@lock-values` line ends in a plain 🔒 (the "Change the values only"
  pill is gone): a click, tap or Tab selects a value whole and typing replaces it; the cursor never
  rests on the locked part. An empty `#@slot` reads "✎ your line goes here" in a dashed row;
  Enter there goes to the next slot instead of adding a line, and deleting across slots clears
  them. With `scrub`, a number changes only by dragging its small ↔ handle (or a long press on a
  tablet); a plain click on it no longer nudges it. Refused-edit notes stay until the next key.
- Affects: python, turtle, html · Existing lessons: no marker changes, but Enter, Tab, click and
  scrub now behave differently in existing `#@lock-values`, `#@slot` and `scrub` tasks: re-read
  any instruction that tells students to press Enter in a slot, click inside a value to edit
  part of it, or drag / tap a number · Resolves: none (calmer guided editor sketch, Ryan 25 Nov
  2026)

## 2026-11-24

- **Click-the-line quiz (`quizType: code_lines`).** A new quiz type: `code` shown as numbered
  rows, the student taps the line (or `pick` lines) in `correctLines`, then Check; right lines go
  green, a wrong pick amber with its `lineFeedback` (else `feedback`, else `explanation`), and Try
  again. Optional `language` and `explanation`. Validation: `code` and `correctLines` required,
  each correct line inside the block, no repeats, `pick` must match. Listed by
  `lessons capabilities`. Use it for "Which line is wrong?" and two-line questions instead of
  hand-numbered multiple choice. See [quiz-tasks.md](quiz-tasks.md#click-the-line).
- Affects: quiz_code_lines, quiz, cli · Existing lessons: no changes needed (a new optional type)
  · Resolves: none (marked-line quiz sketch, Ryan 24 Nov 2026)
- **Numbered code blocks with marked lines.** A fence attribute after the language, such as
  ```` ```python {lines=3} ````, `{lines=3,5-6}` or `{numbered}`, draws the block with line numbers
  and marks those lines (yellow band, amber bar, â–¶ arrow; screen readers hear "Line 3 is
  marked."). Use it for "What is this line for?" quizzes in place of `# <-- the marked line`
  comments and hand-numbered lines. Copying the block copies only the code. Validation warns
  about unknown words inside `{â€¦}` and marks past the block's end. It is Markdown, so no field
  changes. See [markdown-renderer.md](markdown-renderer.md#line-numbers-and-marked-lines) and
  [quiz-tasks.md](quiz-tasks.md#multiple-choice).
- Affects: markdown, quiz_multiple_choice, all explainers Â· Existing lessons: no changes needed
  (fences without `{â€¦}` render as before; quizzes that mark a line with a comment can move to
  `{lines=N}`) Â· Resolves: none (marked-line quiz sketch, Ryan 24 Nov 2026)

- **Python Complete stages show only the change, the same for every student.** The change view
  now compares a stage with the lesson's step before it (the nearest earlier Complete or
  whole-program Support stage, else the Complete of the task it carries from, else the task's
  starter), never with the student's own code: a student with a renamed variable, a typo or an
  extra line sees the same rows as one who matches, and none of their own lines show in red. A
  task that carries code from another lesson (`carryCodeFromLesson`) has no step to compare with
  and shows the whole stage. A Python Complete stage with no `show` field now shows the change
  view; `show: full` opts out to the whole program. A step too big for the change view still
  shows the whole stage, marked, with the "A lot changed" note, and the validator warns about it
  (also for stages with no `show`). New optional stage field `changeNote`: one plain sentence
  (120 characters or fewer) shown above the change (`changeNote: Add a line inside the loop that
  says each number.`); the validator flags a non-text note, warns over 120 characters (the screen
  cuts it to 120) or where no change view shows. The Builder's "Show only the changes" box is now
  ticked by default on Complete stages, with a Change note field beside it. See
  [python-tasks.md](python-tasks.md#change-view).
- Affects: python, cli Â· Existing lessons: Python Complete stages with no `show` now display as
  the change view (set `show: full` on a step that rewrites most of the program, and keep each
  Complete a small step from the one before; add a `changeNote` where a sentence helps) Â·
  Resolves: none (change-view sketch, Ryan 24 Nov 2026)

## 2026-11-23

- **Calm Turtle and Arcade screens: Run is now â–¶ Draw / â–¶ Play.** Turtle's run button is one big
  **â–¶ Draw** and Arcade's **Run game** is one big **â–¶ Play**; Reset code, the Map editor, Slow-mo
  and the Topic library move behind one **More** menu (Arcade: Reset code, Topic library), and
  Arcade's assets open from a **ðŸŽ¨ Assets** chip. Turtle's console is a one-line strip under the
  picture that opens by itself on a print or an error. Both now dock the hint beside the task
  ("Have a go, then tap Draw / Play") and fold the Type this out box after a passing run, as the
  calm Python screen does. No fields change. See [turtle.md](turtle.md) and
  [arcade.md](arcade.md).
- Affects: turtle, arcade Â· Existing lessons: no changes needed (hints or explainers that say
  "press Run" / "Run game" read better as "tap Draw" / "tap Play") Â· Resolves: none (calm-screen
  sketch, Ryan 23 Nov 2026)

## 2026-11-21

- **Word quiz answers re-lay-out: no orphan tile, no stretched tile.** Multiple-choice and poll
  word options now follow the option count: 2 side by side, 3 in one row (stacked as bars on a
  screen under about 900px wide, in a quiz frame under about 600px, or when any answer is over
  about 40 characters), 4 as 2x2, 5 as one column of bars, 6 as 3x2 (2x3 when narrow). Tiles
  stop growing at a capped height (320px for one row, 250px for two, bars about 80-110px) and
  sit under the question. 3-, 5- and 6-option quizzes look different from before (3 used to
  leave a lone tile, 5 used to make 3 rows). Picture options are unchanged. See
  [quiz-tasks.md](quiz-tasks.md#fields).
- Affects: quiz (multiple_choice, poll), quiz_multiple_choice, quiz_poll Â· Existing lessons: no
  changes needed (prefer 2 to 4 short options; a long answer stacks 3 options) Â· Resolves: none
  (calm-screen sketches, Ryan 21 Nov 2026)

- **Calmer Binary and Falling code screens.** Binary `make_number` and `to_binary` show the
  target once, big ("Make the number [5]", "Write [5] in binary"), with big bit boxes (no "Bits"
  label) and the running number in a circle; `make_number` also shows the worked sum ("4 + 1 =
  5"), never `to_binary`, even with `showDecimal: true`. `falling_words` shows its play area from
  the start with one big Start inside and only the timer above it: the student no longer sees the
  `words` list before the round (the tutor still does), only the words as they fall. No fields
  change.
- Affects: binary (make_number, to_binary), keyboard (falling_words) Â· Existing lessons: no
  changes needed Â· Resolves: none (calm-screen sketches, 21 Nov 2026)

## 2026-11-20

- **HTML previews run sandboxed, with no web storage (security, Deep Review R6).** The student's
  page now runs in an opaque origin, so its scripts can't reach the app (or the tutor's sign-in).
  `localStorage`, `sessionStorage`, `document.cookie` and `indexedDB` throw a `SecurityError`
  in an HTML task: don't write tasks that save data with them (keep state in variables). Linked
  files (`style.css`, `script.js`) still load, and element checks now read the page as it is
  after it finishes loading (images and stylesheets), not just after its HTML is parsed. See
  [html.md](html.md#the-preview-sandbox).
- Affects: html (preview, element checks, Inspector), code_arrange (HTML preview) Â· Existing
  lessons: no changes needed (no lesson in the repo or the Lesson Gen folders uses web storage;
  Firestore lessons not searched) Â· Resolves: none (Deep Review R6)

## 2026-11-18

- **Calmer code lines.** A `#>` line hint shows only as its "Hint: â€¦" note above the line (the ðŸ’¡
  gutter icon is gone). A `#@slot` line has a soft yellow wash and a small âœŽ at its end (read out
  as "This space takes one line"), with no dashed outline and no "Write one line here" tag (the
  one-line limit and its note are unchanged), so start an empty slot with a `#>` hint saying what
  to write. A locked line ends in a small ðŸ”’ icon (read out as "Locked") instead of the "ðŸ”’
  Locked" pill; `#@lock-last` / `#@lock-first` lines keep their words ("ðŸ”’ nothing below" /
  "ðŸ”’ nothing above"). With `scrub`, value boxes and colour swatches (now after the colour word)
  show only on the cursor line (before the first click, the first line with a value) and the
  error line after a failed run; values on other lines still respond to a drag, click or tap,
  which moves the cursor there. See
  [python.md live scrubbing](python.md#live-scrubbing-scrub).
- Affects: python, turtle, html (line hints, locks, slots, scrub) Â· Existing lessons: no changes
  needed (give empty `#@slot` lines a `#>` hint if they lack one) Â· Resolves: none (Ryan's calmer
  Stage lines sketch, 18 Nov)

## 2026-11-11

- **A failed check's hint now shows instead of a nudge (C5).** The hint order is: the error help
  on a crash it explains, then a matched blocking feedback check's hint, then the first failed
  completion check's hint, then a matched `mode: nudge` hint. Before, any matched nudge beat the
  failed completion checks' hints, and a nudge showed beside the error help of an explained crash;
  now neither happens. Nudges are picked by `priority` on a pass and a fail alike (a pass used list
  order), and a blocking hint is never replaced by a higher-priority nudge's. On idle (before any
  Run) a matched nudge still shows, not an unrun check's hint. `lessons test-checks --cases`
  prints `studentHint` per case (or says it needs a run). See [Which hint is shown](AUTHORING_GUIDE.md#which-hint-is-shown).
- Affects: checks and feedbackChecks in every module; cli (test-checks) Â· Existing lessons: no
  edits needed, but learners see a failed check's hint where they used to see a nudge (make the
  nudge `mode: blocking` if it should win) Â· Resolves: none (deep review 2026-11-10, C5)

## 2026-11-10

- **Scratch fences are drawn by Scratch itself.** A ` ```scratch ` fence in an explainer, quiz
  or hint, and an inline `scratch:` block, is now drawn by the Scratch editor's own engine, so the
  blocks look exactly like the ones the student drags (same shapes, colours, C-block arms and
  size); a wide stack shrinks to fit its column. The syntax is unchanged. Text the engine can't
  draw shows as plain monospace text (the old CSS drawing is retired): any line that is not a
  known block (`say [] for (2) seconds` with an empty slot), a condition that is not a block
  (`if <score > 5> then`; write `if <(score) > (5)> then`), or a block under `forever` inside
  another mouth. In the Builder preview a fence being edited shows its text until typing
  pauses. A menu value in round brackets (`switch backdrop to (Farm)`, `go to (Tree)`) draws as
  that menu value, and a word in square brackets is always text (`say [answer]` says the word
  "answer"; write `say (answer)` for the reporter). An empty number slot (`move () steps`)
  draws as an empty oval. A block written under a top-level `forever` is now drawn as its own stack,
  as Scratch shows it (before, it looked attached). See
  [markdown-renderer.md](markdown-renderer.md#scratch-blocks-fenced).
- Affects: scratch, markdown Â· Existing lessons: no changes needed (a `say [] for (2) seconds`
  line with an empty slot shows its fence as plain text) Â· Resolves: none (Ryan, 10 and 14 Nov
  2026)

- **Support stages can show the change view (`show: change`).** Before, `show: change` worked on
  a Complete stage only and a Support stage always showed its code as a loose excerpt with no
  place. Now a Python Support stage with `show: change` shows its new lines in green, each placed
  by a line of the student's own code ("after this line" / "before this line"), with the same
  look as a Complete stage (also in the calm "What to change" box). The excerpt is compared with
  the student's code when the hint is revealed: the lines it leaves out are never shown as lines
  to remove; a line of theirs shows as changed only when a new line only extends it or swaps a
  small piece of it. Include one line the student already has next to each new line so it can be
  placed. The excerpt may sit at any indent (lifted out of a `def` or loop): only a line it moves
  deeper or shallower than its neighbours shows as a re-indent. On the calm screen the Copy code
  lines stay beside a Support stage's change view (only a Complete stage's takes their place).
  The Builder offers "Show only the changes" on Support stages. The validator warns (never
  errors) when such a Support stage holds the whole starter code or shares no line with it; a
  Starter stage still warns. There is no `diffFrom` field: the base is the student's editor code,
  else the starter. See [python-tasks.md](python-tasks.md#change-view).
- Affects: python, cli Â· Existing lessons: no changes needed (add `show: change` to a Support
  stage to opt in) Â· Resolves: none (Ryan, 10 Nov 2026: Python 2B L10, 3B L10, Python 1 L10)

## 2026-11-09

- **Line hints show in a small note box above their line.** A `#>` / `lineHints` hint used to
  trail the end of its line in faint text and, when long, wrapped under the code. It now sits in a
  pale-amber "Hint: ..." box on the line above, wrapping inside the box, so a hint can be a full
  sentence (for example "Add a while loop here that repeats the two lines below"). The ðŸ’¡ gutter
  marker and tooltip stay.
- Affects: python, html, turtle (line hints) Â· Existing lessons: no changes needed Â·
  Resolves: none (Ryan, 9 Nov 2026, Python L2B 10)
- **The Builder's task editor has three tabs: Content, Settings, Authoring notes.** Content opens
  first: title and minutes on one row, then one line for Priority, Must see, Available in and
  the Task format chip (click it for Code / Information / Quiz / Activity / Arrange), then the
  code, quiz or activity, then the explainer. Settings holds the optional features (Copy code
  panel, Block brackets, Name-tag panel, Stage target, Live scrubbing, Slow-mo) and the Task
  options fold. Authoring notes holds what the Authoring metadata fold held (intent, task
  activity, badge hints). No field changed; a validation error on a field in another tab shows
  as a red count on that tab, and the Builder remembers the last tab until it is reloaded (a
  task with nothing on that tab, such as Settings on a quiz, opens on Content). Switching tabs
  keeps the code editor's undo and the HTML preview. The Classroom's Edit Lesson keeps one
  column. A quiz whose `options` are plain strings (old files) no longer crashes the editor: it
  shows them as options and saves them as `{ id, text }` on the next edit, with the stored
  correct answer still selected.
  - Affects: builder, quiz_multiple_choice, quiz_poll Â· Existing lessons: no changes needed Â·
    Resolves: none
- **Admin > Lessons is the way into the Builder.** The Builder has no start screen and no lesson
  list. Start a lesson with Admin > Lessons "+ New Lesson" (opens a blank lesson) or "Upload JSON";
  edit one by opening its row and pressing "âœŽ Edit in Builder" (or a `#/builder?load=<lessonId>`
  link). Opening `#/builder` with no lesson takes an admin to Admin > Lessons. The Builder's All
  lessons button takes admins back there. Saved lesson fields are unchanged.
- Affects: Builder, Admin Lessons Â· Existing lessons: no changes needed Â·
  Resolves: none (Builder entry, Ryan's decision 9 Nov 2026)

## 2026-11-08

- **`priority: optional` tasks can be skipped by the tutor, and the teacher view shows the
  answer first.** A new "Skip optional tasks" switch in the tutor's task list makes Next (the
  presentation window and the countdown's Next task) jump over tasks with `priority: optional`;
  they stay in the list and the tutor can still move the class to one by hand. So mark a task
  `optional` only when the lesson still makes sense without it. The teacher view's centre now
  opens on the model answer: the `complete` stage (or Complete tab) with the expected output read
  from `output_equals` / `output_contains` checks, a Python Stage task's `stageTarget` picture,
  and a multiple-choice quiz's options with the `answer` ticked. A code task with no `complete`
  stage opens on its starter, so add one if tutors should see a model answer.
  - Affects: all Â· Existing lessons: no changes needed Â· Resolves: none

- **Scratch: small stage with Enlarge (the A+B layout).** On the calm Scratch screen the stage
  now starts small beside the blocks (320x240 on a 1366 laptop, about 256 wide on a 1024 tablet)
  under a big green **Run** button (the green flag, labelled) and a red Stop. **Enlarge** above
  the stage shows it full screen with Back, Run, Stop, Reset Stage and the hint; Back returns
  with the blocks and sprites exactly as they were. The sprite property row and + Backdrop fold
  behind one **Sprite settings** button (open from the start when a check reads a sprite
  property). The hint now sits inside the explainer card, under the steps, and the explainer
  column is narrower (about 232px at 1366, 208px at 1024), so the script area with the palette
  open is about twice as wide. The playground uses the same layout. Go Live and the presentation
  window still show the large stage, and the tutor's watch view has its own Enlarge. Explainers
  that say "tap the green flag" still read right (Run carries the flag); "click the stage" still
  works on the small stage and full screen. `highlight: green_flag` now pulses Run.
  See [scratch.md](scratch.md#calm-screen).
  - Affects: scratch Â· Existing lessons: no changes needed (they get the new layout as they are; an explainer that relies on the stage being big can say "tap **Enlarge**") Â· Resolves: none

## 2026-11-07

- **Inline Scratch C-blocks draw their real shape.** An inline `` `scratch:repeat (10)` `` (or
  forever, `if <> then`, `if <> then else`) was drawn as a flat orange pill with a hat-style notch
  and no mouth. It now draws the full C: header, an empty mouth (two for if-else, with the `else`
  band) and the closing bottom arm. Fenced `scratch` blocks are unchanged.
  - Affects: markdown, scratch Â· Existing lessons: no changes needed Â· Resolves: none

- **Scratch C-blocks are open on the right, like real Scratch.** The mouth of a drawn `repeat`,
  `forever`, `if` or `if else` (inline and fenced, nested too) was boxed in on the right and ran
  to the full block width. It is now one open outline: full-width header, left spine, and short
  bottom arms (the `else` band gets its own), with the page showing through the mouth.
  - Affects: markdown, scratch Â· Existing lessons: no changes needed Â· Resolves: none

- **Scratch: the calm screen.** **Existing Scratch lessons are unchanged: the block palette still
  starts open.** A ðŸ§± **Blocks** button above the script opens and closes it; blocks hidden under
  it are scrolled clear each time it opens. New optional lesson field `scratchPaletteClosed: true`
  (Builder: Lesson Details, **Start with the block palette closed**) starts it closed behind that
  button, for a calmer screen. Lesson Gen can opt a lesson in after checking its explainers: there
  "drag from the palette" then means "tap **Blocks**, then drag". The explainer card and the
  docked hint (the calm Python screen's hint box: nudge, amber hint after a failed run, âœ‹ Ask for
  help only with a tutor there) stay beside the blocks (no Instructions/Code or Blocks/Stage tabs,
  no explainer slide in Solo), Flag / Stop / Reset Stage sit in one row, and the sprite property
  row and **+ Backdrop** go behind **More** unless a check (including `feedbackChecks` /
  `incorrectChecks`) reads a sprite property. Blocks (and the palette) are drawn at 65% on the
  calm screen (60% at the smallest; 75% elsewhere), and opening or closing the palette leaves the
  script where it is unless the palette would cover it. On a
  portrait tablet the card takes at most about a third of the height and a card taller than that
  starts folded to its title on the task's first view (decided once as it arrives, never while
  the student is reading it): keep explainers short.
  See [scratch.md](scratch.md#calm-screen).
  - Affects: scratch, lesson (`scratchPaletteClosed`) Â· Existing lessons: palette still starts open (new calm layout and explainer column); opt in with `scratchPaletteClosed: true` after rewording explainers that point at an open palette ("tap Blocks, then drag") Â· Resolves: none
- **Python: the calm code screen.** On a Python code task the Type this out box and a Complete
  stage's change view are now one box titled **What to change** above the code (never both). It
  is open when the task opens and folds to one line ("Show what to change" and the first new
  line) after the first passing Run (never a failed one), once per task view; a tap opens it
  again, and it stays as the student leaves it. Lesson text that
  names the box should say "the *What to change* box" on Python tasks (Turtle and Arcade keep
  "âŒ¨ï¸ Type this out"). The check result is no longer a popup on Python: the hint sits under the
  task card the whole time (a gentle nudge, then the check's hint in amber after a failed Run),
  with **âœ‹ Ask for help** in a live lesson (none in solo). Touch screens show one row of keys:
  the symbols the task's own code uses (its complete code, code stages and `copyCode`) first,
  then common ones, and **More keys** for the rest; a `highlight: "key:<symbol>"` on a key that
  is under More keys rings **More keys** and opens it. The Topic library chip moves to the code
  row. No new fields.
  - Affects: python Â· Existing lessons: say "the *What to change* box" where a Python lesson
    names the Type this out box Â· Resolves: none

- **Activities have no Topic library chip.** The purple title bar over an activity's instructions
  (keyboard, mouse, binary, quizzes, Mind Reader and the other activities) no longer shows the
  Topic library chip. `[[topic]]` links in an activity's `description` still open their topic,
  and a tutor's sent topic still opens, as before (an activity with no title or text never had a
  header to open it from, then or now). Code lessons keep the chip.
  - Affects: activities, topics Â· Existing lessons: no changes needed Â· Resolves: none

- **Python change view: only the changed part of a line.** In a Complete stage's change view (and
  its **Show all the code**), a line that only gains text is now one green row: the part already
  there dimmed, the new text green, bold and underlined, with **Add**, and no red line. A small
  swap inside a line is one `Â±` row with only the old piece struck through in red and the new
  piece underlined in green, with **Remove** and **Add**. A line where more than about half the
  characters change, with 3 or more separate changes, with only spaces changed, or with a different
  indent, keeps the red line then the green line. Words added inside a string show on their own.
  The Copy code panel with `copyAfter` / `copyBefore` does the same for a typed line that extends
  the place line or the starter line right next to it. No new fields. See [python-tasks.md](python-tasks.md#change-view).
  - Affects: python (stage `show: change`), turtle, arcade (`copyAfter`, `copyBefore`) Â· Existing lessons: no changes needed Â· Resolves: authoring-requests/2026-11-07-stage-change-view-show-only-the-changed-part-of-a-line-inlin.md
- **Python: a Complete stage can show only what changes.** Set `show: change` on a Complete
  stage and, when it opens (Solo's "See complete code", the tutor's send stage, a feedback
  preview), the student sees only the lines to add (green, `+`, **Add**), remove (red, `-`,
  **Remove**) or indent (one amber note), each placed by a dimmed line of their own code ("after
  this line", or "before this line" at the top). No line numbers. It compares with the student's
  editor code (else the starter), never stored; too much change shows the whole program with the
  changes marked (no "Show only the changes" then). **Show all the code** toggles and keeps the
  stage's ðŸ”’ Locked tags and line hints; the Solo load button reads "Replace my code with this"
  and still loads the whole stage. Python only at runtime too. Default `full`: nothing changes until a stage opts in.
  The Copy code panel takes `copyAfter` (or `copyBefore`), the text of the line the typed lines
  go after (before): it shows that line dimmed, then the lines in green. An empty one counts as
  not set. Builder: "Show only the
  changes" on a Complete stage; a place line under the Copy code panel. See
  [python-tasks.md](python-tasks.md#change-view).
  - Affects: python (stage `show`, `copyAfter`, `copyBefore`), turtle, arcade (`copyAfter`, `copyBefore`) Â· Existing lessons: no changes needed Â· Resolves: authoring-requests/2026-11-07-python-code-stages-a-change-view-green-add-red-remove-anchor.md

## 2026-11-06

- **Side-quests: a "bonus quest" card after the first pass.** On a task with `sideQuests`, the
  first time a student passes, a calm card slides in under the workspace once the pass banner has
  gone (closed by the student or timed out; at most 10 seconds after the pass, when a banner still
  up closes for it, so its hint and Personal Sandbox link stay usable until then): "Nice! You finished. Want a bonus quest?" with **Try it: <title>** per
  side-quest and **Not now** (not a pop-up that blocks; once per task per student, never on a
  reload). The bar above the workspace stays, with bigger text and buttons. Nothing to author:
  short, clear side-quest titles read best on the button. See
  [AUTHORING_GUIDE.md](AUTHORING_GUIDE.md) "Side-quests".
  - Affects: python, turtle, html (side-quests) Â· Existing lessons: no changes needed Â· Resolves: none

## 2026-11-05

- **Multiple choice: picture cards sized to the screen.** A picture option's picture is now scaled
  to fit, with a height cap tied to the screen height (96px to 200px, lower in one column), and
  the cards hug their pictures in a centred grid, so a 2x2 grid of squarish Stage pictures plus a
  short question fits a 1366x768 or 1024x768 screen without scrolling. Before, the cards stretched
  to fill the screen and the pictures showed at their natural size (found in Lesson Gen's first
  real picture quiz, "Which Corner?"). Export Stage pictures about 2:1 or square, cropped to the
  Stage only. See [quiz-tasks.md](quiz-tasks.md#picture-options).
  - Affects: quiz_multiple_choice Â· Existing lessons: no changes needed Â· Resolves: none

- **Keyboard: `showKey` and `highlight: "key:<key>"`.** A `symbols` or `find_key` task with
  `showKey: true` shows the target big above the practice area (with "Shift + 9" under it when it
  needs Shift) and lights its key, and both Shift keys when needed, on the keyboard picture from
  the start: a steady amber glow that pulses twice (no pulse with reduce motion). A press that
  isn't the target gets a calm line, "Hold Shift, then press 9" or "That was 8. Press the glowing
  keys."; the "Look forâ€¦" hint is not needed. Left out, nothing changes: the key lights after two
  misses. The Builder turns `showKey` on for a new `find_key` / `symbols` task. With `showKey`, each
  finished item also saves `tries` (once, with the result; without it the stored result is
  unchanged), and the tutor card adds the hardest item once it took 3 or more presses
  (`2/5 done Â· ( took 3 tries`). A bare Shift, Ctrl, Alt, Meta or Caps Lock press is no longer a
  miss in `find_key` (it already wasn't in `symbols`). Keyboard tasks also take `highlight: "key:("` (any UK character, letters once, or `Space`, `Enter`, `Tab`,
  `Shift`, in quotes): the key glows for 20 seconds on the picture or the on-screen keyboard when
  the task opens, and tutors can do the same live from the Highlight menu. Modes with no picture
  on laptops get a warning: `type_text` and `shortcuts` show the key on tablets only (the tutor
  menu says "Keys (tablets only)"), and `edit_text`, `type_code` and `falling_words` show it
  nowhere (the tutor menu offers no keys there).
  `highlight` on any other activity is an error: "the <activity> activity has no highlight
  targets". UK layout only. See [activities/keyboard.md](activities/keyboard.md).
  - Affects: keyboard (symbols, find_key), cli Â· Existing lessons: no changes needed Â· Resolves:
    authoring-requests/2026-11-05-keyboard-symbols-mode-show-the-target-symbol-big-and-light-i-2.md

- **Python Stage: typing the right code ticks the task, no Run needed.** On a task whose typing
  redraws the Stage (`scrub`, `runOnOpen` or a `#@lock-values` line), the redraw's own result is
  checked: the moment it passes, the task ticks and is recorded exactly like a Run of that code
  (the attempt is marked `source: live`; the report lists it as "while typing, no Run" and still
  counts it as an attempt). A redraw that doesn't pass shows nothing, so wrong-code feedback still
  comes only from Run. Only completion checks that need real evidence of the right answer tick
  (output/code `contains`, `equals`, `matches_regex`, with no operator meaning `contains` as on
  Run, and only with a value that says something: not empty, not only `*`, no regex that
  can match without a real character (`.+`, `(?:.+)`, `\p{L}+`, `[a-z]+`; `\.` counts); nesting; Stage colour and text; an at-least or exact Stage shape count; value checks);
  `stage_pixel`, `stage_matches_target`, `code_no_error`, output empty/not empty, line counts,
  `max_lines`, `not_` operators, `variable_exists`/`_type`/`_not_equals` and an at-most Stage
  count tick on Run only. Nothing extra is run: a typed redraw ticks only when the redraw before
  it (typed, the run on open or a scrub) did not pass, so code that already passes (carried, a
  tutor's edit, restored, pasted in one go) never ticks by typing a space; Run still ticks it.
  A Run of the same code after a live tick turns the attempt into a Run's. Never on
  tasks with `run_attempted`, name tags, run counts,
  `tests`, submit mode, `copyCode` (its first Run measures the copy), an on-idle feedback check,
  `input()`, or `slowMo` where Run plays in slow-mo; never Turtle, Electronics or `code_arrange`.
  A scrub never ticks by itself (it is checked by its release checks, as a Run, as before); a
  typed change after it can. Code typed back to what was last redrawn is not run again.
  **No verdict yet:** with `runOnOpen: false` (scrub or `#@lock-values` only) the task opens with
  no redraw, so an answer typed whole before the first half-second pause does not tick until
  the student presses Run (or a change that misses, then one that passes).
  Only the student's own typing ticks: a tutor's edit, a peer-help change, copied shared work,
  Reset, carried code or saved work loading redraws but doesn't tick. A tutor's Mark Fail stops it on that task until the student presses Run
  themselves (a scrub's release checks and the tutor's remote Run don't lift it; it holds after a
  reload). See [python.md](python.md#live-scrubbing-scrub) (Typing redraws too).
  - Affects: python Â· Existing lessons: tasks with scrub, run-on-open or locked values and a
    positive output/code check now tick while typing; to keep Run-to-pass, add a run_attempted
    check Â· Resolves:
    authoring-requests/2026-11-05-stage-tasks-run-the-completion-check-on-live-redraw-tick-whe.md

- **Multiple choice: picture answer options (`image` / `emoji` + `alt`).** An option can be a
  picture instead of words: `image` (an `https://` URL, normally a lesson asset from `assets
  upload`) or `emoji` (one emoji), with required `alt` text and an optional `text` caption.
  Students see 2-4 equal picture cards (side by side, 2x2 for four, one column when the options
  area is under 480px, back above 520px) and one tap chooses and submits, as before; the stored answer is still the
  option id. A word option in a picture quiz is drawn as a normal word card. `https` is enforced
  again when the card is drawn: any other image, or one that fails to load, shows the emoji, else
  the alt text. Screen readers hear "caption: alt", and the verdict in words after submitting. The tutor card shows a thumbnail of the chosen
  picture. Validation: `alt` required (200 characters at most), `https` only, `image` or `emoji`
  but not both, one emoji, text values only, 2 to 4 options, a warning when only some options have
  pictures, and no pictures on any other quiz type (an empty `image: ""` / `emoji: ""` is no
  picture; an `emoji` must really be one emoji). Pictures are added in YAML for now; the Builder
  edits the alt text and caption, removes a picture, stops a picture quiz at 4 options, and turns
  pictures into words when the quiz is switched to another type, after an inline "this cannot be
  undone" confirm. Quizzes with no pictures read exactly as before. A picture in the
  question (`explainer` Markdown) with word or code options already worked and is now
  documented. See [quiz-tasks.md](quiz-tasks.md#picture-options).
  - Affects: quiz_multiple_choice Â· Existing lessons: no changes needed Â· Resolves:
    authoring-requests/2026-11-05-picture-answer-options-in-multiple-choice-quizzes.md

- **Python: an Indent (Tab) key on the touch key row, and `highlight: "key:Tab"`.** iPad students
  with no hardware keyboard get a `â‡¥` key right after the colon that indents the current line (or
  every selected line) by one step. A task or tutor can make it glow like any other key.
  - Affects: python Â· Existing lessons: no changes needed Â· Resolves: none (Hub request #125,
    Tab/indent key)

- **Preview review notes: `lessons notes <id>`.** An admin previewing a lesson
  (`?preview=true`) can leave a one-line note on any task with the **Feedback** button on the
  blue strip (optional tag: wrong, confusing, too long, love it). Each note keeps the task id and
  the lesson `version`. Read them with `lessons notes <id> [--since <iso>] [--status
  new|picked_up|done]` (JSON, oldest first) and move one on with `lessons notes <id> --set
  <noteId> --status picked_up|done` (never backwards). The lesson schema is unaffected: notes
  live in `lessons/{id}/reviewNotes`, not in the lesson, and are deleted with the lesson. Works
  only once the new Firestore rules are deployed. See [feedback-cli.md](feedback-cli.md#preview-review-notes).
  - Affects: cli, all (preview) Â· Existing lessons: no changes needed Â· Resolves:
    authoring-requests/2026-11-05-preview-review-leave-a-note-on-any-task-while-previewing-a-l.md

- **Python: `highlight: "key:("` makes one key glow.** A new `key:<symbol>` target for the task's
  `highlight` field (and the tutor's live Highlight menus, as a "Keys" chip group): one key on the
  Python touch key row glows when the task opens, until the student taps it (which types it at the
  cursor) or for 20 seconds. Keys: `:` `(` `)` `[` `]` `{` `}` `"` `'` `,` `=` `#` `\` `%` `+` `-`
  `*` `/` `<` `>` `!` `.` `_`. Needs a tablet or a first touch of the screen (until then
  there is no key row, so nothing glows; validation warns about touch screens); Python only for now, not Turtle/Arcade/Electronics. Always quote
  the target (`highlight: "key:#"`): YAML can misread `#`, `"`, `:` and other symbols unquoted.
  Use it when a new symbol first comes in. An unknown key is a validation error. See [lesson-schema.md](lesson-schema.md) (`highlight`).
  - Affects: python Â· Existing lessons: no changes needed Â· Resolves: none (Hub request #126,
    tutor key highlight)

## 2026-11-03

- **Image Lab: `recolour(picture, old, new)`.** A new Python Stage call (from `from stage import
  *`) that changes every pixel of `picture` that is colour `old` to `new`, in the list itself, so
  the next `grid(picture, width=â€¦)` shows it; recolouring back restores the picture exactly. It
  gives Level 1 a one-line colour swap with no `for`/`range`/indexing (Secret spy photo). Exact
  match, no tolerance, but a colour matches however it is written (`"orange"`, `"#ffa500"`,
  `(255, 165, 0)`); whole numbers match palette indexes; a list of rows works too. Nothing
  matching is not an error; wrong values get plain-words errors naming `recolour()`. Returns
  `None` (so `spy = recolour(spy, â€¦)` is a mistake worth a hint). Best on pixel art: a photo's
  pixels are hex codes that rarely match exactly. See [stage.md â†’ Image
  Lab](stage.md#10-image-lab-pictures-are-lists).
  - Affects: python (stage module, Image Lab) Â· Existing lessons: no changes needed Â· Resolves:
    authoring-requests/2026-11-03-image-lab-recolour-picture-old-new-kit-call.md

## 2026-10-29

- **Next-Word write mode: typed start word, mixed packs, bigger packs.** In write mode the student
  can type any word into **Start with** (if the bot has never read it, it says so instead of
  writing). With the `voices` panel the pack chips in the fold are on/off switches, so the student
  can mix packs; new optional task field `maxPacks` (1 up to the number of `texts`, default 3). A
  write-mode `texts` body may now be up to 80000 characters (was 6000), enough for about 1,000
  sentences. Each sentence the student types in My writing also counts as 5 copies, so a few lines
  show up against a big pack ("Copied word for word!" still checks the real sentences only).
  Tapping a written word now also shows a small word-tree of the choices the bot had there.
  - Affects: next_word (write mode) Â· Existing lessons: no changes needed Â· Resolves:
    authoring-requests/2026-10-29-next-word-write-mode-any-start-word-mix-packs-bigger-packs.md

## 2026-10-28

- **New activity: Mind Reader (`type: rps_mind_reader`).** The student plays rock-paper-scissors
  against a tiny neural network. Each round it locks in its pick from the student's last moves (a
  face-down card, "It has chosen"), the student taps, the card flips and the network learns from
  that one move, so its read-rate visibly climbs. The diagram shows the last moves going in, the
  neurons glowing and the outputs. After two lost rounds in a row it tips "Try playing randomly"
  (true randomness beats it). Task fields, all optional: `rounds` (5 to 100, default 30),
  `lookBack` (1 to 5, default 3), `panels` (`network`, `history`, `lookback`; default network and
  history; `lookback` adds the **Remembers 1 â€¦ 5** dial) and `passAt` (rounds played to pass, win
  or lose; default `rounds`). The tutor card shows `round 18 Â· You 7â€“11 It Â· read 70%` and the
  report adds `mindReaderResults`. See [activities/rps_mind_reader.md](activities/rps_mind_reader.md).
  - Affects: rps_mind_reader Â· Existing lessons: no changes needed Â· Resolves:
    authoring-requests/2026-10-28-rock-paper-scissors-mind-reader-a-neural-network-that-learns.md

- **Recommender: `startRatings`, open with ratings already set.** New optional map on a
  `recommender` task: `{ itemId: up | down }`. Those ratings are in place when the task opens (each
  card says **set for you**), so the feed starts as a bubble or any shape you choose. The student can
  change or take back a given rating; `minRated` counts only the student's own ratings. The tutor card
  adds `(started at 1)`, the shared state carries `startKinds`, and the report adds
  `avgStartFeedKinds` and `openedUpCount` beside `avgFeedKinds`. Leave the field out for the old
  behaviour (no ratings). See [activities/recommender.md](activities/recommender.md).
  - Affects: recommender Â· Existing lessons: no changes needed Â· Resolves:
    authoring-requests/2026-10-28-recommender-start-with-ratings-already-set-for-get-out-of-yo.md

- **Learning Tree: `deck` mode, sort a ready-made deck into bins, then play 20 Questions.** New
  optional `deck` (4 to 16 cards, each `{ name, emoji, yes }`), `studentLabels` and
  `twentyQuestions` on a `learning_tree` task. The student drags a card into a bin (or taps a
  card, then a bin) and the tree regrows at once from the sorted cards; `features` may be left out
  (it becomes every tag the deck uses). With `twentyQuestions` a **Play 20 Questions** button has
  the tree ask about a `testItems` card one question at a time, light its path and guess a bin,
  and the student marks it right or wrong. Passing uses `passAt` on the rounds played: graded by
  the test item's `label`, or, with `studentLabels` (the student renamed the bins), by the rounds
  the student marked right. `testItems` may add an `emoji`. The tutor card reads
  `sorted 8 Â· 20Q 3 of 4`. Without `deck` nothing changes. See
  [activities/learning_tree.md](activities/learning_tree.md).
  - Affects: learning_tree Â· Existing lessons: no changes needed Â· Resolves:
    authoring-requests/2026-10-28-learning-tree-card-deck-dragged-into-bins-and-a-20-questions.md

- **Next Word: `mode: write`, the bot that writes like a headline, a post or a commentator.**
  New optional `mode: write` on a `next_word` task (default stays the guessing round). The student
  presses **Go!** and the bot writes a sentence word by word (about 3 a second; instantly with
  reduced motion) on a styled card, from a **Start with** word they pick, using the current
  look-back (starts at 2) and Silly setting. It stops at a sentence end or `maxWords`. A "Copied
  word for word!" badge shows when the output is one of the training sentences, **Keep this card**
  saves it (up to 10 cards), and tapping a written word shows why it was picked (`after "the big":
  dog 2 of 3 times`). What the student types in My writing is added to the chosen pack. New
  fields: `mode` (`guess` or `write`), `maxWords` (3-40, default 15), `card` (`headline`, `post` or
  `commentary`, default `headline`), `passAt` (kept cards to pass, 1-10, default 3). In write mode
  `texts` bodies may be up to 6000 characters (4000 otherwise), `guesses` and the `stats` panel are
  not used, and `silly`, `voices` and `lookback` still apply. The tutor card shows `2 of 3 cards
  kept Â· looked back 2 Â· 1 copied Â· latest: "..."`; the session report adds
  `nextWordWriteResults` (cards kept, look-back used, copied count). See
  [activities/next_word.md](activities/next_word.md).
  - Affects: next_word Â· Existing lessons: no changes needed Â· Resolves:
    authoring-requests/2026-10-28-next-word-bot-that-writes-like-go-auto-write-copied-badge-ou.md

- **Game agent: `brain: copy` (a neural network that learns from the student's driving) and
  `panels: [network]`; Train now practises on random courses.** `brain` is `reward` (the default,
  Q-learning from points) or `copy`: the student drives the robot with the arrow keys or on-screen
  arrows over 2 to 3 practice courses (the screen counts the moves, "You've shown it 34 moves on 2
  courses"), presses **Train** (a small network, 8 hidden neurons, fitted in animation frames) and
  **Watch it drive** runs it on the next unseen class course; the task passes when it reaches the
  treasure. Drive badly and it copies the mistakes. `panels: [network]` draws the inputs (senses),
  hidden neurons and 4 outputs, lit as it decides. A copy-bot's `senses` default to
  `[walls, treasure_direction]` (leave `position` out); it uses `randomCourses` (defaults apply when
  omitted) and ignores `testMaps` and the reward steppers. The tutor card reads `copy-bot Â· 34 moves Â·
  course 3: 8 pts`; the shared state carries `drives`. For a race, put a copy task and a reward task
  with `seed: class` in one lesson and compare the cards by course number. Also: with `randomCourses`
  and the usual brain, each practice try now runs on the next course of a separate training stream
  (not the courses **Try a new course** uses) and one press of Train runs 5 times `episodes`, so
  `walls` + `treasure_direction` clears about 70% of new 5 x 5 courses (compass alone about 55%);
  tasks without `randomCourses` are unchanged. See
  [game_agent.md](activities/game_agent.md#copy-bot).
  - Affects: game_agent Â· Existing lessons: no changes needed (a `randomCourses` task now trains on
    several courses per Train press, so a robot learns the courses better) Â·
    Resolves: authoring-requests/2026-10-28-game-agent-robot-brain-from-playing-copy-bot-a-neural-networ.md,
    authoring-requests/2026-10-28-game-agent-random-solvable-courses-with-a-class-seed-no-dead.md

- **Game agent: `randomCourses`, random solvable courses with a class seed.** New optional object on
  a `game_agent` task: `{ size (5 to 9), walls (0 to 0.4), pits (0 to 3), coins (0 to 3), seed (class
  or a whole number) }`, all optional. **Try a new course** runs the trained robot once, with no
  training, on the next generated course; the task passes when it reaches the treasure (the same
  rule as `testMaps`, which it replaces). Courses are always solvable (pits count as blocked) and have
  no dead-end pocket near the way from `R` to `T`. With `seed: class` every student in the lesson
  gets the same courses in the same order. The tutor card lists the last courses by number and
  score (`course 1: 8 pts Â· course 2: lost`); the shared state carries `courses`; the report adds
  `courseStudents`, `avgCoursesTried` and `avgCoursesCleared`. See
  [activities/game_agent.md](activities/game_agent.md).
  - Affects: game_agent Â· Existing lessons: no changes needed Â· Resolves:
    authoring-requests/2026-10-28-game-agent-random-solvable-courses-with-a-class-seed-no-dead.md

- **Learning Tree: `studentPicksFeatures`, the student chooses which features the tree may use.**
  New optional number (1 up to the number of `features`) on a `learning_tree` task. The student ticks
  up to that many features and the tree regrows from only those; the examples still record every
  feature. They start with none ticked. The tutor card adds `Â· uses has fur, can fly`, the shared
  state carries `chosenFeatures`, and the session report adds `featureUse`. Leave the field out for
  the old behaviour (the tree uses every feature). See
  [activities/learning_tree.md](activities/learning_tree.md).
  - Affects: learning_tree Â· Existing lessons: no changes needed Â· Resolves:
    authoring-requests/2026-10-28-learning-tree-student-picked-features-and-depth-and-the-path.md

- **New activity: Learning Tree (`type: learning_tree`).** The student gives a tree labelled
  examples (a name, a tick per yes/no feature, a label) and the tree builds itself with ID3, picking
  its own questions and redrawing every time an example changes. **Try it on new things** then
  sorts the lesson's unseen `testItems`; the task passes at `passAt` (default 4 of 5). Task fields:
  `features` (1-6), `labels` (2-6), `testItems` (`name`, `yes`, `label`), `maxExamples`,
  `maxDepth`, `passAt`. The tutor card shows examples, tree depth and test score. See
  [activities/learning_tree.md](activities/learning_tree.md).
  - Affects: learning_tree Â· Existing lessons: no changes needed Â· Resolves:
    authoring-requests/2026-10-23-learning-decision-tree-activity-ai-level-1.md

- **Recommender: `goals`, a student switch for what the feed aims for.** New optional list on a
  `recommender` task: `goals: [like, watching, new]` (1 to 3). The student switches between **What
  I'll like** (the usual feed), **Keep me watching** (leans hard on their most-liked kind, so the
  feed narrows into a bubble) and **Something new** (mixes in kinds they have not rated). The feed
  and bubble meter recompute at once, and **Why?** names the goal ("Because you liked lots of sport,
  and this feed wants you to keep watching"). The tutor card shows the goal, and the report adds
  `goalCounts`. Passing is unchanged. Leave `goals` out for the old feed exactly. See
  [activities/recommender.md](activities/recommender.md).
  - Affects: recommender Â· Existing lessons: no changes needed Â· Resolves:
    authoring-requests/2026-10-28-recommender-feed-goal-switch-what-i-ll-like-keep-me-watching.md

- **New activity: Recommender (`type: recommender`).** The student rates 12 to 20 `items`
  (`{ id, emoji, label, group }`) with ðŸ‘ / ðŸ‘Ž and gets "Your feed" of 4 recommendations from a
  made-up class of raters generated from the items. `showWhy: true` adds a **Why?** button on each
  one ("Because Robo Rita and Sporty Sam, who liked what you liked, liked this"); `bubble: true`
  adds a meter of how many groups the feed shows, so rating one kind visibly closes the bubble.
  `minRated` (default 6) sets how many to rate; the task passes once that many are rated and a
  Why? is opened. Warns under 12 items or under 3 groups. Report: `recommenderResults`. See
  [activities/recommender.md](activities/recommender.md).
- Affects: recommender Â· Existing lessons: no changes needed Â·
  Resolves: authoring-requests/2026-10-23-recommender-activity-ai-level-1.md

- **Network Playground: student-picked inputs, zero hidden layers and a new-dots test.** New
  optional fields on a `network_playground` task. `inputs` (the start) and `allowInputs` (a subset of
  `x`, `y`, `x2`, `y2`) let the student switch the network's inputs, rebuilding it, with the input
  nodes labelled x, y, xÂ², yÂ² in the diagram. `allowZeroLayers: true` lets them remove every hidden
  layer (inputs wired straight to the output). `testDots: true` adds **Try new dots**, which scores
  80 fresh dots from the same pattern (a different seed from training) and shows **New dots: N%
  right** beside the training score; passing is unchanged. With `x2` and `y2` and no hidden layer the
  circle is solved. The tutor card and modal show the inputs and the new-dots score, and the report
  keeps them. Leave all four out for the old behaviour. See
  [activities/network_playground.md](activities/network_playground.md).
  - Affects: network_playground Â· Existing lessons: no changes needed Â· Resolves:
    authoring-requests/2026-10-28-network-playground-student-picked-inputs-x-y-x-2-y-2-and-a-n.md

- **New activity: Network Playground (`type: network_playground`).** The student trains a tiny
  neural network (2 inputs, 1 or 2 hidden layers of neurons, 1 output) to sort orange and blue
  dots, watching the neurons, the weights and the coloured guess live, and can add neurons or a
  layer. Fields: `dataset` (`two_blobs` | `circle` | `spiral`, required), `layers` (default
  `[3]`), `maxNeurons` (default 6), `allowAddLayer` (default true), `target` (default 0.9).
  Marked as you go when accuracy reaches `target`. The tutor sees the network, layers and accuracy
  live. See [activities/network_playground.md](activities/network_playground.md).
  - Affects: network_playground (new activity) Â· Existing lessons: no changes needed Â· Resolves:
    authoring-requests/2026-10-23-neural-network-playground-activity-ai-level-1.md

- **`game_agent`: senses, coins, a mystery map and race v1.** New `map` character `C` (coin, paid
  once per try) with a `rewards.coin` (default 3). New `senses` (starting list from `position`,
  `walls`, `treasure_direction`, `treasure_direction_4`, `pit_near`, `coin_direction`; default
  `[position]`) and `maxSenses`; setting either lets the student toggle senses, and the robot learns
  from what it senses instead of its square, so it can cope with a map it has not seen. `testMaps`
  (up to 5, sealed) adds **Go on a new map**: one run with no training, and the task then passes when
  it reaches the treasure there. Also a robot's-eye view, a "when it sees X it goes Y" list and a
  "N situations to learn" count. `race: true` now puts each student's best mystery-map score on
  their tutor card (it warns without `testMaps`). See [activities/game_agent.md](activities/game_agent.md).
  - Affects: game_agent Â· Existing lessons: no changes needed Â· Resolves:
    authoring-requests/2026-10-28-game-agent-senses-robot-s-eye-view-mystery-map-coins-and-a-c.md

- **New activity `game_agent`: set the rewards and train a robot to find the treasure.** A grid
  `map` (`#` wall, `.` floor, `R` robot, `T` treasure, optional `X` pit, at most 10 x 10, treasure
  reachable) with student-editable `rewards` (`treasure`, `step`, `wall`, `pit`, whole numbers
  -20..20), `episodes` per Train (default 50) and `showLearning`. The robot learns by hand-written
  Q-learning, watched on the grid; Go! runs the learned route once, and the task passes when it
  reaches the treasure. `race` is accepted with a warning but is not built yet; the tutor card shows
  each student's best score so a race can be run on the big screen. See
  [activities/game_agent.md](activities/game_agent.md).
  - Affects: game_agent (new activity) Â· Existing lessons: no changes needed Â· Resolves:
    authoring-requests/2026-10-23-game-agent-reinforcement-learning-activity-ai-level-1.md

- **Classifier for AI Level 1: grid size, "Test on what it learned", one thing and "not sure".**
  Four new `panels` and one new field. `gridSize: 4 | 8 | 16` sets the grid the model looks at
  (default 16) and the `gridsize` panel lets the student pick 4, 8 or 16: their own drawings are
  re-read at the new size with no redrawing. The `selftest` panel adds a **Test on what it
  learned** button that scores every training drawing, shown beside the round's real score and not
  counted for passing. `classes` may now hold **one** name in the live round: the model answers
  "<thing>" or "not a <thing>", and the `close` panel shows how near a drawing is to the cut-off.
  The `unsure` panel (off by default) lets the model answer "not sure". The cut-off is automatic
  (1.5 x the median nearest-neighbour distance among the student's own drawings of a thing, with a
  floor) and recomputed as drawings are added. The tutor card and modal and the session report show
  the grid size, both scores and the "not sure" / "not a <thing>" counts per student. See
  [activities/classifier.md](activities/classifier.md).
  - Affects: classifier Â· Existing lessons: no changes needed (the new panels are off by default and
    `gridSize` defaults to 16) Â· Resolves:
    authoring-requests/2026-10-28-classifier-student-picked-grid-size-4x4-8x8-16x16.md,
    authoring-requests/2026-10-28-classifier-test-on-what-it-learned-button.md,
    authoring-requests/2026-10-28-classifier-only-one-thing-mode-and-an-i-m-not-sure-answer.md

- **Next Word: student-picked look-back (1, 2 or 3 words).** New `lookback` panel plus `lookBack`
  (starting value, default 1) and `maxLookBack` (1 to 3, default 3) task fields. The student changes
  how many words back the model looks with âˆ’ / + or 1/2/3 buttons, and sees the model's counts change:
  the stats show multi-word contexts (`after "the big": dog: 2 of 3 times`) and, when a longer context
  was never seen, say it fell back to fewer words (`Never saw "the big red", using "big red"`). Marking
  is unchanged. The tutor sees the look-back on the card (`looked back 2`) and in the student modal.
  See [activities/next_word.md](activities/next_word.md).
  - Affects: `next_word` Â· Existing lessons: no changes needed; add `lookback` to `panels` to use it Â·
    Resolves: authoring-requests/2026-10-28-next-word-student-picked-look-back-1-2-or-3-words.md

## 2026-10-27

- **Eight badges are no longer "first in class".** ðŸ› Bug Hunter, Code Detective, Code Arranger,
  Code Builder, Prediction Pro, AI Trainer, Real Spotter and Station Builder now go to **every**
  student who meets the condition (once per lesson, on their earliest qualifying task), not just the
  first (children's design rule: no badge for being first; #302, Ryan 2026-10-27). Their conditions
  are unchanged. Class award pop-ups no longer name the child ("A coder earned a badge"). See
  [badges.md](badges.md).
  - Affects: badges, `badgeHints` Â· Existing lessons: no changes needed; drop any hint or lesson text
    that says "be the first toâ€¦" for these badges. · Resolves: none (Hub #302)

- **Python errors in plain words, and the error help wins over completion hints.** On Python and
  Turtle tasks, a crashed Run now shows a plain-words card under the output: what went wrong and the
  line. A child can then open a hint ladder one rung at a time: where to look, the idea, an example
  with comments, and the fix last. The raw Python error stays in the output. It covers a missing
  colon, `range 4` without brackets, unclosed brackets and quotes, indentation, `NameError` (using
  Python's own "Did you mean"), common `TypeError`s, `int()` of words, divide by zero,
  `IndexError`, `KeyError`, `AttributeError`, a missing module and recursion. When it explains the
  error, **no completion-check hint is shown on that Run**: a check written for working code
  ("is there a for loop?") no longer answers a syntax slip. Matched `feedbackChecks` still show
  their hint. Session report review #229 found the `for i in range 4:` case.
  - Affects: python, turtle Â· Existing lessons: no changes needed. A completion-check hint that was
    meant for broken code should move to a `feedbackChecks` entry Â· Resolves: Hub #225

## 2026-10-26

- **Station light patterns: hold the matched pattern, and `pattern: free`.** In a Station task
  (Lesson 1) a finished power card (an ordered `power_on` or a `light_pattern`) with another power
  card still to come now stays lit for about 1.5 seconds, with "Signal sent âœ“" on the card, before
  the station switches off for the next one (it used to switch off at once). New
  `light_pattern` with `pattern: free`: the card says "Make your own signal", the child switches
  any lights and presses **Send signal** (at least one on) to finish it; the tutor sees the sent
  pattern ("Sent signal: left + right"). Fixes the first of two `light_pattern` cards vanishing
  before the child saw it finished. See `activities/station.md`.
  - Affects: station Â· Existing lessons: no changes needed (fixed `pattern` objects work as before,
    now with the hold) Â· Resolves: none

- **Nine activity live badges.** Rule-backed badges for the activity tasks, suggested to the tutor
  during a live session: ðŸ”­ Prediction Pro (first right first time on a `Quiz: What Do You Expect
  the Code to Do` task), ðŸ—ï¸ Station Builder (first to pass a Space station task), ðŸ’¯ Perfect Round
  (a Classifier live round, Next Word or Real or AI round with every core try right), ðŸ§ Real
  Spotter (first to finish a Real or AI round all right on the first attempt), ðŸŽ­ AI Fooler
  (a Classifier miss the student then taught), ðŸ”¤ Keyboard Ace (a typing-mode round at 100%
  accuracy; speed is never counted), ðŸ‹ï¸ AI Trainer (first Classifier pad ready), ðŸ“œ Storyteller (Next
  Word: own writing and a generated passage) and ðŸ–±ï¸ Steady Hand (a Mouse round with no misses).
  ðŸ”­, ðŸ—ï¸, ðŸ§, ðŸ”¤ and ðŸ–±ï¸ are auto-awardable. Activity tasks are found by activity, so no `taskActivity`
  tag is needed; `badgeHints.suggest` / `suppress` work on all nine. New activity state they read:
  Classifier `readyAt` and `taught`, Next Word `generated`, Mouse `misses` (old saves read as 0 /
  absent). See [badges.md â†’ Activity badges](badges.md#activity-badges).
  - Affects: classifier, next_word, real_or_ai, keyboard, mouse, station, quiz_multiple_choice Â· Existing lessons: no changes needed Â· Resolves: none

- **Poll: `multiple: true` for "pick all that apply".** A `quizType: poll` task can set
  `multiple: true` (boolean, default false). Students tick any number of options (none to all) and
  can untick; the class split shows how many students picked each option ("7 of 12 picked this"),
  so the bars can add up to more than 100%. `optionDistribution` counts a student once for every
  option they ticked. Stored answer and attempt `submission` is a JSON array string of the sorted
  ids (`["a","c"]`; `""` for none). Single-choice polls are unchanged. See
  [quiz-tasks.md â†’ Poll](quiz-tasks.md#poll).
- Affects: quiz_poll Â· Existing lessons: no changes needed Â· Resolves: none

- **Tutor timing run.** In the admin preview a tutor can press **Start timing run**, walk the
  lesson, and **Finish** to save per-task seconds to `lessons/{lessonId}/timingRuns`. Read them
  with `node cli/cli.mjs lessons timing <lessonId> [--latest] [--yaml]`. No lesson fields change.
  See `docs/authoring/timing-runs.md`.
  - Affects: cli, admin preview Â· Existing lessons: no changes needed Â· Resolves: none

- **Classifier: pre-loaded `examples`.** A Classifier task can now carry `examples: [{ label, grid | strokes }]`
  (same format as `testItems`, not sealed). The pad starts with these learned, so it guesses before the
  student draws. They count towards `minExamplesPerClass`, cannot be removed by the student (who adds
  their own on top), are never part of the `held_out` test, are not saved in student state, and show to
  the tutor as "given + own". The Builder has a Pre-loaded examples section. See
  [activities/classifier.md](activities/classifier.md#pre-loaded-examples).
  - Affects: classifier Â· Existing lessons: no changes needed Â· Resolves: none

- **Image Lab: pictures on the Stage (Make It Real, LG-P9 Â§2).** The `stage` module has six new
  calls that draw nothing and give back values: `rgb(r, g, b)` (a `'#rrggbb'` colour; numbers are
  rounded and kept within 0â€“255), `red(c)`, `green(c)`, `blue(c)` (0â€“255, for any Stage colour),
  `load_image(name, size=32)` (a picture from the 27-picture image library as one long list of
  `'#rrggbb'`, row by row; `size` 8, 16, 32 or 64) and `snapshot(size=32)` (the drawing so far as
  the same kind of list; text and emoji left out). Draw either with `grid(pixels, width=32)`.
  `(r, g, b)` tuples now work wherever a drawing call takes a colour. Pixel art and the green
  screen (`astronaut_green` on `"lime"`) give their pixels as colour names (`"orange"`), so Level
  1 swaps read `fox[i] == "orange"`; photos give hex codes and need number comparisons. The student's Stage has a **Save my picture** PNG button. `grid()`'s "one
  long list" message suggests the picture's own width (`width=32`). Numbers in `rgb(â€¦)` scrub
  0â€“255. No new checks: use `stage_matches_target` (targets can call `load_image()`),
  `stage_pixel` with `index`, and list variable checks. See
  [stage.md â†’ Image Lab](stage.md#10-image-lab-pictures-are-lists).
- Affects: python Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-22-image-lab-the-picture-model-on-the-stage-load-image-colour-h.md

- **Beat Maker: the `beats` Python module (Make It Real Â§1).** `from beats import *` gives
  `play(kick, snare, hat, clap, tempo=100)` and `stop()`. A pattern is a string, one character per
  step: `x` a hit, `.` a rest, `X` a louder hit; a list of strings is joined into one pattern.
  Patterns can also be given by name (`play(hat="x.x.", clap="..x.")`, or `play(**beat)` with a
  dict). `tempo` is 40-240 (default 100); a step is a sixteenth note. A shorter pattern repeats
  until the longest ends; several `play()` calls in one run play one after another as parts. The
  Stage shows a step-sequencer grid (lit squares, a playhead, step numbers from 0) and the beat
  plays once the program finishes, 4 times through, then stops. Students get Play/Stop, mute and a
  capped volume (remembered per device) and **Save my beat** (a WAV); Export work adds the WAV
  too. The tutor sees the grid on the card and in the modal (with a Play button); nothing plays on
  the tutor's screen by itself. No new task fields or checks: use `variable_equals` and `code`
  checks on the patterns, which work with the sound off. Guide: [beats.md](beats.md).
- Affects: python Â· Existing lessons: no changes needed Â·
  Resolves: authoring-requests/2026-10-22-beat-maker-a-beats-library-and-step-sequencer-view-on-the-st.md

- **Real charts on the Stage with matplotlib (LG-P9 "Make it real" Â§8).** A Python program that
  imports matplotlib (`import matplotlib.pyplot as plt`) gets the real library, loaded the first
  time only ("Loading chartsâ€¦ (first time only)"), and `plt.show()` puts the chart on the Stage,
  fitted to the square; no `import stage` needed. A chart drawn but never shown is shown when the
  program ends; with several `show()`s the last one stays; Stage calls after `show()` draw on top.
  The tutor's card, modal, Go Live and Export work show the same chart. Stage checks don't look
  inside a chart: check chart tasks with `code` and `variable` checks. Subset, example and limits:
  [stage.md â†’ Charts](stage.md#11-charts-matplotlib).
- Affects: python Â· Existing lessons: no changes needed Â· Resolves: none

- **Scratch blocks keyed by a later sprite load when the first sprite has none (Hub #256).**
  `starterBlocks`, `completeBlocks` and `codeStages[].blocks` keyed only by later sprites (for
  example fixed props with no blocks listed first, the scripted sprite after them) used to load as
  the first sprite's blocks, so the classroom showed no starter and `lessons test-checks` failed
  every stage. A blocks value now counts as keyed by sprite when any author sprite's id,
  `__stage__` or `__meta__` is a key; a bare workspace state still belongs to the first sprite.
- Affects: scratch, cli Â· Existing lessons: no changes needed; the lone when-green-flag block on
  the first fixed sprite (the #256 workaround) can be removed Â· Resolves: none

## 2026-10-23

- **Station worlds: the zoo and the toy shop (Hub #195, Mouse and Keyboard).** A station task takes
  a new `world` field: `station` (the default, so existing tasks are unchanged), `zoo` (Lesson 3's
  drag: four enclosures, nine animals, twelve spots that each take only their enclosure's kind) or
  `toyshop` (Lesson 4's scroll: eight toys in catalogue order, the rainbow castle last). `lesson` may
  be left out in the zoo (3) and the toy shop (4). New goal `sort` (zoo only; optional `target` is an
  enclosure kind: `ice`, `grass`, `jungle`, `water`): done when every animal in the tray sits in an
  enclosure that takes it. A drop in the wrong enclosure blinks and goes back. `mistakes` also works
  in the zoo (the keeper puts an animal in a wrong enclosure). `target`, `card`, `order` and
  `catalogue` take the world's own animal and toy ids, and a goal, target or part from another
  world is an error (`... isn't in the zoo world.`). Each world's build is saved separately (the
  carried save is now `{ v: 2, worlds }`; old saves still load as the station). See
  [activities/station.md](activities/station.md#worlds).
- Affects: station Â· Existing lessons: no changes needed (a task with no `world` is a station task) Â·
  Resolves: authoring-requests/2026-10-22-station-activity-one-saved-space-station-each-child-builds-w.md

- **Show it shows builds unmarked, and one at a time (Lesson Gen #190 review).** Shown builds
  carry no hints, ticks, "Correct", check results or pass/fail colours. The tutor can switch
  between "Side by side" and "One at a time" (one build full width, â† â†’ arrows), and every screen
  follows. An activity definition can set `showIt: 'single'` so its builds open one at a time
  (use it for a big view such as a space station); the default is `'side'`. An activity with its
  own hint or verdict line should check `usePresentation()` (src/activities/ui/presentation.js).
- Affects: all activities, python, turtle, html, scratch Â· Existing lessons: no changes needed Â·
  Resolves: authoring-requests/2026-10-23-show-it-the-tutor-puts-2-3-students-builds-on-the-big-screen.md

- **Show it: the tutor puts up to three students' builds side by side (platform request R103,
  handoff #173).** Nothing to author: it works on any task with student work (every activity,
  and code tasks: Python with its Stage and output, Turtle, HTML, Scratch). Lesson guides can
  rely on a "Show it" step: the tutor opens the class â‹¯ menu > ðŸ“º Show it, ticks up to 3 student
  cards, and presses Show it; the presentation window and every student screen show the builds
  as Build 1 / 2 / 3, names hidden, until the tutor presses Stop showing (or moves to another
  task). It shows each build as the student's record stands: an activity's answer as it is
  saved, a code task's code and output as of the student's last Run.
- Affects: all activities, python, turtle, html, scratch Â· Existing lessons: no changes needed Â·
  Resolves: authoring-requests/2026-10-23-show-it-the-tutor-puts-2-3-students-builds-on-the-big-screen.md

- **Space station: build jobs (handoff #101, Lesson Gen review #181).** New fields on station goals
  for the course's "Build jobs": `order: [...]` (do these in this order: `power_on` sections,
  `open_crate` crates, `place_part` parts; a wrong next step just blinks), `match: <colour>` on
  `pick_colour` (the card shows the colour; only that swatch counts), `card: <part>` on
  `order_part` / `place_part` ("find the one in the picture"), `onlyNoted: true` on `open_crate`
  (leave the decoys), and `count: n` on `place_part` (Lesson 3, with a `target`), `open_crate` and
  `undo` ("exactly that many"). New task fields for Lesson 2: `crates: [{ id, sticker }]` (up to
  five crates, `crate-4` holds `crew-robot-3`, `crate-5` is empty) and `note: [stickers]` (the
  delivery note); stickers are `<colour>-<shape>`, like `red-star`. **Behaviour change:**
  `coreItems` on a station task now means the FIRST this many goals are required (not any this
  many); put the required goals first. A sort job ("fuel to the tank") is not built. Details and a
  complete example lesson: [activities/station.md](activities/station.md).
- Affects: station Â· Existing lessons: station tasks with `coreItems` must list their required
  goals first Â· Resolves: none

- **Space station: more Lesson 1 jobs, the robot's drops and a closer tray (Lesson Gen review #190).**
  Lesson 1: a task may now have more than one `power_on` goal with an `order` (a second start-up
  card in a new order) and more than one `pick_colour` goal with `match` on the same target (a second
  Mission Control colour); they run one after another (a goal counts once the earlier ones of its
  kind are done) and the station switches off between power goals. Power buttons now switch off on a
  second click (Lesson 1). New goal `light_pattern` with `pattern: { left: on, core: off, right: on }`
  (done when the power buttons match the card). Lesson 3: new task field `mistakes: [{ part, spot }]`
  (1 to 4 parts already on the station, "the clumsy robot's drops") and new goal `undo_mistakes`
  (done when every one is taken back with Ctrl+Z / Cmd+Z); the drops are never saved as the child's
  station. On Lessons 3 and 4 the Parts tray now sits directly under the station picture. A child
  carried past Lesson 1 always has a fully powered station. Lessons authored before keep working;
  see [activities/station.md](activities/station.md).
- Affects: station Â· Existing lessons: no changes needed Â· Resolves: none

- **New activity: Space station (Phase 1, Mouse and Keyboard Lessons 1-4).** `type: station` with
  `lesson` (1 to 4), `items` of `{ id, goal, target?, prompt? }`, optional `catalogue` and
  `coreItems`. Goals: `power_on`, `pick_colour`, `select`, `open_crate`, `choose_captain`,
  `place_part`, `undo`, `order_part`. Each goal needs a particular method (a double-click opens a
  crate; Ctrl+Z or Cmd+Z undoes; a drag or click-to-pick-up-and-drop places a part) and the tutor
  sees which was used. Each child has one station that is carried between lessons; a missed
  lesson's parts are added in default places. Mouse or trackpad only. Drawn with Lesson Gen's
  station art: three power sections (`left`, `core`, `right`), crew `crew-robot-1`, `crew-robot-2`,
  `crew-plant`, and a Lesson 4 catalogue of eight parts ending in `rainbow-ring`. Details:
  [activities/station.md](activities/station.md).
- Affects: station Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-22-station-activity-one-saved-space-station-each-child-builds-w.md

- **The three AI activities are redesigned fun-first (handoff #99).** Each is one round, marked
  as you go, with no Check button.
  - **Classifier:** the student teaches each thing (`classes`, which may start with an emoji, such
    as `"ðŸ± cat"`) `minExamplesPerClass` drawings (default now **3**, was 8); there is no Train
    step. It then guesses live as they draw. `testSet` is optional and defaults to the new `live`
    round: "Draw a ðŸŸ, will it get it?" (students may draw anything to fool it), then one tap on
    "What did you draw?". It passes after `liveTestSize` **tries**, right or wrong (default 5); the
    score is how many the AI got right, and a miss offers **Teach it this one**. New `panels` (`grid`, `sure`, `fool`; default `[fool]`)
    choose the extra parts. `held_out` tasks now need an explicit `minExamplesPerClass` of 4 or
    more. The bias view is not built.
  - **Next Word:** students write their own sentences and press a big **Next word** button; the
    round is `guesses` taps of "Guess what it says next" (default 5), marked right when the student
    picks (one of) the likeliest next words. Full stops, `!` and `?` now end a sentence. New `panels` (`stats`,
    `silly`, `voices`; default `[stats]`); `texts` (now optional, each with an optional `emoji`)
    become voices. `items`, `allowPaste` and `showTemperature` are ignored.
  - **Real or AI:** one tap per pair, an instant reveal with the tell as a note, a right count that
    never resets, and `coreItems` (core then bonus pairs). The second "which tell?" question is gone:
    `tells` is ignored, and each pair's `tell`, `reliable` and `reveal` are optional.
- Passing these three rounds means "finished", so the banner says **Round done!**, not
  **Correct!** (a new optional `passMessage` on activity definitions).
- Affects: classifier, next_word, real_or_ai Â· Existing lessons: none use these yet; drafts should
  drop `items` / `allowPaste` / `showTemperature` (Next Word) and `tells` (Real or AI), and set
  `minExamplesPerClass` on `held_out` Classifier tasks Â· Resolves: none

- **Solo study is no longer logged.** Ryan chose not to log Solo Challenge activity (handoff #130),
  so students no longer write `soloLog` and its database rule is gone. The rule was never deployed,
  so nothing was ever stored. `lessons solo-log <id>` and the Admin **Solo & side-quests** tab still
  run, but the solo log is always empty (the side-quest list is unchanged). Don't rely on the solo
  log to see who did a Solo Challenge.
- Affects: cli, solo Â· Existing lessons: no changes needed Â· Resolves: none

## 2026-10-22

- **An activity task is one round: marked as you go, with core and bonus reps.** Keyboard, Binary
  and Mouse no longer have **Check my work**: an item ticks the moment it is right, and the task
  passes when the core is done. The in-task Previous / numbered dots / Next bar is gone from
  Keyboard, Binary, Next Word and Real or AI; students see a progress strip ("3 of 5 done") and
  items move on by themselves after a short tick (Real or AI keeps **Next pair â†’** so the reveal
  can be read; Next Word keeps its **Check my work**). New optional task field `coreItems` (a whole
  number from 1 to the number of `items`; default all) on keyboard, binary and mouse: the task
  passes when that many items are done, the rest are bonus reps ("Done! â­ Bonus round"), and a
  finish card ("You did it! N done") has **Play again**, which clears the items on the device and
  never un-passes the task or logs a fail. `coreItems` outside 1 to the item count is a
  validation error; on keyboard `falling_words` it is ignored with a warning. Writing rule: an
  activity task is one round, a single goal of 3-8 reps that moves on by itself, with no in-task
  navigation; if you want the class to look at one answer together, make it its own task. See
  [binary.md](activities/binary.md), [keyboard.md](activities/keyboard.md),
  [mouse.md](activities/mouse.md).
- Affects: keyboard, binary, mouse, next_word, real_or_ai (activities) Â· Existing lessons: no
  changes needed (no `coreItems` means every item is the goal, as before; `on_submit` Check is
  replaced by marking as you go); optionally set `coreItems` on long item lists and move any "look
  at one answer together" item into its own task Â· Resolves: HSC Hub handoff #97

- **Session reports keep the final code of tasks with no check.** Each student's task gains
  `finalRun: { code, unchecked?, truncated?, at }`, the code of their last Run in the session.
  It's flagged `unchecked` on a task with no check, and also appears when they ran new code after
  passing. It is never an attempt or a pass, and is capped at 20,000 characters. Only sessions run
  after this ships have it. See [session-reports.md](session-reports.md).
- Affects: session reports (python, turtle and other run-based modules) Â· Existing lessons: no
  changes needed Â· Resolves: HSC Hub handoff #89 item 4

- **Predict tags sit above the code by default.** Every Python predict task now shows its tags
  above the code until the first Run, without `showVariables.placement: above`. Ryan, 2026-10-22:
  "all of them instead of opt in". `placement: side` keeps the old place. See
  [python.md](python.md) (`placement`).
- Affects: python (showVariables predict) Â· Existing lessons: no changes needed; drop
  `placement: above` when next editing a task (it is now the default), and set `placement: side`
  only where a task needs the tags in the panel Â· Resolves: HSC Hub handoff #89 item 2

- **Read session reports from the CLI.** `lessons reports list <lessonId> [--since <ISO date>]`
  lists a lesson's session reports, newest first (startedAt, endedAt, studentCount, sessionId), and
  `lessons reports get <lessonId> <startedAt> --yaml` prints one report as the same anonymised YAML
  End Session exports. Read-only. See [session-reports.md](session-reports.md).
- Affects: cli, session reports Â· Existing lessons: no changes needed Â·
  Resolves: authoring-requests/2026-10-21-cli-list-and-download-a-lesson-s-session-reports.md
- **New activity: Real or AI** (`type: real_or_ai`). Each item is a pair, two pictures or two
  texts side by side (stacked on phones and narrow tablets). The student picks the AI one, picks
  the clue ("tell") from the task's `tells` list, and presses Reveal; the reveal says whether
  the pick was right, whether the clue matches `tell`, whether that clue is `reliable`, and shows
  `reveal`. A running score stays on screen; the task finishes itself on the last Reveal.
  Task fields: `tells`, `items[]` with `id`, `kind` (`image` | `text`), `a`, `b`, `altA`, `altB`,
  `answer` (`a` | `b`), `tell`, `reliable`, `reveal`. Picture paths work like Scratch costumes
  (full URL, `/` path or relative to `assetsPath`). The tutor sees each pick and clue live,
  before Reveal. `itemProgress` is pairs picked right; the task summary adds `itemResults[]`. See
  [real_or_ai.md](activities/real_or_ai.md).
- Affects: real_or_ai Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-21-real-or-ai-activity-ai-level-1.md
- **New activity: `next_word` (Next Word predictor, AI Level 1).** The student picks one of the
  task's `texts` (or pastes their own when `allowPaste: true`, capped at 1200 characters); a
  word-pair (bigram) model is built from it live in the browser (no API, no network). They type
  or choose a word to see probability bars ("net: 3 of 7 times"), answer `items` by predicting
  the next word after `prompt` and pressing Reveal, and use Generate with an optional
  temperature slider (`showTemperature: true`) as unmarked free play. Words are lower-cased with
  punctuation stripped from both ends. Each item is marked against the model built from the text
  the **student chose**: any word tied for most likely is right; `answer` is validated against
  the **first** text and is not used on other or pasted texts. Item progress goes to the tutor
  card and session report; the tutor sees the chosen text, typed word, predictions (revealed or
  not) and the generated text. New fields: `texts[].title`, `texts[].body`, `allowPaste`,
  `showTemperature`, `items[].id|prompt|answer`. See
  [activities/next_word.md](activities/next_word.md).
- Affects: next_word (new activity) Â· Existing lessons: no changes needed Â·
  Resolves: authoring-requests/2026-10-21-next-word-predictor-activity-ai-level-1.md
- **New activity: `classifier` (Train a Classifier, AI Level 1).** Students draw examples of each
  class, press Train (instant, in-house k-nearest-neighbours, k = 3, on 16 x 16 greyscale grids),
  then test the model on drawings it has not seen and read the accuracy ("7 of 9 right, 78%") and
  a confusion table in words. Write `type: classifier` with `mode: drawing`, `testSet` (`held_out`:
  every 4th drawing the student makes is kept back; `teacher`: your `testItems`, each a `label` plus
  `strokes` (flat `x, y` lists, 0 to 1) or a 16 x 16 `grid`; `live`: the student draws new test
  drawings, `liveTestSize`), optional `classes` (2 to 6; leave out and students name their own),
  `minExamplesPerClass` (default 6; at least 4 with `held_out`) and `targetAccuracy` (default 0.8).
  The task passes when the trained model reaches the target on the test and every class has enough
  drawings. `mode: sound` is rejected as "not built yet"; there is no webcam mode. Drawings never
  leave the student's device: only counts per class, trained, and the test result are synced,
  and the report gets `classifierResults` (average accuracy and summed confusion counts).
  `testItems` is sealed. New activity-contract hook for other authors of activities:
  `serializeShared`. See [activities/classifier.md](activities/classifier.md).
- Affects: classifier (new), activities host (`serializeShared`), session reports Â· Existing
  lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-21-train-a-classifier-activity-ai-level-1.md

- **Scrub releases that miss are no longer failed attempts.** When a student lets go of a live
  scrub and `scrub.checkOnRelease` runs the checks, a release that does not pass is not counted
  as an attempt, a retry or a failure anywhere: not in the report (`attempts`, `avgAttempts`,
  `commonFailures`, `finalResult`, badge metrics), the tutor's "Failed N times in a row", or the
  student's hint escalation and solo log. A release that passes is still the pass. New per-task
  report field `scrubChecks` (and a task-summary total) counts the missed releases, and they stay
  in `distinctAttempts` marked `source: scrub`. See [session-reports.md](session-reports.md),
  which also gains "Reading predict and scrub data (for pipeline-ui)".
- Affects: session reports, python, turtle and html tasks with `scrub` Â· Existing lessons: no
  changes needed Â· Resolves: HSC Hub handoff #92 items 1 and 5
- **`mustSee: true` stops the class skipping a task by accident.** Add it to any task the tutor
  shouldn't skip (for example the task where students run code to see an error on purpose). In a
  live session, moving the class forward past a `mustSee` task it hasn't been on yet (Next twice,
  or jumping from the task list) asks "Skip â€œâ€¦â€?" with **Go to it** and **Skip anyway**; being on
  the task once clears the warning. The Builder has a "Must see (warn before the class skips it)"
  box. It must be `true` or `false`. See [lesson-schema.md](lesson-schema.md) (`mustSee`).
- Affects: all task types (live sessions) Â· Existing lessons: no changes needed; add `mustSee:
  true` to tasks tutors skipped in the pilots Â· Resolves: HSC Hub handoff #92 item 3

- **Stage hints wait until the code runs.** When a Python Run ends in an error, the hint of a
  stage check (`stage_matches_target`, `stage_pixel`, `stage_shape_count`, `stage_colour_used`,
  `stage_text_shown`), as a completion check or a feedback check, is no longer shown; the
  student and the tutor's card see the error help instead. Once the code runs without an error,
  hints work as before. Turtle's drawing checks are unchanged. See [python.md](python.md#stage-checks).
- Affects: python (Stage checks) Â· Existing lessons: no changes needed Â· Resolves: HSC Hub
  handoff #92 item 4
- **Stage emoji draw in Noto Color Emoji on every device.** `stamp()`, emoji inside `text()`,
  `stageTarget` ghosts and lesson screenshots now use the same emoji font (Noto Color Emoji), so a
  target picture or screenshot shows the emoji students see, whatever their device. Letters in
  `text()` keep the system font. Nothing changes in checks: emoji are still compared by what they
  are and where. See [python.md â†’ Stage](python.md#stage-drawing-beside-the-console).
- Affects: python (Stage) Â· Existing lessons: no changes needed (screenshots taken before today
  show the device's emoji; retake any where it matters) Â·
  Resolves: authoring-requests/2026-10-21-stage-draw-emoji-with-noto-color-emoji-in-text-and-stamp.md

## 2026-10-21

- **Share links for every student at End Session.** Ending a live session now makes one
  name-hidden, read-only link per student with code work, for their last task with work (the
  Export work share: 30 days, revocable). The report lists them under "Share links for parents"
  (Copy, Copy all, Revoke). New report fields: `students[].studentKey` (stable anonymous key) and
  `shareLinks[]`. New CLI: `sessions share-links [lessonId] [--session <id>] [--since <date>]`.
  See [session-reports.md](session-reports.md#share-links). Nothing is sent anywhere.
- Affects: cli, session reports, all code modules Â· Existing lessons: no changes needed Â·
  Resolves: authoring-requests/2026-10-18-share-links-built-for-every-student-at-the-end-of-each-sessi.md

## 2026-10-20

- **Predict tags above the code** (`showVariables.placement: above`, off by default). On a
  Python predict task, the empty tags sit above the editor until the student's first Run, then
  go back to their usual place with the ticks and crosses. On a tablet or small screen there's no
  Tags tab until then, so the tags stay in view. On every predict task (Python and Turtle), each
  empty tag the student can still fill now has a purple border and a slow glow (a still ring
  with reduced motion). The words "Fill in your predictions first" beside a locked Run are now a
  button that puts the cursor in the first empty tag, switching to the Tags tab if needed.
  Builder: "Show the predictions above the code until the first Run". See
  [python.md](python.md#name-tag-panel-showvariables).
- Affects: python (placement), python + turtle (glow, lock button) Â· Existing lessons: no
  changes needed; add `placement: above` to the first predict tasks of a lesson Â· Resolves:
  authoring-requests/2026-10-20-predict-mode-show-the-predict-tags-above-the-code-until-pred.md

- **Scrub and `#@lock-values` open only after the pass** (`scrub.afterPass: true`, off by
  default). Until the task's first pass, there are no scrub boxes or True / False flips, and a
  `#@lock-values` line is fully locked, so students do the step instead of scrubbing and no
  `source: scrub` attempts happen first. On the first pass (checks or the tutor's pass) the
  boxes and editable values appear with "âœ¨ Now make it yours: change the values in the dashed
  boxes." above the editor, and stay open on that device after a reload or Reset Code. A task
  with `#@lock-values` and no `scrub` uses `scrub: { afterPass: true }` (which also turns
  scrubbing on). See [python.md](python.md#live-scrubbing-scrub).
- Affects: python, turtle, html Â· Existing lessons: no changes needed; add `afterPass: true` to
  `scrub` on a Project's build steps Â· Resolves:
  authoring-requests/2026-10-20-scrub-and-editable-locked-values-open-only-after-the-task-is.md

- **Click a True or False to flip it** (`scrub.booleans`, on by default; P6-31). On a task with
  `scrub`, every `True` and `False` in code gets the dashed "you can change this" box; one click
  or tap (or Alt+Enter) flips it and redraws the Stage like a drag, and `checkOnRelease` runs
  the checks once. It works on `#@lock-values` lines. Strings, comments and names like `is_true`
  are left alone. A flip counts as an attempt with `source: scrub` and adds to `scrubs` (and the
  new `scrubBooleans`) in the session report. `booleans: false` turns it off. Every existing
  `scrub` task now boxes its `True` / `False` too. See
  [python.md](python.md#live-scrubbing-scrub).
- Affects: python, turtle Â· Existing lessons: no changes needed (L1 L10 task 15 can now say
  "click True") Â· Resolves: authoring-requests/2026-10-20-p6-31-click-a-true-or-false-to-flip-it-boolean-scrub.md

- **The Stage shows the drawing while `input()` waits** (P6-32). When a Stage program stops to
  ask a question, the Stage (and the tutor's view) shows everything drawn so far, at every
  `input()` in the run; the finished run's picture replaces it, and checks read the final
  picture as before. Two-question stories (draw a scene, then ask the next question) now show
  each scene in turn. Not in Slow-mo (it replays), and not the Turtle drawing. See
  [python.md](python.md#stage-drawing-beside-the-console).
- Affects: python Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-20-p6-32-stage-shows-drawing-while-input-waits.md

## 2026-10-17

### Lesson screenshots by CLI (`lessons screenshot`)

- **New command:** `node cli/cli.mjs lessons screenshot <lessonId> --task <id>` saves a PNG of a
  task as a student sees it, for lesson images: optional code (`--code`, `--code-stage complete`),
  Run with `input()` answers, a crop (`workspace`, `instructions`, `editor`, `output`,
  `console`, `stage`) and desktop or tablet size. Student views need no session and work on
  Drafts; nothing is written to Firebase.
- **Session views** (`tutor`, `tutor-grid`, `student-modal`, `shared-work`, `student-live`) run on
  a throwaway Draft copy with the test tutor and made-up `Test â€¦` students, deleted afterwards.
- `--spec shots.json` takes many shots in one run (what Attach assets calls). A shot that can't
  find its panel fails with the task named and writes no file. See
  [lesson-screenshot-cli.md](lesson-screenshot-cli.md).
- **Fixed (request #76):** the Shared work gallery and its toast showed blank sharer names and
  title, and **Open** showed the task's starter instead of the classmate's work. The shared-work
  viewer no longer shows the "Live + Solo" preview banner.
- Affects: cli, python, turtle, html, scratch Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-17-lesson-screenshot-command-cli-png-of-a-task-s-editor-output-.md,
  authoring-requests/2026-10-17-shared-work-list-shows-blank-names-and-opens-the-starter-code.md

### One after-class feedback step (session report feedback and lesson feedback merged)

- The tutor reaches **one feedback step after every way of ending a session**: rating 1-5,
  "What worked well", "What didn't work", and optional per-task notes. **End & Go to Home** now
  shows the step (with Skip) too, and past reports gain **Add feedback / Edit feedback**, so
  `teacherFeedback` can be added after the fact.
- `teacherFeedback` is unchanged: `{ rating, whatWorkedWell, whatDidntWork, submittedAt }` on
  that run's report. `taskSummary[].teacherRating` and the during-lesson task rating panel are
  unchanged.
- Per-task notes go to `lessons/{lessonId}/feedback` (the feedback CLI store) with a new
  `reportId` field linking to the run's report. `feedback lesson` / `feedback all` now print
  `reportId` (null for older items). The in-lesson Feedback button was removed from the live
  tutor header. See [session-reports.md](session-reports.md#teacher-feedback) and
  [feedback-cli.md](feedback-cli.md).
- Affects: all Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-17-merge-the-session-report-feedback-and-lesson-feedback-into-o-2.md

### Solo study log: who did a Solo Challenge, and the side-quests per session

Tutors can now see who did a Solo Challenge (or any lesson opened solo) and who opened
side-quests, per lesson. No lesson fields change.

- **Admin â–¸ Solo & side-quests** lists, per class and lesson, each solo student's started /
  finished times, tasks passed and first-attempt passes, and each side-quest opened in an ended
  session (when, runs, âœ“ self-reported). **Download (no names)** gives the anonymised JSON.
- **CLI:** `lessons solo-log <lessonId>` prints the lesson's solo log anonymised ("Student N", no
  names or ids): `{ lessonId, lessonTitle, students: [{ studentLabel, startedAt, lastAt,
  finishedAt, taskCount, tasksPassed, firstAttemptPasses, tasks[] }] }`. Fields are in
  [session-reports.md](session-reports.md#solo-study-log). Side-quests per session are already in
  each session report's `sideQuests[]`.
- The live "on side-quest" line on the student card is now written before the live-work mirror and
  ranks above topic / sandbox lines, so it leads the card's "Now:" line.
- Affects: cli, python, turtle, html Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-17-tutor-view-of-solo-challenge-and-side-quest-completion-who-d.md

## 2026-10-16

### Edit zones: one-line slots, and lines that stay first or last (P6-30)

- **`#@lock-last`** / **`#@lock-first`** lock the next line like `#@lock`, and nothing can be added
  after / before it: typing or a paste on that side goes to the other side of the line instead,
  with "This line stays last. Add your code above it." Use `#@lock-last` on the line that uses the
  student's work (`draw(robot)`, `grid(pixels)`). One of each per task.
- **`#@slot`** marks the next line (blank lines too) as a place the student types exactly one
  line: dashed outline, "Write one line here" tag; Enter and multi-line pastes don't add lines.
  `#@slot 2` (up to 5) allows a small block.
- **`puzzle.noNewLines: true`**: students can't add a line anywhere; they edit the editable lines
  and fill the slots. `puzzle: { onlyEdit: [4], noNewLines: true }` is "change one line, add
  nothing".
- Python and Turtle tasks, side-quest starters included. See
  [python.md](python.md#edit-zones-one-line-slots-and-lines-that-stay-first-or-last-slot-lock-first-lock-last-puzzlenonewlines).
- Affects: python, turtle Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-16-p6-30-edit-zones-one-line-slots-and-fenced-locks.md

### Run counts: predict how many times a line runs (p6-26)

New task field `runCounts` (Python and Turtle; not under `showVariables`, works with or without
the name-tag panel) and a new marker, `#@count`, on the line above the line to count (up to 3 a
task; stripped like `#@peek`, and it follows its line when code moves):

```yaml
runCounts: predict              # predict | show
codeStages:
  - role: starter
    code: |
      for i in range(3):
          #@count
          print("Hip")
      #@count
      print("Hooray")
check:
  - type: runs_predicted        # new: every marked line's prediction was right (lines optional)
  - type: line_run_count        # new: line (default: the #@count line), operator, value
    operator: equals            # equals | min | max
    value: 3
```

- `predict`: a "How many times will this run?" number box at the end of each marked line; Run waits
  until every box is filled (predict mode's lock and words; `showVariables.lockRun: false` turns it
  off). After Run: "ran 3 times âœ“" / "ran 1 time âœ— Â· you said 3" / "ran 0 times". `show`: "ran 3
  times" after each Run.
- A Turtle `stamp()` or drawing line counts its runs. Mark the line inside a loop, not the `for`
  line (that counts every check of the loop).
- `line` / `lines` in the checks are starter line numbers as the student sees them (marker lines
  removed). `line_run_count` counts its line even without `runCounts`.
- Tutor chip, StudentModal and Go Live show the boxes and counts; the session report adds
  `runCountPredictions` per student and `runCountFirstByLine` (with `offByOne`) per task.
- New validation messages: [validation-errors.md](validation-errors.md#run-counts-runcounts-count).
- See [python.md](python.md#run-counts-runcounts-count) and [turtle.md](turtle.md#run-counts-runcounts-count).

- Affects: python, turtle Â· Existing lessons: no changes needed (the multiple-choice "how many
  times?" questions can become `#@count` lines with `runCounts: predict`) Â·
  Resolves: authoring-requests/2026-10-16-p6-26-predict-how-many-times-a-line-runs.md

### Predict mode: answer boxes that fit the value, and predicting the type (p6-27)

A `showVariables.predict` entry can now say what answer its tag takes, and a new `predictType`
list asks for the **type** of a value instead of the value:

```yaml
showVariables:
  mode: predict
  predict:
    - name: door_open
      answer: boolean          # True / False buttons
    - name: coins
      answer: number           # number field, numeric keypad on tablets
    - name: greeting
      answer: text             # text box between quote marks
    - name: colour
      choices: [red, blue]     # one button per choice
    - lives                    # a plain name: today's free text box, unchanged
  predictType: [typed, age]    # pick text / number / true/false / list
check:
  - type: variables_predicted
  - type: types_predicted      # new: every predictType was right (names optional)
```

- `variables_predicted` judges typed and picked answers by the same forgiving rules as before.
- `predictType` entries may be `{ name, choices: [text, number] }` to limit the type labels.
- Run's lock (`lockRun`) waits for type picks too. The tutor's ðŸ·ï¸ chip counts them; the session
  report's `predictions` lists them after the values, marked `kind: 'type'`.
- New validation messages: [validation-errors.md](validation-errors.md#name-tag-panel-showvariables).
  The "no predict list" error now reads "no predict or predictType list".
- The Builder's "Students predict" box keeps an entry's `answer` / `choices` when you edit the
  names, and has a "Students predict the type of" box; answer kinds are YAML-only for now.
- See [python.md](python.md#name-tag-panel-showvariables) (Answer boxes, `types_predicted`).

- Affects: python, turtle Â· Existing lessons: no changes needed (plain names work as before; give
  true/false and number tags an `answer` for better boxes) Â·
  Resolves: authoring-requests/2026-10-16-p6-27-predict-mode-typed-answers-and-predicting-the-type.md

### Slow-mo plays through the Run button (`slowMo.separateButton`)

On a Python or Turtle task with `slowMo.enabled`, **Run now plays the program in slow-mo**. The
button reads **â–¶ Run (slow-mo)**, and there is no separate ðŸ¢ Slow-mo button. Once a run is
playing or paused, Pause (Play while paused), Step, Step back and Restart show above the code, with
a new **â­ Finish** that jumps to the end of the run. The output and check result are as for a
normal Run, and checks still run once. The speed slider stays and starts at `slowMo.speed`. The run
shortcut, a Code Arrange board's Run and the tutor's remote Run do the same. The predict-mode Run
lock still applies, and in Go Live the presenter's Run plays slow-mo on every screen.

`slowMo.separateButton: true` keeps the old layout: Run runs normally beside a ðŸ¢ Slow-mo button
(say for a Solo Challenge that wants plain runs plus optional slow-mo). It is validated as true or
false, and the Builder's Slow-mo field has a "Keep a separate ðŸ¢ Slow-mo button" box. See
[python.md](python.md#slow-mo-slowmo).

- Affects: python, turtle, code_arrange Â· Existing lessons: no changes needed (slow-mo tasks now
  play through Run; add `separateButton: true` to keep a plain Run) Â· Resolves:
  authoring-requests/2026-10-16-p6-28-slow-mo-through-the-run-button.md

### Typing a value redraws; two result panes stay side by side longer; Emoji Artist counts new emoji only

- **Typing redraws like scrubbing.** On a Python or Turtle task with `scrub`, `runOnOpen` or a
  `#@lock-values` line, the Stage or drawing re-runs as a preview half a second after the student
  stops typing, as a scrub does: no attempt, no checks, nothing saved beyond the edit. Half-typed
  code that errors leaves the last picture in place. See
  [python.md](python.md#live-scrubbing-scrub).
- **Picture + Console never turn into tabs** in landscape: without name tags, the Picture sits
  above the Console and shrinks to fit, on Chromebooks and tablets alike. Three panes (with Tags)
  tab as before, and portrait screens and phones still put the editor above the result. See [python.md](python.md#screen-layout-layout).
- **ðŸ¤© Emoji Artist** only counts emoji the student added. Emoji already in the task's code
  stages, `copyCode` or the tutor's sandbox code don't count, so a starter with emoji no longer
  awards it on the first Run. See [badges.md](badges.md).
- Affects: python, turtle, html, badges Â· Existing lessons: no changes needed Â· Resolves: none

### Line hints and locks work in side-quest starters (P6-29)

- A side-quest's `starter` now handles `#>` line hints (HTML `<!--> â€¦ -->`), `#@lock`,
  `#@lock-values` and `#@peek` exactly as a task's starter does. Before, the marker lines showed
  as plain comments. See [AUTHORING_GUIDE.md](AUTHORING_GUIDE.md#side-quests).
- Affects: python, turtle, html Â· Existing lessons: no changes needed (markers already written
  in side-quest starters now work) Â· Resolves:
  authoring-requests/2026-10-16-p6-29-line-hints-in-side-quest-starters.md

### Authoring docs corrected to match the app (HSC Audit)

The HSC Audit checked every claim in these docs against the app. Some docs told authors to write
things that never work. Check existing lessons for these first:

- **Code regexes never see spaces.** `code` checks remove every space, tab and newline outside
  strings before comparing, and regex checks run on that squashed text. So `\s`, `\s+`, `\n`,
  literal spaces, `^`/`$` and the `m` flag never match in a `code` regex: the old Turtle example
  `for\s+\w+\s+in\s+range\(` never passed. Write `for\w+inrange\(`, or use `contains`
  `"for * in range("`. Non-regex code checks also ignore case, so `code not_contains "Print"`
  rejects `print` too. See [python.md](python.md#output-and-code-checks-shared-with-html).
- **HTML style checks read computed values.** `html_element_style_property` compares the
  browser's computed style, so colours are `rgb(255, 0, 0)` and sizes are in `px`: `value: red`
  never passes. See [html.md](html.md#html-element-checks-run-mode-only).
- **Multiple-choice `answer:` is the option's id** (`answer: b`), not its text. The converter now
  maps option text to its id, and a value matching no option fails validation. Options are never
  shuffled, so vary where the right answer sits.
- **Fill-in-the-blank uses `___`** (three underscores), not `{{blank}}`.
- **Arcade:** `game.clear`, `game.rect` and `game.text` take `colour=` (as documented) and `color=`;
  before this fix `colour=` crashed with a TypeError.
- **The asset CLI is `node cli/cli.mjs assets â€¦`** (`assets upload-sound`, `set-default-sounds`,
  `list-type`), not `lessons assets â€¦`. There is no `lessons export` either: use
  `lessons get <id> --format yaml` or `lessons json-to-yaml`.
- **Scratch checks:** leaving out `evaluation` means `after_run`; only `block_used`,
  `blocks_in_order` and `block_count` may use `after_block_placed` (others now fail validation); a
  run judges every check in a mixed list, block checks included, so `run_attempted` with block
  checks needs the blocks too; `block_count` supports all six comparison operators live;
  `sprite_property_delta` works on `x`, `y`, `size` and `direction` only; `variable_compare` needs
  `variableName` (`name:` fails validation); a `CLONE_OPTION` takes `_myself_` or a sprite id, not
  `_mouse_`. The task `toolbox` doesn't apply to Stage code, and toolbox categories keep their
  written order.
- **Envelope and fields:** use `levelId`, not a plain `level` (publishing turns it into a new
  level record), and don't set `version`. HTML `starterFiles` is required, not legacy. `taskMode`
  other than `both`, `live` or `solo` fails validation. Short-answer quizzes take one `answer_*`
  check object; multiple choice exactly one `answer_equals`. `"a","b"` option lists work with
  `contains` / `not_contains` only. Desktop tasks with Browser downloads must list `/Downloads/`
  in an authored `fs`. Authored Electronics wires without `color` draw red. `fs_opened` needs
  `itemType`. Mixing explicit and omitted task ids can clash.
- **Also documented:** Turtle commands that don't work yet (`Turtle()`, `shape`, `tracer`,
  `towards`, module-level `exitonclick`), stage "offer" behaviour in Turtle and Filesystem,
  feedback checks in all eight modules, `answer_not_equals` / `answer_not_matches_regex` and
  `flags`, `*` in answers, Markdown limits (merged callouts, table cells, same-tab links,
  `---` headings, no strikethrough), the servo control, `sandboxStarterDesktop`, Scratch sound and
  tab validation messages, feedback deletion with its lesson, and numeric CLI `--task-id`.
  Examples now use `codeStages` and the canonical check form.
- Affects: all (python, turtle, html, scratch, arcade, desktop, filesystem, electronics, quiz, cli,
  markdown) Â· Existing lessons: fix `code` regexes that use `\s`, `\n`, `^`/`$` or the `m` flag;
  change HTML style-check values to computed `rgb(â€¦)` / `px`; check multiple-choice `answer:` is
  an option id (text is now mapped, unmatched text fails validation); replace `{{blank}}` with
  `___`; `"a","b"` lists only under `contains` / `not_contains`; Scratch `after_block_placed` on a
  run-time check type, `variable_compare` with `name:`, or a bad `taskMode` now fail validation Â·
  Resolves: none

### HSC Audit app fixes: Scratch checks, quiz answers, new validation rules

- **Scratch: a Run judges every check.** In a list mixing `after_block_placed` and `after_run`
  checks, the block checks are judged against the current blocks when the run is judged, so a
  missing block can no longer pass. `run_attempted` with block checks needs the blocks as well as
  the green flag (judged the moment the flag is pressed).
- **Scratch: a missing `evaluation` means `after_run`** (the Builder now shows that).
  `after_block_placed` works only on `block_used`, `blocks_in_order` and `block_count`;
  validation errors on any other type.
- **Scratch `block_count`** while blocks are placed now supports every operator a run does
  (`not_equals`, `greater_than_or_equal`, `less_than_or_equal` too), so it agrees with
  `lessons test-checks`.
- **Scratch check types are listed and checked.** `lessons capabilities` lists the 11 Scratch
  check types on the Scratch module (owner `module:scratch`), and a misspelt Scratch check type is
  a validation error. `variable_compare` written with `name` (it reads `variableName`) is an error.
- **Scratch sandbox:** `sandboxStarter` may be the state object or a JSON string, and the
  student's personal sandbox now uses `sandboxSprites`, `sandboxToolbox` and `sandboxBackdrops`.
- **Quizzes:** a YAML `answer:` written as an option's text (or an id in other capitals) becomes
  that option's id; a multiple-choice answer that is no option id is an error. `answer_not_equals`
  now works (it always failed before).
- **Arcade:** `game.clear`, `game.rect` and `game.text` take `colour=` as well as `color=`.
  `interactionMode` is not an Arcade field (there is no Submit button); setting it warns.
- **New rules:** `taskMode` must be `both`, `live` or `solo`; the CLI rejects two tasks with the
  same id (YAML mixing explicit and omitted ids); an unquoted number `key` on
  `variable_dict_key_value` is accepted. `lessons capabilities` now says
  `requireShiftForCapitals` is off when left out.
- **Feedback CLI:** `--task-id 4` is stored as the number 4, so it shows in the Builder.
- **Topic links:** `types: [python]` topics now resolve on a composed lesson's information and
  quiz slides. See [validation-errors.md](validation-errors.md) for every new message.
- Affects: scratch, arcade, quiz_multiple_choice, quiz_short_answer, keyboard, cli, topics, all
  (taskMode, task ids) Â· Existing lessons: fix any new validation error (misspelt Scratch check
  types, `after_block_placed` on a run-time Scratch check, `variable_compare` with `name`, a quiz
  answer that is not an option id, a `taskMode` typo, clashing task ids); Scratch tasks that mixed
  check timings may now need the blocks to be present on Run Â· Resolves: none

### Scrub follow-ups from the pilot click-through: colour names only, colour boxes, run on open

- **The colour picker writes colour names only** (`scrub.colourNames`, on by default; Ryan,
  2026-10-16). The colour-blind-safe colours are offered under their nearest CSS names
  (`black`, `orange`, `cornflowerblue`, `teal`, `gold`, `steelblue`, `orangered`,
  `palevioletred`), then the other common names; there's no hex box, and each choice is labelled
  with the word it writes. `colourNames: false` brings back the hex colours and the hex box.
- **Pickable colours get the dashed "you can change this" box** that numbers and
  `#@lock-values` values have, with the swatch beside it.
- **`runOnOpen` tasks open with the output side showing**, so the opening preview is in view (it
  was drawn into a folded panel, so it looked as if nothing ran).
- Affects: python, turtle Â· Existing lessons: none need changes; explainers can say "pick a colour"
  without warning about hex Â· Resolves: none (follow-ups to p6-23 and p6-24, logged in
  `HSC Hub\Handoffs.md` on 2026-10-16)

### Linked name tags, checks when a drag ends, live redraw with `input()` and on open, `#@lock-values`

- **Name tags link to their variables** (`showVariables.link`, on by default). Each tag and every
  real use of that variable in the code share one of six colours and a small number (never colour
  alone). Strings, comments, attributes (`city.lower`) and keyword names (`size=26`) are not
  marked. Hovering, focusing or tapping a tag strengthens its marks in the code, and the reverse.
  Predict tags are linked from the start. `link: false` turns it off (Builder: "Link each tag to
  its variable in the code"). See [python.md](python.md#name-tag-panel-showvariables).
- **A drag runs the checks when it ends** (`scrub.checkOnRelease`, on by default). When a drag, a
  slider step or a colour pick ends, the task's checks run once exactly as a Run: attempt logged,
  result shown, tutor card updated. The attempt is marked `source: 'scrub'` in the session report
  (`distinctAttempts[].source`). Previews during the drag stay check-free. Programs that don't
  preview live, and predict tasks still waiting for predictions, wait for the next Run.
- **Programs with `input()` redraw live** by replaying the answers from the student's last Run,
  with "Using your last answers: Ada, Mars, teal" near the result. Before a Run the student sees
  "Press Run and answer the questions first".
- **Live redraw keeps up with the drag.** Previews used to wait for the drag to pause; they now
  run about every 200 ms while the value keeps moving.
- **Draggable numbers are marked** with an always-visible dashed box, with no hover or tap needed.
- **`runOnOpen`** (Python, Turtle; default on when `scrub` is on): the task's code runs once as a
  preview when it opens, so the picture shows straight away. No checks, no attempt, not a Run.
  Ignored, with a warning, when the starter calls `input()`.
- **`#@lock-values`** locks the next line except its values (plain string contents, empty strings
  too, and numbers), shown in the same dashed "you can change this" box as draggable numbers.
  Validation warns when the line has nothing to change. See
  [python.md](python.md#locked-lines-with-editable-values-lock-values).
- Affects: python, turtle (new fields `showVariables.link`, `scrub.checkOnRelease`, `runOnOpen`;
  new marker `#@lock-values`), html (`scrub.checkOnRelease`, live redraw), session reports
  (`distinctAttempts[].source`) Â· Existing lessons: no changes needed (scrub tasks now check on
  release and run on open; add `checkOnRelease: false` or `runOnOpen: false` to keep the old
  behaviour; explainers that say "press Run after dragging" can drop it) Â· Resolves:
  authoring-requests/2026-10-16-p6-19-name-tags-colour-linked-to-their-variables-in-the-code.md,
  authoring-requests/2026-10-16-p6-20-scrub-runs-the-checks-when-a-drag-ends.md,
  authoring-requests/2026-10-16-p6-21-scrub-live-redraw-for-programs-with-input.md,
  authoring-requests/2026-10-16-p6-22-locked-lines-with-editable-values.md,
  authoring-requests/2026-10-16-p6-23-run-the-starter-when-the-task-opens.md,
  authoring-requests/2026-10-16-p6-24-scrub-visible-marker-on-draggable-values.md,
  authoring-requests/2026-10-16-p6-25-scrub-live-redraw-lags-during-a-drag.md

### Student screens from the HSC Audit: what lesson text can rely on

- **The `copyCode` panel is titled "âŒ¨ï¸ Type this out".** Lesson text should name it ("type out
  the code in the *Type this out* box") rather than say where it is: "the panel above" read
  wrongly, because the panel sits above the editor, beside the instructions.
- **The Topic Library button opens on the task's topic.** It picks the first `[[topic]]` link in
  the explainer, else the first inline code span named exactly like a topic (`` `print()` ``),
  else the first topic named in the text. Add a `[[topic]]` link to choose it yourself.
- **Line hints go once the check passes**, so they never linger as ghost text after the
  finished code.
- **Recap `leftContent` is shown larger in a narrower panel.** Keep it to one short line
  ("Today you learned"), with no stray punctuation.
- **The fail pop-up names the help button "âœ‹ Help"**, and its stage offer reads "Want a hint?
  Show me a hint" (or "Show hint: <stage label>"). Hints that mention help should call it the
  Help button.
- Affects: python, turtle, arcade, html (copyCode, line hints, check feedback), information
  (recap), markdown (topic library) Â· Existing lessons: change "the panel above" to the
  *Type this out* box where a lesson points at `copyCode` Â· Resolves: none

### HSC Audit visual fixes: wording and pictures authors refer to

- **Binary's button is now "Check my work"**, like Keyboard and Mouse (it said "Check answers").
  Lesson text that tells students to press "Check answers" should say "Check my work".
- **Scratch block pictures:** the text inputs of `say`, `think` and `ask â€¦ and wait` (for
  example `say [Hello!] for (2) seconds`) draw as white typed-text ovals with no dropdown arrow,
  as in Scratch. Every other `[â€¦]` stays a dropdown, and `[â€¦ v]` (scratchblocks syntax) always
  draws a dropdown, without the ` v`. Scratch pictures in a quiz question are drawn bigger. See
  [markdown-renderer.md](markdown-renderer.md).
- **Activities show a purple title bar and a Topic library chip** over their instructions, like
  other tasks.
- **Electronics:** the tutor's Starter board now shows the starter stage's board when
  `starterCircuit` is missing or empty, matching what students load. Still write
  `starterCircuit` (see [electronics.md](electronics.md)).
- Affects: binary, scratch, markdown, activities, electronics Â· Existing lessons: change "Check
  answers" to "Check my work" in Binary task text; otherwise no changes needed Â· Resolves: none

## 2026-10-15

### Name-tag panel: predict mode locks Run until every prediction is in (`showVariables.lockRun`)

- **Predict tasks now enforce predicting first.** With `showVariables.mode: predict`, Run, Slow-mo
  and Step stay disabled until every `predict` tag has an answer (anything non-blank). "Fill in
  your predictions first" shows beside Run in words, as a tooltip, and as the button's accessible
  description.
- **After the first Run the lock is gone** for the rest of the task, so students can change the
  code and run again. The presenter (Go Live, the presentation window) is never locked, a tutor's
  remote Run still runs, and the personal sandbox isn't locked.
- **Off switch:** `showVariables.lockRun: false` (Builder: "Students fill in every prediction
  before their first Run"). Validation errors on a non-boolean and warns when it's set outside
  predict mode. See [python.md](python.md#name-tag-panel-showvariables).
- Affects: python, turtle (name-tag panel predict mode; new field `showVariables.lockRun`) Â·
  Existing lessons: predict tasks now lock Run until the predictions are in; add
  `lockRun: false` to keep the old behaviour Â· Resolves:
  authoring-requests/2026-10-15-p6-18-predict-mode-locks-run-until-every-prediction-is-in.md

### Name-tag panel: `#@peek` now shows where the program stopped

- **A "stopped here" band in the editor.** With `showVariables.at: marker`, a dashed purple â¸ band
  sits in the gap above the line the `#@peek` marker stops at, reading "The tags show the values
  here". It shows from when the task opens (before any run), so predict-mode students know where
  to predict, and follows the line as the student edits. It is unlike slow-mo's amber band.
- **A panel header, "Values just before line N"**, with the line number as the student sees it,
  in every mode (empty predict tags included).
- **When the marked line never ran**, the panel keeps its note, the band reads "The program never
  reached this line" and the header "Line N never ran".
- StudentModal and Go Live show the band and the header too. Screen readers hear "Values shown
  just before line N". Nothing new to author. See
  [python.md](python.md#name-tag-panel-showvariables) ("The `#@peek` marker").
- Affects: python, turtle (name-tag panel `at: marker`) Â· Existing lessons: no changes needed Â·
  Resolves: authoring-requests/2026-10-15-p6-17-peek-marker-show-where-the-program-stopped.md

### Stage: flat pixel lists with `grid(values, width=n)`; palette numbers show as numbers in the panel

- **`grid(pixels, width=8)`** draws a flat list (no item is a list) as rows of 8 squares, left to
  right, top to bottom; the last row may be short. Values, `palette`, `cell`, `x`, `y` and the
  100 Ã— 100 limit work as for a list of rows, and slow-mo draws it step by step as before.
  Plain-English errors: a flat list with no `width` ("grid(): pixels is one long list. Say how
  many squares fit in a row, like grid(pixels, width=8)", naming the student's variable), a
  `width` that isn't a whole number of 1 or more, and `width` given with a list of rows. A bad
  value is named by its place: `pixels[9]`. The Stage description says "a pixel grid of 24
  squares, 8 to a row, in red and white".
- **`stage_pixel` gains `index`** (0 or more): the cell at that place in the last grid's flat
  list, row by row, so `index: 9` after `grid(pixels, width=8)` reads `pixels[9]`. Give exactly
  one of `x`/`y`, `row`/`col` or `index`; the docs now say all three count from 0. Validation's
  message changed to "needs one of: x and y, row and col, or index", with a new one for a bad
  `index`.
- **Name-tag panel: wrapped lists.** A flat list drawn with `grid(â€¦, width=â€¦)` this run shows its
  tiles wrapped at the same width, indexes running on (0â€“7, 8â€“15 â€¦), whatever `stageLists` says:
  swatches for colours, plain numbers for palette numbers (never bars), tiles otherwise. Screen
  readers hear "pixels, item 9 (row 2, column 2): white"; the tutor card shows a wrapped colour
  list as a small picture.
- **Palette numbers always show as numbers.** A 2D list holding palette numbers is a plain table
  with row and column indexes (read by row: "pixels, row 1: 0, 1, 1, 0"), even with
  `stageLists: picture`; it is never tinted or drawn as the picture. Colour names and hex codes
  are unchanged: swatches, and a small picture for a 2D list (with `stageLists: picture` for a
  drawn one). See [python.md](python.md#stage-drawing-beside-the-console) (Grids, Stage checks)
  and [List and dict visuals](python.md#name-tag-panel-showvariables).
- Affects: python (Stage `grid()`, `stage_pixel`, name-tag panel) Â· Existing lessons: no changes
  needed; a task relying on `stageLists: picture` to show palette numbers as a picture now shows
  a number table instead Â· Resolves:
  authoring-requests/2026-10-15-p6-13-stage-grid-flat-pixel-list-with-a-width.md,
  authoring-requests/2026-10-15-p6-14-name-tag-panel-palette-numbers-as-a-number-table.md

### Turtle course mode: students make their own maze (`course.studentMap`, `turtle.course_map`)

- **New optional field `course.studentMap: true`** (grid courses only) lets the student's code
  set its own map with **`turtle.course_map("""â€¦""")`**, before the vehicle's first move. Same
  legend and limits as an authored grid map (one start, at least one goal, at most 30 Ã— 30);
  blank lines at the ends and shared indentation are fine. The authored `map` is still required:
  it shows until the student sets one.
- Mistakes stop the run with plain messages ("Your map needs a G for the goal.", "Your map has
  two starts (>): keep just one.", "Call course_map() before the rover moves: â€¦"). On a task
  without `studentMap`, `course_map()` says the map is set for you.
- The student's map shows as soon as it's in the code (before a Run and in slow-mo), and after a
  Run the picture, the course checks (`course_goal_reached`, `course_no_crash`,
  `course_pickups`, `course_max_moves`), the tutor views, Go Live and screen-reader words all use
  the map the run drove. With `maps`, code that sets its own map runs once, on that map.
- **Map editor:** a ðŸ§± **Map editor** button beside Run on `studentMap` tasks opens a
  tap-to-paint grid (Wall, Road, Goal, Star, Start; 44 px squares; 3 to 30 rows and columns)
  that writes the `turtle.course_map("""â€¦""")` call into the student's code.
- Validation: `studentMap` must be `true` or `false` and errors on a track. Add a `code` check
  for `course_map(` if students must make their own.
- **Line hints are no longer read inside Python triple-quoted strings** (Python and Turtle), so a
  starter maze row such as `#>....G#` stays in the code instead of being taken out as a `#>`
  hint. The same goes for `#@peek` and `#@lock` lines inside a `"""â€¦"""` string. See [turtle.md](turtle.md#students-make-their-own-map-studentmap) and
  [validation-errors.md](validation-errors.md).
- Affects: turtle (course mode; new field `course.studentMap`, new `turtle.course_map()`) Â·
  Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-15-p6-16-turtle-course-student-made-maps.md

### Code Arrange runs on Turtle (course mode too) and on the Python Stage

- **`type: code_arrange` with `moduleType: turtle`** is new. The tile board sits where the editor
  would, in the Turtle workspace, so Run plays the program exactly as on a code task: the canvas,
  animation and Skip, slow-mo if the task turns it on, the name-tag panel and course mode (maps,
  sensors, crashes, map tabs). `turtle_*` and `course_*` checks work as on a code task, and so do
  `course`, `slowMo`, `showVariables`, `layout` and `setupCode`.
- **A Python arrangement whose code imports `stage`** (`from stage import *` on a fixed line or in
  a blank), or that has a `stageTarget`, gets the Stage pane from the start, the `stageTarget`
  ghost and Differences, and the `stage_*` checks, as a code task does.
- On smaller screens both use the Picture Â· Tags Â· Console tabs. Tiles, distractors, tile
  feedback, the tutor's board (now with the student's last picture or Stage under it), Edit
  answers, tile highlights and the report's attempts are unchanged. A plain Python or HTML
  arrangement looks as before.
- **Indent mode** (`arrangeMode: indent`) works for both too: `moduleType: turtle` is now allowed
  there.
- Validation: the module message is now "must use the Python, Python Turtle or HTML module" (and
  "the Python or Python Turtle module" for indent mode); the Turtle module's own rules (course
  map, Turtle checks) run on a Turtle arrangement. The Builder's Arrange form offers **Python
  Turtle** under Language and its preview draws the run; it doesn't edit `course`, `slowMo` or
  `showVariables` yet, so author those in YAML. See [turtle.md](turtle.md#code-arrange-code_arrange),
  [python.md](python.md#drag-and-drop-runnable-code-code_arrange) and
  [lesson-schema.md](lesson-schema.md#code-arrange-task-fields).
- Affects: code_arrange, turtle, python (Stage) Â· Existing lessons: no changes needed (Turtle
  `fill_blank` stand-ins can become runnable arrangements) Â· Resolves:
  authoring-requests/2026-10-15-p6-15-code-arrange-on-turtle-course-and-stage-tasks.md

### Python and Turtle screen space: one tabbed result pane on smaller screens (`layout.firstPane`)

- **Tablets, 1366 Ã— 768 Chromebooks and small laptops** now show the editor on the left and one
  result pane on the right with tabs **Picture Â· Tags Â· Console**. Portrait screens and phones put
  the editor above the tabs. Wide desktops keep everything side by side, as before. Only the tabs
  a task has appear: Picture once the code imports `stage` (or has a `stageTarget`; always on
  Turtle), Tags with `showVariables`. A Python task with just a console has no tabs.
- **What the task is about is in view.** Predict and target tasks open on Tags, so the code and
  the empty tags show together while the student types, and the workspace shrinks above a
  tablet's on-screen keyboard. A `stageTarget` task opens on the Picture with its ghost. After
  Run the pane switches to the Picture if the program drew (or there is a target or course), to
  Tags in predict / target mode, otherwise to the Console. A run that fails before drawing shows
  the Console.
- **Slow-mo** (and predict / target mode once there is a picture) shows the Picture and Tags
  together in one tab, one above the other.
- **The Console is always one tap away:** while hidden, its tab counts the new lines or shows
  **!** for an error. Switching tabs never loses a drawing, a playing turtle or the output.
- Accessibility: the tabs are a proper tab list (arrow keys, Home, End), each pane is a labelled
  region, tabs are 44 px tall, and a screen reader hears what changed after Run. Go Live and
  screen share follow the same rules, with tabs large enough for a projector.
- **New optional field `layout: { firstPane: picture | tags | console }`** on Python and Turtle
  tasks picks the tab selected when the task opens (and opens a Python task's result side from
  the start). Most tasks don't need it. Validation rejects an unknown pane, warns about unknown
  keys or `tags` without `showVariables`, and warns when another module's task has `layout`.
  See [python.md](python.md#screen-layout-layout), [turtle.md](turtle.md#screen-layout) and the
  new rows in [validation-errors.md](validation-errors.md#screen-layout-layout).
- Affects: python, turtle (workspace layout; new task field `layout`) Â· Existing lessons: no change
  needed Â· Resolves:
  authoring-requests/2026-10-15-p6-12-python-screen-space-console-stage-and-panel.md

### Turtle course mode: drive a vehicle round a maze or track (`course`)

- **New Turtle task field `course`.** The turtle becomes a vehicle the student drives round a map
  with ordinary Turtle Python: `{ type: grid | track, vehicle, map | maps }`. It is a mode of the
  `turtle` module, not a game: Run plays the moves; there are no keys or game loop.
- **Grid** (`type: grid`): a text map, `#` wall, `.` road, `G` goal, `*` pickup, `>` `<` `^` `v`
  start and heading (space: off the map; at most 30 Ã— 30). `forward()` with no number moves one
  square and `forward(3)` three; `left()` / `right()` turn 90Â°; part squares, other angles and
  `goto` / `home` / `reset` / `circle` stop with a plain message.
- **Track** (`type: track`): turtle coordinates, `start: { x, y, heading }`, `goal: { x, y, r }`
  or `{ rect: [x1, y1, x2, y2] }`, `walls` (lines `[x1, y1, x2, y2]` and boxes `{ rect }`),
  `pickups: [[x, y]]` and an optional `trackCode` snippet whose drawn lines are walls (read, not
  run: a fixed Turtle subset with `for â€¦ in range()` loops). The vehicle is a circle 10 units
  across from centre to edge; the picture's edge is a wall.
- **Sensors** on `turtle`: `wall_ahead()`, `wall_left()`, `wall_right()` (the next square; 30
  units on a track), `at_goal()`, `on_pickup()`, `collected()`. Pickups are collected by driving
  over them. Driving into a wall bumps, marks the crash and ends the program with a plain message
  ("The rover hit a wall at row 2, column 5."), counted as a finished run, not an error. A run
  stops after 1,000 moves or 20,000 sensor checks on a map. The pen is down by default (a faint
  trail).
- **Vehicles:** `turtle` (default), `car`, `rover`, `boat`, `drone`, drawn top-down.
- **`maps`** (up to 6): the code runs once per map; Run plays them in turn with a tick or cross
  per map. A real Python error on one map leaves the later ones not run.
- **New checks** (every map): `course_goal_reached`, `course_no_crash`, `course_pickups` (`min`,
  default all) and `course_max_moves` (`max`; every forward, backward, goto, turn and circle is
  one move). They need a run (`lessons test-checks` reports them as needing one). The Builder
  offers them on a course task with a kid-friendly hint. Mix with `code` / `turtle_command_used`
  checks for the method.
- Validation covers the course shape (one start, at least one goal, legend, track fields,
  `trackCode`, course checks only on a course task); it can't run code, so check a solution in
  the Builder preview, which runs every map. New rows in
  [validation-errors.md](validation-errors.md). The tutor card shows "Reached goal", "Crashed" or
  "2/3 maps"; the session report adds per-task `course: { runs, goalReached, goalRuns, crashes,
  pickups, lastGoalReached }`. See [turtle.md](turtle.md#course-mode-course).
- Affects: turtle (`course`, course checks, sensors, session report) Â· Existing lessons: none (a
  new optional field; `forward()` and `left()` without a number still need one outside course
  mode) Â· Resolves: authoring-requests/2026-10-15-p6-11-turtle-course-mode-drive-a-vehicle-round-a-maze.md

### Stage shapes: size-first calls, centre anchors, rotation, polygons, see-through, outlines, `hue()`

- **The Stage's call order changed (breaking).** Calls are now size first, with everything else
  optional: `circle(r, colour, x, y)`, `square(size, colour, x, y)` (new), `rect(w, h, colour, x,
  y)`, `polygon(sides, size, colour, x, y)` (new; `size` is centre to corner, one corner up),
  `text(words, colour, x, y, size=16)`. `line(x1, y1, x2, y2, colour, width=2)` and `stamp(emoji,
  x, y, size=32)` keep their order; `grid(rows, palette, cell, x, y)` keeps its order but `x, y`
  are now its centre. The old position-first order is replaced outright (no lesson used it): a
  call like `circle(200, 200, 50)` stops with "circle(): the second value is the colour, like
  'red'. To place it, write x=200, y=200, like circle(50, x=200, y=200)".
- **Centre anchors everywhere.** `x` and `y` are always the middle of the shape, text, emoji or
  grid, and default to the middle of the stage (200, 200). `(0, 0)` is still top-left and `y`
  still goes down. Unlike Arcade Kit, where a rectangle is placed by its top-left corner.
- **Default colours:** royal blue (`#4169e1`) for shapes, black for text and lines.
- **New keywords** on `circle`, `square`, `rect` and `polygon`: `angle=` (degrees **clockwise**
  around the centre: the opposite way to Turtle's `left()`), `opacity=` (0â€“1; see-through shapes
  blend), `outline=` (colour), `width=` (outline width, default 2), and `colour=None` for an
  outline only. `text` and `stamp` take `angle=` and `opacity=`; `line` takes `opacity=`.
  `color=` works as well as `colour=`.
- **New `hue(n, light=50)`** returns a hex colour round the colour wheel (`hue(0)` red,
  `hue(120)` green, `hue(240)` blue, wrapping every 360); `light` 0â€“100 makes it darker or paler.
  `stage_colour_used` can check it by its hex code.
- **Checks:** `stage_shape_count`'s `kind` adds `square` and `polygon`, and a new `sides` field
  (with `kind: polygon`) counts only the polygons with that many sides. `stage_matches_target`,
  `stage_pixel` and the Differences view compare turned, see-through and outlined shapes as drawn.
  `stage_colour_used` also finds outline colours.
- The Stage's screen-reader description says how shapes are turned, faded and outlined ("a red
  square, size 80, turned 45Â°, in the middle"). Scrubbing gives `angle=` 0â€“360, `opacity=` 0â€“1,
  `light=` 0â€“100 and numbers inside `hue()` 0â€“360; `outline=` colours get the colour picker.
  See [python.md](python.md#stage-drawing-beside-the-console) and the new rows in
  [validation-errors.md](validation-errors.md).
- Affects: python (Stage, stageTarget, stage checks, scrub) Â· Existing lessons: rewrite any Stage
  code (starter, complete, `stageTarget`) in the size-first, centred order Â· Resolves:
  authoring-requests/2026-10-15-p6-9-stage-shapes-rotation-polygons-size-first-calls.md

### Name-tag panel: lists and dicts you can see (`showVariables.visuals`, `stageLists`)

- The name-tag panel now draws lists and dicts as what they hold, chosen automatically: a list of
  colours as swatches (index and text on each), a list of numbers as labelled bars, a 2D list of
  colours as a small picture with a row/column ruler, other 2D lists as a table, a dict as cards
  (with a swatch for colour values) and a dict of numbers as labelled bars. Anything mixed or
  ambiguous stays as today's tiles. The exact Python value is one tap away (**Show value**).
- New optional `showVariables` fields: `visuals` (default `true`; `false` keeps plain tags for the
  whole task) and `stageLists: picture | tiles | size` (default `size`), how a list passed to the
  Stage's `grid()` in this run shows â€” just its size, a picture as well, or rows of tiles. Palette
  numbers draw as a picture only in a drawn list with `stageLists: picture`.
- Target mode draws list and dict targets with the same visuals; predict mode shows the real
  value's visual next to the âœ“ / âœ—. After a re-run (and in slow-mo) the item that changed is
  marked, not only the tag. The tutor's card shows small thumbnails; StudentModal and Go Live show
  the visuals. The panel now reads about 1,000 values per variable (a 32 Ã— 32 picture).
- Validation checks both fields ([validation-errors.md](validation-errors.md#name-tag-panel-showvariables)).
  See [python.md](python.md#name-tag-panel-showvariables).
- Affects: python, turtle Â· Existing lessons: no changes needed (add `visuals: false` where a
  list of words could be mistaken for colours) Â· Resolves:
  authoring-requests/2026-10-15-p6-7-name-tag-panel-lists-and-dicts-you-can-see.md

### Turtle: animated drawing, real drawing order, `pensize()` and `dot()`

- **Run now plays the drawing**: the ðŸ¢ moves, turns and draws at the `speed()` in the code. With
  no `speed()` call it plays at speed 10 pace, squeezed to finish within about 4 seconds;
  `speed(1â€“10)` (or `"slowest"`, `"slow"`, `"normal"`, `"fast"`) plays at real turtle pace;
  `speed(0)` / `"fastest"` is instant. A **Skip** button jumps to the end, and the check result
  shows once the drawing finishes or is skipped. Under reduced motion the drawing appears at once
  with a **Play** button. Slow-mo still takes over when it's on, scrubbing still redraws
  instantly, and Go Live plays the presenter's drawing on every screen. See
  [turtle.md](turtle.md#speed-and-animation).
- **Drawing order is now the order the code ran** (was fixed layers: fills, lines, stamps, text),
  so later shapes cover earlier ones. A filled shape's own outline stays on top of its own fill.
  See [turtle.md](turtle.md#drawing-order). No live lesson used Turtle (checked 2026-10-15).
- New commands: `pensize(width)` / `width(width)` (no argument reads it back) and
  `dot(size=None, colour=None)`, as in real turtle.
- `turtle_command_used` accepts `command: pensize` (`width()` records as `pensize`) and
  `command: dot`. No other new checks.
- The picture has a screen-reader description of the drawing.
- Affects: turtle Â· Existing lessons: no changes needed (drawings that relied on fills sitting
  under later lines may now look different; add `turtle.speed(0)` to keep a drawing instant) Â·
  Resolves: authoring-requests/2026-10-15-p6-10-turtle-animated-drawing-drawing-order-pensize-dot.md

### Locked lines, hidden setup and puzzle rules (`#@lock`, `setupCode`, `puzzle`, `max_lines`)

- **Locked lines:** a `#@lock` marker line locks the next non-blank line of Python or Turtle code.
  Students see it greyed with a ðŸ”’ Locked tag and can't type in it, delete it, cut, paste over or
  re-indent it, but can add lines before, between and after locked lines. Locks follow their line
  through saving, support stages and Reset, and show in the tutor's views and Go Live.
- **Hidden setup:** `setupCode` runs first on every Run, in the same program, and is never shown;
  its variables show in the name-tag panel and the checks see them. `setupNote` is one short line
  above the editor. Students never see a setup traceback ("This task's setup has a problem â€” tell
  your tutor."), and their line numbers are unchanged.
- **Puzzle rules:** `puzzle: { onlyEdit: [lineNums], maxLines, par }`. `onlyEdit` locks every
  other non-blank starter line; `maxLines` shows a live "3 / 4 lines" counter; `par` is shown
  after a pass ("Solved at par â­") and never decides it. The new `max_lines` check (Python,
  Turtle; no run needed) passes at or under `puzzle.maxLines` lines of code (non-blank,
  non-comment; locked lines count, setup doesn't), with the default hint "Can you do it in 4
  lines? A loop might help."
- Validation: `setupCode`'s brackets, quotes and indentation (it can't run Python, so preview
  the task once), the complete code meets `maxLines` (error) and `par` (warning), `onlyEdit` lines
  are in the starter, and a warning when the complete code drops a locked line or re-indents it
  ([validation-errors.md](validation-errors.md#hidden-setup-locked-lines-and-puzzles)). The session
  report adds `linesUsed` and `changesFromStarter` per student on puzzle tasks; the tutor's card
  shows "Solved at par" or "Over line limit". See
  [python.md](python.md#locked-lines-hidden-setup-and-puzzles) and
  [turtle.md](turtle.md#locked-lines-hidden-setup-and-puzzles).
- Affects: python, turtle, cli (validate, test-checks, capabilities) Â· Existing lessons: no
  changes needed Â· Resolves:
  authoring-requests/2026-10-15-p6-8-locked-lines-hidden-setup-and-puzzle-rules.md

## 2026-10-14

### Live number and colour scrubbing in the code editor (`scrub`)

- New optional task field `scrub: { enabled, numbers, colours, ranges: [{ line, min, max }] }` on
  Python, Turtle and HTML tasks (`scrub: true` is short for `{ enabled: true }`). Students drag a
  number (or tap it for a slider; Alt+Enter from the keyboard) and click a colour for a picker
  (colour-blind-safe colours first, then names, then hex). Whole numbers stay whole, decimals step
  by their last place, CSS units are kept, and a colour is written back as a name or hex to match.
- While a value moves, Turtle, Python programs that draw on the Stage, and HTML/CSS re-run live as
  a preview (no attempt, checks, save or tutor update). Programs that call `input()`, and Python
  without the Stage, show "Press Run to see it". When the drag ends the value is one normal edit.
  Arcade has no scrubbing. See [python.md](python.md#live-scrubbing-scrub),
  [turtle.md](turtle.md#live-scrubbing-scrub) and [html.md](html.md#live-scrubbing-scrub).
- The session report adds `scrubs`, `scrubNumbers` and `scrubColours` per student task, and
  `scrubUsedCount` per task ([session-reports.md](session-reports.md)). Validation checks the
  field's shape and ranges ([validation-errors.md](validation-errors.md#live-scrubbing-scrub)).
- Affects: python, turtle, html, cli (capabilities, validate) Â· Existing lessons: no changes needed
  (add `scrub: { enabled: true }` to Modify tasks) Â· Resolves:
  authoring-requests/2026-10-14-p6-4-live-number-and-colour-scrubbing-in-the-editor.md

### Python and Turtle slow-mo: step through a run line by line

- New optional Python and Turtle task field `slowMo: { enabled: true, speed?, showVariables?,
  question? }` adds **Slow-mo**, **Pause**, **Step**, **Step back** and **Restart** above the
  code, plus a speed slider. It is off unless `enabled: true`. `speed` is the starting lines a
  second (default 1; the slider goes 0.25â€“4), `showVariables: true` shows name tags step by step,
  and `question` shows while paused. See [python.md](python.md#slow-mo-slowmo) and
  [turtle.md](turtle.md#slow-mo).
- The run is recorded first, then played back: the line that just ran is highlighted, each loop
  header shows "pass 3 of 4" (when the code writes the count) or "pass 3", changed name tags
  pulse once with earlier values struck through, output grows line by line, and the Stage and
  Turtle drawing build up step by step. `input()` is asked while recording; the answers appear at
  the right step. Recordings stop at 2,000 steps ("Slow-mo stops after 2,000 steps. Is there a
  loop that never ends?"), and that run counts as stopped.
- No new checks. The recorded run is the run, so checks and the attempt log behave exactly as for
  Run (the result shows when playback reaches the last line). Editing the code ends slow-mo.
- Go Live: the presenter's recording and step go to every screen. The session report's
  `slowMoUsed`, `slowMoRuns`, `slowMoSteps` and `slowMoUsedCount` now cover Python and Turtle too
  ([session-reports.md](session-reports.md)).
- Validation: errors for a malformed `slowMo` or wrong-typed keys; warnings for an out-of-range
  speed, a question over 200 characters, unknown keys and a missing `enabled`. Pair slow-mo with a
  prediction or a single question: step-through alone doesn't teach.
- Also: Python Export work now saves the Stage drawing as a PNG, and a share link shows it.
- Affects: python, turtle, cli (capabilities) Â· Existing lessons: no changes needed (add `slowMo`
  where students should trace a loop or a reassignment) Â· Resolves:
  authoring-requests/2026-10-14-p6-3-python-slow-mo-step-through-runs.md

### Keyboard typing history across lessons (`showHistory`)

- Every finished Keyboard `type_text`, `type_code` and `falling_words` result is now kept across
  lessons for students the tutor has matched to the class list (no lesson field needed): date,
  lesson, mode, characters and words a minute, accuracy, corrections, time (and the falling-words
  score). Unmatched students, and sessions with no class, keep nothing.
- New optional Keyboard field `showHistory: true` (task-level on the three typing modes; per item
  on `type_text` / `type_code`) shows the student "Last time: 62 cpm, 91% Â· Best: 75 cpm" beside
  each item and, when they finish faster than their first lesson, "You went from 40 to 75
  characters a minute." Hidden until the student has an earlier score. See
  [keyboard.md](activities/keyboard.md#typing-history-showhistory).
- Tutors see last / best on the student card and a Typing history list in the StudentModal; the
  session report adds `tasks[].typingHistory` (`{ mode, cpm, accuracy, previousCpm,
  previousAccuracy, bestCpm, firstCpm }`, anonymised;
  [session-reports.md](session-reports.md#typing-history)).
- Validation: an error for a non-boolean `showHistory`, a warning when it is set on a mode that
  keeps no history ([validation-errors.md](validation-errors.md)).
- Affects: keyboard activity, cli (capabilities) Â· Existing lessons: no changes needed (add
  `showHistory: true` to timed challenges) Â· Resolves:
  authoring-requests/2026-10-14-typing-history-speed-and-accuracy-across-lessons-on-the-stud.md

### Carry a student's own work from an earlier lesson (two-lesson projects)

- New optional task fields `carryCodeFromLesson` (Python, Turtle, HTML) and
  `carryBlocksFromLesson` (Scratch), each `{ lesson, task }`: the **stock** lesson id (never a
  class fork's) and that lesson's task id. The task starts from each student's own saved work
  on that task (HTML: each `starterFiles` file by name). See
  [Two-lesson projects](AUTHORING_GUIDE.md#two-lesson-projects-carry-from-an-earlier-lesson).
- The work comes from the class roster, through the tutor's screen. A student the tutor hasn't
  matched yet waits ("Waiting for your tutor to find your Lesson 11 workâ€¦") until they are
  matched or the tutor chooses **Use the starter**. Nothing saved, "No class", solo study, the
  presentation window and the Builder preview use the task's starter, so keep a sensible
  `starterCode` / `starterFiles` / `starterBlocks`. A student with their own saved work for the
  task keeps it.
- Validation errors: the wrong module's field, a field on a non-code task, anything but
  `{ lesson, task }`, naming the same lesson, or combining it with `carryCodeFrom` /
  `carryBlocksFrom` on the same task. `lessons publish` warns (doesn't fail) when the named
  lesson or task isn't found or saves a different kind of work
  ([validation-errors.md](validation-errors.md)). Builder: Task options â†’ **Carry from an
  earlier lesson**. `lessons capabilities` lists each module's `crossLessonCarryField`.
- Session reports add a per-student `crossLessonCarry` (`found` / `none` / `starter` /
  `no_class`) and the task's `crossLessonCarryCounts`
  ([session-reports.md](session-reports.md)).
- Affects: python, turtle, html, scratch, cli Â· Existing lessons: no changes needed (Lesson 12's
  Build Reference starter workaround can move to `carryCodeFromLesson`, keeping the starter as
  the fallback) Â· Resolves:
  authoring-requests/2026-10-14-carry-a-student-s-own-code-from-one-lesson-into-the-next-two.md

### Scratch test-checks: student-variation cases and Support stages

- `lessons test-checks --cases` now takes Scratch cases: whole `blocks`, or a `stage` (a stage id
  or a role) plus `edits` (`appendBlock`, `replaceOpcode`, `setField`, `removeBlock`), with
  `expect: { completion, blocking?, feedback? }`. Each completion and feedback check is reported
  as pass / fail / skipped (needs a run) against the expectation, mismatches are listed, and
  `stillBuilding` says whether the variant counts as still building in class (its
  `after_block_placed` fails held back). A cases file may also be a flat `cases:` list whose
  entries name their `task`. See
  [scratch.md](scratch.md#testing-student-variations).
- Without `--cases`, Support-role code stages with `blocks` are now checked too
  (`support:<label>`), and a Support stage that passes completion is a warning (exit status 1).
- Affects: scratch, cli Â· Existing lessons: no changes needed (a Support stage that passes
  completion now warns in `test-checks`) Â· Resolves:
  authoring-requests/2026-10-14-scratch-test-checks-student-variation-cases-and-support-stag.md

### Scratch slow-mo: block glow, Step and a state timeline

- New optional Scratch task field `slowMo: { enabled: true, speed?, timeline? }` adds four big
  buttons under the stage: **Slow-mo**, **Pause**, **Step** (one block) and **Restart**, plus a
  speed slider. It is off unless `enabled: true`. `speed` is the starting blocks per second
  (default 1; the slider goes 0.25â€“4). `timeline` lists what each timeline card shows, any of
  `costume`, `backdrop`, `x`, `y`, `variables` (default: all five; `[]` hides the strip). See
  [scratch.md](scratch.md#slow-mo).
- The running block glows in each running script, and the stage redraws after every block, so
  "two quick switches" visibly shows both costumes. With several scripts, Step lets one block
  through at a time, the scripts taking turns (round-robin). Under reduced motion the glow is a
  still outline.
- The timeline records one labelled card per step. Students swipe through it and tap a card to
  see the stage at that moment.
- No new checks. A slow-mo run is a green-flag run, so existing checks (`run_attempted`,
  after-run checks at the end of the run) and the "still building" rule work as before. You no
  longer need wait blocks just to show each state.
- In Go Live, the tutor's controls drive the glow, stage and step the class sees. The session
  report adds `slowMoUsed`, `slowMoRuns` and `slowMoSteps` per student and `slowMoUsedCount` per
  task ([session-reports.md](session-reports.md)).
- Validation: errors for a malformed `slowMo`; warnings for an out-of-range speed, unknown
  timeline fields or keys, and a missing `enabled` ([validation-errors.md](validation-errors.md)).
- Affects: scratch, cli Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-14-p6-6-scratch-slow-mo-block-glow-step-and-state-timeline.md

### Python Stage: a drawing pane beside the console (prototype)

- Python tasks can draw: `from stage import *` gives `background`, `rect`, `circle`, `line`,
  `text`, `stamp`, `grid` (a 2D list as a pixel grid, values indexing `palette` or being colours)
  and `clear`. A fixed 400 Ã— 400 stage, **top-left origin, y down**. Colours are CSS names, hex
  codes or the PICO-8 names Arcade Kit uses (CSS wins where a name is both). The pane appears
  once the code draws, beside the console (above it on narrow screens); `print()` is unchanged.
  Bad arguments stop the run with a plain-English error on the student's line naming the
  argument. See [python.md](python.md#stage-drawing-beside-the-console).
- New optional Python task field `stageTarget: { code, ghost? }`: Python that draws the target
  picture. Students get a faint ghost to draw over (Target toggle) and, after Run, a Differences
  toggle that highlights where their drawing differs and says it in words.
- New checks (Python, need a run, so `lessons test-checks` reports them as needing one):
  `stage_matches_target` (`tolerance`, needs `stageTarget`), `stage_shape_count` (`kind`, `min`,
  `max`), `stage_colour_used` (`colour`), `stage_pixel` (`x`/`y` or `row`/`col`, `colour`) and
  `stage_text_shown` (`text`, `operator`). Write their hints with colours in words.
- `from module import *` at the top level of a Python task now works (it used to be a
  SyntaxError, because the program runs inside a function). Turtle tasks are unchanged.
- The tutor sees each Run's drawing on the student card and in StudentModal, and Go Live
  broadcasts it. Validation covers `stageTarget` and every stage check field
  ([validation-errors.md](validation-errors.md)).
- Affects: python, cli Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-14-p6-2-python-stage-drawing-pane-beside-the-console.md

### HTML Inspector: box model, "Why this â€¦?" and flex/grid overlays

- New optional HTML task field `inspector: { enabled: true, open?, focus?, show? }` adds an
  **Inspect** button to the preview. Off unless `enabled: true`. `open: true` starts in inspect
  mode; `focus` (a CSS selector) pre-selects an element; `show` picks the panel sections, any of
  `box`, `cascade`, `layout` (default: all three). See [html.md](html.md#html-inspector).
- Students point at (or tap) part of the page to see labelled margin, border, padding and content
  bands with px sizes. The panel explains the cascade in plain words (less specific, earlier in
  the file, overridden by !important, inherited from â€¦), and draws flex axes, gaps and grid
  lines. No new checks: the Inspector never changes the page, so `html_*` checks are unchanged.
- The tutor's inspect state syncs in Go Live, and the session report adds a per-student
  `inspector` (`{ used, opens, selects }`) and the summary's `inspectorUsedCount`
  ([session-reports.md](session-reports.md)).
- Validation: errors for a malformed `inspector`, warnings for unknown keys, a missing
  `enabled: true`, a submit-mode task, or `inspector` on a non-HTML task
  ([validation-errors.md](validation-errors.md)).
- Affects: html, cli Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-14-p6-5-html-inspector-box-model-cascade-and-layout-overlays.md

### Feedback checks match when their check passes (docs fix)

- **Docs fix, no behaviour change.** A `feedbackChecks` entry matches when its check **passes**,
  so it must describe the mistake. The python.md Code Structure example used `not_nested_in` for
  "Move `print(total)` out of the loop", which fired on correct code; it now uses `nested_in`.
  The lesson-schema.md Indent mode example used `directly_nested_in` for a "line it up" hint (now
  `not_nested_in`) and wrapped the entry in `check: {...}`, a shape that is silently dropped; it
  is now a plain check with `hint` alongside. python.md Feedback Checks states the rule.
- **Check your lessons:** a `code_structure` feedback check copied from the old examples fires
  the wrong way round. Invert its operator, and unwrap any `- check: {...}` feedback entry. Confirm
  with `test-checks` (`matchedFeedback`).
- Affects: python, code_arrange Â· Existing lessons: invert `code_structure` feedback checks copied
  from the old examples; unwrap `- check:` feedback entries Â· Resolves:
  authoring-requests/2026-10-14-python-md-not-nested-in-feedbackchecks-example-has-its-hint-.md

### `taskActivity` patterns: Which Construct Fits? and Poll

- `Quiz: Which Construct Fits?` (`quiz_which_construct_fits`) and `Quiz, Poll` (`quiz_poll`) are
  now recognised patterns, so they no longer warn "not a recognised pattern". See the table in
  [badges.md](badges.md).
- Affects: all Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-14-taskactivity-patterns-which-construct-fits-and-quiz-poll.md

### Scratch: no fail while still building; starting backdrop; sprite library fits the screen

- **Still building.** A failing `after_block_placed` check no longer shows a fail or hint, or logs
  an attempt, while the blocks are unchanged since the task opened (starter or carried blocks,
  ignoring block ids and positions) or while a non-hat block sits loose on the canvas. `on_idle`
  feedback is held back the same way. Passes are never held back. Run and Check are unchanged. See
  [scratch.md](scratch.md#scratch-check-types) ("Still building").
- **`backdrops[].current: true`** sets the backdrop the Stage starts on (and returns to on Reset
  Stage). Without it the first backdrop is used, as before. Validation warns when more than one
  backdrop is `current` and errors when it isn't a boolean. The Builder's backdrop list has a
  **Start** choice. See [scratch.md](scratch.md#backdrop-object).
- **Sprite and backdrop library pickers** now open over the page, sized to the screen, so every
  item can be reached on small laptops, tablets and zoomed browsers. Nothing to author.
- Affects: scratch Â· Existing lessons: no changes needed; a lesson that reordered `backdrops` to
  get the right starting scene can restore its order and mark the scene `current: true` Â·
  Resolves: authoring-requests/2026-10-14-scratch-don-t-mark-work-wrong-while-the-workspace-is-unchang.md,
  authoring-requests/2026-10-14-scratch-sprite-library-student-can-t-scroll-to-the-bottom-in.md,
  authoring-requests/2026-10-14-scratch-task-choose-which-backdrop-the-stage-starts-on.md

### Tutors can see side-quests and the students on them

- A **ðŸ—ºï¸ Side-quests** panel under the task in the teacher's view lists the current task's
  side-quests (title, kind, explainer, starter code), each with **On it now**, **Done** and
  **Probably stuck** counts. Probably stuck: on it, and the last 2 Runs in a row hit an error,
  or no Run for 5 minutes. Clicking a count lists those students. Clicking a student, or the
  ðŸ—ºï¸ chip on their card, opens their StudentModal on a read-only **Side-quest** view (status,
  code, output, drawing or preview), with a Main task / Side-quest switch.
- Side-quest code now reaches the tutor: on every Run, and live while the tutor has that
  student open. This reverses the 2026-10-09 "status only" note. It is still never saved as the
  task's work and never feeds `carryCodeFrom`. No new lesson fields and no report changes.
- Authoring tip: the tutor reads each side-quest's `explainer` in the panel to help, so keep it
  clear about what "done" looks like. See [AUTHORING_GUIDE.md](AUTHORING_GUIDE.md#side-quests).
- Affects: python, turtle, html (sideQuests) Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-14-tutor-view-of-side-quests-what-each-task-offers-and-how-each.md

### "See an example" button for worked examples in explainers

- **New Markdown fence, ` ```example `.** It renders a button in the explainer; the button
  opens the example in a wide pop-up (a full-width sheet on phones), so the code no longer wraps
  in the narrow panel. First line: `example`, an optional language (`python`, `html`, `css`,
  `js`, `scratch`, `text`) and an optional `label="â€¦"` (the button text, default "See an
  example"). Lines before a `---` line are the intro (Markdown); the rest is the code:

  ````
  ```example python label="See an example"
  Here's the same Check â†’ Do â†’ Otherwise shape with different weather.
  ---
  weather = "sunny"
  if weather == "rainy":
      print("Grab your wellies!")
  else:
      print("Sunglasses on!")
  ```
  ````

  It works in any Markdown field (top-level only, not in a list or blockquote), including the
  Builder preview and topic cards. There is **no `example` task field**: the request suggested
  one, but a fence keeps it where it's read, can sit anywhere in the explainer and allows more
  than one. The guides v35 workaround (leaving the worked example out) can now be undone.
- **Tutor and report.** When a student opens one in a task's explainer in a live lesson, the
  tutor's card shows ðŸ” and the student modal "ðŸ” Opened example". The session report adds
  `exampleOpens` per student task (first open, time after the task started, number of opens) and
  `exampleOpenStudentCount` per task. See
  [markdown-renderer.md](markdown-renderer.md#worked-examples-see-an-example) and
  [session-reports.md](session-reports.md).
- **Validation warnings** for an example with no code, an unknown language, stray words on the
  first line (often an unquoted label), no closing fence, or more than 10 in one explainer. See
  [validation-errors.md](validation-errors.md).
- Affects: markdown, all Â· Existing lessons: no changes needed (optionally put worked examples
  back into Challenge explainers as ` ```example ` fences) Â· Resolves:
  authoring-requests/2026-10-14-see-example-button-in-explainers-that-opens-a-worked-example.md

### Keyboard: `type_code` and `falling_words` modes

- **`mode: type_code`** types whole blocks of real code. Each item has a multi-line `code`
  (â‰¤ 1000 characters, â‰¤ 30 lines, a YAML `|` block is easiest). Task fields: `language`
  (`python`, the default, or `html`: syntax colouring and the Tab width), `minAccuracy` (default
  `0.9` here) and an optional `targetCpm` (characters a minute; speed is always shown, checked only
  when set). Every typed character is marked right or wrong, newlines and indentation included.
  Enter types a newline with no auto-indent; at the start of a line Tab counts as 4 spaces
  (Python) or 2 (HTML), so Tab and spaces are both right. Needs a real keyboard (no on-screen
  keyboard). See [activities/keyboard.md](activities/keyboard.md#typing-code-type_code).
- **`mode: falling_words`** is a timed warm-up: `words` (code tokens with symbols and spaces are
  fine, â‰¤ 20 characters each, â‰¤ 100 words) fall and typing one exactly clears it. Points only, no
  lives; the round always runs for `durationSeconds` (15â€“300, default 60) and then completes.
  The task has **no `items`**. Respects reduced motion and pauses when the tab is hidden. Needs a
  real keyboard. See [activities/keyboard.md](activities/keyboard.md#falling-words-falling_words).
- **Results for typing history.** `type_text`, `type_code` and `falling_words` results all record
  `mode`, `accuracy`, `cpm`, `wpm`, `corrections`, `timeMs` and `done` (falling words adds
  `cleared`, `missed`, `score`); `type_text` gains `mode`, `cpm`, `corrections` and `timeMs`
  alongside its existing fields. Tutor cards read `2/3 done Â· 94% Â· 71 cpm` and `falling: 23
  cleared Â· 4 missed Â· 250 pts`. New validation messages are in
  [validation-errors.md](validation-errors.md) (Keyboard).
- Affects: keyboard Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-14-keyboard-type-code-mode-type-a-multi-line-block-of-real-code.md,
  authoring-requests/2026-10-14-keyboard-falling-words-mode-with-code-tokens.md

### Highlight a control: task `highlight` and the tutor's live Highlight menu

- **New optional task field `highlight`** (code tasks): pulses a ring around one control on each
  student's screen when the task opens, once per task, until they use it or for 20 seconds (a
  still outline with reduced motion). Write `highlight: green_flag` or
  `highlight: { target: green_flag }`. Targets: `run` and `stop` on Python, Turtle, Arcade and
  Electronics (one shared Run/Stop button), `run` on HTML, and on Scratch `green_flag` (or
  `run`), `stop`, `costumes_tab`, `sounds_tab` and `category:<name>` (`Motion`, `Looks`, `Sound`,
  `Events`, `Control`, `Sensing`, `Operators`, `Variables`, `My Blocks`; the palette scrolls to
  it). A control on a hidden tab pulses that tab instead.
- **Validation:** an unknown target for the task's own module (a composed lesson's `moduleType`)
  is an error, as is `highlight` on a quiz, information or activity task or on Filesystem or
  Desktop. `costumes_tab` / `sounds_tab` warn without `showCostumesTab` / `showSoundsTab`. The
  Builder sets it under Task options â†’ "Highlight a control"; `lessons capabilities` lists each
  module's `highlightTargets`.
- **Live:** tutors can pulse the same controls for the whole class ("Highlight Class" in the top
  bar) or one student (More â†’ Highlight in the student modal). Nothing to author.
- See [scratch.md](scratch.md#highlighting-a-control) and [lesson-schema.md](lesson-schema.md).
- Affects: python, turtle, html, arcade, electronics, scratch Â· Existing lessons: no changes
  needed Â· Resolves:
  authoring-requests/2026-10-14-highlight-a-scratch-ui-control-green-flag-stop-tabs-for-the-.md

### Name-tag panel: show what is in the variables (`showVariables`, `#@peek`, `variables_predicted`)

- **New task field `showVariables`** on Python and Turtle tasks, off unless set:
  `{ mode: view | predict | target, at: end | marker, hide: [names], predict: [names], target: { name: value } }`.
  The panel draws one name tag per variable (name, type label `text` / `number` / `true/false` /
  `list` / `dict` / `None`, value; text keeps its quotes; list tiles with indexes; dict rows;
  **Show all** for long values; "changed" marks on a second Run). Modules, functions, classes,
  dunder names, names imported from `turtle` and `hide` names are never shown.
  - `view`: the values after Run. `predict`: students type what each `predict` variable will
    hold **before** running; Run marks each âœ“ / âœ—. `target`: target tags turn green with âœ“ when
    the variable matches (display only â€” keep the `variable_*` checks for completion); a name not
    made yet reads "not made yet".
  - `at: marker` stops at a **`#@peek`** marker line: put `#@peek` on its own line just above the
    line to stop at. It is stripped like a `#>` line hint and follows its line through student
    edits; the panel shows the variables the first time the program is about to run that line,
    or the end of the run (with a note) when the line never runs.
- **New check `variables_predicted`** (`names` optional; default every `predict` name): passes
  when every prediction matches the value shown after Run, compared forgivingly by the value's
  type â€” text with or without quotes (capitals count), `5` = `5.0` but `"5"` â‰  `5`,
  `true`/`True`, lists and dicts written as Python. Predict mode only; validation rejects it
  elsewhere. `lessons test-checks` reports it as needing a run.
- **Variables after an error.** Python variables are now read at the end of a run even when it
  stops with an error (they were empty before). Completion still fails on an error; only feedback
  checks can notice.
- **Tutor and reports.** The tutor card shows a ðŸ·ï¸ chip (predictions typed / right, targets
  hit) and StudentModal shows the student's panel, predictions included as they type; Go Live
  shows the presenter's panel. Session reports add `predictions` per student task (first and
  latest revealed predictions, each right or not) and `predictionStudentCount`,
  `predictionFirstAllCorrectCount`, `predictionFirstByName` per task. The Builder has a
  **Name-tag panel** section. See [python.md](python.md#name-tag-panel-showvariables),
  [turtle.md](turtle.md#name-tag-panel-showvariables) and
  [session-reports.md](session-reports.md).
- Affects: python, turtle Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-14-p6-1-name-tag-panel-show-what-is-in-the-variables.md

## 2026-10-09

### Confidence checks are 1â€“10; tutors see unsubmitted short answers

- **Confidence 1â€“10 everywhere.** Every `quizType: confidence` task now shows ten buttons, red (1,
  ðŸ‘Ž) to green (10, ðŸ‘); one tap still submits. This includes lessons already published: there is
  nothing to change and no opt-in. There is **no `scale` field**: writing one gives the
  validation warning "â€¦ confidence checks always use 1 to 10, so scale is ignored". The tutor's
  card reads "N/10" and a **Class confidence** strip above the student grid counts how many
  chose each number. Session reports add `ratingScale: 10` (task summary and student task) and
  `ratingDistribution` has keys 1â€“10; a report without `ratingScale` is from before this change
  and was rated 1â€“5. See [quiz-tasks.md](quiz-tasks.md#confidence).
- **Live answer drafts.** In a live lesson the tutor sees what a student is typing into a short
  answer (open or checked) or the gaps of a typed fill-in-the-gaps before they submit: "âœï¸
  Typing, not submitted" on the card and in full in StudentModal. See-only. Drafts are never
  attempts, checks, `showResponses` entries or badge signals. The session report adds `lastDraft`
  for a student who never submitted. Nothing to author. See
  [quiz-tasks.md](quiz-tasks.md#live-drafts-what-the-tutor-sees-before-submit).
- Affects: quiz_confidence, quiz_short_answer, quiz_fill_blank Â· Existing lessons: no changes
  needed Â· Resolves: authoring-requests/2026-10-09-confidence-check-1-to-10-scale.md,
  authoring-requests/2026-10-09-tutor-sees-short-answer-text-as-the-student-types.md

### Session reports: tutor tile highlights (`tutorTileHighlights`)

- A tutor can now tap a tile (or an empty blank) on a student's Code Arrange, Match or Fill in the
  Gaps (drag mode) board in the student modal to outline it as "look again" on the student's
  screen, with an optional note. No new lesson fields; nothing to author.
- Session reports add `tutorTileHighlights[]` per student task: `{ targetId, tileId, note?, at }`
  (the blank or Match prompt, the tile in it, the tutor's note). Not attempts; completion is
  unchanged. Read many on one task as a sign the tiles or distractors confused students. See
  [session-reports.md](session-reports.md).
- Affects: code_arrange, quiz_match, quiz_fill_blank Â· Existing lessons: no changes needed Â·
  Resolves: authoring-requests/2026-10-09-tutor-highlights-a-wrong-tile-in-arrange-and-drag-and-drop.md

### New live badges ðŸ“– Word Smith and ðŸ¤© Emoji Artist; suggestions name their task

- ðŸ“– Word Smith (`word_smith`) is suggested when a student is right **first time** on every vocab
  task they have tried, and on at least `wordSmithMinTasks` (new `badgeOptions` key, default 2) of
  them. A vocab task is any **graded** quiz tagged `taskActivity: Quiz: Vocabulary Check` or
  `Quiz: Vocabulary Match`, whatever its `quizType`; one vocab task wrong first time rules the
  student out for the session. Tag vocab quizzes with one of those patterns for them to count.
- ðŸ¤© Emoji Artist (`emoji_artist`) is suggested the first time a student runs Python (or Turtle,
  Electronics) code with an emoji inside a string, or HTML with an emoji in its text or an
  attribute. Comments never count. No lesson fields; it works in tasks and sandboxes.
- Every badge suggestion in the tutor's panel now names its task (the title, "Sandbox" or
  "No task"), so a badge's reason no longer needs to quote the task title for the tutor to see it.
  See [badges.md](badges.md).
- Affects: badges, quiz_match, quiz_multiple_choice, quiz_fill_blank, quiz_short_answer, python,
  turtle, electronics, html Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-09-badge-suggestions-always-show-the-task.md,
  authoring-requests/2026-10-09-vocab-and-emoji-live-badges.md

### Side-quests for students who finish while the class waits (`sideQuests`)

- New optional field `sideQuests` on Python, Turtle and HTML code tasks: up to 3 side-quests, each
  `{ title, kind, explainer, starter }`. `title` (â‰¤ 60 characters) is required; `kind` is
  `challenge` (default), `debug` or `predict` and only picks the label and icon; `explainer` is
  Markdown; `starter` is the side-quest's own starting code (HTML: its `index.html`).
- Unchecked: no checks run, and the student marks each one done themselves. They unlock once the
  task's own check passes (so the task needs a `check`): live only while the class is still on
  that task, solo after a pass. Each runs in its own scratch editor and never changes the task's
  code or what `carryCodeFrom` copies into the next task. When the teacher moves on, the
  side-quest closes.
- Use them on tasks the class waits on (always Copy the Code; later tasks once the concept is
  taught). Practise the task's concept or an earlier skill, never the next task's content.
- The teacher sees "ðŸ—ºï¸ on side-quest n/m" on the card; the session report adds `sideQuests[]` per
  student task and `sideQuestStudentCount` / `sideQuestDoneCount` per task. New suggested badge
  ðŸ—ºï¸ Side Quester (`side_quester`) after `sideQuesterMinDone` (new `badgeOptions` key, default 2)
  side-quests marked done. On Scratch (and other modules) `sideQuests` is a validation warning and
  ignored. Builder: Task options â†’ **Side-quests**. See
  [AUTHORING_GUIDE.md](AUTHORING_GUIDE.md#side-quests).
- Affects: python, turtle, html, badges Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-09-side-quests-for-students-who-finish-a-code-task-while-the-cl.md

### Session reports: class task timeline, typing measures and time-on-task spread

- New top-level `taskTimeline: [{ taskId, startedAt }]`: every time the teacher moved the class
  onto a task, oldest first, **information tasks included** (consecutive repeats collapsed, a
  return to an earlier task adds an entry). Section times, skipped tasks (a jump) and the task the
  class was on at any minute can now be read from the report. Teacher-sandbox time sits inside
  the task the class left (see `teacherSandbox.visits`).
- New per-student `typing` on Python, Turtle and HTML code tasks (keyboard devices only):
  `{ charsTyped, activeTypingMs, charsPerMin, corrections, longestPauseMs, autocompleteAccepts,
  copyDistance? }`. Pastes and autocomplete never count as typed; a gap over 5 s ends a typing
  burst; `charsPerMin` is null under 5 s of typing; `copyDistance` (copyCode tasks only) is the
  edit distance from the copyCode at the student's first Run, ignoring trailing whitespace.
- Task summary adds `typingSummary` (`charsPerMin { medianPerMin, minPerMin, maxPerMin,
  studentCount }`, `correctionsMedian`) and, on graded tasks, `timeOnTaskSpread` (`medianMs`,
  `p90Ms`, `maxMs`, `studentCount`). Report only: nothing new on the teacher's live card.
- Reports from before 2026-10-09 lack all of these; each is omitted when empty. Field reference:
  [session-reports.md](session-reports.md) "taskTimeline" and "Typing".
- Affects: all (session reports), python, turtle, html Â· Existing lessons: no changes needed Â·
  Resolves:
  authoring-requests/2026-10-09-session-report-timeline-of-the-class-s-current-task-includin.md,
  authoring-requests/2026-10-09-session-report-per-student-typing-rate-corrections-and-copy-.md

### Code Arrange tile feedback (`distractors[].hint`, `wrongTiles`, `alsoAccepts`)

- New optional fields flag a tile the moment it is dropped into a blank where it is known to be
  wrong: the blank turns red and the hint shows under the line (no hover; works on touch). A
  distractor in any blank shows its `hint` (default "This piece doesn't belong in this
  program."); a tile in a blank's `wrongTiles: [{tileId, hint}]` shows that hint;
  `alsoAccepts: [tileId]` is never flagged in that blank. A `tileId` is a blank's id (its own
  tile) or a distractor's id. Nothing is ever marked right, and anything not listed is left to the
  run, so other valid arrangements still pass.
- Opt-in per task: a task with none of the three fields flags nothing. Completion is unchanged
  (Run against `check`; Run stays available whatever is flagged).
- Session reports: each flagged drop is a `tileMisses[]` entry per student task (not an attempt),
  summarised per task; every Code Arrange attempt now records its `placements` (blank id -> tile
  id) beside the submission. The new fields and `distractors` are sealed with `lines`.
- Validation warns when a `wrongTiles`/`alsoAccepts` id isn't in the task's pool, or a tile is in
  both lists for one blank. The Builder has a hint box per distractor and a **Tile feedback** list
  per blank. See [lesson-schema.md](lesson-schema.md) "Tile feedback" and
  [session-reports.md](session-reports.md).
- Affects: code_arrange, python, html Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-09-tile-level-feedback-for-code-arrange-flag-known-wrong-tile-p.md

### Text checks need an `operator`

- A text-comparing check (`output`, `code`, `answer`, element value, file content, â€¦) written
  with a `value` but no `operator` used to fail every time, even on matching output, while
  `lessons validate` and the Builder accepted it. Validation now rejects it (`Task â€¦ has a check of type
  output with no operator â€¦`), and publishing is blocked until it has one.
- Already published lessons with such a check now compare with `contains` instead of always
  failing. The Builder's check editor shows `contains` for them and writes `operator: contains`
  into the task when it's opened, so the stored check matches what the author sees.
- Affects: python, html, turtle, arcade, electronics, filesystem, desktop, code_arrange, quiz Â·
  Existing lessons: no changes needed (a sweep of all 79 published lessons on 2026-10-09 found no
  check without an operator; re-validate local YAML sources to catch any) Â· Resolves:
  authoring-requests/2026-10-09-output-check-with-no-operator-never-passes-and-validation-does.md,
  authoring-requests/2026-10-09-builder-check-editor-shows-contains-when-the-check-has-no-op.md

### Code Arrange indent mode (`arrangeMode: indent`)

- New Python mode for `code_arrange`: the lines are fixed in order and the student only sets how
  far each one is indented (drag it sideways, its â† â†’ buttons, or â† â†’ on the keyboard). Run
  assembles the program at the chosen depths (4 spaces per step) and runs it through the normal
  pipeline, so `check`, `feedbackChecks` and `code_structure` work as for any arrange task.
- Lines are `{ id, code, depth, start?, locked? }`: `code` has no leading spaces, `depth` (0â€“4) is
  always the correct depth, `start` is where a line begins (default 0) for "fix the indent" tasks,
  and `locked: true` fixes a line at its depth. No `parts`, `distractors` or HTML in this mode.
- Coloured block brackets as in the Python editor (`showBlocks: false` hides them). The teacher's
  card shows "2/5 lines moved". The Builder's Arrange composer has an **Arrange mode** choice;
  switching keeps the program. See [lesson-schema.md](lesson-schema.md) "Indent mode".
- Affects: code_arrange, python Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-08-indent-mode-for-code-arrange-lines-fixed-in-order-student-se.md

## 2026-10-08

### Block brackets in the Python editor (`showBlocks`)

- The Python editor (also in Turtle, Arcade Kit and Electronics MicroPython tasks) now draws a
  coloured bracket beside the lines each `:` line controls, and colours that colon to match. The
  colour follows the header's depth, so `elif`/`else` share their `if`'s colour, and the bracket
  sits at the indent itself, so depth doesn't rely on colour alone. A header whose body isn't
  indented gets no bracket.
- On by default. Students and tutors can hide them with the editor's **Blocks** button
  (remembered on that device). New optional task field `showBlocks: false` hides the brackets and
  the button for that task; the Builder's **Block brackets** checkbox sets it. Non-boolean
  values fail validation. See [python.md](python.md).
- Affects: python, turtle, arcade, electronics Â· Existing lessons: no changes needed (brackets
  appear automatically; add `showBlocks: false` only where a task should go without them) Â·
  Resolves: authoring-requests/2026-10-08-show-indentation-depth-in-the-python-editor-indent-guides-or.md

## 2026-10-05

### 12 new tutor-only badges: confidence, sharing and code craft

- Confidence: `honest_check_in` (ðŸŒ¡ï¸ Honest Check-in), `brave_coder` (ðŸ¦ Brave Coder),
  `growing_coder` (ðŸŒ± Growing Coder), `comeback_coder` (ðŸ” Comeback Coder).
- Sharing: `show_and_tell` (ðŸŽ¤ Show and Tell), `great_answer` (ðŸ’¬ Great Answer),
  `code_teacher` (ðŸ§‘â€ðŸ« Code Teacher), `teacher_trap` (ðŸ•µï¸ Teacher Trap).
- Code craft: `tidy_coder` (ðŸ§¹ Tidy Coder), `edge_explorer` (ðŸ”¦ Edge Explorer),
  `finisher` (ðŸ Finisher), `careful_checker` (ðŸ§· Careful Checker).
- Tutor-only: tutors award them by hand (student modal â†’ More â†’ ðŸ… Award badge), they are
  never suggested, and they can't be named in `badgeHints.suggest`. Honest Check-in may later gain
  a suggestion rule the tutor confirms. See [badges.md](badges.md).
- Affects: all Â· Existing lessons: no changes needed Â· Resolves: authoring-requests/2026-10-02-12-new-tutor-only-live-badges-confidence-sharing-code-craft.md

### `lessons validate` catches Firestore's 20-level nesting limit; prebuilt stacks stored as text

- A lesson nested deeper than Firestore allows used to pass validation and then fail on save with
  `Input object is deeper than 20 levels`. The shared validator (CLI and Builder) now measures the
  lesson **as it will be stored** and reports an error naming the task, its title and the deepest
  path, e.g. `Task 15 ("Title") is nested 24 levels deep at tasks[14].sprites[0]â€¦`. See
  [validation errors](validation-errors.md#lesson-envelope).
- `prebuiltStacks[].stack` (on a task and on each code stage) is now saved as JSON text and parsed
  back on read, like `starterBlocks` / `completeBlocks`, so a long prebuilt stack no longer hits
  the limit. Authors still write the stack as an object; stacks stored as objects still load.
  [scratch.md](scratch.md#populated-block-state-json) no longer calls a stack "one shallow block".
- Affects: scratch, cli, all Â· Existing lessons: no changes needed (a lesson that failed to save
  because of a long prebuilt stack can now be republished as it is) Â· Resolves:
  authoring-requests/2026-10-04-lessons-validate-should-catch-firestore-s-20-level-depth-lim.md

### `lessons test-checks --cases` skips checks that need a run instead of failing them

- In `--cases` mode, `output`, `output_not_empty`, `output_empty`, `output_line_count`,
  `code_no_error`, `variable_*`, Turtle and HTML element checks (and checks that read
  Filesystem / Desktop / circuit / answer state) are now reported per check as `skipped` with a
  reason instead of a false `fail`. Completion is judged on the source checks alone; it reads
  `skipped` when every completion check needs a run, and a `skipped` completion is not a mismatch.
  A task with Python `tests` is skipped entirely, as at runtime. The output gains
  `actual.checks`, `skippedFeedback`, and `summary.skipped` / `summary.skippedRuntimeChecks`.
  See the [Quick Start](AUTHORING_GUIDE.md).
- Affects: cli, python, html, turtle Â· Existing lessons: no changes needed; drop any stripped
  "source-checks-only" lesson copies made to work around the old false failures Â· Resolves:
  authoring-requests/2026-10-04-lessons-test-checks-should-skip-runtime-checks-instead-of-fa.md

### Docs: which hint shows when Python code can't run

- New subsection [When the code can't run (SyntaxError)](AUTHORING_GUIDE.md#when-the-code-cant-run-syntaxerror):
  the task always fails, but `feedbackChecks` and `code` checks are still evaluated against the
  source (so a regex feedback check for a syntax slip does fire), `code_no_error` and `variable_*`
  checks fail, and output checks are compared against the error message. Order completion checks
  so the hint you want for broken code comes first. No behaviour change.
- Affects: python Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-04-document-whether-source-code-checks-evaluate-python-code-tha.md

### Docs: shared asset CLI â€” `showInEditor`, replace vs append, multi-costume presets

- [lesson-assets-cli.md](lesson-assets-cli.md#shared-lesson-type-assets) now says that
  `assets upload-type` stores `showInEditor: false` (Scratch never reads it, so preset costumes
  are unaffected; Arcade needs **Web editor** ticked), that `set-default-sprites` and
  `set-default-sounds` **replace the whole list** while `upload-sound` / `upload-backdrop` append,
  and to fetch the current list with `assets list-type scratch` first.
  [scratch.md](scratch.md#a-multi-costume-preset) gains a worked multi-costume `defaultSprites`
  preset using uploaded shared images (use full `https://` URLs). No behaviour change.
- Affects: scratch, arcade, cli Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-04-lesson-assets-cli-md-upload-type-showineditor-default-set-de.md

### Docs: Markdown renderer reference fences fixed

- An unbalanced code fence in [markdown-renderer.md](markdown-renderer.md) swallowed the
  "Scratch Blocks (fenced)", block colour, value pill, shape and maintenance sections into one code
  block. They now render as normal sections. No renderer change.
- Affects: markdown Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-04-markdown-renderer-md-broken-code-fence-swallows-the-scratch-.md

### Optional `lessonNumber` orders lessons within a level

- New optional lesson-envelope field `lessonNumber`: a positive whole number giving the lesson's
  position in its level. Every lesson list (Admin, the Builder's "Open from Firestore" picker
  and `lessons list`) now sorts within a level by `lessonNumber`, unnumbered lessons after
  numbered ones by title, and shows it next to the title (`9 Â· Boolean Flags`). The classroom
  header shows `Lesson 9` beside the level badge.
- A Solo Challenge (`companionOf`) needs no number: it sorts straight after its parent. Give a
  Solo Project the number of the lesson it follows; on a shared number the lesson without
  `soloOnly` comes first, then its companion, then the `soloOnly` lesson.
- `lessons validate` and the Builder reject `0`, negatives, decimals and strings. Like task
  `intent`, a save or upsert that leaves `lessonNumber` out keeps the stored number;
  `lessonNumber: null` clears it. Set it in the Builder's new "Lesson number" field.
- `lessons list` (JSON and YAML) now includes `lessonNumber`, `soloOnly` and `companionOf` for
  every lesson, in the new order; `lessons get` includes `lessonNumber` (`null` when unset).
  See "Lesson Numbers" in [lesson-schema.md](lesson-schema.md).
- Affects: all, cli Â· Existing lessons: no changes needed (add `lessonNumber` to set list
  order) Â· Resolves: authoring-requests/2026-10-05-lesson-number-field-lessonnumber-that-sorts-lessons-within-a.md

### New `run_attempted` check for demo tasks

- Demo tasks (Complete Example, Visual Fun Application: "press Run and watch") can now require
  that the student actually ran the code. `check: { type: run_attempted }` passes once the student
  presses **Run** (Python, Turtle, Electronics, HTML), **Run game** (Arcade Kit) or the **green
  flag** (Scratch â€” clicking a single script does not count). Any run counts, even one that
  errors or that the student stops; once passed the task stays complete.
- Optional `requireSuccess: true` also requires the run to finish without an error. Honoured in
  Python, Turtle and Electronics; ignored in Arcade, HTML and Scratch (a validator warning).
- Composes with other completion checks in a list (all must pass); mixed with any other check an
  erroring run fails as before. It is a completion check only: rejected as a feedback check, in
  submit mode, on Filesystem/Desktop (no Run button) and as a Scratch `after_block_placed` check.
  It never passes without a run (`lessons test-checks` reports `fail`, Scratch verification
  `skipped`, the auto-check on leave **not run**). The Builder offers it as a **Run** check.
- Example:

  ```yaml
  - title: ðŸŽ® Watch It Move
    taskActivity: Code Task, Complete Example
    starterCode: |
      import turtle
      for side in range(4):
          turtle.forward(100)
          turtle.left(90)
    check:
      type: run_attempted
      hint: Press **Run** to see the program work.
  ```

  Reference: [python.md](python.md#run-attempted-check-run_attempted); per-module notes in
  `turtle.md`, `arcade.md`, `electronics.md` and `scratch.md`.
- Affects: python, turtle, arcade, electronics, html, scratch, cli Â· Existing lessons: no changes
  needed (checkless demo tasks can add `check: { type: run_attempted }`) Â· Resolves:
  authoring-requests/2026-10-04-run-attempted-completion-signal-for-demo-mode-tasks.md

## 2026-10-04

### Scratch `audio` sounds play from Firebase Storage and any other host

- Sprite sounds with an `audio` file were silent when the file lived in Firebase Storage (for
  example `/assets/shared/...` or an uploaded lesson asset): the bucket sent no CORS headers, so
  the browser blocked the download. The bucket now allows the app's origins, and a file on a host
  without CORS falls back to plain `<audio>` playback, so `start sound`, `play sound until done`
  and `stop all sounds` work either way. No field changes.
- Affects: scratch Â· Existing lessons: no changes needed Â· Resolves: none

## 2026-10-02

### Peer help: optional `peerHints` on code tasks

- In a live lesson a stuck student can now let a classmate who finished the task help them. The
  teacher checks the work and offers it, and a finished student marks lines ðŸ‘/ðŸ‘Ž and sends
  preset hints (ðŸ’¡) on a line. Neither student sees the other's name.
- New optional task field `peerHints`: up to 6 short strings (60 characters each) that a helper
  can send on this task. Helpers see at most 6 hint cards: the lesson's first, then the
  platform's. They reach the stuck student without the teacher checking each one, and helpers
  can be 9, so write them as a few kind, general words ("Did you use a loop?"), never the
  answer. Not valid on `quiz` or `information` tasks. See [lesson-schema.md](lesson-schema.md).
- Peer help works on Python, Python Turtle, HTML and Scratch tasks (Scratch: feedback on scripts).
- Session reports gain `peerHelp[]` (see [session-reports.md](session-reports.md#peerhelp)).
- ðŸ¤ Helpful Coder is no longer tutor-only: it is suggested (never auto-awarded) when a stuck
  classmate found a student's peer help useful. It still can't be named in `badgeHints.suggest`;
  `badgeHints.suppress: [helpful_coder]` now works on a task. See [badges.md](badges.md).
- Affects: python, turtle, html, scratch Â· Existing lessons: no changes needed Â· Resolves: none

### Open short answers: the teacher can show chosen answers on the presentation window

- New fields on an open `short_answer` quiz (no `check`): `showResponses: teacher_picks` gives
  each student card a **ðŸ“º Show** button in a live lesson, and the picked answers replace the
  answer box on the presentation window. `anonymiseResponses` (default `true`) shows them
  without names; `false` shows names by default. The teacher can turn a name on or off per
  answer either way. Students' screens don't change. See
  [quiz-tasks.md](quiz-tasks.md#showing-answers-on-the-presentation-window).
- Validation rejects `showResponses` on a short answer with a `check` (graded answers are never
  broadcast), a value other than `teacher_picks`, and a non-boolean `anonymiseResponses`.
- Session reports: the task summary gains `shownResponses[]` (`studentLabel`, `text`,
  `showName`, `shownAt`, `hiddenAt`). See
  [session-reports.md](session-reports.md#ungraded-tasks).
- Affects: quiz_short_answer Â· Existing lessons: no changes needed Â· Resolves: authoring-requests/2026-10-02-open-short-answer-teacher-shows-chosen-answers-on-the-presen.md

### New tutor-only badge: ðŸ¦¸ Independent Coder

- `independent_coder` (ðŸ¦¸ Independent Coder): for a student who worked problems out on their own,
  trying things and using hints and the Topic Library before asking for help. Tutor-only: tutors
  award it by hand, it is never suggested, and it can't be named in `badgeHints.suggest`. A suggestion rule may come later, once a "help requested" signal exists. See
  [badges.md](badges.md).
- Affects: all Â· Existing lessons: no changes needed Â· Resolves: authoring-requests/2026-10-02-new-tutor-only-live-badge-independent-coder.md

### Scratch: per-sprite sounds, and Costumes / Sounds tabs

- Sprites take an optional `sounds: [{ name, synth } | { name, audio }]` list. `synth` is one of
  18 built-in sounds (`pop`, `meow`, `click`, `chime`, `boing`, `laser`, `coin`, `jump`,
  `power-up`, `game-over`, `beep`, `buzzer`, `bell`, `drum`, `snare`, `whoosh`, `splash`,
  `zap`); `audio` is an audio file path resolved like a costume image. The sound blocks'
  dropdown lists the sprite's own sounds. Without `sounds`, a sprite keeps the old four
  (`pop`, `meow`, `click`, `chime`). See [scratch.md](scratch.md#sounds).
- New task toggles, all off by default: `showCostumesTab`, `showSoundsTab`, `allowAddCostume`
  (emoji or admin-library costumes), `allowAddSound` (synth sounds or admin sound files).
  Students may add to any sprite; additions are saved with their work. See
  [scratch.md](scratch.md#costumes-and-sounds-tabs).
- New admin library `lessonTypeAssets/scratch.defaultSounds` (`{ id, name, audio }`), with CLI
  `node cli/cli.mjs assets upload-sound scratch <file>` and `node cli/cli.mjs assets set-default-sounds scratch
  [file]` (`assets` is a top-level command; corrected 2026-10-16). `node cli/cli.mjs assets list-type scratch` now returns `defaultSounds` alongside `defaultSprites` / `defaultBackdrops` (`[]` when none), so check it before asking for a new sound file.
- Affects: scratch, cli Â· Existing lessons: no changes needed Â· Resolves: authoring-requests/2026-10-02-assets-list-type-scratch-include-defaultsounds.md

## 2026-10-01

### Moving the class on auto-checks unpassed tasks; it no longer counts as complete

- When the teacher moves a live class to another task, each student who hasn't passed the graded
  task being left has their current work graded **without running it** and the verdict logged for
  the session report: Correct (auto-checked) `auto_passed`, Incorrect (auto-checked)
  `auto_failed`, or Not run `auto_not_run`. New per-student `autoCheck` and summary
  `autoPassedCount` / `autoFailedCount` / `autoNotRunCount` fields. See
  [session-reports.md](session-reports.md#auto-check-on-leave).
- Only checks a run can't change are judged (`code`, `code_structure`, filesystem, desktop,
  `input_*`, electronics circuit checks, Scratch `block_used` / `blocks_in_order` /
  `block_count`). A task whose checks include `output*`, `code_no_error`, Python variable,
  Turtle, HTML element or Scratch run-time checks, or Python `tests`, is "not run" unless one of
  its static checks already fails. Authors who want move-on grading for a task should include a
  static check (for example a `code` check) alongside its output checks.
- Being moved on past a graded code task without passing it (a class-advance override) **no
  longer counts as complete** in `completed` / `completedCount` / `completionRate`; a tutor's hand
  pass still does. Overrides now carry `source: teacher | class_advance`. Check-less code tasks,
  information tasks, quizzes and activities are unchanged (moved past, they still count as
  complete).
- Affects: all Â· Existing lessons: no changes needed Â· Resolves: none
### Poll quiz (`quizType: poll`) and live class polls in the session report

- New quiz sub-type `quizType: poll`: an opinion question with 2 to 6 `options` (`id`, `text`),
  never marked. Any choice completes the task and students can change it. In a live lesson a
  student sees the class split (percentages, never who chose what) once they have chosen, and the
  presentation window shows it live; set `showResults: false` to keep it teacher-only. No
  `check`, `answer:` or option `feedback` (a `check` is a validation error).
  See [quiz-tasks.md](quiz-tasks.md#poll) and the new poll rows in
  [validation-errors.md](validation-errors.md).
- Its `taskSummary` entry reports `respondedCount` and `optionDistribution`
  (`[{ id, text, count }]`, each student's latest choice), like other ungraded tasks.
- Session reports gain a top-level `polls[]`: the teacher's ad-hoc live polls from the new
  **ðŸ“Š Poll** button (question, options with counts, each student's final answer, who didn't
  answer, times). Their results are public by default (live on the presentation, and on a
  student's screen once they have voted) unless the teacher ticks "Keep results private". See [session-reports.md](session-reports.md#polls). Lessons don't author these.
- Affects: quiz_poll, all Â· Existing lessons: no changes needed Â· Resolves: none

### Seven new live badges; `earlyBirdMinutes`; Code Arranger hints

- New rule-backed badges: ðŸ§© **Code Arranger** (`code_arranger`, auto-awardable: first in class
  right first time on any Arrange task, whatever its `taskActivity`), âœ¨ **Autocomplete Ace**
  (`autocomplete_ace`: accepted a code-editor autocomplete suggestion) and ðŸ¦ **Early Bird**
  (`early_bird`: joined at least `earlyBirdMinutes` before the tutor pressed Start).
- New tutor-only badges: ðŸ™‹ Great Question, ðŸ¹ Sharp Shooter, âœï¸ Word Wizard, ðŸŽ¨ Design Master.
- New `badgeOptions.earlyBirdMinutes` (default `5`, a number of minutes above 0).
- `badgeHints.suggest` can now name `code_arranger` (to treat a non-Arrange task as its trigger),
  and `badgeHints.suppress` can name `code_arranger` or `autocomplete_ace` (Early Bird isn't tied
  to a task, so suppressing it does nothing). See [badges.md](badges.md).
- Affects: all Â· Existing lessons: no changes needed Â· Resolves: none

### Session report field reference

- New [session-reports.md](session-reports.md): every field a session report's YAML can contain
  (path, meaning, units, when it's present or omitted, date added), including activity summary
  fields (`pairFailures`, `blankFailures`, `ratingDistribution`, `avgItemProgress`).
- Explains the derivations that surprise reviewers: `attempts` and `avgAttempts` count identical
  resubmissions (`retries`); `completionRate` includes overrides; `overridden_failed` is written
  automatically for every unpassed student when the teacher moves the class on, not only by a
  tutor; a support reveal can attach to a task with no `check`; there is no `revealCount`.
- Documents lesson-level `teacherFeedback` (one per session run, on that run's report; absent
  after **End & Go to Home**) and per-task `taskSummary[].teacherRating`, and how both differ from
  the [feedback CLI](feedback-cli.md)'s lesson feedback.
- From now on, a change to the report's output updates that page and adds an entry here.
- Affects: all Â· Existing lessons: no changes needed Â·
  Resolves: authoring-requests/2026-09-30-document-the-session-report-schema-including-teacherfeedback.md

### Multi-group Draft example; recap `leftContent` is a single heading

- [AUTHORING_GUIDE.md](AUTHORING_GUIDE.md#draft-lessons) has a second Draft example: an
  introduction, two groups, code tasks with intent, quizzes, an activity and a recap, with
  `taskActivity` across the Glossary patterns.
- Recap `leftContent` (the purple left pane) is canonically a **single `## ` heading**
  (`leftContent: "## What we covered"`), with the recap body in `explainer`. An `introduction`
  ignores both `leftContent` and `explainer`: it shows the lesson's title, level and description.
  See [lesson-schema-yaml.md](lesson-schema-yaml.md#information-task-fields).
- Affects: all Â· Existing lessons: recaps whose `leftContent` holds plain text or a body should
  move to a single `## ` heading, with the body in `explainer` (they still render as before) Â·
  Resolves: authoring-requests/2026-09-30-authoring-guide-draft-lessons-add-a-multi-group-draft-exampl.md

### Arcade palette hex values

- [arcade.md](arcade.md#palette) lists each palette colour's hex. The palette is exactly the
  standard PICO-8 16-colour palette; `white` is the warm `#fff1e8`, not `#ffffff`, which matters
  when an image-generation prompt must match the game window.
- Affects: arcade Â· Existing lessons: no changes needed Â·
  Resolves: authoring-requests/2026-09-30-arcade-md-palette-section-should-list-each-colour-s-hex-valu.md

### Session reports: each student's first join, task at join and rejoins

- Each `students[]` entry in a session report now carries `joinedAt` (the student's first join,
  ms, never overwritten), `joinedAfterMs` (how long after the session started, clamped to 0 for a
  waiting-room join), `joinedAtTaskId` (the class's current task at that moment) and `rejoins:
  [{ at, taskId }]` (each later name entry or page reload back into the session, oldest first; at
  most the latest 20). Untouched tasks before `joinedAtTaskId` mean "not present yet", not
  "skipped".
- Reports from sessions before 2026-10-01 lack these fields; any of them is also omitted when
  unknown (no session start, no rejoins, a student the teacher removed).
- Affects: all (session reports) Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-10-01-session-report-per-student-join-time-and-task-at-join.md

### `code_structure` check: Python nesting (`nested_in`, `directly_nested_in`, `not_nested_in`)

- New Python check `type: code_structure` with `operator` (`nested_in` | `directly_nested_in` |
  `not_nested_in`, required), `inner` and `outer`. It reads indentation, which `code` checks
  can't see, so a nested `if` no longer passes the same checks as two sibling `if`s or an `elif`
  lined up with the outer `if`.
- `inner` / `outer` are whole lines, matched ignoring spacing and case, with `*` wildcards. Every
  operator fails when no line matches `inner`.
- Needs no run: works in submit mode, in feedback checks (including `show: on_idle`), in
  `code_arrange` tasks with `moduleType: python`, and in `lessons test-checks`. The Builder offers
  it as Code â†’ Structure (nesting) on Python tasks.
- See [python.md](python.md#code-structure-checks-code_structure).
- Affects: python, code_arrange Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-09-30-python-check-that-can-see-indentation-nesting-depth.md

### Scratch block checks accept one of several opcodes

- `block_used`, `block_run`, `block_count` and each `blocks_in_order` sequence item can give
  `opcode` a list, so any one of several equally-correct blocks counts. Short form:
  `opcode: [motion_turnright, motion_turnleft]`, where the check's (or item's) `fieldValues`
  apply to whichever block matched. Long form: a list of `{ opcode, fieldValues }` entries, each
  with its own values. A plain string works exactly as before.
- In `blocks_in_order`, put the list under the item's `opcode:` (`- opcode: [a, b]`). A bare
  list as the item is rejected, because lessons can't store a list inside a list.
- `block_count` adds up the blocks of every listed opcode and, as before, ignores `fieldValues`.
  `block_run` passes when any listed block ran.
- Validation rejects an empty list or a malformed entry. It warns when a shared `fieldValues`
  key isn't an input of every listed block, and when a `block_count` entry has `fieldValues`.
  The Builder shows a list as "any of: â€¦" and leaves it alone; edit it in YAML. See
  [scratch.md](scratch.md#one-of-several-opcodes).
- Affects: scratch Â· Existing lessons: no changes needed Â·
  Resolves: authoring-requests/2026-09-30-scratch-block-checks-that-accept-one-of-several-opcodes.md

### Scratch checks verified per check by `test-checks` and `validate`

- `lessons test-checks lesson.yaml` with **no `--cases`** now verifies every Scratch task (picked
  by each task's own module, so composed lessons work). Each completion and feedback check is
  evaluated against the task's `completeBlocks`, its starter and each Complete-role code stage,
  with a per-check `pass`/`fail` (plus `sprite`, `reason` and `actual` blocks on a fail) and
  feedback `fires`/`silent`. Run-time checks (`sprite_property*`, variables, costumes,
  `block_run`) are reported as `skipped`. It warns when a Complete stage fails a check, a
  feedback check fires on a Complete stage, the starter already passes, or a Debug Code Task's
  blocking feedback checks all stay silent on the starter. `--task <id>` limits it to one task.
  See [scratch.md](scratch.md#verifying-scratch-checks).
- `lessons validate` (and the Builder) warn `Task â€¦ complete solution fails a block check â€”
  review the complete blocks` and `Task â€¦ starter already passes every completion check â€” â€¦`.
  See [validation-errors.md](validation-errors.md#warnings-about-the-solution).
- Affects: scratch, cli Â· Existing lessons: no changes needed (validate may now warn on Scratch
  lessons whose Complete stage fails a check) Â· Resolves:
  authoring-requests/2026-09-30-scratch-check-verification-per-check-results-from-validate-o.md

### Which hint is shown: one documented rule, Scratch now follows it

- New [Which hint is shown](AUTHORING_GUIDE.md#which-hint-is-shown) section: only one hint is
  shown per attempt. A matched blocking feedback check's hint wins; then, if the completion checks
  failed, the highest-priority matched feedback check's hint; otherwise the first **failed** entry
  in the `check` list that has a `hint`; otherwise the generic "Not quite, try again!" banner.
  Order completion checks most-specific-first (or give each a hint), and use `feedbackChecks`
  with `priority` for misconception-specific hints.
- Scratch now matches Python/HTML: it no longer falls back to the first check's hint when no
  failed check has one (that could be a check the learner had already passed), and while the
  learner is placing blocks only an `after_block_placed` check that has definitely failed can
  supply the hint. Run-time checks (`block_run`, `sprite_property`, â€¦) only contribute hints
  after Run. See [scratch.md](scratch.md).
- Affects: all, scratch Â· Existing lessons: no changes needed (Scratch lessons that relied on a
  passed check's hint now show the generic banner) Â· Resolves:
  authoring-requests/2026-09-30-document-which-hint-shows-when-several-completion-checks-fai.md

### Scratch: typing in a text field no longer logs an attempt per keystroke

- On Scratch tasks with a text field (a Say message, for example), each character typed was
  checked and logged as a separate attempt (`h`, `ha`, `hav`, â€¦), inflating attempt counts and
  awarding the Persistence badge too easily. Checks now run, and one attempt is logged, when the
  field edit is committed (the learner leaves the field or presses Enter), with the final text.
  Placing, moving or deleting a block still runs checks as before. See
  [scratch.md](scratch.md#scratch-check-types).
- Session reports from before this fix overcount attempts on Scratch tasks with a text field;
  discount their attempt counts and Persistence badges when judging task difficulty.
- Affects: scratch Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-09-30-scratch-text-field-typing-logs-a-new-attempt-on-every-keystr.md

### Code Arrange: HTML entry file must be a starter file; solutions are checked

- An HTML `code_arrange` task whose `entryFile` is not one of its `starterFiles` now fails
  validation (`Task â€¦ entryFile "â€¦" is not one of its starter files`). Before, the assembled tiles
  were silently dropped and the preview stayed blank.
- Validation (CLI `lessons validate` and the Builder) now assembles the authored solution and
  warns when it fails the task's own `code` checks, or, for Python, when a line after a block
  opener (`â€¦:`) isn't indented. `output` and element checks still need a real run and aren't tried.
- Classroom fixes with no authoring change: a tutor's **Edit answers** applies once, to the task it
  was made on; tiles a task no longer has are ignored (the board isn't "complete" with them); Run
  stays disabled with a message when Python failed to load. See
  [lesson-schema.md](lesson-schema.md#code-arrange-task-fields) and
  [validation-errors.md](validation-errors.md#code-arrange-tasks).
- Affects: code_arrange Â· Existing lessons: html arrange tasks whose entryFile isn't a starter
  file now fail validation; solutions failing their own code checks warn Â· Resolves: none

### Code Arrange attempts always record the assembled program

- A `code_arrange` Run now always runs, and logs, the program assembled from the tiles. Before,
  the code behind the board could be reset to empty while the tiles stayed placed (loading a task
  in a live session, a late reconnect, a tutor's **Start again**), so the attempt was logged with
  an empty `submission` and failed. A tutor's reset now clears the tiles too (or fills in the
  answer for **Complete**).
- [lesson-schema.md](lesson-schema.md#code-arrange-task-fields) now says what an arrange attempt
  records: the assembled program text as `submission`, identical re-runs counted as retries.
- Affects: code_arrange Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-09-30-code-arrange-attempts-recorded-with-an-empty-submission-then.md

### Badge Summary title shown exactly as written

- The Badge Summary task (`informationType: badges`) no longer adds ðŸŽ–ï¸ in front of its `title`,
  so an emoji-first title no longer shows two emojis. The title (and the first line of **Copy
  class summary**) is shown exactly as written; with no title the default is
  "ðŸŽ–ï¸ Today's Coding Moments". See [badges.md](badges.md#badge-summary-task).
- Affects: badges Â· Existing lessons: Badge Summary tasks whose title has no emoji now show
  none â€” add one if wanted Â· Resolves: none

### Line hints: a trailing marker gets its own empty line

- A line-hint marker with nothing after it (`#> â€¦` / `<!--> â€¦ -->` as the last line of the code,
  a stage or a file) now shows on a **new empty last line** instead of beside the last line of
  code, so `#> Write your code here` at the end marks where the student starts typing. No extra
  blank lines are needed (YAML `code: |` strips them anyway).
- The validator warning `Task â€¦ has a line hint with no line after it â€¦` is removed.
- The editor's cursor now sits at the end of a hinted line (column 0 on an empty one) rather than
  floating out next to the hint text.
- Affects: python, turtle, html Â· Existing lessons: no changes needed Â· Resolves: none

## 2026-09-30

### Badge hints in the Builder; Admin catalogue badges

- The Builder task editor has a **Badge hints** field (Authoring metadata, every task except
  information tasks) that edits `badgeHints.suggest` and `badgeHints.suppress` with only the ids
  validation accepts, and notes which badges the task's `taskActivity` pattern already triggers.
  The YAML field is unchanged. See [badges.md](badges.md#badgehints).
- Admins can add manual-only badges in Admin Portal â†’ Badges. They are awarded by tutors only;
  lessons can't name them in `badgeHints`. See [badges.md](badges.md#admin-catalogue-badges).
- Affects: all Â· Existing lessons: no changes needed Â· Resolves: none

### Badge Summary information task (`informationType: badges`)

- New information type `badges`: "Today's Coding Moments". In a live session each student sees
  their own badges as stickers, then the class wall grouped by badge (names only, no counts); the
  teacher sees a projector-friendly wall with **Copy class summary**. The `explainer` is optional
  and shows above the wall. Usually the last task.
- Solo learners skip it, exactly as if it were `taskMode: live`; no `taskMode` is needed. See
  [badges.md](badges.md#badge-summary-task).
- Affects: all Â· Existing lessons: no changes needed Â· Resolves: none

### `taskActivity` patterns are read; `badgeOptions` and `badgeHints` for live badges

- `taskActivity` stays free text, but the platform now reads the Lesson Format Glossary pattern it
  names (`src/shared/taskActivity.js`; `lessons capabilities` â†’ `taskActivity`). An unrecognised
  pattern is a **warning**, never an error. Case, spacing and `,` vs `:` don't matter.
- The coming live badges use the pattern: a `Debug Code Task` can suggest ðŸ› Bug Hunter, a
  `Copy the Code` task ðŸ“‹ Code Builder, `Quiz: What Is the Error?` / `Quiz: Fix a Common Bug`
  ðŸ” Code Detective, and a `Challenge (Open-Ended)` ðŸ”“ Challenge Solver. Those tasks need a `check`.
- New optional envelope field `badgeOptions` (`quizMasterThreshold`, `quizMasterMinQuizzes`,
  `persistenceMinFails`, `readyToCodeSeconds`) and per-task `badgeHints` (`suggest`, `suppress`).
  Lessons never define badges. See [badges.md](badges.md).
- Affects: all, cli Â· Existing lessons: no changes needed (fix any `taskActivity` the validator
  warns about) Â· Resolves: none

## 2026-09-29

### Mac and Chromebook keys and right-click

- Keyboard prompts, hints and the key picture name keys as the student's computer does (Mac
  **delete** for Backspace and **fn + delete** for Delete, **Cmd** for Ctrl; Chromebook
  **Alt + Backspace** for Delete, **Alt + Search** for Caps Lock). Those presses already counted,
  because the browser reports them as the Windows key; now the words match the keyboard.
- Fixes: on a Mac, turning Caps Lock *off* now counts for `find_key: CapsLock` (Macs send no
  keydown then), and `edit_text` treats Cmd + â† / â†’ as Home / End.
- Teachers see a **Mac** or **Chromebook** badge on Keyboard and Mouse work. Mac Ctrl + click and
  Chromebook Alt + click count as right-click. Known gap: `symbols` hints use the UK Windows
  layout, which differs on a UK Mac. See
  [activities/keyboard.md](activities/keyboard.md#mac-and-chromebook-keyboards).
- Affects: keyboard, mouse, desktop Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-09-29-mac-and-chromebook-equivalents-for-taught-keys-and-right-cli.md

### Keyboard `edit_text` mode: fix a line without retyping it

- New Keyboard mode `edit_text`. Each item has `start` (the line with mistakes) and `target`
  (the fixed line); the student edits in place with the arrow keys, Home/End, Shift selection,
  Backspace and Delete. The line finishes when it matches `target` exactly.
- It passes only if it was **edited, not retyped**: at least `minKept` (default `0.9`) of the
  characters `start` and `target` share must never have been deleted and typed again. Optional
  per-item `requireKeys` (`Backspace`, `Delete`, `ArrowLeft`, `ArrowRight`, `Home`, `End`,
  `select`) must each be used. `showTarget: false` hides the fixed line.
- Needs a real keyboard: the on-screen keyboard shows a note instead. The teacher card adds
  `Â· n retyped`. New validation messages are in [validation-errors.md](validation-errors.md).
  See [activities/keyboard.md](activities/keyboard.md).
- Affects: keyboard Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-09-29-keyboard-edit-text-mode-fix-the-text-without-retyping-it.md

### CHANGELOG entries carry a tag line

- From today every entry ends with `Affects: â€¦ Â· Existing lessons: â€¦ Â· Resolves: â€¦`, naming the
  modules/activities it touches, whether existing lessons need changing, and the authoring
  request it ships. Read the tag line first to decide whether an entry matters to a lesson.
  Older entries are not tagged. See [Entry format](#entry-format).
- Affects: all (changelog format) Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-09-29-tag-changelog-entries-with-affected-modules-lesson-impact-an.md

### `lessons capabilities`: activity modes and fields, content fields, open requests

- Each activity now lists `modes`, `fields` (task fields with `required`, `authored`, `values`,
  `modes` and per-item `itemFields`), `fieldsByMode`, and `authoredFields` (content paths such
  as `items[].text`). Each module lists its own task `fields` / `authoredFields`, and a new
  `taskFields` section covers the common task fields plus `information` and `group`.
- `requests` is now an array of the requests in `docs/authoring/authoring-requests/`
  (`file`, `title`, `kind`, `status`, `requestedBy`, `lessonsBlocked`); the old hint text moved
  to `requestsHowTo`. Lesson tooling can drop hand-kept field lists and read these instead.
- No lesson changes. See [AUTHORING_GUIDE.md](AUTHORING_GUIDE.md).
- Affects: all activities and modules (capabilities output only) Â· Existing lessons: no changes
  needed Â· Resolves: authoring-requests/2026-09-29-lessons-capabilities-per-activity-modes-and-fields-and-open-.md,
  authoring-requests/2026-09-29-machine-readable-content-field-map-per-task-type.md

### Desktop `window_state` `moved_to` and `resized`

- New `window_state` operators. `moved_to` passes when the window's centre is in `zone`
  (`left_half`, `right_half`, `top_half`, `bottom_half` or a quarter such as `top_right`).
  `resized` passes when the window is `size: smaller` / `larger` than it started (15% or more in
  area), meets `minWidth` / `minHeight` / `maxWidth` / `maxHeight` (fractions of the desktop), or,
  with neither, changed by 15% or more. Minimised or maximised windows never count.
- Window geometry is now judged against the student's real desktop size, recorded on each window
  interaction. `windows_arranged_side_by_side` no longer assumes a 1200px viewport, so a layout
  that fills a smaller screen now passes.
- New validator errors for a missing `appId`, unknown `zone` / `size`, and out-of-range limits.
  See [desktop.md](desktop.md#moving-and-resizing-windows) and
  [validation-errors.md](validation-errors.md).
- Affects: desktop Â· Existing lessons: no changes needed Â· Resolves:
  authoring-requests/2026-09-29-window-state-moved-to-and-resized-operators.md

### Scratch Support stages: `markdown` for students, `blocks` for replacing (docs fix)

- No platform change; the docs contradicted each other. A Scratch Support stage's `markdown` is
  the read-only reference the student sees, and the panel opens empty without it. Its optional
  `blocks` are only loaded when the stage replaces the student's work (teacher stage push,
  `stageOffer` `replace`, stage reset) and are what the teacher's stage tab shows.
- Lessons whose Scratch Support stages carry only `blocks` should add `markdown`. See
  [scratch.md](scratch.md#sprite-object).
- Affects: scratch Â· Existing lessons: add `markdown` to blocks-only Support stages Â·
  Resolves: authoring-requests/2026-09-29-scratch-support-stage-docs-say-markdown-every-live-lesson-us.md

### Line hints in starter code (`#> â€¦` / `<!--> â€¦ -->`)

- Python, Turtle and HTML starter code, code stages and complete code can carry **line hints**
  instead of instruction comments: a line whose trimmed text starts with `#>` (Python, Turtle)
  or is `<!--> â€¦ -->` (HTML) is removed from the student's code and shown beside the next line
  (a ðŸ’¡ in the gutter plus faded text after the line). Consecutive markers stack on one line.
- Marker lines are stripped before the code is shown, saved, run, checked (including
  `code_contains` / regex checks and the validator's complete-solution check), carried or
  mirrored. Existing lessons are unaffected unless a line already starts with `#>` or is
  `<!--> â€¦ -->`.
- New validator warning: `Task â€¦ has a line hint with no line after it (â€¦) â€” it shows on the
  last line`. See [python.md](python.md#line-hints), [turtle.md](turtle.md#line-hints),
  [html.md](html.md#line-hints) and
  [validation-errors.md](validation-errors.md#module-starter-state).

### Task answers are stored sealed (no authoring change)

- Nothing changes in how lessons are written: keep authoring `check`, `completeCode`,
  `codeStages`, `tests`, quiz answers and the rest as plain fields in YAML/JSON.
- The **stored** format changed: on save (Builder, `lessons upsert` / `publish-yaml`, task
  upsert/append, admin import and fork) each task's answer fields are moved into an obfuscated
  `_sealed` string on the public lesson document, and restored on every read (`lessons get`,
  Builder load, the classroom). It hides answers from casual snooping; it is not security.
- Existing lessons keep working unchanged and are sealed on their next save, even an unchanged
  republish. Do not hand-write `_sealed`. See [lesson-schema.md](lesson-schema.md).

### Keyboard shortcuts, binary answers and validation messages

- Keyboard `shortcuts` items can now use Shift with a non-typing key (`Shift+Tab`,
  `Shift+ArrowLeft`); students can complete them. `Shift+<character>` (e.g. `Shift+A`) is now a
  validation error because it just types a capital. See
  [activities/keyboard.md](activities/keyboard.md).
- Binary `to_decimal` answers are compared as numbers, so `05` is accepted for `5` (matching hex
  mode's decimal answers).
- The "complete desktop does not satisfy a check" warning no longer tests `browser_visited` or
  `search_query` checks, which the complete desktop can't hold.
- A missing task or group title is reported once instead of twice.
- Keyboard `shortcuts`: the item's shortcut now counts anywhere on the page (Ctrl+S no longer
  opens the browser's save dialog outside the practice box), and `Shift+Tab` items are practised
  in a row of fields. Binary `pixels` draw items now show each row's bits beside the grid.

## 2026-09-28

### Desktop input checks (`input_gesture`, `input_shortcut`, `input_modifier`)

- Desktop tasks can now check **how** the student did something: `input_gesture` (click,
  double-click, right-click, drag, scroll, hover â€” optionally on a `file`, `folder`, `window` or
  desktop `icon`, and for drags onto a `dropTargetKind`), `input_shortcut` (`combo: ctrl+c`,
  `via: keyboard | menu | any`) and `input_modifier` (Shift vs Caps Lock capitals). Put them in a
  `check` list next to an outcome check. Only Desktop tasks record input; the validator rejects
  them elsewhere, and rejects browser-reserved shortcuts such as `ctrl+w`. Only counts are
  recorded, in memory, for the current attempt. See
  [desktop.md](desktop.md#input-checks-how-it-was-done) and the new rows in
  [validation-errors.md](validation-errors.md#checks).

### Activities in YAML (`type: binary`) and in the Builder

- YAML shorthand: `type: binary`, `type: keyboard` or `type: mouse` on a task (any activity's
  YAML type) becomes `taskType: activity` + `activityType: <id>`. The explicit two-field form
  still works; `lessons get <id> --format yaml` and `lessons json-to-yaml` now write the shorthand (there is no `lessons export`; corrected 2026-10-16). An `activityType` this version doesn't
  know is exported explicitly. Quizzes keep `type: quiz` + `quizType`. See
  [lesson-schema-yaml.md](lesson-schema-yaml.md#activity-tasks) and the pages in
  [activities/](activities/), whose examples now use the shorthand.
- Builder: the task format grid is **Code / Information / Quiz / Activity** (+ Arrange in
  composed lessons). **Activity** opens a gallery of the activities; each has its own editor
  with validation shown next to the item it is about, and a playable student preview.
  Switching format keeps the title and description (and priority, explainer, authoring
  metadata) and drops fields the new format doesn't use. Quiz editing is unchanged; the quiz
  types' labels now come from the activity registry ("Fill in the gaps", "Confidence check").
- Session reports: activity tasks now report `taskType: activity` + `activityType` (they were
  reported as `code`), with each student's `itemProgress` (`correct` / `total`) and the task's
  `avgItemProgress`. Quiz reports are unchanged.
- Print: activity tasks show the activity's name and their `description`.

### Binary activity: overflow, hex, ASCII and pixels modes

- Four new Binary `mode`s (see [activities/binary.md](activities/binary.md), which has a
  complete example lesson):
  - `overflow`: items `a`, `b` whose sum does **not** fit in `bits`; students set the bits that
    are left and answer "Did it overflow?".
  - `hex`: items `value`, `from`, `to` (`binary` / `hex` / `decimal`, different); binary is shown
    in groups of 4 bits and hex answers are marked ignoring case.
  - `ascii`: items `text` (1â€“16 printable ASCII characters) and `direction` (`encode` /
    `decode`); task options `codeFormat` (`binary` default, or `decimal`) and `showTable`.
  - `pixels`: task `width` / `height` (1â€“16), items `rows` (quoted bit strings) and
    `direction` (`draw` / `encode`).
- `requireCarries` now also applies to `overflow`.
- The `add` message for a sum that is too big now reads "a + b is too big for â€¦ bits (use mode:
  overflow for that)." New messages are listed in [validation-errors.md](validation-errors.md),
  including a size limit on a task's saved answers for the new modes.
- Existing `make_number`, `to_binary`, `to_decimal` and `add` tasks are unchanged.

### Quiz answers are kept after a reload

- Quizzes now run as activities in the classroom (one per quiz sub-type). A student's quiz
  answer is saved on their device as they answer, so it survives a page reload and is still
  there when they return to the task. Only the answer comes back â€” the right/wrong banner
  starts fresh and the student can answer again. See [quiz-tasks.md](quiz-tasks.md).
- Nothing changes in the lesson format: keep writing `type: quiz` (`taskType: quiz`) with
  `quizType`. Validation messages, session reports and printed quizzes are unchanged. Printed
  lessons now also include each activity's own section (e.g. a Binary task's questions and
  answers).
- When the teacher's own Presentation View broadcast is live on a quiz task, students now see
  the teacher's selected answer (read-only), like other activities.

### Binary, Keyboard and Mouse activities run in the classroom

- Tasks with `taskType: activity` and `activityType: binary`, `keyboard` or `mouse` now render
  as full-screen activities for students, anywhere in a lesson (any lesson type, including
  composed lessons). They have no Run button, personal sandbox, sharing or carry-through.
  Progress is saved on the device and shown on the teacher's student card; the teacher can
  view, edit, reset ("Start again") or complete ("Complete (show answers)") a student's
  activity from the student modal.
- New authoring pages with complete, validated example lessons:
  [activities/binary.md](activities/binary.md), [activities/keyboard.md](activities/keyboard.md),
  [activities/mouse.md](activities/mouse.md). Every Binary / Keyboard / Mouse validation message
  is now listed in [validation-errors.md](validation-errors.md). Write `taskType: activity` +
  `activityType: â€¦` in YAML; the `type: binary` shorthand arrives with the Builder activity
  gallery.
- Go Live: on quiz and activity tasks the teacher can no longer broadcast a *student's* answers
  to the class ("Go Live for All" is hidden there). The teacher's own Presentation View
  broadcast of an activity now shows the class the teacher's activity state. Lessons need no
  changes.

### Builder and CLI validation share one rule set and one wording

- `lessons validate` (and `yaml-to-json`, `upsert`, `publish-yaml`) now runs the same rules as
  the Builder, with the same messages. Lessons that only passed the CLI before may now get:
  feedback-check errors (`â€¦ has feedback checks but no completion check`, priority and
  stage-offer rules) and the `blocking feedback check with no hint` warning; the full Scratch
  check rules; Python/HTML/Arcade check-field rules (`â€¦ but no CSS selector`,
  `â€¦ enabled but no check value`, submit mode with run-only checks, â€¦); Python `tests` rules;
  `â€¦ references task â€¦ for carry-through but that task does not exist`; the
  `complete breadboard` warning; and the empty-editor warning for quiz and code-arrange tasks.
  The Builder now also checks `recordingUrl`, Electronics stage labels, and `browser_visited` /
  `search_query` checks against the complete Desktop state.
- Reworded messages (one wording for both): Builder full stops dropped from quiz and
  code-arrange messages (`â€¦ has an empty option text field.` â†’ `â€¦ has an empty option text`);
  Builder envelope/fork messages now use the CLI wording (`Lesson ID is required` â†’
  `id is required`, `Lesson must have at least one task` â†’ `tasks is required and must be an
  array` / `tasks must contain at least one task or group`, `Forked lesson ID must be â€¦` â†’
  `forked lesson id must be 'â€¦'`, â€¦); the Builder's `may only carry work from an earlier task`
  â†’ `Task â€¦ carryCodeFrom must reference an earlier task in the same lesson module`; the CLI's
  Scratch and Desktop check messages now use the Builder wording (`sprite check is missing a
  property` â†’ `has a Scratch sprite-property check with missing property, operator, or value`,
  `file-in-dir check but no parent folder` â†’ `file-location check but no parent folder`, â€¦);
  `Group "â€¦" has no subtasks â€” add at least one subtask` in both.
- `taskType: activity` (with `activityType`) is accepted and validated by the activity's own
  rules; an unknown `activityType` is an error. Still-builder-only: invalid Scratch toolbox XML,
  duplicate task ids and the untested-check reminder. CLI-only: `description is required`.
  See [validation-errors.md](validation-errors.md).

### Explainer code-block menu offers Python for Arcade Kit, Python Turtle and Electronics

- The Builder explainer editor's code-block button now inserts a ```` ```python ```` fence
  for Arcade Kit, Python Turtle and Electronics tasks (it previously only offered an
  unlabelled generic block there). Existing Markdown is unaffected. The same change makes
  the Builder label Python Turtle lessons correctly (they were shown as "Web") and prints
  Desktop lessons as "Desktop". See [markdown-renderer.md](markdown-renderer.md).

## 2026-09-17

### Arcade Kit direction keys also respond to WASD

- `keys.left`, `keys.right`, `keys.up`, `keys.down`, `keys.horizontal`,
  `keys.vertical`, and `keys.pressed("left")` (etc.) now also respond to
  `A`/`D`/`W`/`S`. Existing lessons need no changes; single-letter checks
  such as `keys.pressed("a")` still mean only that key, so avoid giving
  W/A/S/D a separate meaning in a game that also uses the direction names.
  See [arcade.md](arcade.md).

## 2026-09-15

### `recordingUrl` no longer requires a class fork

- The Builder's **Recording** field (sets `recordingUrl`) is now shown for
  every lesson, not just class forks (`lesson.fork?.sourceLessonId`).
  `recordingUrl` was already accepted on any lesson by `lessons validate` and
  `RecordingWidget`; only the Builder UI gated it to forks. See
  [lesson-schema.md](lesson-schema.md).

## 2026-09-13

### Code checks on Turtle, Arcade Kit and Electronics

- **Python Turtle** tasks can now mix generic `code` checks (e.g. "uses a
  `for` loop") with turtle checks in `check` and `feedbackChecks`. The Builder
  has a new **Code** subject in the Turtle check editor. `lessons validate`
  accepts `code` checks on Turtle tasks and rejects any with no `value`. See
  [turtle.md](turtle.md#checks).
- **Arcade Kit** now evaluates `code` checks every time the student presses
  **Run game**, so they gate progression and show hints like other code
  tasks. Output and other non-code checks on Arcade tasks are never
  evaluated. The check editor no longer offers them, and the Builder and
  `lessons validate` warn about any already saved. See
  [arcade.md](arcade.md#runtime-notes-and-limits).
- **Electronics** `code` checks now read the Micro Controller's MicroPython
  source after **Run** as well as after **Check**, and a `code` check with no
  `value` is now a validation error.

### Turtle: ðŸ¢ marker, hideturtle and showturtle

The Turtle canvas now draws a ðŸ¢ at the turtle's position, facing its heading.
New commands: `hideturtle()`/`ht()`, `showturtle()`/`st()` and `isvisible()`.
`turtle_command_used` accepts `command: hideturtle` and `command: showturtle`.

### Check comparisons now behave the same in every module

Text operators (`contains`, `not_contains`, `equals`, `not_equals`, `matches_regex`,
`not_matches_regex`) now share one implementation across output, quiz answers, file content,
HTML element checks and Scratch block inputs. Existing checks can change verdict in these cases:

- **`not_contains` with an option list** (`"a","b"`) now passes only when none of the options
  appear. It used to search for the literal quoted text, so it almost always passed. This affects
  output, answer and HTML element, attribute and style checks.
- **An invalid regex** now fails `not_matches_regex` too, instead of passing for every student.
- **Filesystem `fs_file_content` `equals` / `not_equals`** now support `*` wildcards.
- **Scratch `fieldValues`** on `block_used`, `block_run` and `blocks_in_order`:
  - `equals` and `contains` ignore case and surrounding spaces.
  - `contains` supports `*` and option lists.
  - Numbers compare numerically (`10` equals `10.0`).
  - Regex honours `flags`.

Review Scratch checks that relied on case-sensitive field matching, and any `not_contains` check
written with an option list.

### Scratch graphic effects draw on the stage

`set/change [effect] effect` blocks used to update sprite state without changing how the sprite
looked. All seven effects now render. `fisheye` and `whirl` are skipped for costume images hosted
on another site. `motion_setrotationstyle` is now in the default toolbox (it was already in the
catalog and runtime). See `docs/authoring/scratch.md`.

### CLI reads and writes lessons the same way as the Builder

- `lessons get`, `lessons upsert`, `lessons publish-yaml`, `lessons fork` and the
  `tasks` commands now decode and encode
  Scratch block trees and Arcade designs at the Firestore boundary, like the
  web app. Long Scratch scripts and Arcade sprite art can now be published from
  the CLI (Firestore rejected them before), and `lessons get` returns blocks as
  objects rather than JSON strings for lessons saved in the Builder.
- Scratch `starterBlocks`, `completeBlocks` and stage `blocks` can now be written as plain
  objects in lesson files. JSON strings still work and are not encoded twice.
- `lessons delete` also removes the lesson's session reports and feedback, like
  deleting from Admin. The result includes a `cleared` count.
- The Builder now rejects an unknown lesson `type`, as the CLI already did.
- The broken `scripts/yaml-to-json.mjs` script is removed. Use
  `node cli/cli.mjs lessons yaml-to-json` instead.

### Turtle lessons now validate and publish correctly

- The CLI accepts `type: turtle` and `moduleType: turtle`; it previously
  rejected every Turtle lesson.
- The Builder no longer rejects `turtle_position`, `turtle_path_closed`,
  `turtle_command_used` or `turtle_color_used` with "no check value". Both the
  Builder and CLI now check each Turtle check's own fields (`x`/`y`, `value`,
  `command`, `color`) and reject unknown Turtle check types.
- `turtle_command_used` with `command: backward` now passes when students call
  `backward()`/`bk()`/`back()`. Before, it could never pass. A backward move
  still also counts as a `forward` call.
- Python, Arcade and Turtle tasks whose starter lives only in `codeStages` no
  longer get a false "no starter code" warning.

See `docs/authoring/turtle.md`.

## 2026-09-12

### Scratch check fixes that change existing verdicts (backfilled)

These fixes shipped earlier without a changelog entry. Lessons authored while the bugs existed may
need their checks reviewed.

- **2026-09-11: `fieldValues` now match dropdown fields.** `block_used` and `blocks_in_order`
  `fieldValues` only read number/text inputs, so a condition on a dropdown (e.g. `motion_goto`
  `TO`, `looks_switchcostumeto` `COSTUME`) could never pass. It now reads the block's own field
  first.
- **2026-09-09: `blocks_in_order` waits for the student.** Starter stacks that connect the
  surrounding blocks directly (the usual "insert a block between these two" task) were reported as
  failed before the student did anything. A gap now counts as pending until the wrong block is
  actually placed.
- **2026-09-07: `sprite_property_delta` and `sprite_property_changed` work.** The "before run"
  sprite snapshot was aliased to live state, so the delta was always 0 and "changed" was always
  false for every task using these checks. If a lesson avoided these check types because they never
  passed, they are safe to use now.


### New Turtle module task type

Added `moduleType: turtle` â€” a single-file Python task type for turtle
graphics, running a hand-built shim of the real `turtle` module (`import
turtle` works as written) inside the shared Pyodide worker, drawing onto a
responsive canvas with a fixed logical coordinate space matching real
turtle's centre-origin, y-up convention. Supports the core movement/pen
command set (forward/backward/left/right/penup/pendown/pencolor/goto/
setheading/home/reset), plus circle, begin_fill/end_fill/fillcolor/color,
stamp, write, bgcolor, and colormode. New check types: `turtle_position`,
`turtle_heading`, `turtle_path_closed`, `turtle_segment_count`,
`turtle_path_length`, `turtle_command_used`, `turtle_color_used` (takes an
optional `kind: "pen" | "fill"`), and `turtle_stamp_count`. The student's
drawing now also syncs live to the teacher â€” both when watching an
individual student and when "Go Live" broadcasts a turtle task to the whole
class â€” via the same channels that already sync live code. Multiple
`Turtle()` instances, per-task canvas size, and a reference-image comparison
feature are not implemented. See `docs/authoring/turtle.md`.

### New `companionOf` lesson field links a solo challenge to its parent lesson

A `soloOnly` "solo challenge" lesson can now set `companionOf: "<parent-lesson-id>"` to link it to the lesson it extends. The Admin lesson list groups a solo lesson under its linked parent (collapsible, same pattern as class forks), and students who finish the parent lesson â€” live or solo â€” are offered a "Try the Solo Challenge" button that drops them straight into the companion in solo mode. The field is set only on the solo lesson; the parent lesson document is unchanged. Set it via the Builder's new "Solo challenge companion of" text field in `LessonMetaPanel.jsx`, or the CLI. See "Solo Companion Metadata" in `docs/authoring/lesson-schema.md`.

## 2026-09-11

### New `allowRemoveSprite` / `allowRemoveStarterSprites` Scratch task fields

Scratch tasks can now opt in to letting students remove sprites from their workspace with `allowRemoveSprite: true`. By default this only allows removing sprites the student added themselves via the existing "Add sprite" picker (`studentAdded: true`) â€” author-placed starter sprites stay protected. Set `allowRemoveStarterSprites: true` alongside it to also allow removing author-placed sprites; a workspace can never be emptied to zero sprites, and removal asks the student to confirm first. The Scratch Playground sets both flags so every sprite there is removable. See `docs/authoring/scratch.md`.

## 2026-09-05

### New `allowSharing` task field for student workspace sharing

Tasks can now opt in to student workspace sharing with `allowSharing: true`. When set, students working on that task get a **Share with class** button; the teacher is notified, previews the exact snapshot, and approves or declines it. Approved workspaces go into a class-wide **Shared work** gallery that persists across task changes until the teacher removes them, and classmates open them as a non-destructive sandbox copy they can run and edit without touching their own work.

The field is off unless explicitly set, so existing lessons are unaffected and need no changes. It is valid on any code task in any lesson type, and rejected by CLI and Builder validation on `quiz` and `information` tasks, which have no workspace to share. Set it on tasks where seeing a classmate's approach helps â€” open-ended builds, creative tasks, "solve it your own way" problems â€” and leave it off where you want independent work. See `docs/authoring/lesson-schema.md`.

## 2026-09-04

### Topic library removed from Scratch lessons

The topic library (inline `[[wiki-links]]`, hover cards, and the browse dialog) no longer renders on Scratch lessons at all â€” `useTopicLibrary` now returns no topics whenever the lesson type is `scratch`, regardless of a topic's `types` field. A topic tagged `["scratch"]` (or left untagged, normally "all types") will never appear on a Scratch lesson; `[[topic-id]]` syntax in a Scratch explainer now renders as plain text instead of a link. This also removes the teacher's "ðŸ“–" topic-library button from the Student Grid/Student Modal while viewing a Scratch lesson. No change for any other lesson type. Existing Scratch lessons need no changes â€” any `[[..]]`/`topicLinks` authored there simply stop resolving to links; authors should stop adding them for Scratch going forward. See `docs/authoring/TOPIC_LIBRARY_SCHEMA.md`.

## 2026-09-02

### New optional `recordingUrl` field for per-class recordings

Lessons can now carry an optional `recordingUrl` field: an unlisted YouTube link to that class's recorded live session. It's meant to be set per-class on a class's forked lesson (`lessons fork`), not on the shared source lesson, since each class recorded a different session. When present, solo students see a small pop-out player (bottom-right, pausable/hideable) on the lesson page; it never appears during a live session or teacher presentation. The video must be set to **Unlisted** on YouTube â€” students are login-less and never authenticate with Google, so a Private video would just show a "request access" screen. Only `youtube.com`/`youtu.be` links validate; Google Drive links do not, because Drive's embed has no JS control API to pause/resume the widget in place. See `docs/authoring/lesson-schema.md`.

### Electronics `locked: true` components are now interactive

A "Fixed" (`locked: true`) component previously had every one of its controls disabled for students, so a fully locked demo board was inert: the switch would not flip, the button would not press, and the potentiometer would not turn. `locked` now freezes only a part's *structure* â€” position, rotation, `props`, pins, and deletion â€” while its `controls` state stays live on the canvas and in the inspector. `push_button` (`pressed`), `slide_switch` (`closed`), `potentiometer`/`sensor` (`value`), `transistor` (`baseHigh`), and `servo_motor` (`angle`) all respond on a locked part. This makes the documented pre-wired demo board pattern work as its example already described: `controls: {}` leaves the switch open and the student flips it to light the LED. Existing lessons need no changes â€” a locked demo board gains its intended interactivity automatically. A read-only workspace (teacher live view, Support/Complete stage preview) remains fully inert. See `docs/authoring/electronics.md`.

### Electronics wire format corrected: `from`/`to` are `componentId.pin` strings

`docs/authoring/electronics.md` previously documented a wire as `from: { component: battery1, pin: positive }`. That shape does not work. The runtime uses `wire.from`/`wire.to` directly as graph keys in `buildGraph` and string-splits them in `pinPoint`, so it accepts only the flat form `from: battery1.positive`. An object-form wire produces no error â€” `lessons validate` still passes â€” but connects nothing in the simulation and draws nothing on the board, leaving the parts placed but entirely unwired and every check involving them permanently failing. The doc's only populated wire example carried the wrong shape, so any board authored from it was dead on arrival. Wires are strings; **Checks** endpoint selectors remain `{ type, pin }` objects, which is the likely source of the confusion. Existing lessons with object-form wires need their wires rewritten. No runtime change. See `docs/authoring/electronics.md`.

### Electronics `controls` documented

`docs/authoring/electronics.md` now documents the `controls` map, which was previously undocumented and appeared only as `controls: {}` in examples. It holds live, student-adjustable state keyed by component id, separate from the fixed `props`: `slide_switch` uses `closed`, `push_button` uses `pressed`, `transistor` uses `baseHigh`, and `potentiometer`/`sensor` use `value`. Switches and buttons default to open/at-rest, so a demo board's LED starts dark until the student toggles it. No runtime change. See `docs/authoring/electronics.md`.

### Electronics tasks should write `starterCircuit` even when a starter stage exists

The student workspace reads `codeStages[0].circuit` and falls back to `starterCircuit`, and the lesson validator follows the same fallback â€” but the Builder's task editor checks `starterCircuit` alone, so a draft electronics task with only a starter stage shows "This draft task has no starter breadboard yet" over an otherwise working task while `lessons validate` reports it clean. `docs/authoring/electronics.md` now says to write both, and adds a complete pre-wired demo-board example showing the whole shape. No runtime change. See `docs/authoring/electronics.md`.

### Electronics pin names documented for every component type

`docs/authoring/electronics.md` now lists the pin names for all 16 electronics component types, not just the seven newer parts. `battery`, `resistor`, `led`, `push_button`, `slide_switch`, `potentiometer`, `motor`, `buzzer`, and `terminal` previously had no documented pins, so authoring a `starterCircuit` meant guessing â€” and a wire naming a pin that does not exist silently never connects rather than failing validation. Buttons and switches use `a`/`b`, batteries `positive`/`negative`, LEDs `anode`/`cathode`, potentiometers `left`/`wiper`/`right`, and a junction has the single pin `pin`. No runtime change; `COMPONENT_PINS` in `src/modules/electronics/circuit.js` remains the source of truth. See `docs/authoring/electronics.md`.

## 2026-09-01

### New lesson-level `soloOnly` field

Lessons can now set `soloOnly: true` on the envelope to hard-force solo mode always â€” the live/wait choice screen is never offered to students, regardless of URL (`?solo=true` becomes redundant) or whether a live session exists for the lesson. Authored via the Builder's "Solo-only lesson" checkbox next to "Draft workflow". Default is `false`/absent (unchanged live/solo behaviour). See `docs/authoring/lesson-schema.md` and `docs/authoring/lesson-schema-yaml.md`.

### `code_arrange` lines no longer each require a blank

A `code_arrange` line can now have zero `slot` parts (all `type: "text"`) â€” useful for fixed context like a variable declaration the student doesn't need to arrange. Validation now only requires at least one blank somewhere across the whole task, not on every individual line. See `docs/authoring/lesson-schema.md`.

## 2026-08-20

### `estimatedMinutes` now accepts decimal values

`estimatedMinutes` previously had to be a positive whole number; it now accepts any positive number, e.g. `estimatedMinutes: 7.5`. The Builder's task editor input steps by 0.5 minutes. See `docs/authoring/lesson-schema.md` and `docs/authoring/lesson-schema-yaml.md`.

## 2026-08-18 (2)

### Added a Paint app to the Desktop module

New `paint` desktop app: a freehand drawing canvas (Brush/Eraser, 8-colour palette + custom
colour, three brush sizes, Undo, Clear) with the same explicit Open/Save/Save As model as Text
Editor. `availableApps` now also accepts `"paint"`. Saved drawings store their image as a
`data:image/png;...` URL directly on the file entry's `content` â€” Image Viewer and File Manager
now fall back to reading that when there's no authored `src`/asset, so a Paint drawing previews
like any other image with no other authoring change needed. No new check type. See
`docs/authoring/desktop.md`.

## 2026-08-18 (1)

### Added a simulated Browser + search engine to the Desktop module

New `browser` desktop app: a simulated web browser (Back/Forward/Refresh/Home, editable address
bar) over a new task field, `siteGraph` â€” a lesson-authored, read-only set of fake pages with
content, links, an optional `sponsored` flag, `kind: 'search'` (an inline search box), `kind:
'broken'` (unreachable pages), and `kind: 'download'` (writes into `/Downloads/` via the existing
Filesystem `fs` map). `availableApps` now also accepts `"browser"`.

New check types: `browser_visited` (`visited`/`not_visited`, field `pageId`) and `search_query`
(`contains`/`not_contains`/`equals`, field `text`), backed by two new desktop-state fields â€”
`browserVisited` (dedup visit log) and `lastSearchQuery` â€” alongside the existing `fs`/`recycleBin`/
`windows`. Downloads reuse `fs_path`/`fs_file_content`; no new check type was needed for them.

`siteGraph` has no visual Builder editor yet â€” author it as JSON/YAML on the task, the same gap
`sandboxStarterDesktop` has. See `docs/authoring/desktop.md`.

## 2026-08-17

### Corrected Scratch `evaluation` values and documented `sprite_property_delta`/`sprite_property_changed`

`docs/authoring/scratch.md` previously told authors to write `evaluation: continuous` for block-structure checks (`block_used`, `blocks_in_order`, `block_count`); the runtime only ever recognizes `after_block_placed`, `after_run`, and `manual` â€” `continuous` silently fell into the after-run bucket, so a check authored exactly as documented would only ever evaluate after Run, never continuously. Use `evaluation: after_block_placed` instead. No published lesson used `continuous`, so no content migration is needed.

Also documented two previously-unlisted check types that were already implemented and available in the Builder: `sprite_property_delta` (change in a property since before Run) and `sprite_property_changed` (property differs from before Run, any amount).

Added a warning to the `block_run` section: a block is marked "executed" the instant it runs, before its field values are inspected, and this app's click-to-run-a-single-block feature means a bare click into a block (e.g. to edit its text) already counts as a run. Omitting `fieldValues` on a `block_run` check for a block with student-editable input can pass on an unedited/default value â€” set `fieldValues` (e.g. `operator: not_equals, value: ""`) to require the student's own input.

See `docs/authoring/scratch.md#scratch-check-types`.

### Prebuilt Scratch stacks no longer require their blocks to be in the toolbox

A `prebuiltStacks` (or legacy `predefinedBlocks`) entry now appears in the correct toolbox flyout category even when the task's `toolbox` doesn't otherwise include that block type â€” the platform resolves the root block's category and creates it if missing. This lets a task restrict its toolbox to already-taught blocks while still handing out a scaffolded starter stack built from blocks ahead of the current lesson. The Builder's prebuilt-stack editor no longer restricts which block types an author can add to a stack.

This only applies to categorized toolboxes; a minimal/flat toolbox (blocks listed directly under `<xml>`) is unchanged and still requires the stack's root block type to already be present there.

See `docs/authoring/scratch.md#prebuilt-stack-object`.

## 2026-08-04

### Added the Desktop module type

New `desktop` composed-lesson module type: a windowed desktop shell (icon grid, taskbar, draggable/resizable windows) hosting a File Manager app that wraps the Filesystem module's UI plus a Recycle Bin, search, and sort. New task fields: `starterDesktop`/`completeDesktop` (`{ fs, recycleBin, windows }`, reusing the Filesystem module's flat path-map for `fs`), `carryDesktopFrom`, `availableApps` (defaults to `["fileManager"]`), and stage snapshots use a `desktop` key instead of `fs`. `startsInDir` is reused unchanged from the Filesystem module.

New check types: `fs_recycle_bin` (`is_in`/`not_in`), `window_state` (`opened`/`closed`/`minimized`/`maximized`), and `windows_arranged_side_by_side` (a tolerant two-window geometry check). All existing `fs_*` check types work unchanged against a Desktop task's `fs`.

This first release ships File Manager only â€” Text Editor, Image Viewer, Paint, and a simulated Browser/search engine are planned for later releases. The support-stage reveal ladder is not available for Desktop tasks yet, matching the Filesystem module. See `docs/authoring/desktop.md`.

### Added Text Editor and Image Viewer apps to the Desktop module

Two new Desktop-module apps: **Text Editor** (plain text, no rich formatting yet) and **Image Viewer** (read-only, zoom + next/prev). Opening a file in File Manager now launches the matching app as its own window instead of showing an inline preview, regardless of `availableApps` â€” `availableApps` (now `fileManager`/`textEditor`/`imageViewer`, with a Builder checkbox picker) only controls which app icons appear on the desktop for standalone launch.

Text Editor is the platform's first explicit-save UI â€” content lives in a window's local `draftContent` until Save/Save As/Ctrl+S commits it, unlike every other module type's continuous autosave. A window with unsaved changes shows a `â€¢` in its title and asks for confirmation before closing. Window objects gained two optional fields: `filePath` and `draftContent`; several Text Editor windows can now be open at once (windows dedupe by `(appId, filePath)`, not `appId` alone).

No new check types: `window_state` already worked generically by `appId`, and `fs_opened` already worked off the same `openFile` interaction context File Manager uses â€” both new apps just report through it. See `docs/authoring/desktop.md`.

## 2026-08-03

### Added student-added sprites/backdrops and student-created variables (Scratch)

Five new optional Scratch task fields: `allowAddSprite`, `addSpritePresetIds`, `allowAddBackdrop`, `addBackdropPresetIds`, `allowCreateVariable`. When enabled, students get an "Add sprite"/"Add backdrop" picker (sourced from the admin-curated `lessonTypeAssets/scratch.defaultSprites`/`.defaultBackdrops` library, optionally narrowed per task by the `...PresetIds` fields) and/or a "Make a Variable" flyout button. Student-added sprites/backdrops and student-created variables are decorative only â€” they never satisfy `sprite_property`, `block_used`, `blocks_in_order`, `block_count`, `block_run`, `variable_equals`, or `variable_compare` checks, which continue to see only the author-authored sprite/variable set. They persist through save, carry-through, and remote reset the same as authored content.

See `docs/authoring/scratch.md#student-added-sprites-backdrops-and-variables`.

### Electronics: generic code checks and lockable wires

Electronics tasks with a `microcontroller` component can now use the shared generic check types â€” `code`, `code_contains`, `code_equals`, `code_matches_regex`, and their negated variants â€” alongside the existing `circuit_*` checks. These evaluate against the Micro Controller's MicroPython source, not the raw circuit. The Builder's electronics check editor now exposes this as a **Code** subject (with the same operators and wording as the Python/HTML code check editor), so authors can add these checks without hand-editing lesson JSON/YAML. See `docs/authoring/electronics.md` (Checks section) for an example.

Wires now support an optional `wire.locked: true` field, mirroring the existing component `locked` convention: a locked wire cannot be deleted or recolored by students (new wires can still be attached to its pins). The builder's wire inspector gained a "Fixed for students" checkbox alongside the existing color select. See `docs/authoring/electronics.md` for the field description.

No lesson migration is required â€” omitted `wire.locked` behaves exactly as before (unlocked).

### Arcade Kit now honours the "Web editor" asset flag

Arcade's student workspace and the Builder's author preview now filter both
per-lesson `storageAssets` and Arcade-wide shared assets by `showInEditor`,
matching the existing HTML module behaviour. Generated sprites and tilemaps
from the visual design tools are unaffected.

**Migration note:** shared Arcade assets uploaded before this change default
to `showInEditor: false` and will disappear from lessons until an admin
re-ticks **Web editor** for them in the Admin Portal's Shared Assets panel.

See `docs/authoring/arcade.md#assets` for details.

### Added `taskActivity` field; authoring intent now previewable

Tasks may now carry an optional `taskActivity` field â€” a plain-text, author-only note on the intended in-class activity (e.g. "Pair-share discussion"). Like `intent`, it is stored but never shown to students, and it is always optional (not required in Draft). It rides along under the existing generic `taskLastChangedAt` timestamp; it has no dedicated `taskActivityLastChangedAt`.

Authoring intent (and the new `taskActivity`) are now also visible in the Builder's inline student/quiz preview and in the teacher's full read-only lesson preview, in an "Authoring metadata" section above the student-facing content. This section is visible by default while `lesson.draft: true`, and collapsed (one click to expand) once Draft is cleared. Both fields remain strictly author-only in every case â€” never rendered on any student-facing render path.

See `docs/authoring/lesson-schema.md` and `docs/authoring/lesson-schema-yaml.md` for the field reference.

### Added the `code_arrange` task type

New task type for Python and HTML: `taskType: "code_arrange"`. Students assemble a program line by line and run it for real through the same Pyodide/HTML pipeline as an ordinary code task. Completion is decided by the task's normal `check`/`feedbackChecks` against the real run result, not by matching tile identity or order.

`code_arrange` is a distinct task type alongside `python`/`html` code tasks, not a `quiz` sub-type, since quiz tasks must not carry code/output check fields.

Every line in `lines` is authored the same way: as an ordered `parts` array alternating fixed text (`{type: "text", text}`) and blanks (`{type: "slot", id, code}`) â€” never parsed out of a `___`-marker text blob. A line that's just a single blank with no surrounding text behaves like a traditional whole draggable line; a line mixing text and blanks reads like `for i in range(___):`. There is no separate mode/schema branch for the two â€” it's purely how many/which parts a line has.

There is exactly one shared tile pool for the whole task: every blank's own correct code, plus the task-level `distractors` list (`{id, code}[]`). Any tile in that pool can be dropped into any blank in the task â€” whatever tile currently sits in a blank, correct or distractor, is exactly what gets spliced into the assembled program and run.

New fields: `lines` (`{id, parts}[]`, one program line per entry, `parts` joined together and lines joined by newlines), `distractors` (task-level `{id, code}[]`, the shared pool's wrong tiles). HTML tasks also use the ordinary `entryFile` / `starterFiles` fields; the entry file's content is replaced by the assembled lines. There is no `prefixCode`/`suffixCode` â€” the assembled program is just `lines` joined by newlines, nothing wrapped around them.

See `docs/authoring/lesson-schema.md` ("Code Arrange Task Fields") for the full field reference and an example combining a whole-line blank and a line with an inline blank. See `docs/authoring/python.md` / `docs/authoring/html.md` for module-specific examples. Builder support: choose **Arrange** in the task format picker (composed lessons only) â€” a visual, reorderable line list where every line uses the same part-by-part composer, plus one shared "Distractor tiles" list, not a raw JSON-shaped form.

## 2026-07-30

### Changed grouped subtask titles

Grouped subtasks now keep their own `title` values instead of being auto-renamed from the parent group title. Authors no longer need `_customTitle`; Builder saves and exports strip that legacy field from grouped subtasks.

See `docs/authoring/lesson-schema-yaml.md` for the updated group example.

## 2026-07-29

### Added authoring changelog maintenance rule

The authoring docs now include this changelog for future lesson-writing changes. When a change affects how lessons are authored, update this file in the same PR with:

- the author-facing impact;
- any required migration or compatibility note;
- links to the detailed reference docs that were updated.

This entry introduces the process only; it does not change the lesson schema or publishing workflow.
