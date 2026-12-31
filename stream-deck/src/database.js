// Firebase over plain HTTPS, with nothing but fetch: an anonymous sign-in, a write, and listening to
// a path (https://firebase.google.com/docs/reference/rest/database). `config` is emulators.js or, in
// a release, the live project (rollup.config.mjs). All that is kept is the sign-in's own refresh
// token, handed to `remember`: there is no password.

const SOON_MS = 5 * 60_000 // a token this near its end is renewed first
const SLOW_MS = 10_000
export const LATE_MS = 3000 // a press slower than this is dropped, as LaunchPad would drop it
const SILENT_MS = 45_000 // Firebase says something at least every 30 seconds
const NO_LONGER_ANYONE = /TOKEN_EXPIRED|USER_NOT_FOUND|USER_DISABLED|INVALID_REFRESH_TOKEN/

export const SERVER_TIME = { '.sv': 'timestamp' }

/** `tree` with what one Firebase event changed. */
export function change(tree, path, data) {
  const [key, ...rest] = path.split('/').filter(Boolean)
  if (key === undefined) return data
  const { [key]: old, ...others } = tree ?? {}
  const value = change(old, rest.join('/'), data)
  const next = value == null ? others : { ...others, [key]: value }
  return Object.keys(next).length ? next : null
}

/** The events of a text/event-stream body, as { event, data }. `alive` hears every arrival. */
export async function* eventsOf(body, alive) {
  let text = ''
  for await (const part of body.pipeThrough(new TextDecoderStream())) {
    alive()
    const blocks = (text + part).split('\n\n')
    text = blocks.pop()
    for (const block of blocks) {
      const lines = block.split('\n').map((line) => /^(event|data): ?(.*)$/.exec(line))
      yield Object.fromEntries(lines.filter(Boolean).map(([, name, value]) => [name, value]))
    }
  }
}

export function createDatabase(config, { refreshToken, remember }) {
  let session = null // { uid, token, until }
  let signingIn = null
  const listening = new Set()

  // Refused may only mean the token ran out early, so the next try gets a new one.
  function refused(why) {
    if (session) session.until = 0
    throw new Error(`Firebase refused (${why})`)
  }

  async function ask(where, question) {
    const response = await fetch(`${config.signIn}${where}?key=${config.apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(question),
      signal: AbortSignal.timeout(SLOW_MS),
    })
    const answer = await response.json()
    if (!response.ok) throw new Error(`Sign-in refused: ${answer.error?.message}`)
    // The header is cut to the second: half of one is the fair guess.
    const date = Date.parse(response.headers.get('date'))
    if (date) database.offset = date + 500 - Date.now()
    return answer
  }

  // Null: Firebase no longer knows this sign-in. No answer at all throws, and the token is kept.
  async function renew() {
    try {
      const answer = await ask('securetoken.googleapis.com/v1/token', {
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      })
      return {
        localId: answer.user_id,
        idToken: answer.id_token,
        refreshToken: answer.refresh_token,
        expiresIn: answer.expires_in,
      }
    } catch (err) {
      if (NO_LONGER_ANYONE.test(err.message)) return null
      throw err
    }
  }

  async function startSession() {
    const answer =
      (refreshToken && (await renew())) ||
      (await ask('identitytoolkit.googleapis.com/v1/accounts:signUp', { returnSecureToken: true }))
    session = {
      uid: answer.localId,
      token: answer.idToken,
      until: Date.now() + Number(answer.expiresIn) * 1000 - SOON_MS,
    }
    if (answer.refreshToken !== refreshToken) {
      refreshToken = answer.refreshToken
      await remember(refreshToken)
    }
    return session
  }

  async function signIn() {
    if (session?.until > Date.now()) return session
    signingIn ??= startSession().finally(() => (signingIn = null))
    return signingIn
  }

  async function urlOf(path) {
    const query = new URLSearchParams({ auth: (await signIn()).token })
    if (config.namespace) query.set('ns', config.namespace)
    return `${config.database}/${path}.json?${query}`
  }

  const database = {
    offset: 0, // server time minus this computer's, to the second

    async uid() {
      return (await signIn()).uid
    },

    /**
     * Writes `value`; null deletes. Throws if Firebase refused it or did not answer in time. `by` is
     * a time after which it must not be sent or waited for.
     */
    async write(path, value, by) {
      const url = await urlOf(path)
      const left = by === undefined ? LATE_MS : by - Date.now()
      if (left <= 0) throw new Error('Too slow to send')
      const response = await fetch(url, {
        method: 'PUT',
        body: JSON.stringify(value),
        signal: AbortSignal.timeout(left),
      })
      if (!response.ok) refused(response.status)
    },

    /** What is at a path, once. */
    async read(path) {
      const response = await fetch(await urlOf(path), { signal: AbortSignal.timeout(SLOW_MS) })
      if (!response.ok) refused(response.status)
      return response.json()
    },

    /**
     * What is at a path now, and again each time it changes. `pathFor(uid)` gives the path. Ends or
     * throws when `signal` says so, the line drops, or Firebase refuses it.
     */
    async *listen(pathFor, signal) {
      const line = new AbortController()
      listening.add(line)
      let silence
      const alive = () => {
        clearTimeout(silence)
        silence = setTimeout(() => line.abort(), SILENT_MS)
      }
      try {
        const url = await urlOf(pathFor(await database.uid()))
        alive()
        const response = await fetch(url, {
          headers: { Accept: 'text/event-stream' },
          signal: AbortSignal.any([line.signal, signal]),
        })
        if (!response.ok) refused(response.status)
        let value = null
        for await (const { event, data } of eventsOf(response.body, alive)) {
          if (event === 'cancel' || event === 'auth_revoked') refused(event)
          if (event !== 'put' && event !== 'patch') continue
          const news = JSON.parse(data)
          const parts = event === 'put' ? { '': news.data } : news.data
          for (const [key, part] of Object.entries(parts))
            value = change(value, `${news.path}/${key}`, part)
          yield value
        }
      } finally {
        clearTimeout(silence)
        listening.delete(line)
        line.abort()
      }
    },

    /** Drops every line so each is made afresh: after a sleep they may be dead without a word. */
    reconnect() {
      for (const line of listening) line.abort()
    },
  }
  return database
}
