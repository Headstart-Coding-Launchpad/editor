import { useState } from 'react'

const clock = (at) =>
  new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
const isFor = (hint, taskId) => !!hint?.text && String(hint.taskId) === String(taskId)

// The tutor's written hint to a child in the Studio panel (teacherHint, as on the website). The
// panel answers with studentHint while the hint is on its screen, so "On their panel" is a fact,
// and it goes when the child presses Got it.
export default function PanelHintBox({ student, taskId, onSend }) {
  const [text, setText] = useState('')
  const { displayName: name, teacherHint, studentHint } = student
  const sent = isFor(teacherHint, taskId) ? teacherHint : null
  const showing = sent && isFor(studentHint, taskId) && studentHint.text === sent.text
  const words = text.trim()
  function send() {
    if (!words) return
    onSend(student.anonymousId, words, taskId)
    setText('')
  }
  return (
    <div style={s.box}>
      <div style={s.title}>
        Hint for {name}
        {!sent && <span style={s.quiet}> shows in their panel. Not marked right or wrong.</span>}
      </div>
      {sent && (
        <div role="status" style={showing ? s.showing : s.quiet}>
          {showing
            ? `✓ On their panel since ${clock(studentHint.at)}`
            : `Sent at ${clock(sent.at)}`}
          : “{sent.text}”
        </div>
      )}
      <div style={s.row}>
        <textarea
          aria-label={`Hint for ${name}`}
          placeholder={sent ? 'Send another hint…' : 'e.g. Look at line 5. What goes before end?'}
          rows={2}
          maxLength={600}
          style={s.input}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) send()
          }}
        />
        <button
          type="button"
          className="btn-primary"
          style={s.send}
          disabled={!words}
          onClick={send}
        >
          Send hint
        </button>
      </div>
    </div>
  )
}

const s = {
  box: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    padding: '10px 14px 12px',
    border: '1px solid var(--ui-border)',
    borderRadius: 'var(--radius-card)',
  },
  title: { fontWeight: 700 },
  quiet: { fontSize: '0.85rem', fontWeight: 600, color: 'var(--colour-muted)' },
  showing: { fontSize: '0.95rem', fontWeight: 700, color: 'var(--colour-success-text)' },
  row: { display: 'flex', alignItems: 'stretch', gap: 10 },
  input: {
    flex: 1,
    minWidth: 0,
    padding: '10px 12px',
    border: '2px solid var(--colour-primary)',
    borderRadius: 8,
    font: 'inherit',
    lineHeight: 1.4,
    resize: 'none',
  },
  send: { minWidth: 160, fontSize: '1.15rem' },
}
