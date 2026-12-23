import React from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PlaygroundView from '../PlaygroundView'
import { getTaskScrub } from '../../../shared/scrub/scrubConfig.js'
import { getTaskRunOnOpen } from '../../../shared/scrub/runOnOpen.js'

let playgroundType = 'python'
let playgroundSearch = ''
const navigate = vi.fn()

vi.mock('react-router-dom', () => ({
  useParams: () => ({ type: playgroundType }),
  useSearchParams: () => [new URLSearchParams(playgroundSearch)],
  useNavigate: () => navigate,
  Navigate: ({ to, replace }) => (
    <a data-testid="redirect" data-replace={String(replace)} href={to} />
  ),
}))

vi.mock('../../components/PlaygroundKitChooser', () => ({
  default: () => <div data-testid="chooser" />,
}))

vi.mock('../StudentView', () => ({
  default: ({ lesson, playgroundBanner }) => (
    <>
      <output data-testid="lesson">{JSON.stringify(lesson)}</output>
      {playgroundBanner?.('kid-1')}
    </>
  ),
}))

function renderPlayground(type, search = type === 'python' ? 'kit=blank' : '') {
  playgroundType = type
  playgroundSearch = search
  render(<PlaygroundView />)
  return JSON.parse(screen.getByTestId('lesson').textContent)
}

