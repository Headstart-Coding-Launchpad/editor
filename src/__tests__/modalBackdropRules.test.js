import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// The shared dialog rules in index.css style a backdrop's own panel. A second dialog nested
// inside that backdrop (the Student card's "Send hint" box) must keep its own look: painted as
// a "header", its whole panel went purple with unreadable text.
const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  ''
)
const panelRules = [...css.matchAll(/(?:^|[}{])\s*([^{}@]*\.ui-modal-backdrop\s*>[^{}]*)\{/g)]
  .flatMap((match) => match[1].split(','))
  .map((selector) => selector.trim())
  .filter((selector) => selector.startsWith('.ui-modal-backdrop >'))

function dialog() {
  document.body.innerHTML = `
    <div class="ui-modal-backdrop">
      <div id="panel"><div id="header"><span id="title">Card</span></div></div>
      <div id="nested-overlay">
        <div id="nested-panel"><div id="nested-header"><span>Send hint</span></div></div>
      </div>
    </div>`
  return (id) => document.getElementById(id)
}

const matching = (element) => panelRules.filter((selector) => element.matches(selector))

describe('shared dialog backdrop rules', () => {
  it('still style the backdrop panel, its header and title', () => {
    const el = dialog()
    expect(matching(el('panel')).length).toBeGreaterThan(0)
    expect(matching(el('header')).length).toBeGreaterThan(0)
    expect(matching(el('title')).length).toBeGreaterThan(0)
  })

  it('leave a dialog nested beside the panel alone', () => {
    const el = dialog()
    expect(matching(el('nested-overlay'))).toEqual([])
    expect(matching(el('nested-panel'))).toEqual([])
  })
})
