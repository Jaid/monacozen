import {expect, test} from 'bun:test'

import omitFeatures from '../src/main.ts'

const entry = new URL(import.meta.resolve('monaco-editor'))
const source = await Bun.file(entry).text()
test('removes language services without removing their syntax highlighting', () => {
  const {transform} = omitFeatures({features: ['css', 'typescript']})
  expect(transform.filter.id.test(entry.pathname)).toBe(true)
  const {code} = transform.handler(source)
  expect(code).not.toMatch(/features\/(?:css|typescript)\/| as (?:css|typescript) \}/u)
  expect(code).toContain('features/json/register.js')
  expect(code).toContain('as json')
  expect(code).toContain('definitions/typescript/register.js')
})
test('reports a missing registration when the Monaco entry changes', () => {
  const {transform} = omitFeatures({features: ['css']})
  expect(() => transform.handler('export {}')).toThrow('css')
})
test('rejects direct worker imports for omitted services at build time', () => {
  const {load} = omitFeatures({features: ['typescript']})
  const worker = new URL('languages/features/typescript/ts.worker.js?worker', entry).pathname
  expect(load.filter.id.test(worker)).toBe(true)
  expect(() => load.handler(worker)).toThrow('typescript')
  expect(load.handler(new URL('languages/features/json/json.worker.js?worker', entry).pathname)).toBeUndefined()
})
