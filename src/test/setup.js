import { afterEach, vi } from 'vitest'

// Session listeners wait for a Firebase sign-in (#288). Unit tests mock firebase/database
// per file, so the stand-in is "already signed in": it attaches through that file's onValue.
// onValueWhenSignedIn.test.js tests the real module.
vi.mock('../shared/onValueWhenSignedIn.js', async () => {
  const { onValue } = await import('firebase/database')
  return { onValueWhenSignedIn: (dbRef, callback) => onValue(dbRef, callback) }
})

// Pure-logic test files opt into the faster Node environment with a
// `// @vitest-environment node` docblock. Everything browser-only below is skipped for
// them, including the Testing Library imports, which are slow to load.
if (typeof window !== 'undefined') {
  await import('@testing-library/jest-dom')
  const { configure } = await import('@testing-library/react')

  // waitFor/findBy default to 1s, which is tight for full views like StudentView on a busy
  // CI runner. A longer ceiling only costs time when an assertion is genuinely failing.
  configure({ asyncUtilTimeout: 5000 })

  // Saved student work is keyed by lesson + task + student, and many tests reuse the same
  // ids. Without a reset, whatever one test saved (including an empty snapshot written when a
  // session ends before starter code loads) became the next test's "saved work", replacing
  // its starter code. That made StudentView's pseudo-task test fail whenever the earlier
  // test's timing let it save "" first. Every test starts with empty storage.
  afterEach(() => {
    window.localStorage?.clear?.()
    window.sessionStorage?.clear?.()
  })

  // Blockly.inject preloads its click sounds from the internet with Node's real fetch. When
  // that fails the rejection is unhandled and the suite exits 1 with every test passing.
  // Arcade's ArcadePreview preloads Pyodide the same way. Answer those with an empty file;
  // every other request goes through unchanged. The app's own /blockly-media/ sounds are
  // relative addresses, which Node's fetch cannot parse, so they are answered too.
  const realFetch = globalThis.fetch
  globalThis.fetch = (input, init) =>
    /^(https:\/\/(blockly-demo\.appspot\.com|cdn\.jsdelivr\.net\/pyodide)|\/blockly-media)\//.test(
      String(input?.url ?? input)
    )
      ? Promise.resolve(new Response(new ArrayBuffer(0)))
      : realFetch(input, init)

  // Query jsdom's storage instead of Node's native getter, which warns when no
  // persistence file is configured in recent Node versions.
  if (typeof window.localStorage?.clear !== 'function') {
    const values = new Map()
    const storage = {
      get length() {
        return values.size
      },
      clear: () => values.clear(),
      getItem: (key) => (values.has(String(key)) ? values.get(String(key)) : null),
      key: (index) => Array.from(values.keys())[index] ?? null,
      removeItem: (key) => values.delete(String(key)),
      setItem: (key, value) => values.set(String(key), String(value)),
    }
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
  }

  // matchMedia mock — jsdom does not implement it
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  })

  // ResizeObserver — jsdom does not implement it. No-op by default so components that
  // merely mount it (SplitPane's minLeftPx, useElementSize, ScratchWorkspace) don't crash;
  // tests that need to actually drive resize behavior stub it locally instead (see
  // useElementSize.test.jsx) — a local `globalThis.ResizeObserver = ...` override in a test
  // takes precedence for that test and is expected to restore this default afterward.
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
}

// Blob URL mocks
global.URL.createObjectURL = () => 'blob:mock-url'
global.URL.revokeObjectURL = () => {}

// crypto.randomUUID mock for predictable IDs in tests
if (!global.crypto) {
  global.crypto = {}
}
if (!global.crypto.randomUUID) {
  let counter = 0
  global.crypto.randomUUID = () => `test-uuid-${++counter}`
}
