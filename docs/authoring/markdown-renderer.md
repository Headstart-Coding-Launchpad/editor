# Markdown Renderer Reference

The `explainer`, `description`, and `syntax` fields are rendered by the shared `MarkdownRenderer` (`src/shared/markdown.jsx`).

---

## Headings

```
# Heading 1
## Heading 2
### Heading 3
#### Heading 4
```

`h5` and `h6` are not supported.

---

## Paragraphs and Line Breaks

Plain text becomes a paragraph. A single line break in the source becomes a `<br>` (remark-breaks is active), so each new line starts a new visual line without needing a blank line.

**`---` straight under a line of text turns that line into a heading** (a Markdown "setext" heading), not a rule. Leave a blank line above `---` when you want a horizontal rule.

---

## Bold and Italic

```
**bold text**
*italic text*
```

Bold text renders in the brand primary colour.

---

## Inline Code

A bare backtick span renders in lavender-tinted monospace.

**Language-prefixed inline code** triggers syntax highlighting:

| Prefix | Example | Effect |
|---|---|---|
| `python:` | `` `python:print("hi")` `` | Syntax-highlighted Python |
| `html:` | `` `html:<h1>Title</h1>` `` | Syntax-highlighted HTML |
| `css:` | `` `css:color: red;` `` | Syntax-highlighted CSS |
| `js:` | `` `js:console.log(x)` `` | Syntax-highlighted JavaScript |
| `scratch:` | `` `scratch:move (10) steps` `` | One real Scratch block in the line of text |

Inline code does not auto-detect Scratch blocks by pattern — use the explicit `scratch:` prefix. Pattern-based auto-detection (no prefix needed) only applies to **fenced** code blocks with no language tag; see below.

---

## Fenced Code Blocks

````
```python
for i in range(5):
    print(i)
```
````

| Language tag | Effect |
|---|---|
| `python` | Syntax-highlighted Python |
| `html` | Syntax-highlighted HTML |
| `css` | Syntax-highlighted CSS |
| `javascript` | Syntax-highlighted JavaScript |
| `scratch` | Stacked Scratch block visual |
| *(none)* | Auto-renders as Scratch if all non-empty lines match patterns; otherwise plain monospace |

A fence opening directly under a paragraph line, with **no blank line** in between, still renders as its own code block and correctly interrupts the paragraph — this is standard CommonMark fenced-code-block-interrupts-paragraph behaviour, honoured by default by the renderer's `remark-parse`/micromark pipeline. No blank line is required before a fence.

**The opening fence, the code, and the closing fence are always three separate lines, even when the code itself is a single line.** A fence delimiter must be alone on its own line — CommonMark does not recognise a fence unless the line containing ` ```python ` (or ` ``` `) contains nothing else. Squeezing a one-line snippet onto the same line as its fences does not produce a code block at all; it renders as broken literal text:

````
WRONG:
```python print("Adventure awaits!") ```

RIGHT:
```python
print("Adventure awaits!")
```
````

This mistake surfaces specifically when the code being fenced happens to be one line long — a multi-line snippet is much less likely to get collapsed this way, since collapsing it as one line would visibly overrun the block. Check one-line-of-code fenced blocks in particular, e.g. wherever the Quiz Guide's "always fence, never inline, for this quiz type" rule applies to a single line of code.

### Line numbers and marked lines

Add a `{…}` attribute after the language to number a block's lines and mark some of them. Use it
for "What is this line for?" questions instead of `# <-- this line` comments or hand-written
numbers: the numbers are drawn by the app, so they never drift from the code, and nothing extra is
in the code a student might copy.

````
```python {lines=3}
name = input("Your name? ")
score = 0
for i in range(3):
    score = score + 10
print(name, score)
```
````

| Attribute | Effect |
|---|---|
| `{lines=3}` | Numbers every line; line 3 is marked |
| `{lines=3,5-6}` | Several marked lines: single numbers and ranges, comma-separated, no spaces |
| `{numbered}` | Numbers every line, nothing marked |
| `{numbered lines=2}` | Same as `{lines=2}` (words inside `{…}` are separated by spaces) |
| *(no attribute)* | The ordinary block, exactly as before |

