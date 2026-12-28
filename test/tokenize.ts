import type {languages} from 'monaco-editor/editor/editor.api'

import {compile} from 'monaco-editor/editor/standalone/common/monarch/monarchCompile'
import {MonarchTokenizer} from 'monaco-editor/editor/standalone/common/monarch/monarchLexer'

export const tokenize = (id: string, language: languages.IMonarchLanguage, text: string) => {
  // Classic tokens without embedded languages don’t need a theme or language service.
  const tokenizer = new MonarchTokenizer(null, null, id, compile(id, language), {
    getValue: () => Number.POSITIVE_INFINITY,
    onDidChangeConfiguration: () => ({dispose() {}}),
  })
  try {
    let state = tokenizer.getInitialState()
    return text.split('\n').flatMap(line => {
      const {tokens, endState} = tokenizer.tokenize(line, true, state)
      state = endState
      return tokens.map(({offset, type}, index) => ({
        text: line.slice(offset, tokens[index + 1]?.offset),
        type,
      }))
    })
  } finally {
    tokenizer.dispose()
  }
}
