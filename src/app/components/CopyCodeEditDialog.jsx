import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CodeEditor } from '../../shared/CodeEditor'

/**
 * The tutor's editor for a task's "Type this out" text (the Copy code panel), opened from a
 * student's modal. Saves for this student or for the whole class, or clears this student's own
 * version so they follow the class / lesson text again. See src/shared/copyCodeOverrides.js.
 *
 * @param {object} props
 * @param {string} props.studentName
 * @param {string} props.taskTitle
 * @param {string} props.initialText what this student sees now
 * @param {'python'|'html'} [props.language] the task's code language
 * @param {boolean} props.hasOwnOverride this student has a version of their own
 * @param {boolean} [props.ideas] an idea-tabs task: blank text saves no override (null), so the tabs show
 * @param {(scope: 'student'|'class', text: string) => void} props.onSave
 * @param {() => void} props.onClearStudent
 * @param {() => void} props.onClose
 */
export default function CopyCodeEditDialog({
  studentName,
  taskTitle,
  initialText,
  language = 'python',
  hasOwnOverride,
  ideas = false,
  onSave,
  onClearStudent,
  onClose,
}) {
  const [text, setText] = useState(initialText ?? '')
  const saved = ideas && !text.trim() ? null : text
  const editorRef = useRef(null)
  // Keyboard users land in the editor (the old textarea had autoFocus).
  useEffect(() => {
    editorRef.current?.getView?.()?.focus()
  }, [])
  return createPortal(
    <div
      className="ui-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="copy-code-edit-title"
      style={s.overlay}
      onKeyDown={(event) => {
        // CodeMirror uses Escape to close its autocomplete popup (and marks it handled).
        if (event.key === 'Escape' && !event.defaultPrevented) {
          event.stopPropagation()
          onClose()
        }
      }}
    >
      <div style={s.dialog}>
        <h2 id="copy-code-edit-title" style={s.title}>
          ⌨️ Type this out · {taskTitle}
        </h2>
        <p style={s.note}>
          What the Type this out box shows.{' '}
          {ideas ? 'Leave it empty to show the idea tabs.' : 'Clear the text to hide the box.'} The
          lesson itself is not changed.
        </p>
        <div
          style={s.editor}
          data-testid="copy-code-edit-text"
          role="group"
          aria-label="Type this out text"
        >
          <CodeEditor
            ref={editorRef}
            value={text}
            language={language}
            onChange={setText}
            style={{ height: '100%' }}
          />
        </div>
        <div style={s.actions}>
          <button
            type="button"
            className="btn-primary"
            onClick={() => onSave('student', saved)}
            data-testid="copy-code-save-student"
          >
            Save for {studentName}
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => onSave('class', saved)}
            data-testid="copy-code-save-class"
          >
            Save for whole class
          </button>
          {hasOwnOverride && (
            <button
              type="button"
              className="btn-ghost"
              onClick={onClearStudent}
              data-testid="copy-code-clear-student"
            >
              Use class text for {studentName}
            </button>
          )}
          <button type="button" className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

const s = {
  overlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0,0,0,0.45)',
    zIndex: 1200,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  dialog: {
    background: 'var(--ui-surface)',
    color: 'var(--colour-text)',
    borderRadius: 10,
    width: 'min(640px, 100%)',
    maxHeight: '90vh',
    overflow: 'auto',
    padding: 16,
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  title: { margin: 0, fontSize: '1.05rem' },
  note: { margin: 0, fontSize: '0.85rem', color: 'var(--colour-text-muted, #6b7280)' },
  editor: { height: 240, border: '1px solid #cbd5e1', borderRadius: 8, overflow: 'hidden' },
  actions: { display: 'flex', flexWrap: 'wrap', gap: 8 },
}
