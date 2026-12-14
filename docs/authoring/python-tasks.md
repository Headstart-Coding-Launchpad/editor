# Python Code Task Fields

Field reference for `python` module code tasks in a `composed` lesson. Set `moduleType: python` on each such task; use `moduleId` when it belongs to a named Python workspace. For the lesson envelope and common task fields see `docs/authoring/lesson-schema.md`. For Python check types see `docs/authoring/python.md`.

---

## Fields

| Field | Required | Type | Notes |
|---|:---:|---|---|
| `starterCode` | No | string | **Legacy.** Code loaded when no carry-through exists. Use a `role: starter` entry in `codeStages` in new lessons; see below. |
| `completeCode` | No | string | **Legacy.** Reference solution (builder preview/copy). Use a `role: complete` entry in `codeStages` in new lessons; see below. |
| `copyCode` | No | string | Read-only reference panel shown above the student editor; does not replace the student's code. |
| `copyAfter` | No | string | The exact text of the line the `copyCode` lines go after. The panel shows that line dimmed ("after this line"), then the typed lines in green with **Add**, then the starter line after it ("before this line"). See **Change view** below. Also on Turtle and Arcade Kit tasks. |
| `copyBefore` | No | string | For a change at the top of the code: the line the `copyCode` lines go before ("before this line"). Not with `copyAfter`. |
| `copyIdeas` | No | idea array | 2 to 4 ideas for a make it your own task, each a tab in the **What to change** box: `emoji`, `title`, `copyCode`, optional `copyAfter` / `copyBefore`. Not with `copyCode`. See **Idea tabs** below. |
| `codeStages` | No | stage array | Intermediate stages (`label`, `code`, optional `role`). Teachers can send any stage to students; Support stages open read-only without replacing student code. A feedback check may target a stage by zero-based index for a preview/recovery offer. |
| `carryCodeFrom` | No | integer or null | Task ID to carry saved code from. |
| `interactionMode` | No | string | `run` (default) or `submit`. |
| `tests` | No | test array | Automated test cases. See **Task Tests** below. |
| `setupCode` | No | string | Hidden setup: Python run first on every Run, in the same program, never shown. See [python.md](python.md#hidden-setup-setupcode-setupnote). Also on Turtle tasks. |
| `setupNote` | No | string | One short line above the editor saying what `setupCode` made. |
| `showBlocks` | No | boolean | Default `true`: coloured block brackets beside the lines each `:` line controls, with a **Blocks** button to hide them. `false` hides both. See [python.md](python.md). |
| `puzzle` | No | object | Puzzle rules `{ onlyEdit, maxLines, par }` and the `max_lines` check. See [python.md](python.md#puzzle-rules-puzzle-and-the-max_lines-check). Also on Turtle tasks. Lock single lines with a `#@lock` marker line above them ([python.md](python.md#locked-lines-lock)). |

**`interactionMode` combinations:**
- `run` or omitted: Run executes Python; checks run against output/code/status.
- `submit`: Submit checks code text only; use `type: code` checks.
- `tests` present: **Run Tests** button appears. Only **Run Tests** sets task completion. Plain **Run** stays interactive.

**Stage object:** `role` may be `starter`, `support`, or `complete`; omitted `role` defaults to `support`. The first Starter is the default, and teachers may apply any Starter to a class or individual learner. Every Support stage is an offerable read-only reference. A Complete stage can be revealed read-only before the student or teacher explicitly takes it over, using the same preview-then-replace flow as a Support stage. Legacy `core` and `extension` roles remain readable as Support, and `solution` remains readable as Complete.

**Stage `show` (Complete and Support stages):** a Complete stage shows the student only what changes from the lesson's step before it (the default, no field); `show: full` shows the whole program instead. A Support stage shows it all unless it sets `show: change`. **Stage `changeNote`** (optional, Complete or Support stage with the change view): one plain sentence, 120 characters or fewer, shown above the change (`changeNote: Add a line inside the loop that says each number.`). See **Change view** below.

**Current authoring convention:** author `codeStages` entries with `role: starter` and `role: complete` instead of the separate `starterCode`/`completeCode` fields — see the Minimal Example below. `starterCode`/`completeCode` remain fully supported at runtime (student, teacher-live, reset, carry-through, preview, print, and sandbox paths all still read them when an equivalent stage is absent), but the current Builder authoring UI no longer creates or edits them. See `docs/authoring/legacy-lesson-compatibility.md` for the full compatibility table.

For the full runtime mechanics — when stages are offered, what's destructive vs. read-only, why a stage can't carry its own `check`, and the Solo-mode self-serve complete-code load — see "Code stage runtime behaviour" and "Solo-mode complete-code self-reveal" in `docs/authoring/lesson-schema.md`.

### Change view

A Complete stage is usually the step before it plus a line or two. By default (no `show`, or `show: change`) a Python Complete stage shows only that change, each change placed by a line of the step before it, under the stage's `changeNote` if it has one; `show: full` shows the whole program as plain text:

```text
  Add a line inside the loop that says each number.
      total += n             after this line
      print("added", n)      [ADD]
```

- **What it compares.** The lesson's step before the stage, never the student's own code, so every student sees the same change: a student with a renamed variable, a typo or an extra line sees exactly what a student who matches sees, and none of their own lines show as lines to remove. The step before is the nearest earlier Complete stage, or whole-program Support stage (at least as many lines as the code the task starts from and holding at least half of them; a short hint, or one with `show: change`, never counts), of the task; else, for a task that carries code (`carryCodeFrom`), the Complete stage of the task it carries from; else the task's Starter (or `starterCode`). A task that carries code from another lesson (`carryCodeFromLesson`), or has no code before the stage at all, has no step to compare with: the stage shows whole, unmarked. If that step reads as too big a change, the one before it is tried. It is worked out in the browser and never stored.
- **What shows.** Each changed row says what to do in a filled pill (no `+`, `-`, `±` or `→` signs): new lines in green with **Add**, already indented. Removed lines in red with **Remove**. A line that only gains text is one green row: the part already there dimmed, the new text green, bold and underlined, with **Add** (`circle(100, "gold")` to `circle(100, "gold", x=100, y=100)` marks only `, x=100, y=100`). A small swap inside a line is one amber row with **Change**: only the old piece, struck through in red, then the new piece, green and underlined (`range(5)` to `range(3)` marks only the 5 and the 3). A line where more than about half the characters change, with 3 or more separate changes, with only spaces changed (`x=1` to `x = 1`) or with a different indent, is its old line in red, then its new line in green. The line is compared by whole names, numbers and strings, never letter by letter; a string that keeps its start or end shows only the whole words that change (`print("Hi")` to `print("Hi there")` marks only ` there`). A line that only moves is the indent note. Each new line is placed by the line before it, dimmed, with **after this line** (at the top of the program, the line after it, with **before this line**). If that line appears more than once, the line after it or the two lines before it are used instead. Lines that only need indenting are one violet note, each line with **Indent**: "Indent these 3 lines (4 spaces in)". No line numbers: students add lines, so numbers shift.
- **Ignored.** `#@lock`, `#@slot` and `#>` marker lines, spaces at the ends of lines, blank lines, and tabs versus spaces of the same width.
- **Too much change.** When the lesson's own step is too big (more than half of the stage's lines new or re-indented, more than 3 separate changes, one block of new lines over 8 lines, or a new line with no line that places it), the stage shows the whole program with the changed lines marked, and "A lot changed in this step, so here is all of the code. Green lines are new, red lines go." There is no **Show only the changes** then. A stage the same as the nearest step before shows the whole program unmarked. The validator warns when a Python Complete stage with the change view (also with no `show`) is too big a step from the one before. A `changeNote` over 120 characters is cut to 120 on screen (a validation warning).
- **Controls.** **Show all the code** shows the whole program with the changes marked, with its 🔒 Locked tags and your line hints (**Show only the changes** goes back). The changes on their own show no lock tags or line hints. In Solo, the load button reads **Replace my code with this** while the changes of the Complete stage it loads show; it still loads the whole stage. The tutor's send stage, the tutor's Complete tab, the "Student can see" preview and the Solo "See complete code" all show the same view, the same for every student.
- **Writing for it.** Keep each Complete a small, local change from the step before it, so the place line makes sense; split a step that rewrites most of the program, or set `show: full` on it. Give it a `changeNote` in the student's words ("Add a line inside the loop that says each number."). Python only (Python module tasks); `show: change` or `changeNote` on a Starter stage, or in another module, is ignored with a warning.
- **On a Support stage.** A Support stage is a few lines of the program, not all of it, so `show: change` reads it as an excerpt of the lesson's step before it (as above): the new lines show in green, each placed by a line of that code (**after this line** / **before this line**), as on a Complete stage. The lines the excerpt leaves out are never shown as lines to remove. A line of that code shows as changed (red, or one **Change** row) only when a new line of the excerpt only extends it or swaps a small piece of it (`range(5)` to `range(3)`); a line that is very different is just a new line. The excerpt may sit at any indent (lifted out of a `def` or loop): the lines of the step before are read at its indent, so only a line it moves deeper or shallower than its neighbours shows as a re-indent. So give each new line a line of the step before (usually the starter) next to it in the excerpt to place it by (the validator warns when no line of a Support stage is in the starter code, or when it holds all of the starter code): an excerpt of new lines only has no place, and shows all of itself in green with "Here is all of this hint. Green lines are new, red lines go." The "more than half of the lines are new" fall-back does not apply (most of a hint is new); more than 3 separate changes or a new block of more than 8 lines still shows the whole excerpt. **Show all the code** shows the whole excerpt, marked. To remove a whole line, or anything at the very start or end of the program, use a Complete stage. The tutor's send stage (a Support stage revealed from the roster) shows the same view, the same for every student.

The Copy code panel can use the same look: `copyAfter: "size -= step"` (or `copyBefore` for a change at the top) shows that line dimmed, then the `copyCode` lines in green with **Add**, then the starter line on the other side of them (the next starter line after a `copyAfter` line, the one before a `copyBefore` line; blank lines skipped), dimmed with **before this line** (or **after this line**), so the child sees the new lines slot in between and nothing is replaced. That second line shows only when the place line matches exactly one starter line, there is a starter line on that side, and no `copyCode` line repeats or extends either line; otherwise only the place line shows. A typed line that only extends the place line itself, or the starter line right next to it on the typed side (just after a `copyAfter` line, just before a `copyBefore` line), shows only the extension, as in the change view; any other line stays all green. The starter is the task's Starter stage, else `starterCode`. Write the line exactly as it is in the starter (spaces at the start and end don't matter): the place line shows with the starter's indentation when it matches one starter line, or several that are indented alike, else as you wrote it. The `copyCode` lines show as written, so give them the indentation they have in the program. `copyCode` stays an example the student types, so checks are unchanged. A tutor's own "Type this out" text drops the place line.

