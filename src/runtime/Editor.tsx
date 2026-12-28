import type {EditorFont, MonacoEditorProps} from '../types.ts'
import type {EditorProps} from '@monaco-editor/react'
import type {IDisposable} from 'monaco-editor/editor/editor.api'

import {Editor, loader} from '@monaco-editor/react'
import {useEffect, useRef} from 'react'

import monaco, {registerModelSchema} from './monaco.ts'
import {defaultOptions} from './options.ts'

loader.config({monaco})

type Props = EditorProps & Pick<MonacoEditorProps, 'autoFocus' | 'schema'> & {
  font: EditorFont
  fontReady: boolean
}

const RuntimeEditor = ({autoFocus, font, fontReady, schema, onMount, options, ...props}: Props) => {
  const schemaRef = useRef(schema)
  const refresh = useRef<() => void>(undefined)
  useEffect(() => {
    if (fontReady) {
      monaco.editor.remeasureFonts()
    }
  }, [fontReady, font])
  useEffect(() => {
    schemaRef.current = schema
    refresh.current?.()
  }, [schema])
  return <Editor
    {...props}
    options={{
      ...defaultOptions,
      ...options,
    }}
    onMount={editor => {
      let registration: IDisposable | undefined
      const refreshSchema = () => {
        if (registration) {
          // Disposing the provider alone leaves cached ghost text visible.
          editor.trigger('monacozen', 'editor.action.inlineSuggest.hide', {})
          registration.dispose()
        }
        const model = editor.getModel()
        registration = model && schemaRef.current ? registerModelSchema(model, schemaRef.current) : undefined
      }
      refresh.current = refreshSchema
      refreshSchema()
      const modelChanged = editor.onDidChangeModel(refreshSchema)
      const languageChanged = editor.onDidChangeModelLanguage(refreshSchema)
      editor.onDidDispose(() => {
        registration?.dispose()
        modelChanged.dispose()
        languageChanged.dispose()
        if (refresh.current === refreshSchema) {
          refresh.current = undefined
        }
      })
      if (autoFocus) {
        editor.focus()
      }
      onMount?.(editor, monaco)
    }}
  />
}

export default RuntimeEditor
