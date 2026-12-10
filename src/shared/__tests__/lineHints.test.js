// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  anchorLineHints,
  chooseLineHints,
  getStageLineHints,
  getTaskLineHintSets,
  isLineHintSyntax,
  LINE_HINT_SYNTAXES,
  parseLineHints,
  stripLessonLineHints,
  stripLineHints,
  stripTaskLineHints,
} from '../lineHints.js'
import { getModuleDefinition, MODULE_TYPES } from '../../modules/definitions.js'

describe('line hint syntaxes', () => {
  it('knows the python and html marker syntaxes', () => {
    expect(LINE_HINT_SYNTAXES).toEqual(['python', 'html'])
    expect(isLineHintSyntax('python')).toBe(true)
    expect(isLineHintSyntax('html')).toBe(true)
    expect(isLineHintSyntax('scratch')).toBe(false)
    expect(isLineHintSyntax(null)).toBe(false)
  })

  it('is declared by the Python, Turtle, HTML and Electronics modules only', () => {
    const declared = Object.fromEntries(
      MODULE_TYPES.map((type) => [type, getModuleDefinition(type).capabilities.lineHints ?? null])
    )
    expect(Object.fromEntries(Object.entries(declared).filter(([, syntax]) => syntax))).toEqual({
      python: 'python',
      turtle: 'python',
      html: 'html',
      electronics: 'python',
    })
  })
})

describe('parseLineHints (python)', () => {
  it('removes a marker and attaches its text to the next line', () => {
    const result = parseLineHints(
      '#> Change the colour here\ncolour = "red"\nprint(colour)',
      'python'
    )
    expect(result.code).toBe('colour = "red"\nprint(colour)')
    expect(result.hints).toEqual([
      { line: 1, text: 'Change the colour here', target: 'colour = "red"' },
    ])
    expect(result.trailingMarker).toBe(false)
  })

  it('ignores the indentation of the marker and of the target line', () => {
    const code = 'for i in range(3):\n    #> Print i here\n    print(i)'
    const result = parseLineHints(code, 'python')
    expect(result.code).toBe('for i in range(3):\n    print(i)')
    expect(result.hints).toEqual([{ line: 2, text: 'Print i here', target: 'print(i)' }])
  })

  it('stacks consecutive markers onto the same line, in order', () => {
    const result = parseLineHints('#> First\n#> Second\nx = 1', 'python')
    expect(result.code).toBe('x = 1')
    expect(result.hints.map((hint) => [hint.line, hint.text])).toEqual([
      [1, 'First'],
      [1, 'Second'],
    ])
  })

  it('gives a trailing marker a new empty last line and flags it', () => {
    const result = parseLineHints('x = 1\ny = 2\n#> Add a print here', 'python')
    expect(result.code).toBe('x = 1\ny = 2\n')
    expect(result.hints).toEqual([{ line: 3, text: 'Add a print here', target: '' }])
    expect(result.trailingMarker).toBe(true)
  })

  it('reuses the final newline for a trailing marker rather than adding a second one', () => {
    const result = parseLineHints('x = 1\n#> Hint\n', 'python')
    expect(result.code).toBe('x = 1\n')
    expect(result.hints).toEqual([{ line: 2, text: 'Hint', target: '' }])
    expect(result.trailingMarker).toBe(true)
  })

  it('keeps CRLF line endings when a trailing marker adds the last line', () => {
    const result = parseLineHints('x = 1\r\n#> Hint\r\n', 'python')
    expect(result.code).toBe('x = 1\r\n')
    expect(result.hints[0].line).toBe(2)
  })

  it('handles a hint on an empty line (the place to write code)', () => {
    const result = parseLineHints(
      'name = "Sam"\n#> Write your print here\n\nprint("bye")',
      'python'
    )
    expect(result.code).toBe('name = "Sam"\n\nprint("bye")')
    expect(result.hints).toEqual([{ line: 2, text: 'Write your print here', target: '' }])
  })

  it('leaves ordinary comments alone', () => {
    const code = '# a normal comment\nx = 1  #> not a marker line'
    const result = parseLineHints(code, 'python')
    expect(result.code).toBe(code)
    expect(result.hints).toEqual([])
  })

  it('returns code without markers unchanged, byte for byte (CRLF included)', () => {
    const code = 'x = 1\r\ny = 2\r\n'
    expect(parseLineHints(code, 'python').code).toBe(code)
  })

  it('keeps CRLF on the kept lines when markers are removed', () => {
    const result = parseLineHints('#> Hint\r\nx = 1\r\ny = 2', 'python')
    expect(result.code).toBe('x = 1\r\ny = 2')
    expect(result.hints[0]).toEqual({ line: 1, text: 'Hint', target: 'x = 1' })
  })

  it('strips an empty marker but adds no hint for it', () => {
    const result = parseLineHints('#>\nx = 1', 'python')
    expect(result.code).toBe('x = 1')
    expect(result.hints).toEqual([])
  })

  it('treats code that is only markers as one empty line', () => {
    const result = parseLineHints('#> Start here', 'python')
    expect(result.code).toBe('')
    expect(result.hints).toEqual([{ line: 1, text: 'Start here', target: '' }])
    expect(result.trailingMarker).toBe(true)
  })

  it('does nothing for an unsupported language or non-string code', () => {
    expect(parseLineHints('#> Hint\nx', 'scratch')).toEqual({
      code: '#> Hint\nx',
      hints: [],
      trailingMarker: false,
      peek: null,
      locks: [],
      counts: [],
      countMissed: 0,
    })
    expect(parseLineHints(undefined, 'python').code).toBeUndefined()
  })

  it('does not treat HTML markers as Python markers', () => {
    expect(parseLineHints('<!--> Hint -->\nx = 1', 'python').hints).toEqual([])
  })
})

