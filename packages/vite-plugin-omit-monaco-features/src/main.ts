import type {Plugin} from 'vite'

export type MonacoFeature = 'css' | 'html' | 'json' | 'typescript'

export type VitePluginOmitMonacoFeaturesOptions = {
  features: ReadonlyArray<MonacoFeature>
}

const featureImportPattern = /^import \* as (\w+) from ["']\.\/languages\/features\/([^/]+)\/register\.js["'];?$/u
const featureExportPattern = /^export \{ (\w+) as \w+ \};?$/u
const vitePluginOmitMonacoFeatures = ({features}: VitePluginOmitMonacoFeaturesOptions) => {
  const omittedFeatures = new Set<string>(features)
  return {
    enforce: 'pre',
    name: 'omit-monaco-features',
    load: {
      filter: {id: /\/monaco-editor\/esm\/vs\/languages\/features\//u},
      handler(this: void, id) {
        const feature = /\/languages\/features\/([^/]+)\//u.exec(id)?.[1]
        if (feature && omittedFeatures.has(feature)) {
          throw new Error(`Remove the direct import of “${id}” or enable the Monaco language service “${feature}”.`)
        }
      },
    },
    transform: {
      filter: {id: /\/monaco-editor\/esm\/vs\/index\.js(?:\?|$)/u},
      handler(this: void, code) {
        const omitted = new Set<string>
        const omittedBindings = new Set<string>
        const output: Array<string> = []
        for (const line of code.split(/\r?\n/u)) {
          const [, imported, feature] = featureImportPattern.exec(line) ?? []
          if (imported && feature && omittedFeatures.has(feature)) {
            omitted.add(feature)
            omittedBindings.add(imported)
            continue
          }
          const binding = featureExportPattern.exec(line)?.[1]
          if (binding && omittedBindings.has(binding)) {
            continue
          }
          output.push(line)
        }
        const missing = omittedFeatures.difference(omitted)
        if (missing.size) {
          throw new Error(`Unknown Monaco language features: ${[...missing].join(', ')}`)
        }
        return {
          code: output.join('\n'),
          map: null,
        }
      },
    },
  } satisfies Plugin
}

export default vitePluginOmitMonacoFeatures
