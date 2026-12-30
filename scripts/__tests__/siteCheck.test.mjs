// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { checkSite } from '../site-check.mjs'

const SITE = 'https://example.test/'
const PAGE =
  '<div id="root"></div><script type="module" crossorigin src="/assets/index-a1.js"></script>'

// Each entry is a path's answers in turn: [status, body] or an Error. The last one repeats.
function site(files) {
  const asked = []
  const fetchImpl = async (url) => {
    const { pathname } = new URL(url)
    asked.push(pathname)
    const answers = files[pathname] ?? [[404, 'not found']]
    const answer = answers.length > 1 ? answers.shift() : answers[0]
    if (answer instanceof Error) throw answer
    return new Response(answer[1], { status: answer[0] })
  }
  return { fetchImpl, asked }
}

const check = (fetchImpl) => checkSite(SITE, { fetchImpl, wait: async () => {} })

describe('site check', () => {
  it('passes when the front page and its script open', async () => {
    const { fetchImpl, asked } = site({
      '/': [[200, PAGE]],
      '/assets/index-a1.js': [[200, 'js']],
    })
    expect(await check(fetchImpl)).toEqual({ ok: true })
    expect(asked).toEqual(['/', '/assets/index-a1.js'])
  })

  it('fails when the front page is not found, as on 28 December', async () => {
    const result = await check(site({}).fetchImpl)
    expect(result).toEqual({ ok: false, problem: 'https://example.test/ answered 404' })
  })

  it('fails when the page is not LaunchPad', async () => {
    const result = await check(site({ '/': [[200, '<h1>Parked domain</h1>']] }).fetchImpl)
    expect(result.ok).toBe(false)
    expect(result.problem).toContain('not the LaunchPad page')
  })

  it('fails when the page opens but its script is missing (a blank screen)', async () => {
    const result = await check(site({ '/': [[200, PAGE]] }).fetchImpl)
    expect(result).toEqual({
      ok: false,
      problem: 'https://example.test/assets/index-a1.js answered 404',
    })
  })

  it('does not raise the alarm over one bad answer', async () => {
    const { fetchImpl } = site({
      '/': [new Error('socket hang up'), [503, 'busy'], [200, PAGE]],
      '/assets/index-a1.js': [[200, 'js']],
    })
    expect(await check(fetchImpl)).toEqual({ ok: true })
  })
})