- **Lines the new line wraps (Indent note).** When the last `copyCode` line opens a block (ends in `:`, such as `while energy > 0:` or `for i in range(5):`), the box works out which starter lines after the place now go inside it and shows them under the typed line as one violet note, **Select these 3 lines and press Tab** (one line: **Select this line and press Tab**), each line at its new indent with **Indent**. **The note needs a Complete stage** that holds the typed lines at the place (nothing else to author). It lists the starter's next lines that the Complete stage puts further in, inside the block, even with new lines among them; a line that stays out, such as a score line after the loop, is left out. No Complete stage, or one where the list can't be read whole (a line in the block was also edited, or the line after the block isn't the starter's next one), means no note. The place line must match one starter line; otherwise (carried code with no starter, say) the box shows only the typed line, as before. The starter line beside the typed line is not shown when it is in the note (with `copyBefore`, the line before the place is shown with **after this line** instead, or no place line on the program's first line). Python, Turtle and Arcade Kit.
- **Where the child's own lines go (`#@yours`).** A `copyCode` line whose text is only `#@yours`, at the indent you want, shows as a dashed, italic **some code goes here** row at that indent, with no side label, so the child types the lines around it and writes their own lines there: `copyCode: "    elif roll == 1:\n        #@yours"`. The marker is never shown or typed: the tutor's student window shows the words, the key row and typing statistics skip it, and the printed lesson shows `# some code goes here`. A tutor's own "Type this out" text can use it too. A line ending in `:` followed by `#@yours` gets no Indent note (the block's lines are the child's).

On the student's screen (the calm code screen, Python only) the Copy code lines and a Complete stage's change view share one box titled **What to change** above the code: the change view when that stage is open, else the Copy code lines, never both. A Support stage's change view is a hint, only part of the program, so it shows in its own **What to change** box and the Copy code lines stay (the load button still says it loads the complete code). It is open when the task opens and folds to one line after the first passing Run (never a failed one), once per task view; a tap opens it again and it then stays as the student leaves it. Name it "the *What to change* box" in lesson text. The touch key row puts the symbols this task's code uses (its complete code, code stages and `copyCode`) first, so a new symbol is one tap away.

A Support stage with the change view (the hint names `circle(...)`, a line the student already has, so the new `text(...)` line is placed after it; the student's other lines are left out):

```yaml
codeStages:
  - label: Starter
    role: starter
    code: |
      from stage import *
      background("skyblue")
      circle(50, "gold", x=200, y=150)
      square(40, "brown", x=80, y=260)
  - label: Hint 1
    role: support
    show: change
    code: |
      circle(50, "gold", x=200, y=150)
      text("Hi!", x=200, y=240)
```

```yaml
copyCode: "turn += 10"
copyAfter: "size -= step"
codeStages:
  - { label: Starter, role: starter, code: "size = 100\nstep = 5\nsize -= step" }
  - { label: Complete, role: complete, show: change, code: "size = 100\nstep = 5\nsize -= step\nturn += 10" }
```

### Idea tabs (`copyIdeas`)

For a make it your own task, give the child two to four ideas to choose from instead of one change, with no comment lines in the code. Each idea is a tab in the **What to change** box, under "Pick one idea (or try them all)"; the open tab shows that idea's change exactly as `copyCode` would (its place line, **Add** rows, the starter line on the other side).

```yaml
copyIdeas:
  - emoji: "🌌"
    title: Swap the background
    copyAfter: 'colour = "orange"'
    copyCode: |2
          elif colour == "midnightblue":
              colour = "pink"
  - emoji: "🚀"
    title: Another picture
    copyAfter: "from stage import *"
    copyCode: 'pic = load_image("spaceship", size=16)'
  - emoji: "🎨"
    title: Add a third colour
    copyAfter: 'colour = "orange"'
    copyCode: |2
          elif colour == "blue":
              colour = "green"
```

- **Fields of each idea.** `title` (required, 24 characters or fewer reads best on a tab), `copyCode` (required, the lines as in the program, with their indentation), `emoji` (one emoji, shown before the title; a warning without one), and one of `copyAfter` / `copyBefore` to place the lines, as for `copyCode`.
- **A change, not only an add.** In a one-line idea, a line that swaps a small piece of the starter line right next to its place line (just after a `copyAfter` line, just before a `copyBefore` line) is one amber **Change** row for that starter line (`load_image("rocket")` to `load_image("spaceship")` marks only the swapped name), and the starter line past it shows on the other side. So to change a line, place the idea by the line before it. An idea of two or more lines only adds: a new `elif` branch never shows as changing the branch next to it. (The task's own `copyCode` keeps showing such a line as a new line, so existing lessons look the same.)
- **What the child does.** The first tab is open when the task opens (each task, and each student on a tutor's screen, has its own). The tabs wrap onto more lines in a narrow box, so every tab shows whole. Tapping a tab (or the arrow keys, once a tab has focus) shows that idea; it never changes the child's code, and nothing is right or wrong about which tab is open: the open tab stays on the child's screen and is not saved or sent. The box folds after a passing Run as usual. Checks are unchanged: write a check that any of the ideas passes (or none), as for any make it your own task.
- **Tutor.** The tutor's student view shows the same box with its tabs (StudentModal left column, "student can open this") and **Student can see** lists **Idea tabs: 3**, previewing the box. The tutor can click through the tabs there (without changing the child's screen) and see the child's code live as usual; which tab the child has open is not shown. A tutor's own **Type this out** text (Tools > Edit Type this out) replaces the tabs for that student or the class; saving it empty saves no text for them, so the tabs show (on other tasks empty text hides the box).
- **Rules.** Not with `copyCode` on the same task (a validation error). Python only: on other modules it is ignored, with a warning, and it shows only on typed code tasks (never on a quiz, Code Arrange or information task). The printed lesson lists each idea. The Builder shows the tab names on the Settings tab and keeps the field; edit it in the lesson file. The ideas' code counts for the touch key row.

---

## Task Tests

When `tests` is present, students must pass all tests to complete the task. Each test provides pre-set inputs to `input()` calls and checks the resulting output.

```yaml
tests:
  - id: t1
    name: Greet Alice
    inputs:
      - name: username
        value: Alice
    check:
      type: output
      operator: contains
      value: "Hello {username}"
```

| Field | Required | Notes |
|---|:---:|---|
| `id` | Yes | Stable string ID, e.g. `"t1"`. |
| `name` | No | Display name in builder and student results. |
| `inputs` | Yes | Ordered values provided to each `input()` call. |
| `check` | Yes | Check evaluated after the test run. Supports all non-DOM check types. |

**Input object:** `{ name?: string, value: string }`. `name` is used for `{name}` placeholder substitution in `check.value`.

**Placeholder substitution:** `{username}` in a check value is replaced with the corresponding input's `value` at run time.

Excess `input()` calls beyond the test's entries receive an empty string.

---

## Minimal Example

```yaml
id: python-minimal
type: composed
title: Python Minimal
description: A short Python lesson.
tasks:
  - id: 1
    moduleType: python
    title: Hello
    explainer: Print `Hello`.
    codeStages:
      - label: Starter
        role: starter
        code: |
          # Print Hello below
    check:
      type: output
      operator: contains
      value: Hello
```
