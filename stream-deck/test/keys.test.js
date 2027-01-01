import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { facesOf } from '../src/faces.js'
import { APPROVED, KEYS } from '../src/keys.js'

const FOLDER = join(import.meta.dirname, '../com.headstartcoding.launchpad.sdPlugin')
const read = (name) => readFileSync(join(FOLDER, name), 'utf8')

const CLASS = {
  kind: 'class',
  task: { number: 1, of: 2 },
  counts: { here: 0, done: 0, away: 0, needs: 0, badges: 0 },
}
const RECORDING = { kind: 'recording', task: { number: 1, of: 2 }, rec: { state: 'off' } }

describe('the keys', () => {
  it("are the actions in Stream Deck's list, each with its icon", () => {
    const { Actions, UUID } = JSON.parse(read('manifest.json'))
    expect(Actions.map((action) => [action.UUID, action.Name])).toEqual(
      KEYS.map(({ id, name }) => [`${UUID}.${id}`, name])
    )
    for (const { Icon } of Actions) expect(read(`${Icon}.svg`)).toMatch(/^<svg/)
  })

  it('each have a face, and every face has a key', () => {
    for (const entry of [CLASS, RECORDING]) {
      const ids = KEYS.filter(({ page }) => page === entry.kind).map(({ id }) => id)
      expect(Object.keys(facesOf(entry, 0)).sort()).toEqual(ids.sort())
    }
  })

  it('make the two approved profiles, matching keys in the same positions', () => {
    const rows = ({ class: inClass, recording }) => inClass.map((id, i) => [id, recording[i]])
    // prettier-ignore
    expect(rows(APPROVED)).toEqual([
      ['task', 'rec-time'], ['done', 'rec-task'], ['needs-you', 'rec-line'],
      ['badges', 'rec-take'], ['class-rec', 'rec-obs'],
      ['countdown', 'rec-stop'], ['nudge', null], ['go-live', 'rec-restart'],
      ['award', null], ['class-rec-next', 'rec-your-go'],
      ['back-task', 'rec-pause'], [null, null], [null, null],
      ['not-now', 'rec-back-line'], ['next-task', 'rec-next-line'],
    ])
    for (const [page, ids] of Object.entries(APPROVED))
      for (const id of ids.filter(Boolean))
        expect(KEYS.find((key) => key.id === id).page).toBe(page)
  })

  it('have nothing to set: a key is what its name says', () => {
    expect(read('manifest.json')).not.toMatch(/PropertyInspector/)
  })
})
