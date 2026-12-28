import type {EditorSchema} from '../types.ts'
import type {editor, IDisposable} from 'monaco-editor/editor/editor.api'

import * as monaco from 'monaco-editor'
import {createWebWorker} from 'monaco-editor/internal/common/workers'
import {jsonDefaults} from 'monaco-editor/languages/features/json/register'
import {configureMonacoYaml} from 'monaco-yaml'

import {registerSchemaCompletions} from './schemaCompletions.ts'

const getWorkerModule = (label: string) => {
  switch (label) {
    case 'json': {
      return import('monaco-editor/languages/features/json/json.worker?worker')
    }
    case 'yaml': {
      return import('monaco-yaml/yaml.worker.js?worker')
    }
    default: {
      return import('monaco-editor/editor/common/services/editorWebWorkerMain?worker')
    }
  }
}
const environment = globalThis.MonacoEnvironment
if (!environment?.getWorker && !environment?.getWorkerUrl) {
  globalThis.MonacoEnvironment = {
    ...environment,
    async getWorker(_id, label) {
      const {default: WorkerFactory} = await getWorkerModule(label)
      return new WorkerFactory({name: label})
    },
  }
}
// Only monaco-yaml needs the worker initialization handshake with createData.
const yaml = configureMonacoYaml({
  ...monaco,
  editor: {
    ...monaco.editor,
    createWebWorker,
  },
}, {
  enableSchemaRequest: true,
  hoverSchemaSource: false,
})

type SchemaLanguage = 'json' | 'yaml'
type SchemaEntry = {
  fileMatch: Array<string>
  schema: EditorSchema
  uri: string
}

const schemas = {
  json: new Set<SchemaEntry>,
  yaml: new Set<SchemaEntry>,
}
let nextSchemaId = 1
let installedJsonSchemaUris = new Set<string>
let installedYamlSchemaUris = new Set<string>
let yamlUpdateVersion = 0
let yamlUpdateQueue = Promise.resolve()
const syncJsonSchemas = () => {
  const current = jsonDefaults.diagnosticsOptions
  const externalSchemas = (current.schemas ?? []).filter(schema => !installedJsonSchemaUris.has(schema.uri))
  installedJsonSchemaUris = new Set(schemas.json.values().map(entry => entry.uri))
  jsonDefaults.setDiagnosticsOptions({
    ...current,
    enableSchemaRequest: true,
    schemas: [...externalSchemas, ...schemas.json],
  })
}
const syncYamlSchemas = () => {
  const version = ++yamlUpdateVersion
  const previousUpdate = yamlUpdateQueue
  yamlUpdateQueue = (async () => {
    await previousUpdate
    if (version !== yamlUpdateVersion) {
      return
    }
    const current = yaml.getOptions()
    const externalSchemas = (current.schemas ?? []).filter(schema => !installedYamlSchemaUris.has(schema.uri))
    installedYamlSchemaUris = new Set(schemas.yaml.values().map(entry => entry.uri))
    await yaml.update({schemas: [...externalSchemas, ...schemas.yaml]})
  })()
}
const syncSchemas = (language: SchemaLanguage) => {
  if (language === 'json') {
    syncJsonSchemas()
  } else {
    syncYamlSchemas()
  }
}

export const registerModelSchema = (model: editor.ITextModel, schema: EditorSchema): IDisposable | undefined => {
  const language = model.getLanguageId()
  if (language !== 'json' && language !== 'yaml') {
    return
  }
  const entry = {
    fileMatch: [model.uri.toString()],
    schema,
    uri: `monacozen://schema/${nextSchemaId++}.json`,
  }
  schemas[language].add(entry)
  syncSchemas(language)
  const completions = registerSchemaCompletions(model, () => (language === 'yaml' ? yamlUpdateQueue : Promise.resolve()))
  return {
    dispose() {
      if (!schemas[language].delete(entry)) {
        return
      }
      completions.dispose()
      syncSchemas(language)
    },
  }
}

export default monaco
