import {describe, expect, test} from 'bun:test'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import fs from 'fs-extra'
import {build} from 'vite'

import {extractInlineFonts} from '../src/extractInlineFonts.ts'
import vitePluginLibIntermediate from '../src/main.ts'

describe('vitePluginLibIntermediate', () => {
  test('builds a self-contained Bundil input while keeping peer imports external', async () => {
    await using fixture = await fs.promises.mkdtempDisposable(join(tmpdir(), 'lib-intermediate-'))
    const root = fixture.path
    const output = join(root, 'out/intermediate')
    const peerDependencies = {external: '*'}
    await Bun.write(join(root, 'package.json'), JSON.stringify({
      name: 'fixture',
      type: 'module',
      dependencies: {bundled: '*'},
      peerDependencies,
    }))
    await Bun.write(join(root, 'tsconfig.intermediate.json'), JSON.stringify({
      compilerOptions: {
        declaration: true,
        emitDeclarationOnly: true,
        module: 'preserve',
        outDir: output,
        rootDir: '.',
        types: [],
      },
      include: ['src'],
    }))
    await Bun.write(join(root, 'src/main.ts'), "import 'external/side-effect'\nexport {default} from 'bundled'\n")
    await Bun.write(join(root, 'src/peer.d.ts'), "declare module 'external/side-effect'\n")
    await Bun.write(join(root, 'node_modules/bundled/package.json'), JSON.stringify({main: 'index.js'}))
    await Bun.write(join(root, 'node_modules/bundled/index.js'), 'export default 42')
    await Bun.write(join(root, 'node_modules/bundled/index.d.ts'), 'declare const answer: number; export default answer')
    await build({
      root,
      configFile: false,
      logLevel: 'error',
      plugins: [vitePluginLibIntermediate({
        entry: 'src/main.ts',
        bundleDependencies: ['bundled'],
        vendoredDeclarations: [{
          module: 'bundled',
          source: 'node_modules/bundled/index.d.ts',
          output: 'answer.d.ts',
        }],
      })],
    })
    const entry = await Bun.file(join(output, 'src/main.js')).text()
    expect(entry).toContain('external/side-effect')
    expect(entry).not.toContain('bundled')
    expect(await Bun.file(join(output, 'src/main.d.ts')).text()).toContain('./answer.js')
    expect(await Bun.file(join(output, 'src/answer.d.ts')).exists()).toBe(true)
    const manifest: unknown = await Bun.file(join(output, 'package.json')).json()
    expect(manifest).not.toHaveProperty('dependencies')
    expect(manifest).toMatchObject({
      peerDependencies,
      exports: {'.': {
        types: './src/main.d.ts',
        default: './src/main.js',
      }},
    })
    expect(await Bun.file(join(output, 'tsconfig.json')).json()).toMatchObject({
      extends: '../../tsconfig.intermediate.json',
      files: ['src/main.d.ts'],
      include: [],
    })
  }, {timeout: 15_000})
  test('extracts base64 fonts with names from their font faces', () => {
    const regular = Buffer.from('regular').toBase64()
    const italic = Buffer.from('italic').toBase64()
    const css = `@font-face{font-family:Antimono;src:url(data:font/woff2;base64,${regular}) format("woff2");font-style:normal;font-weight:400}@font-face{font-family:"Antimono";src:url("data:font/woff2;base64,${italic}");font-style:italic;font-weight:700}.icon{background:url(data:font/ttf;base64,${regular})}.image{background:url(data:image/png;base64,AAAA)}`
    const emitted: Array<[string, string, string]> = []
    const result = extractInlineFonts(css, (name, extension, source) => {
      emitted.push([name, extension, Buffer.from(source).toString()])
      return `./${name}.${extension}`
    })
    expect(emitted).toEqual([
      ['antimono-400', 'woff2', 'regular'],
      ['antimono-700-italic', 'woff2', 'italic'],
      ['font', 'ttf', 'regular'],
    ])
    expect(result).toContain('url(./antimono-400.woff2) format("woff2")')
    expect(result).toContain('url("./antimono-700-italic.woff2")')
    expect(result).toContain('url(./font.ttf)')
    expect(result).toContain('url(data:image/png;base64,AAAA)')
  })
})
