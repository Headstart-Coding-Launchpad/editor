import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import QuizTask from '../QuizTask'
import * as legacy from '../../../test/fixtures/legacyActivityTasks'
import {
  fitScratchQuizScale,
  OPTION_COLOURS,
  OPTION_VERDICT_COLOURS,
  shrinkToFit,
} from '../quiz/quizUtils'

const MULTIPLE_CHOICE_TASK = {
  title: 'Pick one',
  taskType: 'quiz',
  quizType: 'multiple_choice',
  options: [
    { id: 'a', text: 'Arrays' },
    { id: 'b', text: 'Loops' },
  ],
}

const MULTILINE_MULTIPLE_CHOICE_TASK = {
  title: 'Pick output',
  taskType: 'quiz',
  quizType: 'multiple_choice',
  options: [
    { id: 'a', text: '`sunny\nall week`' },
    { id: 'b', text: '`sunny\\n all week`' },
  ],
}

const SCRATCH_STACK_MULTIPLE_CHOICE_TASK = {
  title: 'Pick the stack',
  taskType: 'quiz',
  quizType: 'multiple_choice',
  options: [
    {
      id: 'a',
      text: '```scratch\nsay [Hello!] for (2) seconds\nsay [Goodbye!] for (2) seconds\n```',
    },
    { id: 'b', text: '`scratch:say [Hello!] for (2) seconds`' },
  ],
}

const FENCED_CODE_MULTIPLE_CHOICE_TASK = {
  title: 'Pick the print statement',
  taskType: 'quiz',
  quizType: 'multiple_choice',
  options: [
    { id: 'a', text: '```python\nprint("hi")\n```' },
    { id: 'b', text: "```python\nprint('bye')\n```" },
  ],
}

const IMAGE_QUESTION_TASK = {
  ...MULTIPLE_CHOICE_TASK,
  title: 'Image question',
  explainer: 'What does this show?\n\n![diagram](diagram.png)',
}

const MATCH_TASK = {
  title: 'Match parts',
  taskType: 'quiz',
  quizType: 'match',
  pairs: [
    { id: 'cpu', prompt: 'CPU', answer: 'Processes instructions' },
    { id: 'ram', prompt: 'RAM', answer: 'Temporary memory' },
  ],
}

const FILL_DRAG_TASK = {
  title: 'Fill drag',
  taskType: 'quiz',
  quizType: 'fill_blank',
  mode: 'drag',
  text: 'A ___ repeats code.',
  blanks: [{ id: 'loop', answer: 'loop' }],
  distractors: [{ id: 'd1', text: 'variable' }],
}

const FILL_TYPE_TASK = {
  title: 'Fill type',
  taskType: 'quiz',
  quizType: 'fill_blank',
  mode: 'type',
  text: 'Use ___ to print text.',
  blanks: [{ id: 'print', answer: 'print' }],
}

const SHORT_ANSWER_TASK = {
  title: 'Explain it',
  taskType: 'quiz',
  quizType: 'short_answer',
}

function closestOutlinedElement(text) {
  let element = screen.getByText(text)
  while (element && !element.style?.borderColor) {
    element = element.parentElement
  }
  return element
}

function closestElementWithFontSize(text) {
  let element = screen.getByText(text)
  while (element && !element.style?.fontSize) {
    element = element.parentElement
  }
  return element
}

