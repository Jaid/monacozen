import {expect, test} from 'bun:test'

import {tokenize} from '../../../test/tokenize.ts'
import definition from '../src/main.ts'

test('LogsQL distinguishes raw strings from comments and pipeline keywords', () => {
  const tokens = tokenize('logsql', definition.language, 'service.name:`#api` | STATS count() # total')
  expect(tokens).toContainEqual({
    text: 'service.name',
    type: 'key.logsql',
  })
  expect(tokens).toContainEqual({
    text: '`#api`',
    type: 'string.logsql',
  })
  expect(tokens).toContainEqual({
    text: 'STATS',
    type: 'keyword.logsql',
  })
  expect(tokens).toContainEqual({
    text: '# total',
    type: 'comment.logsql',
  })
})
