import type {EditorFont} from '../types.ts'
import type {editor} from 'monaco-editor/editor/editor.api'

import {useEffect, useState} from 'react'

export const fontOptions = {
  antimono: {
    disableMonospaceOptimizations: true,
    fontFamily: 'Antimono, monospace',
  },
  dense: {
    disableMonospaceOptimizations: true,
    fontFamily: 'sans-serif',
  },
  mono: {
    disableMonospaceOptimizations: false,
    fontFamily: 'monospace',
  },
} satisfies Record<EditorFont, Pick<editor.IStandaloneEditorConstructionOptions, 'disableMonospaceOptimizations' | 'fontFamily'>>

let antimonoPromise: Promise<void> | undefined
const importAntimono = async () => {
  const {default: family} = await import('../styles/antimono.ts')
  await document.fonts.load(`14px ${family}`)
}
export const useFont = (font: EditorFont) => {
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<Error>()
  useEffect(() => {
    if (font !== 'antimono') {
      return
    }
    let active = true
    antimonoPromise ??= importAntimono()
    void antimonoPromise.then(() => {
      if (active) {
        setLoaded(true)
      }
    }, (error_: unknown) => {
      if (active) {
        setError(Error.isError(error_) ? error_ : new Error('Could not load Antimono.', {cause: error_}))
      }
    })
    return () => {
      active = false
    }
  }, [font])
  if (error && font === 'antimono') {
    throw error
  }
  return font !== 'antimono' || loaded
}
