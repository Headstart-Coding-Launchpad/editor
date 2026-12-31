# The LaunchPad panel for Roblox Studio: the data it shares with the website

The contract between the Studio plugin (`public/roblox/LaunchPad.lua`) and the web app. The panel is
one more login-less student: it signs in anonymously, finds the class by a 4-letter code and writes
its own student node. The tutor's page does the lesson logic, marks the quizzes and decides who is
offline. The new fields were agreed with Ryan on 31 Dec 2026 ("yes roblox data").

Authoring: [../authoring/roblox.md](../authoring/roblox.md). Everything else about a live class:
[../agents/runtime-model.md](../agents/runtime-model.md).

## 1. The class code: `robloxCodes/{CODE}`

`CODE` is 4 capital letters from `BCDFGHJKLMNPRSTVWXZ` (`src/shared/roblox/classCode.js`). Trim and
upper-case what the child types before using it.

```jsonc
{
  "sessionKey": "speed-pads~ryan2",   // the class is sessions/{sessionKey}
  "lessonId": "speed-pads",
  "tutorUid": "…",
  "createdAt": 1767200000000,         // ms, server time
  "expiresAt": 1767243200000,         // createdAt + 12 h; pushed back when the tutor reloads
  "live": {
    "state": "waiting",               // "waiting" | "active" | "sandbox"
    "taskId": 3,                      // the class's task: a number or a string, equal to an id in lesson.tasks
    "paused": false                   // the tutor's Pause
  },
  "lesson": "{\"id\":…}"              // buildPanelLesson as a JSON string, at most 100,000 characters
}
```

- Written only by the tutor's page. The panel reads this one node (and may stream it); the parent
  cannot be listed.
- No node, or `permission_denied` (an expired code): "That code isn't today's".
- The node going away while the panel is in: the class is over. Restart makes a **new** code.
- What to show: `paused`, `state: "sandbox"` or a `taskId` that is not in the lesson → **Eyes on your
  tutor**. `waiting` → Build the start. `active` → the task's screen.
