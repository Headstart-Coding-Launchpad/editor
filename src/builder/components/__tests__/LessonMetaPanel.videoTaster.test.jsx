import React, { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import LessonMetaPanel from '../LessonMetaPanel'

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(() => ({})),
  onSnapshot: vi.fn(() => () => {}),
}))
vi.mock('../../../shared/firebase', () => ({ firestore: {} }))
vi.mock('../../../shared/useAssets', () => ({
  useAssets: () => ({ lessonAssets: () => [], loading: true }),
}))
vi.mock('../../../shared/useLessonStorageAssets', () => ({
  useLessonStorageAssets: () => ({ storageAssets: [], refresh: () => {} }),
}))
vi.mock('../../../shared/useTypeAssets', () => ({
  useTypeAssets: () => ({ typeStorageAssets: [] }),
}))
vi.mock('../../../auth/useAuth', () => ({ useAuth: () => ({ role: 'teacher' }) }))
vi.mock('../LessonTopicSummary', () => ({ default: () => null }))

const companion = vi.hoisted(() => ({ find: null }))
vi.mock('../../../shared/lessonService', () => ({
  findSoloCompanion: (...args) => companion.find(...args),
}))

const lesson = {
  id: 'talking-robot',
  type: 'python',
  title: 'Build a Talking Robot',
  description: '',
  assetsPath: '/assets/talking-robot/',
  tasks: [],
}

function Panel({ start, seen }) {
  const [value, setValue] = useState(start)
  seen.lesson = value
  return <LessonMetaPanel lesson={value} onUpdate={setValue} />
}
function renderPanel(start) {
  const seen = {}
  render(<Panel start={start} seen={seen} />)
  return seen
}
const box = () => screen.getByRole('checkbox', { name: /Video taster/ })

describe('LessonMetaPanel Video taster tick box', () => {
  beforeEach(() => {
    companion.find = vi.fn(() => Promise.resolve(null))
  })

  it('is off with no field, sets true when ticked and false when unticked', async () => {
    const seen = renderPanel(lesson)
    expect(box()).not.toBeChecked()
    expect(companion.find).not.toHaveBeenCalled()
    fireEvent.click(box())
    expect(seen.lesson.videoTaster).toBe(true)
    await waitFor(() => expect(companion.find).toHaveBeenCalledWith('talking-robot'))
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(box())
    expect(seen.lesson.videoTaster).toBe(false)
  })

  it('warns while ticked when the lesson has a Solo Challenge attached', async () => {
    companion.find = vi.fn(() => Promise.resolve({ id: 'robot-solo', title: 'Robot Challenge' }))
    renderPanel({ ...lesson, videoTaster: true })
    expect(await screen.findByRole('alert')).toHaveTextContent(/Solo Challenge.*Robot Challenge/)
    fireEvent.click(box())
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('says nothing when the look-up fails', async () => {
    companion.find = vi.fn(() => Promise.reject(new Error('offline')))
    renderPanel({ ...lesson, videoTaster: true })
    await waitFor(() => expect(companion.find).toHaveBeenCalled())
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
