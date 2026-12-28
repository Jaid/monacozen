import {expect, test} from 'bun:test'

import addLanguages from '../src/main.ts'

const language = {
  id: 'logsql',
  module: 'monaco-language-logsql',
}
test('only targets the Monaco entry', () => {
  const {transform} = addLanguages({languages: [language]})
  const entry = new URL(import.meta.resolve('monaco-editor'))
  expect(transform.filter.id.test(entry.pathname)).toBe(true)
  expect(transform.filter.id.test('/src/index.js')).toBe(false)
})
test('rejects ambiguous and incomplete registrations', () => {
  expect(() => addLanguages({languages: [language, language]})).toThrow('unique')
  expect(() => addLanguages({languages: [{
    ...language,
    module: '',
  }]})).toThrow('module')
})