- `lesson` can change during a class (the tutor's Edit Lesson). `live` changes on its own far more
  often, so stream the node and re-read `lesson` only when it is in the event.

## 2. The lesson: `lesson`, decoded

`buildPanelLesson` in `src/shared/roblox/lesson.js`. All text is plain (no Markdown). It never holds an
answer, an option's feedback or a picture. Fields marked `?` are left out when there is nothing.

```jsonc
{
  "id": "speed-pads",
  "title": "Speed Pads",
  "studio": {                         // null when the lesson has no starter
    "folder": "Speed Pads",
    "starter": [
      {
        "class": "Part",              // Folder Part SpawnLocation Script SurfaceGui TextLabel Sparkles
        "name": "SpeedPad",
        "props": [                    // ?  Roblox property names, set in this order
          { "name": "Size", "type": "Vector3", "value": [10, 1, 10] },
          { "name": "Color", "type": "Color3", "value": [34, 197, 94] },   // 0 to 255
          { "name": "Material", "type": "EnumItem", "enum": "Material", "value": "Neon" },
          { "name": "Anchored", "type": "boolean", "value": true }
        ],
        "source": "…",                // Script only, always there
        "children": [ /* same shape */ ]   // ?
      }
    ]
  },
  "tasks": [
    { "id": 1, "title": "…", "label": "Recap 1 of 2", "screen": "choice",
      "question": "Which line makes you faster?",
      "code": "…",                    // ?  shown in its own box
      "options": [{ "id": "a", "text": "WalkSpeed = 40" }] },
    { "id": 2, "title": "…", "label": "Task 2 of 8", "screen": "watch" },
    { "id": 3, "title": "Make the pad speed you up", "label": "Task 3 of 8", "screen": "studio",
      "explainer": "…",               // ?
      "steps": [{ "text": "Open PadScript" }, { "text": "Type this line:", "code": "…" }],
      "checkIt": "You zoom off the pad.",      // ?
      "stuck": ["…"] },                        // ?
    { "id": 4, "title": "…", "label": "Prove It 1 of 1", "screen": "answer",
      "question": "…", "code": "…" }           // short answer: no options
  ]
}
```

`type` is one of `Vector3` (3 numbers), `Color3` (3, 0 to 255), `CFrame` (12), `UDim2` (4: x scale, x
offset, y scale, y offset), `EnumItem` (with `enum`), `boolean`, `string`, `number`. A `screen` the
panel does not know, or does not support yet (`answer` in Step 1: multiple choice first), is shown as
`watch`.

## 3. The child: `sessions/{sessionKey}/students/{uid}`

`uid` is the panel's own anonymous sign-in. It keeps one sign-in per PC, so a child who comes back is
the same student. **Always `PATCH`** (never `PUT`) this node, so nothing the tutor wrote is lost. Times
are `{".sv": "timestamp"}`.

New fields:

| Field | Writer | Value |
|---|---|---|
| `client` | panel | `"studio"`. This is what marks a panel student; website students have no `client` |
| `panelVersion` | panel | text, at most 20 characters |
| `panelSeenAt` | panel | server time, on joining and every 15 s. More than 45 s old = Offline on the tutor's screen |
| `panelSteps/{taskId}/ticks` | panel | a list of true / false, one per step, written whole: `[true, false, false]` |
| `panelSteps/{taskId}/doneAt` | panel | server time on **I've done it**; `null` on **Not finished yet** |
| `helpSeenAt` | tutor | server time when the tutor presses **I'm on it** or opens the child |

`panelSteps` stays when the class moves on. Firebase may give `panelSteps` back as a list when the
task ids are small numbers, so read it by task id either way.

What the panel writes, and when:

| Moment | PATCH |
|---|---|
| Join | `displayName` (at most 30 characters), `joinedAt`, `firstJoinedAt` (only if the node has none), `online: true`, `client`, `panelVersion`, `panelSeenAt` |
| Every 15 s | `panelSeenAt`, `online: true` |
| Leave, or Studio closing | `online: null` (best effort; the 45 s rule covers the rest) |
| A tick | `panelSteps/{taskId}/ticks` |
| I've done it / Not finished yet | `panelSteps/{taskId}/doneAt` |
| I'm stuck | `needsHelp: true`, `helpSeenAt: null` |
| I'm OK now | `needsHelp: null`, `helpSeenAt: null` |
| An option chosen, not locked in | `currentDraft: { taskId, text, at }`, `text` being the option's text |
| Lock it in | `currentAnswer` (the option's `id`, or the typed text), `currentDraft: null`, `lastRunStatus: "submitted"`, `lastRunAt`, `checkPassed: null` |

`Lock it in` also `POST`s one attempt for the report to
`sessions/{sessionKey}/attemptLog/{uid}/{taskId}`: `{ submission, attemptNumber, retries: 0,
loggedAt }`, with `submission` the same text as `currentAnswer`, `attemptNumber` counting from 1, and
**no `passed`**.

What the panel reads on its own node:

- `helpSeenAt` with `needsHelp`: "Your tutor knows" becomes "Your tutor is on it".
- `needsHelp` gone: the tutor marked the child helped, so the yellow card goes.
- `displayName` gone: the tutor removed the child. Stop the 15 s write and show Join.
- `panelSteps` and `currentAnswer` on coming back, to put the ticks and answer back.

When the class moves on, the tutor's page clears `needsHelp`, `helpSeenAt`, `currentAnswer`,
`currentDraft`, `lastRunStatus` and `checkPassed` for everyone.

## 4. Quiz marking

The tutor's page sets `checkPassed` only once the class's current task has an attempt with the same
`submission`, logged at or after `lastRunAt`: a lock that lands after the class moved on is never
marked against the next question.

The panel's lesson holds no answers, so it says "Locked in", never right or wrong. The tutor's page
(`src/app/hooks/useRobloxClass.js`) grades each panel answer with the quiz's own rules, then writes
`checkPassed` on the student and `passed` (with `passedAt` when right) on the attempt. Website students
are marked by their own page, as always. With no tutor page open nothing is marked until one opens.

## 5. Rules

`database.rules.json`, tested in `tests/rules/robloxCodes.rules.test.js`. They go live before the web
code.

- `robloxCodes/{CODE}`: read by any signed-in user while unexpired (or absent); teachers always.
  Written by a teacher for a session key they own (the `sessions` test), or an admin. A code can be
  taken over only when it has expired or is already that tutor's.
- `sessions/{key}/classCode`: teacher or admin.
- The new student fields are checked for type and size. `helpSeenAt` can be set only by a teacher; the
  child may clear it.

The code is a convenience, not a lock: any signed-in user can already read a live session.
