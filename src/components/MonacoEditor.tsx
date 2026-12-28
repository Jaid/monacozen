import type {MonacoEditorProps} from '../types.ts'

import {lazy, Suspense} from 'react'

import {fontOptions, useFont} from '../lib/useFont.ts'

const LazyEditor = lazy(() => import('../runtime/Editor.tsx'))
const MonacoEditor = ({dark = true, font = 'antimono', height = '100%', width = '100%', schema, monaco, autoFocus, disabled, readOnly, placeholder, beforeMount, defaultLanguage, defaultPath, defaultValue, keepCurrentModel, language, line, loading = 'Loading…', onChange, onMount, onValidate, overrideServices, path, saveViewState, value, wrapperProps, style, ...events}: MonacoEditorProps) => {
  const fontReady = useFont(font)
  const options = {
    ...monaco === true ? {} : monaco,
    ...fontOptions[font],
    ...readOnly === undefined ? {} : {readOnly},
    ...disabled ? {
      readOnly: true,
      domReadOnly: true,
    } : {},
    ...placeholder === undefined ? {} : {placeholder},
    ...events['aria-label'] === undefined ? {} : {ariaLabel: events['aria-label']},
  }
  return <div
    {...wrapperProps} {...events} style={{
      ...wrapperProps?.style,
      width,
      height,
      ...style,
    }}
  >
    <Suspense fallback={loading}>
      <LazyEditor
        autoFocus={autoFocus}
        beforeMount={beforeMount}
        defaultLanguage={defaultLanguage}
        defaultPath={defaultPath}
        defaultValue={defaultValue}
        font={font}
        fontReady={fontReady}
        keepCurrentModel={keepCurrentModel}
        language={language}
        line={line}
        loading={loading}
        options={options}
        overrideServices={overrideServices}
        path={path}
        saveViewState={saveViewState}
        schema={schema}
        theme={dark ? 'vs-dark' : 'vs'}
        value={value}
        onChange={onChange}
        onMount={onMount}
        onValidate={onValidate}
      />
    </Suspense>
  </div>
}

export default MonacoEditor
