import type {Plugin} from 'vite'

import flattenString from 'flatten-string'

export type MonacoLanguage = {
  aliases?: ReadonlyArray<string>
  extensions?: ReadonlyArray<string>
  id: string
  mimetypes?: ReadonlyArray<string>
  module: string
}
export type VitePluginAddMonacoLanguagesOptions = {
  languages: ReadonlyArray<MonacoLanguage>
}

const vitePluginAddMonacoLanguages = ({languages}: VitePluginAddMonacoLanguagesOptions) => {
  const ids = new Set<string>
  for (const {id, module} of languages) {
    if (!id || !module || ids.has(id)) {
      throw new Error('Language IDs must be unique and each language must have a module.')
    }
    ids.add(id)
  }
  return {
    name: 'add-monaco-languages',
    enforce: 'pre',
    config() {
      return {optimizeDeps: {exclude: ['monaco-editor', ...languages.map(language => language.module)]}}
    },
    transform: {
      filter: {id: /\/monaco-editor\/esm\/vs\/index\.js(?:\?|$)/u},
      handler(this: void, code) {
        if (!languages.length) {
          return
        }
        return {
          code: flattenString.lines(
            code,
            "import {languages as __addedMonacoLanguages} from './editor/editor.api.js';",
            languages.map(({module, ...registration}) => {
              const languageId = JSON.stringify(registration.id)
              return flattenString.lines(
                `__addedMonacoLanguages.register(${JSON.stringify(registration)});`,
                `__addedMonacoLanguages.registerTokensProviderFactory(${languageId}, {`,
                '  async create() {',
                `    const {default: definition} = await import(${JSON.stringify(module)});`,
                `    __addedMonacoLanguages.setLanguageConfiguration(${languageId}, definition.configuration);`,
                '    return definition.language;',
                '  }',
                '});',
              )
            }),
          ),
          map: null,
        }
      },
    },
  } satisfies Plugin
}

export default vitePluginAddMonacoLanguages
