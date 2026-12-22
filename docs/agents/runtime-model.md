# Agent Reference: Runtime Model

Load this when a task touches Firebase, localStorage, routing, session state, identity, or data compatibility.

## Firebase Data Model

**Firestore database:** `london` (`europe-west2`) since 2026-10-27 (Hub P24). The app reads `VITE_FIRESTORE_DATABASE_ID`, the CLI and scripts `FIRESTORE_DATABASE_ID`, and Functions fall back to `london`. The old `(default)` (US, `nam5`) is closed to the app by `firestore.closed.rules` and kept as the rollback; see `docs/architecture/firestore-europe-plan.md`.

Do not deviate from this shape. (The `videoCallLink`, `videoCallBroadcastAt` and `students.{id}.videoCallLinkPushedAt` fields below were added as explicitly user-authorized deviations for the lesson-join/video-call rework and the "Send to all" video-call broadcast — not ad hoc additions.)

The top-level `liveInk/{lessonId}` node (Presentation annotations) was likewise added with explicit user approval; its shape is in "Presentation Annotations" below.

The session-level `classCountdown` node (the teacher's class countdown) was also added with explicit user approval.
The live class poll fields (`polls`, `activePollId`, `students.{id}.pollResponses`) were added with explicit user approval (teacher feedback, 2026-10-01); see the `polls/{pollId}` write rule and "Class poll answers" below.
The teacher-written `shownResponses` node was added for the 2026-10-02 authoring request "Open short answer: teacher shows chosen answers on the presentation window"; see `shownResponses/{responseId}` below.
The side-quest status fields (`students.{id}.sideQuestOpen` and the `sideQuestLog` node) were added with explicit user approval for the 2026-10-09 authoring request "Side-quests for students who finish a code task while the class waits" (see the Student writes below and "Side-quests" in `docs/agents/classroom-behaviours.md`).
The side-quest live work field (`students.{id}.sideQuestCode`) was added with explicit user approval (Ryan, 2026-10-14, reversing the 2026-10-09 "status only" call) for the authoring request "Tutor view of side quests"; written on open, on Run, and per keystroke only while `activeStudentView` matches.
The class roster session fields (`classId`, `classChosenAt`, `rosterMatches`) and the Firestore `classes/{classId}/roster` subcollection (with its `work` and `typing` subcollections) were added with explicit user approval (Ryan, 2026-10-14, "Identity: class roster, matched by the tutor" in `docs/architecture/requests-2026-10-14-plan.md`); see "Class roster" under Classes below.
The Firestore `sharedWork` collection (share links from the tutor's "Export work") was added with explicit user approval (Ryan, 2026-10-14); see "Share Links" below.
The `typingHistory` session node (teacher-write-only last / best / first typing scores per matched student) was added with explicit user approval (Ryan, 2026-10-14, W3-b typing history: "the tutor client … writes a small teacher-write-only RTDB node … Student reads own") for the authoring request "Typing history: speed and accuracy across lessons on the student card"; numbers only.
The cross-lesson carry nodes (`sessions/{lessonId}/carryStatus` and the top-level `carryInbox/{lessonId}`, both teacher-written) were added with explicit user approval (Ryan, 2026-10-14, "a carry inbox the tutor writes to" in `docs/architecture/requests-2026-10-14-plan.md`, package W3-a); see "Cross-lesson carry" under Classes below.
The `exampleOpenLog` node was added with explicit user approval ("example opens", 2026-10-14 build plan, `docs/architecture/requests-2026-10-14-plan.md`) for the authoring request "'See example' button in explainers that opens a worked example in a pop-up"; status only, never code (see the Student writes below).
The session-level `ownerUid` and the session report's `ownerUid` (tutor privacy) and the class record's `tutorIds` were added with explicit user approval (Ryan, 4 Dec 2026, "Yes tutor privacy"); see "Session Reports" and "Classes".
The `students.{id}.healthBeacon` field (the health beacon, deep review R1) was added with explicit user approval (Ryan, 20 Nov 2026, sketch and build OK'd); counts and a sanitised error line only, never code (see the Student writes below).

```json
{
  "sessions": {
    "{lessonId}": {
      "state": "waiting | active | sandbox | ended (a node with no state is leftover stray writes: TeacherView, when the dashboard loads, replaces it with a fresh waiting session, carrying over joiningStudents only)",
      "currentTaskId": 1,
      "createdAt": 1234567890,
      "ownerUid": "uid of the tutor whose session key it is (TeacherView passes useSession an ownerUid only on the signed-in user's own key, sessionKeyOf(lessonId, handle)) | null when an admin opened another tutor's key | absent on sessions made before 4 Dec 2026. A blank owner is claimed by the key's tutor when they open the live session (a transaction on ownerUid that never replaces one); kept on Restart. Copied into the session report (tutor privacy)",
      "teacherPresence": "{ [tabId]: true } | absent (each open tutor tab on a waiting/active session; removed by onDisconnect — useTeacherPresence.js)",
      "teacherLeftAt": "number | absent (server time the last tutor tab dropped, set by onDisconnect). No tutor tab for 2 hours makes the session stale: students treat it as no session, and the Admin Open Sessions panel deletes it (also any open session over 12 hours old without these fields) — src/shared/staleSessions.js",
      "startedAt": "1234567890 | null",
      "currentTaskStartedAt": "1234567890 | null",
      "endedAt": "1234567890 | null",
      "isPaused": false,
      "skipOptionalTasks": "true | absent (the tutor's Skip optional tasks switch: Next on the presentation window and the countdown's Next task jump over priority 'optional' tasks; src/shared/classNavigation.js)",
      "activeStudentView": "{anonymousId} | null",
      "teacherClassPaneCommand": {
        "mode": "highlight | force",
        "panes": ["instructions", "breadboard", "code", "blocks", "stage", "..."],
        "pushedAt": 1234567890
      },
      "teacherClassControlHighlight": {
        "target": "run | stop | green_flag | costumes_tab | sounds_tab | category:<name> | key:<symbol>",
        "taskId": "number | string | null",
        "pushedAt": "server-time ms"
      },
      "sandboxExplainer": "string | null",
      "explainerShowComplete": false,
      "teacherLiveReferenceVisibleToAll": "number | null (\"📌 Keep showing live code to class\" pin: the time it was pinned; legacy true still counts; not cleared by setTaskId; cleared by endSession; pinning or unpinning also clears every per-student false override — see classroom-behaviours.md \"Teacher-Live-Code Reference\")",
      "fullscreenRequestedAt": "1234567890 | null",
      "nudgeAwayPushedAt": "1234567890 | null (class-wide nudge; only students whose window is unfocused react)",
      "videoCallLink": "string | null (http(s) URL only, validated at the write boundary; ephemeral — reset to null on createSession/restartSession/endSession, so the teacher re-enters it each session)",
      "videoCallBroadcastAt": "1234567890 | null (class-wide \"Send to all\" video-call push; reaches name-entry, waiting-room and lesson/sandbox students; reset to null on createSession/endSession)",
      "classCountdown": "{ startedAt, endsAt, durationMs } | null (teacher's class countdown, server-time ms; survives setTaskId; reset to null on createSession/endSession)",
      "classId": "string | null (a stock lesson's class for this session, picked by the tutor in Match students; absent for \"No class\" or not chosen yet; a class fork uses its own fork.classId instead. Reset on createSession)",
      "classChosenAt": "number | null (when the tutor picked a class or \"No class\"; absent until they choose. Reset on createSession)",
      "rosterMatches": {
        "{anonymousId}": { "rosterId": "string (opaque Firestore id of a classes/{classId}/roster entry; never the name)", "matchedAt": 1234567890, "matchedBy": "teacher uid" }
      },
      "typingHistory": {
        "{anonymousId}": {
          "byMode": {
            "{mode: type_text | type_code | falling_words}": {
              "last": { "cpm": 62, "accuracy": "0-1", "date": 1234567890 },
              "best": { "cpm": 75, "accuracy": "0-1", "date": 1234567890 },
              "first": { "cpm": 40, "accuracy": "0-1", "date": 1234567890 },
              "sessions": "number of earlier sessions in this mode"
            }
          },
          "updatedAt": 1234567890
        }
      },
      "carryStatus": {
        "{anonymousId}": {
          "{taskId}": { "status": "found | none | starter", "sourceLessonId": "string (stock lesson id)", "sourceTaskId": "string", "reason": "not_saved | too_large | error | null (why 'none')", "rosterId": "opaque roster id looked up | null", "by": "teacher uid | null", "at": 1234567890 }
        }
      },
      "polls": {
        "{pollId}": { "question": "string (≤200)", "options": ["2-6 strings (≤100 each)"], "status": "open | closed", "showResults": "true (public: live bars on the presentation, students after voting) | false (private)", "createdAt": 1234567890, "closedAt": "number | absent while open" }
      },
      "showIt": "{ studentIds: [up to 3 anonymousIds], taskId: string, startedAt, view?: 'side'|'single', index?: 0-2 } | null (Show it: the builds on the presentation window and student screens; teacher-write; cleared by Stop showing, setTaskId, createSession/endSession; src/shared/showIt.js)",
      "activePollId": "string | null (the poll on students' screens: open, or closed; null after Remove from screens; polls and activePollId reset on createSession/endSession)",
      "shownResponses": {
        "{responseId}": { "taskId": "string", "anonymousId": "string", "text": "string (1-1000, a copy of the answer when shown)", "showName": "boolean", "shownAt": 1234567890, "hiddenAt": "number | absent while on screen" }
      },
      "teacherLive": {
        "active": true,
        "source": "teacher | student",
        "sourceStudentId": "uuid | null",
        "sourceStudentName": "Jamie | null",
        "taskId": 1,
        "lessonType": "python",
        "code": "... (JSON string for Scratch, Filesystem, Desktop and Electronics state)",
        "files": { "index__dot__html": "..." },
        "arcadeDesign": "object | null (Arcade only; sent as explicit null for other types because teacherLive is an update() merge)",
        "turtleResult": "object | null (Turtle only, compacted with compactTurtleResultForSync; explicit null for other types)",
        "variablesPanel": "object | null (the presenter's name-tag panel on a showVariables task, Python / Turtle only, same shape as students/{id}/currentVariables; explicit null otherwise)",
        "stage": "object | null (the presenter's Python Stage drawing, Python only, same shape as students/{id}/currentStageResult, including a grid's written and name; explicit null otherwise)",
        "output": "...",
        "runStatus": "success | error | stopped | submitted | null",
        "checkPassed": true,
        "selection": { "from": 0, "to": 5, "file": "index.html" },
        "activity": { "type": "copy | paste | click | block_drag | block_click | green_flag | stop | sprite_drag", "at": 1234567890, "file": "index.html" },
        "spriteState": "object | null (watched Scratch student's throttled sprite/clone/backdrop snapshot, ~8Hz; its slowMo is the source's Scratch slow-mo state or null, as in currentSpriteState)",
        "cursor": "object | null (watched Scratch student's throttled live pointer position, ~20Hz — see students.{id}.currentCursor shape)",
        "blockDrag": "object | null ({ spriteId, blockId, x, y, at } — watched Scratch student's in-progress block-drag position within a sprite's Blockly workspace, read live off Blockly's own drag tracking and throttled with the cursor, ~20Hz; null once the drag ends)",
        "codeArrangeSlots": "object | null (watched code_arrange student's live tile placements — { slotId: fragmentId, ... }, same shape as students.{id}.currentCodeArrangeSlots; a forced-teacher-live viewer prefers this over deriving the board from code/files)",
        "codeArrangeCursor": "object | null ({ tileId, x, y, at } — watched code_arrange student's in-progress tile-drag position, x/y normalized 0-1 against the task's own board container, throttled ~20Hz like Scratch's cursor; null once the drag ends)",
        "outputCollapsed": "boolean (source's output/preview panel expand-collapse state — Python/Electronics console, HTML iframe preview; mirrored continuously to forced-live viewers via publishOutputCollapsed, a standalone update() merge rather than part of the main payload/dependency-tracked publish effect — see useTeacherLivePublish.js. A forced-live viewer's own toggle is locked/hidden while mirroring: see displayOutputCollapsed in studentLiveDisplay.js)",
        "inspector": "{ on, selector, property } | null (HTML Inspector: the source's inspect mode, chosen element as a selector path, and \"Why this …?\" property. Sent in every payload by the html wire's liveExtras (explicit null on other modules) and written straight to teacherLive/inspector by publishInspector, without bumping updatedAt, so a click doesn't rebuild viewers' preview iframes — see useHtmlInspectorLive.js)",
        "updatedAt": 1234567890
      },
      "sharedWorkspaces": {
        "{shareId}": {
          "sharerId": "{anonymousId}",
          "sharerName": "Jamie",
          "taskId": 3,
          "taskTitle": "Looping over a list",
          "lessonType": "python",
          "sharedBy": "student | teacher",
          "sharedAt": 1234567890
        }
      },
      "sandboxCode": "string | null",
      "sandboxCodePushedAt": 1234567890,
      "sandboxFiles": { "index__dot__html": "..." },
      "sandboxFilesUpdatedAt": 1234567890,
      "sandboxPreviousTaskId": "string | number | null (currentTaskId to restore on exitSandbox, when handleGoLiveSandbox moved it for a composed-lesson module switch)",
      "sandboxEnteredAt": "number | null (teacher's Date.now() when the class entered the teacher sandbox; the id of the open visit in sessionArchive. Set by enterSandbox, cleared by exitSandbox/endSession/createSession)",
      "lessonOverrideTasks": "Task[] | null (answer fields sealed into task._sealed; see Sealed Task Answers)",
      "joiningStudents": {
        "{tempId}": {
          "joinedAt": "number (server timestamp, set by registerJoining)",
          "typedName": "string ≤ 30 (optional; the trimmed name being typed on NameEntry, throttled ≤ 1 write / 750ms; absent when empty)",
          "admit": "{ name: string ≤ 30, at: number (server timestamp) } (optional; teacher/admin-only 'Pull in')"
        }
      },
      "taskStartTimes": {
        "{taskId}": 1234567890
      },
      "taskTimeline": {
        "{pushId}": { "taskId": "number | string (the class's new current task, information tasks included)", "startedAt": 1234567890 }
      },
      "attemptLog": {
        "{anonymousId}": {
          "{taskId}": {
            "{pushId}": {
              "submission": "string | object (code / files / scratch or fs state / quiz answer)",
              "passed": true,
              "suggestion": "string | null",
              "teacherAssisted": "true | null (the teacher edited this student's answer on this task via StudentModal 'Edit answers'; the report shows the pass as teacher assisted)",
              "error": "true | 'NameError' | null (the run produced a real console error: its name when readable, else true. Live badges; see Badge data)",
              "placements": "string | null (code_arrange only: the attempt's tile placements { blankId: tileId } as a JSON string; a retry keeps the first entry's)",
              "source": "'scrub' | 'live' | null ('scrub': the checks a live scrub ran on release, scrub.checkOnRelease; 'live': a typed redraw whose own result passed right after a preview that did not (nothing else is run for it; never a scrub preview itself, whose release checks are 'scrub'), recorded as a Run, request 131, always passed: true; null: a Run. A retry keeps the first entry's, except that a Run of the same code after a live pass sets it to null, as a retry, and a live pass never changes a Run's. A live pass counts as a normal pass and attempt; the report keeps its source on distinctAttempts and the report modal labels it 'while typing, no Run')",
              "attemptNumber": 1,
              "retries": 0,
              "loggedAt": "ServerValue.TIMESTAMP",
              "passedAt": "ServerValue.TIMESTAMP | null",
              "auto": "'leave' | absent (an auto-check made when the teacher moved the class on, not an attempt; see Auto-check on leave)",
              "autoResult": "'passed' | 'failed' | 'not_run' | absent (the auto-check's verdict; such entries always store passed: false and attemptNumber: 0)"
            }
          }
        }
      },
      "overrideLog": {
        "{anonymousId}": {
          "{taskId}": {
            "taskId": 1,
            "overriddenAt": "ServerValue.TIMESTAMP",
            "attemptNumber": 1,
            "previousCheckState": "failed | unattempted",
            "source": "'teacher' (tutor hand pass) | 'class_advance' (teacher moved the class on) | absent (before 2026-10-01)"
          }
        }
      },
      "carryFallbackLog": {
        "{anonymousId}": {
          "{taskId}": {
            "taskId": 3,
            "field": "carryCodeFrom | carryBlocksFrom | carryFsFrom | carryCircuitFrom",
            "requestedSourceTaskId": 2,
            "resolvedSourceTaskId": 1,
            "skippedSourceTaskIds": [2],
            "fallbackAt": "ServerValue.TIMESTAMP",
            "crossLesson": "true only for a cross-lesson carry that used the starter (field carryCodeFromLesson | carryBlocksFromLesson), with reason (none | starter | no_class | missing), sourceLessonId and sourceTaskId instead of the requested/resolved ids"
          }
        }
      },
      "supportRevealLog": {
        "{anonymousId}": {
          "{taskId}": {
            "{stageIndex}": {
              "taskId": 3,
              "stageIndex": 0,
              "stageLabel": "With a variable already created",
              "source": "teacher | student | teacher-auto",
              "attemptNumber": 2,
              "revealedAt": "ServerValue.TIMESTAMP",
              "pinnedAt": "number | true (teacherLivePinned entries only: the pin they log)"
            }
          }
        }
      },
      "draftLog": {
        "{anonymousId}": {
          "{taskId}": {
            "text": "string (the student's last unsubmitted answer draft on that task, ≤1000 chars)",
            "at": "number | null (when the draft was typed, client ms)"
          }
        }
      },
      "sideQuestLog": {
        "{anonymousId}": {
          "{taskId}": {
            "{index 0-2}": {
              "openedAt": "ServerValue.TIMESTAMP (first open; written once)",
              "runs": "number (one per Run, transaction)",
              "errorRuns": "number (runs that hit an error, transaction)",
              "done": "boolean (self-reported ✓ I've done it!, never checked)",
              "doneAt": "ServerValue.TIMESTAMP | null"
            }
          }
        }
      },
      "exampleOpenLog": {
        "{anonymousId}": {
          "{taskId}": {
            "{index 0-9}": {
              "openedAt": "ServerValue.TIMESTAMP (first open of the explainer's example n+1; written once)",
              "lastOpenedAt": "ServerValue.TIMESTAMP (latest open)",
              "opens": "number (one per open, transaction)"
            }
          }
        }
      },
      "badges": {
        "{anonymousId}": {
          "{badgeId}": {
            "status": "awarded | dismissed | revoked",
            "source": "rule | auto | manual",
            "reason": "string | null (captured when decided, so Edit Lesson can't break it)",
            "taskId": "string | number | null",
            "announce": "boolean",
            "bulkId": "string | null (one merged announcement for a bulk award)",
            "decidedAt": "ServerValue.TIMESTAMP",
            "revokedAt": "ServerValue.TIMESTAMP (revoked only)",
            "badge": "{ emoji, title, blurb } (Admin-catalogue badges only: the display snapshot students render, since they can't read Firestore badgeCatalogue)"
          }
        }
      },
      "badgeSettings": { "autoAward": false, "soundsOff": false },
      "studentSignals": {
        "{anonymousId}": {
          "topics": {
            "{task | sandbox | personal}": {
              "{taskId | none}": {
                "{topicId}": { "openedAt": "ServerValue.TIMESTAMP", "source": "student | teacher", "via": "button | link | card | list | related | teacher" }
              }
            }
          },
          "shortcuts": {
            "{shortcutId}": { "firstUsedAt": "ServerValue.TIMESTAMP", "context": "task | sandbox | personal", "taskId": "string | number | null" }
          },
          "autocomplete": { "firstUsedAt": "ServerValue.TIMESTAMP", "context": "task | sandbox | personal", "taskId": "string | number | null" },
          "emojiRun": { "firstRunAt": "ServerValue.TIMESTAMP", "context": "task | sandbox | personal", "taskId": "string | number | null" },
          "firstEdits": {
            "{taskId}": { "elapsedMs": 6200, "at": "ServerValue.TIMESTAMP" }
          },
          "completeShown": {
            "{taskId}": { "at": "ServerValue.TIMESTAMP", "via": "show | preview | teacherReset" }
          },
          "sandbox": {
            "{session | personal}": {
              "timeMs": 0,
              "runs": 0,
              "errorRuns": 0,
              "fixes": 0,
              "runsLog": [{ "at": "ServerValue.TIMESTAMP", "error": "false | true | 'NameError'", "submissionHash": "string | null", "fix": "true (optional)" }]
            }
          }
        }
      },
      "taskRatingLog": {
        "{taskId}": {
          "taskId": 3,
          "rating": "1-5 | null",
          "whatWorkedWell": "string",
          "whatDidntWork": "string",
          "submittedAt": "ServerValue.TIMESTAMP"
        }
      },
      "students": {
        "{anonymousId}": {
          "displayName": "Jamie",
          "joinedAt": "1234567890 (latest name entry: joinSession overwrites it on every join)",
          "firstJoinedAt": "1234567890 (first join this session, client ms; written once by joinSession's transaction, never overwritten)",
          "firstJoinTaskId": "number | string | null (session currentTaskId when firstJoinedAt was written)",
          "rejoins": "[{ at, taskId }] | null (each later name entry (joinSession) or reload-return (recordStudentReturn, only when firstJoinedAt exists); appended by transaction, latest 20 kept — MAX_STUDENT_REJOINS)",
          "online": true,
          "currentCode": "string",
          "currentArcadeDesign": "object | null (watched Arcade student's throttled sprite/map snapshot)",
          "currentTurtleResult": "object | null (Turtle student's compacted drawing result, written on Run via writeStudentTurtleResult)",
          "lastRuns": "{ [encodeFileKey(taskId)]: { code, at: server time } } (the code of the student's latest lesson Run on each task, checked or not, solved or not; written by writeStudentTaskRun on every Run in a live lesson, not the sandbox or presentation. The End Session share link and Export work use it when it is newer than the latest attempt — src/shared/exportWork/collect.js)",
          "currentStageResult": "object | null (Python Stage drawing of the last Run, compactStageForSync: { commands: [{ type: background | rect | circle | line | text | stamp | grid | clear, ... }], count, truncated? } — commands after the last clear()/background(), coordinates rounded to 0.1, capped at 3,000 commands / 40,000 grid cells (newest kept). A grid also stores, for the colour tap, written: one entry per colours entry, the cell value as the student's list holds it (a colour name or hex string, a palette number or a boolean), '=' when it is exactly that colours hex, '?' when cells of that colour were written differently, came from (r, g, b) tuples or are longer than 40 characters; and name: the student's variable name for the list or rows passed to grid(), left out when it could not be told; written via writeStudentStageResult on every Run of a python task (null when it drew nothing); cleared by setTaskId)",
          "currentVariables": "object | null (name-tag panel on a showVariables task, compactVariablesForSync: { taskId, status, at, snapshots: [{ vars: [{ n, v }], scope }], index, peekLine, peekReached, changed, ran, predictions: { name: text } | null, results: { name: bool } | null, typePredictions?: { name: type label }, typeResults?: { name: bool }, countPredictions?: { L<line>: text }, countResults?: { L<line>: bool }, lineCounts?: { L<line>: count } } — the type keys only on a showVariables.predictType task, the count keys on a runCounts / #@count task (with or without the panel; keys are L<starter line> so the database keeps a map) — written via writeStudentVariables after every Run, when a prediction input loses focus or an answer button is picked, and throttled (400 ms) while typing predictions if activeStudentView matches; cleared by setTaskId)",
          "currentSpriteState": "object | null ({ spriteStates, cloneStates, backdropName, selectedSpriteId, slowMo, updatedAt } — watched Scratch student's throttled runtime snapshot, ~8Hz. slowMo: { mode: 'playing' | 'paused' | 'finished', step, speed, glow: [{ spriteId, blockId }] } while a Scratch slow-mo run is going, else null (src/modules/scratch/slowMo/live.js))",
          "currentCursor": "object | null ({ target: 'stage' | 'workspace', spriteId, x, y, at } — watched Scratch student's throttled live pointer position, ~20Hz; stage coords are origin-centred same as sprite x/y, workspace coords are that sprite's Blockly workspace units)",
          "currentBlockDrag": "object | null ({ spriteId, blockId, x, y, at } — the top block of an in-progress drag, live position in that sprite's Blockly workspace units, cleared to null when the drag ends)",
          "currentCodeArrangeSlots": "object | null (code_arrange student's live tile placements, written on every placement whether or not watched — { slotId: fragmentId, ... }, same shape CodeArrangeTask uses locally; updated on every tile move, independent of currentCode/currentFiles which only sync once the arrangement is fully assembled)",
          "currentFiles": { "index__dot__html": "..." },
          "currentOutput": "string",
          "currentInputPrompt": "string | null (watched Python student's pending input() prompt text, if any — the only sync of that state; OutputPanel's own inputPrompt is otherwise local-only runtime state)",
          "currentInput": "string (watched Python student's not-yet-submitted input() text, per keystroke; cleared to '' on submit or when the prompt clears)",
          "currentAnswer": "b",
          "currentDraft": "{ taskId, text, at } | null (unsubmitted answer draft: open/checked short answer text, or typed fill-in-the-gaps joined as 'print · ___'; written by useActivityState onDraft in a live lesson only — after ~1.5s with no typing, and throttled ~250ms only while activeStudentView is this student (flushed when watching starts); never per keystroke otherwise. Cleared (null) on submit, on reset, when emptied, and by setTaskId. Never an attempt. src/shared/answerDrafts.js)",
          "currentActiveFile": "index.html",
          "currentSelection": { "from": 0, "to": 5, "file": "index.html" },
          "currentActivity": { "type": "copy | paste | click | block_drag | block_click | green_flag | stop | sprite_drag", "at": 1234567890, "file": "index.html" },
          "lastRunStatus": "success | error | submitted | null ('error' only for a run that crashed; a finished run that fails its check is 'success' with checkPassed false)",
          "lastRunError": "string | null (error line of the latest crashed run, from writeStudentRun's errorText; drives the teacher card's Error chip)",
          "studentHint": "object | null ({ text, source: 'check' | 'override', failStreak, taskId, at } — the hint on the student's check-feedback banner, mirrored for the teacher by useStudentCodeState; live lesson phase only; null on a pass; see src/app/studentHints.js)",
          "hintOffer": "object | null ({ kind: 'targeted' | 'support', stageIndex, label, taskId, at } — a 'Want a hint?' reference offered to the student but not opened; null once opened or passed)",
          "checkPassed": true,
          "lastRunAt": 1234567890,
          "remoteResetAction": "starter | complete | stage_0 | stage_1 | ... | reveal_stage_N | reveal_live (one-off \"Reveal live code to all\" for the current task)",
          "remoteResetPushedAt": 1234567890,
          "teacherAnswerEdit": "object | null ({ answer: string | null, codeArrangeSlots: object | null, passed: boolean | null, taskId, at } — teacher's edit of a Match/Fill in the Gaps answer or Code Arrange tiles, applied by the student's tab when `at` changes; the student clears it when they supersede it with their own change)",
          "remoteRunPushedAt": "number | null (teacher pressed Run for this student in StudentModal; the student's tab runs its current code and clears this back to null)",
          "remoteRunTaskId": "number | string | null (task the Run was requested for; a request for another task is cleared without running)",
          "teacherAssistedTaskId": "number | string | null (task the teacher last edited this student's answer on; drives the teacher-only Assisted badge)",
          "needsHelp": "true | null",
          "inPersonalSandbox": "true | null",
          "sideQuestOpen": "0-2 | null (the side-quest open on the student's screen; student-written on open/close, cleared by setTaskId)",
          "sideQuestCode": "object | null ({ taskId, index: 0-2, openedAt, updatedAt, code? (python/turtle), files? (encoded keys, html), output?, turtleResult?, runStatus?, lastRunAt?, errorStreak? } — the open side-quest's work for the tutor's StudentModal and the side-quest panel's 'probably stuck'. Student-written: a fresh record on open (writeSideQuestOpen), merged on every Run and when the run ends (writeSideQuestCode), and per keystroke/output change only while activeStudentView is this student; cleared on close and by setTaskId)",
          "videoCallLinkPushedAt": "number | null (stamped by sendVideoCallLink to pop VideoCallPrompt for this one student mid-lesson; independent of the session-level videoCallLink above)",
          "checkOverridePassed": "boolean | null",
          "checkOverrideHint": "string | null",
          "checkOverridePushedAt": "number | null",
          "currentTopicId": "topicId | null",
          "watchingLive": "'look' | 'try' | null (student-written via writeStudentInteraction when they press 👀 Look / ▶ Try it / Back on a \"Show to class (keep coding)\" broadcast, and null when it ends; never per keystroke. Read by the teacher's roster: src/app/studentActivity.js)",
          "sentToTopicId": "topicId | null",
          "sentToTopicPushedAt": "number | null",
          "teacherMessage": "string | null",
          "teacherMessagePushedAt": "number | null",
          "nudgePushedAt": "number | null (teacher nudge for this student — see useNudgeAlert)",
          "thumbsUpPushedAt": "number | null (teacher 👍 \"on the right track\" — stamped by sendThumbsUp; transient toast via useThumbsUp, not a badge, not in reports; cleared by setTaskId)",
          "teacherLiveReferenceVisible": "number | false | null (\"📌 Keep showing live code\" for this student: a pin time (legacy true still counts) keeps it on; false hides the class pin for this student only; null follows teacherLiveReferenceVisibleToAll. Not cleared by setTaskId)",
          "autoRevealStage": "'first' | 'support' | 'solution' | null (teacher's \"Show on every task\" reference for this student — see below)",
          "pasteLog": {
            "{taskId}": { "count": 2, "chars": 180, "lastAt": 1234567890, "firstAt": "ServerValue.TIMESTAMP (first large paste on the task, set once)" }
          },
          "typingLog": {
            "{taskId}": { "charsTyped": 148, "activeTypingMs": 151000, "corrections": 23, "longestPauseMs": 48000, "autocompleteAccepts": 2, "copyDistance": "number (copyCode tasks only, from the first Run)" }
          },
          "inspectorLog": {
            "{taskId}": { "opens": 1, "selects": 4, "lastAt": 1234567890 }
          },
          "slowMoLog": {
            "{taskId}": { "runs": 1, "steps": 12, "lastAt": 1234567890 }
          },
          "courseLog": {
            "{taskId}": { "runs": 3, "goalRuns": 1, "crashes": 2, "pickups": 1, "lastGoalReached": true, "lastAt": 1234567890 }
          },
          "predictionLog": {
            "{taskId}": {
              "{pushId}": { "at": "ServerValue.TIMESTAMP", "allCorrect": true, "entries": { "{variableName}": { "value": "what the student typed or picked (≤ 200 chars)", "correct": true } }, "types": "{ variableName: { value: type label, correct } } (optional, predictType)", "counts": "{ L<line>: { value, ran: count, correct } } (optional, runCounts: predict)" }
            }
          },
          "tileMissLog": {
            "{taskId}": {
              "{pushId}": { "slotId": "blank id", "tileId": "tile id", "at": "ServerValue.TIMESTAMP (code_arrange tile feedback: a known-wrong tile dropped into a blank; not an attempt; at most 100 per task)" }
            }
          },
          "tileHighlightLog": {
            "{taskId}": {
              "{pushId}": { "targetId": "blank / pair id", "tileId": "tile id | null", "note": "string | null", "at": "ServerValue.TIMESTAMP (teacher-written with each tutor tile highlight; at most 50 per task; for the report)" }
            }
          },
          "pollResponses": {
            "{pollId}": { "choice": "option index 0-5", "answeredAt": 1234567890 }
          },
          "windowFocused": "boolean | null",
          "health": "'ok' | 'python_stuck' | 'screen_error' | null (the student's screen health for the tutor, deep review R3: written once on a change by writeStudentHealth; see src/shared/studentHealth.js)",
          "healthBeacon": "{ appVersion, pythonStatus ('idle' | 'loading' | 'ready' | 'error' | 'stuck'), pythonLoadMs?, errorCount, lastError? (first line, quoted text and links taken out, max 120 chars), lastErrorAt?, connectionDrops, lastDropAt?, updatedAt } | absent (the health beacon, deep review R1, OK'd by Ryan 20 Nov 2026: written by the student's own screen once on joining, then only on a change and at most every 30 s; see src/shared/healthBeacon.js)",
          "lastActivityAt": "number | null",
          "isFullscreen": "boolean | null",
          "visiblePanes": "string[] | null (what the student can currently see, e.g. ['instructions','blocks','stage'] — see LessonTaskContent.jsx's visiblePanes comment and PaneFocusDropdown.jsx for the pane-id vocabulary; rendered on StudentCard as '👀 Info + Blocks + Stage')",
          "teacherEditRequestedAt": "number | null",
          "teacherEditAcceptedAt": "number | null",
          "teacherLiveCode": "string | null",
          "teacherLiveFiles": "object | null (HTML: encodeFileKey'd files the teacher is typing)",
          "teacherLiveActiveFile": "string | null",
          "teacherLiveWorkspace": "object | null",
          "teacherLiveArcadeDesign": "object | null",
          "teacherEditApplyCode": "string | null",
          "teacherEditApplyFiles": "object | null",
          "teacherEditApplyArcadeDesign": "object | null",
          "teacherEditAppliedAt": "number | null",
          "teacherStageRequestedAt": "number | null",
          "teacherStagePendingAction": "string | null",
          "teacherStageAcceptedAt": "number | null",
          "teacherHighlights": {
            "{highlightId}": {
              "file": "index__dot__html (encodeFileKey'd; empty string for Python)",
              "from": 12,
              "to": 34,
              "emoji": "✅ | ❌ | ❓ | 💡 | ⭐ (📌 for a pin)",
              "note": "string | null (a pin's words, at most 80 characters)",
              "kind": "'pin' (a pin: from === to) | absent (a highlight)",
              "createdAt": 1234567890
            }
          },
          "teacherTileHighlights": {
            "{highlightId}": {
              "taskId": "string (the session's currentTaskId when made)",
              "targetId": "string (code_arrange slot id / Match prompt pair id / Fill in the Gaps blank id)",
              "tileId": "string | null (the tile in that blank when made; null = an empty blank)",
              "note": "string | null (at most 120 characters)",
              "createdAt": 1234567890
            }
          },
          "shareRequestedAt": "number | null (student is offering this workspace to the class; drives the 'Sharing' badge on StudentCard)",
          "shareRequestTaskId": "number | string | null",
          "shareRequestOrigin": "student | teacher | null",
          "shareSnapshotRequestedAt": "number | null (teacher asking this device for a fresh snapshot — see Workspace Sharing below)",
          "teacherPaneCommand": {
            "mode": "highlight | force",
            "panes": ["instructions", "breadboard", "code", "blocks", "stage", "..."],
            "pushedAt": 1234567890
          },
          "teacherControlHighlight": {
            "target": "run | stop | green_flag | costumes_tab | sounds_tab | category:<name> | key:<symbol>",
            "taskId": "number | string | null",
            "pushedAt": "server-time ms"
          }
        }
      }
    }
  }
}
```

Firebase keys cannot contain dots. Store `index.html` as `index__dot__html`. Always use `encodeFileKey` and `decodeFileKey` when reading or writing Firebase file maps. App state and localStorage use real filenames.

## Write Rules

**Per-tutor ownership (#337, slice 2).** A teacher's write grant on the live-class nodes (`sessions/$key`, `liveInk`, `carryInbox`, `peerHelp*`, `sessionArchive`, `sharedWorkspacePayloads`, and the tutor-only reads under them) applies only to their own session key: `lessonId~handle` where `handle` is their `handle` custom claim, or the plain lesson id for a teacher whose handle is `ryan` (Ryan, `LEGACY_HANDLE` in `src/shared/sessionKey.js`, so his old links and `?t=ryan` open the same class). Since tutor privacy (Ryan, 4 Dec 2026) a teacher with no handle claim gets no key at all, in every section that repeats the check: `LessonRoute` shows them "no link name yet" (with Sign out; signing back in reads the new handle claim) instead of the tutor dashboard, Admin > Accounts needs a link name to create a tutor, and the account functions refuse to make a tutor without one or clear a tutor's. Admins can write any key. Students are unchanged (their own nodes only). Tested in `tests/rules/perTutor.rules.test.js` (CI's `rules` job; needs Java). **Deploying the rules is required** (`firebase deploy --only database`) and it is safe in any order with the Admin handle fields: Ryan with the handle `ryan` (and any admin) keeps writing the plain lesson key exactly as before; a tutor with no handle claim loses it when the tutor privacy rules are deployed.

### Tutor privacy rules deploy: pre-deploy checklist

The tutor privacy change (`feature/tutor-privacy`) can lock a tutor out mid-term in two places: the new rules, and the new site itself, which blocks a tutor with no link name or no class as soon as it is merged, before any rules deploy. So accounts and classes are put right **before the merge to `main`**. The merge, the functions deploy and the rules deploy are each Ryan's call, asked separately; nothing here does any of them.

1. **Get the check running from the branch** (it uses only the admin SDK, so nothing needs to be merged or deployed). In the branch's worktree run `npm ci --prefix cli`, and set `GOOGLE_APPLICATION_CREDENTIALS` to the full path of the service account key the CLI uses (never copy `cli/.env` or the key into the worktree).
2. **Run the check as a dry run.** `node scripts/privacy-precheck.mjs` (reads Auth users, `users`, `classes` and their rosters, from the database `firebase.json` names for `firestore.rules`). It writes nothing unless given `--apply --confirm <project id>`. It lists:
   - **Tutors with no handle claim.** After the deploy they cannot run any live class (the database rules drop the `handle == null` branch). Give each a link name in Admin > Accounts before merging; they sign out and back in to pick it up. Admins with no handle are listed for information only: the admin branch still lets them in.
   - **Accounts whose `users/{uid}` handle differs from the claim.** Set the link name again in Admin > Accounts so both match.
   - **Classes with no `tutorIds`.** After the deploy only admins can use their rosters. Each class shows the suggested tutors (tutor accounts that added students to its roster). `main` has no Tutors control in Admin > Classes until this branch is merged, so before the merge, once Ryan has OK'd it, let `node scripts/privacy-precheck.mjs --apply --confirm <project id>` write the suggestions (only `tutorIds` and `updatedAt`, only on live classes still without `tutorIds`, never removing anyone, never touching accounts). A class with no suggestion, or a wrong one, is set by hand: in the Firebase console, Firestore database `london`, `classes/{classId}`, an array field `tutorIds` of tutor uids (from Authentication); saving a class on `main` keeps it. Archived classes are listed but left alone.
3. **Run it again** until it ends `Verdict: SAFE` (it exits 0 only then). `NOT SAFE`: a tutor has no usable link name, a live class has no `tutorIds` (for an admin-only class, an empty `tutorIds` array is fine), or something could not be read. `CHECK`: a tutor added students to a class that is not given to them; give it to them, or confirm that is meant. It cannot tell whether each class lists every tutor who teaches it, so check that by eye.
4. **Then merge to `main`** and let Pages deploy it; tutors reload open tabs (see "Deploy order" under Session Reports). Not during a class or in the 15 minutes before one.
5. **Deploy the Cloud Functions** (its own OK): account changes then refuse a tutor without a link name.
6. **Then deploy the Firestore and database rules** (its own OK; the gate checks it). Reports saved before 4 Dec 2026 have no `ownerUid` and stay admin only, by design; a live session made before the deploy gets its owner when its tutor next opens it.

Teacher writes:

- `state`, `currentTaskId`, `startedAt`, `currentTaskStartedAt`, `endedAt`, `isPaused`, `skipOptionalTasks` (`setSkipOptionalTasks`: `true` or removed; read by the teacher task list and the presentation window)
- `taskStartTimes/{taskId}` — stamped by `startSession` (for the initial task) and `setTaskId` (for the newly-entered task); overwritten if the teacher revisits a task. Used by `buildSessionReport` to compute time-on-task.
- `draftLog/{anonymousId}/{taskId}` — `{ text, at }`, written by `setTaskId` in the same update that clears every `students/{id}/currentDraft`: the draft of each student who had one and has no real attempt (auto-check-on-leave entries don't count) on that task (`draftLogUpdates` in `src/shared/answerDrafts.js`). Teacher-only (the `$lessonId` write rule; no rule of its own). `buildSessionReport` reads it, plus the live `currentDraft` for the task the session ends on, as the student task's `lastDraft`. Reset by `createSession` and `endSession`.
- `taskTimeline/{pushId}` — `{ taskId, startedAt }`, appended in the same update as each current-task change once the session has started (`startSession` for the first task, `setTaskId`, and `exitSandbox` when it restores a different task), information tasks included. A change to the task already last on the timeline adds nothing; Go Live's silent jump onto a composed lesson's sandbox-module task (`setTaskId(id, { recordTimeline: false })`) is left off. Never overwritten; reset by `createSession`, wiped with the session data at `endSession` after `buildSessionReport` has read it into the report's `taskTimeline`.
- `taskRatingLog/{taskId}` (`setTaskRating`) — the teacher's own live rating of a task (1-5 stars plus "what worked well"/"what didn't work" notes), entered via `TaskRatingPanel.jsx` (the "⭐ Rate" popover in the top row's Class tools) while that task is showing, not just at end-of-session. Last write wins per task; saving with every field blank removes the entry instead of leaving an empty stub. Not cleared by `setTaskId` (so it survives the teacher moving on and back), but is nulled by `createSession`/`endSession` like `overrideLog`/`supportRevealLog` — `buildSessionReport` reads it (see "Session Reports" below) before `endSession` clears it.
- `activeStudentView`, `teacherLive` (a student broadcast may carry `mode: 'panel'`, "Show to class (keep coding)", which classmates choose to watch instead of being locked onto; see `docs/agents/classroom-behaviours.md`)
- `peerHelpOffers/{requestId}` (`{ taskId, lessonType, offeredAt }`; a helper adds `claimedAt` and either student in the pairing `endedAt`), `peerHelpSettings` (`{ notesEnabled, pausedAt }`), `peerHelperOff/{anonymousId}` — peer help; see "Peer Help" below
- `teacherClassPaneCommand` (`pushClassPaneCommand`/`clearClassPaneCommand`) — whole-class "highlight this tab/panel" or "force-switch to this tab/panel" broadcast (e.g. Electronics' Breadboard/MicroPython tabs, Scratch's Blocks/Stage tabs, or the Instructions/explainer pane on any lesson type); every connected student evaluates this same node. See the per-student `teacherPaneCommand` bullet below for semantics and the `docs/agents/classroom-behaviours.md` section for student-side behaviour. Cleared by `setTaskId`
- `videoCallLink` (written by `updateVideoCallLink`, validated as http(s)-only — throws on any other scheme or malformed URL; settable any time during a session via the "📹 Video Call" popover in Class tools (`VideoCallControl.jsx`); reset to `null` on `createSession`/`restartSession`/`endSession`) — shown to students in `WaitingRoom.jsx` whenever set
- `videoCallBroadcastAt` (stamped by `broadcastVideoCallLink` from the "📹 Send to all" button in the video call popover (`VideoCallControl.jsx`), only offered while a `videoCallLink` is set and the session hasn't ended; reset to `null` on `createSession`/`endSession`) — a class-wide video-call push. Every student screen that can show the prompt reacts: name entry (those students have no student record yet, so this is the only push that reaches them), the waiting room, and the lesson/sandbox page. See "Video call prompt" in `docs/agents/classroom-behaviours.md`
- `showIt` — Show it (class ⋯ menu > 📺 Show it): `startShowIt(ids, view?)` writes `{ studentIds (max 3), taskId, startedAt }` (plus `view`/`index` when given), `setShowItView(view, index)` updates the tutor's view choice (`'side'` or `'single'` and which build, 0-2), `stopShowIt` clears it; shape validated in `database.rules.json` (teacher-write via `$lessonId`, rules test 'Show it'). Only ids and the task are stored; tiles read the students' own records, and no name is rendered. Cleared by `setTaskId`, `createSession`, `endSession`
- `students/{id}/showItOptOut` — Show it "not today" (#302, Ryan 2026-10-27): `true` or absent, set by the student's 🙈 Not today button (`setShowItOptOut`), session-scoped. `getShowItBuilds` drops an opted-out build, `startShowIt` never stores one, the tutor's Show it button is disabled while a picked student has opted out, and the tutor's card shows a 🙈 chip. Rules: `true` only.
- `polls/{pollId}`, `activePollId` — live class polls from the "📊 Poll" popover in the top bar's Class tools (`TeacherPollControl.jsx`): `launchPoll` (closes any poll still open, writes the new one with `status: 'open'`, `showResults: true` — or `false` when the teacher ticked "Keep results private" (`draft.keepPrivate`) — and makes it `activePollId`), `closePoll`, `setPollShowResults`, `dismissPoll` (clears `activePollId`, closing the poll first if open). Shapes are validated in `database.rules.json`; logic in `src/shared/classPolls.js`. Not touched by `setTaskId`; reset on `createSession`/`endSession` (the report is built first)
- `shownResponses/{responseId}` — answers to an open short-answer task with `showResponses: teacher_picks` that the teacher showed on the presentation window from the student cards (`src/shared/shownResponses.js`): `showResponse(taskId, anonymousId, text, showName)` (one entry per student per task, reused if shown again, clearing `hiddenAt`), `hideResponse` (sets `hiddenAt`; the entry stays for the report), `setShownResponseName`. Teacher-only writes, validated in `database.rules.json`. Read by the presentation window (`ShortAnswerQuiz` via `PollTaskClassContext`) and by `buildSessionReport` into the task summary's `shownResponses`. Not touched by `setTaskId`; reset on `createSession`/`endSession` (the report is built first)
- `sandboxCode`, `sandboxCodePushedAt`, `sandboxFiles`, `sandboxFilesUpdatedAt`
- `sandboxPreviousTaskId` (written by `enterSandbox`, consumed and cleared by `exitSandbox` — see `docs/agents/classroom-behaviours.md`)
- `sandboxExplainer` (pushed via `pushSandboxExplainer`, cleared on `createSession`/`endSession`/entering sandbox) and `explainerShowComplete` (toggled via `setExplainerShowComplete`; reset to `false` on `setTaskId`, `createSession`, `endSession` — see `docs/agents/classroom-behaviours.md` for the student-facing "Complete Code" reveal this gates)
- `lessonOverrideTasks` (session-only task edits from `EditLessonModal`; `pushLessonOverride`/`clearLessonOverride`) — reset to `null` on `createSession`/`endSession`. Task IDs inside it are never renumbered, so they stay valid against `currentTaskId`, carry-through references, and student per-task localStorage keys
- `fullscreenRequestedAt` (stamped by `requestFullscreenForAll`, reset to `null` on `createSession`/`endSession`) — a class-wide "please go fullscreen" broadcast. The Fullscreen API only fires from a direct user gesture, so this cannot force students into fullscreen; each student client (`StudentView`) shows a centred modal prompt with a "Go Fullscreen" button that calls `document.documentElement.requestFullscreen()` from the student's own click when this timestamp changes. Once `phase` becomes `'ended'`, `StudentView` renders `SessionEndedScreen` instead (the prompt naturally disappears) and calls `document.exitFullscreen()` so a student isn't left stuck in fullscreen
- `classCountdown` (`startClassCountdown(durationMs)` / `addClassCountdownTime(extraMs)` / `clearClassCountdown()`, from the "⏱ Countdown" popover in the top bar's Class tools (`ClassCountdownControl.jsx`), offered while the session is `active` or `sandbox`; reset to `null` on `createSession`/`endSession`) — `{ startedAt, endsAt, durationMs }` in **server time** (`Date.now()` + Firebase `.info/serverTimeOffset`, which `useSession` exposes as `serverTimeOffset`), so every screen counts to the same deadline whatever its clock says. Separate from a task's `estimatedMinutes` timer: not touched by `setTaskId`, so it runs across task changes until the teacher stops it. Adding time to one that already hit zero restarts it from now. `database.rules.json` validates the shape (numeric fields, `durationMs > 0`, `endsAt >= startedAt`, no other children). Students and the presentation window show it in the top bar (`ClassCountdownPill`) and a "Time's up" banner at zero (`useClassCountdown` + `TimesUpBanner`); nothing is locked or paused. See "Class Countdown" in `docs/agents/classroom-behaviours.md`
- `classId` / `classChosenAt` (`setSessionClass(lessonId, classId | null)` in `src/shared/roster/rosterService.js`, from the Match students panel; changing class also clears `rosterMatches`; reset on `createSession`) and `rosterMatches/{anonymousId}` (`matchStudent` / `unmatchStudent`, `{ rosterId, matchedAt, matchedBy }`) — the class roster; see "Class roster" under Classes. Teacher/admin write only (inherited); `database.rules.json` validates `classId` as a class slug, `classChosenAt` as a number, and each match's shape (no other fields). Kept off `students/{anonymousId}`, which the student can rewrite
- `typingHistory/{anonymousId}` (`setTypingHistoryNodes` in `rosterService.js`, written by the tutor's `useTypingHistory`; reset on `createSession`) — a matched student's typing history from **earlier** sessions per Keyboard mode: `last` and `first` (the averages of the most recent and the earliest session's finished items), `best` (the best single item: characters a minute, then accuracy) and `sessions`. Rewritten only when the summary changes (once the student's saved typing has loaded after they are matched); set to `null` when they are unmatched or the session has no class. Numbers only, no names or roster ids. Teacher/admin write only (inherited); `database.rules.json` validates the shape (`last` / `best` / `first` each `{ cpm ≥ 0, accuracy 0-1, date }`, mode names `[a-z_]`, no other fields). The student reads their own (the session is publicly readable) for the Keyboard activity's `showHistory` line; the card, StudentModal and session report read it too. See "Typing history" under Class roster
- `carryStatus/{anonymousId}/{taskId}` (cross-lesson carry; `fillCarryInbox` / `applyCarryStarter` in `src/shared/roster/crossLessonCarryService.js`, from `useCarryInboxWriter` and the tutor's "Use the starter") — written once per student and task, never overwritten by the writer; `found` is written only after the payload is in `carryInbox/{lessonId}/{anonymousId}/{taskId}`. Teacher/admin write only (inherited), shape-validated in `database.rules.json`. Reset on `createSession` and `endSession` (after the report is built); the top-level `carryInbox/{lessonId}` is removed then too (and on the teacher's disconnect after ending)
- `nudgeAwayPushedAt` (stamped by `nudgeAwayStudents` from the "🔔 Nudge Away" item in `StudentGrid`'s ⋯ header menu, reset to `null` on `createSession`/`endSession`) — a class-wide nudge. Each student client's `useNudgeAlert` only reacts if its window is unfocused when the new timestamp arrives. The per-student equivalent is `students/{id}/nudgePushedAt` (`nudgeStudent`, from the 🔔 icon on an Away student's row (`StudentListRow`) or the StudentModal header), which always alerts that student. Timestamps already present when a student's session first loads are a baseline and never replay. The alert shows an in-page banner and plays a Web Audio chime; if the window is unfocused it also flashes the tab title and tab icon (the F rocket gains a red dot) until the window regains focus, and shows an OS `Notification` when permission was already granted (students opt in once via `NudgePermissionPrompt`)
- any student's `displayName`
- student node removal
- `joiningStudents/{tempId}/admit` (`admitJoiningStudent(tempId, name)`, `{ name, at: serverTimestamp() }`) — "Pull in" from the Student Grid's joining list (`JoiningStudentsList.jsx`), which shows each marker's `typedName` ("Jamie (typing…)", or "Someone (typing…)" when empty) and opens a small editor prefilled with it. The student's own device does the actual join (see "Name entry" under student writes)

Teacher per-student actions:

- Teacher answer edit (`pushTeacherAnswerEdit`) writes `currentAnswer` or `currentCodeArrangeSlots`, `teacherAnswerEdit`, and `teacherAssistedTaskId` in one update. The student's tab applies the edit through its normal answer path (`useActivityState` for quizzes and activities / Code Arrange slot change) and clears `teacherAnswerEdit` (`clearTeacherAnswerEdit`) the next time the student changes the answer themselves, so a reload never re-applies a superseded edit. Attempts logged on that task afterwards carry `teacherAssisted: true`. `setTaskId` clears both fields.
- Remote Run (`pushRemoteRun`) writes `remoteRunPushedAt` and `remoteRunTaskId`. The student's tab (lesson or sandbox phase, not reviewing an earlier task) clears `remoteRunPushedAt` (`clearRemoteRun`) and, if the task matches, hands it to the module workspace as `cs.remoteRunToken`. `setTaskId` clears both fields.
- Remote reset writes `remoteResetAction` and `remoteResetPushedAt`. For Arcade tasks, the student resets both code and the matching Starter/Stage/Complete visual design.
- Check override writes `checkOverridePassed`, `checkOverrideHint`, and `checkOverridePushedAt`; a manual pass also writes `overrideLog/{anonymousId}/{taskId}` when the student has no real passing attempt. The per-student visible override fields are cleared by `setTaskId`; `overrideLog` is not, so the end-of-session report can read it.
- Whole-class task advance writes `overrideLog/{anonymousId}/{taskId}` for each student who has not passed, unless the task is information, confidence, poll, or an unchecked open short-answer response task. Override records store the task id, server timestamp, total attempt count at the moment of override (auto-check-on-leave entries excluded), `previousCheckState` (`failed` or `unattempted`), and `source` (`class_advance` here, `teacher` for a manual pass). Teacher identity is not stored. A class-advance override on a graded code task does not make the task complete in the session report (quizzes and activities moved past still count as complete); the student's auto-check on leave (below) decides the result when there is one.
- Send to topic writes `sentToTopicId` and `sentToTopicPushedAt`; cleared by `setTaskId`.
- Highlight code (`pushTeacherHighlight`) adds an entry under `teacherHighlights/{highlightId}` (a highlight, or a pin with `kind: 'pin'`); the teacher (or the student — see below) can remove any entry (`removeTeacherHighlight`). All entries cleared by `setTaskId`.
- Highlight a tile (`pushTeacherTileHighlight`, StudentModal's "👀 Highlight tiles" mode on code_arrange slot mode, Match and Fill in the Gaps drag mode) writes, in one update: `teacherTileHighlights/{highlightId}` (`{ taskId, targetId, tileId, note, createdAt }`), null for any older entries on the same blank (`replaceIds`), and a `tileHighlightLog/{taskId}/{pushId}` record (`{ targetId, tileId, note, at }`, at most 50 per task) for the report. A second tap on the blank removes its entries (`removeTeacherTileHighlights`); "Clear all" nulls the whole `teacherTileHighlights` node (`clearTeacherTileHighlights`). `setTaskId` nulls `teacherTileHighlights`; `tileHighlightLog` is not cleared, so `buildSessionReport` reads it. No change to completion, attempts or overrides. See "Tutor Tile Highlights" in `docs/agents/classroom-behaviours.md` and `src/shared/tutorTileHighlights.js`.
- Highlight or force a tab/panel (`pushTeacherPaneCommand`/`clearTeacherPaneCommand`) writes `teacherPaneCommand: { mode, panes, pushedAt }` — `mode: 'highlight'` pulses a glow on the named tab(s)/panel(s) without moving anything; `mode: 'force'` immediately switches the student to them (a one-time jump, not a lock — the student is free to navigate away again right after). `panes` is drawn from `instructions` (every lesson type), plus `breadboard`/`code` for Electronics or `blocks`/`stage` for Scratch — see `PaneFocusDropdown.jsx`. There is no consent step (unlike `teacherStageRequestedAt`/`teacherEditRequestedAt`). Dismissal ("clears when the student looks at it") is tracked client-side in `StudentView`, not by writing back to Firebase — this matters for `teacherClassPaneCommand` above, since it's one shared node and one student looking at it must not clear it for the rest of the class. Cleared by `setTaskId`.
- Highlight a control (`pushTeacherControlHighlight` per student from StudentModal's Tools menu, `pushClassControlHighlight`/`clearClassControlHighlight` for the class from TeacherView's "Highlight Class") writes `teacherControlHighlight` / the session-level `teacherClassControlHighlight`: `{ target, taskId, pushedAt }` (server time). The student's screen pulses that control (`useStudentControlHighlight`, `src/shared/controlHighlight.js`) and ends it on its own when the student uses it or after 20 s; nothing is written back. It ignores a command for a different task and one older than 20 s (a reload or late join). A Python `key:<symbol>` target (request #126) glows one key on the touch key row; the tutor's student card reads the same command for a read-only "glowing: (" label for its 20 s (`glowingKeyOnCard`), with no new field. Not cleared by `setTaskId` (the `taskId` makes it inert on the next task). Both nodes sit under the existing write rules (the student node, the teacher-only `$lessonId` write), so no rules change. See "Control Highlights" in `docs/agents/classroom-behaviours.md`.
- Remote edit (Python/Scratch only): `requestTeacherEdit` sets `teacherEditRequestedAt` and clears `teacherEditAcceptedAt`/`teacherLiveCode`/`teacherEditApplyCode`/`teacherEditAppliedAt`, prompting the student for consent. Once accepted, `pushTeacherLiveCode` streams `teacherLiveCode` as the teacher types; `commitTeacherEdit` writes the final code to `teacherEditApplyCode` + `teacherEditAppliedAt` and directly to the student's `currentCode`; `cancelTeacherEdit` clears the request without committing. All eight `teacherEdit*`/`teacherLiveCode` fields are cleared by `setTaskId`.
- Known limit: `teacherEditApplyCode` carries no target task (a data-model change), so a tutor Edit Blocks that arrives late is applied to whichever Scratch screen the device is on; code and files edits are applied once per `teacherEditAppliedAt`.
- Remote stage push: `requestTeacherStage` sets `teacherStageRequestedAt` and `teacherStagePendingAction` (a reset-action string, same shape as `remoteResetAction`) and clears `teacherStageAcceptedAt`, prompting the student for consent before the stage change is applied; `clearTeacherStage` clears all three fields. Cleared by `setTaskId`.
- Stage reference reveal: `recordSupportStageReveal` writes `supportRevealLog/{anonymousId}/{taskId}/{stageIndex}` with `source: "teacher"`, stage label, attempt count, and server timestamp. This reveals a read-only Python/HTML stage reference to that one student and does not write to their editor.
- Teacher live code (`teacherLiveReference`): `{stageIndex}` may also be `teacherLive` (a one-off "Reveal live code" for that task — the entry is what shows it, so it drops off on the next task; written by the teacher's `recordSupportStageReveal` or by the student applying a `reveal_live` remote-reset action) or `teacherLivePinned` (logged once per "📌 Keep showing" pin, with `pinnedAt`; display-only). The pins themselves are `students/{id}/teacherLiveReferenceVisible` and `teacherLiveReferenceVisibleToAll` (pin time), which `setTaskId` does not clear. See `docs/agents/classroom-behaviours.md` "Teacher-Live-Code Reference".
- "Show on every task" reference: `setAutoRevealStage` writes the student's `autoRevealStage` (`'first'` = first support stage, `'support'` = every support stage, `'solution'` = the complete stage, falling back to every support stage where a task has none; `null` = off). The student's client (`useStudentCodeState`) re-applies it as each task loads in a live lesson, logging each reveal with `source: "teacher-auto"` so the report counts it separately. Session-only: it lives on the student node, which `createSession`/`endSession` clear. Not cleared by `setTaskId`.
- Send video call link: `sendVideoCallLink(anonymousId)` stamps that student's own `videoCallLinkPushedAt`, from the "📹 Send Video Call Link" action in `StudentModal.jsx`'s Message ▾ (in Tools only when there is no Message button) — pops `VideoCallPrompt.jsx` for that one student, in the waiting room or the lesson (any task type). Waiting-room students have a tile once named, so the action is available for them too. The prompt needs the session-level `videoCallLink` to be set (the action is only offered then). The class-wide equivalent is the session's `videoCallBroadcastAt`.

Student writes:

- On run: own `currentCode` / `currentFiles`, `currentOutput`, `lastRunStatus`, `lastRunError`, `checkPassed`, `lastRunAt`. HTML writes `error` when the preview has reported a runtime error, and corrects a run already written as `success` if the error arrives later.
- On a check result in the live lesson phase (not sandbox, personal sandbox, presentation or preview): own `studentHint` / `hintOffer` via `writeStudentHintState`, only when they change. Read by the teacher's card chip, the StudentModal "sees" panel and the common-hints strip; `setTaskId` wipes both along with `lastRunError`.
- On a graded check result (lesson phase only, not sandbox): own `attemptLog/{taskId}/{pushId}` via `logAttempt` — deduplicated client-side, so an unchanged resubmission only bumps `retries` on the existing entry rather than pushing a new one, and no further entries are written once a task has passed — except for ungraded activities a student can re-answer (poll and confidence quizzes, `completion: 'none'`), which log with `changeable: true` so each changed answer is a new entry and the report and the poll-task class split read the latest. The moment an attempt (new or retried-in-place) first becomes `passed`, `passedAt` is stamped alongside it — this is the timestamp `buildSessionReport` uses (together with `taskStartTimes`) to compute time-on-task. `attemptLog` is a sibling of `students`, not nested inside it, so it is untouched by `setTaskId`'s per-task field wipe and is still present in the teacher's in-memory `session` snapshot at the moment `endSession()` runs — that snapshot is what `buildSessionReport` (`src/shared/lessonReport.js`) reads to build the Firestore report described under "Session Reports" below.
- Auto-check on leave (lesson phase of a live session only): when `session.currentTaskId` changes, `useStudentPhase` calls `onBeforeClassAdvance` → `useStudentCodeState.autoCheckOnLeave` before the personal sandbox closes and before `currentTaskId` updates. If the student has not passed the leaving graded task (not information, not a quiz/activity, has a `check` or `tests`), their current work — the work slot, or the task's saved work when in the personal sandbox — is graded without running (`evaluateTaskWithoutRun` in `src/modules/checks.js`, or the module's `checking.evaluateWithoutRun` for Scratch) and logged with `logAttempt(..., { auto: 'leave', autoResult })`: a separate `attemptLog` push with `passed: false`, never de-duplicated or retried and never touching the de-dupe cache. Nothing else is written (no `writeStudentRun`, no feedback). Every attemptLog reader that counts attempts (report, badge timeline, `buildOverrideRecord`, `recordSupportStageReveal`) skips these entries (`isAutoAttempt`, `src/shared/autoCheck.js`). Not in solo, presentation or preview. See `docs/authoring/session-reports.md` "Auto-check on leave".
- When watched, Python: `currentCode` per keystroke, `currentOutput` during run (leading + trailing 200ms throttle via `createThrottledMirrorWriter` in `src/app/throttledMirrorWriter.js`, so the tail of a burst is never dropped), `currentSelection`, `currentActivity`, and while an `input()` prompt is pending, `currentInputPrompt`/`currentInput` per keystroke of the not-yet-submitted answer (`writeStudentInputState`) — cleared on submit or when the prompt otherwise clears. "Watched" is re-checked on every mirror write during a run (not captured at run start), so opening `StudentModal` mid-run starts the stream and closing it stops it. Run start clears `currentOutput`/`currentInputPrompt` in one update; a prompt appearing and an `input()` submit each write the prompt state and the full output (including the echoed answer) in one `writeStudentInputState(..., { output })` update. The watch-start effect also publishes any already-pending prompt and typed value.
- When watched, Arcade design changes are saved locally immediately and publish a throttled `currentArcadeDesign` snapshot. Pixel/map edits never stream unless that student is `activeStudentView`.
- When watched, HTML: `currentFiles` per active-tab keystroke, `currentActiveFile`, `currentSelection`, `currentActivity`.
- `code_arrange` tasks (Python or HTML module), watched or not during a lesson/sandbox: `currentCodeArrangeSlots` on every tile placement/move (a discrete action like a quiz answer, not a keystroke — needed for the teacher's per-card "X/N slots filled" count), independent of the Python/HTML rules above — `currentCode`/`currentFiles` for the task only update once the arrangement is fully assembled (see `CodeArrangeTaskContainer.jsx`).
- When watched, Scratch: `currentCode` (settled block state) on change, `currentActivity` for block drags/clicks/green-flag/stop/sprite-drag notices, a throttled (~120ms) `currentSpriteState` snapshot of sprite/clone/backdrop runtime state so the mirror renders live stage motion instead of authored starting positions, and a throttled (~50ms) `currentCursor` live pointer position covering both the stage and each sprite's block workspace. While a block is actively being dragged, its live in-progress position (not just the settled `currentCode` state on drop) also streams as `currentBlockDrag`, read directly off Blockly's own drag-tracked coordinates — the mirror repositions that block (if it already has it from the last settled sync) via Blockly's `moveTo`, without treating it as a real drag. The broadcast direction (`teacherLive`) mirrors the same fields (`code`, `activity`, `spriteState`, `cursor`, `blockDrag`); the mirror's visible sprite tab follows the source's tab automatically whenever a workspace-target cursor is live, and a cursor with no update for 2s fades out rather than freezing in place.
- Quiz: `currentAnswer` on submit; also written incrementally (debounced ~300ms, watched or not) for match and fill-blank drag as tiles are placed. Typed fill-blank gaps are *continuous* (since 2026-10-09): mirrored to `currentAnswer` only while watched (throttled ~250ms), like code. Text typed into a submit-to-reveal box (short answer, typed gaps) is mirrored as `currentDraft` (see the student fields above): idle-debounced ~1.5s watched or not, throttled ~250ms while watched; cleared on submit. Quizzes run through `useActivityState.js` like the hosted activities below, keeping their legacy `currentAnswer` strings (option id, `{"p1":"p2"}` map, typed text, `"1"`..`"10"`); the answer is flushed once when the teacher starts watching (if the student has answered). In the session sandbox, answers and runs are mirrored but no attempt is logged.
- Hosted activities (`taskType: 'activity'`, `useActivityState.js`): the serialised activity state (JSON, `activity.serialize`) on `currentAnswer`. *Discrete* changes (a bit toggled, an item finished) write debounced (~300ms) whether or not the teacher watches, like quiz answers; *continuous* changes (keystrokes, typing a number) write throttled (~250ms) only while `activeStudentView` is this student, and the latest state is flushed once when the teacher starts watching. The Keyboard activity's state also carries `keysOn` (focus on the practice area, a discrete change: the tutor tile's "Clicked in" label) and, in falling_words, `screen` (what is on the student's screen, a continuous change, so only while watched: the tutor's live copy; null once the round ends). Submit writes `writeStudentRun({ answer, status: 'submitted', checkPassed })` and `logAttempt`. `remoteResetAction` `starter` / `complete` load the activity's initial / solution state; `teacherAnswerEdit.answer` is the serialised state. See `docs/architecture/activities.md`.
- Quiz attempts are reportable even when the task has no explicit `check`. The attempt log stores structured submissions for fill-blank and match, numeric ratings for confidence, and text for open short-answer. Confidence and open short-answer use the internal passed flag only as a UI completion signal; reports translate them to `finalResult: not_applicable` and `passed: null`.
- Carry-through walk-back: when a live lesson task carries from a skipped source and resolves to an earlier saved source in the authored carry chain, the student writes own `carryFallbackLog/{taskId}` with the carry field, requested source, resolved source, skipped source ids, and server timestamp. Empty saved state is not skipped.
- Personal sandbox: own `inPersonalSandbox` set to `true` on entry and `null` on exit.
- Side-quests (live lesson phase only; never solo, preview or the presentation window): own `sideQuestOpen` (the index, or `null`) on opening and closing one (`writeSideQuestOpen`), and own `sideQuestLog/{taskId}/{index}`: `openedAt` the first time (`recordSideQuestOpened`), `runs` / `errorRuns` by transaction once per Run / per errored run (`recordSideQuestRun`), `done` + `doneAt` when the student taps ✓ (`setSideQuestDone`). Own `sideQuestCode` (the open side-quest's work for the tutor): a fresh `{ taskId, index, openedAt }` on open and `null` on close (`writeSideQuestOpen`), merged by `writeSideQuestCode` on every Run (code or files, `lastRunAt`) and when the run ends (output, Turtle drawing, `runStatus`, `errorStreak`), and per keystroke or output change only while `activeStudentView` is this student (`useSideQuestLiveSync`). `setTaskId` nulls every `sideQuestOpen` and `sideQuestCode`; `sideQuestLog` survives it (a sibling of `students`, like `attemptLog`), `createSession` clears it, and `buildSessionReport` reads it. See "Side-quests" in `docs/agents/classroom-behaviours.md`.
- Solo study log: not recorded (Ryan, 2026-10-23, handoff #130). No client writes `soloLog` and `database.rules.json` has no rule for it; `readSoloLog` (`src/app/soloLogService.js`) returns an empty log, so the Admin portal's Solo & side-quests tab and `lessons solo-log` show no solo students.
- "See example" opens (live lesson phase only, task context; never solo, the sandbox, a Builder preview or the presentation window): own `exampleOpenLog/{taskId}/{index}` when the student opens a ` ```example ` fence's dialog in the task explainer (`recordExampleOpen`, reached through `BadgeSignalsContext.reportExampleOpen` from `useStudentBadgeSignals`): `openedAt` the first time, `lastOpenedAt` every time, `opens` by transaction. `index` is the fence's place in the explainer (0-9). Never any code. The tutor's `StudentCard` (🔍) and `StudentModal` ("🔍 Opened example") read it for the current task; `setTaskId` leaves it (a sibling of `students`), `createSession` clears it, and `buildSessionReport` reads it (`exampleOpens`, `src/shared/exampleOpens.js`).
- Topic library: own `currentTopicId` when a topic opens; cleared when dialog closes and by `setTaskId`.
- Name entry: own `joiningStudents/{tempId}` during name-entry phase (`{ joinedAt }` via `registerJoining`); removed on joining or leaving. While the student types, `NameEntry` shares the trimmed name as `typedName` (`setJoiningTypedName` via `useStudentPhase`'s `reportTypedName`; leading + trailing throttle, at most one write per 750ms, capped at the input's 30 characters, removed when the box is empty). No typedName write happens once the marker is gone, and the rules reject one that would recreate it.
- Teacher "Pull in" (student side): `useStudentPhase` listens to its own marker (`subscribeJoiningMarker`, a dedicated listener because the phase logic ignores session changes during name entry). When `admit = { name, at }` appears it calls the normal `handleNameSubmit` once with the admitted name, after the same duplicate-name suffixing NameEntry applies (`applyNameSuffix` in `src/app/joiningStudents.js`), so identity creation, `joinSession` and the next phase (waiting room if the session is waiting, lesson/sandbox if live) are exactly a normal submit. It ignores admits stamped before the marker's `joinedAt`, admits without a usable name, and admits arriving while the student's own Join is in flight.
- Dismiss a teacher highlight: removes one `teacherHighlights/{highlightId}` entry on their own node (same `removeTeacherHighlight` call the teacher uses to retract one). Written when they press its "Got it ✓", and when they edit inside the highlighted code (see classroom-behaviours.md, Teacher Code Highlights).
- Clear a tutor tile highlight: removes `teacherTileHighlights/{highlightId}` entries on their own node (`removeTeacherTileHighlights`) when the student changes what a highlighted blank holds on their own board (live lesson only, not the presentation window or Builder preview). See classroom-behaviours.md, Tutor Tile Highlights.
- Screen health (deep review R3, field OK'd by Ryan 10 Nov 2026): own `health` via `useSession.writeStudentHealth` (stable across renders), one write when the value changes, never per keystroke or on a timer. It is never written to a student node missing from the snapshot (never recreating a removed student): the value waits and is written when the node appears. A value counts as sent only once the write succeeds; a write still in flight counts as the known value (so an `'ok'` right after a problem write is sent behind it, not skipped), and a rejected write is tried again by itself up to 3 times, 2 s apart (or on the next call), unless a newer value went out meanwhile; and is forgotten once the snapshot shows it or the node goes, so a rejoined node is written again. `useStudentCodeState` derives the one value from every source: `'screen_error'` while any student-side `RenderErrorBoundary` (code pane, task content: `setScreenError(name, active)`) shows its fallback, else `'python_stuck'` while Python is really stuck (`src/modules/python/pythonHealth.js` level `'stuck'`: a worker that dies before "ready", or no "ready" within `PYTHON_STUCK_TIMEOUT_MS` (180 s) in `src/modules/python/pyodide.js`; a load only slow past `PYTHON_READY_TIMEOUT_MS` (90 s, level `'slow'`) shows the student the prompt but is not sent; Pyodide workspaces only; a plain load error is not stuck), else `'ok'`. The `StudentGrid` header counts exactly the rows on screen that show a chip. It is sent when a source changes, when `pythonStuck` changes, and on a phase or student change (so a fresh page clears what an earlier page left), and no source can clear another's problem. A boundary's fallback goes on Try again, on a `resetKey` change (another task) and when it unmounts. `'ok'` is skipped when the node already says `'ok'` or has no `health`, so a healthy student writes nothing. Live lesson and sandbox phases; in any other phase (waiting, solo, lesson complete) only while the student's node exists, so a fresh page clears a stale problem without ever creating a node. Never the presentation window or a preview. The rules allow only the three strings. Read by `StudentCard` / `StudentListRow` chips, the `StudentGrid` header count and the Student View Modal banner (online students only), through `src/shared/studentHealth.js`. Not cleared by `setTaskId`.
- Health beacon (deep review R1, field OK'd by Ryan 20 Nov 2026): own `healthBeacon` via `writeHealthBeacon` in `src/app/hooks/useHealthBeacon.js` (mounted in `StudentView` through `useStudentBeacon`; not in `useSession`). Global `error` and `unhandledrejection` handlers count errors on the screen (the ResizeObserver loop warning is ignored); Python's status and first load time come from `pyodideStatus` / `pythonStuck`; a connection drop is a `.info/connected` true-to-false change after the first connection. One write when the student's node exists in a live lesson or sandbox phase, then only when the summary changes and at most once every 30 s (`HEALTH_BEACON_MIN_INTERVAL_MS`; a trailing write carries the latest). Never per keystroke. Times are in server time. Never the presentation window, a preview or solo, and never written to a node missing from the snapshot. No code is sent; the last error keeps its first line only, with quoted text (and an unterminated quote's tail) and links removed, cut to 120 characters (unquoted words are not checked). `useHealthBeacon` gets `true` / `false` back from the write (false: skipped, no node), and a skipped or failed write is sent again after the throttle window or when the node comes back; the throttle survives a disable/enable and resets only for a new student id. No rules change: the student node's own-uid write rule covers it (no `$other` validate there). The rules do not check its shape, so readers clamp it (`normalizeHealthBeacon`: string caps, `pythonStatus` enum, whole-number counts); a `.validate` block for it is a follow-up that needs Ryan's OK for a rules deploy. Not cleared by `setTaskId`. Read by the tutor's Class health chip (`ClassHealthChip`) and the session report (`screenHealth`).
- Presence: own `windowFocused`, `lastActivityAt`, `isFullscreen`, and `visiblePanes` via `writeStudentPresence`, independent of the `online` onDisconnect key. `isFullscreen` mirrors `document.fullscreenElement` (updated on the browser's `fullscreenchange` event) and drives the "⛶ Fullscreen" badge on `StudentCard` — it reflects actual fullscreen state, not whether `fullscreenRequestedAt` was acted on. `visiblePanes` is written by `LessonTaskContent.jsx` on every change (debounced by identity, not per-keystroke) and reflects the info/explainer pane's open/closed state uniformly across all lesson types, plus each module's own internal panes for Electronics/Python/HTML/Arcade (`modulePanes`) or Scratch's Blocks/Stage split. Information and activity/quiz tasks (outside a sandbox) report `[]`; `setTaskId` nulls `visiblePanes` for every student and the student re-reports on each task change (StudentView's dedupe is keyed per task); `StudentCard` also hides the badge on information and activity tasks (per-task effective lesson, so composed lessons resolve correctly).
- Remote edit/stage consent: `acceptTeacherEdit`/`acceptTeacherStage` set their own `teacherEditAcceptedAt`/`teacherStageAcceptedAt`; `declineTeacherEdit`/`declineTeacherStage` clear the corresponding request fields without accepting.
- Class poll answers: own `pollResponses/{pollId}` (`{ choice, answeredAt }`) via `answerPoll` from the poll card (`ClassPollCard.jsx`), only while that poll's `status` is `open` (the rules refuse a student answer to a closed or missing poll). Overwritten when the student changes their answer. Not cleared by `setTaskId`; read by `buildSessionReport` into the report's `polls`.
- Large pastes: own `pasteLog/{taskId}` via `recordStudentPaste` (`{ count, chars, lastAt, firstAt }`, see `docs/agents/classroom-behaviours.md`). `firstAt` is a server timestamp set on the first large paste only (the badge guards order it against a pass); `lastAt` keeps being overwritten. Not cleared by `setTaskId`; read by `buildSessionReport` into each student task's `pastes` and the task summary's `pasteCount`/`pastedStudentCount`.
- Typing totals: own `typingLog/{taskId}` via `recordStudentTyping` (`{ charsTyped, activeTypingMs, corrections, longestPauseMs, autocompleteAccepts, copyDistance? }`). Counted on the student's device by `useStudentTypingStats` from the shared CodeEditor (keystroke inserts, not pastes or autocomplete; Backspace/Delete presses; 5 s typing bursts) and written as one replaced record per task on Run, on a task change, on leaving the lesson phase and on a hidden tab — never per keystroke, and never once the session has ended or the student was removed. Live lesson python/turtle/html tasks on keyboard devices only (not touch devices, solo, the presentation window, previews or the personal sandbox). Not cleared by `setTaskId`; read by `buildSessionReport` into each code task's `typing` and the task summary's `typingSummary`.
- HTML Inspector use: own `inspectorLog/{taskId}` (`{ opens, selects, lastAt }`, counts via `increment`) written by `useHtmlInspectorLive` (batched, at most one write per 3 s; live lessons only, never the presentation window, Builder preview, solo or a personal sandbox). Counts only, never page content. Not cleared by `setTaskId`; read by `buildSessionReport` into each student task's `inspector` and the task summary's `inspectorUsedCount` (`src/shared/inspectorUse.js`).
- Turtle course runs (task `course`): own `courseLog/{taskId}` (`{ runs, goalRuns, crashes, pickups, lastGoalReached, lastAt }`; `runs` / `goalRuns` / `crashes` via `increment`, the rest the last run) written by `useCourseLog` once per Run (from `runWithRuntime`; live lessons only, never the presentation window, Builder preview, solo, free play or a personal sandbox). Counts only, never code. Not cleared by `setTaskId`; read by `buildSessionReport` into each student task's `course` and the task summary's `courseGoalReachedCount` / `courseCrashedCount` (`src/shared/courseUse.js`). A course run's `currentTurtleResult` / `teacherLive.turtleResult` also carries `course: { type, vehicle, taskId, maps: [outcome + drawing] }` (`compactTurtleResultForSync`).
- Scratch slow-mo use: own `slowMoLog/{taskId}` (`{ runs, steps, lastAt }`, counts via `increment`) written by `useSlowMoLog` (batched, at most one write per 3 s; live lessons only, never the presentation window, Builder preview, solo or a personal sandbox). Counts only, never code. Not cleared by `setTaskId`; read by `buildSessionReport` into each student task's `slowMoUsed` / `slowMoRuns` / `slowMoSteps` and the task summary's `slowMoUsedCount` (`src/shared/slowMoUse.js`).
- Name-tag panel predictions (`showVariables.mode: predict`) and run-count predictions (`runCounts: predict`, 2026-10-16): own `predictionLog/{taskId}/{pushId}` via `recordVariablePredictions` (`{ at, allCorrect, entries: { name: { value, correct } }, types?, counts? }`), one per Run that reveals predictions (`useVariablesPanel`; a Run with the same predictions as the last logged one is skipped), live lesson only (not the presentation window, previews or solo), capped at 30 per task. Not attempts. Not cleared by `setTaskId`; read by `buildSessionReport` into each student task's `predictions` (and `runCountPredictions`) and the task summary's `prediction*` (and `runCount*`) fields. No new database path or rule: both live under the student's own node, which has no field-level rule. The panel itself syncs on `currentVariables` (above) and, in Go Live, on `teacherLive.variablesPanel` (same shape, explicit `null` when cleared; carried by the python / turtle wire's `liveExtras`).
- Code_arrange tile misses: own `tileMissLog/{taskId}/{pushId}` (`{ slotId, tileId, at }`) via `recordStudentTileMiss`, one per drop of a tile into a blank where the task's tile feedback marks it known-wrong (a distractor, or the blank's `wrongTiles`; see `getTileFlag` in `src/shared/codeArrange.js`), live lesson only, capped at 100 per task. Not attempts. Not cleared by `setTaskId`; read by `buildSessionReport` into each student task's `tileMisses` and the task summary's `tileMisses`. Each code_arrange attempt also stores its `placements` (JSON string) on the `attemptLog` entry.
- Live badge signals: own `studentSignals/{anonymousId}` and `attemptLog` entries' `error`. See "Badge data" below.
- Stage reference reveal: after a failed attempt, students can reveal their own Python/HTML Support `codeStages` entries. The same `supportRevealLog` record stores `source: "student"`, stage label, attempt count, and server timestamp. Revealing does not change editor contents.

Firebase Realtime Database security rules are in `database.rules.json`. Sessions are readable by any signed-in user (students sign in anonymously, so nothing changes for them), never signed out (#288, 2026-10-27); listeners attach through `src/shared/onValueWhenSignedIn.js` so they wait for the sign-in. Teachers/admins (email auth with `role` custom claim) can write session-level fields (including `badges` and `badgeSettings`), `overrideLog`, and `supportRevealLog`. Students (anonymous auth) can write only to their own `students/{anonymousId}` node, their own `attemptLog/{anonymousId}` node, their own `carryFallbackLog/{anonymousId}` node, their own `supportRevealLog/{anonymousId}` node, their own `sideQuestLog/{anonymousId}/{taskId}/{0-2}` entries (`openedAt`, `runs`, `errorRuns`, `done`, `doneAt` only; numbers and a boolean), their own `students/{anonymousId}/sideQuestCode` (needs `index` 0-2 and `updatedAt`; `code` and each `files/$file` strings of at most 100,000 characters, `output` at most 20,000, no other fields), their own `exampleOpenLog/{anonymousId}/{taskId}/{0-9}` entries (`openedAt`, `lastOpenedAt`, `opens` ≥ 1 only; numbers), and the listed paths of their own `studentSignals/{anonymousId}` node, where `$anonymousId` must equal `auth.uid`. Any authenticated user can write to `joiningStudents/{tempId}` (name-entry presence markers), but every write must leave `joinedAt` (a number) in place, `typedName` must be a string of at most 30 characters, no other fields are allowed, and only teachers/admins can write `admit` (`{ name: string 1-30, at: number }` and nothing else). Removal (on join or disconnect) is unrestricted. The top-level `sessionArchive/{lessonId}` is teacher/admin read and write only. The top-level `carryInbox/{lessonId}` (cross-lesson carry payloads) is teacher/admin write; teachers/admins read all of it and a student reads only `carryInbox/{lessonId}/{their uid}`; each entry needs `kind` (`code` | `files` | `blocks` | `activity_slot`) and `payload` (a string of at most 1,000,000 characters), with optional `sourceLessonId`, `sourceTaskId`, `savedAt`, `writtenAt` and nothing else. The top-level `liveInk/{lessonId}` (Presentation annotations) is publicly readable and teacher/admin write, with shape validation (see "Presentation Annotations"). The top-level `soloLog/{lessonId}/{anonymousId}` (solo study log) is readable by teachers/admins only, written by the student for their own uid (`startedAt`, `lastAt`, `finishedAt` numbers; `name` a string of at most 30 characters; `tasks/{taskId}` with `attempts` ≥ 0, `passed`, `firstTry`, `firstAt`, `passedAt`; no other fields) and by teachers/admins for clearing a lesson. **Deploying the rules is required** (`firebase deploy --only database`): until then solo writes are denied and the log stays empty (the student's lesson is unaffected).

## Workspace Sharing

Students can offer their workspace to the whole class on tasks authored with `allowSharing: true`. The teacher approves every share before anyone else sees it. Approved shares land in a class-wide gallery and stay there until the teacher removes them.

Two nodes, deliberately split. Do not collapse them into one.

```json
{
  "sessions": {
    "{lessonId}": {
      "sharedWorkspaces": { "{shareId}": { "sharerId": "...", "sharerName": "Jamie", "taskId": 3, "taskTitle": "...", "lessonType": "python", "sharedBy": "student | teacher", "sharedAt": 1234567890 } }
    }
  },
  "sharedWorkspacePayloads": {
    "{lessonId}": {
      "pending":  { "{anonymousId}": { "snapshot" : "..." } },
      "approved": { "{shareId}":     { "snapshot" : "..." } }
    }
  }
}
```

**Why the split.** Every client subscribes to the whole session node (`onValue(ref(db, 'sessions/{lessonId}'))` in `useSession.js`), so anything stored there is pushed to the teacher and all 30 students on every unrelated session write. `sharedWorkspaces` is therefore an index only — a few hundred bytes per entry, enough to render the gallery list, the toast, and the teacher's manage-shares popover. The workspace content lives in the top-level `sharedWorkspacePayloads` node, which nobody subscribes to and which is read one entry at a time with `get()`.

**Why the student writes the snapshot.** `students/{id}/currentCode` and `currentFiles` are only fresh while `activeStudentView` matches that student, and a student pressing Share is almost never the watched one. The teacher therefore cannot build a snapshot. Every snapshot is written by the sharer's own client via `buildShareSnapshot()` (`useStudentCodeState.js`), which reads the source that only exists inside that hook — the generic work slot (the code, Arcade's design, html's files and active file, Scratch's last reported workspace, the filesystem tree or desktop state).

Snapshot shape (file keys encoded with `encodeFileKey` at the write boundary, exactly like `teacherLive`):

```json
{
  "lessonType": "python",
  "taskId": 3,
  "code": "string (module state; filesystem/scratch/electronics serialize into this)",
  "files": { "index__dot__html": "..." },
  "activeFile": "index.html",
  "arcadeDesign": "object | null",
  "output": "string",
  "runStatus": "success | error | null",
  "capturedAt": 1234567890
}
```

A share is frozen. Live-only interaction state (`cursor`, `blockDrag`, `spriteState`, `selection`, `activity`, `codeArrangeSlots`) is deliberately **not** captured — meaningless once frozen, and it would inflate a payload that travels to the whole class. Client-side cap of 512KB (`SHARE_PAYLOAD_MAX_BYTES`); an oversized snapshot is refused before anything is written.

Student writes:

- `requestWorkspaceShare(anonymousId, snapshot, origin)` — writes `pending/{anonymousId}` **first**, then stamps `shareRequestedAt` / `shareRequestTaskId` / `shareRequestOrigin`. Ordering matters: a teacher must never see a request badge for a request whose payload has not landed.
- `cancelWorkspaceShare(anonymousId)` — student withdraws their own pending request.
- Answering a teacher snapshot request: when `shareSnapshotRequestedAt` changes, the student's client silently calls `requestWorkspaceShare(..., 'teacher')` with a fresh snapshot. There is no student prompt or consent step for this (unlike `teacherEditRequestedAt`).

Teacher writes:

- `requestShareSnapshot(anonymousId)` — stamps `shareSnapshotRequestedAt`, asking that device for a current snapshot ("📤 Share this with the class" in `StudentModal`'s Tools menu).
- `readPendingShare(anonymousId)` — one-shot `get()` for the approval preview.
- `approveWorkspaceShare(anonymousId, { student, task })` — copies `pending/{anonymousId}` to `approved/{shareId}` **first**, then writes the `sharedWorkspaces/{shareId}` index entry, then clears the request. A student must never see a gallery row whose payload is missing.
- `declineWorkspaceShare(anonymousId)` — clears the request fields and the pending payload. Silent by design: the student is told nothing, the button simply becomes available again.
- `removeSharedWorkspace(shareId)` / `removeAllSharedWorkspaces()` — deletes index entry and approved payload together.
- `readSharedWorkspace(shareId)` — one-shot `get()` when a student opens a gallery entry.

Lifecycle:

- `setTaskId` clears the four per-student share request fields and removes each `pending/{anonymousId}` payload — pending requests are per-task. It deliberately does **not** touch `sharedWorkspaces` or `approved` payloads, so approved shares survive task changes.
- `createSession` / `restartSession` / `endSession` set `sharedWorkspaces` to `null` and remove the whole `sharedWorkspacePayloads/{lessonId}` subtree.
- `endSession` also registers `onDisconnect().remove()` on `sharedWorkspacePayloads/{lessonId}`. This is separate from the session node's own disconnect cleanup — payloads live outside `sessions`, so without it they outlive the session that owned them.

**Deploying the rules is required.** `sharedWorkspacePayloads` is a new top-level node, so until `firebase deploy --only database` runs, every write to it is denied by default and the first thing a student's Share button does fails. The session-node writes (`sharedWorkspaces`, the per-student `share*` fields) are already covered by the existing `sessions/$lessonId` rules and keep working, which makes a partial deploy look like "only sharing is broken". Payload cleanup in `createSession`/`endSession`/`setTaskId` is deliberately best-effort (`removeSharePayloadsQuietly`) so an undeployed or failing rule cannot break session lifecycle.

Security rules (`database.rules.json`): `sharedWorkspaces` inherits teacher/admin write from `sessions/{lessonId}` and has no student rule, so students cannot write the index. Under `sharedWorkspacePayloads/{lessonId}`, `pending/{anonymousId}` is readable and writable only by that student and teachers/admins, while `approved` is publicly readable and teacher/admin-write. That pending/approved read split is what actually enforces the approval gate — hiding a button on the client is not sufficient.


## Peer Help

A finished student helping a stuck one (`src/shared/peerHelp.js`, `src/app/hooks/usePeerHelp.js`, behaviour in `docs/agents/classroom-behaviours.md` "Peer Help"). Everything that could identify either student, and the stuck student's work, lives **outside** `sessions` (which streams to every client), keyed by a random request id; the class only ever sees an anonymous offer.

```text
sessions/{lessonId}/peerHelpOffers/{requestId}   { taskId, lessonType, offeredAt, claimedAt?, endedAt? }   class-readable, no ids
sessions/{lessonId}/peerHelpSettings             { notesEnabled, pausedAt }                                 teacher only
sessions/{lessonId}/peerHelperOff/{anonymousId}  true                                                       teacher only
peerHelpRequests/{lessonId}/{anonymousId}        { requestId, taskId, at }    the stuck student's opt-in    that student + teacher
peerHelpHelping/{lessonId}/{anonymousId}         requestId                    the helper's current request  that student + teacher
peerHelpPromises/{lessonId}/{anonymousId}        at                           the helper promise            that student + teacher
peerHelp/{lessonId}/{requestId}/
  stuckId      read: teacher, that student          written once by the stuck student
  helperId     read: teacher, that helper           the claim, written once (rules re-check eligibility)
  snapshot     read: teacher, stuck, helper         the stuck student's work (encoded file keys)
  state        { endedAt, endedBy, snapshotRequestedAt, notOkAt, notOkSeenAt }
  inbox/{id}   what the stuck student sees: helper thumbs/hints (no text), teacher-approved edits/notes, the stuck student's response
  review/{id}  edits and notes for the teacher (pending/approved/rejected), and filter-blocked notes
```

- Rules (`database.rules.json`, tested by `tests/rules/peerHelp.rules.test.js` under `npm run test:rules`): a student can read only the parts of a request they belong to; the claim is one write of `helperId` that the rules accept only from a promised, eligible (passed the current task, not switched off, not paused, offer open, not the stuck student) student, and `claimedAt` only from whoever holds `helperId`, so both go in one multi-path update; the helper writes inbox items of kind `mark`/`hint` only, with no text; only the teacher can put text, edits or an approval anywhere the stuck student reads; nothing but the teacher writes after `state/endedAt`.
- `createSession` and `endSession` remove `peerHelp`, `peerHelpRequests`, `peerHelpHelping` and `peerHelpPromises` for the lesson (`clearPeerHelpData`), and `endSession` nulls the three session fields. `handleEndSession` reads `peerHelp/{lessonId}` into the report first.
- When the class moves to another task, the teacher's client ends every open request from an earlier task (`endedBy: 'task_changed'`) and clears their opt-ins.
- **Deploying the rules is required**: the four nodes are new top-level paths, denied by default until `firebase deploy --only database` runs.

## Presentation Annotations (`liveInk/{lessonId}`)

The teacher's live pointer, fading ink and text highlights from the Presentation window (see `docs/agents/classroom-behaviours.md`, "Presentation Annotations"). A **top-level** node, never under `sessions/{lessonId}`: every client streams the whole session node, and the pointer moves at ~12Hz, so keeping it there would re-render every student's view on every mouse move. Code: `src/app/liveInk/` (`liveInkData.js` is the shape, `liveInkWriter.js` the writes); `useSession.js` exposes `subscribeLiveInk(callback)` and `createLiveInkWriter()` for `LiveInkProvider`.

Tutor pointer layer (slice 1, Ryan 2026-10-29, #337): two more single-value nodes under the same root, `liveInk/{lessonId}/tutorPointer` (`{ pane, rx, ry, t }`, ~12Hz while the tutor's mouse moves over a `data-tp-pane` element, nulled when it leaves) and `liveInk/{lessonId}/tutorClick` (`{ pane, rx, ry, n, t }`, one write per click; `n` counts up so repeat clicks fire). `rx`/`ry` are fractions of that pane's box. Teacher/admin write, validated in `database.rules.json`; removed with the rest of the node on disconnect. Slice 2 adds `liveInk/{lessonId}/tutorScroll/{pane}` (`{ f, t }`, `f` the pane's scroll position 0..1, ~10Hz per pane while the tutor scrolls). **Deploying the rules is required** (`firebase deploy --only database`) or the writes are denied and students simply see no pointer or scroll.

```json
{
  "liveInk": {
    "{lessonId}": {
      "pointer": { "surface": "info:3", "anchor": "b0.p1", "c": 17, "dx": 0.25, "dy": -0.1, "t": 1234567890 },
      "strokes": {
        "{pushId}": {
          "surface": "explainer:7",
          "anchor": "b0.li2",
          "points": [{ "c": 4, "dx": 0.1, "dy": 0.7 }, { "c": 9, "dx": 0.2, "dy": 0.7 }, [0.98, 0.6]],
          "colour": "var(--colour-error)",
          "t": 1234567890
        }
      },
      "highlights": {
        "{pushId}": { "surface": "info:3", "anchor": "b0.p0", "quote": "print()", "occurrence": 1, "t": 1234567890 }
      }
    }
  }
}
```

- **`surface`** names the rendered content: `{kind}:{taskId}` with kind `info` (standard information task), `recap-left` / `recap` (the two recap columns), `intro` (introduction task) or `explainer` (a code task's explainer pane). Including the task id means marks from one task can never land on another.
- **`anchor`** is a `data-md-anchor` from the shared Markdown renderer (`src/shared/markdown/anchors.js`): `b{n}` per parsed block, then `b{n}.p{k}`, `.h{k}`, `.li{k}`, `.img{k}`, `.q{k}`, `.pre{k}`, `.th`/`.tr{k}` in document order; `root` means the surface itself. The introduction task's hand-written anchors are `title`, `meta` and `description`.
- **Positions** (the pointer, and each stroke point) come in two forms, never pixels:
  - **Text-anchored `{ c, dx, dy }`** — used whenever the point is over or near text in the anchor (within ~2em of the nearest character's line, ~12em to its side). `c` is the character offset in the anchor element's `textContent` (text nodes walked in document order, the same scheme highlights use); `dx` is the offset from that character's left edge and `dy` from its line's vertical midline, both in **em** of the character's computed font size. Each screen finds the character (a one-character Range's client rect; the previous character's right edge if it has no box) and adds the em offsets, so ink follows the words when the paragraph reflows at a different width or font size.
  - **Box fractions `rx`/`ry`** (pointer) or **`[rx, ry]`** (stroke point) — fractions of the anchor element's bounding box, used over images (where the box is the right reference) and anywhere not near text. Older data in this form still renders.
  - A stroke can mix both forms, and is anchored on the element under its first point. If consecutive text-anchored points that the teacher drew along one line land on different lines on a student's screen (the words wrapped there), the stroke is split into separate segments at that break (a jump of more than ~0.8 line heights, with the characters on different lines and a sideways jump) rather than drawn diagonally across the paragraph. Resolved strokes are cached per stroke and recomputed when the surface's layout changes (ResizeObserver/MutationObserver tick) or the strokes change.
- **Highlights** store the selected text (`quote`, max 500 chars) and which `occurrence` of it inside the anchor's `textContent`; each client re-finds the words in its own DOM and paints them with the CSS Custom Highlight API (range-rect overlay where unsupported). React-managed DOM is never mutated.
- **Writes** (teacher/admin only, from the Presentation window): `pointer` through `createThrottledMirrorWriter` at ~12Hz (`POINTER_INTERVAL_MS`), set to `null` when pointer mode ends or the mouse leaves the content; a stroke once on pointer-up (max 200 points), removed by the teacher's window `STROKE_REMOVE_AFTER_MS` later; highlights until clicked again or cleared. Every screen fades strokes on its own clock from when the stroke arrived (`STROKE_HOLD_MS` + `STROKE_FADE_MS`), so clock skew doesn't matter.
- **Clearing:** `setTaskId`, `createSession`/`restartSession` and `endSession` remove the whole `liveInk/{lessonId}` node (best-effort, `clearLiveInkQuietly`); the toolbar's Clear does the same; the Presentation window registers `onDisconnect().remove()` on it when it opens and removes it when it unmounts.
- **Reads:** a separate `onValue` on `liveInk/{lessonId}` in `LiveInkProvider`, only in the Presentation window and for students in the live lesson phase (never solo, preview or the sandbox phase).

Security rules (`database.rules.json`): `liveInk/$lessonId` is readable by any signed-in user (mirroring `sessions/$lessonId`, #288) and teacher/admin write (mirroring the `sessions/$lessonId` write rule), with validation of each shape: string sizes, the pointer as exactly one of `rx`+`ry` (within ±10) or `c`+`dx`+`dy` (`c` 0–1,000,000, `dx`/`dy` within ±50 em), at most 200 points each either a numeric `[rx, ry]` pair or a `{ c, dx, dy }` object with the same limits, `quote` ≤ 500 chars, and no unknown children. **Deploying the rules is required** (`firebase deploy --only database`): until then every write to the new node is denied and annotations silently do nothing (the session itself is unaffected).

## Badge data

Live Student Badges (`docs/architecture/live-badges-plan.md`) record behaviour as it happens, as data the teacher's client turns into per-student timelines (`src/badges/timeline.js`) for the badge rules. The recording layer is this section; the timeline builder, suggestions and UI read it. Pure helpers: `src/badges/signals.js` (contexts, keys, error names, submission hashes, sandbox counters) and `src/badges/sessionArchive.js` (archive values and the 20 KB cap).

**Who writes what.**

| Path | Writer | Written by | When |
|---|---|---|---|
| `sessions/{lessonId}/badges/{anonymousId}/{badgeId}` | teacher | `decideBadge(anonymousId, badgeId, decision, { replaceStatuses })`, `revokeBadge(anonymousId, badgeId)` | a tutor decision. `decideBadge` is a write-if-absent `runTransaction`: an existing decision wins unless its status is listed in `replaceStatuses`, so two teacher tabs (or an auto-award racing a dismissal) write one decision. `revokeBadge` changes an `awarded` decision to `revoked`. A catalogue badge's award also stores `badge: { emoji, title, blurb }` (`catalogueBadgeSnapshot`, from `BadgeAwardDialog`; the rules require an emoji of at most 16 and a title of at most 40 characters). |
| `sessions/{lessonId}/badgeSettings` | teacher | `setBadgeSettings({ autoAward, soundsOff })` | a tutor toggle (only the keys given change) |
| `studentSignals/{id}/topics/{context}/{taskId}/{topicId}` | student | `recordTopicOpenSignal` | first open per context, task and topic. Sources: the Topic Library button (`topicId: '_library'`, `via: 'button'`), a topic link (`link`), a topic card in `InlineMarkdown` (`card`), a topic picked in the library list (`list`) or a related-topic pill (`related`), and accepting a teacher-sent topic (`source: 'teacher'`, `via: 'teacher'`). A student's own open of a topic the teacher sent still overwrites the teacher record once. `taskId` is the current task id, or `none`. |
| `studentSignals/{id}/shortcuts/{shortcutId}` | student | `recordShortcutSignal` | first use of a `KEYBOARD_WIZARD_SHORTCUTS` entry, from a keydown (capture phase) on the lesson work area: a CodeMirror editor, the Blockly workspace, or a module surface marked `data-badge-surface` (the Desktop's `app-shortcuts`, where copy/cut/paste by keyboard count as `desktop_shortcut`). AltGr (Ctrl+Alt) and key repeats never count. |
| `studentSignals/{id}/autocomplete` | student | `recordAutocompleteSignal` | the first accepted code-editor autocomplete suggestion in the session, `{ firstUsedAt, context, taskId }` (✨ Autocomplete Ace). `CodeEditor` reports a transaction with the `input.complete` user event (Enter, Tab or a click on the suggestion list) through `BadgeSignalsContext.reportAutocomplete`. Rules: student-own-id, write once, `context` one of `task`/`sandbox`/`personal`. |
| `studentSignals/{id}/emojiRun` | student | `recordEmojiRunSignal` | the first Run (or Run tests) in the session of code with an emoji the program would show, `{ firstRunAt, context, taskId }` (🤩 Emoji Artist; `taskId` null outside a task). `useStudentCodeState.handleRun` / `handleRunTests` pass the work and the module's `meta.language` to `useStudentBadgeSignals.reportRunCode`, which checks it on the device with `codeHasNewEmoji` against the task's given code (`givenCodeOf`: code stages, legacy starters, `copyCode`, the session's `sandboxCode`; only emoji the student added count) (`src/shared/emojiInCode.js`: Python string literals, HTML text and attributes; comments never count; modules with no `python`/`html` language, and Arcade/Scratch, whose workspaces run their own code, are never scanned) and stops scanning once recorded. No code is stored. Rules: student-own-id, write once, `firstRunAt` a number, `context` one of `task`/`sandbox`/`personal`. Added with explicit user approval for the 2026-10-09 authoring request "New live badges: vocab tasks and emoji use". |
| `studentSignals/{id}/firstEdits/{taskId}` | student | `recordFirstEditSignal` | the first real edit on a task in the lesson phase, `elapsedMs` on the student's own `performance.now()` from when the task first rendered or the student joined, whichever is later. Real edits: CodeMirror user transactions (`CodeEditor`'s `onUserEdit`, never the external value sync), Blockly create / delete / move-to-a-new-place / field change (not a block dropped where it was, not a sprite drag), and the Filesystem, Desktop and Arcade design change handlers. Not wired (no clear user-only hook): code_arrange tile placement and the Electronics breadboard. |
| `studentSignals/{id}/completeShown/{taskId}` | student | `recordCompleteShownSignal` | the first time complete code reaches the student on a task: Show complete (`show`), the complete preview or a teacher `reveal_stage_n` of a complete stage (`preview`), a teacher remote reset to `complete` or to a complete-role `stage_n` (`teacherReset`) |
| `studentSignals/{id}/sandbox/{session\|personal}` | student | `recordSandboxRunSignal`, `flagSandboxRunError`, `addSandboxTimeSignal` | per run in the teacher sandbox (`session`) or a personal sandbox (`personal`), as a `runTransaction`: `runs`, `errorRuns`, `fixes` (an error-free run with different code right after an error run) and `runsLog` (last 20). `flagSandboxRunError` marks the latest run for an error reported late (Arcade). `timeMs` is added when the student leaves the sandbox or hides the tab (spans under 1 s are dropped). |
| `attemptLog/{id}/{taskId}/{pushId}/error` | student | `logAttempt(..., { error })`, `flagAttemptError(anonymousId, taskId, error)` | every `logAttempt` call site passes `error`: runtime runs (Python/Turtle/Electronics, from the run's output), Run tests (the first errored test), HTML (a preview console error reported before the check), Arcade (`flagAttemptError` when the game iframe reports its error after Run). Scratch, quizzes, activities and Filesystem/Desktop checks never set it. |
| `students/{id}/pasteLog/{taskId}/firstAt` | student | `recordStudentPaste` | the first large paste on a task |
| `sessionArchive/{lessonId}` (top level) | teacher | `enterSandbox`, `pushSandboxCode`, `pushSandboxFiles`, `pushSandboxExplainer`, `exitSandbox`, `endSession`, `archiveSandboxStudentSnapshot` | see below |

**Side-quests.** 🗺️ Side Quester reads `sideQuestLog` (see Student writes above): each entry with `done: true` is a `side_quest_done { taskId, index, at: doneAt }` event (`buildStudentTimeline`); a task that has gone is dropped. `sideQuestLog` is in the timeline input key.

**Read, not written: peer help.** 🤝 Helpful Coder writes nothing new either: `useBadgeSuggestions` takes the teacher's read of `peerHelp/{lessonId}` (`usePeerHelp().allPeerHelp`, see "Peer Help" above) and `buildPeerHelpEvents` adds a `peer_help` event to the helper's timeline for each inbox item the stuck student marked `useful` or `accepted`. Helper, task and responses are in the badge evaluation input key. Students can't read each other's peer help, so this is never a student signal.

**Read, not written: activity results.** The activity badges (`docs/authoring/badges.md`, "Activity badges") add no Firebase field or node. `buildStudentTimeline` (`attemptEventsFor`) maps a passing `attemptLog` entry of an activity task to an `attempt` event with an optional `result`: it checks the stored `submission` text is JSON, reads it with the activity's `deserialize`, and calls the activity's optional `badgeResult(task, state)` hook (`src/activities/defineActivity.js`). Only finite numbers, booleans and null survive, so nothing the student typed (a Next Word sentence, the Classifier's grids) reaches the timeline; bad JSON, a thrown hook or a failed attempt gives no `result`. The activity state behind it is ordinary activity state: Classifier `readyAt` (device `Date.now()` when the pad first became ready) and `taught` (misses taught) in `serializeShared`, Next Word `generated`, Mouse `misses`. They are in the attempt `submission`, which the timeline input key already leaves out (an entry never changes once written).

**Read, not written.** 🐦 Early Bird writes nothing new: the timeline builder emits an `early_join` event from `students/{id}/firstJoinedAt` (the student's clock) and the session's `startedAt` (the tutor's clock) once the session has started and the join was before it. Both are in the badge evaluation input key, so pressing Start re-evaluates.

**Gating.** Every student signal comes from `useStudentBadgeSignals` (called inside `useStudentCodeState`) and is recorded only while a real student is in the `lesson` or `sandbox` phase of a live session: never in the presentation window (`teacherPresentation`), a Builder preview (`previewMode`) or solo — the same phases `useStudentPresenceReporting` reports in. Shared components (`CodeEditor`, `ScratchWorkspace`, `MarkdownRenderer`, `InlineMarkdown`, `TopicLibraryDialog`) reach the reporters through `BadgeSignalsContext` (`src/shared/badgeSignalsContext.js`), which only `StudentView` provides. No code is ever stored under `studentSignals`: a submission is reduced to `hashSubmission` (the timeline builder hashes `attemptLog.submission` the same way).

**First occurrence only.** Each first-occurrence write checks the session snapshot and a this-tab set first, and the rules refuse a second write (`!data.exists()`, except the teacher-to-student topic upgrade). A refused write is expected and swallowed.

**Lifetimes.** `badges`, `badgeSettings` and `studentSignals` are siblings of `students`, so `setTaskId` never touches them. `createSession`/`restartSession` clear all three (and `sessionArchive/{lessonId}`). `endSession` keeps them, so a student who reloads the end screen still sees their badges; the session node's own `onDisconnect().remove()` takes them when the teacher leaves. Students only read `badges` (`useBadgeCelebrations` in `StudentView`: their own card and Coding moments pill, classmates' toasts, the end-screen sticker sheet); a returning student reloading within `END_SCREEN_RESTORE_MS` (3 h) of `endedAt` is put back on the end screen (`useStudentPhase`). See `docs/agents/classroom-behaviours.md`, "Live Badge Celebration".

**Admin badge catalogue (Firestore `badgeCatalogue/{id}`).** Manual-only badges an admin adds in Admin Portal → Badges: `{ emoji, title, blurb, archived, updatedAt, updatedBy }` (`src/badges/catalogue.js`, `catalogueService.js`). Firestore rules: admin write, teacher and admin read; students and anonymous users can't read it. `TeacherView` reads it once (`useBadgeCatalogue`) and passes it on as `catalogueBadges` (picker, cards, student modal, Badge Summary wall, report). Ids never collide with the registry, emoji are unique across every badge (archived included), and badges are archived, never deleted: an archived badge leaves the picker but still renders. Students (and the presentation window) resolve a catalogue badge from the decision's `badge` snapshot: `resolveBadge(badgeId, catalogueBadges, decision)` tries the registry, then the live catalogue, then the snapshot, then a 🏅 placeholder; class toasts carry the snapshot as `toast.badge`.

**`sessionArchive/{lessonId}`** is the teacher-sandbox archive for the session report. It sits outside `sessions` (like `sharedWorkspacePayloads`) so sandbox code never streams to every client, and nothing subscribes to it; the report reads it once with `readSessionArchive({ endedAt })`.

```json
{
  "sessionArchive": {
    "{lessonId}": {
      "visits": {
        "{enteredAt}": {
          "enteredAt": 1234567890,
          "exitedAt": "number | null (endSession fills it when the session ends from the sandbox)",
          "previousTaskId": "the task the class left (enterSandbox's previousTaskId, not the task handleGoLiveSandbox may jump to)",
          "explainer": "string | null (the latest sandbox explainer)",
          "pushes": { "{pushId}": { "at": 1234567890, "code | files | explainer": "...", "truncated": "true (optional)" } },
          "studentSnapshots": { "{anonymousId}": { "at": "the run's lastRunAt", "code | files": "...", "truncated": "true (optional)" } }
        }
      }
    }
  }
}
```

- A visit opens on `enterSandbox` (keyed by `session.sandboxEnteredAt`), whose code or files are its first push; `pushSandboxCode`/`pushSandboxFiles`/`pushSandboxExplainer` append pushes while `state === 'sandbox'`; `exitSandbox` writes `exitedAt`, and so does `endSession` (as `endedAt`) when the session ends from the sandbox. `readSessionArchive` also fills a missing `exitedAt` with `endedAt`.
- Student snapshots are copied on the teacher side by `useSandboxArchiveSnapshots` (in `TeacherView`) from each student's existing `currentCode` / `currentFiles` whenever their `lastRunAt` moves during the visit — no new student write and no timer. A visit (or a teacher reload) starts from the run times already there.
- File keys use `encodeFileKey`; `readSessionArchive` decodes them. Each push and snapshot is capped at 20 KB (UTF-8), cut short with a truncation marker and `truncated: true`.
- Archive writes are best-effort (`archiveQuietly`): a failed write, e.g. before `database.rules.json` is deployed, never breaks the sandbox. `endSession` registers `onDisconnect().remove()` on the archive.

**Mapping to the badge timeline events** (`src/badges/timeline.js`, built by `buildLiveTimelines` in `src/badges/liveTimeline.js`; `at` values are server timestamps unless noted). Only students on the current roster (`students`) get a timeline, so a removed student (or a presentation window, which removes itself) can't hold a first-in-class slot. Only tasks in the lesson the class is using count: TeacherView's session-edited lesson (Edit Lesson → "Apply for this session", `lessonOverrideTasks`) narrowed to its live tasks (`liveBadgeLesson`); a task event on a task that has gone is dropped, while a sandbox event keeps no task.

| Timeline event | Built from |
|---|---|
| `attempt { taskId, passed, firstTry, error, assisted, submissionHash, at }` | an `attemptLog/{id}/{taskId}` entry: `passed`; `firstTry` = the task's earliest entry by `loggedAt` (not `attemptNumber`, which restarts at 1 after a student reload); `error`; `assisted` = `teacherAssisted`; `submissionHash` = `hashSubmission(submission)`; `at` = `passedAt` for a pass, else `loggedAt`. Context `task`. Auto-check-on-leave entries (`auto: 'leave'`) make no event. |
| `sandbox_run { context, error, submissionHash, at }` | each `studentSignals/{id}/sandbox/{kind}/runsLog` entry; context `sandbox` for `session`, `personal` for `personal` (`contextForSandboxKind`) |
| `topic_open { context, topicId, taskId, source, at }` | each `studentSignals/{id}/topics/{context}/{taskId}/{topicId}` (`at` = `openedAt`; `taskId` `none` = no task). Topic and task keys are `signalKey`-encoded (dots as `__dot__`). |
| `reveal { taskId, stage, complete, at }` | `supportRevealLog/{id}/{taskId}/{stageIndex}` (`at` = `revealedAt`; `complete` from the task's stage role) |
| `complete_shown { taskId, via, at }` | `studentSignals/{id}/completeShown/{taskId}` |
| `paste { taskId, firstAt }` | `students/{id}/pasteLog/{taskId}/firstAt` (read before `endSession` clears `students`) |
| `override { taskId, at }` | `overrideLog/{id}/{taskId}` (`at` = `overriddenAt`) |
| `shortcut { context, shortcutId, taskId, at }` | `studentSignals/{id}/shortcuts/{shortcutId}` (`at` = `firstUsedAt`) |
| `first_edit { taskId, elapsedMs, at }` | `studentSignals/{id}/firstEdits/{taskId}`; `elapsedMs` is device-local, so teacher/student clock skew has no effect |
| `emoji_run { context, taskId, at }` | `studentSignals/{id}/emojiRun` (`at` = `firstRunAt`); a task context on a task that has gone is dropped |

**Suggestions.** `useBadgeSuggestions` (in `TeacherView`) runs `evaluateBadgeRules` over these timelines with the session's `badges` as decisions, `currentTaskId` and `sessionEnded` (`state === 'ended'`). Nothing is stored, so suggestions survive a teacher reload. It re-runs only when `badgeEvaluationInputKey(session)` changes (the roster, each rostered student's `attemptLog` / `supportRevealLog` / `overrideLog` / `pasteLog` / `studentSignals` minus code text, `badges`, `currentTaskId`, the ended state) or the lesson's content does: `snap.val()` rebuilds every object on each write, so reference memoising never hits. `useBadgeAutoAward` writes `decideBadge(..., { source: 'auto' })` for `autoAwardable` suggestions while `badgeSettings.autoAward` is on.

## onDisconnect Rules

- `activeStudentView` is cleared when the teacher disconnects.
- `teacherLive` is set to null when the teacher disconnects.
- Student `online` key is removed on disconnect, not set to false.
- Session node is deleted when the teacher calls `endSession()` and disconnects.
- `joiningStudents/{tempId}` key is removed on disconnect with `onDisconnect().remove()`.
- `sharedWorkspacePayloads/{lessonId}` is removed when the teacher disconnects. It sits outside the session node, so the session's own removal does not cover it.
- `sessionArchive/{lessonId}` is likewise removed when the teacher disconnects after `endSession()` (the report has already been built from it).
- The `endSession()` removals (session, share payloads, carry inbox, archive) are cancelled when the session stops being ended: by `createSession` in that tab, or by that tab seeing a restart from another tab or device (`useSession.js`). A tab that is offline or frozen when another device restarts can still remove the session.
- `liveInk/{lessonId}` (Presentation annotations) is removed when the Presentation window disconnects; it registers `onDisconnect().remove()` as soon as it opens.

## Sealed Task Answers (`lessons/{lessonId}` tasks and `lessonOverrideTasks`)

A deliberate data-model change approved by the product owner (September 2026). `lessons/{id}` is public-read, so each stored task keeps its answer fields in one encoded string instead of plain JSON:

```json
{ "id": 3, "title": "Say hi", "explainer": "...", "starterCode": "...", "_sealed": "v1:<base64>" }
```

- **Format:** `_sealed = 'v1:' + base64(UTF-8 JSON of { field: value } XOR a fixed key)`. The `v1:` prefix is the version; a new key or encoding needs a new version (`decodeSealPayload` returns null for versions it does not know, and the task is then kept as stored).
- **Sealed fields:** `TASK_SEALED_FIELDS` in `src/shared/lessonSeal.js` (`codeStages` (all stages, starter included), `completeCode`, `completeFiles`, `completeEntryFile`, `completeBlocks`, `completeFs`, `completeDesktop`, `completeCircuit`, `completeArcadeDesign`, `check`, `feedbackChecks`, `incorrectChecks`, `tests`) plus the task's activity `sealedFields` (multiple choice `options`, match `pairs`, fill-blank `blanks`, code_arrange `lines` and `distractors`). Group objects are not sealed; their subtasks are. A task with none of these fields gets no `_sealed`.
- **Boundary:** every write to `lessons` goes through `encodeLessonForFirestore` (blocks codec, then seal) and every read through `decodeLessonFromFirestore` (unseal, then blocks codec) in `src/shared/lessonBlocksCodec.js`, in the web app and the CLI. Everything past the boundary sees the plain task shape, so validation, audit/`version` comparisons, CLI `get`/export and reports are unchanged.
- **Compatibility:** a task without `_sealed` passes through unchanged. A lesson stored before sealing is rewritten sealed on its next Builder save or CLI publish/upsert/append, even when the content is unchanged (`lessonNeedsSealing`); its `version` is not bumped for that.
- **Session overrides:** `sessions/{lessonId}/lessonOverrideTasks` holds sealed tasks too (`pushLessonOverride` seals, `applyLessonOverride` unseals; a plain override still works).
- **Not security:** the key ships in the app bundle and the classroom decodes the lesson at load. See `docs/agents/classroom-behaviours.md`.

## Timing Runs (`lessons/{lessonId}/timingRuns` subcollection)

One doc (auto ID) per tutor timing run, written once on Finish from the admin preview (`src/app/timingRun/`, `TimingRunControl.jsx`). Fields: `lessonId`, `lessonTitle`, `startedAt`, `finishedAt`, `totalSeconds`, `pausedSeconds`, `otherSeconds`, `tutorUid`, `tutorEmail?`, `appVersion`, `tasks: [{ taskId, title, type, estimatedMinutes, seconds, visits }]` in lesson order. Rules: teacher/admin create and read; no client update or delete. The in-progress run lives in localStorage as `headstart_timingrun_{lessonId}_{tutorUid}` (`studentStorage.js`). CLI: `lessons timing`. See `docs/authoring/timing-runs.md`.

## Preview Review Notes (`lessons/{lessonId}/reviewNotes` subcollection)

One doc (auto ID) per note an admin saves from the **Feedback** button on the lesson preview strip (`ReviewNotesControl.jsx`, `src/app/reviewNotes/`). Fields: `lessonId`, `taskId` (int >= 0 or text of 1-100 characters), `lessonVersion` (int >= 0), `text` (1-500), `tag` (`null` | `wrong` | `confusing` | `too_long` | `love_it`), `status` (`new` | `picked_up` | `done`), `createdAt`, `statusChangedAt` (server times), `createdBy` (uid). Rules: admins only; read; create as themselves with status `new` and server times; update only `text`/`tag` of their own note while `new`; any admin may delete (so lesson delete and fork re-creation clear them). The status moves on only from the CLI (`lessons notes --set`, Admin SDK). One Firestore listener per preview while an admin is signed in, on the shown task's notes only (`where taskId in`, capped at 200, sorted in the client so no composite index); `--set` is a transaction, so it never moves a note backwards; nothing in RTDB, no student writes. Cleared with the lesson by `clearLessonRunData` (web app and CLI). See `docs/authoring/feedback-cli.md#preview-review-notes`.

## Session Reports (`lessons/{lessonId}/sessionReports` subcollection)

Reports include all non-information tasks, including check-less quiz interactions. Each per-student task entry and each task summary has `taskType`; quiz entries also have `quizType`. Each task summary has `priority`, defaulting omitted task priority to `core`. Confidence, poll and open short-answer summaries use `respondedCount` instead of pass/fail completion metrics. Fill-blank and match summaries add missed-blank or missed-pair breakdowns. Carry-through walk-backs add per-student `carryFallback` metadata and task-level `carryFallbackCount`/`carryFallbacks`. Support-stage reveals add per-student `supportReveals` metadata and task-level `supportRevealCount`, `supportRevealStudentCount`, and `supportRevealSources`. A task summary also carries `teacherRating` (`{ rating, whatWorkedWell, whatDidntWork, submittedAt }`) when the teacher rated that task live during the session via `TaskRatingPanel.jsx` — omitted entirely for a task the teacher left unrated, same "attach only if non-blank" rule as the whole-session `teacherFeedback` below.

Written once per session run, when the teacher ends (or restarts, since restart is only reachable after `endSession()`) a session. `TeacherView.handleEndSession` builds the report client-side via `buildSessionReport({ session, lesson })` (`src/shared/lessonReport.js`) from the in-memory `session` snapshot — combining `session.students` (roster), `session.attemptLog` (full per-task attempt history), `session.overrideLog` (teacher move-on records), `session.carryFallbackLog` (carry walk-back records), `session.supportRevealLog` (read-only stage references opened by teacher/student), `session.taskRatingLog` (live per-task teacher ratings), `session.taskStartTimes`, the live badge data (`session.badges`, `session.studentSignals`, `pasteLog.firstAt`, `attemptLog` `error`; see "Badge data"), and the lesson's task list — then writes it with `saveSessionReport` (`src/shared/lessonService.js`) before the RTDB `endSession()` update wipes live session data. Before building, `handleEndSession` awaits `readSessionArchive({ endedAt })` and passes the teacher-sandbox archive in as `buildSessionReport({ session, lesson, sessionArchive, pendingSuggestions, topics })`, with the badge suggestions still pending (`useBadgeSuggestions`) and the Topic Library's topics (for topic titles); a failed archive read leaves the sandbox out rather than losing the report. Doc ID is the report's `sessionId` (`String(session.startedAt)`), so each distinct run of a lesson gets its own report doc. Information tasks are excluded — there is nothing to grade.

The whole-session `teacherFeedback` (rating plus "what worked well"/"what didn't work" notes for the lesson as a whole) is a separate, later step: unlike `taskRatingLog`, it isn't written live to RTDB — the teacher submits it in `TeacherReportModal`'s `TeacherFeedbackForm` right after the report is first built, and `attachTeacherFeedback(report, feedback)` (`src/shared/lessonReport.js`) merges it onto the already-saved report, which is then re-saved via `saveSessionReport`. Both features share the same star-rating + notes UI (`StarRatingFeedbackFields.jsx`) and the same "omit if every field is blank" validation, but `teacherFeedback` sits at the report root while `teacherRating` sits per task inside `taskSummary`.

Override records make moved-on tasks complete without claiming a real pass. If a student had at least one failed attempt before the teacher moved them on, the task reports `finalResult: overridden_failed`; if they had no attempt, it reports `finalResult: overridden_unattempted`. `distinctAttempts[].passed` remains `false` unless an actual check passed.

`buildSessionReport` can also be called against a still-live session (state `active`/`sandbox`, not yet ended) to preview an in-progress session's report before it's saved — this is how the "current report" view works (see below); the result is never written to Firestore in that case. The preview reads the sandbox archive once each time the Reports panel opens and leaves the teacher sandbox out until it arrives.

**Live badge fields** (`src/badges/reportMetrics.js`). Real passes, first tries and error attempts come from the badge engine's own timelines and guards (`buildStudentTimeline`, `getRealPass`, `getFirstTryRealPass` in `src/badges/rules.js`), built for every report student (not only the current roster), so the report and the suggestions agree. Empty, zero and false values are left out. Every student reference is a `studentLabel`; no section stores a name or an anonymous id, and `anonymizeSessionReport` relabels those references with their student. Students who only appear in `badges`, `studentSignals` or a sandbox snapshot are included.
- Per student: `badges` (awarded only, oldest first: `badgeId`, `emoji`, `title`, `source`, `reason`, `taskId`, `awardedAt` = `decidedAt`), `topicsOpened`, `shortcutsUsed`, `personalSandbox` and `teacherSandbox` activity (`timeMs`, `runs`, `errorRuns`, `fixes`; never code).
- Per student per graded task: `timeToFirstEditMs`, `errorAttempts` (attempts with `error`), `uniqueFailedAttempts` (distinct `hashSubmission` of failed attempts), `firstPassInClass` (the class's earliest real pass).
- Per task summary: `timeToFirstEdit` (`medianMs`, `minMs`, `maxMs`, `studentCount`), `errorStudentCount`, `topicOpens` (`student` vs `teacher`-sent, task context only), `firstRealPass` (`studentLabel`, `afterMs` after `taskStartTimes[taskId]`).
- `quizGroups`: each lesson group with at least `quizMasterMinQuizzes` graded quizzes, with each student who attempted one (`right`, `total`, `firstTryPercent`) and `medianFirstTryPercent`.
- `teacherSandbox`: `{ possibleLessonGap: true, visits: [...] }` from `sessionArchive` — each visit's times, `previousTaskId`/`previousTaskTitle`, explainer, pushes and `studentSnapshots: [{ studentLabel, at, code | files, truncated? }]`.
- `badgeSummary[badgeId]`: `suggested` (decisions with source `rule` or `auto`, plus the suggestions pending at session end), `awarded` (still held), `autoAwarded`, `manual`, `dismissed`, `revoked`; `shortcutSummary[shortcutId]`: students who used it.
- `polls`: every live class poll, oldest first (`buildPollsReport` in `src/shared/classPolls.js`), with its options and counts, each student's final answer by anonymous label, and who didn't answer. Omitted when there were none. Field reference: `docs/authoring/session-reports.md` "polls".
- **Size cap:** `capSessionReportSize` keeps the serialised report under 900 KB (Firestore's limit is 1 MiB): it drops the students' sandbox snapshots first (`teacherSandbox.studentSnapshotsDropped`), then the teacher's pushed code (`pushesDropped`), and sets `sizeNote`.

Each task result carries `timeOnTaskMs`: the gap between `taskStartTimes[taskId]` and either the passing attempt's `passedAt` (if completed) or the latest attempt's `loggedAt` (if not) — `null` if the task never started or nothing was logged. `taskSummary` carries the class average as `avgTimeOnTaskMs` (averaged only over students with a non-null value), and graded tasks add `timeOnTaskSpread` (`medianMs`, nearest-rank `p90Ms`, `maxMs`, `studentCount`; omitted when nobody has a time).

The report's top-level `taskTimeline: [{ taskId, startedAt }]` comes from the session's `taskTimeline` (`buildTaskTimeline`): oldest first, every task the class was moved onto (information tasks included), consecutive repeats collapsed; omitted when the session has none (sessions before 2026-10-09). Code tasks (not quizzes or activities) carry each student's `typing` from their `typingLog` (`typingReportFields` in `src/shared/typingStats.js`: the stored counts plus `charsPerMin`, null under 5 s of active typing); the task summary adds `typingSummary` (`charsPerMin { medianPerMin, minPerMin, maxPerMin, studentCount }`, omitted when no student has a rate, and `correctionsMedian`), omitted when nobody typed. Field reference: `docs/authoring/session-reports.md`.

Access (tutor privacy, Ryan 4 Dec 2026; `firestore.rules`): each report carries `ownerUid`, the tutor whose class it was (`reportOwnerUid`: the tutor who ends it, or, when an admin ends it, the session's `ownerUid`; an admin ending a tutor's class that no tutor has claimed saves it with no `ownerUid`, admin only, never as the admin's). Admins read, change and delete every report (the rule's recursive wildcard supports their `collectionGroup()` reads). A tutor reads only reports with their own `ownerUid`, saves a report only as themselves, and changes only `teacherFeedback` on their own (`saveReportTeacherFeedback` merges it with the unchanged `ownerUid`). Reports with no `ownerUid` (saved before 4 Dec 2026) are admin only; no migration. A tutor may still save one with no `ownerUid` (a tab on the build before owners, so it can end its class); it is admin only too. If End Session saved the report but failed to end the class, the tutor's retry rewrites their own report with the work done since: the rules allow that when `ownerUid` and `teacherFeedback` are unchanged. `handleEndSession` first reads the saved report (`fetchSavedSessionReport`; a tutor may get a report id with nothing saved, so "none yet" reads as missing; if the run's report is not theirs, ownerless from an old-build tab or another's, theirs is saved beside it as `{sessionId}~{uid}`, its `sessionId` field set to match, so the retry is never refused forever) and `withSavedReport` (`src/shared/exportWork/sessionShareLinks.js`) carries its `teacherFeedback` over and keeps its share links, making links only for students without one, so every link made is stored. A refused write is never taken as saved: the class stays on and the End Session dialog says ending failed. If the connection drops mid-end (the save or the end never answers), after 20 s (`END_WAIT_MS`) the dialog says it is still trying and the class may yet end (sent writes cannot be recalled) and frees its buttons; Cancel always works and stops a waiting end if the class has not been ended yet; `useEndRun` (kept by `TeacherView`, so it outlives the dialog) makes a second press wait on the end in flight, so a late success never ends twice or makes a second set of links, and the last button pressed decides between the report and going home. **Deploy order** (rules after the app, outside class): deploy the app, have tutors reload open tabs, then deploy the Firestore and database rules. A tab left on the old build can still end its class, but its Reports list, after-class feedback and class lists fail until it reloads. Teachers view reports via `TeacherReportModal` (shown right after ending a session) and `TeacherReportsPanel` (a persistent list reachable any time from the lesson's Reports button; for an admin the subcollection ordered by `startedAt` desc, for a tutor `fetchSessionReports(lessonId, { ownerUid })`, one equality filter sorted in the browser, so no composite index; while a session is running, `TeacherView` also passes it a `liveReport` built from the live session, shown as an "In progress" row above the saved reports). Admins browse saved reports from the **Lessons** tab: expand a lesson row to see report counts and a collapsible report list. Export to YAML uses `reportToYamlText` with the same `js-yaml` options as `cli/yaml-converter.mjs`.

```json
{
  "lessonId": "python-l3-09",
  "lessonTitle": "Dictionaries",
  "sessionId": "1234567890",
  "startedAt": 1234567890,
  "endedAt": 1234567999,
  "students": [
    {
      "anonymousId": "uuid",
      "displayName": "Jamie",
      "tasks": [
        {
          "taskId": 1,
          "title": "Task One",
          "taskType": "code | quiz",
          "quizType": "multiple_choice | match | fill_blank | short_answer | confidence | poll",
          "completed": true,
          "attempts": 3,
          "finalResult": "passed | failed | not_attempted | not_applicable | overridden_failed | overridden_unattempted",
          "timeOnTaskMs": "number | null",
          "override": {
            "taskId": 1,
            "overriddenAt": 1234567890,
            "attemptNumber": 1,
            "previousCheckState": "failed | unattempted"
          },
          "supportReveals": [
            { "taskId": 1, "stageIndex": 0, "stageLabel": "With a variable already created", "source": "teacher | student", "attemptNumber": 2, "revealedAt": 1234567890 }
          ],
          "distinctAttempts": [
            { "attemptNumber": 1, "passed": "boolean | null", "retries": 1, "suggestion": "string | null", "submission": "string | object | number | null" }
          ]
        }
      ]
    }
  ],
  "taskSummary": [
    {
      "taskId": 1,
      "title": "Task One",
      "priority": "core | optional",
      "taskType": "code | quiz",
      "quizType": "multiple_choice | match | fill_blank | short_answer | confidence | poll",
      "totalStudents": 12,
      "completedCount": 9,
      "completionRate": 0.75,
      "overrideCount": 2,
      "overriddenFailedCount": 1,
      "overriddenUnattemptedCount": 1,
      "avgAttempts": 2.3,
      "avgTimeOnTaskMs": "number | null",
      "commonFailures": [{ "suggestion": "string", "count": 4 }],
      "supportRevealCount": 3,
      "supportRevealStudentCount": 2,
      "supportRevealSources": { "teacher": 1, "student": 2 },
      "respondedCount": "number (confidence/poll/open short-answer summaries)",
      "ratingDistribution": { "1": 0, "2": 0, "...": 0, "10": 0 },
      "ratingScale": "10 (confidence only; missing in reports before 2026-10-09, which were 1-5)",
      "optionDistribution": [{ "id": "a", "text": "Games", "count": 3 }],
      "blankFailures": [{ "blankId": "string", "expected": "string", "count": 1, "values": [{ "value": "string", "count": 1 }] }],
      "pairFailures": [{ "pairId": "string", "prompt": "string", "expected": "string", "count": 1, "values": [{ "value": "string", "count": 1 }] }],
      "teacherRating": { "rating": "1-5 | null", "whatWorkedWell": "string", "whatDidntWork": "string", "submittedAt": 1234567890 },
      "timeToFirstEdit": { "medianMs": 6000, "minMs": 2000, "maxMs": 40000, "studentCount": 12 },
      "errorStudentCount": 3,
      "topicOpens": { "student": 4, "teacher": 1 },
      "firstRealPass": { "studentLabel": "Student 3", "afterMs": "number | null" }
    }
  ],
  "quizGroups": [
    { "groupId": "g1", "title": "End Quiz", "quizTaskIds": [7, 8, 9], "students": [{ "studentLabel": "Student 1", "right": 2, "total": 3, "firstTryPercent": 67 }], "medianFirstTryPercent": 67 }
  ],
  "teacherSandbox": {
    "possibleLessonGap": true,
    "studentSnapshotsDropped": "true (only when the size cap dropped them)",
    "visits": [
      { "visitId": "1234567890", "enteredAt": 1234567890, "exitedAt": 1234567999, "durationMs": 840000, "previousTaskId": 7, "previousTaskTitle": "Loops", "explainer": "string | null", "pushes": [{ "at": 1234567890, "code | files | explainer": "..." }], "studentSnapshots": [{ "studentLabel": "Student 2", "at": 1234567890, "code | files": "...", "truncated": "true (optional)" }] }
    ]
  },
  "badgeSummary": { "{badgeId}": { "suggested": 3, "awarded": 2, "autoAwarded": 1, "manual": 0, "dismissed": 1, "revoked": 0 } },
  "shortcutSummary": { "{shortcutId}": 5 },
  "polls": [
    { "pollId": "-Nx…", "question": "What next?", "options": [{ "index": 0, "text": "Games", "count": 4 }], "status": "closed", "showResults": true, "createdAt": 1234567890, "closedAt": 1234567990, "respondedCount": 4, "responses": [{ "studentLabel": "Student 1", "choice": 0, "choiceText": "Games", "answeredAt": 1234567900 }], "notResponded": ["Student 5"] }
  ],
  "sizeNote": "string (only when the size cap dropped sandbox code)"
}
```

Per-student join history (inside each `students[]` entry, from the student node's `firstJoinedAt` / `firstJoinTaskId` / `rejoins`, via `studentJoinFields`): `joinedAt` (first join, ms; the node's own `joinedAt` is not used because every re-join overwrites it), `joinedAfterMs` (`joinedAt - startedAt`, clamped to 0, omitted when `startedAt` is unknown), `joinedAtTaskId` (the class's current task at first join) and `rejoins: [{ at, taskId }]` (later name entries and reload-returns, oldest first; omitted when empty). All are omitted when unknown: sessions before 2026-10-01 and students whose node was removed. They survive `anonymizeSessionReport` and the size cap.

Per-student additions (inside each `students[]` entry, beside `tasks`): `badges: [{ badgeId, emoji, title, source, reason, taskId, awardedAt }]`, `topicsOpened: [{ topicId, title, context, taskId, source, openedAt }]`, `shortcutsUsed: [{ shortcutId, label, context, taskId, firstUsedAt }]`, `personalSandbox` / `teacherSandbox: { timeMs, runs, errorRuns, fixes }`; and in each task entry `timeToFirstEditMs`, `errorAttempts`, `uniqueFailedAttempts`, `firstPassInClass`.

## Lesson Levels (`lessonLevels` collection)

Reusable level records are stored in `lessonLevels/{levelId}` and linked from lessons. Legacy scalar `lesson.level` values are migrated automatically by the admin lesson list and by publish helpers.

```json
{
  "id": "python-level-1",
  "title": "Level 1",
  "description": "",
  "order": 1,
  "color": "#7c3aed",
  "icon": "star",
  "scopeType": "type | module | course | collection",
  "scopeId": "python"
}
```

Lessons keep a display fallback plus a reference:

```json
{
  "level": "Level 1",
  "levelId": "python-level-1",
  "levelRef": {
    "id": "python-level-1",
    "scopeType": "type",
    "scopeId": "python"
  }
}
```

The builder and admin UI link lessons to existing levels; create/manage levels from the collapsible **Levels** section in Admin > Lessons or with `node cli/cli.mjs levels`.

## Classes (`classes` collection)

Durable class records are admin-only organisational data used to create reusable lesson forks. Students never read class records directly and do not select classes in the student flow. A forked lesson is still a normal public lesson under `lessons/{sourceLessonId}-{classId}`.

```json
{
  "id": "maple",
  "name": "Maple",
  "archived": false,
  "tutorIds": ["uid of each tutor given the class (Admin > Classes > Tutors; absent = admins only)"],
  "createdAt": 1234567890,
  "updatedAt": 1234567890
}
```

Class forks keep lineage on the lesson document:

```json
{
  "id": "python-l3-09-maple",
  "title": "Dictionaries - Maple",
  "fork": {
    "sourceLessonId": "python-l3-09",
    "sourceLessonTitle": "Dictionaries",
    "classId": "maple",
    "className": "Maple",
    "taskLinks": [
      { "taskId": 1, "sourceTaskId": 1, "relation": "copied" }
    ]
  }
}
```

Creating a fork again overwrites the fork lesson document, resets the title from the source lesson and class name, rebuilds exact 1:1 task lineage, and clears the fork lesson's `sessionReports` and `feedback` subcollections. It does not copy stock lesson reports, feedback, or live session data.

### Class roster (`classes/{classId}/roster`)

Approved by Ryan on 2026-10-14 (`docs/architecture/requests-2026-10-14-plan.md`, "Identity"). Each class has a roster of students, first name and initial only. Students still type a name on join and stay anonymous; the tutor matches each joined student to a roster entry **by hand** (no auto-match, no suggestions). Code: `src/shared/roster/` (pure `rosterModel.js` and `rosterWorkChanges.js`, Firebase `rosterService.js`).

```json
{
  "classes/{classId}/roster/{rosterId}": {
    "displayName": "Jamie B. (1-30 characters)",
    "createdAt": 1234567890,
    "createdBy": "uid | null"
  },
  "classes/{classId}/roster/{rosterId}/work/{sourceLessonId}__{sourceTaskId}": {
    "kind": "code | files | blocks (the module's capabilities.rosterWork)",
    "moduleType": "python | turtle | html | scratch",
    "code": "string (kind code)",
    "files": "[{ name, content }] (kind files; real file names, an array so no keys hold dots)",
    "scratchState": "string (kind blocks: the Blockly project as JSON, since it nests arrays)",
    "chunkCount": "0, or n when the content (JSON of the content field) is in chunks/{0..n-1} { data } instead",
    "hash": "FNV-1a of the work (unchanged work is not rewritten)",
    "origin": "run | submission | leave",
    "sessionLessonId": "the lesson the session ran (a fork's own id)",
    "taskId": "the session lesson's task id",
    "sourceLessonId": "fork.sourceLessonId, or the lesson id when not forked",
    "sourceTaskId": "fork.taskLinks[].sourceTaskId for the task, or its own id",
    "savedAt": "server timestamp"
  },
  "classes/{classId}/roster/{rosterId}/typing/{sourceLessonId}__{sourceTaskId}__{itemId}__{attemptHash}": {
    "date": "ms (the attempt's loggedAt, or when the tutor's client saw the live result)",
    "sessionId": "String(session.startedAt) (the report's sessionId)",
    "lessonId": "the session's lesson id (a fork's own id)",
    "sourceLessonId": "the stock lesson id", "taskId": "string", "sourceTaskId": "string",
    "itemId": "string ('round' for falling_words)",
    "mode": "type_text | type_code | falling_words",
    "cpm": 62, "wpm": 12.4, "accuracy": "0-1", "corrections": 3, "timeMs": 41000,
    "score": "falling_words only",
    "recordedAt": "server timestamp"
  }
}
```

- **Rules (tutor privacy, Ryan 4 Dec 2026):** not public. Admins, and the tutors named in the class record's `tutorIds` (ticked in Admin → Classes → Tutors), read the roster and its `work` (and `work/{id}/chunks`) and `typing` subcollections, add entries and save work and typing; only admins rename or delete anything there. A class with no `tutorIds` is admins only (no automatic migration: `scripts/privacy-precheck.mjs` lists them before the rules deploy, see "Tutor privacy rules deploy: pre-deploy checklist" under Write Rules). Students never read it. Entries hold only `displayName` (string, 1-30), `createdAt` and `createdBy`. The parent `classes/{classId}` record keeps its public-read, admin-write rule (class names stay public); `tutorIds` is written only by `setClassTutors`, never through `makeClassRecord`, so saving or archiving a class keeps it. The tutor's class picker lists only their classes (`useClassList`); with none, Match students says an admin can give them theirs. On a class fork they were not given, Match students says an admin must give them the class, and the list opens without a reload once one does (`useClassRoster` retries when the class record's `tutorIds` change).
- **Managing:** admins add, rename and delete entries in Admin → Classes → Students (`ClassRosterEditor.jsx`) and choose a class's tutors under Tutors (`ClassTutors.jsx`); the class's tutors add a "New student" from the Match students panel during a session. Deleting an entry deletes its saved work (with chunks) and typing scores.
- **Which class:** `resolveSessionClass(lesson, session)` — a class fork's `fork.classId`, else the session's tutor-picked `classId` (stock lessons; "No class" saves nothing).
- **Matching:** the Match students panel (`MatchStudentsDialog.jsx`, from the Student Grid's ⋯ menu or its "👥 n unmatched" / "👥 Pick class" chip) writes `sessions/{lessonId}/rosterMatches/{anonymousId}`. A card shows a small 👥? marker while the session has a class and that student isn't matched; the StudentModal header shows the matched name. Tutor-only.
- **Saving (tutor-mediated):** students never write Firestore. The tutor's TeacherView (`useRosterWorkSaver`) saves each matched student's work from data it already receives: their last Run on the class's current task (`currentCode` / `currentFiles` with a new `lastRunAt` and a `lastRunStatus`; not in a session sandbox or personal sandbox) and each new `attemptLog` entry or retry (auto-check-on-leave included), whichever is newer, read through the module's `capabilities.rosterWork` (python, turtle: `code`; html: `files`; scratch: `blocks`). Never per keystroke: a save waits 3 s after the last change, and pending saves are flushed when the class moves task (before `setTaskId`'s wipe is seen) or the tab closes. Work is only saved while a tutor tab is open. Content over 200,000 characters is split into 200,000-character chunks so each document stays well under 1 MiB.
- **Keys:** a fork's work is saved under the stock lesson's ids (`fork.sourceLessonId`, `fork.taskLinks[].sourceTaskId`; `buildLessonFork` copies tasks 1:1, so task ids match today), so a later lesson's fork finds an earlier fork's work.
- **Privacy:** roster names stay on the tutor's side. Session reports stay anonymous ("Student N"), RTDB holds only opaque roster ids, and nothing roster-related is written to CLI-readable data.
- **Typing history (W3-b):** the tutor's TeacherView (`useTypingHistory`, pure logic in `src/shared/typingHistory.js`) reads each matched student's typing entries once, then saves every new finished typing result of theirs (activities with `history` hooks: Keyboard `type_text`, `type_code`, `falling_words`) from `students/{id}/currentAnswer` on the current task and this session's `attemptLog`, so results from before the match are saved once they're matched. The document id is the dedupe key: stock lesson, stock task, item and a hash of the result's numbers and typed text, so a finished attempt is saved once however often it is seen (reloads, two tutor tabs, the same result restored from the student's device in a later session). The teacher's Complete (show answers) results (`solution: true`) and answers the tutor edited (`teacherAssisted` attempts, `teacherAssistedTaskId`) are skipped. It then pushes `sessions/{lessonId}/typingHistory/{anonymousId}` (above). Unmatched students and sessions with no class save nothing; only while a tutor tab is open. The session report copies the node into `tasks[].typingHistory` at build time. Admin → Classes → Students → Typing lists an entry's saved scores.
- **API for later packages:** `listRoster`, `subscribeRoster`, `matchStudent` / `unmatchStudent`, `getSavedWork(classId, rosterId, sourceLessonId, sourceTaskId)`, `saveRosterWork`, `appendTyping` / `listTyping` (`rosterService.js`), and `resolveSourceIds` / `makeRosterWorkId` (`rosterModel.js`).

### Cross-lesson carry (`carryCodeFromLesson` / `carryBlocksFromLesson`)

Package W3-a (Ryan, 2026-10-14). A task can start from the student's own saved work on a task of an earlier lesson. Code: `src/shared/roster/crossLessonCarry.js` (pure), `crossLessonCarryService.js` (Firebase), `src/app/hooks/useCarryInboxWriter.js` (tutor), `src/app/hooks/useCrossLessonCarry.js` (student).

- **Field:** the module's `carryThroughField` + `Lesson` on modules with `capabilities.rosterWork` (python, turtle, html: `carryCodeFromLesson`; scratch: `carryBlocksFromLesson`), `{ lesson: <stock lesson id>, task: <stock task id> }`. The saver keys roster work by stock ids, so forks need no mapping.
- **Tutor-mediated:** students never read the roster. TeacherView's `useCarryInboxWriter` runs whenever the session has a class: for each matched, joined student and each carry task in the lesson with no `carryStatus` yet (every carry task, so later tasks are ready), it calls `getSavedWork(classId, rosterId, lesson, task)`, writes the work to `carryInbox/{lessonId}/{anonymousId}/{taskId}` (`{ kind, payload: JSON string, sourceLessonId, sourceTaskId, savedAt, writtenAt }`; over 1,000,000 characters → `none`/`too_large`), then `carryStatus` `found`, or `none` (`not_saved` / `error`). Once per student/task/roster entry per tab, no automatic retry, never overwriting a status (re-matching after the status was written doesn't refresh it).
- **Student hold:** `useStudentCodeState` calls `useCrossLessonCarry` for the class's current task. Outcome (`resolveCrossLessonCarry`): `own` when the student already has saved work for the task (checked once per task load; it is restored in any phase); `solo` when not a live lesson student (solo, presentation window, Builder preview); `no_class` when the session is "No class"; else the `carryStatus` (`found` / `none` / `starter`), or `hold`. `found` stays a hold until the student's `get()` of their own inbox entry returns (`missing` if unreadable). While held, `LessonTaskContent` shows `CarryHoldNotice` instead of the module workspace (the explainer stays; never when reviewing an earlier task, forced live, being edited, or in a sandbox), and the leaving-task snapshot save and auto-check-on-leave skip the task. When the hold ends the task loads again: `found` starts from the carried work (`crossLesson` param of `selectPythonTaskCode` / `selectHtmlTaskFiles` — per starter file by name — and `selectScratchInitialProject`, where the workspace only mounts after the hold). `none`, `starter`, `no_class` and `missing` use the starter and write a `carryFallbackLog` entry with `crossLesson: true` and the reason (live students only); `solo` falls back silently. No localStorage scanning.
- **Tutor visibility:** `carryWaitingStudentIds` (joined students on the current carry task with no status, unless "No class") drives a ⏳ marker on the card, a "⏳ Waiting for earlier work" chip with **Use the starter** in the StudentModal header, a "· ⏳ n" count on the grid's roster chip, and in Match students a highlighted row plus **Use the starter** per waiting unmatched student and **Use the starter for all unmatched** (`carryStarterUpdates` → `carryStatus` `starter`).
- **Report:** `crossLessonCarryReportFields` / `summarizeCrossLessonCarry` (per-student `crossLessonCarry`, task `crossLessonCarryCounts`); anonymous.
- **Validation:** shared core (`validateCrossLessonCarry` in `lessonValidation.js`); the CLI's `lessons publish` adds soft source warnings (`crossLessonCarrySourceWarnings`).
- **Activity carry slots:** a hosted activity with a `carrySlot` (`defineActivity`, see `docs/architecture/activities.md` "Carry slots") rides the same route with no authored field. Roster work id: the fixed `slot__<slotId>` (`makeRosterSlotWorkId`; one per student per slot, the latest lesson wins; `kind: 'activity_slot'`, `{ slotId, slotState: JSON string }`), saved by `useRosterWorkSaver` from the matched student's mirrored answer on the class's current task. Inbox entry `carryInbox/{lessonId}/{anonymousId}/{taskId}` with `kind: 'activity_slot'` and `payload` = JSON `{ slotId, state }` (same 1,000,000 character cap); the status is the same `carryStatus` (`sourceLessonId` / `sourceTaskId` are `''`). Student side: `useStudentCodeState` passes `useCrossLessonCarry`'s result to `useActivityState`, which applies it on `found`; `LessonTaskContent` shows `CarryHoldNotice` ("Fetching your saved work…") while held.

## Lesson Checks (`lessonChecks` collection)

Added with explicit user approval (Ryan, 30 Nov 2026, "Yes check badge": this one addition, nothing else). One document per lesson, id = the lesson id, holding the last `lessons ready-all` result for the lesson check badge in Admin > Lessons (`src/admin/LessonCheck.jsx`). Written only by `node cli/cli.mjs lessons ready-all --write` (`cli/lesson-checks.mjs`) with the Admin SDK; see [lessons-ready-cli.md](../authoring/lessons-ready-cli.md#every-lesson-the-lesson-check-badge).

```json
{
  "lessonId": "the lesson id (also the document id)",
  "result": "ready | not_ready | not_fully_checked (as lessons ready)",
  "checkedAt": "milliseconds since 1970, when the check ran",
  "fingerprint": "lessonFingerprint(lesson) when checked (src/shared/lessonCheck.js)",
  "lessonVersion": "the lesson's version when checked, or null",
  "taskCount": "tasks in the report", "passedCount": "tasks that passed",
  "failed": "[{ taskId, taskNumber, title, reason, childSees?, short? }]: taskId null for a problem with the whole lesson (a validation error, a picture), with a `short` row label",
  "unchecked": "[{ taskId, taskNumber, title, reason, module? }]: what the checker could not try, and why",
  "checker": "lessons ready-all",
  "attempt": "{ at (ms), error }, optional: a later check that could not finish (merged onto the kept record, or alone when there is none); a full record replaces it"
}
```

- **The fingerprint** is a hash of the decoded lesson (`{ id, ...decodeLessonFromFirestore(doc) }`, as Admin and the CLI read it) with keys sorted and timestamps as milliseconds, ignoring `id`, `draft` and the level fields Admin rewrites itself (`level`, `levelId`, `levelRef`). Admin computes it for each lesson and compares: a different one means "changed since" (amber). An `attempt` newer than `checkedAt` means "the last check could not finish" (amber): the kept result no longer counts.
- **Reasons** are in tutor words, made by the CLI (`plainFailure`, `plainUnchecked`); Admin only shows them.
- **Reads:** tutors and admins (`isStaff`); students and signed-out visitors never. Admin > Lessons opens one shared listener on the whole collection (`useAdminSnapshot('lessonChecks')`). A refused read (rules not released) or an empty collection shows no badges and one line, never every lesson as unchecked.
- **Writes:** no client creates or edits one (rules: `create, update: if false`); the CLI's service account writes them. Admins may delete: `deletePublishedLesson` (Admin's Delete) and the CLI's `lessons delete` remove the lesson's own record, never a fork's or its source's; a refused delete (rules not released) does not block the lesson delete, and `ready-all --write` removes the records of lessons that no longer exist. Re-forking leaves records alone (the fingerprint shows the change). Tested by `tests/rules/lessonChecks.rules.test.js` under `npm run test:rules`.

## Share Links (`sharedWork` collection)

Added with explicit user approval (Ryan, 2026-10-14, `docs/architecture/requests-2026-10-14-plan.md` "Export"). A tutor's StudentModal **Export work** can make an opt-in, name-hidden share link for the current task: a frozen snapshot shown read-only at `/share/:id` (see URL Structure). Written by the tutor's client only (`src/shared/exportWork/shareService.js`); nothing is written to the student or the session.

```json
{
  "createdAt": "serverTimestamp (rules: == request.time)",
  "createdBy": "uid of the teacher/admin who made it (rules: == request.auth.uid)",
  "expiresAt": "Timestamp: createdAt + 30 days (rules: in the future and at most 30 days + 10 minutes on)",
  "revoked": "false on create; true once revoked",
  "revokedAt": "serverTimestamp (only with revoked: true)",
  "kind": "the module type that made it (python | turtle | html | scratch); picks the viewer",
  "title": "the task title only, never a student name (≤ 200)",
  "payload": "JSON string (≤ ~900 KB) the module's exporter wrote: { code, output } | { code, turtleResult } | { files: [{ name, content }], entryFile } | { state, task: { id, title, sprites, backdrops, variables, toolbox, enableStageCode, showCostumesTab, showSoundsTab }, assetsPath }"
}
```

- The payload is a string because Scratch block trees nest deeper than Firestore's map depth limit.
- **Reads:** anyone may `get` a link while `revoked == false && expiresAt > request.time`; the maker and admins may also get an ended one; only admins may `list` (Admin ▸ Shared Work).
- **Writes:** teachers and admins create (exact keys, as themselves, `revoked: false`) and revoke (`revoked: true` + `revokedAt` only, nothing else changes): a tutor only links they made, an admin any (tutor privacy, 4 Dec 2026); admins may delete. Students never write. Tested by `tests/rules/sharedWork.rules.test.js` under `npm run test:rules`.
- The id is random (128 bits, `randomShareId`), so links can't be guessed. Expired documents are not cleaned up automatically; the rule stops them showing.

## localStorage Keys

Do not deviate from these key formats.

| Key | Value |
|---|---|
| `headstart_identity` | `{ anonymousId, displayName, lastSessionTimestamp }` |
| `headstart_{lessonId}_{taskId}_{anonymousId}` | `{ code, output, runStatus }` for Python/Turtle; plus `arcadeDesign` for Arcade; `{ code }` for Electronics (serialised circuit); `{ state }` for Scratch; `{ fs }` for Filesystem; `{ desktop }` for Desktop |
| `headstart_{lessonId}_{taskId}_{filename}_{anonymousId}` | `{ content }` for HTML per-file |
| `headstart_{lessonId}_{taskId}___code_arrange_slots___{anonymousId}` | `{ content }` Code Arrange tile placements (a per-task aux file, same shape as an HTML file); in indent mode (`arrangeMode: indent`) the same file holds `{ lineId: depth }` for the lines the student moved |
| `headstart_{lessonId}_{taskId}___activity_state___{anonymousId}` | `{ content }` hosted activity state for `taskType: 'activity'` tasks (serialised JSON) and quiz tasks (the `currentAnswer` string: option id, JSON answer map, typed text or `"1"`..`"10"`); restored on reload and on returning to the task; in-memory only in presentation/preview |
| `headstart_{lessonId}_{taskId}___scrub_open___{anonymousId}` | `{ content }`, the content `{"at": ms}`: a `scrub.afterPass` task has been passed on this device, so its scrub boxes and `#@lock-values` values stay open after a reload or Reset Code (`src/app/hooks/useScrubAfterPass.js`). A per-task aux file like `__activity_state__`, written once on the task's first pass (checks or the tutor's pass); in-memory only in presentation/preview; never written in the personal sandbox |
| `headstart_{lessonId}_{taskId}_sidequest_{n}_{anonymousId}` | A side-quest's own work (n = its index 0-2): `{ code }` for Python/Turtle; `{ files: [{ name, content }], activeFile }` for HTML. Written by `SideQuestWorkspace` (debounced, and on close) for a real student, live or solo; in-memory only in presentation/preview. Never read as the task's work or by carry-through (`src/app/studentStorage.js` `sideQuestStorageKey`) |
| `headstart_{lessonId}_{taskId}_sidequest_offered_{anonymousId}` | `{ at }`: the bonus quest card (`SideQuestOfferCard`) was offered on this task on this device, so a reload never offers it again. Written once when the card really shows (tab visible), for a real student (live or solo); never in presentation/preview. Best-effort in try/catch (`src/app/studentStorage.js` `sideQuestOfferStorageKey`). New key (2026-11-06), not a change to any existing key; no cleanup: it stays until the browser's storage is cleared |
| `headstart_{lessonId}_personalsandbox_{anonymousId}` | `{ code }` for personal sandbox Python/Turtle/Electronics; `{ code, arcadeDesign }` for Arcade; `{ state }` for Scratch; `{ fs }` for Filesystem; `{ desktop }` for Desktop |
| `headstart_{lessonId}_personalsandbox_{filename}_{anonymousId}` | `{ content }` for personal sandbox HTML per-file |
| `headstart_{lessonId}_module_{moduleId}_sandbox_{anonymousId}` | Composed lessons: the personal sandbox for one lesson module, same value shapes as `personalsandbox` |
| `headstart_{lessonId}_module_{moduleId}_sandbox_{filename}_{anonymousId}` | Composed lessons: per-file HTML personal sandbox for one lesson module |
| `headstart_{lessonId}_teachersandbox_{anonymousId}` (composed: `headstart_{lessonId}_module_{moduleId}_teachersandbox_{anonymousId}`) | Scratch only: `{ state, session, pushedAt }`, the student's blocks in a tutor's sandbox, so they never save over the task's own work. `session` is the session's `createdAt` (a record from another session is ignored); `pushedAt` is the `sandboxCodePushedAt` the record already includes, so a reload does not re-apply that push over newer blocks. `src/app/hooks/createScratchStore.js`; in-memory only in presentation/preview. New key (2026-12-01), no existing key or format changed |
| `headstart_{lessonId}_tutoredit_{anonymousId}` | Scratch only: `{ appliedAt }`, the `teacherEditAppliedAt` of the last tutor Edit Blocks this device applied. The session keeps the edit, so without this a reload would put it back over newer blocks. One per lesson. New key (2026-12-01) |
| `headstart_builder_current` | Full lesson JSON object |
| `headstart_sounds_muted` | `'1'` while the student has muted sounds (the top-bar 🔊/🔇 button or the 🎖️ popover's speaker toggle); absent when sounds are on. One device-wide setting for the badge and complete chimes (not the nudge chime), read and written only through `src/app/soundSettings.js` (`useSoundsMuted`), all access best-effort in try/catch. The tutor's `badgeSettings.soundsOff` still silences both in a live session |
| `headstart_beats_muted` / `headstart_beats_volume` | Beat Maker's sound controls (`src/shared/beats/beatSoundSettings.js`, `useBeatSound`): `'1'` while this device has turned beat sound off (absent when on), and the volume as a number 0-1 (absent = 0.6; the loudest output is capped whatever the volume). Device-wide for students and tutors, separate from `headstart_sounds_muted`; all access best-effort in try/catch |
| `headstart_block_guides_off` | `'1'` while this device has hidden the Python editor's block brackets (the editor's **Blocks** button); absent when they show. One device-wide setting for students and teachers, read and written only through `src/shared/blockGuidesSetting.js` (`useBlockGuidesOn`), all access best-effort in try/catch. A task with `showBlocks: false` hides the brackets regardless |
| `headstart_reload_resume` | `{ lessonId, taskId, at, usedAt? }`, written by the "Python fell asleep" **Reload** just before it reloads the page (`markReloadResume`, `src/app/pythonReload.js`). Within 2 minutes, every load of that lesson's task in a live lesson restores the student's own save (`selectPythonTaskCode`'s `restoreOwn`), which a live reload otherwise skips; the first match adds `usedAt`. Removed once stale, or when a load of another task comes after it was used (moving on, then back, starts as usual); another task's load before it was used leaves it. Best-effort in try/catch |
| `headstart_{lessonId}_typed_{anonymousId}` | `{ session, reset, tasks: { taskId: edit } }`: the code tasks the student typed on in this class (`session` = its `createdAt`; another class's record reads as empty), each with the `teacherEditAppliedAt` seen then (or 0), and `reset` the last `remoteResetPushedAt` seen. A marked Python/Turtle/Arcade task reloads from the student's own save in a live lesson (`restoreOwn`). A reset, stage, solution, send-to-all or tutor edit removes the task's mark. A tutor edit is skipped when the mark holds that same edit. A reset or send-to-all made while the page was away removes the class task's mark at load (reveals don't). `src/app/ownTyping.js`, best-effort in try/catch. New key (2026-12-22), no existing key or format changed |
| `headstart_extra_class_tools` | `'1'` while this device's tutor has turned on Account Settings > "Show extra class tools (quick polls, Coding Paused, Edit Lesson)"; absent (default) hides the ad hoc quick poll button, Pause Coding and mid-class Edit Lesson. The Resume Coding button always shows while a session is paused. Read and written only through `src/shared/extraClassToolsSetting.js` (`useExtraClassToolsOn`), best-effort in try/catch. Poll quiz tasks are unaffected |
| `headstart_playground_last_kit` | The kit id (`turtle`, `game`, `picture`, `beats`, `stage`, `blank`) this device opened last in a playground; the Python chooser marks that card "Carry on". Written when a kit playground opens (`saveLastKitId`), read only through `src/app/playgroundKits.js`, best-effort in try/catch; an unknown id reads as none. Kit code itself uses the task key above with lesson id `__playground__python:<kit>` |
| `headstart_nudge_notifications_dismissed` | `'1'` once a student chose "Not now" on the nudge notification prompt (`NudgePermissionPrompt`); stops the prompt reappearing |

## LaunchPad Code Files

Anonymous learner backups are browser downloads, not Firebase records. Python exports use the versioned `.launchpad` JSON format with `format: "headstart-launchpad-code"`, `version: 1`, `language: "python"`, and one or more `{ id, title, code }` tasks. A one-task download and an all-saved-tasks download intentionally use the same extension and schema.

The landing page validates a selected `.launchpad` file and passes it to `/code`, which provides a focused Python editor/runner. Imports never write to Firebase and do not alter lesson-task localStorage keys. The session-end prompt is a warning about browser/device storage, not a claim that localStorage has a timed expiry.

## URL Structure

| URL | Behaviour |
|---|---|
| `/` | Landing page; student enters lesson ID |
| `/login` | Email/password sign-in for teachers/admins; reads `?redirect` |
| `/account` | Authenticated account settings; teachers/admins can change their own password |
| `/admin` | Admin portal; admin role required |
| `/lesson/:lessonId` | Smart join. If a session exists (`waiting` or `active`), the student auto-joins it. If no session exists, the student sees the `choice` phase (`ChoiceScreen.jsx`) to pick Join Live Lesson or Go Solo. |
| `/lesson/:lessonId?solo=true` | Forces solo mode unconditionally — bypasses any session even if one exists. Replaces the old "bare URL = solo" meaning. |
| `/lesson/:lessonId?live=true` | Deprecated no-op. Silently ignored by `LessonRoute.jsx` (kept out of `forceSolo`) so previously-shared links with this param don't break. Bare URLs now handle the smart-join behaviour this param used to imply. |
| `/lesson/:lessonId?t=<handle>` | Smart join into that tutor's own live class (session key `lessonId~handle`). A value that is not a plain handle (2-20 lower-case letters or digits) is ignored. |
| `/room/<handle>` | A tutor's permanent class link (`RoomRoute.jsx`): subscribes to `rooms/{handle}` and, once that tutor has a live lesson, goes to `/lesson/<lessonId>?t=<handle>`; until then shows "Waiting for your tutor". Nothing is written. A value that is not a plain handle goes to the home page. |
| `/lesson/:lessonId?teacher=true` | Teacher view; redirects unauthenticated users to login |
| `/lesson/:lessonId?teacher=true&present=true` | Teacher presentation view; auth required |
| `/lesson/:lessonId?preview=true` | Teacher/admin-only ephemeral preview — auth required (same check as `?teacher=true`). Renders `StudentView` with `forceSolo`, `previewMode` (writes never persist — see `createStudentPersistence.js`), and `allowUnrestrictedTaskNavigation`. Linked from the Admin Portal's lesson list ("Preview"). Rendered through `RecordingPreview`: while recording, `previewMode` is `'recording'` (still saves nothing, but shows what solo shows). |
| `/recording/:lessonId` | Teacher/admin-only (`ProtectedRoute`): recording mode's pop-out controls. State is `localStorage` `headstart_recordings_{lessonId}`, shared with the preview window; see `docs/authoring/recording.md`. |
| `/code` | Imported `.launchpad` Python code workspace |
| `/playground/:type` | No-login solo sandbox for `python`/`turtle`/`arcade`/`electronics`/`scratch` (the types with `meta.playground`); builds an in-memory lesson (`__playground__<type>` id) and renders it forced-solo, so work saves only to this device's localStorage under that id and never shares storage with a real lesson. `/playground/python` with no `kit` opens the "Pick a kit" chooser (`PlaygroundKitChooser`); Turtle and Game route to `/playground/turtle` and `/playground/arcade`. Every playground but Scratch has Help topics. Private: the tutor sees nothing (an agreed gap, `project-rules.md`) |
| `/playground/python?kit=<id>` | The Python playground with one kit's starter (`picture`, `beats`, `stage`, `blank`; `src/app/playgroundKits.js`; `stage` added 2026-11-11). Lesson id `__playground__python:<id>` so each kit keeps its own code; `blank` keeps `__playground__python`. An unknown `kit` shows the chooser. Added 2026-11-05 (Ryan OK on the kit chooser sketch); existing playground URLs unchanged |
| `/builder` | Lesson builder. `?load=<lessonId>` opens a published lesson (Admin's Edit in Builder); optional `&task=<taskId>` opens it at that task (Admin's lesson check "Fix task N in Builder", added 30 Nov 2026; a task not in the lesson opens the first). `?advanced=1` shows hand-building tools |
| `/share/:id` | Public, read-only page for a tutor's "Export work" share link (`SharedWorkView.jsx`; Firestore `sharedWork/{id}`, see Share Links). No login, no student name, nothing written; the module that made the work renders it (its exporter's `ShareView`). A revoked or expired link shows "This link has ended". Approved URL addition (Ryan, 2026-10-14) |

No room IDs. There is one session per lesson **per tutor** (Ryan, 2026-10-29, #337, design in `HSC Hub\Research\Per-tutor sessions design.md`): a student link may carry the tutor, `/lesson/:lessonId?t=<handle>`, and every Realtime Database node for the live class (`sessions`, `liveInk`, `carryInbox`, `peerHelp*`, `sessionArchive`, `sharedWorkspacePayloads`) is keyed by the **session key**: the lesson id for a link with no `t` (every link posted before this: Ryan's classes; a tutor without a handle gets no class, tutor privacy), else `lessonId~handle` (`src/shared/sessionKey.js`). The `handle` is a short custom claim on the tutor's account; their own windows use it automatically (`LessonRoute.jsx`). Lesson content, reports, feedback, localStorage and the URL stay on the real lesson id; the session body keeps `lessonId` (real) and adds `sessionKey`. Slice 1 changes no behaviour for links without `t`. A tutor with a handle also has a permanent room link: `rooms/{handle} = { lessonId, sessionKey, startedAt }` is written by that tutor's own client (`useTutorRoom`, while their session is waiting or active), removed when it ends or the tab goes (`onDisconnect`); readable by any signed-in user, writable only by that tutor (handle claim) or an admin (rules).

A lesson-level `soloOnly: true` flag (on the lesson envelope) overrides all of the above: the lesson is hard-forced to solo mode always, regardless of URL or session state, and the `choice` phase is never shown. See `docs/authoring/lesson-schema.md` for the full field reference.

`getLessonLinks(lessonId, handle)` (`src/shared/lessonLinks.js`) returns `{ join, solo }` — `join` is the smart-join URL (with `?t=<handle>` when the tutor has one), `solo` appends `?solo=true`. Used by `TeacherSessionControls.jsx` and Admin Portal's `LessonPanel.jsx` (labelled "Lesson Link (live or solo)" and "Solo-Only Link").

## Session States

| State | Meaning |
|---|---|
| `waiting` | Session created; students wait |
| `active` | Live lesson; teacher controls current task |
| `sandbox` | Freeform mode; no task and no checks |
| `ended` | Session finished |
| any state plus `isPaused: true` | Freeze student navigation without changing state |

## Student Phase State Machine

`useStudentPhase.js` (`src/app/hooks/useStudentPhase.js`) owns the student phase state machine: `loading → choice → waiting → name-entry → lesson/sandbox → solo → ended`.

`choice` is shown when no session exists yet and the student hasn't committed to solo — it renders `ChoiceScreen.jsx`, offering "Join a Live Lesson" (`handleWaitForTeacher`, → `waiting`/`name-entry`) or "Go Solo" (`handleGoSolo`, → `solo`). The choice is not persisted to localStorage — a fresh page load always re-shows `choice` when no session exists. If a session appears while a student sits at `choice` (the session transitions to `waiting` or `active`), they auto-transition to `waiting`/`name-entry` without needing to re-click. `soloOnly` lessons and `?solo=true` URLs skip `choice` entirely and go straight to `solo`.

## Identity Model

- Anonymous ID is the UID from a Firebase Anonymous Auth session (`signInAnonymously`, persisted via `browserLocalPersistence`), not a locally-generated UUID — this is what lets Realtime Database security rules require `$anonymousId === auth.uid`. It falls back to `crypto.randomUUID()` only if anonymous sign-in itself fails. A legacy locally-generated UUID found in `localStorage` is migrated to the current auth UID on load.
- Display name is separate; teacher rename must not affect keys or localStorage.
- Compare local `lastSessionTimestamp` with Firebase `createdAt`.
- Matching timestamp means same session: skip name entry and restore work.
- Different timestamp means new session: fresh name entry and new anonymous ID.
- Duplicate names receive numeric suffixes: `Jamie`, `Jamie-2`, `Jamie-3`.
