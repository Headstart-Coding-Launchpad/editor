// Fun moment (quiz fit, Ryan OK 14 Dec 2026 after the scroll audit mock-ups): a child on a laptop
// opens "How Long Until GO?", a tall countdown script. The script sits on the left and all four
// answers sit on the right, none below the screen, and one tap picks an answer. Before, the
// script pushed every answer off the screen and the child had to find them by scrolling.
//
// jsdom has no layout, so the sizes are made up per element: the answers overflow their frame
// while the quiz is stacked (question above answers) and fit once it is side by side.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import QuizTask from '../QuizTask'
import { quizWordLayout, splitQuestionFigures } from '../quiz/quizUtils'

const STACK = (n) =>
  '```scratch\nwhen green flag clicked\n' + 'wait (1) seconds\n'.repeat(n) + '```'

const tallQuiz = {
  id: 15,
  title: 'How Long Until GO?',
  taskType: 'quiz',
  quizType: 'multiple_choice',
  explainer: `How many seconds until Zoom shows?\n${STACK(7)}`,
  options: [
    { id: 'a', text: '1 second' },
    { id: 'b', text: '3 seconds' },
    { id: 'c', text: '4 seconds' },
    { id: 'd', text: '0 seconds' },
  ],
  check: { type: 'answer_equals', value: 'b' },
}

const props = ['clientWidth', 'clientHeight', 'scrollHeight', 'scrollWidth']
const saved = Object.fromEntries(
  props.map((p) => [p, Object.getOwnPropertyDescriptor(HTMLElement.prototype, p)])
)
const savedInner = window.innerWidth
afterEach(() => {
  window.innerWidth = savedInner
  for (const p of props)
    if (saved[p]) Object.defineProperty(HTMLElement.prototype, p, saved[p])
    else delete HTMLElement.prototype[p]
})

// A screen: the quiz box is `width` x `height`; the question is `question` px tall at full size
// (it shrinks with the Scratch zoom); four answer tiles need 260px of height at full size.
function screenOf({ width, height, question }) {
  const layout = (el) => el.closest('.quiz-choice')?.getAttribute('data-quiz-layout')
  const zoom = (el) =>
    parseFloat(el.closest('.quiz-choice')?.style.getPropertyValue('--quiz-question-zoom') || 1.35)
  const side = (el) => layout(el) === 'side'
  const questionHeight = (el) => question * (zoom(el) / 1.35)
  const frameHeight = (el) => (side(el) ? height : Math.max(0, height - questionHeight(el) - 14))
  const get = {
    clientWidth(el) {
      if (el.classList.contains('quiz-choice')) return width
      return side(el) ? Math.round(width * 0.44) : width
    },
    clientHeight(el) {
      if (el.classList.contains('quiz-choice')) return height
      if (el.classList.contains('quiz-question-body')) return side(el) ? height - 44 : 9999
      return el.style.overflowY === 'auto' || el.getAttribute('style')?.includes('overflow-y')
        ? frameHeight(el)
        : 9999
    },
    scrollHeight(el) {
      if (el.classList.contains('quiz-question-body')) return questionHeight(el)
      if (el.classList.contains('quiz-word-grid')) {
        const scale = parseFloat(el.style.getPropertyValue('--quiz-option-scale') || 1)
        return 260 * scale
      }
      return 0
    },
    scrollWidth: () => 0,
  }
  for (const p of props)
    Object.defineProperty(HTMLElement.prototype, p, {
      configurable: true,
      get() {
        return get[p](this)
      },
    })
}

