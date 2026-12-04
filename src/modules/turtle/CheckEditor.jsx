import React, { useEffect } from 'react'
import { TURTLE_COMMAND_NAMES } from './checks.js'
import { COURSE_CHECK_HINTS, COURSE_CHECK_TYPES } from './courseChecks.js'
import { checkMissingOperator, isCodeCheck, normalizeCheckShape } from '../checks'
import { DEFAULT_TEXT_OPERATOR } from '../../shared/checkHelpers'
import {
  CheckFeedbackControls,
  CheckValueEditor,
  PredictionCheckRow,
  PREDICTION_CHECK_TYPES,
  MaxLinesCheckRow,
  RunAttemptedFields,
} from '../../builder/components/task-editor/CheckEditors'
import {
  subjectOpFromCheck,
  getOperatorOptions,
  checkFromSubjectOp,
} from '../../builder/components/task-editor/check-editors/checkEditorUtils'

// A turtle task can check what was drawn (turtle checks, evaluated after Run) and/or
// what the student wrote (generic code checks, e.g. "uses a for loop").
const SUBJECT_OPTIONS = [
  ['turtle', 'Turtle'],
  ['code', 'Code'],
]

const CHECK_OPTIONS = [
  ['turtle_position', 'Final position'],
  ['turtle_heading', 'Final heading'],
  ['turtle_path_closed', 'Path forms a closed shape'],
  ['turtle_segment_count', 'Number of lines drawn'],
  ['turtle_path_length', 'Total path length'],
  ['turtle_command_used', 'Command used'],
  ['turtle_color_used', 'Colour used'],
  ['turtle_stamp_count', 'Number of stamps'],
]

// Course mode (task.course, ./course.js): offered on a course task (or for a course check already
// there).
const COURSE_OPTIONS = [
  ['course_goal_reached', 'Course: reaches the goal'],
  ['course_no_crash', 'Course: no crash'],
  ['course_pickups', 'Course: pickups collected'],
  ['course_max_moves', 'Course: at most N moves'],
]

// run_attempted (demo tasks): listed with the turtle checks, completion checks only.
const RUN_ATTEMPTED_OPTION = ['run_attempted', 'Run pressed (demo task)']

const COMMAND_LABELS = {
  forward: 'Move forward (backward moves count too)',
  backward: 'Move backward (backward/bk/back)',
  turn: 'Turn (left/right)',
  goto: 'Move to position (goto)',
  setheading: 'Set heading',
  home: 'Return home',
  reset: 'Reset/clear',
  penup: 'Lift pen (penup)',
  pendown: 'Lower pen (pendown)',
  pencolor: 'Change pen colour',
  fillcolor: 'Change fill colour',
  bgcolor: 'Change background colour',
  beginfill: 'Start filling (begin_fill)',
  endfill: 'Finish filling (end_fill)',
  circle: 'Draw a circle',
  stamp: 'Stamp',
  write: 'Write text',
  hideturtle: 'Hide turtle (hideturtle/ht)',
  showturtle: 'Show turtle (showturtle/st)',
  pensize: 'Change pen size (pensize/width)',
  dot: 'Draw a dot',
}

const NUMBER_OPERATORS = [
  ['greater_than_or_equal', 'at least'],
  ['equals', 'exactly'],
  ['less_than_or_equal', 'at most'],
  ['greater_than', 'more than'],
  ['less_than', 'less than'],
  ['not_equals', 'not'],
]

// Checks this editor can't edit (output, run status, variables, unknown types) are shown in plain
// words; only their hint can change here.
const WORDS = {
  contains: 'contains',
  not_contains: 'does not contain',
  equals: 'equals',
  not_equals: 'does not equal',
  matches_regex: 'matches',
  not_matches_regex: 'does not match',
  type: 'is of type',
}
const LINE_COUNT_WORDS = Object.fromEntries(NUMBER_OPERATORS)

