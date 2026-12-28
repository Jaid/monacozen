import type {EditorFont, EditorSchema, MonacoApi, MonacoEditorProps, SwitchableEditorProps} from 'monacozen'

import Monacozen from 'monacozen'
import {useState} from 'react'
import {createRoot} from 'react-dom/client'

type Mode = 'dummy' | 'monaco' | 'none'
type OnMount = NonNullable<MonacoEditorProps['onMount']>

declare global {
  var dummy: HTMLTextAreaElement
  var editor: Parameters<OnMount>[0]
  var events: Array<string>
  var markers: Parameters<NonNullable<MonacoEditorProps['onValidate']>>[0]
  var monaco: MonacoApi
  var setDark: (dark: boolean) => void
  var setFont: (font: EditorFont) => void
  var setLanguage: (language: string) => void
  var setMode: (mode: Mode) => void
  var setSchema: (schema?: EditorSchema) => void
  var workerLabels: Array<string | undefined>
}
globalThis.events = []
globalThis.workerLabels = []
globalThis.Worker = class extends Worker {
  constructor(url: URL | string, options?: WorkerOptions) {
    super(url, options)
    globalThis.workerLabels.push(options?.name)
  }
}
const record = (event: string) => () => {
  globalThis.events.push(event)
}
const App = () => {
  const [mode, setMode] = useState<Mode>('none')
  const [font, setFont] = useState<EditorFont>('mono')
  const [dark, setDark] = useState(true)
  const [language, setLanguage] = useState('plaintext')
  const [schema, setSchema] = useState<EditorSchema>()
  Object.assign(globalThis, {
    setMode,
    setFont,
    setDark,
    setLanguage,
    setSchema,
  })
  if (mode === 'none') {
    return null
  }
  const props: SwitchableEditorProps = {
    font,
    dark,
    schema,
    language,
    height: 240,
    width: 600,
    defaultValue: 'seed',
    'aria-label': 'Text',
    monaco: mode === 'monaco' && {padding: {top: 6}},
    onMount(editor, monaco) {
      if (editor instanceof HTMLTextAreaElement) {
        globalThis.dummy = editor
      } else if (monaco) {
        globalThis.editor = editor
        globalThis.monaco = monaco
      }
    },
    onValidate(markers) {
      globalThis.markers = markers
    },
    onChange: record('change'),
    onInput: record('input'),
    onFocus: record('focus'),
    onBlur: record('blur'),
    onKeyDown: record('keydown'),
    onKeyUp: record('keyup'),
    onPaste: record('paste'),
    onCopy: record('copy'),
    onCut: record('cut'),
    onContextMenu: record('contextmenu'),
    onCompositionStart: record('compositionstart'),
    onCompositionEnd: record('compositionend'),
  }
  return <Monacozen {...props} />
}
createRoot(document.querySelector('#root')!).render(<App />)
