import React from 'react'
import { Field } from '../ui/BuilderField.jsx'
import { QuizActivityStudentView, makeItemsCardSummary } from '../quiz/QuizActivityViews.jsx'
import { switchQuizType } from '../quiz/quizBuilder.js'
import definition from './definition.js'
import { codeRows, correctLinesOf } from './lines.js'

// Builder editor: the code, its colouring, which line(s) are the answer (tick them), what a wrong
// pick of each other line says, and the one-line explanation. pick follows the ticks.
export function CodeLinesBuilder({ task, onUpdate }) {
  const right = correctLinesOf(task)
  const feedback = task.lineFeedback ?? {}
  // No row for a blank line, unless it is ticked (so it can be unticked).
  const rows = codeRows(task)
    .map((code, i) => ({ n: i + 1, code }))
    .filter(({ n, code }) => code.trim() || right.includes(n))
  const update = (changes) => onUpdate({ ...task, ...changes, check: null, _checkTested: false })
  const toggle = (n) =>
    update({ correctLines: right.includes(n) ? right.filter((v) => v !== n) : [...right, n] })
  const setFeedback = (n, text) => {
    const { [n]: _old, ...rest } = feedback
    update({ lineFeedback: text ? { ...rest, [n]: text } : rest })
  }
  return (
    <>
      <Field label="Code (one row per line; no line numbers)">
        <select
          className="te-select"
          aria-label="Code colouring"
          value={task.language || 'python'}
          onChange={(e) => update({ language: e.target.value })}
        >
          {['python', 'html', 'css', 'js'].map((lang) => (
            <option key={lang}>{lang}</option>
          ))}
        </select>
        <textarea
          className="te-check-value cl-builder__code"
          aria-label="Code"
          rows={Math.min(12, codeRows(task).length + 1)}
          value={task.code ?? ''}
          onChange={(e) => update({ code: e.target.value })}
        />
      </Field>
      <Field label="Answer: tick the right line (tick two for a two-line question)">
        {rows.map(({ n, code }) => (
          <div key={n} className="cl-builder__line">
            <label>
              <input type="checkbox" checked={right.includes(n)} onChange={() => toggle(n)} />
              <span className="cl-builder__n">{n}</span>
              <code>{code || ' '}</code>
            </label>
            {!right.includes(n) && (
              <input
                className="te-input"
                aria-label={`Says when line ${n} is picked`}
                placeholder="Optional: says when this line is picked"
                value={feedback[n] ?? ''}
                onChange={(e) => setFeedback(n, e.target.value)}
              />
            )}
          </div>
        ))}
      </Field>
      <Field label="Explanation (one line, shown when it is right)">
        <input
          className="te-input"
          aria-label="Explanation"
          value={task.explanation ?? ''}
          onChange={(e) => update({ explanation: e.target.value })}
        />
      </Field>
    </>
  )
}

// The quiz itself is CodeLinesQuiz (via QuizTask); the card names the picked line(s).
export default {
  StudentView: QuizActivityStudentView,
  CardSummary: makeItemsCardSummary(definition),
  ownsLayout: true,
  BuilderEditor: CodeLinesBuilder,
  BuilderIcon: () => (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M3 6h1M3 12h1M3 18h1M8 6h9M8 18h12" />
      <rect x="6.5" y="9.5" width="15" height="5" rx="1.5" />
    </svg>
  ),
  builderHint: 'Tap the line',
  builderConvert: (task) => switchQuizType(task, 'code_lines'),
}