describe('parseLineHints (html)', () => {
  it('removes <!--> … --> marker lines and attaches them to the next line', () => {
    const code = '<body>\n  <!--> Add a heading here -->\n  <h1>Hi</h1>\n</body>'
    const result = parseLineHints(code, 'html')
    expect(result.code).toBe('<body>\n  <h1>Hi</h1>\n</body>')
    expect(result.hints).toEqual([{ line: 2, text: 'Add a heading here', target: '<h1>Hi</h1>' }])
  })

  it('leaves ordinary HTML comments alone', () => {
    const code = '<!-- a normal comment -->\n<p>Hi</p>'
    expect(parseLineHints(code, 'html')).toEqual({
      code,
      hints: [],
      trailingMarker: false,
      peek: null,
      locks: [],
      counts: [],
      countMissed: 0,
    })
  })

  it('does not treat Python markers as HTML markers', () => {
    expect(parseLineHints('#> Hint\n<p></p>', 'html').hints).toEqual([])
  })
})

describe('stripLineHints', () => {
  it('returns only the stripped code', () => {
    expect(stripLineHints('#> Hint\nx = 1', 'python')).toBe('x = 1')
    expect(stripLineHints('<!--> Hint -->\n<p></p>', 'html')).toBe('<p></p>')
  })
})

describe('anchorLineHints', () => {
  const hints = [{ line: 2, text: 'Change me', target: 'colour = "red"' }]

  it('keeps a hint on its own line when that line still matches', () => {
    expect(anchorLineHints('x = 1\ncolour = "red"', hints)).toEqual([
      { line: 2, text: 'Change me' },
    ])
  })

  it('matches the target line ignoring indentation', () => {
    expect(anchorLineHints('x = 1\n    colour = "red"  ', hints)).toEqual([
      { line: 2, text: 'Change me' },
    ])
  })

  it('re-anchors to the one line with the same trimmed text when lines have moved', () => {
    expect(anchorLineHints('a\nb\nc\ncolour = "red"', hints)).toEqual([
      { line: 4, text: 'Change me' },
    ])
  })

  it('drops the hint when the target line is gone', () => {
    expect(anchorLineHints('x = 1\ncolour = "blue"', hints)).toEqual([])
  })

  it('drops the hint when several lines match and none is at its own line', () => {
    expect(anchorLineHints('colour = "red"\nx\ncolour = "red"', hints)).toEqual([])
  })

  it('accepts an array of lines', () => {
    expect(anchorLineHints(['x', 'colour = "red"'], hints)).toEqual([
      { line: 2, text: 'Change me' },
    ])
  })
})