describe('PlaygroundView', () => {
  beforeEach(() => {
    playgroundType = 'python'
  })

  it.each(['python', 'turtle', 'arcade', 'electronics', 'scratch'])(
    'does not seed an explainer for the %s playground',
    (type) => {
      const lesson = renderPlayground(type)

      expect(lesson.tasks[0]).not.toHaveProperty('explainer')
    }
  )

  it('opens a Turtle playground whose first Run draws a filled square', () => {
    const lesson = renderPlayground('turtle')

    expect(lesson).toMatchObject({ id: '__playground__turtle', isPlayground: true, type: 'turtle' })
    expect(lesson.tasks[0].starterCode).toMatch(/^import turtle\n/)
    expect(lesson.tasks[0].starterCode).toContain('turtle.begin_fill()')
  })

  it('starts the Arcade playground (Game kit) with a player the arrow keys move', () => {
    const task = renderPlayground('arcade').tasks[0]

    expect(task.starterCode).toContain('Sprite("player.png"')
    expect(task.starterCode).toContain('keys.horizontal')
    expect(task.arcadeDesign.sprites[0]).toMatchObject({ name: 'player.png', width: 8, height: 8 })
    expect(task.arcadeDesign.sprites[0].frames[0]).toHaveLength(64)
  })

  it.each([
    ['picture', 'load_image("pixel_fox")'],
    ['beats', 'from beats import *'],
    ['stage', 'from stage import *'],
  ])('opens the %s kit with its own starter and lesson id', (kit, snippet) => {
    const lesson = renderPlayground('python', `kit=${kit}`)

    expect(lesson.id).toBe(`__playground__python:${kit}`)
    expect(lesson.type).toBe('python')
    expect(lesson.tasks[0].starterCode).toContain(snippet)
  })

  it('keeps the Blank page kit on the original playground id, so earlier work still opens', () => {
    const lesson = renderPlayground('python', 'kit=blank')

    expect(lesson.id).toBe('__playground__python')
    expect(lesson.tasks[0].starterCode).toBe('')
  })

  // Scrub in the playground (Ryan OK 11 Dec 2026): drag a number, pick a colour or flip a
  // True / False; the drawing redraws live (Python: a Stage program). No checks on release, no
  // run on open, no redraw as you type (Ryan, 23 Dec 2026).
  it.each([
    ['python', 'kit=blank'],
    ['python', 'kit=stage'],
    ['python', 'kit=beats'],
    ['turtle', ''],
  ])('turns scrub on in the %s playground (%s)', (type, search) => {
    const task = renderPlayground(type, search).tasks[0]

    expect(getTaskScrub(task)).toMatchObject({ numbers: true, colours: true, booleans: true })
    expect(getTaskScrub(task).checkOnRelease).toBe(false)
    expect(getTaskRunOnOpen(task)).toBe(false)
    expect(task.scrub.typedRedraw).toBe(false)
  })

  it.each(['arcade', 'electronics', 'scratch'])('leaves scrub off in the %s playground', (type) => {
    expect(getTaskScrub(renderPlayground(type).tasks[0])).toBeNull()
  })

  it('enables sprite and tilemap editing in the Arcade playground', () => {
    const lesson = renderPlayground('arcade')

    expect(lesson.tasks[0].arcadeTools).toBe('both')
  })

  it('starts the Scratch playground with a blank workspace', () => {
    const lesson = renderPlayground('scratch')

    expect(lesson.tasks[0].starterBlocks).toBeNull()
    expect(lesson).toMatchObject({
      id: '__playground__scratch',
      isPlayground: true,
      type: 'scratch',
    })
  })

  it('lets students add extra sprites in the Scratch playground', () => {
    const lesson = renderPlayground('scratch')

    expect(lesson.tasks[0].allowAddSprite).toBe(true)
  })

  it('lets students remove any sprite, including default ones, in the Scratch playground', () => {
    const lesson = renderPlayground('scratch')

    expect(lesson.tasks[0].allowRemoveSprite).toBe(true)
    expect(lesson.tasks[0].allowRemoveStarterSprites).toBe(true)
  })

  it('uses an app-only persistence namespace and never lesson assets', () => {
    const lesson = renderPlayground('python')

    expect(lesson).toMatchObject({ id: '__playground__python', isPlayground: true })
  })

  it.each([
    ['turtle', '/playground/turtle'],
    ['game', '/playground/arcade'],
  ])("sends ?kit=%s to that kit's own playground", (kit, path) => {
    playgroundType = 'python'
    playgroundSearch = `kit=${kit}`
    render(<PlaygroundView />)

    const redirect = screen.getByTestId('redirect')
    expect(redirect).toHaveAttribute('href', path)
    expect(redirect).toHaveAttribute('data-replace', 'true')
    expect(screen.queryByTestId('chooser')).not.toBeInTheDocument()
  })

  it('shows the kit chooser for an unknown ?kit= id', () => {
    playgroundType = 'python'
    playgroundSearch = 'kit=nope'
    render(<PlaygroundView />)

    expect(screen.getByTestId('chooser')).toBeInTheDocument()
    expect(screen.queryByTestId('redirect')).not.toBeInTheDocument()
  })

  // Lesson end -> playground carry (Ryan, 9 Dec 2026, sketch OK).
  describe('arriving with code from a lesson', () => {
    const SLOT = 'headstart___playground__python_1_kid-1'
    const LESSON_SAVE = 'headstart_quiz-1_2_kid-1'
    const query = 'kit=blank&from=quiz-1&task=2&title=Build+a+Quiz+Game'
    const banner = () => document.querySelector('.playground-carry')
    beforeEach(() => {
      localStorage.clear()
      navigate.mockClear()
      localStorage.setItem(LESSON_SAVE, JSON.stringify({ code: 'print("quiz")' }))
    })

    it('says whose code it is, offers Start empty instead and drops the query', () => {
      localStorage.setItem(SLOT, JSON.stringify({ code: 'print("quiz")' }))
      renderPlayground('python', query)

      expect(banner()).toHaveTextContent('Your code from Build a Quiz Game')
      expect(navigate).toHaveBeenCalledWith('/playground/python?kit=blank', { replace: true })
      fireEvent.click(screen.getByRole('button', { name: 'Start empty instead' }))
      expect(localStorage.getItem(SLOT)).toBeNull()
      expect(banner()).toBeNull()
    })

    it('with playground work already there, asks; Use lesson code keeps the old code first', () => {
      localStorage.setItem(SLOT, JSON.stringify({ code: 'print("mine")' }))
      renderPlayground('python', `${query}&pick=1`)

      expect(JSON.parse(localStorage.getItem(SLOT)).code).toBe('print("mine")')
      fireEvent.click(screen.getByRole('button', { name: 'Use lesson code' }))
      expect(JSON.parse(localStorage.getItem(SLOT)).code).toBe('print("quiz")')
      const kept = 'headstart___playground__python_module_python_sandbox_kid-1'
      expect(JSON.parse(localStorage.getItem(kept)).code).toBe('print("mine")')
      expect(banner()).toHaveTextContent('your earlier playground code is kept')
    })

    it('Keep my playground leaves the playground as it was', () => {
      localStorage.setItem(SLOT, JSON.stringify({ code: 'print("mine")' }))
      renderPlayground('python', `${query}&pick=1`)

      fireEvent.click(screen.getByRole('button', { name: 'Keep my playground' }))
      expect(JSON.parse(localStorage.getItem(SLOT)).code).toBe('print("mine")')
      expect(banner()).toBeNull()
    })

    it('with a different backup already kept, offers only Keep my playground and changes nothing', () => {
      const kept = 'headstart___playground__python_module_python_sandbox_kid-1'
      localStorage.setItem(kept, JSON.stringify({ code: 'print("first")' }))
      localStorage.setItem(SLOT, JSON.stringify({ code: 'print("second")' }))
      renderPlayground('python', `${query}&pick=1`)

      expect(banner()).toHaveTextContent('Your playground already has saved work')
      expect(screen.queryByRole('button', { name: 'Use lesson code' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Start empty instead' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Keep my playground' })).toBeInTheDocument()
      expect(JSON.parse(localStorage.getItem(kept)).code).toBe('print("first")')
    })

    it('a hand-made or stale link shows no banner and changes nothing', () => {
      localStorage.removeItem(LESSON_SAVE)
      localStorage.setItem(SLOT, JSON.stringify({ code: 'print("mine")' }))
      renderPlayground('python', query)
      expect(banner()).toBeNull()
      cleanup()
      renderPlayground('python', `${query}&pick=1`)
      expect(banner()).toBeNull()
      expect(JSON.parse(localStorage.getItem(SLOT)).code).toBe('print("mine")')
    })

    it('drops the carry when the playground changes type', () => {
      localStorage.setItem(SLOT, JSON.stringify({ code: 'print("quiz")' }))
      playgroundType = 'python'
      playgroundSearch = query
      const { rerender } = render(<PlaygroundView />)
      expect(banner()).not.toBeNull()

      playgroundType = 'turtle'
      playgroundSearch = ''
      rerender(<PlaygroundView />)
      expect(banner()).toBeNull()
      playgroundType = 'python'
      playgroundSearch = 'kit=blank'
      rerender(<PlaygroundView />)
      expect(banner()).toBeNull()
    })
  })
})
