# Roblox Studio Tasks

In a Roblox task the child builds in **Roblox Studio**. LaunchPad shows the steps, in one of two
places, and one class can mix the two:

- **On the website:** a card with the steps, code boxes, pictures, check line and **Stuck? See a
  hint**, which opens the hints (✋ Help still tells the tutor). Quizzes, slides and every other task
  work as in any lesson.
- **In the LaunchPad panel** (a Studio plugin): the same words, buttons and quizzes beside the child's
  game, without the pictures.

Nothing runs on the website: there is no editor, Run, check, sandbox or playground in a Roblox
task, and it never holds up the class. The child says when it is done.

Write `moduleType: roblox` on the task, in a `type: composed` lesson. Any lesson with one Roblox
task is a **Roblox lesson**.

## Complete example

```yaml
id: speed-pads
type: composed
title: "Speed Pads"
description: Build a pad that makes you zoom.
studio:
  folder: Speed Pads
  starter:
    - class: Part
      name: SpeedPad
      properties:
        size: [10, 1, 10]
        position: [0, 0.5, -16]
        color: [34, 197, 94]
        anchored: true
      children:
        - class: Script
          name: PadScript
          source: |
            local pad = script.Parent

            pad.Touched:Connect(function(hit)
                local humanoid = hit.Parent:FindFirstChild("Humanoid")

            end)
tasks:
  - title: Which line makes you faster?
    type: quiz
    explainer: Which line makes you faster?
    options:
      - { id: a, text: "`WalkSpeed = 40`" }
      - { id: b, text: "`JumpPower = 40`" }
    answer: a
  - title: Make the pad speed you up
    moduleType: roblox
    explainer: The pad sets your speed.
    steps:
      - text: Open PadScript
      - text: "Type this line on line 5:"
        code: humanoid.WalkSpeed = 40
      - text: Press Play and step on the green pad
    checkIt: You zoom off the pad.
    stuck:
      - Is your line above the word end?
      - WalkSpeed has a capital W and a capital S.
```

## Task fields

| Field | Required | Notes |
|---|:---:|---|
| `steps` | Yes | 1 to 6 steps, in order. Each is `{ text, code?, image? }`. |
| `steps[].text` | Yes | One thing to do, in plain words. |
| `steps[].code` | No | Lua to type, shown in a code box under the step. Line breaks and indentation are kept: use a `\|` block for more than one line. |
| `steps[].image`, `image` | No | An https URL (from `lessons assets upload`) for one step, or for the whole task. **Website only**: the Studio panel cannot show pictures, so the words must work alone. |
| `explainer` | No | One line above the steps: what this adds. The panel shows its **bold** and `code` as the website does. |
| `checkIt` | No | What the child sees when it works. Shown as "Check it: …". |
| `stuck` | No | A list of short plain-text hints, opened by **Stuck? See a hint** on the website and in the panel. |

`title`, `estimatedMinutes`, `taskMode` and the other common fields work as usual. In step text,
`checkIt` and `stuck`, Markdown is flattened to plain words; put code in backticks so it is kept
exactly.

Not used yet, so ignored with a warning: `target`, `complete`, `copyCode`, `copyAfter`,
`starterCode`, `codeStages` and a step's `tick`. A `check` is an error.

## The starter (`studio`, on the lesson)

What the panel builds in the child's place, so nobody pastes anything. The website does not build
it: a child without the panel needs the starter another way (a place file, or steps that make it).

| Field | Required | Notes |
|---|:---:|---|
| `studio.folder` | Yes | The folder everything goes in, e.g. `Speed Pads`. |
| `studio.starter` | No | A list of things. Each is `{ class, name, properties?, children? }`, and a `Script` has `source`. |

Put things inside each other with `children` (there is no `parent` field). Two things in the same
place cannot share a name. Properties go in `properties`, or straight beside `name`.