describe('chooseLineHints', () => {
  const starter = [{ line: 1, text: 'Starter hint', target: 'x = 1' }]
  const stage = [
    { line: 1, text: 'Stage hint A', target: 'x = 1' },
    { line: 2, text: 'Stage hint B', target: 'y = 2' },
  ]

  it('picks the set with the most hints that anchor', () => {
    expect(chooseLineHints('x = 1\ny = 2', [starter, stage])).toEqual([
      { line: 1, text: 'Stage hint A' },
      { line: 2, text: 'Stage hint B' },
    ])
  })

  it('prefers the earlier set on a tie', () => {
    expect(chooseLineHints('x = 1', [starter, stage])).toEqual([{ line: 1, text: 'Starter hint' }])
  })

  it('returns [] when nothing anchors or there are no sets', () => {
    expect(chooseLineHints('z = 3', [starter, stage])).toEqual([])
    expect(chooseLineHints('x = 1', null)).toEqual([])
  })
})

describe('stripTaskLineHints', () => {
  it('strips starter code and code stages and records their hint sets, starter first', () => {
    const task = {
      id: 1,
      starterCode: 'legacy = 1',
      codeStages: [
        { label: 'Support', role: 'support', code: '#> Support hint\nb = 2' },
        { label: 'Starter', role: 'starter', code: '#> Starter hint\na = 1' },
      ],
    }
    const result = stripTaskLineHints(task, 'python')
    expect(result).not.toBe(task)
    expect(result.codeStages.map((stage) => stage.code)).toEqual(['b = 2', 'a = 1'])
    expect(result.starterCode).toBe('legacy = 1')
    expect(result.lineHintSets).toEqual([
      {
        source: 'starter',
        stageIndex: 1,
        file: null,
        hints: [{ line: 1, text: 'Starter hint', target: 'a = 1' }],
      },
      {
        source: 'stage',
        stageIndex: 0,
        file: null,
        hints: [{ line: 1, text: 'Support hint', target: 'b = 2' }],
      },
    ])
    expect(task.codeStages[0].code).toBe('#> Support hint\nb = 2')
  })

  it('strips HTML files per file', () => {
    const task = {
      id: 1,
      starterFiles: [
        { name: 'index.html', type: 'html', content: '<!--> Heading -->\n<h1></h1>' },
        { name: 'style.css', type: 'css', content: 'h1 {}' },
      ],
    }
    const result = stripTaskLineHints(task, 'html')
    expect(result.starterFiles[0]).toEqual({
      name: 'index.html',
      type: 'html',
      content: '<h1></h1>',
    })
    expect(result.starterFiles[1]).toBe(task.starterFiles[1])
    expect(getTaskLineHintSets(result, 'index.html')).toEqual([
      [{ line: 1, text: 'Heading', target: '<h1></h1>' }],
    ])
    expect(getTaskLineHintSets(result, 'style.css')).toEqual([])
    expect(getTaskLineHintSets(result)).toEqual([])
  })

  it('strips the legacy complete code and exposes its hints as the complete stage', () => {
    const result = stripTaskLineHints(
      { id: 1, starterCode: '#> Start\nx = 1', completeCode: '#> Done\nx = 2' },
      'python'
    )
    expect(result.completeCode).toBe('x = 2')
    expect(getStageLineHints(result, 'complete')).toEqual([
      { line: 1, text: 'Done', target: 'x = 2' },
    ])
    expect(getStageLineHints(result, 0)).toEqual([])
  })

  it('returns the same task when it has no markers, and is safe to run twice', () => {
    const plain = { id: 1, starterCode: 'x = 1' }
    expect(stripTaskLineHints(plain, 'python')).toBe(plain)

    const once = stripTaskLineHints({ id: 1, starterCode: '#> Hint\nx = 1' }, 'python')
    const twice = stripTaskLineHints(once, 'python')
    expect(twice).toBe(once)
    expect(getTaskLineHintSets(twice)).toHaveLength(1)
  })

  it('does not add undefined fields the task did not have', () => {
    const result = stripTaskLineHints({ id: 1, codeStages: [{ code: '#> H\nx' }] }, 'python')
    expect(Object.keys(result).sort()).toEqual(['codeStages', 'id', 'lineHintSets'])
  })

  it('leaves the task untouched without a marker syntax', () => {
    const task = { id: 1, starterCode: '#> Hint\nx = 1' }
    expect(stripTaskLineHints(task, null)).toBe(task)
    expect(stripTaskLineHints(task, 'arcade')).toBe(task)
  })
})

