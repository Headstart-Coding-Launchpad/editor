# Electronics Module Code-Task Authoring

Electronics code tasks use an editable breadboard workspace. Students drag parts from the palette onto the board, drag placed components to reposition them, and drag from one visible pin to another to create wires. Components render as circuit parts: buttons can be pressed, switches can be toggled, powered motors spin, powered buzzers sound, and energized wires show animated current. Wires can be selected and deleted, and selected components can be removed with the Delete key or inspector button.

## Composed Lesson and Electronics Module

<!-- example:template -->
```yaml
id: electronics-led-switch
type: composed
title: LED Switch Circuit
description: Build a simple switched LED circuit.
modules:
  - id: electronics-practice
    type: electronics
    sandbox:
      sandboxStarterCircuit:
        version: 1
        board: { type: half-breadboard, rows: 18, cols: 30 }
        components:
          - id: battery1
            type: battery
            label: Battery
            position: { row: 1, col: 1 }
            pins: [positive, negative]
            props: { voltage: 5 }
        wires: []
        controls: {}
tasks: []
```

## Code Task Fields

| Field | Required | Notes |
|---|:---:|---|
| `starterCircuit` | Yes | Circuit object loaded when the task starts. Always write it, even when `codeStages[0]` already carries the same board — see the note below. |
| `completeCircuit` | No | Completed board shown by teacher tools and solo help. |
| `codeStages` | No | Array of hints/stages; each stage can contain `{ label, circuit, role? }`. See **Stage object** for role and reveal behaviour. |
| `availableComponents` | No | Array of component types students can add from the palette. Omitted = all components, including `battery`. New starter boards begin empty, so add a battery to the starter circuit or keep it available in the palette when students need one. |
| `carryCircuitFrom` | No | Task ID to carry a previous saved board into this task. |
| `ledBurnout` | No | `true`: an LED with no resistor in its loop goes pop. Default `false`. See [LEDs that pop](#leds-that-pop-ledburnout). |
| `copyCode`, `copyAfter`, `copyBefore` | No | The MicroPython tab's "What to change" box: see [What to change box](#what-to-change-box-copycode). |
| `microcontroller` | No | Legacy compatibility for older drafts. New lessons should add a `microcontroller` component; the MicroPython tab appears automatically when one is present. |

Circuit objects contain `board`, `components`, `wires`, and `controls`. Component IDs are internal save-file references for wires and controls. Checks should usually target parts by type and optional label, so students can solve the circuit flexibly.

**`starterCircuit` and the starter stage:** the student workspace reads `codeStages[0].circuit` first and falls back to `starterCircuit`, so a task with only a starter stage does load and run. The Builder's task editor, however, checks `starterCircuit` alone, and a draft lesson without it shows "This draft task has no starter breadboard yet. Choose the Code format above to initialise the standard editor fields" over an otherwise working task. `lessons validate` does not catch this, because the lesson validator follows the same starter-stage fallback the student workspace does. Write `starterCircuit` with the same board as `codeStages[0].circuit` and the banner does not appear.

**Stage object:** `role` may be `starter`, `support`, or `complete`; omitted `role` defaults to `support`. The first Starter is the default, and teachers may apply any Starter to a class or individual learner. Starter stages carry `circuit`. Every Support stage is an offerable read-only reference; electronics references currently show code only. A Complete stage can be revealed read-only before the student or teacher explicitly takes it over, using the same preview-then-replace flow as a Support stage. Legacy `core` and `extension` roles remain readable as Support, and `solution` remains readable as Complete.

The default board is `18 x 30`. The builder can switch between compact `14 x 20`, standard `18 x 30`, and large `22 x 36` boards by updating `board.rows` and `board.cols`.

Components support `label`, `position`, `rotation`, `pins`, `props`, and optional `locked: true`. Locked starter components are fixed for students: they can attach wires to the pins, but cannot move, rotate, reconfigure, or delete the component. The builder can still label and configure them.

Fixed components stay **interactive**. `locked: true` freezes a part's structure, not its operation, so a student can still press a fixed push button, flip a fixed slide switch, drag a fixed potentiometer, and move a fixed servo's angle or sensor reading — on the canvas or from the inspector. Those actions write `controls` state, never the board layout. This is what makes a fully locked demo board worth showing. A workspace that is genuinely read-only (teacher live view, a Support/Complete stage preview) is still inert throughout, controls included.

Wires support `id`, `from`, `to`, `color`, and optional `locked: true`, mirroring the component convention. A locked wire cannot be deleted or recolored by students; the builder can still toggle its "Fixed for students" checkbox, change its color, or delete it. Students can still attach new wires to the same pins.

A populated wire connects two placed components. **`from` and `to` are plain `componentId.pin` strings**, not objects — this is the same `componentId.pin` reference the board itself uses internally, naming one specific placed component rather than matching flexibly by type:

```yaml
wires:
  - id: w1
    from: battery1.positive
    to: led1.anode
    color: '#ef4444'
```

> **Wires are strings; check endpoints are objects.** A Checks endpoint selector further down uses `{ type, pin }` to match flexibly by component type, and a wire looks superficially similar but is not the same shape. Writing a wire as `from: { component: battery1, pin: positive }` produces **no error**, only a warning — `lessons validate` and the Builder still report the lesson valid, and list `Task N starter board wire w1: "from" is written as an object…` among the warnings. The object is used directly as a graph key in `buildGraph` and stringified by `pinPoint`, so the wire connects nothing in the simulation *and* draws nothing on the board: the parts appear correctly placed but entirely unwired, and no check involving them can ever pass. If a starter board renders with its components but no wires between them, this is almost always the cause.

`color` takes one of the palette values from `WIRE_COLORS` in `src/modules/electronics/circuit.js` — `#ef4444` (positive red), `#111827` (negative black), `#f59e0b` (signal amber), `#2563eb` (signal blue), `#16a34a` (signal green), or `#7c3aed` (signal purple). **Always set `color` on an authored wire**: a wire written without one is drawn red, whatever its pins. Automatic colours apply only to wires drawn in the Builder or by students with the toolbar's **Wire colour** on Auto. Auto looks at both ends' pin names together and takes the first rule that matches, in this order: a `green` pin gets green; `blue`, `wiper`, `signal`, `base` or a `GP*` pin gets blue; `positive`, `anode` or `red` gets red; `negative`, `cathode` or `emitter` gets black; anything else gets amber. So `battery1.positive` → `led1.cathode` is red. A CSS colour name such as `red` still strokes the wire, but it will not match any palette entry, so the builder's wire-colour dropdown shows no selection for it.

Available component types are `battery`, `resistor`, `led`, `push_button`, `slide_switch`, `potentiometer`, `motor`, `servo_motor`, `buzzer`, `rgb_led`, `lcd1602`, `microcontroller`, `transistor`, `diode`, `sensor`, and `terminal`.

In the builder, available components can be toggled one at a time or by group: Power, Basics, Outputs, and Control. Lessons still save `availableComponents` as the individual component type array shown above.

Powered components and selected wires show estimated voltage and current. Parallel branches receive the same supply voltage and add to total battery current; series devices share the supply voltage and draw less current. This is a classroom DC estimate for simple breadboard circuits, not a SPICE-grade solver.

Pin names by component type. These strings are the exact values a wire's `from`/`to` and a Checks endpoint selector must use; naming a pin that a component does not have (or a component id not on the board) produces a wire that never connects. The validator warns about such a wire, and about a missing `from`/`to`, on the starter, stage and complete boards, but it is not an error, so read the warnings. The source of truth is `COMPONENT_PINS` in `src/modules/electronics/circuit.js`, which also drives the builder's Check Editor pin dropdowns.

| Type | Pins | Notes |
|---|---|---|
| `battery` | `positive`, `negative` | The supply. `props.voltage` defaults to `5`; the inspector offers 1.5V, 3V, 5V, 9V, and 12V. |
| `resistor` | `a`, `b` | Not polarised, so either pin can face the supply. `props.resistanceOhms` defaults to `330`; the inspector offers 100, 220, 330, 1k, 4.7k, and 10k ohm. |
| `led` | `anode`, `cathode` | Wire `anode` towards positive and `cathode` towards negative. `props.color` is `red` (the default), `green`, `blue`, `yellow`, `white` or `orange`; any other value is drawn red. |
| `push_button` | `a`, `b` | A momentary switch, not polarised. `a` and `b` are joined only while the button is held, so a circuit through it is unpowered at rest. |
| `slide_switch` | `a`, `b` | A latching switch, not polarised. `a` and `b` stay joined while the switch is on, so a circuit through it stays powered until it is switched off. |
| `potentiometer` | `left`, `wiper`, `right` | A variable 10k ohm resistance. The `wiper` splits that resistance between `left` and `right`; `props.value` defaults to `50`. |
| `motor` | `positive`, `negative` | A spinning output. Reports a speed percentage from the supplied voltage. |
| `servo_motor` | `positive`, `signal`, `negative` | A precise-angle motor. `props.angle` defaults to `90`, and the inspector can simulate angles from 0 to 180 degrees. |
| `buzzer` | `positive`, `negative` | A sound output. Reports a volume percentage from the supplied voltage. |
| `rgb_led` | `red`, `green`, `blue`, `cathode` | A multi-colour LED. Connect one or more colour pins to positive and the cathode to negative to mix channels. |
| `lcd1602` | `VCC`, `GND`, `SDA`, `SCL` | A 16×2 I²C character display. Connect VCC/GND for power and wire SDA/SCL directly (or through junctions) to the Micro Controller GPIO pins named in code. |
| `microcontroller` | `3V3`, `GND`, `GP0`, `GP1`, `GP2`, `GP3` | Runs MicroPython in the Code tab. `3V3` and `GND` act as a simulated 3.3V supply. GPIO pins can drive connected breadboard parts when MicroPython sets them high or low. The builder inspector can add, rename, or remove GPIO pins; wire references are updated when pins are renamed and removed when pins are deleted. `props.code` stores the component's MicroPython code. |
| `transistor` | `collector`, `base`, `emitter` | An electronic switch. The simulation connects collector to emitter when the base has a high signal, either from a wire connected to battery positive or the inspector's Base signal toggle. |
| `diode` | `anode`, `cathode` | A one-way protection part. The classroom simulation treats anode-to-cathode as a valid path and shows when it is conducting. |
| `sensor` | `positive`, `signal`, `negative` | A readable input part. `props.kind` defaults to `light`; supported inspector choices are `light`, `temperature`, and `distance`. |
| `terminal` | `pin` | Shown to students as a junction. It has one shared pin, and any number of wires can attach to it. |

To make a switch or button control something, put it in series between the supply and the load: wire `battery.positive` to one of the switch's pins, the switch's other pin to the load's `positive` (or an LED's `anode`), and the load's `negative` (or `cathode`) back to `battery.negative`. Because `a` and `b` are interchangeable, either pin can face the supply.

