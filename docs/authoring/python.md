# Python Module Code-Task Authoring

Everything needed to author Python code tasks in a composed lesson. For envelope and common task fields see `docs/authoring/AUTHORING_GUIDE.md`.

---

## Composed Lesson and Python Module

```yaml
id: python-for-loops
type: composed
title: Python For Loops
description: Practise loops in Python.
levelId: python-level-1
modules:
  - id: python-practice
    type: python
    sandbox:
      sandboxStarter: |    # optional — pre-loaded code shown in this module's sandbox
        # Try anything here!
```

---

## Code Task Fields

Author starter and complete code as `codeStages` entries with `role: starter` / `role: complete` — this is the current authoring convention and what the Builder's own UI creates and edits:

```yaml
  - title: Print a message
    moduleType: python
    moduleId: python-practice # optional — omit when one Python workspace is enough
    explainer: Use `print()` to show text.
    codeStages:
      - role: starter
        label: Starter
        code: |
          print('Hello')
      - role: complete
        label: Complete
        code: |
          print('Hello Headstart')
    copyCode: |               # optional — read-only panel above the student editor
      print('Hello Headstart')
    carryCodeFrom: 1          # optional — carry saved code from task ID
    # carryCodeFromLesson: { lesson: python-1-11, task: 6 }  # optional instead — the student's own code from an earlier lesson
    interactionMode: run      # optional — run (default) | submit
    showBlocks: false         # optional — hide the editor's block brackets (default true)
    slowMo: { enabled: true } # optional — step through the run line by line; see Slow-mo
    check:
      type: output
      operator: contains
      value: Hello Headstart
```

**`interactionMode` combinations:**
- `run` or omitted: Run executes Python; checks run against output/code/variables/status.
- `submit`: Submit checks code text only; use only submit-compatible checks (`type: code`).
- `tests` present: **Run Tests** button appears. Only **Run Tests** sets task completion. Plain **Run** stays interactive.

**Block brackets (`showBlocks`):** the Python editor draws a coloured bracket beside the lines each `:` line (`if`, `elif`, `else`, `for`, `while`, `def`, …) controls, and colours that colon to match. The colour follows the header's depth, so an `elif`/`else` shares its `if`'s colour. A header whose next line isn't indented gets no bracket, which is itself the clue. Students and tutors can hide the brackets with the editor's **Blocks** button (remembered on that device). Set `showBlocks: false` on a task to hide both the brackets and the button, for example once a level should read indentation unaided. The Builder's **Block brackets** checkbox sets the same field. The same field works on Turtle, Arcade Kit and Electronics (MicroPython) tasks.

**Legacy `starterCode` / `completeCode`:** older lessons author starter and complete code as separate `starterCode: "..."` / `completeCode: "..."` string fields instead of `codeStages` roles. Both still work fully at runtime and are read whenever an equivalent stage is absent, but the current Builder UI no longer creates or edits them — don't use them in new lessons. See `docs/authoring/legacy-lesson-compatibility.md`.

---

