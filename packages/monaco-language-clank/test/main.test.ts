import {expect, test} from 'bun:test'

import stringifyClank from 'stringify-clank'

import {tokenize} from '../../../test/tokenize.ts'
import definition from '../src/main.ts'

const clankTokens = (text: string) => {
  const tokens = tokenize('clank', definition.language, text)
  return (type: string) => tokens.filter(token => token.type === `${type}.clank`).map(token => token.text)
}
test('Clank tables distinguish column names and the header separator from cells', () => {
  const text = stringifyClank([{
    'display name': 'Alice',
    ':': ':',
    ':id': 42,
  }, {
    ':id': 5,
    'display name': 'Bob',
  }], {tableThreshold: 2})
  const tokens = clankTokens(text)
  expect(tokens('key')).toEqual(['"display name"', '":"', ':id'])
  expect(tokens('delimiter')).toEqual([':'])
  expect(tokens('string')).toEqual(['Alice', ':', 'Bob'])
  expect(tokens('number')).toEqual(['42', '5'])
  expect(tokens('keyword')).toEqual(['undefined'])
})
test('Clank resumes normal cell tokens on each line of a numeric-first table', () => {
  const text = stringifyClank([{
    'user id': 1,
    name: 'Alice',
  }, {
    'user id': 2,
    name: 'Bob',
  }])
  const tokens = clankTokens(text)
  expect(tokens('key')).toEqual(['"user id"', 'name'])
  expect(tokens('delimiter')).toEqual([':'])
  expect(tokens('number')).toEqual(['1', '2'])
  expect(tokens('string')).toEqual(['Alice', 'Bob'])
})
test('Clank table cells can contain tables, packed containers and ordinary values', () => {
  const text = stringifyClank({
    users: [{pets: [{name: 'Rex'}, {name: 'Milo'}]}, {pets: [true, {id: 5}, null, [1]]}],
    after: false,
  })
  const tokens = clankTokens(text)
  expect(tokens('key')).toEqual(['pets', 'name'])
  expect(tokens('delimiter')).toEqual([':', ':'])
  expect(tokens('string')).toEqual(['users', 'Rex', 'Milo', 'id', 'after'])
  expect(tokens('keyword')).toEqual(['true', 'null', 'false'])
  expect(tokens('number')).toEqual(['5', '1'])
})
test('Clank distinguishes brackets inside bare strings from adjacent containers', () => {
  const text = stringifyClank(['true{{suffix', 'user[0].name', 'build]42', ':', 1, [{id: 2}, {id: 3}]])
  const tokens = clankTokens(text)
  expect(tokens('string')).toEqual(['true{{suffix', 'user[0].name', 'build]42', ':'])
  expect(tokens('key')).toEqual(['id'])
  expect(tokens('number')).toEqual(['1', '2', '3'])
})
test('Clank separates compact arrays, objects and quoted table headers from adjacent scalars', () => {
  const text = stringifyClank([[1, 2], [-3.5, 4], true, [Infinity], null, {'first name': 'Alice'}, 'next', [{'user id': 5}, {'user id': 6}]])
  const tokens = clankTokens(text)
  expect(tokens('number')).toEqual(['1', '2', '-3.5', '4', 'Infinity', '5', '6'])
  expect(tokens('keyword')).toEqual(['true', 'null'])
  expect(tokens('string')).toEqual(['"first name"', 'Alice', 'next'])
  expect(tokens('key')).toEqual(['"user id"'])
})
test('Clank quotes are literal across backslashes, line breaks and table syntax', () => {
  const text = stringifyClank(['42', 'C:\\Program Files\\', 'say "hello"', 'two\n{{ : }}', true])
  const tokens = clankTokens(text)
  expect(tokens('string')).toEqual(['"42"', '"C:\\Program Files\\"', '\'say "hello"\'', '"two', '{{ : }}"'])
  expect(tokens('keyword')).toEqual(['true'])
})
test('Clank fences preserve the header or cell context until the matching delimiter', () => {
  const name = 'it\'s "here"\n```'
  const message = `${name}\n~~~\ntrue {{ : }}`
  const text = stringifyClank([{
    id: 1,
    [name]: message,
  }], {tableThreshold: 1})
  const tokens = clankTokens(text)
  expect(tokens('key')).toEqual(['id', '~~~', 'it\'s "here"', '```', '~~~'])
  expect(tokens('delimiter')).toEqual([':'])
  expect(tokens('string')).toEqual(['````', 'it\'s "here"', '```', '~~~', 'true {{ : }}', '````'])
  expect(tokens('number')).toEqual(['1'])
})
