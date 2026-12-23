# Is a lesson ready for class? (CLI)

`hsc lessons ready` runs a lesson the way a child would before a class does, and says what broke. It never changes the lesson and writes nothing to Firebase.

```bash
node cli/cli.mjs lessons ready lesson.yaml                  # a JSON or YAML file
node cli/cli.mjs lessons ready caakmdqj5j                   # a published lesson (reads Firestore)
node cli/cli.mjs lessons ready lesson.yaml --inputs answers.yaml --out report.json
```

It prints a JSON report on stdout and a short plain summary on stderr, and exits:

| Exit | `result` | Meaning |
|---|---|---|
| 0 | `ready` | Every step ran and passed. |
| 1 | `not_ready` | Something failed: fix it before class. |
| 2 | `not_fully_checked` | Nothing failed, but something was not checked (each with its reason). |

A lesson with anything not checked is never reported as `ready`.

## What it checks

1. **Validate as published.** The usual `lessons validate`, with the Draft flag ignored, so a Draft gets every check rule a published lesson does. A task marked `imageExpected: true` that shows no picture **fails** here (`lessons validate` only warns); one message names every such task by id and title.
2. **Assets.** Every image and asset URL the lesson uses (Markdown images, `src` attributes, `storageAssets`, picture and sprite URLs) is fetched. A broken one fails. A relative path is listed as not checked.
3. **Python and Turtle tasks are run** in Chromium on the app's `#/shot` page (as `lessons screenshot` does) at 1366×768, each run in its own page (a run whose page crashes is tried once more, then left as not checked; the other runs still happen):
   - **the starter must not pass** (a child could otherwise finish without changing anything). A run-and-read task, whose starter is its complete code or whose only check is `run_attempted`, must pass instead. A `carryCodeFrom` task starts from the complete code of the task it carries from (from a `code_arrange` task, its model arrangement);
   - **the complete code must pass**, and its failure shows the hint the child would see;
   - **`setupCode` must run clean** (no "This task's setup has a problem");
   - a task with no check: its complete code must run without an error;
   - **each Support stage must not pass** (one that does hands the child the answer when it is offered or taken over). Run-and-read tasks and tasks with no check skip this;
   - **each authored hint** (on a check or a feedback check) is looked for in the banner after each run. A hint no run showed is listed as not checked. On a task with `tests`, neither Run Tests nor Run ever shows a check hint or an after-run feedback hint: each is listed as `never_shown` (a note, which does not stop `ready`). An on-idle feedback hint there shows only while the child types, so it is listed as not checked;
   - **a Python task with `tests`** is run by pressing **Run Tests**, as the child does: each test answers `input()` itself, and the verdict is the check banner or, with no `check`, the test badges ("Pass Ava", "Check Ben"; all must pass). The starter must not pass and the complete code must;
   - **a Python submit-mode task** is judged by pressing **Submit** (the checks read the code; nothing runs, so `setupCode` is not judged). A submit task with no check has nothing to judge: the tutor marks it;
   - **a predict-mode task whose Run waits for predictions** is run with the lock open, as once the child's predictions are in, when no completion check marks them. A task with a `variables_predicted`, `types_predicted` or `runs_predicted` completion check (whether or not Run is locked), or run-count boxes with no name-tag panel, stays not checked.
