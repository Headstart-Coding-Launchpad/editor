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
   one per task; pressing again moves it) and **Stop**.
5. After Stop it lists when each task started, with **Download for cutting**, **Copy list** and
   **Delete**. A recording never stopped ends, after 6 hours,
   a minute after its last task or "your go". **Recording times** in the preview opens the list again later.

If the pop-out is closed, Alt + Shift + R in the lesson window brings it back (not while you are
typing or playing inside a web preview, game or video: click outside it first). If the lesson window
reloads, it comes back on the same task (typed code is gone, as nothing is saved). If its tab was
closed, open the preview again and press **Carry on recording** (up to 6 hours after the start).
All three work before Start too, and the pop-out comes back still waiting. A recording never started
is never listed: pressing Record lesson again replaces it, and after 6 hours it is forgotten.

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
time it is really landed on. Going back to it later does not move its start or add a second entry. A
task on screen for under 3 seconds was only passed through, and does not count. "Your go" is the task on screen when it was pressed.

## The download

The task times `rec-cut` reads (`{ lessonId, tasks: [{ taskId, title, startMs, endMs }] }`, epoch
ms), in time order, each task ending where the next starts. The other fields are extra, and the
cutter ignores them. Attach it with `recwatch.py --tasks "<recording name>" "<file>"`.

```json
{
  "lessonId": "loops-1", "lessonTitle": "Loops",
  "recordPressedMs": 1798624800000, "stoppedMs": 1798626592000,
  "tasks": [
    { "taskId": 1, "title": "Count to five", "startMs": 1798624800000, "endMs": 1798625162000,
      "startSeconds": 0, "startClock": "10:00:00", "yourGoMs": 1798624934000, "yourGoSeconds": 134 }
  ]
}
```

Recordings are kept only in this browser (`localStorage` `headstart_recordings_<lessonId>`, newest
first) until deleted. Nothing goes to Firebase.
