# The LaunchPad panel for Roblox Studio: the data it shares with the website

The contract between the Studio plugin (`public/roblox/LaunchPad.lua`) and the web app. The panel is
one more login-less student: it signs in anonymously, finds the class by a 4-letter code and writes
its own student node. The tutor's page does the lesson logic, marks the quizzes and decides who is
offline. The new fields were agreed with Ryan on 31 Dec 2026 ("yes roblox data"), and `teacherPointer` and
`studentPointer` on 1 Jan 2027 ("yes build pointing").

Panels already installed are never updated for the child, so **every panel version still out there must
keep working**: add fields and screens, never change or remove one. This page describes 1.4; what
older ones do differently is in section 7.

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

`buildPanelLesson` in `src/shared/roblox/lesson.js`. All text is plain (no Markdown), except `rich`
(below). It never holds an answer, an option's feedback or a picture. Fields marked `?` are left out when there is nothing.

```jsonc
{
  "id": "speed-pads",
  "title": "Speed Pads",
  "minPanelVersion": "1.4",           // an older panel says it is old; 1.0 does not read this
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
      "blocks": [{ "text": "Which line makes you faster?",     // ?  the same words with their marks
        "rich": "Which line makes you <b>faster</b>?" }],
      "options": [{ "id": "a", "text": "WalkSpeed = 40" }] },
    { "id": 2, "title": "What is a property?", "label": "Task 2 of 8", "screen": "slide",
      "blocks": [                     // the slide's words, in order
        { "text": "Properties", "bold": true },          // a heading
        { "text": "Size is one.\n• Color is another.",     // may hold line breaks
          "rich": "<c>Size</c> is one.\n• <c>Color</c> is another." },   // ?
        { "code": "…" }],
      "hero": 1,                      // ?  a recap: this many blocks are its purple side
      "pictures": true },             // ?  the slide has pictures, which are not here
    { "id": 3, "title": "Make the pad speed you up", "label": "Task 3 of 8", "screen": "studio",
      "explainer": "…",               // ?
      "blocks": [ /* … */ ],          // ?  the explainer again, with its marks
      "steps": [{ "text": "Open PadScript" }, { "text": "Type this line:", "code": "…" }],
      "checkIt": "You zoom off the pad.",      // ?
      "stuck": ["…"],                          // ?
      "checks": [ /* section 8 */ ],           // ?  "Check my work" in place of "I've done it"
      "checkedSteps": [2] },                   // ?  with checks: the steps a pass ticks, from 1
    { "id": 4, "title": "…", "label": "Prove It 1 of 1", "screen": "answer",
      "question": "…", "code": "…" },          // short answer: no options
    { "id": 5, "title": "…", "label": "Task 5 of 8", "screen": "watch" },
    { "id": 6, "title": "…", "label": "Task 6 of 8", "screen": "intro",
      "heading": "Speed Pads", "meta": ["Roblox Level 1", "Roblox Studio"],
      "description": "…" },           // ?
    { "id": 7, "title": "…", "label": "Task 7 of 8", "screen": "moments",
      "heading": "🎖️ Today's Coding Moments", "blocks": [ /* … */ ] }     // blocks ?
  ],
  // How each of the platform's badges looks, in the tutor's picker order.
  "badges": [{ "id": "bug_hunter", "emoji": "🐛", "title": "Bug Hunter", "blurb": "Found and…" }]
}
```

`type` is one of `Vector3` (3 numbers), `Color3` (3, 0 to 255), `CFrame` (12), `UDim2` (4: x scale, x
offset, y scale, y offset), `EnumItem` (with `enum`), `boolean`, `string`, `number`. A `screen` the
panel does not know is shown as `watch`: **Eyes on your tutor**.

A slide (`src/shared/roblox/slide.js`) is a `standard` or `recap` information task with words. One with
only a picture is `watch`.

`rich` is a block's `text` with two marks, `<b>` for bold and `<c>` for inline code, and `&`, `<` and `>`
escaped; it is there only when the words have a mark. The panel drops any other tag. A line starting
`• ` or `1. ` is a list item.

`minPanelVersion` is `MIN_PANEL_VERSION` (`classCode.js`). A panel older than it says **Your LaunchPad
panel is old** after Join, with the address of the new one and **Carry on for now**; the tutor's window
on that child says **Old panel**. Versions compare number by number (1.10 is newer than 1.9).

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
| `teacherPointer` | tutor | the line of a script the tutor points at (section 9) |
| `studentPointer` | panel | how that stands on the child's side (section 9) |

Fields the website already had, used the same way:

| Field | Writer | Value |
|---|---|---|
| `teacherHint` | tutor | `{ text, taskId, at }`: the written hint, at most 600 characters. The panel shows it while `taskId` is the class's task |
| `studentHint` | panel | `{ text, source: "override", failStreak: 0, taskId, at }` while that hint is on the child's screen, so the tutor sees "On their panel since 10:42". `null` once it is not on screen (**Got it**, Pause, the panel closed). Or what **Check my work** said, with `source: "check"` and `failStreak` the misses in a row; the tutor's hint goes over it |
| `checkPassed` | tutor; panel on a Roblox task | the mark (section 4), or whether the check passed (section 8) |
| `currentFiles` | panel | on a Roblox task: the scripts in the lesson's Studio folder, `{ name: source }` (section 8) |
| `currentActiveFile` | panel | the name of the script the child has open, or `"another script"` for one outside that folder; `null` for none |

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
| ✋ Help | `needsHelp: true`, `helpSeenAt: null`. It then says "✋ Help requested" until the tutor clears it |
| The tutor's hint comes on screen | `studentHint` (above) |
| The hint leaves the screen (Pause, sandbox, menu, panel closed, old-panel screen) | `studentHint: null`; written again when it shows |
| Got it | `studentHint: null`; `teacherHint` stays, and the panel does not show it again, even after a rejoin |
| 1.5 s after the last key in a short answer | `currentDraft: { taskId, text, at }`, at most 1,000 characters; `null` when emptied. Never per key |
| An option tapped, or Submit Answer | the answer, below |
| On a Roblox task, 1.5 s after the last change to a script (or every 6 s of typing) | `currentFiles`, whole |
| Another script opened | `currentActiveFile` |
| Check my work | the result and its try (section 8) |

An answer is **one `PATCH` on `sessions/{sessionKey}`**, so it can never arrive without its attempt
(an answer with no attempt is never marked):