4. **Scratch tasks** are judged on each stage's blocks without a run, as the classroom judges block checks: the starter must not pass, each complete stage must pass and each Support stage with blocks must not pass (the shared stage verification `lessons test-checks` uses). Run-time checks (`sprite_property`…) are not checked.
5. **`code_arrange` tasks** (Python and Turtle) run in the browser as the host module's code task, as the classroom runs an arrangement through that module's Run and checks: **the model arrangement** (every blank holding its own tile, or every line at its authored depth) must pass, or run without an error when the task has no check. In indent mode **the start depths** must not pass (a child could otherwise finish without moving a line). An arrangement whose only check is `run_attempted` without `requireSuccess` passes on any run: its model arrangement must only run without an error. **Each Support stage** must not pass, as on a code task. A slot board can't Run until every blank is filled, so it has no starter run; a check's hint is then shown by no run and is listed as not checked.
6. **Graded quizzes** (multiple choice, match, fill in the gaps, click the lines) are marked with the quiz's own grader, as the classroom marks a submitted answer: **the model answer must pass** (read back as a stored answer is, so an answer naming an option the quiz no longer offers fails) and **a blank answer must not**. A numeric answer (`value: 1` for option id `"1"`) is read as the text a child's pick stores. A fill-in-the-gaps quiz with more blanks than `___` gaps in its text fails (a child can never fill them all). Polls, confidence ratings and short answers with no check are ungraded: nothing to judge.
7. **Activities** (`taskType: activity`: Keyboard, Mouse, Binary, Station and the rest) are marked with the activity's own grader on its state, as the classroom marks one: **the model answer must pass** and **the untouched activity must not** (one that already passes, such as Make 0 in Binary, marks nothing). The activity's own screen (keys, drags, a game) is not played, so an activity task is **never counted as passed**: it is listed as not checked ("try it by hand") unless its marking fails. An activity this app does not know is not checked.

## What it does not check

Each of these is reported as not checked, with its reason:

