declare module 'monaco-editor/editor/standalone/common/monarch/monarchCompile' {
  export function compile(id: string, language: import('monaco-editor/editor/editor.api').languages.IMonarchLanguage): object
}
declare module 'monaco-editor/editor/standalone/common/monarch/monarchLexer' {
  import type {IDisposable, languages, Token} from 'monaco-editor/editor/editor.api'

  export class MonarchTokenizer {
    constructor(languages: null, theme: null, id: string, lexer: object, configuration: {
      getValue: () => number
      onDidChangeConfiguration: () => IDisposable
    })
    dispose(): void
    getInitialState(): languages.IState
    tokenize(line: string, hasEol: boolean, state: languages.IState): {
      endState: languages.IState
      tokens: Array<Token>
    }
  }
}
