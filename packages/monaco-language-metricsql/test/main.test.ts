import {expect, test} from 'bun:test'

import {tokenize} from '../../../test/tokenize.ts'
import definition from '../src/main.ts'

test('MetricsQL distinguishes Unicode labels from whitespace and PromQL extensions from calls', () => {
  const tokens = tokenize('metricsql', definition.language, 'rate(запросы{регион\u{202F}=~"eu.*"}[5m]) ifnot fallback')
  expect(tokens).toContainEqual({
    text: 'rate',
    type: 'type.identifier.metricsql',
  })
  expect(tokens).toContainEqual({
    text: 'регион',
    type: 'key.metricsql',
  })
  expect(tokens).toContainEqual({
    text: '5m',
    type: 'number.metricsql',
  })
  expect(tokens).toContainEqual({
    text: 'ifnot',
    type: 'keyword.metricsql',
  })
})
