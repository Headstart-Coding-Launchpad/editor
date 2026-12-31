# Task Types Overview

A plain-language summary of the kinds of tasks a lesson can be built from. No field names or YAML here — for that, see `docs/authoring/AUTHORING_GUIDE.md`.

## Code Task

Students write or arrange code (or blocks) and run it. An automatic check tells them whether they got it right. In a composed lesson, each code task selects a workspace module — Python, Arcade Kit, Python Turtle, HTML/CSS/JS, Scratch, Filesystem, Desktop, or Electronics — but they all work the same way from the student's side: try it, run it, get feedback. The exception is Roblox Studio: the child follows steps in Studio and nothing runs here; the LaunchPad panel in Studio checks their work when the task has a check, and otherwise they say when it is done ([roblox.md](roblox.md)).

A code task doesn't strictly need a check — but if it has none, it can never be marked complete or show as passed in a teacher's report, even though the student is still free to move on to the next task. Leave a task checkless only when there's genuinely nothing to grade (a free-play demo, for instance); an authored task on the required path should have a real check.

A student working alone (Solo mode, no teacher present) who keeps failing a task is eventually offered a way to load the finished/complete version of the code into their own editor themselves — this replaces whatever they had written and counts the task as done. It's a self-serve escape hatch for a stuck solo learner; see `docs/authoring/lesson-schema.md` for exactly when it's offered and which task has to have a Complete stage authored for it to be available.

## Information Task

Just something for students to read — no editor, no check. Used to explain a concept before students try it themselves, to recap what they just learned, or to introduce the lesson.

## Quiz Task

An interactive question with no code editor. Students pick an answer, drag tiles, or type a short response. See `docs/authoring/quiz-types.md` for the different quiz styles.

## Code Arrange Task

Students build a working program by dragging code tiles into the gaps (or, in indent mode, by indenting lines to the right depth), then run it. It runs for real in Python, Python Turtle or HTML, so the program's output is checked, not just which tile went where. See "Code Arrange Task Fields" in `docs/authoring/lesson-schema.md`.

## Activity Task

A bounded exercise with no Run button or editor, which can sit anywhere in a lesson: binary (bits, conversions, hex, pixels), keyboard skills (typing, Shift capitals, shortcuts) and mouse skills (click, drag, scroll, hover). The student checks their answers, and the tutor sees their progress on the student card. See the pages in `docs/authoring/activities/`.

## Group

A small, ordered bundle of tasks nested inside one entry — a way of keeping a handful of closely related tasks together as a single step in the lesson.
