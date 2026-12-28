import {expect, test} from 'bun:test'

import stringifyClank from 'stringify-clank'

import {tokenize} from '../../../test/tokenize.ts'
import definition from '../src/main.ts'

test('Clank preserves raw multiline strings and resumes tokenization after the closing quote', () => {
  const text = stringifyClank({
    note: 'two\n#lines',
    enabled: true,
    age: 5,
  })
  const tokens = tokenize('clank', definition.language, text)
  expect(tokens).toContainEqual({
    text: "#lines'",
    type: 'string.clank',
  })
  expect(tokens).toContainEqual({
    text: 'true',
    type: 'keyword.clank',
  })
  expect(tokens).toContainEqual({
    text: '5',
    type: 'number.clank',
  })
})
test('Clank distinguishes quoted numbers and JSON escapes from literal backslashes', () => {
  const text = stringifyClank(['42', String.raw`a \nb`, "it's \b\u0000"])
  const tokens = tokenize('clank', definition.language, text)
  expect(tokens).toContainEqual({
    text: "'42'",
    type: 'string.clank',
  })
  expect(tokens.filter(token => token.type.startsWith('string.escape'))).toEqual([{
    text: String.raw`\b\u0000`,
    type: 'string.escape.clank',
  }])
})