| Class | Properties |
|---|---|
| `Folder` | none |
| `Part` | `size`, `position`, `rotation` (degrees) as `[x, y, z]`; or `cframe` (12 numbers) in place of position and rotation; `color` `[r, g, b]` 0 to 255; `material`; `transparency` 0 to 1; `anchored`; `canCollide`; `topSurface`, `bottomSurface`: `Smooth`, `Studs`, `Inlet`, `Weld`, `Glue`, `Universal` or `SmoothNoOutlines` |
| `SpawnLocation` | as `Part`, and `neutral`; `duration` (seconds of force field on spawning, 0 for none) |
| `Script` | none; its text is `source` |
| `SurfaceGui` | `face`: `Top`, `Bottom`, `Front`, `Back`, `Left` or `Right`; `sizingMode`: `FixedSize` or `PixelsPerStud`; `canvasSize` `[width, height]` in pixels (with `FixedSize`); `pixelsPerStud` (with `PixelsPerStud`) |
| `TextLabel` | `text`, `font`, `textColor`, `textSize`, `textScaled`; `size` and `position` as `[xScale, xOffset, yScale, yOffset]` (`size: [1, 0, 1, 0]` fills the sign; without a size it cannot be seen); `color` and `transparency` of its background |
| `Sparkles` | `color`, `enabled` |

A starter with its own `SpawnLocation` also takes away the new place's default spawn pad (the one
in Workspace still called `SpawnLocation`), so the two do not overlap; one Undo brings it back.

Anything else is refused, with the list of what is allowed. To add a class or property, write an
authoring request (it goes in `src/shared/roblox/starter.js`).

## What the Studio panel shows

| Task | In the panel |
|---|---|
| Roblox task | The steps, code, check line and **Stuck? See a hint** |
| Multiple-choice quiz | The question and options; a fenced code block in the question gets its own box. One tap answers, then "Correct!" or "Not quite right, try again." (never an option's own feedback or the check's hint) |
| Short-answer quiz | The question, a box to type in and **Submit Answer**, marked the same way |
| Introduction (`informationType: introduction`) | The lesson's title, `level`, "Roblox Studio" and `description`, as on the website |
| Coding moments (`informationType: badges`) | The child's own badges, then the class's by badge, as on the website |
| Text slide (`information`: `standard` or `recap`) | Its title and words: paragraphs, headings, lists, **bold**, inline `code`, callouts and tables as plain lines, code in its own box. A recap's `leftContent` is its purple card. Pictures and "See an example" are left out, with "Pictures are on the shared screen." |
| Anything else (a slide with only a picture, picture options, other quizzes, activities, Python…) | "Eyes on your tutor" |

The last row still works for children on the website, so validation only warns. The panel's copy of
the lesson holds no answers and no option feedback, and can be at most 100,000 characters.
Solo-only tasks are left out.

A child on an older panel is told so after Join. Until they get the new one, 1.1 says "Eyes on your
tutor" for the introduction and coding moments and shows no badges; 1.0 also misses short answers,
slides and written hints. The tutor's window on them says **Old panel**.

## Teacher tools

A Roblox lesson gets a new 4-letter **class code** each class: big on the tutor's page and the
presentation window before Start, then in the top row. It stops working at End Session. Children on
the website join by the usual class link, and one class can mix the two.

- **Live, before anything is handed in:** the centre card shows how many panel children ticked each
  step, and each row their own ("2/3 steps", "Stuck after step 1 of 3", "Says done"). On a quiz each
  row shows the answer, even one still being typed, with Right or Not yet. A child on the website
  sends no ticks: their row says "on the website".
- **Says done** is the child's own word. Nothing in Studio is checked, so to see their work, ask them
  to share their screen. The session report has no ticks.
- **What the tutor can do for a panel child:** I'm on it (their panel says so), open their steps or
  answer live, send a written hint from that window (it tops their task, with **Got it**; the window
  says when it is on their panel), award or take back a badge (from the row's menu, that window, or
  **Select** for several children; it pops up on their panel), Helped, rename, match, remove, and
  Pause. The panel cannot show nudges, messages, thumbs up or fullscreen, so those are left off their
  row. Badges are never suggested for a panel child: pick one.
- **On a Roblox task** the class loses Sandbox, nudges, countdown, polls, Go Live from the
  dashboard, Show it, Fullscreen, Focus Class and Highlight Class. One already running can still be
  stopped. They are back on the next website task. A written hint can
  still be sent to a child on the website.
- **Sandbox** never offers a Roblox module, so a lesson with only Roblox to sandbox has no Sandbox.
- **A quiz answer** from the panel is marked by the tutor's open page, so with none open the child waits
  on "Checking…". One sent just as the class moved on is left unmarked.

## Builder

The Builder shows the task as the child gets it and keeps every field when it saves. Edit the
steps, check line, hints and starter in the lesson file.

## Validation

Messages are listed under **Roblox Studio** in [validation-errors.md](validation-errors.md).
