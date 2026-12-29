// Does the live site open? Run by .github/workflows/site-check.yml after each release and every
// hour: a failed run is what makes GitHub send its email. Checks the front page and the app's
// own script, so both "not found" and a blank screen are caught.
//
//   node scripts/site-check.mjs <site URL>
import { pathToFileURL } from 'node:url'

const ATTEMPTS = 4
const RETRY_MS = 30_000
const TIMEOUT_MS = 20_000
const APP_SCRIPT = /<script[^>]+src="([^"]*assets\/[^"]+\.js)"/

async function read(url, fetchImpl) {
  const response = await fetchImpl(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: 'no-store',
  })
  if (!response.ok) throw new Error(`${url} answered ${response.status}`)
  return response.text()
}

async function look(siteUrl, fetchImpl) {
  const page = await read(siteUrl, fetchImpl)
  const script = page.includes('id="root"') && page.match(APP_SCRIPT)?.[1]
  if (!script) throw new Error(`${siteUrl} opened but is not the LaunchPad page`)
  await read(new URL(script, siteUrl).href, fetchImpl)
}

export async function checkSite(
  siteUrl,
  { fetchImpl = fetch, wait = (ms) => new Promise((done) => setTimeout(done, ms)) } = {}
) {
  let problem
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    try {
      await look(siteUrl, fetchImpl)
      return { ok: true }
    } catch (error) {
      problem = error.message
      if (attempt < ATTEMPTS) await wait(RETRY_MS)
    }
  }
  return { ok: false, problem }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const siteUrl = process.argv[2]
  if (!siteUrl) {
    console.error('usage: node scripts/site-check.mjs <site URL>')
    process.exit(2)
  }
  const { ok, problem } = await checkSite(siteUrl)
  console.log(ok ? `${siteUrl} opens` : `SITE DOWN: ${problem}`)
  process.exit(ok ? 0 : 1)
}