describe('QuizTask multiple choice', () => {
  it('renders each answer as a radio option and publishes a selection', async () => {
    const user = userEvent.setup()
    const onSelectAnswer = vi.fn()

    render(<QuizTask task={MULTIPLE_CHOICE_TASK} onSelectAnswer={onSelectAnswer} />)

    const arrays = screen.getByRole('radio', { name: /arrays/i })
    const loops = screen.getByRole('radio', { name: /loops/i })
    expect(arrays).toHaveAttribute('aria-checked', 'false')
    expect(loops).toHaveAttribute('aria-checked', 'false')

    await user.click(loops)

    expect(onSelectAnswer).toHaveBeenCalledWith('b')
  })

  it('highlights the selected answer without enlarging its grid cell', () => {
    render(<QuizTask task={MULTIPLE_CHOICE_TASK} selectedAnswer="b" />)

    const arrays = screen.getByRole('radio', { name: /arrays/i })
    const loops = screen.getByRole('radio', { name: /loops/i })

    expect(loops).toHaveAttribute('aria-checked', 'true')
    expect(loops.style.boxShadow).toContain('inset')
    expect(loops.style.transform).toBe('')
    expect(loops.style.fontSize).toBe(arrays.style.fontSize)
  })

  it('keeps question images compact, never caps or shrinks the question panel, and renders larger quiz question text', () => {
    render(<QuizTask task={IMAGE_QUESTION_TASK} showQuestion />)

    const image = screen.getByRole('img', { name: /diagram/i })
    const questionPanel = screen.getByText('Image question').parentElement
    const questionTextWrap = closestElementWithFontSize(/what does this show/i)

    // Up to 240px, shrinking with the question's Scratch zoom when the quiz is fitted (14 Dec).
    expect(image.style.maxHeight).toBe(
      'calc(min(240px, 32vh) * var(--quiz-question-zoom, 1.35) / 1.35)'
    )
    expect(questionPanel.style.maxHeight).toBe('')
    expect(questionPanel.style.flexShrink).toBe('0')
    expect(questionTextWrap.style.fontSize).toBe('17.25px')
  })

  it('falls back to "Question" in the question bar when the task has no title', () => {
    render(<QuizTask task={{ ...IMAGE_QUESTION_TASK, title: undefined }} showQuestion />)

    expect(screen.getByText('Question')).toBeInTheDocument()
  })

  it('preserves real and escaped newlines in answer option code', () => {
    const { container } = render(<QuizTask task={MULTILINE_MULTIPLE_CHOICE_TASK} />)
    const codeElements = Array.from(container.querySelectorAll('code'))

    expect(codeElements.map((code) => code.textContent)).toEqual(
      expect.arrayContaining(['sunny\nall week', 'sunny\n all week'])
    )
    expect(codeElements.map((code) => code.style.whiteSpace)).toEqual(
      expect.arrayContaining(['pre-wrap'])
    )
  })

  it('renders fenced Scratch stacks as block content inside an answer option', () => {
    const { container } = render(<QuizTask task={SCRATCH_STACK_MULTIPLE_CHOICE_TASK} />)

    expect(container.querySelector('[data-scratch-stack="true"]')).toBeInTheDocument()
    expect(container.querySelector('[data-scratch-stack="true"]')).toHaveTextContent(
      'say [Hello!] for (2) seconds'
    )
    expect(container.querySelector('[data-scratch-quiz-scale="stack"]')).toHaveStyle({
      transform: 'scale(1.5)',
    })
  })

  it('enlarges inline Scratch answer blocks without changing ordinary options', () => {
    const task = {
      ...MULTIPLE_CHOICE_TASK,
      options: [
        { id: 'a', text: '`scratch:say [Hello!] for (2) seconds`' },
        { id: 'b', text: 'Two seconds' },
      ],
    }
    const { container } = render(<QuizTask task={task} />)

    expect(container.querySelector('[data-scratch-quiz-scale="inline"]')).toHaveStyle({
      transform: 'scale(1.5)',
      fontSize: `${13 / 0.82}px`,
    })
  })

  it('reduces the Scratch quiz scale to fit narrower answer cards', () => {
    expect(
      fitScratchQuizScale({
        preferredScale: 1.5,
        availableWidth: 300,
        availableHeight: 200,
        contentWidth: 400,
        contentHeight: 100,
      })
    ).toBeCloseTo(0.73, 2)
  })

  it('leaves the options scale at 1 when everything already fits', () => {
    const setScale = vi.fn()
    const scale = shrinkToFit({ setScale, isOverflowing: () => false })

    expect(scale).toBe(1)
    expect(setScale).toHaveBeenCalledTimes(1)
    expect(setScale).toHaveBeenCalledWith(1)
  })

  it('steps the options scale down until the content fits', () => {
    const setScale = vi.fn()
    let stillOverflowing = true
    const isOverflowing = vi.fn(() => stillOverflowing)

    const scale = shrinkToFit({
      setScale: (value) => {
        setScale(value)
        if (value <= 0.9) stillOverflowing = false
      },
      isOverflowing,
      minScale: 0.65,
      step: 0.05,
    })

    expect(scale).toBeCloseTo(0.9, 5)
    expect(setScale).toHaveBeenLastCalledWith(scale)
  })

  it('never shrinks the options past the configured floor', () => {
    const setScale = vi.fn()

    const scale = shrinkToFit({
      setScale,
      isOverflowing: () => true,
      minScale: 0.65,
      step: 0.05,
    })

    expect(scale).toBe(0.65)
    expect(setScale).toHaveBeenLastCalledWith(0.65)
  })

  it('shrinks fenced code-block answers along with the rest of the option when answers overflow', () => {
    const clientHeightDescriptor = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'clientHeight'
    )
    const scrollHeightDescriptor = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'scrollHeight'
    )
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 100 })
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, value: 400 })

    try {
      const { container } = render(<QuizTask task={FENCED_CODE_MULTIPLE_CHOICE_TASK} />)
      const codeBlock = container.querySelector('pre')

      expect(parseFloat(codeBlock.style.fontSize)).toBeLessThan(14 * 1.2)
    } finally {
      if (clientHeightDescriptor)
        Object.defineProperty(HTMLElement.prototype, 'clientHeight', clientHeightDescriptor)
      else delete HTMLElement.prototype.clientHeight
      if (scrollHeightDescriptor)
        Object.defineProperty(HTMLElement.prototype, 'scrollHeight', scrollHeightDescriptor)
      else delete HTMLElement.prototype.scrollHeight
    }
  })

  it('only watches the options frame for resize, not the grid it resizes itself (avoids a shrink/scrollbar feedback loop)', () => {
    const observed = []
    const originalResizeObserver = globalThis.ResizeObserver
    globalThis.ResizeObserver = class {
      observe(el) {
        observed.push(el)
      }
      disconnect() {}
    }

    try {
      render(<QuizTask task={MULTIPLE_CHOICE_TASK} />)
      expect(observed).toHaveLength(1)
    } finally {
      globalThis.ResizeObserver = originalResizeObserver
    }
  })

  it('supports keyboard selection for answer options', async () => {
    const user = userEvent.setup()
    const onSelectAnswer = vi.fn()
    render(<QuizTask task={MULTIPLE_CHOICE_TASK} onSelectAnswer={onSelectAnswer} />)

    const loops = screen.getByRole('radio', { name: /loops/i })
    loops.focus()
    await user.keyboard('{Enter}')

    expect(onSelectAnswer).toHaveBeenCalledWith('b')
  })
})