- Lines count from 1, the first line of code after the opening fence. Blank lines count.
- A marked line gets a soft yellow band, an amber bar and a ▶ arrow at its left edge (never colour
  alone), and screen readers hear "Line 3 is marked." Write the question to match, for example
  "What does the **marked line** do?"
- The language can be left out (```` ``` {lines=2} ````): the block is numbered but not coloured.
- Copying the block copies the plain program: no numbers, arrows or marks.
- Works anywhere Markdown is: explainers, quiz questions (the `explainer`), information tasks,
  multiple-choice options, and the tutor's student window, Builder preview and Presentation.
- Lesson validation warns (never errors) about a word it does not know inside `{…}` (the block
  then renders unnumbered) and about a marked line past the end of the block (that mark is
  ignored). Not on ```` ```scratch ```` or ```` ```example ```` fences.

---

## Scratch Blocks (fenced)

For the complete canonical list of block text, including every accepted shape and alias, see [Scratch Markdown Block Reference](scratch-markdown-blocks.md).

The `scratch` fenced block renders each non-empty line as a coloured Scratch block. Indent with two spaces per level to place blocks inside C-block mouths. Use `else` for the second mouth of an if/else block, and `end` to close the current mouth without rendering an extra block.

````
```scratch
when green flag clicked
repeat (10)
  move (10) steps
  turn (15) degrees
end
```
````

**Block colours:**

| Colour | Category | Example blocks |
|---|---|---|
| Orange `#FFAB19` | Events | `when green flag clicked`, `when [space] key pressed`, `broadcast [message]` |
| Orange `#FFAB19` | Control | `repeat (10)`, `forever`, `if <> then`, `wait (1) seconds`, `stop all` |
| Blue `#4C97FF` | Motion | `move (10) steps`, `turn (15) degrees`, `go to x: (0) y: (0)` |
| Purple `#9966FF` | Looks | `say [Hello!] for (2) seconds`, `think [Hmm]`, `show`, `hide`, `set size to (100)%` |
| Mauve `#CF63CF` | Sound | `play sound [meow]`, `stop all sounds` |
| Light blue `#5CB1D6` | Sensing | `ask [What is your name?] and wait`, `answer`, `key [space] pressed?` |
| Green `#59C059` | Operators | `join [hello] [world]`, expressions with `+`, `-`, `=`, `<`, `>`, `and`, `or` |
| Amber `#FF8C1A` | Variables | `set [score] to (0)`, `change [score] by (1)` |
| *(plain text)* | Unknown | Any unrecognised block text shows as plain monospace text |

**Value slots inside block text** (how the text is read; Blockly draws them as Scratch does):
- `(input)` spans -> a number or text input (a bare word such as `(score)` is a variable reporter)
- `[dropdown]` spans -> a menu field, matched to one of the block's own menu options
- `[text]` in `say`, `say … for … seconds`, `think`, `think … for … seconds` and `ask … and wait` -> a typed-text input, as in Scratch (these inputs are typed, not picked from a menu)
- `[… v]` spans (scratchblocks syntax) -> always a menu, read without the ` v`
- `<condition>` spans -> a condition slot; it must hold a known Boolean block

**Scratch block system:**

**Blocks are drawn by Scratch itself.** In the app, a `scratch` fence and an inline `scratch:` block are drawn by the real Scratch editor's engine (Blockly, `src/shared/markdown/RealScratchBlocks.jsx` and `blocklyStack.js`), so they look exactly like the blocks the student drags, at the same calm size; a stack wider than its column is shrunk to fit, and an inline block sits in its line of text. The syntax is unchanged. Where the engine cannot draw the text, the text itself shows as plain monospace code (no picture, nothing to click): when any line is not a known block (for example `say [] for (2) seconds` with an empty slot), when a menu value is not one the block offers, when Scratch would show a number differently from how it is written (`move (1e3) steps`), when a condition slot holds something that is not a block (`if <score > 5> then`; write `if <(score) > (5)> then`), or when a block is written under `forever` inside another mouth. The same plain text shows while the engine is still loading (after 1.5 s; hidden before that) and in the Builder's tests (jsdom). A menu value may be written in round brackets (`switch backdrop to (Farm)`, `switch costume to (walk1 v)`): it draws as that menu value. A word in square brackets is always text, never a reporter (`say [answer]` says the word; `say (answer)` uses the answer reporter). An empty number slot (`move () steps`) draws as an empty oval. A block written under `forever` at the top level (nothing can attach there in Scratch) is drawn as its own stack below.

The renderer is backed by `src/shared/scratchBlockCatalog.js`. The catalog stores each block's opcode, category, colour, author-facing sample text, visual shape, aliases, and mouth metadata. `src/shared/markdown/scratchFence.js` uses that catalog to parse inline Scratch blocks and fenced Scratch stacks (lines, slots, mouths); `blocklyStack.js` turns the result into Blockly blocks. `src/shared/markdown/editorOptions.js` uses the same catalog for the markdown toolbar insertion menu. (The old CSS/SVG drawing was retired on 14 Nov 2026; it is kept on the `archive/old-scratch-blocks-renderer` branch.)

The catalog currently covers every opcode in `SCRATCH_BLOCK_DEFINITIONS` and every block exposed by the Scratch toolbox picker. Tests in `src/shared/__tests__/markdown.test.jsx` enforce that coverage.

**Supported Scratch shapes:**

| Shape | Used for | Example |
|---|---|---|
| `hat` | Event starters | `when green flag clicked`, `when I start as a clone` |
| `stack` | Normal command blocks | `move (10) steps`, `broadcast [message1]` |
| `cap` | Ending blocks | `stop all`, `delete this clone` |
| `reporter` | Value blocks that fit inside inputs | `x position`, `pick random (1) to (10)` |
| `boolean` | Condition blocks that fit inside `<...>` inputs | `touching [edge]?`, `(1) > (2)` |
| `c` | Blocks with statement mouths | `forever`, `repeat (10)`, `if <> then` |

**Maintenance contract:**

When adding, renaming, or removing Scratch blocks, update `src/shared/scratchBlockCatalog.js` in the same change as the runtime/editor block definitions. A new Scratch block is not complete until the markdown renderer, toolbar insertion list, opcode references, and tests are updated together.

**Nested fenced syntax examples:**

````markdown
```scratch
when green flag clicked
forever
  if <touching [edge]?> then
    turn right (15) degrees
  else
    move (pick random (1) to (10)) steps
  end
end
```
````

````markdown
```scratch
when I start as a clone
repeat until <(score) > (10)>
  change [score] by (1)
end
delete this clone
```
````

---

## Worked Examples ("See an example")

A fence whose info string starts with `example` doesn't render inline. It renders a **button**, and the button opens the example in a wide pop-up, so code that would wrap in a narrow explainer panel reads properly. Use it for a parallel worked example on an open challenge: the same shape with different content, so it shows the pattern without giving the answer.

````
```example python label="See an example"
Here's the same Check → Do → Otherwise shape with different weather.
---
weather = "sunny"
if weather == "rainy":
    print("Grab your wellies!")
else:
    print("Sunglasses on!")
```
````

- **First line:** `example`, then an optional language, then an optional `label="…"`, the button text (default "See an example", at most 40 characters; use double or single quotes).
- **Languages:** `python`, `html`, `css`, `js` (or `javascript`), `scratch` (drawn as blocks, using the Scratch fence syntax above) and `text` (plain). With no language the code is plain.
- **Intro:** the lines before the first line that is just `---` are the intro, shown above the code. It's Markdown, so `**bold**` and inline code work. Leave out the `---` line and everything is code. If your code itself has a `---` line, start the body with `---` (an empty intro).
- **Where:** a top-level fence in any Markdown field. A fence inside a list or blockquote isn't recognised. Wrapping it in a four-backtick fence shows the syntax as code without making a button (as above).
- **The pop-up:** about 960px wide with a horizontal scroll for long lines, and a full-width sheet from the bottom on phones. Esc, the ✕ or a click outside closes it; keyboard focus stays inside it while open. In the task explainer, copying from it is blocked just as in the explainer.
- **The tutor sees it:** when a student opens an example in a task's explainer during a live lesson, the tutor's student card shows 🔍 and the student modal "🔍 Opened example", and the session report records when they first opened it and how often ([session-reports.md](session-reports.md), `exampleOpens`). Solo study, the Builder preview and the presentation window record nothing.
- Validation warns about an example with no code, an unknown language, stray words on the first line, a missing closing fence, and more than 10 examples in one explainer ([validation-errors.md](validation-errors.md)).

---

## Lists

```
- Unordered item
- Another item

1. Ordered item
2. Another item
```

In a task's explainer and an information task's body, list items slide in one after another the
first time the task is shown (`MarkdownRenderer`'s `animateLists` prop). Nothing to opt into;
hints, topic cards and Builder previews stay still.

---

## Tables

GFM pipe tables with optional column alignment:

```
| Column A | Column B |
|---|---:|
| left     |    right |
```

Alignment: `---` (left), `---:` (right), `:---:` (centre).

Table limits:

- Cells take only **bold**, *italic*, `inline code` and topic links. Images (and other Markdown) in a cell don't show.
- A `|` inside a cell always starts a new cell, even inside backticks, so a cell can't show `a | b`. Write the pipe outside the table, or describe it in words.

---

## Blockquotes and Callouts

```
> Standard callout.

> :warning Warning callout.

> :error Error callout.

> :success Success callout.

> :info Info callout.
```

| Variant | Border | Background |
|---|---|---|
| `:warning` | Amber | Yellow-tinted white |
| `:error` | Red | Red-tinted white |
| `:success` | Green | Green-tinted white |
| `:info` | Blue | Blue-tinted white |
| *(plain `>`)* | Brand secondary | Warm white |

The marker text is stripped from rendered output.

`>` lines that follow each other with no blank line between them merge into **one** callout
box, even when each starts with its own marker. Put a blank line (with no `>`) between callouts
you want as separate boxes.

---

## Images

```
![alt text](url)
```

Block-level, `max-width: 100%`, small border radius.

Information tasks (`InformationTask.jsx`) are the one exception: there, every image floats
beside its surrounding paragraph text instead of always breaking onto its own line (stacks
full-width again below ~640px). This is automatic — authors write the same `![alt](url)`
markdown, nothing to opt into — driven by `MarkdownRenderer`'s `imageLayout="float"` prop.
On a slide that also has a fenced code block the image takes at most 45% of the width, so the code
fits beside it. Keep those code lines to about 55 characters: a longer line moves the whole code box
below the image, leaving a gap beside it. A line wider than the slide itself scrolls inside its box.

---

## Links

```
[link text](https://example.com)
```

Links open in the **same tab**, taking the student away from the lesson, so link out sparingly
and tell students to come back (or to Ctrl-click / long-press). A bare URL is not turned into a
link: always use the bracket form shown above.

Topic library links (`parseTopicHref`, `src/shared/markdown.jsx`) work anywhere `MarkdownRenderer`/`InlineMarkdown` is used — `explainer`, `description`, and `syntax` fields alike — **except Scratch lessons**, where the topic library is disabled outright (see `docs/authoring/TOPIC_LIBRARY_SCHEMA.md`'s Scratch note) and these links render as plain text instead:
```
[link text](#topic/topic-id)
```

---

## Not supported

These GitHub-style extras show as plain text: ~~strikethrough~~, task lists (`- [ ]` / `- [x]`),
bare-URL autolinks, footnotes, and `h5`/`h6` headings.

---

## Wiki-Links

Both lesson explainers and topic library fields support double-bracket wiki-link syntax:

```
[[topic-id]]                 # label is the topic's title
[[topic-id|Custom label]]    # custom label
```

Wiki-links are expanded before Markdown rendering and are **not** expanded inside inline code or fenced blocks. In rendered output they appear as styled buttons — hover shows a preview card, click opens the Topic Library dialog.
