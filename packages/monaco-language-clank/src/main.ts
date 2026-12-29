import type {languages} from 'monaco-editor/editor/editor.api'

// $S2 holds the opening delimiter and $S3 the token to emit on subsequent lines.
const literals = (token: 'key' | 'string'): Array<languages.IMonarchLanguageRule> => [
  [/["']/, token, `@quoted.$0.${token}`],
  [/(?:`{3,}|~{3,})$/, token, `@fenced.$0.${token}`],
]
const language: languages.IMonarchLanguage = {
  defaultToken: 'string',
  tokenPostfix: '.clank',
  number: /NaN|-?Infinity|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[Ee][+-]?\d+)?/,
  // Brackets can be part of a word (user[0].name) or separate packed values ([1][2]).
  numericArrayStart: /\[@number(?=[\]}]*(?:$|[\s[{]))/,
  boundary: /(?=[[\]{}]*(?:$|\s|[[{]["']|@numericArrayStart))/,
  tokenizer: {
    root: [
      [/\s+/, 'white'],
      [/\{\{/, 'delimiter.curly', '@tableHeader'],
      ...literals('string'),
      [/(?:false|null|true|undefined)@boundary/, 'keyword'],
      [/@number@boundary/, 'number'],
      [/[[\]{}]/, '@brackets'],
      [/\S*?[^\s[\]{}]@boundary/, 'string'],
    ],
    tableHeader: [
      [/\s+/, 'white'],
      [/:(?=$|\s)/, 'delimiter', '@pop'],
      ...literals('key'),
      [/\}/, '@brackets', '@pop'],
      [/\S*[^\s}]/, 'key'],
    ],
    quoted: [['[^$S2]+', {token: '$S3'}], ['$S2', '$S3', '@pop']],
    fenced: [['^$S2@boundary', '$S3', '@pop'], [/[\s\S]+/, {token: '$S3'}]],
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
