# Live Badges: what lessons can tune

Live badges recognise good learning behaviour during a **live** session: finding a bug, fixing an
error, sticking with a hard task, using the Topic Library. Rules **suggest** a badge and the tutor
decides (or turns on auto-award for the high-confidence ones). There are no points, totals or
rankings. Design: [live-badges-plan.md](../architecture/live-badges-plan.md).

**Lessons define no badges.** The badges are built in (`src/badges/definitions/`). A lesson can
only:

- tag each task's `taskActivity` with its Glossary pattern (most lessons already do), which is how
  the pattern badges find their tasks;
- tune the rules with the envelope's [`badgeOptions`](#badgeoptions);
- add or suppress a badge on one task with [`badgeHints`](#badgehints).

`node cli/cli.mjs lessons capabilities` lists the badges (`badges.badges`), the options
(`badges.badgeOptions`) and the `taskActivity` patterns (`taskActivity.patterns`).

## One-tap award

The tutor can award a student's top suggested badge in one tap from the one-student view (the suggestions panel awards it from the dashboard; the row's ⋯ Award badge opens the picker for any badge). A ▾ beside the one-tap button opens the picker to award a different badge. The suggestions for that student are ranked by `rankStudentSuggestions` (`src/badges/suggestionRanking.js`): a rule that matched on the class's current task first, then the most recent match, then the badge fewer classmates already hold. The button names the badge and carries the badge's one-line description and the rule's reason (for example "Fixed an error without help") as its tooltip. The award uses the same write as the suggestions panel (source `rule`), and an **Undo** toast for 6 seconds revokes it with the normal revoke. When nothing is suggested the one-student view button opens the full picker instead. Nothing changes in how lessons or badge rules are written.

## The badges

A **real pass** is a passing check with none of these before it: teacher help, a teacher override
or move-on, complete code shown / previewed / reset to, the complete stage revealed, or a large
paste on that task. Teacher help is any tutor edit made during the task (answers, code, files or blocks);
copying a classmate's shared work counts as a paste of any size. Every rule uses real passes only, and each badge is suggested at most once per
student per lesson.

