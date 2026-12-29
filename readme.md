<center><a href="https://npmjs.com/package/monacozen"><img src="https://shieldcn.dev/npm/v/monacozen.svg?variant=secondary&amp;logo=npm&amp;label=latest+version" alt="Latest version on npm"/></a> <a href="https://github.com/Jaid/monacozen/raw/HEAD/license.txt"><img src="https://shieldcn.dev/github/license/Jaid/monacozen.svg?variant=secondary" alt="License"/></a></center>

# Monacozen

text editor component with batteries included and UI clutter removed

## installation

<a href="https://bun.sh"><picture><source media="(prefers-color-scheme: dark)" srcset="https://shieldcn.dev/badge/Bun-fbf0df.svg?variant=outline&amp;logo=bun&amp;logoColor=fbf0df&amp;mode=dark"><img src="https://shieldcn.dev/badge/Bun-fbf0df.svg?variant=outline&amp;logo=bun&amp;logoColor=fbf0df&amp;mode=light" alt="Bun"/></picture></a>

```sh
bun add monacozen
```

<a href="https://npmjs.com/package/monacozen"><img src="https://shieldcn.dev/badge/npm-monacozen-C23039.svg?variant=secondary&amp;logo=npm" alt="monacozen on npm"/></a>

```sh
npm install monacozen
```

## example

```tsx
import Monacozen from 'monacozen'
import {useState} from 'react'

export const CodeEditor = () => {
  const [text, setText] = useState('')
  return <Monacozen language='typescript' value={text} onChange={value => setText(value ?? '')} />
}
```

## usage

### Monaco editor

Omit `monaco` to use the shared defaults or pass an options object to override them. `fontFamily` and `disableMonospaceOptimizations` are excluded because the `font` prop controls them.

Monaco props such as `beforeMount`, `onMount`, `onChange`, `onValidate`, model paths, language settings and view-state options are available in Monaco mode. Ordinary DOM events such as `onFocus`, `onBlur`, `onKeyDown`, `onPaste` and `onContextMenu` are handled on the enclosing element and bubble from the editor. `wrapperProps` provides additional wrapper attributes.

The common `readOnly`, `disabled`, `placeholder`, `autoFocus` and `aria-label` props work in both modes. Explicit common props take precedence over the corresponding Monaco options.

### native editor

```tsx
<Monacozen
  monaco={false}
  font='mono'
  name='query'
  placeholder='Enter text'
  value={text}
  onChange={value => setText(value)}
  onKeyDown={event => {
    if (event.key === 'Escape') event.currentTarget.blur()
  }}
/>
```

`monaco={false}` renders `DummyEditor`, a multiline `<textarea>`. It does not load Monaco JavaScript, Monaco CSS or workers. Native input props such as `name`, `required`, `maxLength`, `readOnly`, `disabled` and `ref` are supported.

The native component is also a named export:

```tsx
import {DummyEditor} from 'monacozen'

<DummyEditor defaultValue='Hello' onMount={textarea => textarea.select()} />
```

Native `onChange` receives `(value, event)`, with a string value and the actual React textarea change event. Native `onMount` receives the textarea itself. Focus, keyboard, input, selection, composition, clipboard, pointer, mouse and other native `on*` handlers are forwarded to that element. Monaco-only lifecycle callbacks are not synthesized for a textarea.

A dynamically selected mode is supported too:

```tsx
<Monacozen
  monaco={useMonaco && {wordWrap: 'on'}}
  value={text}
  onChange={value => setText(value ?? '')}
/>
```

Uncontrolled text is retained when switching modes. For controlled input, keep supplying `value`. The callback types reflect the backend: a dynamically selected mode has a change-event union and an `onMount` callback that may receive either editor kind. Use `SwitchableEditorProps` when explicitly typing a dynamically selected mode.

### appearance

`dark` defaults to `true`. Monaco uses the bundled, modified `vs-dark` theme with a black background. `dark={false}` selects its light theme. The native editor uses white text on black or black text on white.

`font` defaults to `antimono` and also accepts `mono` for the system monospace font or `dense` for the system sans-serif font. Both backends support `height`, `width`, `className` and `style`.

## advanced usage

### loading

