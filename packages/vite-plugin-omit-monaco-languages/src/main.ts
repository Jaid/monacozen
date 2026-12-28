import type {Plugin} from 'vite'

export type VitePluginOmitMonacoLanguagesOptions = {
  languages: ReadonlyArray<string>
}

const languageRegistrationPattern = /^import ["']\.\/languages\/definitions\/([^/]+)\/register\.js["'];?$/u
const vitePluginOmitMonacoLanguages = ({languages}: VitePluginOmitMonacoLanguagesOptions) => {
  const omittedLanguages = new Set(languages)
  return {
    enforce: 'pre',
    name: 'omit-monaco-languages',
    transform: {
      filter: {id: /\/monaco-editor\/esm\/vs\/index\.js(?:\?|$)/u},
      handler(this: void, code) {
        const omitted = new Set<string>
        const output: Array<string> = []
        for (const line of code.split(/\r?\n/u)) {
          const language = languageRegistrationPattern.exec(line)?.[1]
          if (language && omittedLanguages.has(language)) {
            omitted.add(language)
            continue
          }
          output.push(line)
        }
        const missing = omittedLanguages.difference(omitted)
        if (missing.size) {
          throw new Error(`Unknown Monaco languages: ${[...missing].join(', ')}`)
        }
        return {
          code: output.join('\n'),
          map: null,
        }
      },
    },
  } satisfies Plugin
}

export default vitePluginOmitMonacoLanguages
