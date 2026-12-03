import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { downloadTextFile } from '../../shared/launchpadCodeFile'
import { starterCodeOf } from '../moduleContract'
import { pyFileName, readPyFile } from './playgroundFile'

// The Python playground's Open file and Save file, before Blocks in the code row (sketch "Open a
// .py file", Ryan OK 3 Dec 2026). Opening over code on the page asks first; an empty or untouched
// starter page opens at once. Opening clears the old run. Save file keeps the opened file's name.
// A tight row (a phone) has one File button instead, its choices in a dialog, so Run stays put.
export default function PlaygroundFileButtons({ cs, task, short, tight }) {
  const inputRef = useRef(null)
  const panelRef = useRef(null)
  const [fileName, setFileName] = useState(null)
  // The dialog: { menu }, { name, code } to confirm a pick or { name, error }, plus its opener.
  const [ask, setAsk] = useState(null)
  const close = () => {
    setAsk(null)
    ask?.opener?.focus()
  }
  const pick = () => inputRef.current?.click()
  const save = () => downloadTextFile(cs.code, fileName ?? pyFileName(task?.title), 'text/x-python')
  const open = ({ name, code }, saveFirst = false) => {
    if (saveFirst) save()
    cs.resetForTaskChange()
    cs.handleCodeChange(code)
    setFileName(name)
    close()
  }
  const isStarter = cs.code === starterCodeOf(task)
  if (isStarter && fileName) setFileName(null) // Reset Code: the page is no longer that file.
  // Escape closes wherever focus is; Tab goes round the dialog's buttons.
  useEffect(() => {
    if (!ask) return
    const onKey = (event) => {
      if (event.key === 'Escape') close()
      if (event.key !== 'Tab') return
      event.preventDefault()
      const buttons = [...panelRef.current.querySelectorAll('button:not(:disabled)')]
      const at = buttons.indexOf(document.activeElement) + (event.shiftKey ? -1 : 1)
      buttons.at(at % buttons.length)?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  async function handlePick(event) {
    const file = event.target.files?.[0]
    // Cleared at once, so picking the same file again still counts as a pick.
    event.target.value = ''
    if (!file) return
    const picked = { name: file.name, ...(await readPyFile(file)) }
    if (!picked.error && (!cs.code.trim() || isStarter)) open(picked)
    else setAsk({ ...picked, opener: document.activeElement })
  }
  const fromMenu = (action) => () => {
    close()
    action()
  }
  // [label, action, the main (filled, focused) choice, disabled]
  const choices = ask?.menu
    ? [
        ['Cancel', close],
        ['Open file', fromMenu(pick), false, cs.running],
        ['Save file', fromMenu(save), true],
      ]
    : ask?.error
      ? [['OK', close, true]]
      : [
          ['Cancel', close],
          ['Save mine first', () => open(ask, true)],
          ['Open the file', () => open(ask), true],
        ]
  const title = ask?.menu
    ? 'My Python file'
    : ask?.error
      ? `Can't open ${ask.name}`
      : `Open ${ask?.name}?`
  // [name, label, action]
  const rowButtons = tight
    ? [['File', 'File', () => setAsk({ menu: true, opener: document.activeElement })]]
    : [
        ['Open file', short ? 'Open' : 'Open file', pick],
        ['Save file', short ? 'Save' : 'Save file', save],
      ]

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".py,text/x-python"
        hidden
        data-testid="playground-open-file-input"
        onChange={handlePick}
      />
      {rowButtons.map(([name, label, onClick]) => (
        <button
          key={name}
          type="button"
          className="calm-row-btn"
          aria-label={name}
          onClick={onClick}
          disabled={cs.running && name === 'Open file'}
        >
          {label}
        </button>
      ))}
      {ask &&
        createPortal(
          <div
            className="te-modal-backdrop ui-modal-backdrop"
            style={s.overlay}
            role="dialog"
            aria-modal="true"
            aria-labelledby="playground-file-title"
            onClick={(event) => event.target === event.currentTarget && close()}
          >
            <div ref={panelRef} style={s.panel}>
              <h2 id="playground-file-title" style={s.title}>
                {title}
              </h2>
              {!ask.menu && <p style={s.text}>{ask.error ?? REPLACE_NOTE}</p>}
              <div style={s.actions}>
                {choices.map(([label, onClick, main, disabled]) => (
                  <button
                    key={label}
                    className={main ? 'btn-primary' : 'btn-ghost-outline'}
                    style={s.btn}
                    onClick={onClick}
                    disabled={disabled}
                    autoFocus={main}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}

const REPLACE_NOTE =
  'It will replace the code on this page.\nSave yours first if you want to keep it.'

const s = {
  // te-modal-backdrop centres the panel; this keeps it above the playground's bars.
  overlay: { zIndex: 1200, padding: 16, overflowWrap: 'anywhere' },
  panel: { background: 'var(--ui-surface, #fff)', width: 'min(500px, 100%)', overflow: 'hidden' },
  title: { margin: 0, padding: '14px 22px', fontSize: '1.15rem' },
  text: { margin: 0, padding: '22px 22px 6px', lineHeight: 1.6, whiteSpace: 'pre-line' },
  actions: { display: 'flex', flexWrap: 'wrap', gap: 10, padding: '16px 22px 22px' },
  btn: { minHeight: 44, flex: '1 1 auto' },
}