Importing Monacozen does not initialize Monaco or load either stylesheet. Rendering the Monaco backend starts the React adapter and Monaco imports concurrently. A Suspense boundary displays the `loading` prop while they load. Monaco’s stylesheet belongs to its lazy chunks rather than the public entry, so it is fetched before the editor mounts.

Antimono has a separate stylesheet and lazy import. It is loaded only when a mounted editor selects `font='antimono'`, including when that selection comes from the default. Selecting `mono` or `dense` alone does not load it. Once the font finishes loading, mounted Monaco editors remeasure their font metrics.

Modules and styles are reused across instances and mode changes. Styles are not removed when a component unmounts. Language workers are constructed on demand; an existing `MonacoEnvironment` worker configuration is respected. Loading errors can be handled by the application’s React error boundary.

### schemas

The language-agnostic `schema` prop accepts a JSON Schema object. Monacozen applies it when the active model has a schema-aware language service. JSON and YAML are supported out of the box; unsupported languages and the native textarea backend simply ignore the prop.

```tsx
const schema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: {
      type: 'string',
      description: 'Display name.',
    },
    enabled: {type: 'boolean'},
  },
}

<Monacozen language='yaml' schema={schema} value={text} />
```

The association follows the active Monaco model, including model and language changes, and is removed when `schema` is unset or the editor is disposed. This also works directly with JSON Schema objects generated by libraries such as Zod. Schema-aware completion, hover documentation and diagnostics are provided by the active language service.

With `schema`, scalar value completions (including enum entries) also appear as dimmed inline ghost text. Press **Tab** to accept the suggestion. For an enum containing `firstYear`, `renewal` and `threeYears`, `sort: ` offers a value and `sort: th` shows only `reeYears`. Matching is prefix-based: unrelated values are not overwritten. JSON string quotes, nested properties, array items and schema references are handled by the existing language service.

Inline suggestions are scoped to the editor model and cleared when its schema changes. The regular completion menu remains available with **Ctrl+Space**. Disable ghost text with `monaco={{inlineSuggest: {enabled: false}}}`.

YAML additionally includes Prettier formatting. Standard YAML language-server schema comments remain supported when no `schema` prop is supplied:

```tsx
<Monacozen
  language='yaml'
  path='file:///.prettierrc.yaml'
  defaultValue={'# yaml-language-server: $schema=https://json.schemastore.org/prettierrc.json\nsingleQuote: true\nproseWrap: always\n'}
/>
```

Remote schemas and references are fetched on demand. Remote servers must allow browser requests from your application’s origin. An inline `schema` can use internal fragment references and absolute remote `$ref` values; use a URL-backed YAML schema comment when relative external references need a URL base. Filenames alone do not enable automatic SchemaStore catalog lookup.

The YAML language service is registered once for the shared Monaco instance, and its bundled worker starts only when YAML is used. Consumers do not need to install `monaco-yaml` or add a YAML worker to their bundler configuration. As with other language workers, applications supplying their own `MonacoEnvironment.getWorker` or `getWorkerUrl` remain responsible for handling the `yaml` label.

### additional languages

Set `language` to one of these IDs:

| ID | Language | Extension |
|---|---|---|
| `logsql` | VictoriaLogs LogsQL | `.logsql` |
| `metricsql` | VictoriaMetrics MetricsQL | `.metricsql` |
| `clank` | Clank, as emitted by `stringify-clank` | `.clank` |

Each definition has its own lazy chunk. Registration metadata is available when Monaco loads; the tokenizer and editor configuration load when that language is used.

The definitions provide syntax highlighting and basic editing configuration, not query execution, schema validation or a language server. LogsQL and MetricsQL cover their query operators, keywords, field or label names, calls, numeric values, durations, comments and quoted strings.

Clank highlights table columns separately from their values. In `users {{ name age : Alice 25 Bob 30}}`, `name` and `age` are the columns and `:` separates them from two rows of values. A column named `:` is written `":"`. When the first column contains only numbers, each row starts on a new line:

```clank
users {{"user id" name :
1 Alice
2 Bob}}
```

Clank also supports compact containers such as `[[1 2][3 4]]`, `[]` and `{}`. Single-quoted, double-quoted and fenced strings preserve backslashes and line breaks literally.