## What the simulator does not model

The simulator is forgiving in two ways that a real board is not. Neither shows a warning to the student, so if the lesson teaches the real rule, say it in the explainer and enforce it with a check.

- **An LED needs no resistor.** An `led` (and each `rgb_led` channel) is modelled as a flat 330 ohm load, so an LED wired straight across a 5V battery lights normally at about 15 mA. There is no forward-voltage drop, no current limit, no warning and no burn-out, unless the task sets [`ledBurnout`](#leds-that-pop-ledburnout). A resistor in series is therefore good practice, not something the simulator enforces. To require one, add a `circuit_path_includes` check:

  ```yaml
  check:
    - type: circuit_component_powered
      component: { type: led }
    - type: circuit_path_includes
      from: { type: battery, pin: positive }
      to: { type: led, pin: anode }
      includes: { type: resistor }
      hint: Real LEDs need a resistor. Put one between the battery and the LED.
  ```

  This passes only when every path from battery positive to the LED's anode goes through a resistor, so it expects the resistor on the anode side. For a resistor on the cathode side, check `from: { type: led, pin: cathode }` to `to: { type: battery, pin: negative }` instead.

  The path must also be closed: an open switch (or a button not held) between the battery and the LED breaks it, so this check fails a correctly wired board until the switch is on. On a board with a switch in that path, either tell the student to turn the switch on before Check Circuit, or check only the side of the circuit the switch is not on. If the resistor may go on either side, use [`circuit_same_loop`](#two-parts-in-the-same-loop) instead: it also counts the switch as closed.
- **A GPIO pin drives anything.** A Micro Controller GPIO pin set high is a 3.3V source with no current limit, so it drives a `motor`, `buzzer` or `led` wired directly between the pin and `GND`. A real pin could not power a motor, and the simulator does not stop a student doing it; if the lesson is about driving a load through a `transistor`, say so in the explainer and check for the transistor.

### LEDs that pop (`ledBurnout`)

`ledBurnout: true` on a task makes the missing resistor visible. When power goes through an LED with no resistor in its loop, it puffs smoke for about a second, shows cracked and dark, and a card under the board says "Pop! Too much power for that LED. Give it a resistor in its loop to slow the power down." An **Undo that wire** button takes away the last wire the student drew in that loop; it stays while that wire can be undone, even once the power has stopped (a button let go). The smoke puffs once for each faulty wiring: pressing a button, a blinking pin or a switch turned off and on does not puff again until the faulty loop has been taken out and made again.

```yaml
- title: Light the launch pad
  moduleType: electronics
  ledBurnout: true
  availableComponents: [led, resistor, slide_switch]
  checks:
    - type: circuit_component_powered
      component: { type: led }
    - type: circuit_same_loop
      component: { type: led }
      with: { type: resistor }
      hint: Give the LED a resistor in its loop.
```

- **Nothing breaks for good.** It mends by itself once the power stops, or with a resistor in the loop, on either side of the LED. Nothing is saved: the pop is worked out from the board each time.
- **It needs a resistor (or a potentiometer) on every way round.** A motor or buzzer in the loop does not count, and a wire round the resistor pops the LED. Two LEDs may share one resistor.
- **Power has to reach it.** A switch that is off, a button not held or a program pin set low holds the pop back. It is cracked only while power is going through it: with the switch off again it looks whole, and pops again when power returns. RGB LEDs and LEDs driven from a Micro Controller pin pop too, so leave it off on boards that wire an LED straight to a pin.
- **Checks do not change.** A popped LED still counts as powered, so add a check that needs the resistor, as above; validation warns without one.
- **Give them a resistor.** It has to be on the board or in `availableComponents`.
- The tutor sees the same cracked LED and message live, without the button. It is off in sandboxes.
- In the Builder: **LEDs pop without a resistor**, under the board.

### Dark lamps show the break

On every Electronics task, tapping an LED that is not lit rings the place where its loop stops: a leg with no wire ("This end has no wire") or a slide switch that is off ("Off = a gap"). A **Check Circuit** that fails does the same for the first dark LED. A leg that may rightly be empty (a potentiometer's, a sensor's signal, an RGB colour, an LCD's SDA or SCL on a part in the loop) is never ringed. It never says where the wire should go, so hints can still do that. There is no field to set.

## Controls

`controls` holds the live, student-adjustable state of the interactive parts on the board, keyed by component id. It is separate from `props`, which holds the part's fixed configuration. Everything in `controls` is optional; an omitted entry falls back to the default in the table below, so `controls: {}` is a valid starting point for any board.

```yaml
controls:
  switch1: { closed: true }
  button1: { pressed: false }
  pot1: { value: 75 }
```

| Component type | Key | Values | Default when omitted |
|---|---|---|---|
| `slide_switch` | `closed` | `true` / `false` | `false` — the switch starts **open**, so a circuit through it is unpowered on load |
| `push_button` | `pressed` | `true` / `false` | `false` — at rest, so a circuit through it is unpowered on load |
| `transistor` | `baseHigh` | `true` / `false` | `false` — collector and emitter are not joined |
| `potentiometer` | `value` | `0`–`100` | falls back to `props.value`, then `50` |
| `sensor` | `value` | `0`–`100` | falls back to `props.value`, then `50` |
| `servo_motor` | `angle` | `0`–`180` degrees | falls back to `props.angle`, then `90` |

Only `closed === true` and `pressed === true` join a switch's or button's pins, so a demo board whose point is "the LED lights" starts dark until the student toggles the switch. That is usually what you want for a *Visual Fun Application* demo — the student sees the change happen. If the board should already be live the moment the task opens, set `closed: true` in the starter circuit's `controls` and say so in the explainer.

## MicroPython

Add a `microcontroller` component to the starter board to enable the MicroPython tab. The tab uses the same Python code editor as Python lessons, including syntax highlighting and editor behavior. Student code is saved inside the serialized circuit as `props.code` on the Micro Controller component, so reset, carry-through, stages, teacher live view, and local saving continue to work through the normal electronics circuit state. The editor shows block brackets like the Python editor; set `showBlocks: false` on the task to hide them (see [python.md](python.md)).

### Line hints

The Micro Controller's code takes the same `#> …` line hints as Python (see [python.md](python.md#line-hints)): a marker line gives its text to the next line, shown as an amber 💡 row under that line on the MicroPython tab, and is never part of the student's code (not saved, run, checked, carried or mirrored). Write them in `props.code` on the starter board, a stage's board or the complete board (and in the legacy `microcontroller.starterCode` / `microcontroller.code`); the classroom strips them from every board. `#@peek` and `#@count` marker lines are stripped too, but Electronics does not act on them yet (no name-tag panel or run counts); `#@lock` does work (below).

```yaml
starterCircuit:
  components:
    - id: microcontroller1
      type: microcontroller
      props:
        code: |
          from machine import Pin
          import time
          #> Pin 15 is where the LED wire goes
          led = Pin(15, Pin.OUT)
```

Tutors watching a student can also highlight or pin a line of the MicroPython code, as on Python: the highlight bar shows in the student window while its MicroPython tab is open, and the child sees the note on that line of their own MicroPython tab.

The runner executes MicroPython-style code through the existing Python runtime with a small `machine.Pin` and `utime.sleep_ms` shim. This supports common introductory snippets such as:

```python
from machine import Pin

led = Pin("GP0", Pin.OUT)
led.on()
print("Micro Controller running")
```

When a student runs MicroPython, `Pin` output values are sent to the circuit through a private GPIO protocol rather than through visible console output. A high GPIO pin acts like a 3.3V signal source referenced to the Micro Controller's `GND`; a low GPIO pin is tied to `GND`. The visual circuit updates while the program runs and stays in the final state after the run so students can see the result on the breadboard.

`print()` and `input()` work as on the Python screen. Printed lines show in the Output beside the board (under it on a phone, so the typing box has the full width), which opens by itself when a run prints, crashes or asks. `input("Name? ")` shows the question with a typing box under it; the answer is echoed and handed back to the program, and Stop clears the box. A watching tutor sees the output, the question and what the student is typing, read only, and the student's card says "Waiting for input".

### Locked lines

`#@lock` works on the Micro Controller's code as it does in Python (see [python.md](python.md#locked-lines-lock)): a `#@lock` line locks the next non-blank line on the MicroPython tab, so a slip can't break the given set-up lines. The marker is stripped from every board. `#@lock-values`, `#@lock-first`, `#@lock-last` and `#@slot` work too. The tutor's view of the student (StudentModal) and Go Live show the same locks; a sandbox has none. A task's `puzzle.noNewLines` (see [python.md](python.md#puzzle-rules-puzzle-and-the-max_lines-check)) applies on the MicroPython tab too: `puzzle: { noNewLines: true }` on an Electronics task stops the student adding lines to the Micro Controller's code. `puzzle.onlyEdit` does not lock anything yet, because it reads a Python starter (`starterCode` or a stage's `code`) and an Electronics task keeps its code on the board; use `#@lock` lines instead. Not on Electronics yet: the validator's warning when the complete board's code drops a locked line (Python and Turtle only), so check the complete board by hand.

```yaml
starterCircuit:
  components:
    - id: mc
      type: microcontroller
      props:
        code: |
          from machine import Pin
          #@lock
          red = Pin("GP0", Pin.OUT)
          #@lock
          key = Pin("GP4", Pin.IN, Pin.PULL_DOWN)

          red.on()
```

### What to change box (`copyCode`)

`copyCode` shows a read-only "What to change" box above the editor on the MicroPython tab, as on Python and Turtle: the lines the student types, which they can't copy or select. `copyAfter` (or `copyBefore`) names the line of the starter board's Micro Controller code the lines go after (or before); the box shows that line dimmed above them. The box opens with the task, folds to one line on a tap, and folds by itself the first time the check passes; a tap opens it again. It shows only on the MicroPython tab, so say in the explainer to open it. The tutor sees the same text on the student's card and can change it for the class or one student (**Type this out**), as on Python. Idea tabs (`copyIdeas`) are Python only.

```yaml
copyCode: |
  if key.value() == 1:
      engine.on()
  else:
      print("Safety is on")
copyAfter: green.on()
```

### Error help

When a MicroPython run crashes, the Output asks "Want some help with this?" under the error, and explains it in plain words with a hint ladder, as on Python and Turtle (the error's line is the line in the student's code). As on Python, a crash that the help explains holds back the check's hint. Only on the student's own run: not on a tutor's view or a broadcast.

### 16×2 I²C LCD

Add the **16×2 LCD (I²C)** from Outputs, then wire `VCC` to `3V3`, `GND` to `GND`, and `SDA`/`SCL` to two GPIO pins. The built-in `lcd1602` helper follows the familiar Arduino-style display calls while staying small enough for beginners:

```python
from lcd1602 import LCD1602

lcd = LCD1602(sda="GP0", scl="GP1")
lcd.init()
lcd.backlight()
lcd.print("Hello!")
lcd.setCursor(0, 1)
lcd.print("Headstart")
```

`clear()` empties both rows, `noBacklight()` turns off the simulated backlight, and each row holds up to 16 characters. Display commands affect only a powered LCD whose SDA and SCL wires reach the GPIO names passed to `LCD1602`.

`Pin.IN` reads are derived from the connected breadboard state. A signal pin wired to `3V3`, battery positive, or another high source reads `1`; a pin wired to `GND` or a low source reads `0`; a floating pin follows `Pin.PULL_UP` or `Pin.PULL_DOWN`. MicroPython `sleep` and `sleep_ms` calls poll the latest circuit controls, so button presses and switch changes can be observed inside common `while True` loops.

## Checks

Electronics checks evaluate from the current board state after circuit edits, simulation updates, or the Check Circuit action. The builder groups them as Safety, Part, Control, Connection, and Code checks, then stores the circuit-specific selector fields such as `component`, `control`, `from`, `to`, `includes`, and `with`. `feedbackChecks` use the same circuit check shapes and require a completion `check`. Use `show: on_idle` for guidance after a student pauses editing the circuit, or `show: after_attempt` for feedback after Check Circuit. `mode: nudge` shows guidance without failing; `incorrectChecks` is a legacy alias for blocking feedback.

```yaml
checks:
  - type: circuit_no_short
  - type: circuit_control_affects_power
    control: { type: slide_switch }
    component: { type: motor }
    hint: Put the switch in series so it controls the motor.
```

| Check type | Required fields | Meaning |
|---|---|---|
| `circuit_no_short` | none | Battery positive and negative are not directly connected. |
| `circuit_has_component` | `component` selector, optional `minCount` | At least one matching part exists on the board. |
| `circuit_component_powered` | `component` selector | A matching output part is powered/on. |
| `circuit_component_unpowered` | `component` selector | All matching parts are unpowered/off. |
| `circuit_control_affects_power` | `control` selector, `component` selector | Opening/closing a switch or button changes whether the target part is powered. |
| `circuit_path_exists` | `from`, `to` endpoints | A closed connection path exists between matching part pins. |
| `circuit_path_includes` | `from`, `to` endpoints, `includes` selector | A closed connection path exists and passes through a matching part. |
| `circuit_same_loop` | `component` selector, `with` selector | Both parts are in one loop from the battery and back, in any order. Switches and buttons count as closed. |

### Two parts in the same loop

Use `circuit_same_loop` when a part may go on either side of another, such as a switch before or
after the LED. The path checks follow the board from one pin to another, so they refuse a correct
board that has the parts the other way round or a switch that is off.

```yaml
checks:
  - type: circuit_same_loop
    component: { type: led }
    with: { type: slide_switch }
    hint: Put the switch in the same loop as the LED.
```

- **Passes** when one loop leaves a battery's positive, goes through both parts and comes back to
  its negative. A switch or button counts as closed whether or not it is on, and a transistor as
  conducting, so the answer does not change as the student presses things.
- **Fails** when the parts are on different parallel branches, when the loop is not finished, when a
  wire goes straight across either part, and when the battery is shorted (or would be with every
  switch on). A part shared by two branches is in a loop with the parts on each.
- A Micro Controller loop counts too: from a `GP` pin or `3V3` to `GND`, or from `3V3` to a `GP`
  pin. The program does not have to have run.
- It reads the wiring only: a backwards LED still passes. Add `circuit_component_powered` if the LED
  must light.
- With `type` alone, any matching pair passes. Name a part with `id` or `label` when the board has
  several. The two must be different parts.

Electronics tasks with a `microcontroller` component can also use the shared generic code checks — `code`, `code_contains`, `code_equals`, `code_matches_regex`, and their negated variants (`code_not_contains`, `code_not_equals`, `code_not_matches_regex`) — the same check types Python, HTML, and Arcade Kit lessons use. These evaluate against the Micro Controller's MicroPython source (`props.code`), not the serialized circuit, so authors can check for specific code patterns alongside circuit-shape checks. The Builder's check editor exposes this as a **Code** subject (alongside Safety, Part, Control, and Connection) with the same contains/equals/matches regex operators and wording used for Python and HTML code checks, so authors do not need to hand-edit lesson JSON/YAML to add one:

```yaml
checks:
  - type: circuit_has_component
    component: { type: microcontroller }
  - type: code
    operator: contains
    value: Pin("GP0", Pin.OUT)
```

If a board has more than one `microcontroller` component, code checks evaluate against the first one found.

Code checks read the MicroPython source whether the student presses **Check** or **Run** in the Code tab. Before September 2026, the Run path compared them against the serialized circuit instead, so checks with quotes such as `print("hi")` never matched after a Run.

**Demo boards** ("press Run and watch the LED blink") use `run_attempted`: it passes once the
student presses **Run** in the Code tab — even if the MicroPython errors, and when a `while True:`
program is stopped with **Stop**. `requireSuccess: true` also requires the run to finish without an
error (a forever loop never finishes, so don't combine the two). **Check Circuit** never passes it.
Run lives in the Code tab, which only exists when the board has a Micro Controller (or
`microcontroller.enabled: true`), so the validator warns about a `run_attempted` task without one.
It combines with circuit and code checks in a list, all evaluated on the same Run. Full reference:
[python.md](python.md#run-attempted-check-run_attempted).

```yaml
check:
  type: run_attempted
  hint: Press **Run** in the Code tab and watch the LED.
```

Selectors use component type and an optional label:

```yaml
component: { type: motor }
control: { type: slide_switch, label: Main switch }
includes: { type: resistor }
```

Endpoints use component type, pin, and an optional label:

```yaml
from: { type: battery, pin: positive }
to: { type: led, pin: anode }
```

## Minimal Example

```yaml
id: electronics-led-switch
type: composed
title: LED Switch Circuit
description: Wire an LED through a switch.
tasks:
  - title: Build the LED path
    moduleType: electronics
    moduleId: electronics-practice
    explainer: Connect the LED so it can be powered by the battery.
    availableComponents: [battery, led, resistor, slide_switch, terminal]
    starterCircuit:
      version: 1
      board: { type: half-breadboard, rows: 18, cols: 30 }
      components:
        - id: battery1
          type: battery
          label: Battery
          position: { row: 1, col: 1 }
          pins: [positive, negative]
          props: { voltage: 5 }
        - id: led1
          type: led
          label: LED
          position: { row: 4, col: 8 }
          pins: [anode, cathode]
          props: {}
      wires: []
      controls: {}
    checks:
      - type: circuit_no_short
      - type: circuit_component_powered
        component: { type: led }
```

The starter above is deliberately unwired: the student drags the parts together, and the `circuit_component_powered` check passes once the LED lights.

## Complete Example: a pre-wired demo board

A *Visual Fun Application* demo is the opposite case — the board arrives already built and the student operates it rather than building it, so every part is `locked: true` and the wires are populated. The student cannot take the circuit apart, but can still work its switches, buttons and dials. This is the shape to copy when a task should render a finished, working circuit:

```yaml
- title: A Switch Makes Something Happen
  moduleType: electronics
  priority: optional
  explainer: Flip the switch and watch the LED come on. 💡
  availableComponents: []
  starterCircuit: &demoBoard
    version: 1
    board: { type: half-breadboard, rows: 18, cols: 30 }
    components:
      - id: battery1
        type: battery
        label: Battery
        position: { row: 2, col: 2 }
        pins: [positive, negative]
        props: { voltage: 5 }
        locked: true
      - id: switch1
        type: slide_switch
        label: Switch
        position: { row: 2, col: 10 }
        pins: [a, b]
        props: {}
        locked: true
      - id: resistor1
        type: resistor
        label: Resistor
        position: { row: 8, col: 10 }
        pins: [a, b]
        props: { resistanceOhms: 330 }
        locked: true
      - id: led1
        type: led
        label: LED
        position: { row: 8, col: 2 }
        pins: [anode, cathode]
        props: { color: red }
        locked: true
    wires:
      - { id: w1, from: battery1.positive, to: switch1.a, color: '#ef4444', locked: true }
      - { id: w2, from: switch1.b, to: resistor1.a, color: '#ef4444', locked: true }
      - { id: w3, from: resistor1.b, to: led1.anode, color: '#ef4444', locked: true }
      - { id: w4, from: led1.cathode, to: battery1.negative, color: '#111827', locked: true }
    controls: {}
  codeStages:
    - role: starter
      label: Starter
      circuit: *demoBoard
```

Points worth copying:

- Wires are `componentId.pin` strings. This is the single most common way an electronics task silently fails.
- `starterCircuit` **and** `codeStages[0].circuit` both carry the board, so the student workspace and the Builder agree.
- `availableComponents: []` hides the parts palette. A locked demo board the student cannot edit should not offer parts to drag onto it.
- `controls: {}` leaves the switch open, so the LED starts dark and lights when the student flips it — that change *is* the demo.
- Components are spread across rows rather than all placed on `row: 1`, which otherwise crowds every part into a strip along the top edge of the board.