describe('Fun moment: a tall script never pushes the answers off a laptop screen', () => {
  it('puts the question on the left and every answer on the right, and a tap picks one', () => {
    window.innerWidth = 1366
    screenOf({ width: 1330, height: 640, question: 560 })
    const onSelectAnswer = vi.fn()
    render(<QuizTask task={tallQuiz} showQuestion onSelectAnswer={onSelectAnswer} />)
    const quiz = document.querySelector('.quiz-choice')
    expect(quiz).toHaveAttribute('data-quiz-layout', 'side')
    const answers = screen.getAllByRole('radio')
    expect(answers).toHaveLength(4)
    // The answers are not shrunk to the floor: they fit at a size a child reads easily.
    const scale = parseFloat(
      screen.getByRole('radiogroup').style.getPropertyValue('--quiz-option-scale')
    )
    expect(scale).toBeGreaterThanOrEqual(0.8)
    fireEvent.click(answers[1])
    expect(onSelectAnswer).toHaveBeenCalledWith('b')
  })

  it('keeps a quiz that already fits as it was: question above, answers below', () => {
    window.innerWidth = 1366
    screenOf({ width: 1330, height: 640, question: 120 })
    render(<QuizTask task={tallQuiz} showQuestion />)
    expect(document.querySelector('.quiz-choice')).toHaveAttribute('data-quiz-layout', 'stacked')
    expect(
      document.querySelector('.quiz-choice').style.getPropertyValue('--quiz-question-zoom')
    ).toBe('1.35')
  })

  it('keeps a quiz stacked whose answers fit at 0.8, the stacked floor', () => {
    window.innerWidth = 1366
    screenOf({ width: 1330, height: 640, question: 412 })
    render(<QuizTask task={tallQuiz} showQuestion />)
    expect(document.querySelector('.quiz-choice')).toHaveAttribute('data-quiz-layout', 'stacked')
  })

  it('on a portrait tablet stays stacked and shrinks the question blocks, never under 0.85', () => {
    window.innerWidth = 768
    screenOf({ width: 740, height: 900, question: 800 })
    render(<QuizTask task={tallQuiz} showQuestion />)
    const quiz = document.querySelector('.quiz-choice')
    expect(quiz).toHaveAttribute('data-quiz-layout', 'stacked')
    const zoom = parseFloat(quiz.style.getPropertyValue('--quiz-question-zoom'))
    expect(zoom).toBeLessThan(1.35)
    expect(zoom).toBeGreaterThanOrEqual(0.85)
  })

  it('in the side layout shrinks the question blocks to fit their column, floor 0.85', () => {
    window.innerWidth = 1280
    screenOf({ width: 1250, height: 470, question: 560 })
    render(<QuizTask task={tallQuiz} showQuestion />)
    const quiz = document.querySelector('.quiz-choice')
    expect(quiz).toHaveAttribute('data-quiz-layout', 'side')
    expect(parseFloat(quiz.style.getPropertyValue('--quiz-question-zoom'))).toBeCloseTo(0.95, 2)
  })
})

describe('answering never swaps the layout', () => {
  // Stacked, the answers need 0.75 here: side by side without feedback, but with the feedback
  // strip just shown above a stacked quiz it stays stacked (they still fit).
  const quizWithStrip = (strip, nested) => (
    <div>
      {strip && (
        <div className="quiz-feedback-slot">
          <div className="check-feedback-popup">Not quite right, try again.</div>
        </div>
      )}
      {nested ? (
        <div>
          <QuizTask task={tallQuiz} showQuestion />
        </div>
      ) : (
        <QuizTask task={tallQuiz} showQuestion />
      )}
    </div>
  )
  it('goes side by side when the answers would get small, with no feedback showing', () => {
    window.innerWidth = 1366
    screenOf({ width: 1330, height: 640, question: 420 })
    render(quizWithStrip(false))
    expect(document.querySelector('.quiz-choice')).toHaveAttribute('data-quiz-layout', 'side')
  })

  it.each([false, true])('stays stacked while the strip shows above it (nested %s)', (nested) => {
    window.innerWidth = 1366
    screenOf({ width: 1330, height: 640, question: 420 })
    render(quizWithStrip(true, nested))
    expect(document.querySelector('.quiz-choice')).toHaveAttribute('data-quiz-layout', 'stacked')
  })
})

