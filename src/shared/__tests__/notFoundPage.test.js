import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const script = /<script>([\s\S]*?)<\/script>/.exec(readFileSync('public/404.html', 'utf8'))[1]

function visit(pathname, search = '') {
  let to
  new Function('location', script)({ pathname, search, replace: (url) => (to = url) })
  return to
}

it('opens a bare name as a solo lesson, an app address as that page, and the rest as home', () => {
  expect(visit('/clicker-game')).toBe('/#/go/clicker-game')
  expect(visit('/clicker-game/')).toBe('/#/go/clicker-game')
  expect(visit('/lesson/abc', '?t=sam')).toBe('/#/lesson/abc?t=sam')
  expect(visit('/admin')).toBe('/#/admin')
  expect(visit('/assets/gone.js')).toBe('/')
  expect(visit('/<b>')).toBe('/')
})
