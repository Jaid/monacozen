import {expect} from 'bun:test'
import {dirname, join, resolve} from 'node:path'

import fs from 'fs-extra'
import {build} from 'vite'

const root = resolve(import.meta.dir, '..')

// A fresh consumer must resolve the published package without the workspace’s Monaco dependencies.
export const buildConsumer = async (folder: string) => {
  const moduleFolder = join(folder, 'node_modules')
  const packageFolder = join(root, 'dist/monacozen/production')
  const assets = await fs.readdir(join(packageFolder, 'assets'))
  expect(assets.filter(file => /^(?:css|html|ts)\.worker-/u.test(file))).toEqual([])
  const entry = await fs.readFile(join(packageFolder, 'src/main.js'), 'utf8')
  expect(entry).toContain('import(')
  expect(entry).not.toContain('.css')
  const declaration = await fs.readFile(join(packageFolder, 'lib.d.ts'), 'utf8')
  expect(declaration).not.toMatch(/(?:from\s*|import\s*\()["'](?:monaco-editor|\.\/monaco)/u)
  await fs.copy(packageFolder, join(moduleFolder, 'monacozen'))
  const copyPackage = async (name: string, from = root) => {
    const source = dirname(Bun.resolveSync(`${name}/package.json`, from))
    await fs.copy(source, join(moduleFolder, name), {dereference: true})
    return source
  }
  await copyPackage('react')
  await copyPackage('scheduler', await copyPackage('react-dom'))
  await copyPackage('csstype', await copyPackage('@types/react'))
  await copyPackage('@types/react-dom')
  await fs.copy(join(root, 'test/types.tsx'), join(folder, 'types.tsx'))
  await fs.copy(join(import.meta.dir, 'App.tsx'), join(folder, 'App.tsx'))
  await fs.outputJson(join(folder, 'package.json'), {type: 'module'})
  await fs.writeFile(join(folder, 'index.html'), '<link rel="icon" href="data:,"><div id="root"></div><script type="module" src="/App.tsx"></script>')
  const config = join(folder, 'tsconfig.json')
  await fs.outputJson(config, {
    compilerOptions: {
      jsx: 'react-jsx',
      lib: ['dom', 'esnext'],
      strict: true,
      skipLibCheck: false,
      noEmit: true,
      types: ['react'],
    },
    include: ['*.tsx'],
  })
  for (const module of ['preserve', 'nodenext']) {
    await Bun.$`bun x tsc --project ${config} --module ${module} --pretty false`
  }
  await build({
    configFile: false,
    root: folder,
    logLevel: 'warn',
    build: {
      target: 'esnext',
      outDir: 'dist',
      chunkSizeWarningLimit: 10_000,
    },
  })
}