**Carry from an earlier lesson.** `carryCodeFromLesson: { lesson, task }` starts the task from each student's own saved code on that task of an earlier lesson (two-lesson projects), using the stock lesson id. Students the tutor hasn't matched to the class list wait; anyone with nothing saved gets `starterCode`. Not with `carryCodeFrom` on the same task. Turtle tasks take it too. See [Two-lesson projects](AUTHORING_GUIDE.md#two-lesson-projects-carry-from-an-earlier-lesson).

## Line Hints

Put instructions **next to** a line of starter code instead of in a comment the student has to read around, delete or accidentally break. A line whose trimmed text starts with `#>` is a **line hint**: it is removed from the code and its text is shown in full as an amber 💡 row **under** the next line, its arrow pointing at the start of that line's code (no gutter icon; nothing sits on the code line itself, so the cursor is always drawn where the letters go; a tap on the row puts the cursor on the line). A line with a hint and a tutor's pin shows the hint row first, then the tutor's note. The hint is never part of the student's code. Lines inside a triple-quoted string (`"""…"""` or `'''…'''`) are never hints.

```yaml
    codeStages:
      - role: starter
        label: Starter
        code: |
          #> Change "red" to your favourite colour
          colour = "red"
          for i in range(3):
              #> Print the colour here
              #> Use the colour variable, not the word
              pass
```

- A marker attaches to the **next non-marker line**; its own indentation (and the target line's) doesn't matter.
- Several markers in a row stack onto the same line.
- A marker on the empty line where students should write works: put `#> Write your loop here` above a blank line.
- A marker with no line after it (the last thing in the code) gets a new empty line at the end, so a closing `#> Write your code here` marks where the student starts typing — no extra blank lines needed (YAML `code: |` drops trailing blank lines anyway).
- Markers work in `codeStages` of every role and in the legacy `starterCode` / `completeCode`. Support stages shown as a read-only reference show their hints too.
- Markers are stripped before the code is shown, saved, run, checked (`code_contains`, regex and every other check see the code without them), carried to a later task or mirrored to the teacher. The Builder's editor shows the raw markers so you can edit them; its Run and check buttons strip them.
- Hints show while the editor holds the starter (or a stage). When a student comes back to saved code, each hint re-attaches to the line that still reads the same (ignoring indentation) — if that line was deleted, or several lines now match, the hint is dropped. Deleting a hinted line removes its hint.
- An ordinary comment (`# …`) or a `#>` after code on the same line is left alone.

---

## Locked lines, hidden setup and puzzles

Three tools to save lesson time and focus a task, chosen per task. They work the same in Python and Turtle tasks.

### Locked lines (`#@lock`)

A line whose trimmed text is `#@lock` locks the **next non-blank line**. The marker is stripped like a `#>` hint; the locked line shows greyed with a small 🔒 icon at its end (read out as "Locked"), and students can't type in it, delete it, cut or paste over it, or re-indent it. They **can** add new lines before, between and after locked lines — the list is made on a locked line, and students add to it below.

```yaml
- id: 31
  moduleType: python
  title: Recolour the picture
  codeStages:
    - role: starter
      code: |
        from stage import *
        #@lock
        pixels = [["red", "red", "white"], ["white", "red", "red"]]
        # Change every "red" to "blue" here

        #@lock
        grid(pixels)
```

- **Enter** on a locked line adds a new line below it (or above it, with the cursor at the start of the line). Backspace or Delete can't join another line onto a locked line, but can remove an empty line next to one. Select-all + Delete removes everything except the locked lines.
- The arrow keys skip locked lines. Typing on one, or tapping it, shows "This line is locked" (also read out by screen readers); on a tablet the on-screen keyboard stays shut there.
- Locks follow their line by its text, like hints: they stay right through saving, reloading, a support stage and **Reset** (which puts the starter back with its locks). Write `#@lock` in other `codeStages` too if a stage should lock lines the starter doesn't.
- Tutors see the locks in the student's card view (StudentModal), Go Live and support-stage references.
- A `#@lock` can sit with `#>` hints above the same line. A `#@lock` with nothing after it locks nothing (a warning).
- Validation warns when the complete code drops a locked line or needs it at another indentation — students can't do either.
- Copy the Code (`copyCode`) is unchanged.

### Locked lines with editable values (`#@lock-values`)

A line whose trimmed text is `#@lock-values` locks the **next non-blank line except its values**: the text between a plain string's quote marks, and its numbers. The name, `=`, the quote marks, brackets and everything else on the line stay read-only, so a Level 1 student can make `hero = "Zara"` their own without breaking the quote marks or the name.

```yaml
codeStages:
  - role: starter
    code: |
      from stage import *
      #@lock-values
      hero = "Zara"
      #@lock-values
      city = "Leeds"
      headline = f"{hero} wins in {city}"
      text(headline, "black", y=200, size=24)
```

- Each value has a light box with a dashed outline — the same "you can change this" look as a draggable number with [live scrubbing](#live-scrubbing-scrub) — and the line ends in a 🔒 icon (read out as "Change the values only"). The rest of the line is greyed like a locked line.
- Clicking, tapping or Tab on the line selects the nearest value whole, so typing replaces it (a second click puts the cursor inside it). The arrow keys and Tab / Shift-Tab go from value to value, then on to the next line that can change; the cursor never rests on the locked part, and the touch keyboard stays shut there. Typing that would change anything outside a value (the name, a quote mark, a new line) does nothing and shows "Only the values on this line can change" beside the cursor until the next key.
- An empty string (`name = ""`) stays editable: a small box between the quote marks shows where to type. A student can empty a string, but not delete a number completely (it must stay a number).
- Values are plain strings and numbers. f-strings (their `{name}` is code), `r"…"`/`b"…"` strings, triple-quoted strings and comments stay locked.
- Scrubbing works on the line's numbers and colour strings, and typing a new value redraws the
  Stage half a second after the student stops typing (see [Live scrubbing](#live-scrubbing-scrub)).
- The lock follows its line by its shape (the line with its values blanked out), so it survives saving, reloading, a support stage, **Undo** and **Reset**. Checks see the whole program as usual.
- Validation warns when a `#@lock-values` line has no string or number to change (it is then fully locked), and when one has no line after it.

### Edit zones: one-line slots and lines that stay first or last (`#@slot`, `#@lock-first`, `#@lock-last`, `puzzle.noNewLines`)

For tasks where the student should write or change **one specific line**, or where nothing may go before or after a line.

```yaml
- title: Give the Robot an Antenna
  moduleType: python
  setupCode: |
    def draw(robot):
        ...
  setupNote: draw() is ready-made. It draws whatever parts are in the robot dictionary.
  puzzle: { noNewLines: true }
  codeStages:
    - role: starter
      code: |
        #@lock-first
        from stage import *
        #@lock
        robot = {"body": "steelblue", "head": "silver"}
        #> Add the antenna here
        #@slot

        #@lock-last
        draw(robot)
```

- **`#@lock-last`** locks the next non-blank line like `#@lock`, and **nothing can be added after it**. Typing, Enter or a paste below it puts the new line just **above** it instead, with "This line stays last. Add your code above it." (read out to screen readers). Enter on the line itself also adds above it. It ends in "🔒 nothing below" (read out as "Locked · nothing below"; the note shows on hover). Use it for the line that uses the student's work (`draw(robot)`, `grid(pixels)`).
- **`#@lock-first`** is the same the other way round: **nothing can be added before it**; new lines go **below** it ("This line stays first. Add your code below it."), its tag "🔒 nothing above".
- At most one of each per task. Validation warns when there are more, when one has no line after it, and when the complete code has lines on a fenced side.
- **`#@slot`** marks the **next line, blank or not**, as a place the student types **exactly one line**. It shows as a dashed row with a soft yellow wash, "✎ your line goes here" while empty and its `#>` hint as a row under it (the ✎ is read out, and hovering shows, "This space takes one line"), so give it a `#>` hint saying what to write. Enter there goes to the next slot (or past the last one; in the last slot with nothing after it, it shows "This space takes one line"), never a new line; so does Enter on the locked line just above a slot. Selecting across slots and deleting clears their text (pasting over such a selection is refused), a multi-line paste is refused, and Backspace or Delete can't join another line onto it ("This space takes one line"). It keeps its indentation, so a slot in a loop body stays in the loop. Start it empty with a `#>` hint saying what to write, or give it a line to change. **`#@slot 2`** (up to 5) allows a small block of up to that many lines. Several slots per task are fine.
- **`puzzle.noNewLines: true`**: students can't add a line anywhere ("No new lines in this task. Change the lines you can edit."); they edit the editable lines and fill the slots. With slots, everything is fixed except the line the student writes. With `onlyEdit`, it is "change one line, add nothing", the Debug task case: `puzzle: { onlyEdit: [4], noNewLines: true }`.
- These guard the student's own typing only. Reset, a support stage, carried code and a tutor's edit go through as written. Slots and fences follow their lines through saving and reloading, as locks do.
- Python and Turtle tasks, side-quest starters included. Tutors see the same outline and tags in the student's card view and Go Live.

### Hidden setup (`setupCode`, `setupNote`)

`setupCode` is Python that runs **first, every Run, in the same program** as the student's code, and is never shown. Use it for data students shouldn't spend lesson time typing.

```yaml
- id: 32
  moduleType: python
  title: Add three songs
  setupCode: |
    playlist = ["Intro", "Theme"]
  setupNote: playlist already exists
  showVariables: { mode: view }
  codeStages:
    - role: starter
      code: |
        # playlist already exists. Add three songs to it.
```

- Its variables are the student's: they show in the name-tag panel (`showVariables`) and checks (`variable_*`, the Stage) see the whole program's state. Code checks (`code_contains`, `max_lines`, …) see only the student's code.
- The student's line numbers (errors, the red error line, `#@peek`, slow-mo, hints, `scrub` ranges) are unaffected; slow-mo never steps through the setup.
- An error in the setup is the author's: students see "This task's setup has a problem — tell your tutor." and never its traceback (the full error is in the browser console). Validation can't run Python, so it checks brackets, quotes and indentation only — **preview the task once**.
- `setupNote` (optional, one short line) shows above the editor, e.g. "playlist already exists".
- Works with `carryCodeFrom` (the carried code is the student's; the setup is the task's) and with `tests`. Free play (a sandbox) never runs it. In Turtle the setup runs after the turtle module is ready, so it can draw.
- Don't call `input()` in setup (a warning); submit-mode tasks never run it.

### Puzzle rules (`puzzle`) and the `max_lines` check

```yaml
- id: 33
  moduleType: turtle
  title: Draw the star in 4 lines
  puzzle:
    onlyEdit: [2]   # optional: lock every non-blank starter line except these
    maxLines: 4     # optional: at most this many lines of code
    par: 1          # optional: lines changed or added compared with the starter
    noNewLines: true  # optional: students can't add lines (see Edit zones above)
  check:
    - type: max_lines
```

- `onlyEdit` is a shortcut for `#@lock` on every non-blank starter line except the listed ones. Line numbers count the starter as the student sees it (marker lines don't count). Students can still add lines, unless `noNewLines` is on.
- `maxLines` shows a live "3 / 4 lines" counter above the editor (read out to screen readers; red when over). **Lines of code** are non-blank lines that aren't only a comment; locked lines count, `setupCode` doesn't.
- The **`max_lines`** check passes when the code has at most `puzzle.maxLines` lines of code (or the check's own `value`). It needs no run, and its default hint is "Can you do it in 4 lines? A loop might help." (set `hint` to change it). Python and Turtle tasks.
- `par` is **never** pass/fail. After the task passes, the student sees "Solved in 2 changes (par 1)", or "Solved at par ⭐" when matched (the star always comes with words). Changes are lines of code changed, added or removed compared with the task's own starter (blank and comment lines don't count; re-indenting a line changes it).
- Every puzzle must be solvable within its rules: validation errors when the complete code is over `maxLines`, and warns when it takes more changes than `par`, or when `maxLines` has no `max_lines` check.
- The tutor's student card shows "Solved at par" or "Over line limit". The session report adds `linesUsed` and `changesFromStarter` from each student's passing run ([session-reports.md](session-reports.md)).

---

## Side-quests

A Python code task can carry up to three optional, unchecked `sideQuests` (`title`, `kind`,
`explainer`, `starter`) that a student opens in their own scratch Python editor once they pass
the task. They never change the task's code or what `carryCodeFrom` copies. See
[Side-quests](AUTHORING_GUIDE.md#side-quests).

## Automated Tests

```yaml
  - title: Greet the user
    explainer: Ask for a name and print `Hello <name>`.
    codeStages:
      - role: starter
        label: Starter
        code: |
          name = input('What is your name? ')
          print('Hello', name)
    tests:
      - id: t1
        name: Greet Alice
        inputs:
          - name: username
            value: Alice
        check:
          type: output
          operator: contains
          value: "Hello {username}"   # {username} substituted with Alice
```

When `tests` is present, a **Run Tests** button appears. Students must pass all tests to complete the task. Plain **Run** remains interactive but does not gate completion.

| Field | Required | Notes |
|---|:---:|---|
| `id` | Yes | Stable string ID, e.g. `"t1"`. |
| `name` | No | Display name in builder and student results. |
| `inputs` | Yes | Ordered values provided to each `input()` call. |
| `check` | Yes | Evaluated after the test run. Supports all non-DOM check types. |

**Input object:** `{ name?: string, value: string }`. `name` is used for `{name}` placeholder substitution in `check.value`.

---

## Python Variable Checks

Evaluated after the Python run completes. `value` accepts a JSON-encoded string (`"42"`, `"[1,2,3]"`) or plain string. Python literals `True`, `False`, `None` are also recognised.

| Type | Extra fields | Notes |
|---|---|---|
| `variable_exists` | `name` | Variable exists in scope |
| `variable_type` | `name`, `value` | Type matches. Aliases: `str`/`string`, `int`/`float`/`number`, `bool`/`boolean`, `list`/`tuple`/`array`, `dict`/`dictionary` |
| `variable_equals` | `name`, `value` | Variable equals value |
| `variable_not_equals` | `name`, `value` | Variable does not equal value |
| `variable_dict_contains` | `name`, `value` | Dict contains value (any key) |
| `variable_dict_equals` | `name`, `value` | Dict deep-equals value |
| `variable_dict_key_value` | `name`, `key`, `value` | Dict key `key` equals value. `key` is compared as text, so `key: 1` and `key: "1"` are the same; quote it anyway for clarity |
| `variable_array_contains` | `name`, `value` | List contains value |
| `variable_array_equals` | `name`, `value` | List deep-equals value |
| `variable_array_nth_item` | `name`, `index`, `value` | List item at zero-based index equals value |

Variables are read from the program's top level when it ends. Names starting with `_` (such as
`_total` or `_`) are never captured, so a variable check can't see them:
give checked variables a plain name. They are read **including when the program stops with an
error** (since 2026-10-14; before that an erroring run had no variables). A run that errors still
fails completion, so this only matters to feedback checks.

---

## Name-Tag Panel (`showVariables`)

Shows students what their program is **holding**, not just what it printed: one name tag per
variable, with its name, a small type label and its value. Off unless a task sets
`showVariables`. Works on Python and [Turtle](turtle.md#name-tag-panel-showvariables) tasks.

```yaml
# View: show the variables after Run (or at the #@peek line)
- id: 12
  moduleType: python
  title: What did input() store?
  showVariables:
    mode: view          # view (default) | predict | target
    at: end             # end (default) | marker — stop at the #@peek line
    hide: [answer2]     # optional: names never shown
  codeStages:
    - role: starter
      code: |
        name = input("Name? ")
        shout = name.upper()
        print("Hi " + shout)

# Predict: students fill empty tags BEFORE running; Run marks each one ✓ or ✗
- id: 13
  moduleType: python
  title: What's in the variables?
  showVariables:
    mode: predict
    predict: [score, lives]   # the tags students fill in
  codeStages:
    - role: starter
      code: |
        score = 5
        lives = 3
        score = score + 5
        lives = lives - 1
  check:
    - type: variables_predicted   # every listed prediction was right
      names: [score, lives]

# Predict with answer boxes that fit the value, and predicting the TYPE (p6-27)
- id: 15
  moduleType: python
  title: Text or Number?
  showVariables:
    mode: predict
    predict:
      - name: door_open
        answer: boolean        # True / False buttons
      - name: coins
        answer: number         # a number field (numeric keypad on tablets)
      - name: colour
        choices: [red, blue, green]   # buttons
      - greeting               # a plain name: today's free text box
    predictType: [typed, age]  # pick the kind of value, not the value
  codeStages:
    - role: starter
      code: |
        typed = "12"      # what the player typed
        age = int(typed)
        door_open = not True
        coins = 3 + 4
        colour = "blue"
        greeting = "Hi"
  check:
    - type: variables_predicted
    - type: types_predicted       # every predictType was right

# Target: target tags; each turns green (✓ On target) when the variable matches after Run
- id: 14
  moduleType: python
  title: Hit the target
  showVariables:
    mode: target
    target:
      score: 10
      lives: 2
      bag: ["key", "map"]
  check:
    - { type: variable_equals, name: score, value: 10 }
    - { type: variable_equals, name: lives, value: 2 }
    - { type: variable_array_equals, name: bag, value: ["key", "map"] }
```

| Field | Notes |
|---|---|
| `mode` | `view` (default): show the variables after Run. `predict`: the student types what each `predict` variable will hold, then Run reveals ✓ / ✗ per tag. `target`: the panel shows each `target` value; a tag turns green with ✓ when the variable matches after Run, and an unmade variable reads "not made yet". |
| `at` | `end` (default): the values when the program finishes, or when it stops with an error. `marker`: the values the **first time** the program is about to run the line after a `#@peek` line (below). |
| `hide` | Names never shown (on top of the ones always hidden). |
| `predict` | Predict mode: the variables students predict, in order. Each entry is a plain name (today's free text box) or `{ name, answer, choices }`, where `answer` says what the tag takes: `boolean` (**True** / **False** buttons), `number` (a number field: whole numbers and decimals, numeric keypad on touch screens) or `text` (the text box between quote marks, so it reads as text); `choices: [...]` (two or more values: text, numbers, `true`/`false`) shows one button per choice instead. See **Answer boxes** below. Predict mode needs `predict` or `predictType`. |
| `predictType` | Predict mode: the variables whose **type** students predict, not their value. Each entry is a name or `{ name, choices }`: the student picks one of the panel's own type labels, **text**, **number**, **true/false** and **list**; `choices` (two or more of those labels) limits them, e.g. `choices: [text, number]` before a level has met lists. After Run the real type label shows with ✓ / ✗. A task may predict one variable's value and another's type. Check with `types_predicted`. |
| `target` | Target mode: `{ name: value }`. Values are YAML: numbers, text, `true`/`false`/`null`, lists and dicts. Required in target mode. The green tags are **display only** — the `variable_*` checks decide completion, so add them. A list or dict target is drawn with the same visual as the real value (e.g. target swatches), so "make your palette look like this" works. |
| `visuals` | `true` (default): lists and dicts are drawn as what they hold (see **List and dict visuals** below). `false`: today's plain tags for the whole task — use it when the automatic choice would mislead (e.g. `["orange", "lime"]` meant as fruit). |
| `stageLists` | How a list of rows passed to the [Stage](#stage-drawing-beside-the-console)'s `grid()` in this run shows: `size` (default) — just the tag, type and size, e.g. `pixels: list, 8 × 8, drawn on the Stage`, so the picture doesn't appear twice; `picture` — colour names and hex codes as the small picture as well, to teach "the list *is* the picture" (palette numbers always show as a number table, never a picture); `tiles` — rows of tiles. A flat list drawn with `grid(…, width=…)` always shows as tiles wrapped at that width, whatever `stageLists` says. Ignored with `visuals: false`. |
| `link` | `true` (default): each tag and its variable in the code are **linked** — see **Linked tags** below. `false`: tags and code are not marked. |
| `lockRun` | Predict mode only. `true` (default): **Run (on a slow-mo task, ▶ Run (slow-mo); with `slowMo.separateButton`, Slow-mo and Step too) stays disabled until every `predict` tag has an answer** (anything non-blank) **and every `predictType` tag has a type picked**, with "Fill in your predictions first" beside Run in words (a tooltip too, and the button's accessible description). After the student's first Run of the task the lock is gone for good, so they can change the code and run again. The presenter (Go Live, the presentation window) is never locked, a tutor's remote Run still runs, and the personal sandbox isn't locked. `false`: Run works with the tags empty. |
| `placement` | Predict mode only, Python. `above` (default since 2026-10-22): **until the student's first Run of the task, the tags sit above the code**, framed in purple, so they are the first thing the student sees; on a tablet or small screen there is no Tags tab until then, so they stay in view with the editor. After the first Run (it survives a reload) the panel goes back to its usual place with the ticks and crosses. `side`: the tags sit in the panel's usual place from the start; set it only where a task needs that. Every predict task, whatever its placement, gives each **empty tag a purple border and a slow glow** until it's filled (a still ring with reduced motion; never on the tutor's copy), and the "Fill in your predictions first" words beside a locked Run are a button that puts the cursor in the first empty tag. |

**Linked tags** (`link`, on by default). Each tag gets one of six clearly different colours **and** a small number, and every real use of that variable in the editor gets the same: a coloured underline with a soft background, and the number drawn small above the end of the name. So the `small` tag and the `small` on line 3 match by colour and number, never colour alone (colour-blind students, projectors). Predict tags are linked from the moment the task opens; view-mode tags once a run shows them; target tags from the start. Featured tags (predict or target names) come first, then the other variables; at most six tags are linked.

- Only real uses of the variable are marked: not the same word inside a string or a comment, after a dot (`city.lower`), or as a keyword argument's name (`size=26`). An f-string's `{name}` is code, so it is marked.
- Hovering, focusing or tapping a tag marks its variable in the code more strongly; hovering a marked variable in the code, or putting the cursor on it, outlines its tag. The marks never move the code's lines or hide the cursor.
- Tutors see the same links in StudentModal's code view and in Go Live.

**What a tag shows.** One tag per variable, in the order the code first names them. Type labels:
`text`, `number`, `true/false`, `list`, `dict`, `None` (and `tuple`, `set`, or the Python type name
for anything else). Text keeps its quotes, so `"5"` and `5` look different. Long text, long lists
and nested values are cut short with a **Show all** button. If the student runs again, tags whose
value changed are marked "changed". Always hidden: imported modules, functions, classes,
`__dunder__` names and anything imported from the `turtle` or `stage` modules. Variables made by
hidden setup code show like any other variable.

**List and dict visuals** (`visuals`, on by default). The panel picks the visual from the value:

| Value | Shows as |
|---|---|
| A list where **every** item is a colour the Stage knows (CSS name, PICO-8 name or hex) | Colour swatches, each with its index and its text (`0 "red"`) |
| A list of numbers | Bars, each labelled with its index and value (Okabe-Ito blue; below zero, striped vermilion) |
| A flat list that `grid(…, width=…)` drew this run | Tiles wrapped at that width, the indexes running on (`0`–`7`, then `8`–`15` …), so index = row × width + column shows: swatches for colours (see-through cells chequered), plain numbers for palette numbers (never bars), plain tiles for anything else |
| A list of anything else (text, emoji, mixed, nested lists of different lengths) | Tiles with the index under each |
| A 2D list (equal-length rows) of colours, with `"none"`/`None` for see-through cells | A small picture, cells outlined, with a row and column ruler |
| A 2D list of anything else, palette numbers included (whether or not `grid()` drew it) | A small table with row and column indexes, the numbers plain (never tinted); it scrolls inside the tag on narrow screens |
| A dict | Labelled cards: the key as the title, the value under it; a colour value also shows a swatch |
| A dict of numbers | Labelled bars |

- **Index numbers always show** on list visuals.
- **The exact Python value is one tap away**: tap the visual or press **Show value** to see it as
  text, so `"5"` and `5` still differ (a list mixing them stays as tiles).
- **Mixed or ambiguous lists fall back to tiles.** `["apple", "orange"]` isn't all colours, so it
  shows as tiles. A task that still gets a wrong guess switches visuals off with `visuals: false`.
- **Palette numbers always show as numbers** (whole numbers 0–15, or indexes into a `palette`):
  a 2D list as a table, a flat list drawn with `width=` as wrapped number tiles. They are never
  tinted, drawn as a picture or shown as bars, whatever `stageLists` says: the panel shows the
  *data*, the Stage shows what it draws. A 2D list that mixes colour names and numbers is a table
  too; only colour names, hex codes and see-through cells make a picture.
- **Sizes.** Pictures scale to the panel's width; long lists scroll inside the tag. The panel reads
  up to 50 items a list and about 1,000 values a variable, which fits a 32 × 32 picture; a bigger
  2D list (or one cut short) shows as tiles. In slow-mo each step keeps less (about 20 × 20).
- **Changed items.** After a re-run, the swatch, bar, cell or card that changed gets an orange ring
  and a ● (and "changed" for screen readers), not only the whole tag. In slow-mo the changed item
  pulses with its tag (never with reduced motion).
- **Screen readers** hear every item, e.g. "palette, item 0: red" (in a wrapped list, "pixels,
  item 9 (row 2, column 2): white"), tables by row ("pixels, row 1: 0, 1, 1, 0") and pictures as
  a summary: "pixels: 8 by 8 picture, 5 colours: red 12, white 40, …". Colour is never the only
  signal.

```yaml
- id: 21
  moduleType: python
  title: Add two colours to the palette
  showVariables:
    mode: view
    stageLists: picture   # a list of colour names drawn with grid() shows as a picture here too
  codeStages:
    - role: starter
      code: |
        palette = ["red", "orange", "gold"]
        palette.append("green")
        palette.append("blue")
```

**The `#@peek` marker.** With `at: marker`, put a line reading `#@peek` in the starter code just
above the line to stop at. Like a [`#>` line hint](#line-hints) it is stripped before the student
sees the code, and it follows that line if the student moves code about (it is lost if the line is
deleted or duplicated, and the panel then shows the end of the run). The panel shows the variables
when the program is **about to run** the marked line for the first time — so a peek above
`shout = name.upper()` shows `name` but not yet `shout`. Inside a function the tag set includes
that function's own variables. If the program never reaches the line (a branch that didn't run),
the panel says so and shows the end of the run. Only the first `#@peek` in the code counts; it
attaches to the next line of code, skipping blank and comment lines.

**Where it stopped is shown, not just explained.** With `at: marker` and a `#@peek` line, the
editor draws a dashed purple band with ⏸ in the gap above the marked line, reading **"The tags
show the values here"**. It is there from when the task opens, before any run, so in predict mode
students see where to predict, and it moves with the line as they edit. It looks nothing like
slow-mo's amber "this line ran" band. The panel gets a header line, **"Values just before line
N"**, with N the line number the student sees in the editor, in every mode (empty predict tags
included). After a run that never reached the line, the panel keeps its note, the band reads
**"The program never reached this line"** and the header says **"Line N never ran"**. The tutor's
StudentModal and Go Live show the band and the header too. Screen readers hear "Values shown just
before line N". There is nothing to author beyond `at: marker` and the `#@peek` line, and a hint
can point at it ("Stop at the bar. Which lines have run so far?"). Prefer predicting from the end;
use a peek when a part-way stop is the point of the task.

**`variables_predicted` check** (`names` optional — default: every `predict` name). Passes when
every listed prediction matches the value the panel shows after Run, using a forgiving
comparison decided by the real value's type:

- **text**: quotes optional (`Sam`, `"Sam"` and `'Sam'` all match `"Sam"`); spaces around it don't
  matter, capitals do.
- **number**: `5`, `5.0` and `5.00` all match `5`; `"5"` in quotes is text, so it does **not** match
  the number `5` — that's the point.
- **True / False / None**: any capitals.
- **list, tuple, set, dict**: written as Python (`[1, 2]`, `("a", 2)`, `{"a": 1}`), each item by the
  same rules; set order is ignored.

Use it only with `mode: predict`; validation rejects it otherwise, and names it lists must be in
`predict`. It needs a real run, so `lessons test-checks` reports it as needing a run. Each Run in
predict mode (with changed predictions) is recorded for the session report's `predictions`.
Picked answers (True / False, a choice) and number-field answers are judged by exactly the same
rules as typed ones.

**`types_predicted` check** (`names` optional — default: every `predictType` name). Passes when
every listed type prediction is the type label the panel shows for the real value after Run
(`"12"` is **text**, `int("12")` is a **number**). Needs `predictType` (validation rejects it
otherwise, and its `names` must be in `predictType`); needs a real run, like
`variables_predicted`. Type predictions are recorded in the same `predictions` report field,
marked `kind: type`.

**Tutor view.** The student card shows a 🏷️ chip ("Predicted 2/3", then "2/3 right"; "1/3 on
target" in target mode; type predictions count in the same chip) and, after a Run, small
thumbnails of up to two list visuals (swatches, a picture or bars). StudentModal shows the
student's panel, visuals included, with their predictions as they type or pick them. In **Go
Live** the presenter's panel, predictions and visuals included, shows on every screen.

**Answer boxes** (`predict` entries, p6-27). A plain name keeps the free text box, which takes any
value. Tell the panel what the answer will be and the box fits it:

- `answer: boolean` — two buttons, **True** and **False** (words, never colour alone), so a typo or
  `yes` can't be marked wrong for spelling. Screen readers hear "door_open: predict True or False".
- `answer: number` — a number field: whole numbers and decimals (`-3`, `2.5`), anything else is
  dropped as it's typed, and tablets show the number keypad.
- `answer: text` — the text box with quote marks drawn around it, so it reads as text.
- `choices: [red, blue, green]` — one button per choice, written as the panel writes values (text
  in quotes: `"red"`; `true` as `True`). A choice `"5"` is text and `5` is a number, so they can
  sit side by side. With `choices`, `answer` is ignored (a warning).

After Run, the real value shows with its visual next to the ✓ / ✗, whatever the box. A
`predictType` tag asks "— what type?" with one button per type label; after Run it shows "✓ Right
— it's number" or "✗ Not quite — it's text".

**Devices.** The panel sits under the output (Python) or between the drawing and the output
(Turtle). On narrow screens it stacks under the code and stays usable with the on-screen keyboard;
inputs and buttons are at least 44 px on touch screens (answer buttons — True / False, choices,
type labels — always). Every tag has a screen-reader text such as
"score: number 10", and ✓ / ✗ always come with words.

---

## Run counts (`runCounts`, `#@count`)

"How many times will this line run?" is the prediction worth making in a loop lesson: off-by-one
with `range()`, a line left outside the loop (it runs once), a nested loop (rows × columns). Mark
the line to count with `#@count` on the line above it, and set `runCounts` on the task. It works
with or without the [name-tag panel](#name-tag-panel-showvariables), on Python and
[Turtle](turtle.md#run-counts-runcounts-count) tasks.

```yaml
- id: 14
  moduleType: python
  title: Hip Hip Hooray
  runCounts: predict          # predict | show
  codeStages:
    - role: starter
      code: |
        for i in range(3):
            #@count
            print("Hip")
        #@count
        print("Hooray")
  check:
    - type: runs_predicted    # every marked line's prediction was right
```

The student predicts 3 and 1, presses Run, and sees **ran 3 times ✓** and **ran 1 time ✓**. A
student who predicted 3 for Hooray sees **ran 1 time ✗ · you said 3** next to the line that isn't
indented.

| Field / marker | Notes |
|---|---|
| `#@count` | A line whose trimmed text is `#@count` marks the **next line of code** (blank and comment lines are skipped), like [`#@peek`](#name-tag-panel-showvariables). It is stripped before the student sees the code and follows its line by its text when code moves (a deleted or duplicated line loses its count). Up to **3** marked lines a task: validation warns over 3 (only the first 3 count) and when a marker has no line after it. Mark the line inside the loop: marking a `for` / `while` line counts every check of the loop, one more than its passes. |
| `runCounts: predict` | A small number box at the **end** of each marked line in the editor ("How many times will this run?" for screen readers; whole numbers, the number keypad on tablets, at least 44 px on touch screens). **Run, Slow-mo and Step stay disabled until every box has a number**, with predict mode's words "Fill in your predictions first" — the same lock as the [name-tag panel's](#name-tag-panel-showvariables) `lockRun` (`showVariables.lockRun: false` turns both off). After the first Run the boxes become the count: **ran 3 times ✓**, **ran 1 time ✗ · you said 3**, **ran 0 times** for a line that never ran; every later Run updates the counts against the same predictions. |
| `runCounts: show` | No boxes: after each Run, each marked line reads **ran 3 times**. Useful in a Debug task ("this ran once; why?"). |

- **Counting** is each time the line is about to run (a loop body once a pass, a function's line
  once a call). On the Turtle Stage a marked `stamp()` or drawing line counts its runs, so "how many
  stars will it stamp?" is the same task: mark the `stamp` line.
- **Screen readers** hear "Line 3 ran 4 times. You predicted 4: right." after each Run.
- **Tutor view.** The student card's 🏷️ chip counts the boxes ("Predicted 1/2", then "1/2 right"),
  with the name-tag panel's predictions if the task has both. StudentModal shows the boxes' numbers
  as the student types them (while watched) and the counts after their Run. In **Go Live** the
  presenter's boxes and counts show on every screen; the presenter is never locked.
- **Session report:** each Run that reveals counts is recorded: `runCountPredictions` per student
  and `runCountFirstByLine` (with `offByOne`) per task — see [session-reports.md](session-reports.md).
- Not in slow-mo playback (the counts would give the run away), free play or a previous task's code.

**`runs_predicted` check** (`lines` optional). Passes when every marked line's prediction (or the
lines listed in `lines`) matches its real count: whole numbers, spaces ignored. Needs
`runCounts: predict`. `lines` are line numbers of the starter **as the student sees it** (marker
lines don't count): in the example above, `print("Hip")` is line 2 and `print("Hooray")` line 3.

**`line_run_count` check.** `line` (a starter line number, as above; default: the first `#@count`
line), `operator` (`equals`, the default, `min` or `max`) and `value` (a whole number). Passes when
that line ran that many times (at least / at most), so a completion check can say "the stamp line
ran 5 times" without depending on the drawing. It counts its line whether or not `runCounts` is
set (a task can count without showing anything).

```yaml
  check:
    - type: line_run_count
      line: 2          # or leave out for the #@count line
      operator: equals # equals | min | max
      value: 5
```

Both checks need a real run, so `lessons test-checks` reports them as needing a run.

---

## Slow-mo (`slowMo`)

`slowMo` lets students watch their program run one line at a time: which line ran, what each
variable holds after it, which pass a loop is on, and the output and drawing building up. Step-
through alone doesn't teach, so pair it with a prediction or one question (the name-tag panel's
predict mode, or `slowMo.question`). It is off unless `enabled: true`. Works the same on
[Turtle](turtle.md#slow-mo) tasks, and draws the [Stage](#stage-drawing-beside-the-console) step
by step.

```yaml
  - id: 31
    moduleType: python
    title: Watch the loop
    slowMo:
      enabled: true
      speed: 1.0                # optional — starting lines a second (default 1; slider 0.25–4)
      showVariables: true       # optional — name tags step by step (default false)
      question: After pass 3, what is total?   # optional — shown while paused
      separateButton: false     # optional — true: Run runs normally beside a 🐢 Slow-mo button
    codeStages:
      - role: starter
        code: |
          total = 0
          for n in [4, 7, 2, 5]:
              total = total + n
          print(total)
```

**Run plays it in slow-mo.** On a slow-mo task the Run button reads **▶ Run (slow-mo)**: it runs
the program and plays it back at the slider's speed. There is no separate Slow-mo button. The run
shortcut (Ctrl/Cmd+Enter), a Code Arrange board's Run and the tutor's remote Run do the same.
Pressing Run again records a fresh run (`input()` is asked again) and plays it from the start.
Before the first Run only the **speed slider** (starting at `speed`) shows above the editor; once
a run is playing or paused these controls join it (44 px+ buttons, an icon and a word each):

| Button | What it does |
|---|---|
| ⏸ **Pause** / ▶ **Play** | Pause stops on the current line; while paused the same button is Play, which carries on (once finished, it plays again from the start) |
| 👣 **Step** | One line forward |
| ↩ **Step back** | One line back, with the variables, output and drawing as they were |
| ⏮ **Restart** | Back to before the first line |
| ⏭ **Finish** | Straight to the end of the run, for a student who has seen enough. The output, drawing and check result are exactly as for a normal Run |

**`separateButton: true`** keeps the older layout, for a task that wants plain runs plus optional
slow-mo (a Solo Challenge, say): **Run** runs the program normally, and a 🐢 **Slow-mo** button
sits beside Pause, Step, Step back, Restart and Finish, all shown from the start. Slow-mo runs the
program and plays it back (pressed while paused it carries on; once finished it plays again from
the start), and Step's first press runs the program and shows line 1. Pressing Run ends a slow-mo
playback.

**While stepping:**

- The line that just ran has an amber band and a ▶. Its effects are already shown.
- A **loop pass counter** sits at the end of each loop's header line: "pass 3 of 4" when the code
  says how many (`range(4)` with plain numbers, or a written-out list, tuple, set, dict or text),
  "pass 3" otherwise (`range(n)`, `while`), and "finished: 4 passes" on the step where the loop
  ends.
- **Name tags** (when `showVariables: true`, or when the task has a [name-tag
  panel](#name-tag-panel-showvariables)) show the variables after each line. A tag that changed
  pulses once and shows up to three earlier values struck through, newest first. Inside a
  function the tags add its local variables. A predict-mode panel shows plain tags while stepping;
  its ✓ / ✗ come from the finished run. A target-mode panel keeps its targets.
- The **output** grows line by line, `input()` prompts and answers included. The **Stage** and
  the **Turtle** drawing build up step by step.
- The task's `question` shows while paused (after the first step).

**How it works (record, then replay).** A browser can't pause Python mid-run here, so Slow-mo
runs the whole program first, recording every line, and then plays the recording. `input()` is
asked while it records, before playback starts; the answers appear at the right step. Editing the
code ends slow-mo (the recording no longer matches), and so does Run Tests (and, with
`separateButton: true`, Run).

**Checks.** There are no slow-mo checks. The recorded run *is* the run: output, checks, the
attempt log and the tutor's card update exactly as for Run, once. The check result appears when
playback reaches the last line, or when ⏭ Finish is pressed.

**Runaway programs.** A recording stops at 2,000 lines run. The program is ended there, the
student sees "Slow-mo stops after 2,000 steps. Is there a loop that never ends?", and the run is
treated like one the student stopped (no check result, no attempt; `run_attempted` still passes).
Keep slow-mo programs short.

**Predict mode.** The [Run lock](#name-tag-panel-showvariables) (`lockRun`) applies to the slow-mo
Run as to any Run: a slow-mo predict task waits for every prediction before Run plays.

**Tutors.** In **Go Live** and presentation, the presenter's Run plays slow-mo on every screen:
their recording goes to every screen once and their Pause/Play, Step, Step back, Restart and
Finish drive the line, tags, output and drawing the class sees. Viewers see "🐢 Slow-mo · Step 4 of 12 · line 3", the question when paused, and no
controls. A very large recording is slimmed to fit (shorter values first, then no variables,
then no drawing). The session report records slow-mo use per student per task (`slowMoUsed`,
`slowMoRuns`, `slowMoSteps`; see [Session reports](session-reports.md)).

**Accessibility.** Under reduced motion nothing pulses; the line band is always still. The pulse
also stops above 2 lines a second, so nothing flashes 3 or more times a second. A live region
reads each step ("Step 5 of 11: line 3 ran. total is now 11 (was 4). Loop on line 2: pass 2 of
4.") while paused or playing at 1 line a second or slower.

**Builder:** the task editor's **Slow-mo** field (on/off, starting speed, name tags, question,
and "Keep a separate 🐢 Slow-mo button" for `separateButton`). Validation flags a `slowMo` that
isn't an object and an `enabled`, `showVariables`, `question` or `separateButton` of the wrong
type or a speed that isn't a positive number; it warns about a speed outside
0.25–4, a question over 200 characters, unknown keys, and a `slowMo` with no `enabled`.

---

## Stage (drawing beside the console)

> New to the Stage? [stage.md](stage.md) is the guide: coordinates, every call, placing things,
> common mistakes and how to design Stage tasks. This section is the full contract. Beat Maker
> (`from beats import *`: drum patterns as strings, shown as a step grid on the Stage) has its own
> guide and contract: [beats.md](beats.md).

A Python task can also draw. Code that imports the `stage` module gets a **Stage** pane: a fixed
400 × 400 drawing that appears once the code draws (or from the start when the task has a
`stageTarget`). `print()` still goes to the console. On a wide desktop the Stage sits beside the
console when the output side is wide enough, and above it otherwise; on tablets and small screens
it is the **Picture** tab of the result pane (see [Screen layout](#screen-layout-layout)). Drawing
is instant, like Turtle.

```yaml
  - id: 20
    moduleType: python
    title: A list is a picture
    codeStages:
      - role: starter
        code: |
          from stage import *

          heart = [
              [0, 1, 0, 1, 0],
              [1, 1, 1, 1, 1],
              [0, 1, 1, 1, 0],
              [0, 0, 1, 0, 0],
          ]
          grid(heart, palette=["white", "red"])
          print("Rows:", len(heart))
    stageTarget:              # optional: the picture to aim for
      code: |
        from stage import *
        grid([[0,1,0,1,0],[1,1,1,1,1],[0,1,1,1,0],[0,0,1,0,0]], palette=["white","red"])
      ghost: true             # optional: the faint target starts shown (default true)
    check:
      - type: stage_matches_target
        tolerance: 0.02       # fraction of the stage allowed to differ
        hint: Compare your picture with the faint target. Which red squares are missing?
      - type: output
        operator: contains
        value: "Rows: 4"
```

**The library.** `from stage import *` (or `import stage` and `stage.circle(...)`). Every call
draws straight away; later calls draw on top. Calls are **size first**: the simplest call is just
the size, and colour, position and the rest are added as students grow.

**While `input()` waits.** When the program stops to ask a question, the Stage shows everything
drawn so far (the tutor's view too), so a story that draws a scene and then asks the next
question shows that scene while the student answers. After the answer, drawing carries on as
before and the finished run's picture replaces it. Every `input()` in a run does this. Stage
checks still read the final picture. (In Slow-mo the drawing builds up on replay instead. The
Turtle drawing still appears when the run ends.)

```python
from stage import *
circle(50)                         # a circle of radius 50 in the middle
circle(50, "red")
square(80, angle=45)               # a diamond in the middle
rect(120, 60, "gold")
polygon(6, 60, colour="teal")      # a hexagon, 60 from centre to corner
circle(50, "red", x=100, y=80)
for i in range(40):                # a spinning rainbow tunnel
    square(i * 8, angle=i * 9, colour=hue(i * 9), opacity=0.6)
```

| Call | Draws |
|---|---|
| `background(colour)` | fills the whole stage |
| `circle(r, colour, x, y, …)` | a circle of radius `r` |
| `square(size, colour, x, y, …)` | a square `size` along each side |
| `rect(w, h, colour, x, y, …)` | a rectangle `w` wide and `h` tall |
| `polygon(sides, size, colour, x, y, …)` | a regular shape with 3–100 `sides`, `size` from its centre to each corner, one corner pointing straight up at `angle=0` |
| `line(x1, y1, x2, y2, colour, width=2)` | a line between two points |
| `text(words, colour, x, y, size=16)` | text centred on `(x, y)`. `words` may be any value (a number is drawn as text) |
| `stamp(emoji, x, y, size=32)` | one emoji centred on `(x, y)`, in Noto Color Emoji so it looks the same on every device (emoji inside `text()` too) |
| `grid(rows, palette=None, cell=None, x, y)` | a 2D list as a pixel grid centred on `(x, y)` (see below) |
| `grid(values, width=n, …)` | one long (flat) list as a pixel grid, `n` squares to a row (see below) |
| `clear()` | wipes the stage back to white |
| `hue(n, light=50)` | draws nothing: returns a colour round the colour wheel (see below) |
| `rgb(r, g, b)` | draws nothing: returns the colour with that much red, green and blue (Image Lab, see below) |
| `red(c)`, `green(c)`, `blue(c)` | draws nothing: returns how much red, green or blue is in colour `c`, 0–255 |
| `load_image(name, size=32)` | draws nothing: returns a library picture as one long list of `'#rrggbb'`, row by row |
| `snapshot(size=32)` | draws nothing: returns the drawing so far as one long list of `'#rrggbb'`, row by row |
| `recolour(picture, old, new)` | draws nothing: changes every pixel of `picture` that is colour `old` to `new`, in the list itself |

Only the first value is needed (the first two for `rect` and `polygon`, the four ends for
`line`). Every value can also be given by name (`colour="red"`, `x=100`; `color=` works too).

**Centre anchors.** `x` and `y` are always the middle of the shape, text, emoji or grid, and
default to the middle of the stage, `(200, 200)`. The default colour is **royal blue**
(`#4169e1`) for shapes and **black** for text and lines, so a first `circle(50)` shows clearly on
the white stage. (Arcade Kit places a rectangle by its top-left corner instead; the Stage centres
everything so a shape can turn around its middle.)

**Keywords on every shape** (`circle`, `square`, `rect`, `polygon`):

| Keyword | Meaning |
|---|---|
| `angle=` | turn in degrees, **clockwise**, around the shape's centre (also on `text` and `stamp`) |
| `opacity=` | `0` (invisible) to `1` (solid, the default); see-through shapes blend with what is under them (also on `line`, `text` and `stamp`) |
| `outline=` | outline colour, drawn on top of the fill |
| `width=` | outline width (default `2` when `outline` is given; `width=` without `outline=` is an error) |
| `colour=None` | no fill: just the outline (needs `outline=`) |

The Stage's `angle` turns **clockwise**, the screen and CSS convention with `y` going down. This
is the opposite way to Turtle, where `left()` turns anticlockwise.

**`hue(n, light=50)`** returns a colour as a hex string, round the colour wheel: `hue(0)` red,
`hue(60)` yellow, `hue(120)` green (`#00ff00`), `hue(240)` blue, wrapping every 360 (negative
numbers too). `light` (0–100) makes it darker (below 50; `0` is black) or paler (above 50; `100`
is white). Because it is a string, `print(hue(30))` shows `#ff8000`, and `stage_colour_used`
can check a `hue()` colour by its hex code.

**Image Lab** (the guide: [stage.md → Image Lab](stage.md#10-image-lab-pictures-are-lists)). A
picture is a plain list of colours that `grid(pixels, width=size)` draws.
- `rgb(r, g, b)` returns `'#rrggbb'`; each number is rounded and kept within 0–255 (no error for
  300 or -5), and `rgb((r, g, b))` works too. A value that isn't a number is a TypeError naming it.
- `red(c)`, `green(c)`, `blue(c)` take any Stage colour (a name, `#rgb`, `#rrggbb`, a PICO-8
  name) or an `(r, g, b)` tuple. See-through and unknown colours are a ValueError.
- `load_image(name, size=32)`: `name` is one of the image library's names (any case; spaces or
  dashes for underscores), `size` is 8, 16, 32 or 64. An unknown name says "there's no picture
  called 'foxx' — did you mean 'fox'?" (or lists every name). Pictures are fetched before the run
  when the program writes their names in quotes; a missing download is a RuntimeError.
- `snapshot(size=32)`: `size` 1–100. Each pixel is the colour at the middle of its square, as
  `stage_pixel` reads it; text and emoji are left out.
- `recolour(picture, old, new)`: changes the list in place (returns `None`, like `list.sort()`),
  so the next `grid(picture, width=…)` shows it. Exact match, no tolerance: `old` matches a pixel
  of the same colour however either is written (`"orange"`, `"#FFA500"`, `(255, 165, 0)` are one
  colour). Palette grids use whole numbers from 0 for both `old` and `new` (`recolour(rows, 1,
  2)`); mixing a number with a colour, or a number on a picture of colours (or the reverse), is a
  plain TypeError. A list of rows is recoloured row by row; a tuple row (grid draws those too) is
  replaced by a new tuple in the picture.
  Pixels that are something else are left alone; nothing matching is not an error. A string
  picture, a tuple, a missing value, or an `old`/`new` that isn't a colour is a plain TypeError
  or ValueError naming `recolour()`.
- Wherever a drawing call takes a colour (a shape's colour or `outline=`, a grid cell, a palette
  entry), an `(r, g, b)` tuple (or `(r, g, b, a)`, alpha ignored) works too. A grid's rows stay
  rows: a tuple there is a colour only inside a row, or in a flat list drawn with `width=`.
- The student's Stage pane has a **Save my picture** button (a PNG, as in Export work) once there
  is a drawing.

`WIDTH` and `HEIGHT` are both `400`.

**Coordinates.** Top-left origin: `x` goes right, `y` goes **down**, on a fixed 400 × 400 stage that
scales to fit the screen. (This is the screen convention of Arcade Kit and most graphics
libraries; Turtle's centred, y-up world is different on purpose.)

**Colours.** A colour is text: a CSS colour name (`"red"`, `"cornflowerblue"`), a PICO-8 name from
Arcade Kit (`"dark_blue"`, `"peach"`, also written with a space), a hex code (`"#f00"`,
`"#ff0000"`), or what `hue()` returns. Where a name is both, the CSS colour wins (`"white"` is
`#ffffff`, `"red"` is `#ff0000`); the PICO-8-only names are `dark_blue`, `dark_purple`,
`dark_green`, `dark_gray`, `light_gray` and `peach` (`grey` spellings work too).

**Grids.** `rows` is a list of rows; each value is drawn as one square cell:
- with a `palette` (a list of colours), a whole number picks that palette colour (`0` is the first);
- without one, whole numbers are the 16 PICO-8 colours (`0` black, `7` white, `8` red …), as in
  Arcade Kit;
- a colour name or hex code is drawn as that colour;
- `None`, `"none"` or `"transparent"` draws nothing there.

`cell` is the cell size (default: the biggest that fits the stage), `x`/`y` the grid's centre
(default: the middle). Rows may be different lengths. A grid is at most 100 × 100. Grids don't
take `angle`, `opacity` or `outline`.

**One long list with `width=`.** `grid(pixels, width=8)` draws a flat list (no item is a list)
as rows of 8 squares, left to right, top to bottom; the last row may be short. Values, `palette`,
`cell`, `x`, `y` and the 100 × 100 limit work as above. This is how real images are stored, and
students can change a picture with one plain `for` loop before they meet lists of lists:

```python
pixels = ["red"] * 8 + ["white"] * 8 + ["red"] * 8
for i in range(len(pixels)):
    if pixels[i] == "red":
        pixels[i] = "blue"
grid(pixels, width=8)
```

A flat list with no `width` stops with "grid(): pixels is one long list. Say how many squares fit
in a row, like grid(pixels, width=8)" (naming the student's variable when there is one); a `width`
that isn't a whole number of 1 or more, or a `width` given with a list of rows, gets its own
plain-English error. A bad value is named by its place in the list: `grid(): pixels[9] is 'redd',
which isn't a colour I know …`. The name-tag panel wraps the list's tiles at the same width (see
**List and dict visuals**), the Stage description says "a pixel grid of 24 squares, 8 to a row,
in red and white", and `stage_pixel` can pick a square by `index`.

**Which colour is that? (the colour tap).** Over a grid square on the Stage, a mouse (or a tap on
a tablet: hold briefly then drag to move along, tap elsewhere or Escape to close; a swipe scrolls
the page as usual) outlines the square and pops up its colour **exactly as the list holds it**, so the student knows what to write in an `if`:

- a name as written: `"orange"`, with `fox[373]` (a flat list) or `heart[2][3]` (a list of rows)
  and `row 11, column 21`, counted from 0;
- a hex code: `"#e3b37f"`, "looks close to burlywood" and **`== "burlywood"` will NOT match**
  (also when the hex is exactly a CSS colour: in Python `"#ffa500" == "orange"` is false);
- a palette number: `1`, as the cell holds it;
- a list with no variable name gets no made-up name (`item 373` for a flat list); a colour written
  two ways in one grid, or given as `(r, g, b)` tuples, shows only its colour code.

No pop-up shows where anything drawn later (a shape, text, another grid) overlaps the square; a
line or an outline-only shape counts only where its stroke runs. The tap is on in the student's
workspace, a teacher's preview of a saved lesson (from Admin) and the tutor's student modal (also
with **Bigger picture**), not on the class grid's cards, Show it, a share link or shared-work
viewer, a code arrange task or the Builder's preview. Hovering stores and sends nothing.

**Mistakes students make** stop the run with a plain-English error on the student's own line,
naming the argument: `rect(): y should be a number, like 200, not the text '20'`,
`circle(): 'redd' isn't a colour I know. Try a name like 'red' or a hex code like '#ff0000'`,
`circle() needs a radius, like circle(50)`, `square() has no rotation= — did you mean angle=?`,
`grid(): rows[0][1] is 2, but the palette only has 2 colours (numbers 0 to 1)`. The old
position-first order (before 2026-10-15) is explained rather than drawn wrongly:
`circle(200, 200, 50)` stops with "circle(): the second value is the colour, like 'red'. To place
it, write x=200, y=200, like circle(50, x=200, y=200)". A run that draws more than 20,000 commands
(or more than 200,000 grid cells) stops with "The stage stopped after 20,000 drawing commands — is
a loop drawing forever?".

### Target picture (`stageTarget`)

`stageTarget: { code, ghost }` is Python that draws the picture to aim for. It runs once, silently
(no output; `input()` answers nothing), when the task opens or on the first Run. With a target:
- the Stage shows from the start, with a faint **ghost** of the target to draw over. The
  **Target** toggle shows or hides it (`ghost: false` starts it hidden);
- after a Run, the **Differences** toggle highlights where the drawing differs and says it in
  words: "About 12% of the stage is different from the target. For example, near x 42, y 18 the
  target is red but yours is white.";
- `stage_matches_target` can check it.

Both toggles are at least 44 px.

### Stage checks

All stage checks read the run's drawing, so they need a Run (`lessons test-checks` reports them as
needing a run). They look at what is on the stage after the last `clear()`.

When a Run ends in an error, the hint of a stage check is held back (in the completion `check` and in `feedbackChecks`), so the student and the tutor's card see the error help instead; once the code runs without an error, hints work as before.

| Type | Fields | Passes when |
|---|---|---|
| `stage_matches_target` | `tolerance` (0–1, default `0.01`) | the shapes differ from the `stageTarget` drawing in at most that fraction of the stage, and every target text and emoji is drawn (same words or emoji within 12 px) with no extra ones. Needs `stageTarget` |
| `stage_shape_count` | `kind` (`rect`, `square`, `circle`, `polygon`, `line`, `text`, `stamp`, `grid`, or `any` = default), `sides` (3–100, with `kind: polygon` only), `min`, `max` | the number of those calls is between `min` and `max` (neither given: at least 1). `square` counts `square()` calls only (not `rect(80, 80)` or `polygon(4, …)`); `sides` counts only the polygons with that many sides |
| `stage_colour_used` | `colour` | something on the stage is that colour: a shape's fill or outline, text, the background or a grid cell (a see-through shape counts by its own colour) |
| `stage_pixel` | one of: `x` and `y` (0–399), `row` and `col`, or `index`; plus `colour`. `row`, `col` and `index` count from 0 | that point, or the centre of that cell of the last grid, is that colour. `index` is the cell's place in the grid's flat list, row by row (for `grid(pixels, width=8)`, `index: 9` is `pixels[9]`, row 1, column 1); past the end fails |
| `stage_text_shown` | `text`, `operator` (`contains` = default, `equals`, `matches_regex`) | some drawn text matches (like output checks: `contains` ignores capitals) |

Colours match when each red, green and blue part is within 8 of the expected colour. Shapes are
compared on a 100 × 100 grid (each cell 4 × 4 stage pixels), so a 1 px difference doesn't fail a
target. They are compared **as drawn**: turned shapes and polygons by their real outline, outlines
on top of fills, and see-through shapes blended with what is under them (so `stage_pixel` on a
half-see-through red circle over blue reads purple). Text and emoji are compared by what they say
and where, not by pixels, because fonts differ between devices. Use `code` checks for the method
(for example `code` contains `angle=`, or `grid(`).

**Hints name colours in words.** Write hints that never rely on colour alone: "Colour the top
middle square red", not "make it this colour". The Builder's check row and the CLI describe a
stage check in words too ("Something dark blue is on the stage").

**Tutor view and Go Live.** After each Run the drawing goes to the student card (a small
thumbnail beside the output lines) and to StudentModal: beside the code when the modal is wide,
so the code keeps its full height, and between the code and the console when it is narrow. **Bigger
picture** gives the drawing more room. In
**Go Live** the presenter's drawing shows on every screen. The Stage has a screen-reader
description listing the shapes, text and grid size with colours in words, and how each shape is
turned, faded and outlined ("a red square, size 80, turned 45°, in the middle").

**Persistence.** None beyond the code: the drawing is redrawn by the next Run.

### Live scrubbing (`scrub`)

`scrub` lets students change a value without typing: drag a number, pick a colour, or click a
`True` or `False` to flip it, and the Stage redraws as it changes. Use it on **Modify** tasks ("one change, one visible difference").
It's off unless set, and works on Python, Turtle and HTML tasks.

```yaml
  - id: 40
    title: Make the square bigger
    scrub:
      enabled: true          # required (scrub: true is short for this)
      numbers: true          # optional — drag a number's handle, or long-press it for a slider (default true)
      colours: true          # optional — click a colour string for a picker (default true)
      booleans: true         # optional — click a True or False to flip it (default true)
      ranges:                # optional — per-line slider ranges; otherwise a range around the value
        - line: 3
          min: 10
          max: 200
      checkOnRelease: true   # optional — run the checks once when a drag ends (default true)
      colourNames: true      # optional — the colour picker writes names only (default true)
      afterPass: false       # optional — true: values stay shut until the task is passed (default false)
    runOnOpen: true          # optional — preview the code when the task opens (default: on with scrub)
    codeStages:
      - role: starter
        code: |
          from stage import *
          background('white')
          square(100, 'red', angle=30)
```

What students get:

- **Which values show a box.** Only the values on the line the student is working on (the line
  with the cursor) and on the error line after a failed run show their box and colour swatch, so
  the rest of the code stays calm. Before the student first clicks into the code, the first line
  with a value shows them instead, so a tablet student sees there is something to tap; a
  read-only editor shows none. Every value still works on every line: a long press on a number,
  or a click or tap on a colour, moves the cursor to its line (its boxes appear) and opens its
  slider or picker (on a `#@lock-values` line or in a view-only editor the cursor stays put). `scrub: false` still turns them all off.
- **Numbers.** A number that can be dragged carries a light box with a dashed outline, on
  computers and tablets alike — the same "you can change this" look as
  the values on a [`#@lock-values`](#locked-lines-with-editable-values-lock-values) line. It is
  calm (no animation) and its dashed shape reads without colour. A boxed number has a small ↔
  handle after it: dragging the handle left or right changes it, and clicking the handle opens the
  slider. A click on the number itself is a plain click (it selects or places the cursor), however
  shaky, so values never change by accident. Whole numbers stay whole; a decimal steps by its last decimal place (`0.5`
  steps by 0.1, `0.25` by 0.01). On a tablet, a long press on a number (or a tap on its handle) opens a slider beside it, with
  − and + buttons (all at least 44 px). The keyboard works too: **Alt+Enter** on a number opens
  the slider, and the arrow keys move it.
- **Colours.** A colour string (`'red'`, `"#ff0000"`) gets a small swatch after it and the same dashed
  "you can change this" box as a number. Clicking or tapping it opens a picker that writes
  **colour names only** (`colourNames`, on by default): the colour-blind-safe colours first, under
  their nearest CSS names (`black`, `orange`, `cornflowerblue`, `teal`, `gold`, `steelblue`,
  `orangered`, `palevioletred`), then the other common names (`red`, `yellow`, `green`, `blue`,
  `purple`, `pink`, `brown`, `grey`, `white`), and **All colours** opens every CSS colour name
  (139, one per colour, greys first then round the colour wheel) with a **Find a colour** box. Each
  choice is labelled with the exact word it writes, and a hex literal is replaced by the name. Picking a colour redraws like a drag and,
  with `checkOnRelease`, runs the checks. `colourNames: false` brings back the original
  colour-blind-safe hex colours (written as hex, `#E69F00`) and a hex box; there, a name stays a
  name when the choice has one, and hex keeps its style (`#F00` stays short and in capitals when
  it can).
- **True and False.** A `True` or `False` in code gets the same dashed box. One click or tap
  flips it (`True` ↔ `False`) and redraws like a drag; with `checkOnRelease` the checks run once.
  It is one edit and one Undo step, and works on a `#@lock-values` line too, so a locked flag
  line can still be flipped (typing over the word there is still blocked). Only the keywords
  count: not the words in strings or comments, or names like `is_true`. The keyboard flip is
  **Alt+Enter** on the word, as for numbers and colours (Space and Enter type in the editor). A
  screen reader reads the box as "is_tall_enough, True, press to change to False" (the name it
  is assigned to, when there is one). The word is always shown, so it never relies on colour.
  `booleans: false` turns it off.
- **Ranges.** `line` counts lines as the student sees them (`#>` line-hint markers don't count).
  Without a range, a number scrubs from 0 to twice its value (at least 0–100; 0–1 for decimals),
  or the same distance either side of 0 when it's negative. A value already outside an author's
  range widens it, so grabbing a number never makes it jump.
- **Live redraw.** While a value moves, the program re-runs as a preview: the first change at
  once, then the latest value about every 200 ms for as long as the drag keeps moving (a quick
  program redraws about five times a second; a slow one as soon as its last preview finishes,
  since a preview never starts while the last one is still running). A preview is check-free: no
  attempt, no checks, no save. Its picture and output reach the tutor only while the tutor has
  that student open (StudentModal), so the tutor's view redraws with the student's. In Python, only programs that
  draw on the Stage (`from stage import *` or `import stage`) re-run live; for anything else the
  student sees "Press Run to see it".
- **Programs with `input()`.** A preview replays, in order, the answers the student gave on their
  **last Run**, and a small line near the result says which: "Using your last answers: Ada, Mars,
  teal" (up to three answers, long ones cut short). Before the first Run, or when the preview asks
  more questions than the last Run answered, the student sees "Press Run and answer the questions
  first" instead.
- **When the drag ends** (the pointer or finger lifts, or a slider step ends: letting go of the
  slider, an arrow key, or a − / + tap; or a colour is picked), the new value is a normal edit:
  saved, sent to a watching tutor like typing, one Undo step. It counts as an edit, not as typed
  characters, in the typing measures. Then, with `checkOnRelease` (on by default), **the task's
  checks run once, exactly as a Run**: the attempt is logged, the result shows, and the tutor's
  card updates. The attempt is marked `source: 'scrub'` in the session report. A program that
  doesn't preview live is left for the student's next Run, and so is a predict task still waiting
  for its predictions (`lockRun`). An `input()` program's checks replay the last Run's answers.
  `checkOnRelease: false` puts back "checked on the next Run". Escape in the slider still puts
  back the value from before it opened.
- **Run on open** (`runOnOpen`, a task field beside `scrub`, Python and Turtle). With `runOnOpen:
  true` — the default when `scrub` is on — the task's code (the starter, or the student's saved
  code) runs once as a preview when the task opens, so the Stage, the Turtle drawing or the
  console shows straight away and the first drag redraws at once. It is not an attempt: no
  checks, nothing logged, not counted as a Run, so opening a task never passes it. It never
  steals focus or opens the on-screen keyboard. Programs that call `input()` never run on open
  (validation warns). `runOnOpen: false` turns it off on a scrub task; `runOnOpen: true` turns it
  on for a task without `scrub`.
- **Typing redraws too.** On a task with `scrub`, `runOnOpen` or a `#@lock-values` line (Python
  and Turtle), the code re-runs as the same preview half a second after the student stops
  typing, so typing a new number, colour or name updates the Stage or drawing like a scrub. If the
  half-typed code errors, the last picture and output stay. Not in a sandbox, nor in the Python
  and Turtle playgrounds (there only a drag, pick or flip redraws).
  - **It ticks when the code is right** (Python Stage tasks, live lessons and solo). When a typed
    redraw's own result passes the task's checks, the task ticks at once (tick, chime, Next),
    with no Run pressed. It is recorded exactly as a Run of that code (the tutor's card, Go Live,
    the report and share link see a passing Run), and its attempt is marked `source: live`. A
    redraw that does not pass shows and records nothing: wrong-code feedback only ever comes from
    Run. Only the redraw's own result is checked: nothing else is ever run for it.
  - **Which checks.** Typing runs half-typed code, so every completion check must need real
    evidence of the right answer. Each must be a plain check with its own `type` (a check list
    is read flat; any type not listed here means no tick).
    - **Completion checks that can tick:** `output` and `code` with `contains`, `equals` or
      `matches_regex` (no `operator` means `contains`, as on Run); `code_structure` with
      `nested_in` or `directly_nested_in`; `stage_colour_used`; `stage_text_shown` with
      `contains` (the default), `equals` or `matches_regex`; `stage_shape_count` with no bounds, a
      `min` of 1 or more, or `min` equal to `max`; and the value checks `variable_equals`,
      `variable_dict_contains`, `variable_dict_equals`, `variable_dict_key_value`,
      `variable_array_contains`, `variable_array_equals` and `variable_array_nth_item`. A text
      check (`output`, `code`, `stage_text_shown`) ticks only when its value says something: not
      empty, not only `*`, no empty `"a",""` option, and a regex only when every match must
      contain a real character: character classes, `\d` `\w` `\s` `` (and their capitals),
      `\p{..}`, group syntax such as `(?:`, `(?<name>` or `(?=`, and anything made optional by `?`,
      `*` or `{0,..}` don't count, and it may not match empty text or have a `|` outside brackets
      (so `.*`, `.+`, `(?:.+)`, `\p{L}+`, `[a-z]+` and `hi|.+` don't tick). Escaped characters
      such as `\.` or `\$` do count. Those still pass on Run as before.
    - **Completion checks that tick on Run only** (they pass on almost any code, or on a blank or
      starter Stage): `stage_pixel`, `stage_matches_target`, `code_no_error`, `output_not_empty`,
      `output_empty`, `output_line_count`, `max_lines`, `variable_exists`, `variable_type` and
      `variable_not_equals`; any `not_` operator; a `stage_shape_count` with only a `max`, a
      `min` of 0 or a range; and every other type.
    - **Feedback checks** (they can only hold a tick back) must each be one of: `output`,
      `output_line_count`, `output_not_empty`, `output_empty`, `code_no_error`, `code`,
      `code_structure`, `max_lines`, `stage_matches_target`, `stage_shape_count`,
      `stage_colour_used`, `stage_pixel`, `stage_text_shown`, `variable_exists`,
      `variable_type`, `variable_equals`, `variable_not_equals`, `variable_dict_contains`,
      `variable_dict_equals`, `variable_dict_key_value`, `variable_array_contains`,
      `variable_array_equals` or `variable_array_nth_item`, shown after an attempt.
  - **Only a change that makes it pass.** A typed redraw ticks only when the redraw before it
    (since the task opened) did not pass: a typed redraw, the run on open (`runOnOpen`) or a scrub
    preview of the code as it stands. A redraw that ends in an error counts as not passing. With
    no earlier redraw it never ticks. So code that already passes (carried from an earlier task,
    a tutor's edit, restored work) never ticks by typing a space or a `#` comment, and a whole
    answer pasted in one go ticks on Run, or only after a later redraw that misses and then one
    that passes. **No verdict yet:** a task with `scrub` or `#@lock-values` but `runOnOpen: false`
    has no redraw when it opens, so if the student types the whole answer before the first
    half-second pause, that first redraw passes but doesn't tick, and nothing ticks until the
    student presses Run (or a change that misses, then one that passes). Keep `runOnOpen` on (the
    default with `scrub`) so the opening redraw is the earlier verdict. Reset, a tutor's edit, Mark Pass or Mark Fail, carried or restored code,
    another task and an un-solve start the rule again. Code that is the starter code itself
    (spaces and blank lines aside) never ticks either. Code typed back to exactly what was last
    redrawn is not run again (nothing new to show), so it neither ticks nor counts. A slow redraw
    that finishes after the student has typed on is skipped: it doesn't count, the redraw before
    it still does, and typing back to its code redraws it again.
  - **Never while typing.** A task never ticks while typing when it has `run_attempted` ("press
    Run and watch"), name tags (`showVariables`) or run counts (`runCounts`, `line_run_count`),
    Python `tests`, `interactionMode: submit`, `copyCode` (its first Run measures how far the code
    is from the copy, so it needs a real Run), an on-idle feedback check, `input()` in the code or
    `setupCode`, or `slowMo` where Run plays in slow-mo (`separateButton: true` keeps Run normal,
    so it ticks). Turtle, Electronics and `code_arrange` tasks never tick while typing. A redraw
    of a task already solved is not checked at all.
  - **Existing lessons.** This is on with no switch: an existing Python Stage task with `scrub`,
    `runOnOpen` or a `#@lock-values` line and a completion check that can tick (above) now ticks
    while typing. To keep such a task Run-to-pass, add a `run_attempted` check.
  - **Only the student's own typing.** Typing, pasting or deleting in the editor can tick. A
    scrub never ticks by itself: its previews are not typing, and the edit when it ends is the
    code just previewed, so nothing new redraws; a scrub is checked only by the checks it runs
    when it ends (`checkOnRelease`, as a Run, as before). Its preview of the code as it stands
    does count as "the redraw before" for the student's next typed change. Code put there any
    other way still redraws but never ticks: a tutor's edit, a
    classmate's accepted peer-help change, copied shared work, Reset to starter, code carried
    from an earlier task and saved work loaded on opening. The student presses Run for those (or
    types a change of their own).
  - **In the report** a pass that ticked while typing is listed as "Passed N (while typing, no
    Run)". It still counts as an attempt, and as a first try when it came first. If the student
    then presses Run on the same code, it is listed as a Run's pass.
  - **The tutor.** A tutor's **Mark Fail** ("not yet") stops live ticks on that task until the
    student presses Run (or Run in slow-mo) themselves. The checks a scrub runs when it ends and
    the tutor's own remote Run don't lift it, and it holds after a page reload until the
    student's next Run. A new Mark Fail stops them again. A task without `scrub`, `runOnOpen` or
    a `#@lock-values` line has no typed redraw, so it still ticks only on Run: give a typed Stage
    task `runOnOpen: true` to get both the redraw and the tick. Reset, a tutor's edit, Mark Pass
    or Mark Fail (even on a task not yet solved) drops a typed redraw still waiting or queued, so
    old code never paints over them, and the same code typed again afterwards redraws; a scrub
    frame or the run on open still waiting is kept, and Reset of a solved task still redraws the
    starter.
- **Make it yours after the pass** (`afterPass: true`, off by default). The scrub boxes **and the
  values on every `#@lock-values` line** stay shut until the task's first pass: no dashed boxes,
  no flips, and a `#@lock-values` line is locked like a `#@lock` line (its values can't be typed
  in either). So a student can't scrub instead of doing the step, and no `source: scrub`
  attempts happen before the pass. On the first pass (the checks, or the tutor's pass) the boxes
  and editable values appear with a short "✨ Now make it yours: change the values in the dashed
  boxes." line above the editor, which goes when the student scrubs or leaves the task. They stay
  open on that device after a reload, Reset Code or coming back to the task. Python, Turtle and
  HTML (where it holds the scrub boxes; HTML has no `#@lock-values`). A task with `#@lock-values`
  and no `scrub` gets this with `scrub: { afterPass: true }`, which also turns scrubbing on. Use
  it on a Project's build steps whose step isn't a number or colour change.

Numbers in code are scrubbed, not numbers in strings or comments, or inside names like `x2`. A
minus sign belongs to the number (`-5` in `left(-5)`), but not in `a - 5`.

Stage values get their natural range when the author gives none: `angle=` 0–360, `opacity=` 0–1
(a whole `opacity=1` steps by 0.1), `light=` 0–100, and every number inside `hue(…)` 0–360 (so
dragging the `9` in `hue(i * 9)` sweeps the colours) and inside `rgb(…)` 0–255. `outline=` colours get a swatch and picker
like any colour string.

No new checks. **Tutor:** the tutor sees the edit when the drag ends, like any edit, and with
`checkOnRelease` the attempt and result reach their card exactly as a Run's. When a scrub's checks
fail on a task the student had already passed, the card shows a "Scrub fails" chip and the modal
says "Fails after scrub" (or "Passes after scrub"); the student's next Run clears it. The session report
counts each student's scrubs on the task (`scrubs`; flips are `scrubBooleans`) and marks attempts made on a drag's release
(`distinctAttempts[].source: scrub`, [session reports](session-reports.md)). In the Builder, the task's **Live scrubbing** setting
turns it on and adds ranges.

---

## Screen layout (`layout`)

On a wide desktop a Python task shows everything side by side: the editor, then the Stage, the
console and the name-tag panel. When that doesn't fit (tablets, 1366 × 768 Chromebooks and small
laptops), the editor stays on the left and **one result pane** on the right has tabs
**Picture · Tags · Console**. On portrait screens and phones the editor sits above the tabs.
A task with just the Picture and the Console (no Tags) never uses tabs in landscape: the Picture
sits above the Console and shrinks to fit.
Only the tabs the task has appear: Picture once the code imports `stage` (or the task has a
`stageTarget`), Tags with `showVariables`. A task with just a console has no tabs at all.

- **Before Run:** predict and target tasks open on **Tags**, so the code and the empty tags show
  together while the student types (on a tablet, the workspace shrinks above the on-screen
  keyboard so both stay in view). A `stageTarget` task opens on the **Picture** with its ghost.
  Others open on the Console.
- **After Run** the pane switches to what the task is about: the **Picture** if the program drew
  (or the task has a `stageTarget`), **Tags** in predict / target mode, otherwise the **Console**.
  A run that fails before drawing anything shows the Console.
- **Picture + Tags together:** during slow-mo, and in predict / target mode once there is a
  picture, the Picture and Tags share one tab, one above the other, so the highlighted line, the
  tags and the drawing are seen together.
- **The Console is one tap away:** while it's hidden its tab counts the new lines (or shows **!**
  for an error). Switching tabs never loses a drawing or the output.
- Tabs work with the arrow keys, each pane is a labelled region, and a screen reader hears what
  changed after Run ("Picture updated. 3 new lines in the Console").
- **Go Live** and screen share use the same rules, with large tabs that read well on a projector.

Most tasks need nothing. To pick the first tab yourself, add `layout`:

```yaml
  - id: 61
    moduleType: python
    title: Predict the tunnel
    showVariables: { mode: predict, predict: [size] }
    slowMo: { enabled: true }
    layout: { firstPane: console } # optional — picture | tags | console
```

`firstPane` only sets the tab selected when the task opens (and opens the result side on a task
that would otherwise start with it folded away). A task that draws on the Stage (the code imports
`stage` or `matplotlib`, or it has a `stageTarget`) opens on the Picture, even with name tags; set
`firstPane: tags` to start on Tags. Run still switches as above. A tab the task
doesn't have is ignored. Turtle tasks take the same field.

## Output and Code Checks (shared with HTML)

Prefer the canonical `type` + `operator` form:

| Type | Operators | Run | Submit | Fields |
|---|---|:---:|:---:|---|
| `output` | `contains`, `not_contains`, `equals`, `not_equals`, `matches_regex`, `not_matches_regex` | Y | N | `value`, optional `flags` for regex |
| `output_line_count` | `equals`, `not_equals`, `greater_than`, `greater_than_or_equal`, `less_than`, `less_than_or_equal` | Y | N | `value` |
| `code` | `contains`, `not_contains`, `equals`, `not_equals`, `matches_regex`, `not_matches_regex` | Y | Y | `value`, optional `flags` for regex |
| `code_no_error` | none | Y | N | Python run status is `success` |
| `run_attempted` | none | Y | N | The student pressed Run (see [Run Attempted](#run-attempted-check-run_attempted)); optional `requireSuccess` |
| `output_not_empty` / `output_empty` | none | Y | N | Legacy convenience checks |

`operator` is required on `output`, `code` (and the other text checks): validation rejects a check that leaves it out. Lessons published before that rule compare with `contains`.

Legacy aliases such as `output_contains`, `output_equals`, `output_matches_regex`, `code_contains`, `code_does_not_contain`, and `code_matches_regex` still load, but new lessons should use the canonical form above.

**Submit mode** only accepts `type: code` and `type: code_structure` checks. Output, variable and `run_attempted` checks require a run.

**Regex:** `matches_regex` and `not_matches_regex` use JavaScript `RegExp(pattern, flags)`. Put the regex pattern in `value`; put flags such as `i`, `m`, or `s` in `flags`. Regex is case-sensitive unless `flags: i` is set. Anchors (`^`, `$`), groups, alternation, lookarounds, and backreferences follow the browser JavaScript regex engine.

**Normalisation:** output checks normalise `\r\n` to `\n` and compare case-insensitively except regex. Exact output checks trim trailing newline characters only, not other leading/trailing spaces. Code checks **remove every space, tab and newline outside quoted strings** (in the student's code and in your `value`), then compare **case-insensitively**, except regex: `code not_contains "Print"` also rejects `print`. Because indentation is removed too, use [`code_structure`](#code-structure-checks-code_structure) to check nesting.

**Code regexes see the squashed source.** `matches_regex` / `not_matches_regex` on `code` run against that same whitespace-free text (case kept), so `for i in range(5):` is tested as `foriinrange(5):`. In a code regex:

- don't use `\s`, `\n` or literal spaces: they never match. Write `for\w+inrange\(`, not `for\s+\w+\s+in\s+range\(`;
- `^`, `$` and the `m` flag are no use, because the whole program is one line;
- or skip the regex: `code` `contains` `"for * in range("` does the same job (the spaces in `value` are removed too).

**Wildcards and option lists:** for non-regex contains/equality checks, `*` matches any sequence including newlines. A value written as `"opt1","opt2"` passes `contains` if any option is present, and passes `not_contains` only if none of them are. An invalid regex fails both `matches_regex` and `not_matches_regex`, so a typo in a pattern never lets every student pass.

## Run Attempted Check (`run_attempted`)

For **demo tasks** (Complete Example, Visual Fun Application, "press Run and watch"): the student
has nothing to edit, so every `code` / `output` check already passes on the unedited starter and
certifies nothing. `run_attempted` passes once the student has pressed **Run** on the task.

| Field | Required | Meaning |
|---|---|---|
| `requireSuccess` | N | `true`: the run must also finish without an error. Default `false`: any run counts |

- **Default:** pressing Run is enough — even if the program raises an error, and even if the
  student presses **Stop** (a program that loops forever can only end that way). The task completes
  on that run and stays complete, like any passed task.
- **`requireSuccess: true`:** the run must finish with status `success`; an error or a stopped run
  does not count. Honoured in Python, Turtle and Electronics. Arcade, HTML and Scratch runs never
  report an error status, so it is ignored there (the validator warns).
- **Composes** with other completion checks in a check array (all must pass). Mixed with any other
  check, an erroring run fails the task as it always has — the "any run counts" rule only applies
  when `run_attempted` is the whole completion check.
- **Completion checks only.** It is rejected as a feedback check (it would match on every run) and
  in `interactionMode: submit` (it needs a run).
- **Never passes without a run:** submit-mode grading, idle feedback, the auto-check when the
  teacher moves the class on (reported as **not run**) and `lessons test-checks` (reported as
  `fail`, since the CLI never runs code) all leave it unpassed.
- A run the teacher starts from the student's card (remote Run) counts like the student's own.
- A task with `tests` is completed by its tests, so a `run_attempted` check there is never used
  (the validator warns).
- Modules: Python, Turtle, Arcade (**Run game**), Electronics, HTML (**Run**) and Scratch (green
  flag only — see `docs/authoring/scratch.md`). Filesystem and Desktop have no Run button and
  reject it.

Worked example — a required-path demo task:

```yaml
- title: 🎮 Watch It Move
  taskActivity: Code Task, Complete Example
  explainer: |
    Press **Run** and watch the turtle draw a square. Nothing to change this time!
  codeStages:
    - role: starter
      label: Starter
      code: |
        import turtle
        for side in range(4):
            turtle.forward(100)
            turtle.left(90)
  check:
    type: run_attempted
    hint: Press **Run** to see the program work.
```

Requiring a clean run, together with another check:

```yaml
check:
  - type: run_attempted
    requireSuccess: true
  - type: code
    operator: contains
    value: "for side in range(4):"
```

## Code Structure Checks (`code_structure`)

`code` checks remove all whitespace, so they can't tell a nested `if` from two `if`s one after the
other. `code_structure` is the only check that reads **indentation**: it checks that one line sits
inside the block another line opens. Python only (including `code_arrange` tasks with
`moduleType: python`); it needs no run, so it also works in submit mode and on idle feedback.

| Field | Required | Meaning |
|---|---|---|
| `operator` | Y | `nested_in`, `directly_nested_in` or `not_nested_in` (no default) |
| `inner` | Y | The line that should (or shouldn't) be inside the block |
| `outer` | Y | The line that opens the block, usually ending in `:` |

Nested ifs: the inner `if` must be inside the outer one (at any depth).

```yaml
check:
  type: code_structure
  operator: nested_in
  inner: "if has_water_bottle:"
  outer: "if has_backpack:"
  hint: Indent the water bottle `if` so it sits inside the backpack `if`.
```

A loop inside a function: the `print` must be the loop's own body, and the loop must be inside
the function.

```yaml
check:
  - type: code_structure
    operator: directly_nested_in
    inner: "print(name)"
    outer: "for name in *:"
  - type: code_structure
    operator: nested_in
    inner: "for name in *:"
    outer: "def greet(*):"
```

Catching a misconception: `print(total)` inside the loop prints every time round it. A feedback
check **matches when its check passes**, so it describes the *mistake*: use `nested_in` (passes
when the print is inside the loop), not `not_nested_in` (which would fire on the correct code).

```yaml
feedbackChecks:
  - type: code_structure
    operator: nested_in
    inner: "print(total)"
    outer: "for * in *:"
    mode: nudge
    hint: Move `print(total)` out of the loop so it prints once at the end.
```

**Operators:**

- `nested_in` passes when some line matching `inner` is inside a block opened by a line matching
  `outer`, at any depth.
- `directly_nested_in` passes when some `inner` line's **nearest** enclosing block is opened by an
  `outer` line (one level only).
- `not_nested_in` passes when an `inner` line exists and **no** `inner` line is inside an `outer`
  block, at any depth.
- Every operator fails when no line matches `inner`, so a missing line never passes. Combine with
  a `code` check if you also need to check the outer line exists.

**Matching:** `inner` and `outer` are compared with whole lines (not part of a line), ignoring
spacing outside strings and case, like `code` `equals`. A trailing `# comment` on the student's
line is ignored. `*` matches anything, e.g. `for * in range(*):`.

**How nesting is read:** a block opener is a line ending in `:` (`if`, `elif`, `else`, `for`,
`while`, `def`, `class`, `try`, `with`, …). A line is inside every opener above it with less
indentation, up to the left margin. Tabs count as 4 spaces. Blank lines and comment-only lines are
skipped; a statement split over several lines (open brackets, triple-quoted strings, a trailing
`\`) counts as one line.

- `elif` and `else` are their own blocks: a line under `elif x:` is inside `elif x:`, not inside the
  `if` above it. An `elif` lined up with the outer `if` is therefore **not** nested in it, which is
  how this check catches "elif instead of a nested if".
- A one-line block such as `if ok: print("hi")` has nothing nested under it; put the inner line on
  its own line.
- The check reads the source only. It doesn't run the code, so indentation Python would reject
  still gets checked; pair it with an output check when the program must also run.

## Feedback Checks

Python tasks support `feedbackChecks`. They use the same check shapes as completion checks and require a completion `check`. **A feedback check matches when its check passes**, so write it to detect the mistake, not the correct code: for "the print is still inside the loop" use `code_structure` `nested_in`, not `not_nested_in`. `test-checks` reports which feedback checks matched (`matchedFeedback`). `show: after_attempt` runs after Run/Submit; `show: on_idle` runs after the learner pauses editing and is most useful with code checks. `incorrectChecks` is a legacy alias for blocking feedback.

```yaml
feedbackChecks:
  - type: code
    operator: contains
    value: input(
    mode: blocking        # blocking | nudge
    show: after_attempt   # after_attempt | on_idle
    hint: This task should print a fixed message, not ask for input.
```

If a completion check passes but a blocking feedback check also matches, the task fails and the feedback hint is shown. A matching `mode: nudge` hint is shown without failing the task. If a blocking feedback check has no `hint`, students see `Not quite.` and the builder warns authors to add one.

Only one hint is shown per attempt: a matched blocking feedback check's hint beats every completion-check hint, then the first *failed* completion check (in list order) with a `hint` wins, and a matched `mode: nudge` hint shows only when neither has one. See [Which hint is shown](AUTHORING_GUIDE.md#which-hint-is-shown).

**When the code can't run** (a `SyntaxError` or runtime error), the task always fails but the checks still pick a hint: `code` / `code_structure` checks and `feedbackChecks` are evaluated against the source as typed (so a regex feedback check such as `matches_regex: '=\s*return'` catches a syntax slip), `code_no_error` and `variable_*` checks fail, and output checks are compared against the error message. For common errors the output shows Python's own error, then asks "Want some help with this?"; when the student presses "Yes, help me" the error is explained in plain words under it. That explanation replaces completion-check hints on those runs (matched feedback checks still show). For broken code, write a feedback check rather than relying on a completion check's hint. Put the check whose hint you want for broken code first. See [When the code can't run (SyntaxError)](AUTHORING_GUIDE.md#when-the-code-cant-run-syntaxerror).

For a misconception-specific recovery path, add `priority` and `stageOffer` to a feedback check. The offer targets an existing `codeStages` index after two matching attempts by default; use `action: preview` to show the stage first, or `action: replace` to offer a confirmed replacement. See `docs/authoring/lesson-schema.md` for the full shape.

---

## Drag-and-Drop Runnable Code (`code_arrange`)

Instead of a free-typed editor, a Python task can be `taskType: code_arrange`:
each line is built from fixed text and blanks — a line that's just one blank
is dragged into place as a whole line, and a line mixing text and blanks
reads like `for i in range(___):`. Every blank draws from one shared tile
pool (the task's `distractors` plus every blank's own correct value). The
assembled program runs for real through this same Pyodide pipeline. Full
field reference: `docs/authoring/lesson-schema.md` ("Code Arrange Task
Fields").

**On the Stage.** An arrangement whose code imports `stage` (`from stage import *` on a fixed
line or in a blank), or that has a `stageTarget`, sits in the Python workspace in the editor's
place: the Stage pane shows from the start (with the `stageTarget` ghost and Differences), the
console beside or below it, and the Picture · Tags · Console tabs on smaller screens. `stage_*`
checks, `slowMo`, `showVariables` and `layout` work as on a code task. Indent mode
(`arrangeMode: indent`) works the same way. A Turtle arrangement is in
[turtle.md](turtle.md#code-arrange-code_arrange).

```yaml
- title: Draw the sun
  type: code_arrange
  moduleType: python
  explainer: Drag the right colour into the blank so the sun matches the picture.
  lines:
    - id: L1
      parts: [{ type: text, text: "from stage import *" }]
    - id: L2
      parts:
        - { type: text, text: 'circle(50, "' }
        - { type: slot, id: S1, code: "yellow" }
        - { type: text, text: '")' }
  distractors:
    - { id: D1, code: "blue", hint: "Look at the target: what colour is the sun?" }
  stageTarget:
    code: |
      from stage import *
      circle(50, "yellow")
  checks:
    - type: stage_matches_target
```

```yaml
- title: Print the first five even numbers
  taskType: code_arrange
  moduleType: python
  explainer: Fill in the blank and drag the second line into place to print 0 2 4 6 8, one per line.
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

---

## Minimal JSON Example

```json
{
  "id": "python-minimal",
  "type": "composed",
  "title": "Python Minimal",
  "description": "A short Python lesson.",
  "tasks": [
    {
      "id": 1,
      "moduleType": "python",
      "title": "Hello",
      "explainer": "Print `Hello`.",
      "codeStages": [
        { "label": "Starter", "role": "starter", "code": "# Print Hello below\n" },
        { "label": "Complete", "role": "complete", "code": "print(\"Hello\")\n" }
      ],
      "check": { "type": "output", "operator": "contains", "value": "Hello" }
    }
  ]
}
```