describe('QuizTask drag-and-drop feedback', () => {
  it('shows a red outline immediately when a match tile is in the wrong slot', () => {
    render(<QuizTask task={MATCH_TASK} selectedAnswer={{ cpu: 'ram' }} />)

    const wrongSlot = closestOutlinedElement('Temporary memory')

    expect(wrongSlot).toHaveStyle({ borderColor: '#dc2626' })
  })

  it('shows a green outline immediately when a match tile is in the correct slot', () => {
    render(<QuizTask task={MATCH_TASK} selectedAnswer={{ cpu: 'cpu' }} />)

    const correctSlot = closestOutlinedElement('Processes instructions')

    expect(correctSlot).toHaveStyle({ borderColor: '#16a34a' })
  })

  it('shows red and green outlines immediately for fill-blank drag answers', () => {
    const { rerender } = render(<QuizTask task={FILL_DRAG_TASK} selectedAnswer={{ loop: 'd1' }} />)

    expect(closestOutlinedElement('variable')).toHaveStyle({ borderColor: '#dc2626' })

    rerender(<QuizTask task={FILL_DRAG_TASK} selectedAnswer={{ loop: 'loop' }} />)

    expect(closestOutlinedElement('loop')).toHaveStyle({ borderColor: '#16a34a' })
  })

  it('shows red and green outlines immediately for typed fill-blank answers', () => {
    const { rerender } = render(
      <QuizTask task={FILL_TYPE_TASK} selectedAnswer={{ print: 'prin' }} />
    )

    expect(screen.getByPlaceholderText('...')).toHaveStyle({ borderColor: '#dc2626' })

    rerender(<QuizTask task={FILL_TYPE_TASK} selectedAnswer={{ print: 'PRINT' }} />)

    expect(screen.getByPlaceholderText('...')).toHaveStyle({ borderColor: '#16a34a' })
  })
})

describe('QuizTask short answer', () => {
  it('preserves submitted answer line breaks in the rendered answer', () => {
    render(
      <QuizTask task={SHORT_ANSWER_TASK} selectedAnswer={'first line\nsecond line'} submitted />
    )

    const answer = screen.getByText(
      (_, element) =>
        element?.tagName === 'STRONG' && element.textContent === 'first line\nsecond line'
    )

    expect(answer).toHaveStyle({ whiteSpace: 'pre-wrap' })
  })
})