describe('stripTaskLineHints (Electronics boards)', () => {
  const pico = (code) => ({
    id: 'mcu1',
    type: 'microcontroller',
    props: { boardType: 'MicroPython', code },
  })
  const board = (code) => ({ components: [pico(code)], wires: [] })
  const AUTHORED = 'from machine import Pin\n#> Pin 15 drives the LED\nled = Pin(15, Pin.OUT)'
  const SHOWN = 'from machine import Pin\nled = Pin(15, Pin.OUT)'
  const HINT = { line: 2, text: 'Pin 15 drives the LED', target: 'led = Pin(15, Pin.OUT)' }

  it("strips the Micro Controller's code on every board and lists the hints", () => {
    const task = {
      id: 1,
      microcontroller: { enabled: true, starterCode: AUTHORED },
      starterCircuit: board(AUTHORED),
      completeCircuit: board(`${AUTHORED}\nled.value(1)`),
      codeStages: [
        { label: 'Starter', role: 'starter', circuit: board(AUTHORED) },
        { label: 'Support 1', role: 'support', code: '' },
      ],
    }
    const result = stripTaskLineHints(task, 'python')
    expect(result.codeStages[0].circuit.components[0].props.code).toBe(SHOWN)
    expect(result.codeStages[1]).toBe(task.codeStages[1])
    expect(result.starterCircuit.components[0].props.code).toBe(SHOWN)
    expect(result.completeCircuit.components[0].props.code).toBe(`${SHOWN}\nled.value(1)`)
    expect(result.microcontroller).toEqual({ enabled: true, starterCode: SHOWN })
    expect(JSON.stringify(result)).not.toContain('#>')
    expect(getTaskLineHintSets(result)).toEqual([[HINT], [HINT], [HINT], [HINT]])
    expect(result.lineHintSets.map((set) => set.source)).toEqual([
      'starter',
      'starter',
      'starter',
      'complete',
    ])
    // The authored task is untouched, and stripping twice changes nothing more.
    expect(task.starterCircuit.components[0].props.code).toBe(AUTHORED)
    expect(stripTaskLineHints(result, 'python')).toBe(result)
  })

  it("strips an older board's microcontroller code, listing one program kept twice once", () => {
    const old = { components: [], microcontroller: { code: AUTHORED, starterCode: AUTHORED } }
    const result = stripTaskLineHints({ id: 1, starterCircuit: old }, 'python')
    expect(result.starterCircuit.microcontroller).toEqual({ code: SHOWN, starterCode: SHOWN })
    expect(getTaskLineHintSets(result)).toEqual([[HINT]])
  })

  it('adds no keys a board did not have', () => {
    const result = stripTaskLineHints({ id: 1, starterCircuit: board(AUTHORED) }, 'python')
    expect(Object.keys(result.starterCircuit).sort()).toEqual(['components', 'wires'])
    const old = { microcontroller: { code: AUTHORED } }
    const stripped = stripTaskLineHints({ id: 1, starterCircuit: old }, 'python')
    expect(stripped.starterCircuit).toEqual({ microcontroller: { code: SHOWN } })
    expect(Object.keys(stripped.starterCircuit.microcontroller)).toEqual(['code'])
  })

  it('leaves a board without markers, or with no line-hint syntax, as it is', () => {
    const task = { id: 1, starterCircuit: board(SHOWN), codeStages: [{ circuit: board(SHOWN) }] }
    expect(stripTaskLineHints(task, 'python')).toBe(task)
    const marked = { id: 1, starterCircuit: board(AUTHORED) }
    expect(stripTaskLineHints(marked, null)).toBe(marked)
  })

  it("strips a lesson's sandbox starter board too", () => {
    const lesson = { id: 'l', tasks: [], sandboxStarterCircuit: board(AUTHORED) }
    const result = stripLessonLineHints(lesson, () => 'python', 'python')
    expect(result.sandboxStarterCircuit.components[0].props.code).toBe(SHOWN)
    expect(stripLessonLineHints(lesson, () => null, null)).toBe(lesson)
  })
})

