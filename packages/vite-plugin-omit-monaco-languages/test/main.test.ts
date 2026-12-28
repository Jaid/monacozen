import {expect, test} from 'bun:test'

import omitLanguages from '../src/main.ts'

const entry = new URL(import.meta.resolve('monaco-editor'))
const source = await Bun.file(entry).text()
test('removes only the selected language registrations', () => {
  const {transform} = omitLanguages({languages: ['abap', 'apex']})
  expect(transform.filter.id.test(entry.pathname)).toBe(true)
  const {code} = transform.handler(source)
  expect(code).not.toMatch(/definitions\/(?:abap|apex)\//u)
  expect(code).toContain('definitions/python/register.js')
})
test('identifies unknown languages', () => {
  const {transform} = omitLanguages({languages: ['abap', 'unknown-language']})
  expect(() => transform.handler(source)).toThrow('unknown-language')
})
