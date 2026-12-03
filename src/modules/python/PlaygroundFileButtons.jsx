import React, { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { downloadTextFile } from '../../shared/launchpadCodeFile'
import { starterCodeOf } from '../moduleContract'
import { pyFileName, readPyFile } from './playgroundFile'

// The Python playground's Open file and Save file, before Blocks in the code row (sketch "Open a
// .py file", Ryan OK 3 Dec 2026). Opening over code on the page asks first; an empty or untouched
// starter page opens at once. Save file keeps the name of the file last opened. A tight row (a
// phone) has one File button instead, its two choices in the same dialog, so Run stays on the row.
export default function PlaygroundFileButtons({ cs, task, short, tight }) {
  const inputRef = useRef(null)
  const [fileName, setFileName] = useState(null)
  // The dialog: { menu } (File), { name, code } to confirm a pick, or { name, error }.
  const [ask, setAsk] = useState(null)
  const close = () => setAsk(null)
  const pick = () => inputRef.current?.click()
  const save = () => downloadTextFile(cs.code, fileName ?? pyFileName(task?.title), 'text/x-python')
  const open = ({ name, code }, saveFirst = false) => {
    if (saveFirst) save()
    cs.handleCodeChange(code)
    setFileName(name)
    close()
  }

  async function handlePick(event) {
    const file = event.target.files?.[0]
    // Cleared at once, so picking the same file again still counts as a pick.
    event.target.value = ''
    if (!file) return
    const picked = { name: file.name, ...(await readPyFile(file)) }
    if (!picked.error && (!cs.code.trim() || cs.code === starterCodeOf(task))) open(picked)
    else setAsk(picked)
  }
  const fromMenu = (action) => () => {
    close()
    action()
  }
  // [label, action, the main (filled, focused) choice]
  const choices = ask?.menu
    ? [
        ['Open file', fromMenu(pick)],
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
    ? [['File', 'File', () => setAsk({ menu: true })]]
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
          disabled={cs.running && name !== 'Save file'}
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
            onKeyDown={(event) => event.key === 'Escape' && close()}
          >
            <div style={s.panel}>
              <div style={s.head}>
                <h2 id="playground-file-title" style={s.title}>
                  {title}
                </h2>
              </div>
              {!ask.menu && <p style={s.text}>{ask.error ?? REPLACE_NOTE}</p>}
              <div style={s.actions}>
                {choices.map(([label, onClick, main]) => (
                  <button
                    key={label}
                    className={main ? 'btn-primary' : 'btn-ghost-outline'}
                    style={s.btn}
                    onClick={onClick}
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
  overlay: { zIndex: 1200, padding: 16 },
  panel: { background: 'var(--ui-surface, #fff)', width: 'min(500px, 100%)', overflow: 'hidden' },
  head: { padding: '14px 22px' },
  title: { margin: 0, fontSize: '1.15rem' },
  text: { margin: 0, padding: '22px 22px 6px', lineHeight: 1.6, whiteSpace: 'pre-line' },
  actions: { display: 'flex', flexWrap: 'wrap', gap: 10, padding: '16px 22px 22px' },
  btn: { minHeight: 44, flex: '1 1 auto' },
}
