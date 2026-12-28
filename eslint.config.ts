import type {Linter} from 'eslint'

import {makeEslintConfig} from 'eslint-config-jaid'

const config: Array<Linter.Config> = [
  ...makeEslintConfig(),
  {
    // Monarch anchors every rule at the current token. A literal leading ^ would instead restrict it to the start of the line.
    files: ['packages/monaco-language-*/src/main.ts'],
    rules: {'regex/no-super-linear-move': 'off'},
  },
]

export default config
