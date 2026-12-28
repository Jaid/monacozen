import {expect, test} from 'bun:test'

import overrideThemes from '../src/main.ts'

test('applies overrides without replacing other colors or themes', async () => {
  const colors = {'editor.background': '#123456'}
  const {transform} = overrideThemes({'vs-dark': {colors}})
  const {code} = transform.handler('export const vs_dark = {colors: {existing: "keep"}}, vs = {colors: {}}')
  const themes: unknown = await import(`data:text/javascript,${encodeURIComponent(code)}`)
  expect(themes).toEqual({
    vs_dark: {colors: {
      existing: 'keep',
      ...colors,
    }},
    vs: {colors: {}},
  })
})
