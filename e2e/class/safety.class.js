import { test, expect } from './classTest.js'
import { signInAnonymously, tryDatabaseWrite, tryDocumentWrite } from './emulators.js'

// Proof that the pretend class is a fair test and a safe one: the real rules are in force, and
// no browser in it can reach anything but this machine.

test('the real security rules are loaded: a student cannot write what is not theirs', async ({
  classroom,
}) => {
  const tutor = await classroom.tutor()
  await tutor.startSession()
  const { localId, idToken } = await signInAnonymously()
  expect(idToken).toBeTruthy()
  const session = classroom.sessionPath
  const students = `${session}/students`

  expect(await tryDatabaseWrite(`${session}/currentTaskId`, 4, idToken)).toBe(401)
  expect(await tryDatabaseWrite(`${students}/someone-else/displayName`, 'Mine', idToken)).toBe(401)
  expect(await tryDocumentWrite(`lessons/${classroom.lesson.id}`, { title: 'x' }, idToken)).toBe(
    403
  )
  // Not simply everything refused: their own record is theirs to write.
  expect(await tryDatabaseWrite(`${students}/${localId}/displayName`, 'Student One', idToken)).toBe(
    200
  )
})

test('no browser in the class can reach the internet', async ({ classroom }) => {
  const { page } = await classroom.tutor()
  expect(classroom.outside).toEqual([])

  const live = 'demo-hsc-test-default-rtdb.firebaseio.com'
  const reached = await page.evaluate(async (host) => {
    const byFetch = await fetch(`https://${host}/.json`).then(
      () => true,
      () => false
    )
    const bySocket = await new Promise((resolve) => {
      const socket = new WebSocket(`wss://${host}/.ws`)
      socket.onmessage = () => resolve(true)
      socket.onclose = () => resolve(false)
    })
    return { byFetch, bySocket }
  }, live)

  expect(reached).toEqual({ byFetch: false, bySocket: false })
  // Both were caught, and would have failed the test at its end; these two were on purpose.
  expect(classroom.outside.splice(0)).toEqual([`https://${live}/.json`, `wss://${live}/.ws`])
})