// The defect this guards: answer options were coloured from a four-entry palette
// indexed by grid position, and the same palette supplied the selected-state fill.
// Two of its entries were the app's verdict colours, so selecting the option in
// position 2 rendered a card identical to a wrong answer, and position 4 one
// identical to the revealed correct answer.
describe('QuizTask multiple choice answer colours', () => {
  const FOUR_OPTION_TASK = {
    title: 'Pick one',
    taskType: 'quiz',
    quizType: 'multiple_choice',
    options: [
      { id: 'a', text: 'Alpha' },
      { id: 'b', text: 'Bravo' },
      { id: 'c', text: 'Charlie' },
      { id: 'd', text: 'Delta' },
    ],
    check: { type: 'answer_equals', value: 'a' },
  }

  const VERDICT_COLOURS = ['var(--colour-success-edge)', 'var(--colour-error-edge)']

  it('gives each option its own colour, and none of them a verdict colour', () => {
    render(<QuizTask task={FOUR_OPTION_TASK} />)
    const backgrounds = screen
      .getAllByRole('radio')
      .map((el) => el.style.background || el.style.backgroundColor)
    expect(new Set(backgrounds).size).toBe(4)
    VERDICT_COLOURS.forEach((verdict) => expect(backgrounds).not.toContain(verdict))
  })

  it('renders options in the authored order rather than shuffling them', () => {
    const letters = () =>
      screen.getAllByRole('radio').map((el) => el.textContent.trim()[0].toLowerCase())
    const { unmount } = render(<QuizTask task={FOUR_OPTION_TASK} />)
    expect(letters()).toEqual(['a', 'b', 'c', 'd'])
    unmount()
    render(<QuizTask task={FOUR_OPTION_TASK} />)
    expect(letters()).toEqual(['a', 'b', 'c', 'd'])
  })

  it('never renders a verdict colour before submission, at any position', async () => {
    const user = userEvent.setup()
    for (const position of [0, 1, 2, 3]) {
      const { unmount } = render(<QuizTask task={FOUR_OPTION_TASK} />)
      const options = screen.getAllByRole('radio')
      await user.click(options[position])
      const backgrounds = screen
        .getAllByRole('radio')
        .map((el) => el.style.background || el.style.backgroundColor)
      VERDICT_COLOURS.forEach((verdict) => expect(backgrounds).not.toContain(verdict))
      unmount()
    }
  })

  // The original defect in one assertion: OPTION_COLOURS[1].active was the isWrong red and
  // [3].active the isCorrect green, so a selected card was byte-identical to a judged one.
  it('keeps every option fill, resting and selected, clear of both verdict fills', () => {
    const verdicts = [
      OPTION_VERDICT_COLOURS.correct.background,
      OPTION_VERDICT_COLOURS.wrong.background,
    ]
    OPTION_COLOURS.forEach((colour) => {
      expect(verdicts).not.toContain(colour.background)
      expect(verdicts).not.toContain(colour.active)
      expect(verdicts).not.toContain(colour.border)
    })
    expect(OPTION_VERDICT_COLOURS.correct.background).not.toBe(
      OPTION_VERDICT_COLOURS.wrong.background
    )
  })

  it('reserves the verdict colours for a revealed answer', () => {
    render(
      <QuizTask
        task={FOUR_OPTION_TASK}
        selectedAnswer="b"
        submitted
        disabled
        checkPassed={false}
        showCorrectAnswer
      />
    )
    const byLetter = Object.fromEntries(
      screen
        .getAllByRole('radio')
        .map((el) => [
          el.textContent.trim()[0].toLowerCase(),
          el.style.background || el.style.backgroundColor,
        ])
    )
    expect(byLetter.a).toBe('var(--colour-success-edge)')
    expect(byLetter.b).toBe('var(--colour-error-edge)')
  })
})

