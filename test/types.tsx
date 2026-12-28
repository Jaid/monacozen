import type {MonacozenProps} from 'monacozen'

import Monacozen, {DummyEditor} from 'monacozen'

declare const enabled: boolean
const dummy: MonacozenProps = {
  monaco: false,
  schema: {type: 'object'},
  onChange(value, event) {
    const text: string = event.currentTarget.value
    return text === value
  },
  onMount(input) {
    input.setSelectionRange(0, 1)
  },
}
const rich: MonacozenProps = {
  monaco: {markdownImages: {allowedOrigins: ['https://img.shields.io']}},
  onMount(editor, monaco) {
    editor.setSelection(new monaco.Selection(1, 1, 1, 1))
    const model = editor.getModel()
    if (model) {
      monaco.editor.setModelLanguage(model, 'logsql')
    }
  },
}

export const native = <Monacozen {...dummy} />
export const richEditor = <Monacozen {...rich} />
export const direct = <DummyEditor onKeyDown={event => event.currentTarget.select()} />
export const explicitMonaco = <Monacozen monaco />
export const booleanMonaco = <Monacozen monaco={enabled} />
export const switchingEditor = <Monacozen language='yaml' monaco={enabled && {wordWrap: 'on'}} onChange={value => value?.trim()} />
// @ts-expect-error TS2769 The font prop owns the font family.
export const invalidFont = <Monacozen monaco={{fontFamily: 'serif'}} />