describe('labelled scripts and pictures sit side by side in the question', () => {
  it('keeps each label with its own script, in one row', () => {
    const task = {
      ...tallQuiz,
      explainer: `How long must the kart wait?\n**Lights**\n${STACK(3)}\n**Kart**\n${STACK(1)}\n`,
    }
    render(<QuizTask task={task} showQuestion />)
    const row = document.querySelector('.quiz-question-figures')
    expect(row).not.toBeNull()
    const figures = row.querySelectorAll('.quiz-question-figure')
    expect(figures).toHaveLength(2)
    expect(figures[0]).toHaveTextContent('Lights')
    expect(figures[0].querySelector('[data-scratch-stack="true"]')).not.toBeNull()
    expect(figures[1]).toHaveTextContent('Kart')
    expect(screen.getByText(/How long must the kart wait/)).toBeInTheDocument()
  })
})

describe('splitQuestionFigures', () => {
  it('leaves a question with one script or picture exactly as written', () => {
    const md = `Why can't you see the 3?\n${STACK(2)}\n`
    expect(splitQuestionFigures(md)).toEqual([{ text: md }])
    expect(splitQuestionFigures('Look:\n\n![a cat](cat.png)')).toEqual([
      { text: 'Look:\n\n![a cat](cat.png)' },
    ])
  })

  it('puts a picture and the scripts after one question line in one row, the words after it', () => {
    const md = `![The race](race.gif)\n\nWhat goes wrong?\n**Lights**\n${STACK(2)}\n**Kart**\n${STACK(1)}\n`
    const parts = splitQuestionFigures(md)
    expect(parts).toHaveLength(2)
    expect(parts[0].figures.map((f) => f.label)).toEqual([null, 'Lights', 'Kart'])
    expect(parts[0].figures[0].markdown).toBe('![The race](race.gif)')
    expect(parts[0].figures[1].markdown).toBe(STACK(2))
    expect(parts[1].text.trim()).toBe('What goes wrong?')
  })

  it('keeps the words before the first script above the row', () => {
    const md = `When do these start?\n**Cat**\n${STACK(1)}\n**Dog**\n${STACK(1)}`
    const parts = splitQuestionFigures(md)
    expect(parts[0].text.trim()).toBe('When do these start?')
    expect(parts[1].figures.map((f) => f.label)).toEqual(['Cat', 'Dog'])
  })

  it('never moves words that introduce the next script (ending in a colon)', () => {
    const md = `${STACK(1)}\n\nNow look at this one:\n${STACK(2)}`
    expect(splitQuestionFigures(md)).toEqual([{ text: md }])
  })

  it('leaves code that is not Scratch (Python) in the words', () => {
    const md = '```python\nprint(1)\n```\n```python\nprint(2)\n```'
    expect(splitQuestionFigures(md)).toEqual([{ text: md }])
  })
})

describe('answer tiles on wide screens and phones', () => {
  it('puts four script answers four across on a wide frame, one per row on a phone', () => {
    const scripts = { scripts: true }
    expect(quizWordLayout(4, 1300, true, false, true, scripts)).toMatchObject({ cols: 4 })
    expect(quizWordLayout(4, 370, false, false, false, scripts).cols).toBe(1)
  })

  it('puts text answers one per row on a phone-width frame', () => {
    expect(quizWordLayout(4, 370, false, false, false).cols).toBe(1)
    expect(quizWordLayout(2, 370, false, false, false).cols).toBe(1)
    // A tutor's window keeps 2 across, and so does the answers column beside a question.
    expect(quizWordLayout(4, 500, false, false, true).cols).toBe(2)
    expect(quizWordLayout(4, 340, false, false, false, { side: true }).cols).toBe(2)
  })
})

describe('the feedback pop-up never sits over the answers', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8')
    .replace(/\s+/g, ' ')
    .replace(/\( /g, '(')
  it('is a strip in the page above a stacked quiz on a wide screen', () => {
    // The quiz is the slot's next sibling (or inside one).
    const at = css.indexOf(".quiz-feedback-slot:has(~ .quiz-choice:not([data-quiz-layout='side']),")
    expect(at).toBeGreaterThan(0)
    expect(css.slice(at, css.indexOf('}', at))).toMatch(/display: block/)
  })

  it("keeps the tutor's own verdict pop-up off the answers too", () => {
    expect(css).toContain(".quiz-choice:not([data-quiz-layout='side']) > .check-feedback-popup")
  })
})
