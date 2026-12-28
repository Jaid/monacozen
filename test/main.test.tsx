import {expect, test} from 'bun:test'

import {renderToStaticMarkup} from 'react-dom/server'

import Monacozen, {DummyEditor} from '../src/main.tsx'

test('native mode forwards textarea attributes without leaking editor props', () => {
  const html = renderToStaticMarkup(<Monacozen aria-label='Text' defaultValue='hello' language='yaml' monaco={false} readOnly schema={{type: 'object'}} />)
  expect(html).toContain('<textarea')
  expect(html).toContain('aria-label="Text"')
  expect(html).toContain('readOnly=""')
  expect(html).toContain('hello</textarea>')
  expect(html).not.toMatch(/ (?:language|monaco|schema)=/u)
})
test('DummyEditor renders a controlled value inside the optional wrapper', () => {
  const html = renderToStaticMarkup(<DummyEditor defaultValue='initial' name='query' readOnly value='current' wrapperProps={{id: 'outer'}} />)
  expect(html).toStartWith('<div id="outer"><textarea')
  expect(html).toContain('name="query"')
  expect(html).toEndWith('current</textarea></div>')
})
