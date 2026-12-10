import { describe, expect, it } from 'vitest'
import { MAX_PY_FILE_BYTES, pyFileName, readPyFile } from '../playgroundFile'

const file = (parts, name = 'my_dragon.py') => new File(parts, name)

describe('readPyFile', () => {
  it('reads a .py file as its code', async () => {
    expect(await readPyFile(file(['print("hi")\n']))).toEqual({ code: 'print("hi")\n' })
  })

  it('accepts .PY in any case', async () => {
    expect(await readPyFile(file(['x = 1'], 'GAME.PY'))).toEqual({ code: 'x = 1' })
  })

  it('turns Windows line endings into plain newlines', async () => {
    expect((await readPyFile(file(['a = 1\r\nb = 2\r\n']))).code).toBe('a = 1\nb = 2\n')
  })

  it('drops a UTF-8 BOM and keeps emoji', async () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('d = "🐉"')])
    expect((await readPyFile(file([bytes]))).code).toBe('d = "🐉"')
  })

  it('leaves tabs and spaces as they are', async () => {
    const code = 'if True:\n\tprint(1)\n    print(2)\n'
    expect((await readPyFile(file([code]))).code).toBe(code)
  })

  it('refuses a file whose name does not end in .py', async () => {
    const { error } = await readPyFile(file(['hi'], 'notes.txt'))
    expect(error).toMatch(/\.py/)
  })

  it('refuses a binary file', async () => {
    const { error } = await readPyFile(file([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 1])]))
    expect(error).toMatch(/doesn.t look like Python code/)
  })

  it('reads a non-UTF-8 file as Windows text instead of replacement characters', async () => {
    const bytes = new Uint8Array([...new TextEncoder().encode('print("caf'), 0xe9, 0x22, 0x29])
    expect((await readPyFile(file([bytes]))).code).toBe('print("café")')
  })

  it('says kindly when the device cannot read the file', async () => {
    const broken = file(['x = 1'])
    broken.arrayBuffer = () => Promise.reject(new Error('NotReadableError'))
    expect((await readPyFile(broken)).error).toMatch(/couldn.t read .*try picking it again/i)
  })

  it('refuses a file over the size cap without reading it', async () => {
    const big = file(['#'.repeat(MAX_PY_FILE_BYTES + 1)])
    const { error } = await readPyFile(big)
    expect(error).toMatch(/too big/)
    expect(error).toMatch(/200 KB/)
  })
})

describe('pyFileName', () => {
  it('makes a safe .py name from a title', () => {
    expect(pyFileName('Stage playground')).toBe('stage_playground.py')
    expect(pyFileName('  ')).toBe('my_code.py')
    expect(pyFileName(undefined)).toBe('my_code.py')
  })
})
