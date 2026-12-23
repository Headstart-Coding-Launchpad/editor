import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { downloadTextFile } from '../../shared/launchpadCodeFile'
import { starterCodeOf } from '../moduleContract'
import { pyFileName, readPyFile } from './playgroundFile'

// The Python playground's Open file and Save file, before Blocks in the code row (sketch "Open a
// .py file", Ryan OK 3 Dec 2026). Opening over the child's code asks first, and clears the old
// run. Save keeps the opened name. A phone row has one File button, its choices in a dialog.
export default function PlaygroundFileButtons({ cs, task, short, tight }) {
  const file = usePlaygroundFile({ cs, task })
  const rowButtons = tight
    ? [['File', 'File', file.openMenu]]
    : [
        ['Open file', short ? 'Open' : 'Open file', file.pick],
        ['Save file', short ? 'Save' : 'Save file', file.save],
      ]
  return (
    <>
      {file.element}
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
    </>
  )
}

// CalmCodeRow's More items for a usePlaygroundFile (Turtle and Arcade playgrounds, Ryan OK 11 Dec).
export function playgroundFileItems(file, running) {
  return [
    { id: 'open-file', icon: '📂', label: 'Open file', onClick: file.pick, disabled: running },
    { id: 'save-file', icon: '💾', label: 'Save file', onClick: file.save },
  ]
}

// `pick` (the device's file picker), `save` (a .py download), `openMenu` (the phone's File dialog)
// and `element` (the hidden picker and dialog, rendered once). `running`: Arcade's game, not cs's.
export function usePlaygroundFile({ cs, task, running = cs.running }) {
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
      const here = buttons.indexOf(document.activeElement)
      const at = here < 0 && event.shiftKey ? -1 : here + (event.shiftKey ? -1 : 1)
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
        ['Open file', fromMenu(pick), false, running],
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
  const openMenu = () => setAsk({ menu: true, opener: document.activeElement })

  const element = (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".py,text/x-python"
        hidden
        data-testid="playground-open-file-input"
        onChange={handlePick}
      />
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
              <div>
                <h2 id="playground-file-title" style={s.title}>
                  {title}
                </h2>
              </div>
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
  return { pick, save, openMenu, element }
}

const REPLACE_NOTE =
  'It will replace the code on this page.\nSave yours first if you want to keep it.'

const s = {
  overlay: { zIndex: 1200, padding: 16, overflowWrap: 'anywhere' },
  panel: { background: 'var(--ui-surface, #fff)', width: 'min(500px, 100%)', overflow: 'hidden' },
  title: { margin: 0, padding: '14px 22px', fontSize: '1.15rem' },
  text: { margin: 0, padding: '22px 22px 6px', lineHeight: 1.6, whiteSpace: 'pre-line' },
  actions: { display: 'flex', flexWrap: 'wrap', gap: 10, padding: '16px 22px 22px' },
  btn: { minHeight: 44, flex: '1 1 auto' },
}
