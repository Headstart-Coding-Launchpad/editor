// The Python playground's Open file and Save file (PlaygroundFileButtons): a .py file from the
// device, read in the browser. Nothing goes to Python's own files or to Firebase.
export const MAX_PY_FILE_BYTES = 200 * 1024

/** `{ code }`, or `{ error }`: a kind sentence for the child. Line endings become \n. */
export async function readPyFile(file) {
  const name = file.name
  if (!/\.py$/i.test(name))
    return { error: `LaunchPad opens Python files, whose names end in .py.` }
  if (file.size > MAX_PY_FILE_BYTES)
    return { error: `${name} is too big to open here. LaunchPad opens files up to 200 KB.` }
  // TextDecoder drops a UTF-8 BOM; a NUL byte means a picture or other binary file.
  const text = new TextDecoder().decode(await file.arrayBuffer())
  if (text.includes('\0')) return { error: `${name} doesn't look like Python code.` }
  return { code: text.replace(/\r\n?/g, '\n') }
}

/** A safe file name for Save file: "Stage playground" -> stage_playground.py. */
export function pyFileName(title) {
  const base = String(title ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return `${base || 'my_code'}.py`
}
