# Recording a live class

The tutor's screen records a live class with OBS, so each task can be cut into the explanation and
"how it's done" (Ryan OK'd the sketch on 31 December 2026). This is step 1: it films the right parts and
keeps the times, and the session report says what was not filmed. **Not built:** the words, the cutting and
the after-class screen (step 2).

Tutors only, and only in a browser where OBS has been linked (the recording strip,
[recording.md](../authoring/recording.md)). Everywhere else nothing shows and nothing runs. Children's
screens do not change.

## Setting OBS up, once

- Link OBS in the recording strip. The class uses the same link and the same **Save to folder**.
- Name the OBS scene that films the presentation window **Class** (capitals do not matter). LaunchPad
  records on no other scene. It cannot see what is in the scene, so this name is all it has to go by.
  It picks this scene itself ([below](#the-class-scene)).
- Set OBS's recording to its own quality, not "Same as stream": OBS cannot pause that one.

The file is named `Class - <lesson title>` with the date and time.

## What the tutor does

One press a task, **Your go**. The rest follows the class:

| `is` | When | Recording |
|------|------|-----------|
| `explain` | the class starts, or moves to a task | yes |
| `theirGo` | **Your go**, or Go Live ends | no |
| `demo` | Go Live starts, or **Record demo** in their go | yes |
| `paused` | **Pause**. Only **Record again** ends it: a new task or Go Live does not | no |
| `childWork` | a child's work is on the presentation (live from a child, a Show it build, a shown short answer) | no |
| `wrongScene` | OBS leaves the Class scene | no |

The wrong scene wins over a child's work, that over a pause by hand, and that over the rest; when one
ends, what was going on comes back. After two minutes of `paused`, a banner with **Record again** shows
and the deck key flashes. End Session stops the
recording. Go Live from the top row asks the presentation window, the one that is filmed, and goes live
from the tutor's own window only when no presentation is open.

**OBS never holds up the class.** Start Session starts it whatever OBS does. If OBS is closed, on
another scene or already recording something else, the top row says so and offers **Try again**. If
the link drops it is tried again every 10 seconds, and a reload picks up the recording that is going.
Closing the tab warns first. Leaving the teacher view pauses OBS, and coming back carries it on. End
Session while OBS is still starting stops it as soon as it starts. **Record** is not offered while a
child's work is up.

## The Class scene

Just before a recording starts (Start Session, or **Record**), LaunchPad asks OBS for its scenes and
switches it to **Class** (Ryan, 1 January 2027). With no such scene, or if OBS refuses or does not
answer, it is the wrong scene as before: the class goes on and nothing is recorded.

**Only before it starts, never during it.** A scene the tutor picks mid-class stands and pauses the
recording (`wrongScene`), because only the Class scene is known to film the window without names. OBS
already recording something else is left on its scene. OBS is not put back on the old scene afterwards.

- Before Start Session the top row still says "Wrong OBS scene: won't record", though the press will
  switch it.
- Once the class has started, **Record** is not shown on another scene (`whyNot`), in the top row or on
  the deck, so only Start Session gets to the switch from there: pick Class in OBS by hand.
- If OBS fades between scenes, the first moment of the file may show the scene before.

## Names

While a class is being recorded (until Stop, even with the tutor tab closed) no child's name is on the deck keys, and none is in the presentation
window (`namesOff.js`: "Other Student", and short answers without their names). The tutor's own window
keeps them, so film the presentation window only.

OBS takes a moment to pause, so a child's work may be in the file for an instant. The mark has the time
it came up: cut from there, not from the pause.

## What is kept

The session report gets an optional `recording` ([fields](../authoring/session-reports.md#recording)):
times and reasons, no names and no path. Until then it is in this browser's localStorage, under
`headstart_recordings_class <session key>`, the recording strip's own list. No Firebase rule changed.

**Cutting (step 2).** Keep the `explain` and `demo` marks, each up to the next mark, and drop the rest.
Take out the `pauses` to turn a time into a place in the file. A task's `recordingPart` is then `start`
(its first kept mark), `pause` (its first `demo`) and `end`.
`src/app/recording/__tests__/classRecording.test.js` does exactly this.

A task the class came back to is two or more separate stretches, with other tasks between them in the
file. Its `start` and `end` as above would take those in, so put its stretches together in the cut video
first (or keep only one). Leave out a task that was not filmed (below): it gets no `recordingPart`. Marks
with `taskId` null are the class sandbox: filmed, but for no task.

## What was not filmed

The session report opens with a yellow line, "Not filmed: task 4, 6 … | slide 5 …", and Task Summary has
**Filmed** or **Not filmed** under each task's name. When nothing is missing the line is a plain grey
"Every task was filmed".

**The skip rule.** A task's filmed time is its `explain` and `demo` marks, less OBS's pauses, added up over
every visit and every file. A task the children do needs 20 seconds, an information slide 5. **Your go**
alone does not count.

- **Every task of the lesson counts, reached or not**, so an optional task the class skipped is "Not
  filmed": a child doing the lesson alone has no video for it. What only solo children or only a class get
  (`taskMode`, and the Badge Summary slide) does not count and has no mark.
- **The class sandbox** counts for no task.
- **Slides** are only in the line. The report keeps no list of them, so they come from the lesson as it is
  now: on an old report, a slide added since shows as not filmed.
- **Without the lesson** (deleted, or Admin still loading it) the line has names but no numbers, leaves out
  the slides, and counts only the tasks the class went to: any other may be one only solo children get.
- **If OBS closed or the link dropped** and its file cannot be vouched for (`unsure`), the line adds that it
  may be wrong: check the video. A link that came back with OBS still recording as expected is fine.
- Nothing shows for a class that was not recorded, or in the "In progress" report while it is recording.

It is worked out when the report is opened. Nothing more is stored.

## Code

| File | What it does |
|------|-------------|
| `src/app/recording/classRecording.js` | Pure: what each press and each change in the class does to the marks, what is wrong, the report |
| `src/app/recording/useClassRecorder.js` | Runs it for `TeacherView`: the OBS link, the Class scene, the browser's list, keeping OBS in step |
| `src/app/recording/ClassRecordingBar.jsx` | The status and buttons in the top row, and the line or banner under it |
| `src/app/recording/filmedTasks.js` | Pure: which tasks and slides were filmed, from a report and its lesson |
| `src/app/recording/FilmedLine.jsx` | The report's line, and the mark under a task's name (`TeacherReportModal`) |
| `src/app/recording/namesOff.js` | The class without names, for the presentation window |
| `src/app/deck/classRecorderDeck.js` | The two deck keys ([stream-deck.md](stream-deck.md)) |

`e2e/class/liveRecording.class.js` runs it in a browser with a pretend OBS. **Not yet tried with the
real OBS or a real deck.**
