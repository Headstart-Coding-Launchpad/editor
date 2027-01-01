# Recording mode

For Ryan recording a solo lesson with OBS. A strip of fixed height sits above the lesson with the
script and every control; he crops it off in OBS once. Below it the lesson looks exactly like a
child's solo view. Teachers and admins only. (A live class records itself:
[class-recording.md](../architecture/class-recording.md).)

## Using it

1. Open the lesson's **Preview** from the Admin Portal and press **● Record lesson** (bottom-left).
   The lesson restarts clean on its first solo task, under the strip, waiting.
2. In OBS, capture this window and crop the top 230 px of the page (the strip) and the browser's own
   bar. The strip never changes height while recording.
3. Rehearse if you like: the first line of the script is there already.
4. Press **Start recording**. Nothing is timed until then: the clock starts at 0:00, the task on
   screen is the first, and the script is back on its first line. **Cancel** instead keeps nothing
   and gives the preview back.
5. While recording: the time, **Pause** (with OBS linked), **Your go** (optional, one per task;
   pressing again moves it), **Restart task**, **Pause between tasks** and **Stop**. Stop asks once,
   in the strip, and forgets the question after 10 seconds.
6. After Stop the strip lists when each task started, with **Download for cutting**, **Copy list**,
   **Delete** and **Back to the preview**. A recording never stopped ends, after 6 hours, a minute
   after its last task or "your go". **Recording times** in the preview opens the list again later.

Closing or reloading the window while recording asks first. After a reload it comes back on the same
task (typed code is gone, as nothing is saved). If the tab was closed, open the preview again and
press **Carry on recording** (up to 6 hours after the start). A recording never started is never
listed: pressing Record lesson again replaces it, and after 6 hours it is forgotten.

The lesson is laid out for the space under the strip. In a window less than 750 px high it is shown
a little smaller instead of switching to the phone layout.

## Keys

They work while typing in any editor, and clicking the strip's buttons leaves the typing where it is.

| Key | Does |
|---|---|
| Alt+Shift+→ (or Page Down, a presentation clicker) | Next line |
| Alt+Shift+← (or Page Up) | Back a line |
| Alt+Shift+R | Start recording, then Pause / Record |
| Alt+Shift+G | Your go |
| Alt+Shift+T | Restart task |

Stop and Cancel have no key. The keys do not reach the strip while the focus is inside a web page
preview or a game: click outside it first. A Windows computer with two keyboard languages may also
switch language on Alt+Shift.

## The script

What to say and type, a line at a time, from the task field `script`. Only the strip shows it;
students never see it, and it is stored sealed with the task's answers.

```json
"script": [
  { "say": "Let's count to five with a loop.", "add": "for n in range(1, 6):" },
  { "say": "Inside the loop, I'll print the number.", "add": "for n in range(1, 6):\n    print(n)" },
  { "say": "Before I press Run, what do you think will happen?" }
]
```

- `say` (required): the words. The next line's words show under them after "Then:".
- `add` (optional): the code as it should look once this line is typed. What is new since the last
  `add` is **bold**, the rest grey; the task's first one is compared with the code the task starts
  with (its starter stage, else `starterCode`; with `carryCodeFrom`, the last scripted `add` back along the carry chain, else the source task's complete code, else its starter).
  In a long program give only the lines being worked on. Without it the box says "Nothing to type".
- **What fits** (nothing scrolls: the text shrinks to fit its box, down to 17 px for `say` and 14 px
  for `add`): `say` up to **220 characters**, `add` up to **6 lines of 40 characters**. Validation
  warns above that. "Then:" may be cut short with "…".

The script follows the lesson's task and starts at its first line each time; Restart task goes back
to the first line. A task with none says "No script for this task" and every control still works.

## Pausing (OBS linked)

**Pause** pauses OBS, and moving to another task pauses it by itself (untick **Pause between tasks**
to go straight on; this browser remembers it). The strip turns brown, says PAUSED, and the big button
becomes a red **Record**. Read, set up, then press it.

- Every time is a place in the OBS file: paused time is not counted, for the clock, task starts, "your
  go" and cuts. A pause or resume done in OBS itself counts the same.
- A task only looked at while paused is not in the list, as nothing of it was recorded.
- Without OBS linked, or once the link has dropped, there is no Pause and nothing pauses by itself.
- OBS cannot pause when its recording quality is "Same as stream" (Settings > Output). The strip says
  so and the recording goes on.

## Restart task

For a take that went wrong. One press, no question asked, and OBS keeps recording:

- The task on screen goes back to how it was on a first arrival: its starting or carried code,
  blocks, page or answer, no output, no tick. A program still running is stopped. It works the same
  for every module and activity. Work in the other tasks and in the personal sandbox stays.
- The task now starts at the press and its "your go" is cleared.
- Everything recorded on that task before the press is a bad take, listed to be cut: "Cut out (you
  restarted the task)" under the finished times, and `cuts` in the download.

Press it as often as needed. After going Back to a task it restarts that one, and cuts its earlier
take too. The tasks after it keep the start they had, so press Restart task on each one you record
again.

## Linking OBS (optional)

With OBS linked, **Start recording** and **Stop** work OBS too, it can pause, and time zero is the
moment OBS says it is recording.

Set up once:

1. In OBS: **Tools > WebSocket Server Settings**, tick **Enable WebSocket server** (port 4455), then
   **Show Connect Info** and copy the password.
2. In the strip, before Start: paste it and press **Link OBS**. If Chrome asks to allow local network
   access, press Allow.

