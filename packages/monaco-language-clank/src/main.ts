import type {languages} from 'monaco-editor/editor/editor.api'

const language: languages.IMonarchLanguage = {
  defaultToken: 'string',
  tokenPostfix: '.clank',
  tokenizer: {
    root: [
      [/\s+/, 'white'],
      [/'/, 'string', '@singleQuoted'],
      [/"/, 'string', '@doubleQuoted'],
      [/(?:false|null|true|undefined)(?=$|[\s\]}])/, 'keyword'],
      [/(?:-?Infinity|NaN)(?=$|[\s\]}])/, 'number'],
      [/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[Ee][+-]?\d+)?(?=$|[\s\]}])/, 'number'],
      [/[[\]{}]/, '@brackets'],
      [/[^\s[\]{}]+/, 'string'],
    ],
    singleQuoted: [[/[^']+/, 'string'], [/'/, 'string', '@pop']],
    doubleQuoted: [
      [/[^"\\]+/, 'string'],
      [/\\(?:["/\\bfnrt]|u[\dA-Fa-f]{4})/, 'string.escape'],
      [/\\./, 'string.escape.invalid'],
      [/"/, 'string', '@pop'],
    ],
  },
}
const configuration: languages.LanguageConfiguration = {
  brackets: [['{', '}'], ['[', ']']],
  autoClosingPairs: [
    {
      open: '{',
      close: '}',
    },
    {
      open: '[',
      close: ']',
    },
    {
      open: '"',
      close: '"',
      notIn: ['string'],
    },
    {
      open: "'",
      close: "'",
      notIn: ['string'],
    },
  ],
}

export default {
  configuration,
  language,
}