// Phase 0 characterisation (docs/architecture/modular-activities-plan.md step 0.3):
// the exact onSelectAnswer(answer, passedOverride) arguments each sub-type emits.
// passedOverride: undefined = "evaluate task.check", null = "in progress, just
// mirror it", boolean = the component already marked it. useStudentCodeState's
// handleQuizSelect branches on exactly these three shapes.
describe('characterisation: QuizTask onSelectAnswer per legacy fixture', () => {
  it('multiple_choice emits only the option id', async () => {
    const user = userEvent.setup()
    const onSelectAnswer = vi.fn()
    render(<QuizTask task={legacy.MULTIPLE_CHOICE_TASK} onSelectAnswer={onSelectAnswer} />)
    await user.click(screen.getByRole('radio', { name: /input\(\)/ }))
    expect(onSelectAnswer.mock.calls).toEqual([['b']])
  })

  it('match emits (state, null) while incomplete and (state, allCorrect) once every pair is placed', async () => {
    const user = userEvent.setup()
    const onSelectAnswer = vi.fn()
    const { rerender } = render(
      <QuizTask
        task={legacy.MATCH_TASK}
        selectedAnswer='{"p1":"p1"}'
        onSelectAnswer={onSelectAnswer}
      />
    )
    await user.click(screen.getByRole('button', { name: 'Counts items' }))
    await user.click(screen.getAllByText('Tap to place')[0])
    expect(onSelectAnswer).toHaveBeenLastCalledWith({ p1: 'p1', p2: 'p3' }, null)

    rerender(
      <QuizTask
        task={legacy.MATCH_TASK}
        selectedAnswer={{ p1: 'p1', p2: 'p2' }}
        onSelectAnswer={onSelectAnswer}
      />
    )
    await user.click(screen.getByRole('button', { name: 'Counts items' }))
    await user.click(screen.getByText('Tap to place'))
    expect(onSelectAnswer).toHaveBeenLastCalledWith({ p1: 'p1', p2: 'p2', p3: 'p3' }, true)
  })

  it('fill_blank drag emits tile ids, with allCorrect false once full but wrong', async () => {
    const user = userEvent.setup()
    const onSelectAnswer = vi.fn()
    render(
      <QuizTask
        task={legacy.FILL_BLANK_DRAG_TASK}
        selectedAnswer={{ b1: 'b1' }}
        onSelectAnswer={onSelectAnswer}
      />
    )
    await user.click(screen.getByRole('button', { name: 'len' }))
    await user.click(screen.getByText('Tap to place'))
    expect(onSelectAnswer.mock.calls).toEqual([[{ b1: 'b1', b2: 'd1' }, false]])
  })

  it('fill_blank type emits (state, null) per edit and (state, allCorrect) on Submit', async () => {
    const onSelectAnswer = vi.fn()
    const { rerender } = render(
      <QuizTask
        task={legacy.FILL_BLANK_TYPE_TASK}
        selectedAnswer=""
        onSelectAnswer={onSelectAnswer}
      />
    )
    expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled()
    fireEvent.change(screen.getByPlaceholderText('...'), { target: { value: 'LOOP ' } })
    expect(onSelectAnswer).toHaveBeenLastCalledWith({ t1: 'LOOP ' }, null)

    rerender(
      <QuizTask
        task={legacy.FILL_BLANK_TYPE_TASK}
        selectedAnswer='{"t1":"LOOP "}'
        onSelectAnswer={onSelectAnswer}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(onSelectAnswer).toHaveBeenLastCalledWith({ t1: 'LOOP ' }, true)
  })

  it('short_answer emits the trimmed text only, with no passedOverride', async () => {
    const user = userEvent.setup()
    const onSelectAnswer = vi.fn()
    render(<QuizTask task={legacy.SHORT_ANSWER_TASK} onSelectAnswer={onSelectAnswer} />)
    await user.type(screen.getByPlaceholderText('Type your answer here…'), '  It shows text  ')
    // Typing is local state only: nothing is emitted until Submit.
    expect(onSelectAnswer).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Submit Answer' }))
    expect(onSelectAnswer.mock.calls).toEqual([['It shows text']])
  })

  it('short_answer reports the unsubmitted text as a draft, never as an answer', () => {
    const onSelectAnswer = vi.fn()
    const onDraftChange = vi.fn()
    render(
      <QuizTask
        task={legacy.OPEN_SHORT_ANSWER_TASK}
        selectedAnswer="Old answer"
        onSelectAnswer={onSelectAnswer}
        onDraftChange={onDraftChange}
      />
    )
    const box = screen.getByPlaceholderText('Type your answer here…')
    fireEvent.change(box, { target: { value: 'I learned loops' } })
    expect(onDraftChange).toHaveBeenLastCalledWith('I learned loops')
    // Back to the submitted text, or empty: nothing new to show.
    fireEvent.change(box, { target: { value: 'Old answer' } })
    expect(onDraftChange).toHaveBeenLastCalledWith('')
    fireEvent.change(box, { target: { value: '   ' } })
    expect(onDraftChange).toHaveBeenLastCalledWith('')
    expect(onSelectAnswer).not.toHaveBeenCalled()
  })

  it('fill_blank type reports the typed gaps as a draft line', () => {
    const onDraftChange = vi.fn()
    render(
      <QuizTask
        task={legacy.FILL_BLANK_TYPE_TASK}
        selectedAnswer=""
        onSelectAnswer={vi.fn()}
        onDraftChange={onDraftChange}
      />
    )
    fireEvent.change(screen.getByPlaceholderText('...'), { target: { value: 'loop' } })
    expect(onDraftChange).toHaveBeenLastCalledWith('loop')
  })

  it('confidence shows ten levels, 👎 on 1 and 👍 on 10', () => {
    render(<QuizTask task={legacy.CONFIDENCE_TASK} selectedAnswer="" onSelectAnswer={vi.fn()} />)
    for (let level = 1; level <= 10; level += 1) {
      expect(screen.getByTitle(`Confidence level ${level}`)).toBeInTheDocument()
    }
    expect(screen.queryByTitle('Confidence level 11')).not.toBeInTheDocument()
    expect(screen.getByTitle('Confidence level 1')).toHaveTextContent('👎')
    expect(screen.getByTitle('Confidence level 10')).toHaveTextContent('👍')
    expect(screen.getByTitle('Confidence level 5')).not.toHaveTextContent('👍')
  })

  it('confidence emits the level as a string with passedOverride true', async () => {
    const user = userEvent.setup()
    const onSelectAnswer = vi.fn()
    render(
      <QuizTask task={legacy.CONFIDENCE_TASK} selectedAnswer="2" onSelectAnswer={onSelectAnswer} />
    )
    expect(screen.getByTitle('Confidence level 2')).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByTitle('Confidence level 4'))
    expect(onSelectAnswer.mock.calls).toEqual([['4', true]])
  })
})