function describeLessonFileCheck(raw) {
  const c = normalizeCheckShape(raw) ?? {}
  const v =
    c.value != null && typeof c.value === 'object' ? JSON.stringify(c.value) : (c.value ?? '')
  // variable_dict_contains → contains, variable_array_nth_item → nth_item, ...
  const variable = /^variable_/.test(c.type) && c.type.slice(9).replace(/^(dict|array)_/, '')
  const name = `Variable "${c.name ?? ''}"`
  const op = c.operator || DEFAULT_TEXT_OPERATOR
  if (c.type === 'output' && WORDS[op])
    return `Output ${WORDS[op]} ${/regex/.test(op) ? `/${v}/` : `"${v}"`}`
  if (c.type === 'output_line_count')
    return `Output has ${LINE_COUNT_WORDS[c.operator ?? 'equals'] ?? c.operator} ${v} line${v == 1 ? '' : 's'}`
  if (c.type === 'output_not_empty') return 'Output is not empty'
  if (c.type === 'output_empty') return 'Output is empty'
  if (c.type === 'code_no_error') return 'Code runs with no error'
  if (variable === 'exists') return `${name} exists`
  if (variable === 'key_value') return `${name}["${c.key ?? ''}"] equals ${v}`
  if (variable === 'nth_item') return `${name}[${c.index ?? ''}] equals ${v}`
  if (WORDS[variable]) return `${name} ${WORDS[variable]} ${v}`
  return `Check "${c.type ?? '(no type)'}"`
}