describe('stripLessonLineHints', () => {
  it('strips each task with the syntax it is given, including subtasks', () => {
    const lesson = {
      id: 'l',
      type: 'composed',
      tasks: [
        { id: 1, moduleType: 'python', starterCode: '#> Py\nx = 1' },
        {
          type: 'group',
          title: 'G',
          subtasks: [
            {
              id: 2,
              moduleType: 'html',
              starterFiles: [{ name: 'index.html', content: '<!--> Html -->\n<p></p>' }],
            },
          ],
        },
        { id: 3, moduleType: 'scratch', starterCode: '#> left alone' },
        { id: 4, taskType: 'information', explainer: '#> not code' },
      ],
    }
    const syntaxByType = { python: 'python', html: 'html' }
    const result = stripLessonLineHints(lesson, (task) => syntaxByType[task.moduleType] ?? null)
    expect(result.tasks[0].starterCode).toBe('x = 1')
    expect(result.tasks[1].subtasks[0].starterFiles[0].content).toBe('<p></p>')
    expect(result.tasks[2]).toBe(lesson.tasks[2])
    expect(result.tasks[3]).toBe(lesson.tasks[3])
    expect(lesson.tasks[0].starterCode).toBe('#> Py\nx = 1')
  })

  it("strips the lesson's sandbox starter", () => {
    const result = stripLessonLineHints(
      { type: 'python', sandboxStarter: '#> Play\nx = 1', tasks: [] },
      () => 'python',
      'python'
    )
    expect(result.sandboxStarter).toBe('x = 1')
    const html = stripLessonLineHints(
      { type: 'html', sandboxStarterFiles: [{ name: 'a.html', content: '<!--> Hi -->\n<p>' }] },
      () => null,
      'html'
    )
    expect(html.sandboxStarterFiles[0].content).toBe('<p>')
  })

  it('returns the same lesson when nothing has markers', () => {
    const lesson = { type: 'python', tasks: [{ id: 1, starterCode: 'x = 1' }] }
    expect(stripLessonLineHints(lesson, () => 'python')).toBe(lesson)
    expect(stripLessonLineHints(null, () => 'python')).toBeNull()
  })
})

describe('parseLineHints inside Python triple-quoted strings', () => {
  it('keeps a #> maze row inside a triple-quoted string as code', () => {
    const code = [
      'import turtle',
      '#> Draw your maze',
      'turtle.course_map("""',
      '#####',
      '#>.G#',
      '#####',
      '""")',
      '#> Drive it',
      '',
    ].join('\n')
    const parsed = parseLineHints(code, 'python')
    expect(parsed.code).toBe('import turtle\nturtle.course_map("""\n#####\n#>.G#\n#####\n""")\n')
    expect(parsed.hints.map((hint) => hint.text)).toEqual(['Draw your maze', 'Drive it'])
    expect(parsed.hints[0].line).toBe(2)
  })

  it('reads markers again after the string closes, for both quote styles and one-line strings', () => {
    const code = ["a = '''", '#> not a hint', "'''", 'b = """x"""', '#> a hint', 'c = 1'].join('\n')
    const parsed = parseLineHints(code, 'python')
    expect(parsed.code).toBe(["a = '''", '#> not a hint', "'''", 'b = """x"""', 'c = 1'].join('\n'))
    expect(parsed.hints).toEqual([{ line: 5, text: 'a hint', target: 'c = 1' }])
  })

  it('ignores triple quotes inside comments and single-quoted strings', () => {
    const code = ['s = \'"""\'  # also """ here', '#> hint', 'x = 1'].join('\n')
    expect(parseLineHints(code, 'python').hints).toEqual([
      { line: 2, text: 'hint', target: 'x = 1' },
    ])
  })
})