describe('QuizTask student-facing clarity (HSC Audit)', () => {
  it('a wrong checked short answer shows no tick or "Got it!"', () => {
    render(
      <QuizTask
        task={legacy.SHORT_ANSWER_TASK}
        selectedAnswer="banana"
        submitted
        checkPassed={false}
      />
    )
    expect(screen.queryByText(/Got it!/)).toBeNull()
    expect(screen.queryByText(/✅/)).toBeNull()
    expect(screen.getByText(/Mention what print shows/)).toBeTruthy() // the failed-check banner
  })

  it('a checked short answer whose check was not evaluated still shows Got it', () => {
    render(<QuizTask task={legacy.SHORT_ANSWER_TASK} selectedAnswer="text" submitted />)
    expect(screen.getByText(/Got it!/)).toBeTruthy()
  })

  it('a correct checked short answer still shows the tick', () => {
    render(<QuizTask task={legacy.SHORT_ANSWER_TASK} selectedAnswer="text" submitted checkPassed />)
    expect(screen.getByText(/Got it!/)).toBeTruthy()
  })

  it('short answer shows a clear confirmation once submitted', () => {
    render(<QuizTask task={SHORT_ANSWER_TASK} selectedAnswer="I made a game" submitted />)
    const status = screen.getAllByRole('status').find((el) => el.textContent.includes('Got it!'))
    expect(status).toBeTruthy()
    expect(status).toHaveTextContent('✅ Got it!')
    expect(status).toHaveTextContent('Your answer: I made a game')
  })

  it('match says how to use the answers (tap or drag) until it is done', () => {
    const { rerender } = render(<QuizTask task={MATCH_TASK} />)
    expect(screen.getByText('Tap an answer, then tap its box. Or drag it.')).toBeInTheDocument()
    rerender(<QuizTask task={MATCH_TASK} disabled />)
    expect(screen.queryByText(/Tap an answer/)).not.toBeInTheDocument()
  })

  it('fill in the blank (drag) says how to use the word bank', () => {
    render(<QuizTask task={FILL_DRAG_TASK} />)
    expect(screen.getByText('Tap a word, then tap a gap. Or drag it.')).toBeInTheDocument()
  })
})
