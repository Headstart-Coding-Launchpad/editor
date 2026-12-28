import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const script = /<script>([\s\S]*?)<\/script>/.exec(readFileSync('public/404.html', 'utf8'))[1]

function visit(pathname, search = '', hash = '') {
  let to
  new Function('location', script)({ pathname, search, hash, replace: (url) => (to = url) })
  return to
}

it('opens a bare name as a solo lesson, an app address as that page, and the rest as home', () => {
  expect(visit('/clicker-game')).toBe('/#/go/clicker-game')
  expect(visit('/clicker-game/')).toBe('/#/go/clicker-game')
  expect(visit('/lesson/abc', '?t=sam')).toBe('/#/lesson/abc?t=sam')
  expect(visit('/admin')).toBe('/#/admin')
  expect(visit('/assets/gone.js')).toBe('/')
  expect(visit('/<b>')).toBe('/')
  expect(visit('/recording/abc')).toBe('/#/recording/abc')
})

it('keeps an old link that still has /editor in it working', () => {
  expect(visit('/editor/', '', '#/lesson/abc?solo=true')).toBe('/#/lesson/abc?solo=true')
  expect(visit('/editor')).toBe('/')
  expect(visit('/editor/clicker-game')).toBe('/#/go/clicker-game')
})