- playing an activity on its own screen (its marking is checked, above), and short-answer quizzes with a check (a typed answer is not guessed);
- HTML `code_arrange` tasks (HTML is a frozen module);
- Arcade and Electronics tasks; HTML, Filesystem and Desktop tasks (frozen modules);
- Turtle `tests` and submit-mode tasks, and `code_arrange` tasks with either (no Run Tests or Submit button there);
- code that calls `input()`, unless you give the answers with `--inputs`;
- predict-mode tasks whose checks mark the child's predictions, and run-count predictions on a task with no name-tag panel;
- `carryCodeFromLesson` starters (the child's own work from an earlier lesson).

Never looked at: Topic Library links (use `lessons preflight`), tutor views and live sessions, how the lesson reads or looks (use `lessons screenshot`), Starter stages after the first and Python or Turtle Complete stages after the first, quiz and activity feedback and hints, and `code_arrange` arrangements other than the model one (wrong tiles, tile hints).

## Options

| Option | Meaning |
|---|---|
| `<lesson>` | A JSON or YAML file, or a published lesson id (needs CLI credentials, one Firestore read). |
| `--inputs <file>` | Answers to `input()` questions, JSON or YAML: `{ "8": ["Ava", "7"] }` for every run of task 8, or `{ "8": { starter: [...], complete: [...], support: [...] } }` (`support`: every Support stage's run). A run that asks more questions than were given is not checked; nothing is made up. |
| `--task <id>` | Only this task. |
| `--out <file>` | Also write the JSON report to this file. |
| `--base <url>` | The LaunchPad site to run on. The default is the live site; `--base http://localhost:5173/editor/` uses a local `npm run dev`. |
| `--no-run` | Run nothing: every run is reported as not checked. |
| `--no-assets` | Fetch nothing: every asset is reported as not checked. |

Runs need the repo's dev dependencies and Chromium, as for `lessons screenshot`: `npm install` at the repo root and `npx playwright install chromium`.

## No Firebase writes

The `#/shot` page keeps the code in memory (the Builder preview's mode): no session, progress, solo log or saved code. On top of that, the command blocks every request the page makes to Firestore, the Realtime Database, Auth and Functions, and every Storage upload; Storage file reads are allowed so images load. The report's `network.blocked` lists what the page tried.

## Every lesson: the lesson check badge

`hsc lessons ready-all` checks every lesson with `lessons ready` and keeps the result for the lesson check badge in Admin > Lessons (tick, "N tasks to try yourself", "Check by hand", or a red or amber "Not checked for class"). A warning only: Launch is never blocked.

```bash
node cli/cli.mjs lessons ready-all                    # dry run: checks, prints each record, writes nothing
node cli/cli.mjs lessons ready-all --write            # stores lessonChecks/{lessonId} for each lesson
node cli/cli.mjs lessons ready-all --only moon,comets # just these lessons (no removals)
```

| Option | Meaning |
|---|---|
| `--write` | Store one `lessonChecks/{lessonId}` record per checked lesson and remove the records of lessons that no longer exist. Without it nothing is written. |
| `--drafts` | Check Draft lessons too (skipped by default; Admin shows no badge on a Draft). |
| `--only <ids>` | Comma-separated lesson ids. Nothing is removed. |
| `--base`, `--no-run`, `--no-assets`, `--out` | As for `lessons ready`. `--write` refuses `--no-run` and `--no-assets`: a record must come from every step. |

It prints `{ dryRun, checked: [{ lessonId, result, failed, unchecked, record? }], skippedDrafts, errors, removed }` and exits 1 if any lesson could not be checked, if an `--only` id is not a lesson, or if removing old records failed (the report is still printed). A lesson that could not be checked keeps its old record with an `attempt` mark, so Admin shows it amber ("the last check could not finish") instead of its old result. A check the checker itself could not finish counts the same (`checkerTrouble`): a run that could not be made for a reason other than the lesson (the site down, no Run button), no check result after any Run in the whole lesson, or a picture fetch with no answer, a timeout, a rate limit or a server error (408, 429, 5xx; each is tried twice). A 404 is a real "does not load". When such a lesson also has a proven failure, its record is written anyway: red, with what the checker could not finish listed as not checked. A run the lesson stops (still running after a minute; for Run Tests, a minute per test) is a real result. The record's shape and the fingerprint are in [runtime-model.md](../agents/runtime-model.md#lesson-checks-lessonchecks-collection); each failure the checker can report is put into tutor words (`plainFailure` and `plainUnchecked` in `cli/lesson-checks.mjs`, tested in `cli/lesson-checks.test.js`).

**For a scheduled run** (not set up yet): `node cli/cli.mjs lessons ready-all --write` from the repo root, run when no class is on. It needs the CLI's credentials as for any Firestore command (`GOOGLE_APPLICATION_CREDENTIALS`, a service account that can read `lessons` and write `lessonChecks`), Chromium for Playwright (`npx playwright install chromium`), and internet access to the live site (the runs) and to the lessons' pictures. The Admin page shows records only once the `lessonChecks` Firestore rules are released.

## The report

<!-- example:template -->
```json
{
  "lessonId": "caakmdqj5j",
  "result": "not_fully_checked",
  "exitCode": 2,
  "steps": {
    "validate": { "status": "pass", "wasDraft": false, "errors": [], "warnings": [] },
    "assets": { "status": "pass", "checked": 10, "broken": [], "notChecked": [] }
  },
  "tasks": [
    {
      "id": 19,
      "title": "My Pet Is...",
      "module": "python",
      "status": "not_checked",
      "checks": [
        { "name": "starter does not pass", "role": "starter", "status": "pass" },
        { "name": "complete code passes", "role": "complete", "status": "pass" }
      ],
      "hints": [
        { "source": "feedbackChecks[0]", "hint": "…", "status": "not_checked", "reason": "no run of the authored code showed this hint" }
      ]
    }
  ],
  "summary": { "tasks": 46, "passed": 0, "failed": 0, "notChecked": 31, "nothingToRun": 15 },
  "network": { "blocked": ["POST identitytoolkit.googleapis.com/v1/accounts:signUp"], "blockedCount": 72 },
  "notCovered": ["Topic Library links (use lessons preflight)", "…"]
}
```

Each task's `status` is `pass`, `fail`, `not_checked` (with `reason`, or a reason on each check or hint) or `nothing_to_run` (information tasks). Each check is `pass`, `fail` (with `detail`) or `not_checked` (with `reason`). Each hint is `shown` (with `seenIn`), `not_checked` or `never_shown` (with `reason`).

The verdict is read from what the child sees: the check banner (pass or fail, and its hint) and the output panel. `cli/lesson-ready-run.test.js` renders the real banner and output panel, so a UI change that would make the command misread a run fails the test suite.