| Badge | id | Suggested when | Auto-award |
|---|---|---|:---:|
| 🐛 Bug Hunter | `bug_hunter` | Made a real pass on a `Debug Code Task` | ✅ |
| 📋 Code Builder | `code_builder` | Made a real pass on a `Copy the Code` task (`Complete Example` excluded: nothing to type) | ✅ |
| 🔍 Code Detective | `code_detective` | Right **first time** on a `Quiz: What Is the Error?` or `Quiz: Fix a Common Bug` task | ✅ |
| 🔓 Challenge Solver | `challenge_solver` | A real pass on a `Challenge (Open-Ended)` task with no support stage revealed before it | ✅ |
| 🎯 Quiz Master | `quiz_master` | In a quiz group, at least `quizMasterThreshold` right first time (see [Quiz groups](#quiz-groups)) | ✅ |
| 🔧 Code Fixer | `code_fixer` | A real console error, then a real pass with different code (not on a `Debug Code Task`); or, in a sandbox, an error then an error-free run with different code | ✅ tasks only |
| 🔨 Persistence | `persistence` | On a code or Code Arrange task, at least `persistenceMinFails` **different** failed submissions, then a real pass | ✅ |
| 📚 Resourceful Coder | `resourceful_coder` | Opened a Topic Library topic themselves (not one the tutor sent), in a task or a sandbox | – |
| ⌨️ Keyboard Wizard | `keyboard_wizard` | Used a listed shortcut (Ctrl/Cmd+Enter, undo/redo, Ctrl+/, Tab / Shift+Tab in the editor, Delete, Ctrl+F, Ctrl+S, a Desktop app shortcut) | – |
| 🚀 Ready to Code | `ready_to_code` | On a code task, a real edit within `readyToCodeSeconds` of the task opening | – |
| 🧩 Code Arranger | `code_arranger` | Right **first time** on an Arrange task (`code_arrange`, whatever its `taskActivity`) | ✅ |
| ✨ Autocomplete Ace | `autocomplete_ace` | Accepted a code-editor autocomplete suggestion, in a task or a sandbox | – |
| 🐦 Early Bird | `early_bird` | First joined at least `earlyBirdMinutes` before the tutor pressed **Start** (suggested once the session starts; not tied to a task) | – |
| 🤝 Helpful Coder | `helpful_coder` | Helped a stuck classmate through peer help, and the classmate pressed 👍 Useful on something they sent or used their suggested change (on the task the help was for) | – |
| 🗺️ Side Quester | `side_quester` | Marked at least `sideQuesterMinDone` [side-quests](AUTHORING_GUIDE.md#side-quests) Done in the session, on any tasks. Done is self-reported, so it is suggested only and the tutor decides | – |
| 📖 Word Smith | `word_smith` | Right **first time** on every vocab task they have tried (a graded quiz tagged `Quiz: Vocabulary Check` or `Quiz: Vocabulary Match`, any quiz type), and at least `wordSmithMinTasks` of them (see [Vocab tasks](#vocab-tasks)) | – |
| 🤩 Emoji Artist | `emoji_artist` | Ran Python or HTML code with an emoji they added in a string, or in HTML text or an attribute (comments, and emoji the task's code already had, don't count), in a task or a sandbox; typed, pasted or picked all count | – |
| 🏗️ Station Builder | `station_builder` | Made a real pass on a Space station activity task (see [Activity badges](#activity-badges)) | ✅ |
| 🏋️ AI Trainer | `ai_trainer` | Got a Classifier pad ready (every thing has its drawings) and then made a real pass | ✅ |
| 🖱️ Steady Hand | `steady_hand` | A real pass on a Mouse skills task with no misses (a miss is a gesture that was not the answer: wrong target, wrong drop, wrong kind of gesture) | ✅ |
| 🔭 Prediction Pro | `prediction_pro` | Right **first time** on a `Quiz: What Do You Expect the Code to Do` task | ✅ |
| 💯 Perfect Round | `perfect_round` | A real pass on a Classifier (live round), Next Word or Real or AI task where every try in the round was right; bonus tries are not counted | ✅ |
| 🧐 Real Spotter | `real_spotter` | Finished a Real or AI round with every pair right, on the first attempt at the task | ✅ |
| 🎭 AI Fooler | `ai_fooler` | A real pass on a Classifier task where the pad got a try wrong and the student then taught it that drawing (before the round ended) | – |
| 🔤 Keyboard Ace | `keyboard_ace` | A real pass on a Keyboard skills task in a typing mode (type text, type code, falling words) with every item at 100% accuracy; speed is never counted | ✅ |
| 📜 Storyteller | `storyteller` | A real pass on a Next Word task where the student wrote words of their own and the AI added at least 5 words from them | – |
| 🌡️ Honest Check-in | `honest_check_in` | Rated 4 or lower out of 10 on a confidence check, then a real pass on the next checked code or Arrange task (the last rating before the pass counts; see [below](#finisher-recap-hero-and-honest-check-in)) | ✅ |
| 🏁 Finisher | `finisher` | Did every task in the lesson themselves, optional ones included (see [below](#finisher-recap-hero-and-honest-check-in)) | ✅ |
| 🦉 Recap Hero | `recap_hero` | Right **first time** on every core question of a recap (see [below](#finisher-recap-hero-and-honest-check-in)) | ✅ |
| 🧠 Problem Solver · 🧪 Experimenter · 💡 Creative Coder · 😂 Comedy Coder · 🧘 Focused Coder · 🧭 Project Explorer · 📈 Knowledge Builder · 🙋 Great Question · 🏹 Sharp Shooter · ✍️ Word Wizard · 🎨 Design Master · 🦸 Independent Coder · 🦁 Brave Coder · 🌱 Growing Coder · 🔁 Comeback Coder · 🎤 Show and Tell · 💬 Great Answer · 🧑‍🏫 Code Teacher · 🕵️ Teacher Trap · 🧹 Tidy Coder · 🔦 Edge Explorer · 🧷 Careful Checker · 💭 Understanding the Explainer | `problem_solver`, `experimenter`, `creative_coder`, `comedy_coder`, `focused_coder`, `project_explorer`, `knowledge_builder`, `great_question`, `sharp_shooter`, `word_wizard`, `design_master`, `independent_coder`, `brave_coder`, `growing_coder`, `comeback_coder`, `show_and_tell`, `great_answer`, `code_teacher`, `teacher_trap`, `tidy_coder`, `edge_explorer`, `careful_checker`, `understanding_the_explainer` | Tutor-only: never suggested | – |

No badge is for being first. Every student who does the thing earns it (their earliest task that
qualifies, once per lesson), and a tutor's dismissal only affects that student.

🐦 Early Bird compares two clocks (the student's device when they joined, the tutor's when they
pressed Start), so it is never auto-awarded. It is judged against the session's latest Start.

Tutor-only badges have no rule yet; a rule can be added to the same definition later without
changing the id.

### Finisher, Recap Hero and Honest Check-in

These read what the class already records; nothing extra is asked of the student or the lesson.

- 🏁 **Finisher.** A task with no check that you edited for the student doesn’t count, and while the class is on a task with no check the badge is only suggested: Auto-award gives it once you move on or end the session. Every task except information tasks needs a real pass. A poll, rating or open
  answer with no check counts once answered. A code task with no check (Make It Your Own) counts
  once the student has made a real edit on it and pasted nothing large on it (at any time); a task
  with tests needs a passing test run. An unchecked Electronics task records no edits, so a
  lesson with one can't earn Finisher unless the task has `badgeHints: { suppress: [finisher] }`,
  which leaves it out. The lesson needs at least 3 counted tasks.
- 🦉 **Recap Hero.** A recap is a task group with an `informationType: recap` slide whose heading or
  title says "recap" (a recap slide used for new teaching is not one). Its questions are the graded
  quizzes and Arrange tasks after that slide in the same group; `priority: optional` ones don't
  count. It needs at least 2, all right first time.
- 🌡️ **Honest Check-in.** The rating must come before the pass. The class can read a badge's reason,
  so it never says the rating.

### Vocab tasks

📖 Word Smith reads every **graded** quiz whose `taskActivity` is `Quiz: Vocabulary Check` or
`Quiz: Vocabulary Match`, whatever its `quizType` (match, multiple choice, fill in the blanks, or
short answer with a `check`), inside a group or not. A vocab-tagged confidence check, poll or
unchecked short answer has no right answer, so it never counts. The exact rule, re-checked as the
class works:

- a vocab task counts when the student's **first** answer to it was a real pass;
- one vocab task whose first answer wasn't right rules them out for the session (a pending
  suggestion disappears), even if they fix it later;
- vocab tasks they haven't answered yet don't count either way, so it can be suggested before the
  class reaches the last one;
- they need at least `wordSmithMinTasks` (default 2) right first time, and the lesson needs at
  least that many vocab tasks. The suggestion names the latest one.

### Quiz groups

A quiz group is a task group (`group:` in YAML) with at least `quizMasterMinQuizzes` **graded**
quizzes: multiple choice, match, fill in the blanks, and short answer with a `check`. Confidence
checks never count. The group is judged once the student has answered all of its graded quizzes, or
once the class has moved past it; a question they never answered counts as not right. Only a
student's first answer to each question counts.

## Activity badges

Activity tasks (`taskType: activity`: Classifier, Next Word, Real or AI, Keyboard, Mouse, Station)
have no code to run, so their rules read the activity's own summary of the passing submission. An
activity that wants a badge has a `badgeResult(task, state)` hook
([activities.md](../architecture/activities.md)); the live timeline stores its answer on the pass
attempt as a small `result` of plain numbers (never anything the student typed). The tasks are
found by **activity**, not `taskActivity`, and a task can also be added with `badgeHints.suggest`.
Activity rounds are marked as you go, so the log holds only the passing submission: a badge sees
the round as it stood at the pass, and anything done after it (teaching the last miss, bonus tries)
is not seen. `coreItems` / `liveTestSize` / `guesses` set the round; only the core counts.

| Badge | Activity | Reads (from the pass) | Notes |
|---|---|---|---|
| 🏗️ Station Builder | Space station | the pass itself | every student who passes earns it |
| 💯 Perfect Round | Classifier (live round), Next Word, Real or AI | `tries`, `right`, `core`: every core try right | Classifier: the pad never missed. Next Word: every guess was the likeliest word. Not Mouse or Keyboard |
| 🧐 Real Spotter | Real or AI | every core pair right, first attempt | every student who does it earns it |
| 🎭 AI Fooler | Classifier | `misses` and `taught` both above 0 | "Teach it this one" counts; the round must still be open when they teach |
| 🔤 Keyboard Ace | Keyboard (type text, type code, falling words) | `accuracy` 1 (and `missed` 0) | speed is never read; `find_key`, `symbols`, `shortcuts` and `edit_text` have no accuracy, so never trigger it |
| 🏋️ AI Trainer | Classifier | `readyAt` | the pad must have become ready (`readyAt` is a number); nobody is ranked. Suggested at the pass, not when the pad became ready |
| 📜 Storyteller | Next Word | `ownWords` above 0 and `generated` at least 5 | `generated` counts words the AI added from the student's own writing (not the lesson texts) |
| 🖱️ Steady Hand | Mouse | `misses` is 0 | see below |

**Mouse misses.** The Mouse view counts a miss for each gesture that was not the answer to the
item on screen: a gesture on the wrong target, a drop on the wrong target, or the wrong kind of
gesture on the right target (a click on a drag item, a right-click on a double-click item). Not
misses: the first click of a double-click, resting on a target when the item is not a hover,
a gesture on empty stage, and keyboard presses. Old saves have no count and read as 0.

## Pattern → badge

The pattern comes from `taskActivity` (see [Task activity patterns](#task-activity-patterns)).

| `taskActivity` | Badges it can trigger |
|---|---|
| `Code Task, Debug Code Task` | 🐛 Bug Hunter (and never 🔧 Code Fixer: fixing the bug *is* the task) |
| `Code Task, Copy the Code` | 📋 Code Builder |
| `Quiz: What Is the Error?`, `Quiz: Fix a Common Bug` | 🔍 Code Detective |
| Any Arrange task (`code_arrange`), by format rather than pattern | 🧩 Code Arranger |
| `Code Task, Challenge (Open-Ended)` | 🔓 Challenge Solver |
| Any checked code or Code Arrange task | 🌡️ Honest Check-in (after a confidence check), 🔨 Persistence, 🔧 Code Fixer, 🚀 Ready to Code |
| Graded quizzes in a group | 🎯 Quiz Master, 🦉 Recap Hero (after a recap slide) |
| `Quiz: Vocabulary Check`, `Quiz: Vocabulary Match` | 📖 Word Smith |
| `Quiz: What Do You Expect the Code to Do` | 🔭 Prediction Pro |
| Activity tasks (by activity, not `taskActivity`) | see [Activity badges](#activity-badges) |

Pattern badges need a `check` on the task: attempts are only recorded for checked tasks.

## Badge × module coverage

| Badge | Python | Turtle | Arcade | HTML | Scratch | Filesystem | Desktop | Electronics | Quizzes |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Pattern badges (🐛 📋 🔓), 🔨 Persistence | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | – |
| 🔍 Code Detective, 🎯 Quiz Master, 📖 Word Smith | – | – | – | – | – | – | – | – | ✅ |
| 🔧 Code Fixer | ✅ | ✅ | ✅ | ✅ runtime errors | ❌ no console | – | – | – | – |
| 📚 Resourceful Coder | ✅ | ✅ | ✅ | ✅ | ❌ no Topic Library | ✅ | ✅ | ✅ | ✅ |
| ⌨️ Keyboard Wizard | ✅ editor | ✅ editor | ✅ editor, not the game | ✅ editor, not the preview | ✅ Blockly | ✅ | ✅ | ✅ | – |
| 🚀 Ready to Code | ✅ | ✅ | ✅ | ✅ | ✅ block moves | ✅ | ✅ | ✅ | – |
| 🧩 Code Arranger | Arrange tasks, wherever the lesson offers them | | | | | | | | – |
| ✨ Autocomplete Ace | ✅ editor | ✅ editor | ✅ editor | ✅ editor | ❌ no code editor | – | – | – | – |
| 🐦 Early Bird | any lesson (not a task) | | | | | | | | |
| 🤝 Helpful Coder | ✅ | ✅ | – | ✅ | ✅ | – | – | – | – |
| 🗺️ Side Quester | ✅ | ✅ | – | ✅ | ❌ not yet | – | – | – | – |
| 🤩 Emoji Artist | ✅ strings | ✅ strings | ❌ not yet | ✅ text and attributes | ❌ no code | – | – | ✅ strings | – |
| 🔭 Prediction Pro | – | – | – | – | – | – | – | – | ✅ |
| 🏁 Finisher, 🦉 Recap Hero, 🌡️ Honest Check-in | any lesson with the tasks they read | | | | | | | | |
| 🏗️ 🏋️ 🖱️ 💯 🧐 🎭 🔤 📜 Activity badges | – | – | – | – | – | – | – | – | [Activity tasks](#activity-badges) |

"–" means the badge has no signal there. The live signals (console errors, topic opens, shortcuts,
first edits, autocomplete, emoji runs) are recorded from each module's work area; see the plan's PR sequence for when each
lands.

## Sandboxes

⌨️ Keyboard Wizard, ✨ Autocomplete Ace, 🤩 Emoji Artist, 📚 Resourceful Coder and the sandbox version of 🔧 Code Fixer count in the
teacher's session sandbox and in a student's personal sandbox. Badges that need a checked task
(the pattern badges, 🧩, 🎯, 🔨 and 🚀) don't.

The session report records the teacher sandbox in full (when the class went in, for how long,
after which task, the tutor's explainer and pushes, and each student's last sandbox code) as a
*possible lesson gap*, and each student's personal sandbox as activity only (time, runs, error
runs, fixes).

## Badge Summary task

An information task with `informationType: badges` shows **Today's Coding Moments**:

```yaml
  - type: information
    informationType: badges
    title: "🎖️ Today's Coding Moments"   # optional heading; this is the default
    explainer: Look what we did today!   # optional, shown above the wall
```

The title is shown exactly as written: the platform adds no emoji of its own, so start the title
with one if you want one. It is also the first line of **Copy class summary**.

- **Students** see their own badges as a sticker sheet flipping in one by one, then the class wall
  grouped by badge ("🐛 Bug Hunter: Alex, Sam"). A student with no badges gets a warm line about
  the class, never an empty state.
- **The teacher** sees a projector-friendly class wall and **Copy class summary** (plain text,
  grouped by badge). The presentation window shows the wall only.
- Names only, never counts or ranks. Revoked badges drop out.
- **Solo:** skipped, exactly as if it were `taskMode: live` (solo badges are a later feature).
- The session report has the same wall in its **Coding moments** section, with student labels
  ("Student 3") because reports are anonymised.
- **Badges with names (CSV):** the tutor can download who earned which badge, by name (roster
  name when matched, else the typed name), from the end-of-session report, the End & Go to Home
  step, or the live report in Reports. It is made in the tutor's browser from the live session
  and never saved, so it can't be fetched once that window is closed. For Pencilcase awards.

## badgeOptions

Optional, on the lesson envelope. Leave it out to use the defaults.

| Option | Default | Allowed | Tunes |
|---|---|---|---|
| `quizMasterThreshold` | `0.8` | a number from 0 to 1 | 🎯 share right first time |
| `quizMasterMinQuizzes` | `3` | a whole number ≥ 1 | 🎯 graded quizzes a group needs |
| `persistenceMinFails` | `2` | a whole number ≥ 1 | 🔨 different failed submissions before the pass |
| `readyToCodeSeconds` | `10` | a number > 0 | 🚀 seconds to the first real edit |
| `earlyBirdMinutes` | `5` | a number > 0 | 🐦 minutes before Start a student must join |
| `sideQuesterMinDone` | `2` | a whole number ≥ 1 | 🗺️ side-quests marked Done in the session |
| `wordSmithMinTasks` | `2` | a whole number ≥ 1 | 📖 vocab tasks right first time |

## badgeHints

Optional, on any task: lists of badge ids.

- `suggest`: treat a real pass on this task as the badge's trigger, for a task whose
  `taskActivity` doesn't say so. Only the pattern and activity badges (`bug_hunter`, `code_builder`,
  `code_detective`, `challenge_solver`, `code_arranger`, `prediction_pro`, and the nine [activity
  badges](#activity-badges)) can be suggested this way.
- `suppress`: never suggest this badge from this task (for example `ready_to_code` on a task that
  opens with a long read, or `code_fixer` on a task that deliberately starts broken without being
  a Debug Code Task).

```yaml
id: badge-hints-example
type: composed
title: Badge hints example
description: A debugging task that isn't tagged as one, and a slow-start task.
badgeOptions:
  quizMasterThreshold: 0.75
  readyToCodeSeconds: 15
tasks:
  - title: Mend the broken greeting
    moduleType: python
    taskActivity: Code Task
    badgeHints:
      suggest: [bug_hunter]
      suppress: [code_fixer]
    explainer: The greeting has a mistake in it. Fix it so it prints hello.
    starterCode: 'prnt("hello")'
    check:
      type: output
      operator: contains
      value: hello
  - title: Read, then write
    moduleType: python
    taskActivity: Code Task, Meaningful Change
    badgeHints:
      suppress: [ready_to_code]
    explainer: Read the code carefully first, then change the loop to count to 5.
    starterCode: |
      for i in range(3):
          print(i)
    check:
      type: output
      operator: contains
      value: '4'
```

Unknown badge ids, other keys, and out-of-range options are validation errors
([validation-errors.md](validation-errors.md)).

**In the Builder:** task editor → Authoring notes tab → **Badge hints** (every task except
information tasks). *Also suggest* offers the pattern and activity badges and *Never suggest* the
rule-backed ones, so only valid ids can be picked; a badge is in one list at most, and clearing
both lists removes `badgeHints`. A read-only line above them names the badges the task's
`taskActivity` pattern (or, for an Arrange task, its format) already triggers. `badgeOptions` is YAML-only.

## Task activity patterns

`taskActivity` stays free text, but the platform reads the Glossary pattern it names
(`src/shared/taskActivity.js`, the platform copy of the content workspace's Lesson Format
Glossary). Case, spacing, punctuation and `,` vs `:` after the format don't matter. An
unrecognised pattern is a validation **warning**, and the task then triggers no pattern badge.

| Format | Written as | Patterns (id) |
|---|---|---|
| Information | `Information` or `Information: <pattern>` | Brief Description (`brief_description`), Coming Up Next (`coming_up_next`), Take It Further (`take_it_further`), Tooling Introduction (`tooling_introduction`) |
| Code Task | `Code Task` or `Code Task, <pattern>` | Complete Example (`complete_example`), Meaningful Change (`meaningful_change`), Copy the Code (`copy_the_code`), Debug Code Task (`debug_code_task`), Challenge (Open-Ended) (`challenge_open_ended`), Take It Further (`take_it_further`), Make It Your Own (`make_it_your_own`), Visual Fun Application (`visual_fun_application`), Tooling Introduction (`tooling_introduction`) |
| Arrange Task | `Arrange Task` or `Arrange Task, <pattern>` | Meaningful Fill in the Blanks (`meaningful_fill_in_the_blanks`) |
| Quiz (pedagogical) | `Quiz: <pattern>` | What Do You Expect the Code to Do (`quiz_what_do_you_expect`), When to Implement (`quiz_when_to_implement`), Fix a Common Bug (`quiz_fix_a_common_bug`), What Is the Error? (`quiz_what_is_the_error`), Which Line Is Wrong? (`quiz_which_line_is_wrong`), Confirm / Recall the Syntax (`quiz_confirm_the_syntax`), Vocabulary Check (`quiz_vocabulary_check`), Which of These Is a [Type] (`quiz_which_of_these_is_a_type`), Vocabulary Match (`quiz_vocabulary_match`), Block Match (`quiz_block_match`), Design (`quiz_design`), Confidence Check (`quiz_confidence_check`), Concept Refresh Check (`quiz_concept_refresh_check`), Which Construct Fits? (`quiz_which_construct_fits`), Meaningful Fill in the Blanks (`meaningful_fill_in_the_blanks`) |
| Quiz (mechanical) | `Quiz, <type>` | Multiple Choice (`quiz_multiple_choice`), Match (`quiz_match`), Fill in the Blank (`quiz_fill_in_the_blank`), Short Answer (`quiz_short_answer`), Confidence Rating (`quiz_confidence_rating`), Poll (`quiz_poll`) |
| Activity | `Activity, <label>: <mode>` | The activity's label, id or YAML type (`Activity, Binary: to_decimal`, `Activity, Mouse`) |

Pattern ids are stable: badges and reports store them, so a renamed pattern gets an alias instead.

## Signals the rules read

Rules read a per-student timeline of events, never Firebase directly
(`src/badges/timeline.js`): `attempt`, `sandbox_run`, `topic_open`, `reveal`, `complete_shown`,
`paste`, `override`, `shortcut`, `first_edit`, `early_join` (built from `firstJoinedAt` and the
session's `startedAt`), `autocomplete` and `peer_help` (built teacher-side from peer help: a
helper's item the stuck classmate marked 👍 Useful or whose change they used; students can't
read each other's peer help, so it is never a student signal), `side_quest_done` (a side-quest
the student marked Done, from `sideQuestLog`; self-reported and never checked) and `emoji_run`. An `attempt` event of an activity task also carries an optional `result` from the
activity's `badgeResult` hook (see [Activity badges](#activity-badges)).

`emoji_run` is the student's first Run (or Run tests) of code with an emoji they added that the
program would show (emoji already in the task's code stages, `copyCode` or the tutor's sandbox
code don't count; one more of the same emoji does): inside a Python string literal, or in HTML text or an attribute value. Python `#` comments,
HTML `<!-- -->` comments and CSS / JavaScript comments (in `<style>`, `<script>`, `.css` and `.js`
files) don't count, and plain digits, `#`, `*`, ©, ® and ™ aren't emoji. The student's device
checks the code on Run (`src/shared/emojiInCode.js`, for modules whose `meta.language` is
`python` or `html`), never per keystroke and never storing code, and writes
`studentSignals/{id}/emojiRun` once (`{ firstRunAt, context, taskId }`). A new badge that needs a new signal adds an
event type there; a new stored field needs its own data-model sign-off.

## In the tutor's suggestions panel

Every suggestion names the task it came from, as text beside the reason (no hover needed): the
task's title looked up from the suggestion's `taskId` (groups and composed lessons included),
**Sandbox** for a session or personal sandbox, or **No task** (🐦 Early Bird). A reason that
already quotes the task title doesn't repeat it. An **Award all** row whose students earned the
badge on different tasks shows each student's task beside their name.

## Admin catalogue badges

Tutors can also award **manual-only** badges that an admin adds in Admin Portal → **Badges**,
with no deploy: an emoji, a title and a blurb (Firestore `badgeCatalogue`). They are never
suggested and lessons can't name them in `badgeHints`. Their ids can't clash with a built-in
badge, and every badge's emoji is unique. An archived catalogue badge leaves the tutor's picker
but still shows wherever it was awarded. Students see the emoji, title and blurb stored on the
award itself.

## Adding a built-in badge

**Badge check (Ryan, 25 Oct 2026, Hub #226).** Every new badge, built-in or Admin catalogue, passes this check first. Answer the five questions before any code, and write the
answers in the PR or handoff:

1. **Who can earn it?** Anyone who does the behaviour. It is not a prize for the few.
2. **Can a child who is struggling earn it?** Effort badges (tried again, fixed a bug, asked, came
   back to it) must be within reach of every child.
3. **Does it rank anyone?** No badge for speed, for being first or for doing the most. If the
   answer is yes, don't ship it.
4. **What does it say about a child who hasn't got it?** If it reads as "you failed", reword it or
   drop it.
5. **Is it a surprise?** Award badges after the work. A lesson never advertises a badge as the
   prize for doing a task, because expected rewards undermine interest more than unexpected ones.

Badges never gate progress and are never compulsory. Nothing on the class screen shows badge
tallies, counts or a list of who has or hasn't got one. Show it stays the tutor's invite, with
names hidden. After a term, check the badge counts per child: if a few children have none, change
the badges, not the children. The evidence is in Ryan Hub `drafts/research-motivation.md`. It
comes mostly from older students, so treat it as design guidance, not proof.


`npm run new:badge -- <id> --emoji <emoji> [--title "<Title>"] [--blurb "<Blurb>"] [--tutor-only]`
scaffolds `src/badges/definitions/<id>.js` (a stub rule with two examples, or a tutor-only
badge), registers it and adds a row to the table above. The `new-badge` skill
(`.claude/skills/new-badge/SKILL.md`) covers the rest, including a new signal. Why badges work
this way: [ADR 0011](../adr/0011-live-badges-registry-and-rules.md).
