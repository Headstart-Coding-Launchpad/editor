import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { facesOf } from '../src/faces.js'
import { APPROVED, KEYS, jobsOf } from '../src/keys.js'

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

  it('make both approved pages between them', () => {
    const jobs = APPROVED.map((id) => (id ? jobsOf(KEYS.find((key) => key.id === id)) : {}))
    // prettier-ignore
    expect(jobs.map((job) => job.recording || null)).toEqual([
      'rec-time', 'rec-task', 'rec-line', 'rec-take', 'rec-obs',
      'rec-stop', null, 'rec-restart', null, 'rec-your-go',
      'rec-pause', null, null, 'rec-back-line', 'rec-next-line',
    ])
    expect(jobs[4].class || jobs[9].class).toBeFalsy()
  })
})

describe("a key's settings page", () => {
  afterEach(() => vi.unstubAllGlobals())

  const open = async (id, settings) => {
    const sent = []
    vi.stubGlobal(
      'WebSocket',
      class extends EventTarget {
        send = (message) => sent.push(JSON.parse(message))
      }
    )
    document.body.innerHTML = /<body>([\s\S]*)<script/.exec(read('ui/key.html'))[1]
    await import('../src/settings.js')
    const about = {
      action: `com.headstartcoding.launchpad.${id}`,
      context: 'key-1',
      payload: { settings },
    }
    globalThis.connectElgatoStreamDeckSocket(1, 'page', 'register', '{}', JSON.stringify(about))
    return { list: document.querySelector('select'), sent }
  }

  it('says what a key does while recording, and changes it', async () => {
    const { list, sent } = await open('go-live', {})
    expect(document.body.textContent).toContain('While recording, this key is')
    expect(list.value).toBe('rec-restart')
    list.value = 'rec-stop'
    list.dispatchEvent(new Event('change'))
    expect(sent).toEqual([
      {
        event: 'setSettings',
        action: 'com.headstartcoding.launchpad.go-live',
        context: 'key-1',
        payload: { also: 'rec-stop' },
      },
    ])
  })

  it('gives a recording key a job in a class, or none', async () => {
    expect((await open('rec-your-go', {})).list.value).toBe('')
    expect((await open('rec-your-go', { also: 'nudge' })).list.value).toBe('nudge')
    expect((await open('go-live', { also: '' })).list.value).toBe('')
    expect(document.body.textContent).toContain('While recording')
  })
})