### language services

Syntax highlighting covers every bundled language. Language services (diagnostics, completion, hover documentation and formatting) are included for JSON and YAML. The TypeScript/JavaScript, CSS/SCSS/Less and HTML/Handlebars language services and their workers are omitted to keep the package small.

By default, Monaco blocks remote images in Markdown, including hover documentation. To allow a trusted origin, pass `monaco={{markdownImages: {allowedOrigins: ['https://img.shields.io']}}}`.

## props

option | type | default | info
--- | --- | --- | ---
`className` | `string` |  | class name for the active editor element or Monaco wrapper
`aria-label` | `string` |  | accessible label for both backends; mapped to Monaco’s ariaLabel option
`autoFocus` | `boolean` | `false` | Focuses the active editor after mounting.
`beforeMount` | `(monaco: MonacoApi) => void` |  | callback after Monaco loads and before editor creation
`dark` | `boolean` | `true` | dark or light appearance
`defaultLanguage` | `string` |  | language for newly created Monaco models
`defaultPath` | `string` |  | path for newly created Monaco models
`defaultValue` | `string` | `''` | initial value for uncontrolled usage and backend switching
`disabled` | `boolean` | `false` | Disables editing; Monaco also receives domReadOnly.
`font` | `'antimono' \| 'dense' \| 'mono'` | `'antimono'` | Antimono, system sans-serif or system monospace font
`height` | `number \| string` | `'100%'`
`keepCurrentModel` | `boolean` | `false` | Keeps the current Monaco model alive after unmounting.
`language` | `string` |  | current Monaco model language
`line` | `number` |  | line to reveal in Monaco
`loading` | `ReactNode` | `'Loading…'` | Suspense fallback while the Monaco backend loads
`monaco` | `MonacoOptions \| boolean` |  | Omit for the Monaco backend with shared defaults; false uses DummyEditor and true is shorthand for an empty Monaco options object.
`overrideServices` | `Monaco.editor.IEditorOverrideServices` | `{}` | Monaco editor service overrides passed to [@monaco-editor/react](https://npmx.dev/package/@monaco-editor/react)
`path` | `string` |  | current Monaco model path
`placeholder` | `string` |  | placeholder text supported by both backends
`readOnly` | `boolean` | `false` | editor read-only state
`saveViewState` | `boolean` | `true` | Saves and restores Monaco model view state between model changes.
`schema` | `EditorSchema` |  | JSON Schema for JSON and YAML models; ignored by other languages and the native textarea.
`style` | `CSSProperties` |  | inline styles applied after the width and height defaults
`value` | `string` |  | controlled editor value
`width` | `number \| string` | `'100%'`
`wrapperProps` | `HTMLAttributes<HTMLDivElement>` |  | attributes for the enclosing wrapper element
`ref` | `Ref<HTMLTextAreaElement>` |  | native textarea ref when monaco is false
`onChange` | `(value: string \| undefined, event: ChangeEvent<HTMLTextAreaElement> \| Monaco.editor.IModelContentChangedEvent) => void` |  | Called when the editor value changes; the native backend always provides a string.
`onMount` | `(editor: HTMLTextAreaElement \| Monaco.editor.IStandaloneCodeEditor, monaco?: MonacoApi) => void` |  | Called after the active backend mounts.
`onValidate` | `(markers: Monaco.editor.IMarker[]) => void` |  | callback when validation markers for the current model change

## development

Run `bun run test:browser` to build the package and test it in a separate Vite app. Set `CHROME_PATH` if Chrome isn’t installed in its default Windows location.

### setting up

```sh
git clone git@github.com:Jaid/monacozen.git
cd monacozen
bun install
```

### linting

```sh
bun run lint
```

### type checking

```sh
bun run typecheck
```

### testing

```sh
bun run test
```

## license

[MIT License](https://github.com/Jaid/monacozen/raw/HEAD/license.txt)<br>
Copyright © 2026, Jaid \<jaid.jsx@gmail.com> (https://github.com/jaid)

<!--
readme generated with tldw v10.1.0 from ./docs/tldw
github.com/Jaid/tldw
-->