- `students/{uid}/…`: `currentAnswer` (the option's `id`, or the typed text), `currentDraft: null`,
  `lastRunStatus: "submitted"`, `lastRunAt`, `checkPassed: null`;
- `attemptLog/{uid}/{taskId}/{key}`: `{ submission, attemptNumber, retries: 0, loggedAt }`, with
  `submission` the same text as `currentAnswer`, `attemptNumber` counting from 1, and **no `passed`**.

If the reply to an answer is lost and the node shows that answer as submitted, the panel counts it as
sent and does not write over it.

What the panel reads on its own node:

- `helpSeenAt` with `needsHelp`: "Your tutor is on it." above the task, unless their hint is there.
- `needsHelp` gone: the tutor marked the child helped, so the button says "✋ Help" again.
- `teacherHint`: the hint, above the task (not on **Eyes on your tutor**).
- `checkPassed`: `true` → "Correct!" and no more answers; `false` → "Not quite right, try again."; absent
  with an answer sent → "Checking…" (a short answer says "Got it!").
- `displayName` gone: the tutor removed the child. Stop the 15 s write and show Join.
- `panelSteps`, `currentAnswer` and `currentDraft` on coming back, to put the ticks, the answer and the
  words not sent yet back.

When the class moves on, the tutor's page clears `needsHelp`, `helpSeenAt`, `teacherHint`,
`studentHint`, `teacherPointer`, `studentPointer`, `currentAnswer`, `currentDraft`, `currentFiles`, `currentActiveFile`, `lastRunStatus`,
`lastRunError` and `checkPassed` for everyone. The panel then sends the scripts again on a Roblox task.

## 4. Quiz marking

The tutor's page sets `checkPassed` only once the class's current task has an attempt with the same
`submission`, logged at or after `lastRunAt`: a lock that lands after the class moved on is never
marked against the next question.

The panel's lesson holds no answers, so it waits for the mark. The tutor's page
(`src/app/hooks/useRobloxClass.js`) grades each panel answer with the quiz's own rules, then writes
`checkPassed` on the student and `passed` (with `passedAt` when right) on the attempt. Website students
are marked by their own page, as always. With no tutor page open nothing is marked until one opens. After
a miss the child may answer again: a new `lastRunAt`, a new attempt. A short answer with no `check` is
never marked.

## 5. Badges

The tutor awards a panel child's badge as any other: `sessions/{sessionKey}/badges/{uid}/{badgeId}`
(`docs/authoring/badges.md`), written only by the tutor's page. The panel writes nothing. It reads
`sessions/{sessionKey}/badges` on joining, with each poll, and when its stream on that node says so.

- **A new `awarded` decision for this child** shows the "Coding moment" card over the top of the screen
  for 3.1 s, one after another. `decidedAt` is part of what makes it new, as on the website. Those there
  on joining are not shown again. One taken back before its turn is skipped, and the queue waits while
  the panel is shut.
- **••• then 🎖️ Coding moments**, once there is one, lists this child's own.
- **`moments`**, the class's slide: this child's own, then one row per badge with the names of everyone
  who earned it, as `BadgeSummaryTask.jsx` shows a website child. Only while it is on screen does the
  panel read a name, and only of a child with a badge: `students/{uid}/displayName`.
- A badge looks as `lesson.badges` says; an Admin badge carries its own `badge: { emoji, title, blurb }`.

Not in the panel: the chime, the "A coder earned a badge" note about a classmate, the badges on the end
screen, and badges suggested by the rules (they read work the panel does not record, so a panel child's
badges are the tutor's own pick).

## 6. Rules

`database.rules.json`, tested in `tests/rules/robloxCodes.rules.test.js`. They go live before the web
code.

- `robloxCodes/{CODE}`: read by any signed-in user while unexpired (or absent); teachers always.
  Written by a teacher for a session key they own (the `sessions` test), or an admin. A code can be
  taken over only when it has expired or is already that tutor's.
- `sessions/{key}/classCode`: teacher or admin.
- The new student fields are checked for type and size. `helpSeenAt` can be set only by a teacher; the
  child may clear it.

Version 1.1 needed no new rules: `teacherHint`, `studentHint`, `currentDraft` and the attempt log have
always been the child's own or the tutor's to write. Nor did 1.2: any signed-in user may read a session,
and only its tutor may write `badges`. Nor did 1.3: every field a check or a script uses is one a website
child has always written, and readable by the same people. Nor did 1.4: the student node takes
`teacherPointer` from its tutor and `studentPointer` from the child (both are tested; neither has a
shape check, and as with every field here the child could also write over the tutor's).

The code is a convenience, not a lock: any signed-in user can already read a live session.

## 7. Older panels

**1.3** ignores `teacherPointer`. It still checks and sends scripts, so the tutor's window shows them, with no
lines to point at.

**1.2** ignores `checks`: the child says **I've done it**, and it sends no scripts. The tutor's window says
so, and their row says "Says done".

**1.1** shows `intro` and `moments` as **Eyes on your tutor**, ignores `blocks` on a question or a Roblox
task, `rich`, `hero` and `badges`, and says it is old after Join. It still shows written hints, so the
tutor can send one, but not award a badge.

### Panel 1.0

Still installed on some PCs. It ignores `minPanelVersion`, `teacherHint` and `checkPassed`, and shows
`answer` and `slide` as **Eyes on your tutor**. A multiple-choice tap only chooses (`currentDraft`, with
the option's text); **Lock it in** sends the answer as a `PATCH` on the student and then `POST`s the
attempt. **I'm OK now** writes `needsHelp: null, helpSeenAt: null`.

## 8. Checks and scripts

`src/modules/roblox/checks.js` turns a task's `check` into four plain things to look for. All of them must
hold; `hint` (?) is the author's words. A `kind` the panel does not know is skipped, and a task with none
it knows keeps **I've done it**.

```jsonc
[
  { "kind": "line", "name": "PadScript", "parent": "Pad",       // parent ?
    "line": "humanoid.WalkSpeed = <number>",
    "inside": "pad.Touched:Connect(function(hit)",              // ?  and "after", "before"
    "hint": "Type your line above the word `end`." },
  { "kind": "syntax", "name": "PadScript" },
  { "kind": "object", "class": "Part", "name": "Pad", "more": 1 },   // more than 1 of them; class, name ?
  { "kind": "property", "class": "Part", "name": "Pad", "property": "Size", "type": "Vector3",
    "axis": 1,                        // ?  1 to 3: that number only
    "is": [10, 1, 10],                // ?  this value
    "not": [[4, 1, 2]],               // ?  none of these (the starter's own)
    "atLeast": 20, "atMost": 40,      // ?
    "within": 2 }                     // how far off still counts as the same
]
```

- **Nothing is run.** The panel cuts scripts into words and symbols and compares them (`core.luaLines`,
  `core.hasLine`). `src/shared/roblox/luaLines.js` is the same reader for the website's validation; both
  are held to `src/shared/__tests__/robloxLuaLines.cases.json` (the panel's by hand, with
  `tests/roblox/run.mjs`). A `property` is read only when it is on
  the panel's own allow-list.
- **Typos** (`core.typo`) come first, for each script a check names. It is a small reader of Lua's
  grammar; what it does not know, such as types, counts as fine.
- It looks in Workspace and the services a lesson uses, not only the lesson's folder, so a part the child
  made anywhere counts. The new place's own Baseplate does not. None of that is sent.

**Check my work** writes the result at once and the try just after, both sent again if the internet drops:

- `students/{uid}/…`: `checkPassed`; `lastRunStatus`: `"error"` for a typo, else `"success"`;
  `lastRunAt`; `lastRunError`: the typo's words or `null`; `studentHint` (`null` on a pass); and on a
  pass `panelSteps/{taskId}/ticks` and `doneAt`;
- `attemptLog/{uid}/{taskId}/{key}`: `{ submission: "Checked in Roblox Studio", passed, suggestion?,
  error?, attemptNumber, retries, loggedAt, passedAt? }`. Never the script: the log outlives the class.
  Pressing again with nothing changed adds to `retries`.

**Scripts** (`core.files`): only `Script`, `LocalScript` and `ModuleScript` inside the folder
`studio.folder` names, and only while the class is on a Roblox task. A key is the path in the folder
(`Pad › PadScript`) as `encodeFileKey` writes it, with `/ # $ [ ]` as `-`. At most 12 scripts, 20,000
characters each and 60,000 in all; the rest is cut, and says so. They are cleared when the class leaves
the task, and kept in no roster, report or export.

## 9. Pointing at a line

The tutor clicks a line of a script in their window on the child. Nothing goes to any other child.

```jsonc
"teacherPointer": {             // the tutor's page; null on Stop pointing
  "id": "mjuolvk0",             // new for every click, so the same line can be pointed at again
  "file": "Pad › PadScript",    // the script's name, as in section 8 but not as a key
  "line": 5,                    // from 1, as the tutor saw it
  "text": "    humanoid.Walkspeed = 40",     // "" or spaces for a blank line, and then:
  "above": "…", "gap": 1,       // ?  the nearest line with words above it, and how far up
  "taskId": "3", "at": 1767200000000
},
"studentPointer": {             // the panel; null while the card is off the screen and not yet seen
  "to": "mjuolvk0",             // the pointer's id; an answer to any other is ignored
  "state": "shown",             // "shown" | "seen" (Show me) | "done" (Got it) | "changed"
  "line": 5,                    // where the line is now
  "at": 1767200000123           // when that began; "done" keeps the time of "seen"
}
```

- **The card** tops a Roblox task: "Your tutor says: look here", the script and line, its words and **Show
  me**. While it waits, Show me is the one filled button and **Check my work** is an outline. After Show me
  it says "Look at line 5" with **Got it**.
- **Show me** is there only once the panel has found the line. A script renamed or deleted since is not a
  changed line: the card stays, without Show me, until the script is back or the pointer goes.
- **Show me** opens the script with the cursor at the end of the line (`OpenScriptDocumentAsync`, then
  `RequestSetSelectionAsync` with both ends at the cursor: nothing is selected, so a key press cannot
  wipe the line). If Studio refuses, the card says "Open PadScript, line 5" and all else works.
- **Finding the line.** First by its words, spaces at the ends aside, nearest to where it was
  (`core.findLine` and `findPointedLine`, held to `src/shared/__tests__/robloxPointer.cases.json`).
  From then on the panel follows that line as the script changes round it (`core.followLine`), so changing
  one `end` never jumps to another. The tutor's window marks the nearest match to `line`.
- **Changed:** once the child stops typing for 1.5 s (the scripts sent while they type on do not count)
  and the words are gone, or a pointed blank line has words on it, the card says "You
  changed that line" for 6 s and goes. If they had changed it before the card came, only the tutor is told.
- It goes on **Got it**, **Stop pointing**, another line, or the next task (`setTaskId` clears both fields).
  Pause, the sandbox and the menu hide it until they end.
- `line` is sent after the scripts, never per key.

## 10. Play

Studio starts a second copy of the plugin inside Play (and Run). It draws the panel and nothing else: no
sign-in, no network, no writes, no reading of scripts or the place. The editing copy saves what it is
showing to the plugin setting `LaunchPadPlay`, `{ at, view }` (`view` is a JSON string, empty when the
child is not on a task), when it changes and every 15 s. It never leaves the PC.

The copy inside Play shows that task with its steps, hint and pointer card, with no buttons to Help,
Check, Show me or Got it (Stuck? See a hint still opens), and "Press Stop to check your work." With
nothing saved in the last 60 s it says "You're playing. Press Stop to get back to your steps." That the
setting crosses into Play, and that Studio draws the panel there, is a real-Studio check.