function LessonFileCheckRow({ check, index, total, feedbackEditor, onChange, onRemove }) {
  return (
    <div style={s.card}>
      {total > 1 && <span style={s.index}>#{index + 1}</span>}
      <div style={s.summary}>
        {describeLessonFileCheck(check)} <span style={s.muted}>· set in the lesson file</span>
      </div>
      {feedbackEditor && (
        <CheckFeedbackControls check={check} style={s.feedbackControls} onChange={onChange} />
      )}
      <input
        className="te-input"
        style={s.hint}
        placeholder="Hint"
        value={check.hint ?? ''}
        onChange={(e) => {
          const { hint: _old, ...rest } = check
          onChange(e.target.value ? { ...rest, hint: e.target.value } : rest)
        }}
      />
      <button type="button" className="te-check-remove-btn" onClick={onRemove} title="Remove check">
        ×
      </button>
    </div>
  )
}

function normalize(checks) {
  if (!checks) return []
  return Array.isArray(checks) ? checks : [checks]
}

function preserveFeedbackMeta(prev = {}) {
  return {
    ...(prev.hint ? { hint: prev.hint } : {}),
    ...(prev.mode ? { mode: prev.mode } : {}),
    ...(prev.show ? { show: prev.show } : {}),
  }
}

function skeleton(type, prev = {}) {
  const meta = preserveFeedbackMeta(prev)
  if (COURSE_CHECK_TYPES.includes(type)) {
    // A new course check starts with a kid-friendly hint (replacing another course check's).
    const keepHint = prev.hint && !Object.values(COURSE_CHECK_HINTS).includes(prev.hint)
    return {
      type,
      ...(type === 'course_max_moves' ? { max: '10' } : {}),
      ...meta,
      hint: keepHint ? prev.hint : COURSE_CHECK_HINTS[type],
    }
  }
  if (type === 'turtle_position') return { type, x: '0', y: '0', tolerance: '2', ...meta }
  if (type === 'turtle_heading') return { type, value: '0', tolerance: '2', ...meta }
  if (type === 'turtle_path_closed') return { type, tolerance: '2', ...meta }
  if (type === 'turtle_segment_count')
    return { type, operator: 'greater_than_or_equal', value: '1', ...meta }
  if (type === 'turtle_path_length')
    return { type, operator: 'greater_than_or_equal', value: '100', ...meta }
  if (type === 'turtle_command_used') return { type, command: 'forward', minCount: '1', ...meta }
  if (type === 'turtle_color_used') return { type, kind: 'pen', color: 'red', ...meta }
  if (type === 'turtle_stamp_count')
    return { type, operator: 'greater_than_or_equal', value: '1', ...meta }
  if (type === 'run_attempted') return { type, ...meta }
  return { type: 'turtle_segment_count', operator: 'greater_than_or_equal', value: '1', ...meta }
}

function NumberField({ label, value, onChange, width = 90 }) {
  return (
    <div style={s.fieldGroup}>
      <label style={s.label}>{label}</label>
      <input
        className="te-input"
        style={{ width }}
        type="number"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}

function OperatorSelect({ value, onChange }) {
  return (
    <div style={s.fieldGroup}>
      <label style={s.label}>Comparison</label>
      <select className="te-select" value={value} onChange={(e) => onChange(e.target.value)}>
        {NUMBER_OPERATORS.map(([op, label]) => (
          <option key={op} value={op}>
            {label}
          </option>
        ))}
      </select>
    </div>
  )
}

function CheckFields({ check, onChange }) {
  if (check.type === 'run_attempted') {
    return (
      <div style={{ gridColumn: '1 / -1' }}>
        <RunAttemptedFields check={check} onChange={onChange} />
      </div>
    )
  }
  if (check.type === 'turtle_position') {
    return (
      <>
        <NumberField label="X" value={check.x} onChange={(x) => onChange({ ...check, x })} />
        <NumberField label="Y" value={check.y} onChange={(y) => onChange({ ...check, y })} />
        <NumberField
          label="Tolerance"
          value={check.tolerance}
          onChange={(tolerance) => onChange({ ...check, tolerance })}
        />
      </>
    )
  }

  if (check.type === 'turtle_heading') {
    return (
      <>
        <NumberField
          label="Degrees"
          value={check.value}
          onChange={(value) => onChange({ ...check, value })}
        />
        <NumberField
          label="Tolerance"
          value={check.tolerance}
          onChange={(tolerance) => onChange({ ...check, tolerance })}
        />
      </>
    )
  }

  if (check.type === 'turtle_path_closed') {
    return (
      <NumberField
        label="Tolerance"
        value={check.tolerance}
        onChange={(tolerance) => onChange({ ...check, tolerance })}
      />
    )
  }

  if (check.type === 'turtle_segment_count') {
    return (
      <>
        <OperatorSelect
          value={check.operator ?? 'greater_than_or_equal'}
          onChange={(operator) => onChange({ ...check, operator })}
        />
        <NumberField
          label="Lines"
          value={check.value}
          onChange={(value) => onChange({ ...check, value })}
        />
      </>
    )
  }

  if (check.type === 'turtle_path_length') {
    return (
      <>
        <OperatorSelect
          value={check.operator ?? 'greater_than_or_equal'}
          onChange={(operator) => onChange({ ...check, operator })}
        />
        <NumberField
          label="Length (units)"
          value={check.value}
          onChange={(value) => onChange({ ...check, value })}
          width={110}
        />
      </>
    )
  }

  if (check.type === 'turtle_command_used') {
    return (
      <>
        <div style={s.fieldGroup}>
          <label style={s.label}>Command</label>
          <select
            className="te-select"
            value={check.command ?? 'forward'}
            onChange={(e) => onChange({ ...check, command: e.target.value })}
          >
            {TURTLE_COMMAND_NAMES.map((name) => (
              <option key={name} value={name}>
                {COMMAND_LABELS[name] ?? name}
              </option>
            ))}
          </select>
        </div>
        <NumberField
          label="Minimum times"
          value={check.minCount}
          onChange={(minCount) => onChange({ ...check, minCount })}
        />
      </>
    )
  }

  if (check.type === 'turtle_color_used') {
    return (
      <>
        <div style={s.fieldGroup}>
          <label style={s.label}>Which colour</label>
          <select
            className="te-select"
            value={check.kind ?? 'pen'}
            onChange={(e) => onChange({ ...check, kind: e.target.value })}
          >
            <option value="pen">Pen colour</option>
            <option value="fill">Fill colour</option>
          </select>
        </div>
        <div style={s.fieldGroup}>
          <label style={s.label}>Colour</label>
          <input
            className="te-input"
            style={{ width: 120 }}
            value={check.color ?? ''}
            onChange={(e) => onChange({ ...check, color: e.target.value })}
            placeholder="e.g. red, #ff0000"
          />
        </div>
      </>
    )
  }

  if (check.type === 'course_pickups') {
    return (
      <NumberField
        label="At least (blank: all)"
        value={check.min}
        onChange={(min) => {
          const { min: _old, ...rest } = check
          onChange(min === '' ? rest : { ...rest, min })
        }}
      />
    )
  }

  if (check.type === 'course_max_moves') {
    return (
      <NumberField
        label="At most (moves)"
        value={check.max}
        onChange={(max) => onChange({ ...check, max })}
      />
    )
  }

  if (check.type === 'turtle_stamp_count') {
    return (
      <>
        <OperatorSelect
          value={check.operator ?? 'greater_than_or_equal'}
          onChange={(operator) => onChange({ ...check, operator })}
        />
        <NumberField
          label="Stamps"
          value={check.value}
          onChange={(value) => onChange({ ...check, value })}
        />
      </>
    )
  }

  return null
}

export default function CheckEditor({
  task,
  onUpdate,
  checks: checksProp,
  onChange,
  feedbackEditor = false,
}) {
  const checks = normalize(checksProp ?? task.check)

  function setChecks(next) {
    if (onChange) onChange(next.length ? next : null)
    else onUpdate({ ...task, check: next.length ? next : null, _checkTested: false })
  }

  // As in CheckEditors.jsx: a text check without an operator is stored as "contains".
  useEffect(() => {
    if (!checks.some(checkMissingOperator)) return
    setChecks(
      checks.map((c) => (checkMissingOperator(c) ? { ...c, operator: DEFAULT_TEXT_OPERATOR } : c))
    )
  })

  function updateCheck(index, updated) {
    setChecks(checks.map((check, i) => (i === index ? updated : check)))
  }

  return (
    <div style={s.wrap}>
      {checks.map((check, index) => {
        if (PREDICTION_CHECK_TYPES.includes(check?.type)) {
          return (
            <PredictionCheckRow
              key={index}
              check={check}
              index={index}
              total={checks.length}
              onChange={(updated) => updateCheck(index, updated)}
              onRemove={() => setChecks(checks.filter((_, i) => i !== index))}
            />
          )
        }
        if (check?.type === 'max_lines') {
          return (
            <MaxLinesCheckRow
              key={index}
              check={check}
              index={index}
              total={checks.length}
              onChange={(updated) => updateCheck(index, updated)}
              onRemove={() => setChecks(checks.filter((_, i) => i !== index))}
            />
          )
        }
        const codeCheck = isCodeCheck(check)
        const courseOptions =
          task?.course || COURSE_CHECK_TYPES.includes(check?.type) ? COURSE_OPTIONS : []
        const checkOptions =
          feedbackEditor && check?.type !== 'run_attempted'
            ? [...CHECK_OPTIONS, ...courseOptions]
            : [...CHECK_OPTIONS, ...courseOptions, RUN_ATTEMPTED_OPTION]
        if (!codeCheck && !checkOptions.some(([value]) => value === check?.type)) {
          return (
            <LessonFileCheckRow
              key={index}
              check={check ?? {}}
              index={index}
              total={checks.length}
              feedbackEditor={feedbackEditor}
              onChange={(updated) => updateCheck(index, updated)}
              onRemove={() => setChecks(checks.filter((_, i) => i !== index))}
            />
          )
        }
        const codeOperator = codeCheck ? subjectOpFromCheck(check).operator : null
        return (
          <div key={index} style={s.card}>
            {checks.length > 1 && <span style={s.index}>#{index + 1}</span>}
            <select
              className="te-select"
              aria-label="Check subject"
              value={codeCheck ? 'code' : 'turtle'}
              onChange={(e) =>
                updateCheck(
                  index,
                  e.target.value === 'code'
                    ? checkFromSubjectOp('code', 'contains', check)
                    : skeleton('turtle_segment_count', check)
                )
              }
            >
              {SUBJECT_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            {codeCheck ? (
              <>
                <select
                  className="te-select"
                  aria-label="Code comparison"
                  value={codeOperator}
                  onChange={(e) =>
                    updateCheck(index, checkFromSubjectOp('code', e.target.value, check))
                  }
                >
                  {getOperatorOptions('code', codeOperator).map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <div style={s.codeValue}>
                  <CheckValueEditor
                    check={check}
                    subject="code"
                    operator={codeOperator}
                    onChange={(updated) => updateCheck(index, updated)}
                  />
                </div>
              </>
            ) : (
              <>
                <select
                  className="te-select"
                  aria-label="Turtle check"
                  value={check.type}
                  onChange={(e) => updateCheck(index, skeleton(e.target.value, check))}
                >
                  {checkOptions.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <CheckFields check={check} onChange={(updated) => updateCheck(index, updated)} />
              </>
            )}
            {feedbackEditor && (
              <CheckFeedbackControls
                check={check}
                style={s.feedbackControls}
                onChange={(updated) => updateCheck(index, updated)}
              />
            )}
            <input
              className="te-input"
              style={s.hint}
              placeholder="Hint"
              value={check.hint ?? ''}
              onChange={(e) => updateCheck(index, { ...check, hint: e.target.value })}
            />
            <button
              type="button"
              className="te-check-remove-btn"
              onClick={() => setChecks(checks.filter((_, i) => i !== index))}
              title="Remove check"
            >
              ×
            </button>
          </div>
        )
      })}
      <button
        type="button"
        className="te-add-check-btn"
        onClick={() =>
          setChecks([
            ...checks,
            skeleton(
              'turtle_segment_count',
              feedbackEditor ? { mode: 'blocking', show: 'after_attempt' } : {}
            ),
          ])
        }
      >
        + Add turtle check
      </button>
      <button
        type="button"
        className="te-add-check-btn"
        onClick={() =>
          setChecks([
            ...checks,
            checkFromSubjectOp(
              'code',
              'contains',
              feedbackEditor ? { mode: 'blocking', show: 'after_attempt' } : {}
            ),
          ])
        }
      >
        + Add code check
      </button>
    </div>
  )
}

const s = {
  wrap: { display: 'flex', flexDirection: 'column', gap: 8 },
  card: {
    display: 'grid',
    gridTemplateColumns: 'auto repeat(auto-fit, minmax(140px, 1fr)) auto',
    gap: 8,
    padding: 10,
    border: '1px solid #e5e7eb',
    borderRadius: 8,
    background: '#f8fafc',
    alignItems: 'start',
  },
  index: {
    alignSelf: 'center',
    fontFamily: 'var(--font-body)',
    fontSize: 12,
    color: '#64748b',
    fontWeight: 700,
  },
  fieldGroup: { display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 },
  label: { fontFamily: 'var(--font-body)', fontSize: 12, color: '#475569', fontWeight: 700 },
  feedbackControls: { gridColumn: '1 / -1', display: 'flex', gap: 8, flexWrap: 'wrap' },
  hint: { gridColumn: '1 / -1' },
  codeValue: { gridColumn: '1 / -1', minWidth: 0 },
  summary: { gridColumn: '1 / -1', fontFamily: 'var(--font-body)', fontSize: 13, color: '#334155' },
  muted: { color: '#94a3b8' },
}
