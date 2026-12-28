# Recording mode

For Ryan recording a solo lesson with OBS. The lesson window looks exactly like a child's solo
view; every control is in a separate pop-out window. Teachers and admins only.

## Using it

1. Open the lesson's **Preview** from the Admin Portal and press **● Record lesson** (bottom-left).
   The lesson restarts clean on its first solo task and the pop-out opens, waiting. If the browser
   blocks the pop-out, a message says so and nothing starts.
2. Set up OBS: record the lesson window only (Window Capture), or keep the pop-out on another screen.
3. Press **Start recording** in the pop-out. Nothing is timed until then: the clock starts at 0:00,
   and the task on screen at that moment is the first (the lesson does not restart, and tasks looked
   at before are not listed). **Cancel** instead keeps nothing and gives the preview back.
4. The pop-out then shows the recording time and the current task, with **Mark "your go"** (optional,
   one per task; pressing again moves it), **Restart task** and **Stop**.
5. After Stop it lists when each task started, with **Download for cutting**, **Copy list** and
   **Delete**. A recording never stopped ends, after 6 hours,
   a minute after its last task or "your go". **Recording times** in the preview opens the list again later.

If the pop-out is closed, Alt + Shift + R in the lesson window brings it back (not while you are
typing or playing inside a web preview, game or video: click outside it first). If the lesson window
reloads, it comes back on the same task (typed code is gone, as nothing is saved). If its tab was
closed, open the preview again and press **Carry on recording** (up to 6 hours after the start).
All three work before Start too, and the pop-out comes back still waiting. A recording never started
is never listed: pressing Record lesson again replaces it, and after 6 hours it is forgotten.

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
again. If the lesson window was closed, the time still counts and the task opens clean anyway.

## Linking OBS (optional)

With OBS linked, **Start recording** and **Stop** work OBS too, and time zero is the moment OBS says
it is recording.

Set up once:

1. In OBS: **Tools > WebSocket Server Settings**, tick **Enable WebSocket server** (port 4455), then
   **Show Connect Info** and copy the password.
2. In the pop-out, before Start: paste it under the Start button and press **Link OBS**. If Chrome
   asks to allow local network access, press Allow.

From then on the pop-out links by itself. The password is kept as plain text in this browser only
(`localStorage` `headstart_obs_password`); **Forget OBS** removes it.

| When | What happens |
|---|---|
| OBS is closed, says no, or has not answered in 5 seconds | The pop-out says so. **Start without OBS** goes on with the lesson times only, and Stop leaves OBS alone, even if it starts late |
| **Try again** after a problem | It links again from nothing and asks what OBS is doing |
| Record lesson is pressed again while OBS still records an earlier one of this lesson | OBS keeps going in the same file, and the new recording's Stop (or Cancel) stops it |
| OBS is already recording at Start | It is left alone, at Start and at Stop, and the pop-out says to stop it in OBS |
| OBS stops or pauses, or the link drops, mid-recording | The pop-out says so. The lesson times keep going |
| The pop-out sees that OBS is not recording (stopped by hand, say) | This recording lets go of OBS: if it is started again by hand, Stop and Cancel leave it. A stop and restart while the pop-out is closed or unlinked is not seen |
| The pop-out is closed and brought back | It links again. OBS is never asked to record twice |
| Cancel before Start | If this recording (or the earlier one it took over from) asked OBS to record, OBS is stopped first. If that cannot be checked, the pop-out stays open and says so; **Cancel anyway** then cancels. Otherwise nothing is sent to OBS |

After Stop the pop-out shows where OBS saved the file. If OBS was stopped by hand while the pop-out
was closed, or the link was down, the path is not known.

## What the lesson window does

- Solo tasks only, the same filter as `?solo=true`. Next is never blocked.
- Hidden: the "Live + Solo" strip with Feedback, the Record and timing run buttons, live-only tasks.
  Shown or on, as in solo: the sound button, the pass chime, the live tick while typing.
- Saves no student work, and ignores any saved personal sandbox (the sandbox used while recording
  is kept in memory and gone on reload). One difference from a child's
  screen: Lesson complete says "Open Playground", never "Keep playing with my code", as there is no
  saved code to take there.

## Start times

Times count from **Start recording** (`recordPressedMs` in the download). A task starts the first
time it is really landed on. Going back to it later does not move its start or add a second entry;
only **Restart task** does. A
task on screen for under 3 seconds was only passed through, and does not count. "Your go" is the task on screen when it was pressed.

## The download

The task times `rec-cut` reads (`{ lessonId, tasks: [{ taskId, title, startMs, endMs }] }`, epoch
ms), in time order, each task ending where the next starts, or where the bad take just before that
starts. The other fields are extra. `obsFile` is the path OBS says it saved; without OBS it is not there. Attach the
download with `recwatch.py --tasks "<recording name>" "<file>"`.

```json
{
  "lessonId": "loops-1", "lessonTitle": "Loops",
  "recordPressedMs": 1798624800000, "stoppedMs": 1798626592000,
  "obsFile": "C:/Users/me/Videos/2026-12-30 10-00-00.mkv",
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

`cuts` is every bad take **Restart task** left, in time order (`[]` when there is none). Whatever
cuts the video must drop these spans before anything else: one can be before the first task (that
task was restarted), or inside another task's times (he went Back and restarted). A cutter that
only reads `tasks`, or ends each task at the next one's `startMs` in place of `endMs`, would keep
them.

Recordings are kept only in this browser (`localStorage` `headstart_recordings_<lessonId>`, newest
first) until deleted. Nothing goes to Firebase.