From then on it links by itself. The password is kept as plain text in this browser only
(`localStorage` `headstart_obs_password`); **Forget OBS** removes it.

**The file.** At Start, OBS is told to name the file `<lesson title> YYYY-MM-DD HH-MM-SS` and, if a
folder is typed in **Save to folder** (kept in this browser), to save it there. The folder must
already exist. OBS's own file name and folder are put back after Stop; if the window closes first,
the next time it links. If OBS will not take either (an old version), the strip says so and it
records all the same. The laptop's cutter watches one folder, so a file saved elsewhere is not picked
up by itself.

**The scene.** If OBS has a scene named **Recording** (capitals do not matter), Start switches to it
before recording. Otherwise the scene stays as it is.

| When | What happens |
|---|---|
| OBS is closed, says no, or has not answered in 5 seconds | The strip says so. **Start without OBS** goes on with the lesson times only, and Stop leaves OBS alone, even if it starts late |
| **Try again** after a problem | It links again from nothing and asks what OBS is doing |
| Record lesson is pressed again while OBS still records an earlier one of this lesson | OBS keeps going in the same file (resumed if it was paused), and the new recording's Stop (or Cancel) stops it |
| OBS is already recording at Start | It is left alone, at Start, between tasks and at Stop, and the strip says to pause and stop it in OBS. Its pauses are still followed |
| OBS stops, or the link drops, mid-recording | The strip says so. The lesson times keep going (or stay paused, if the link dropped while paused) |
| The link comes back and OBS has recorded a different length from these times | The strip and the finished list say the times may not match the file: it paused or restarted unseen |
| OBS is seen not recording (stopped by hand, say) | This recording lets go of OBS: if it is started again by hand, Stop and Cancel leave it. A stop and restart while unlinked is not seen |
| The window is reloaded | It links again. OBS is never asked to record twice |
| Cancel before Start | If this recording (or the earlier one it took over from) asked OBS to record, OBS is stopped first. If that cannot be checked, the strip stays and says so; **Cancel anyway** then cancels. Otherwise nothing is sent to OBS |

After Stop the strip shows where OBS saved the file. If OBS was stopped by hand while the window was
closed, or the link was down, the path is not known.

## What the lesson below does

- It is a page of its own in a frame (`#/recording/<lessonId>`), so nothing in it can cover the strip.
- Solo tasks only, the same filter as `?solo=true`. Next is never blocked.
- Hidden: the "Live + Solo" strip with Feedback, the Record and timing run buttons, live-only tasks.
  Shown or on, as in solo: the sound button, the pass chime, the live tick while typing.
- Saves no student work, and ignores any saved personal sandbox (the sandbox used while recording
  is kept in memory and gone on reload). One difference from a child's
  screen: Lesson complete says "Open Playground", never "Keep playing with my code", as there is no
  saved code to take there.
- It stays as it was after Stop, until Back to the preview, so the last moments on film are clean.

## Start times

Times count from **Start recording** (`recordPressedMs` in the download). A task starts the first
time it is really landed on. Going back to it later does not move its start or add a second entry;
only **Restart task** does. A task on film for under 3 seconds was only passed through, and does not
count. "Your go" is the task on screen when it was pressed.

## The download

The task times `rec-cut` reads (`{ lessonId, tasks: [{ taskId, title, startMs, endMs }] }`, epoch
ms), in time order, each task ending where the next starts, or where the bad take just before that
starts. The other fields are extra. Attach the download with
`recwatch.py --tasks "<recording name>" "<file>"`.

```json
{
  "lessonId": "loops-1", "lessonTitle": "Loops",
  "recordPressedMs": 1798624800000, "stoppedMs": 1798626592000, "pausedMs": 95000,
  "obsFile": "C:/Users/me/Videos/Loops 2026-12-30 10-00-00.mkv", "obsFileStartMs": 1798624800000,
  "tasks": [
    { "taskId": 1, "title": "Count to five", "startMs": 1798624800000, "endMs": 1798625162000,
      "startSeconds": 0, "startClock": "10:00:00", "yourGoMs": 1798624934000, "yourGoSeconds": 134 }
  ],
  "cuts": [
    { "taskId": 2, "title": "Count in twos", "startMs": 1798625162000, "endMs": 1798625204000,
      "startSeconds": 362, "endSeconds": 404 }
  ]
}
```

**Paused time is taken out of every `...Ms`**, so they are the start plus the place in the file, not
the clock on the wall after the first pause (`startClock` too). The place in the file is
`(startMs - obsFileStartMs) / 1000`. `obsFileStartMs` is `recordPressedMs`, or earlier when OBS was
already recording at Start. `pausedMs` is how long it was paused in all. `stoppedMs` is the first press
of Stop, so the file runs on a second or two, until "Stop now". `obsFile` and
`obsFileStartMs` are not there without OBS.

The **Lesson complete!** screen is the last entry of `tasks`, with `taskId` `"lesson-complete"` (no such
task is in the lesson), from the first time it is reached; the last real task ends where it starts.

`cuts` is every bad take **Restart task** left, in time order (`[]` when there is none). Whatever
cuts the video must drop these spans before anything else: one can be before the first task (that
task was restarted), or inside another task's times (he went Back and restarted). A cutter that
only reads `tasks`, or ends each task at the next one's `startMs` in place of `endMs`, would keep
them.

Recordings are kept only in this browser (`localStorage` `headstart_recordings_<lessonId>`, newest
first) until deleted. Nothing goes to Firebase.
