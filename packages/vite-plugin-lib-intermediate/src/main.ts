import type {Plugin, UserConfig} from 'vite'

import {createHash} from 'node:crypto'
import {dirname, join, posix, relative, resolve} from 'node:path'

import {extractInlineFonts, hashFont} from './extractInlineFonts.ts'

export type VendoredDeclaration = {
  module: string
  output: string
  source: string
}

export type VitePluginLibIntermediateOptions = {
  bundleDependencies?: ReadonlyArray<string>
  codeSplitting?: boolean
  cssGroups?: ReadonlyArray<{
    include: RegExp
    name: string
  }>
  declarationTsconfig?: string
  entry?: string
  extractFonts?: boolean
  outputFolder?: string
  vendoredDeclarations?: ReadonlyArray<VendoredDeclaration>
}

type PackageJson = {
  dependencies?: Record<string, string>
  exports?: unknown
  optionalDependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
} & Record<string, unknown>

const defaults: Required<VitePluginLibIntermediateOptions> = {
  bundleDependencies: [],
  codeSplitting: false,
  cssGroups: [],
  declarationTsconfig: 'tsconfig.intermediate.json',
  entry: 'src/main.tsx',
  extractFonts: false,
  outputFolder: 'out/intermediate',
  vendoredDeclarations: [],
}
const makeDependencyPattern = (dependencies: ReadonlyArray<string>) => {
  if (!dependencies.length) {
    return /^$/u
  }
  const escaped = dependencies.map(dependency => RegExp.escape(dependency))
  return new RegExp(`^(?:${escaped.join('|')})(?:/|$)`, 'u')
}
const removeBundledDependencies = (packageJson: PackageJson, bundledDependencies: ReadonlySet<string>) => {
  for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies'] as const) {
    const dependencies = packageJson[field]
    if (!dependencies) {
      continue
    }
    for (const dependency of bundledDependencies) {
      delete dependencies[dependency]
    }
    if (!Object.keys(dependencies).length) {
      delete packageJson[field]
    }
  }
}
const copyIfExists = async (source: string, target: string) => {
  const file = Bun.file(source)
  if (await file.exists()) {
    await Bun.write(target, file)
  }
}
const vendorDeclarations = async (root: string, outputFolder: string, declarations: ReadonlyArray<VendoredDeclaration>) => {
  if (!declarations.length) {
    return
  }
  const sourceFolder = join(outputFolder, 'src')
  const files = new Bun.Glob('**/*.d.ts').scan({
    cwd: sourceFolder,
    absolute: true,
  })
  for await (const target of files) {
    const original = await Bun.file(target).text()
    let text = original
    for (const declaration of declarations) {
      const importedPath = relative(dirname(target), join(sourceFolder, declaration.output)).replaceAll('\\', '/').replace(/\.d\.ts$/u, '.js')
      const moduleTarget = importedPath.startsWith('.') ? importedPath : `./${importedPath}`
      for (const quote of ["'", '"']) {
        text = text.replaceAll(quote + declaration.module + quote, () => quote + moduleTarget + quote)
      }
    }
    if (text !== original) {
      await Bun.write(target, text)
    }
  }
  for (const {output, source} of declarations) {
    await Bun.write(join(sourceFolder, output), Bun.file(resolve(root, source)))
  }
}
const vitePluginLibIntermediate = (options: VitePluginLibIntermediateOptions = {}): Plugin => {
  const resolvedOptions = {
    ...defaults,
    ...options,
  }
  const bundledDependencies = new Set(resolvedOptions.bundleDependencies)
  let root = process.cwd()
  return {
    name: 'lib-intermediate',
    apply: 'build',
    async config({root: projectRoot}) {
      root = resolve(projectRoot ?? '.')
      const packageJson = await Bun.file(join(root, 'package.json')).json() as PackageJson
      const runtimeDependencies = [
        ...Object.keys(packageJson.dependencies ?? {}),
        ...Object.keys(packageJson.optionalDependencies ?? {}),
        ...Object.keys(packageJson.peerDependencies ?? {}),
      ]
      const dependencyPattern = makeDependencyPattern(runtimeDependencies.filter(dependency => !bundledDependencies.has(dependency)))
      const config: UserConfig = {
        base: './',
        build: {
          assetsInlineLimit: Number.POSITIVE_INFINITY,
          copyPublicDir: false,
          cssCodeSplit: resolvedOptions.codeSplitting,
          emptyOutDir: true,
          lib: {
            entry: resolvedOptions.entry,
            formats: ['es'],
          },
          minify: true,
          target: 'esnext',
          outDir: resolvedOptions.outputFolder,
          rolldownOptions: {
            external: id => dependencyPattern.test(id),
            output: {
              assetFileNames: 'assets/[name]-[hash][extname]',
              chunkFileNames: 'assets/[name]-[hash].js',
              codeSplitting: resolvedOptions.codeSplitting,
              entryFileNames: 'src/main.js',
              // Vite keeps whitespace in ES library output; strip it as well.
              minify: true,
            },
          },
        },
      }
      return config
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        if (resolvedOptions.extractFonts) {
          const emittedFonts = new Set<string>
          for (const asset of Object.values(bundle)) {
            if (asset.type !== 'asset' || !asset.fileName.endsWith('.css')) {
              continue
            }
            const css = typeof asset.source === 'string' ? asset.source : Buffer.from(asset.source).toString('utf8')
            asset.source = extractInlineFonts(css, (name, extension, source) => {
              const fileName = `assets/${name}-${hashFont(source)}.${extension}`
              if (!emittedFonts.has(fileName)) {
                emittedFonts.add(fileName)
                this.emitFile({
                  type: 'asset',
                  fileName,
                  source,
                })
              }
              const path = posix.relative(posix.dirname(asset.fileName), fileName)
              return path.startsWith('.') ? path : `./${path}`
            })
          }
        }
        for (const group of resolvedOptions.cssGroups) {
          const assets = Object.values(bundle).filter(asset => asset.type === 'asset').filter(asset => asset.fileName.endsWith('.css') && group.include.test(posix.basename(asset.fileName)))
          if (!assets.length) {
            continue
          }
          const content = assets.map(asset => {
            return typeof asset.source === 'string' ? asset.source : Buffer.from(asset.source).toString('utf8')
          }).join('\n')
          const hash = createHash('sha256').update(content).digest('hex').slice(0, 8)
          const fileName = `assets/${group.name}-${hash}.css`
          const originals = new Set(assets.map(asset => asset.fileName))
          this.emitFile({
            type: 'asset',
            fileName,
            source: content,
          })
          for (const original of originals) {
            delete bundle[original]
          }
          for (const chunk of Object.values(bundle)) {
            if (chunk.type !== 'chunk') {
              continue
            }
            const metadata = (chunk as typeof chunk & {viteMetadata?: {importedCss: Set<string>}}).viteMetadata
            if (!metadata) {
              continue
            }
            metadata.importedCss = new Set([...metadata.importedCss].map(file => {
              return originals.has(file) ? fileName : file
            }))
          }
        }
        // Keep CSS imports in their owning chunks so consumer bundlers load styles lazily.
        for (const chunk of Object.values(bundle)) {
          if (chunk.type !== 'chunk') {
            continue
          }
          const metadata = (chunk as typeof chunk & {viteMetadata?: {importedCss: Set<string>}}).viteMetadata
          const imports = [...metadata?.importedCss ?? []].map(file => {
            const path = posix.relative(posix.dirname(chunk.fileName), file)
            return `import ${JSON.stringify(path.startsWith('.') ? path : `./${path}`)};`
          })
          if (imports.length) {
            chunk.code = `${imports.join('\n')}\n${chunk.code}`
          }
        }
      },
    },
    async writeBundle() {
      const output = resolve(root, resolvedOptions.outputFolder)
      const declarationTsconfig = resolve(root, resolvedOptions.declarationTsconfig)
      await Bun.$`bun x tsc --project ${declarationTsconfig}`
      await vendorDeclarations(root, output, resolvedOptions.vendoredDeclarations)
      const packageJson = await Bun.file(join(root, 'package.json')).json() as PackageJson
      removeBundledDependencies(packageJson, bundledDependencies)
      packageJson.exports = {
        '.': {
          types: './src/main.d.ts',
          default: './src/main.js',
        },
      }
      // Bundil must see the declaration project’s ambient types, not the workspace’s build tools.
      const configPath = relative(output, declarationTsconfig).replaceAll('\\', '/')
      const tsconfig = {
        extends: configPath.startsWith('.') ? configPath : `./${configPath}`,
        compilerOptions: {
          emitDeclarationOnly: false,
          noEmit: true,
        },
        files: ['src/main.d.ts'],
        include: [],
      }
      await Promise.all([
        Bun.write(join(output, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2)),
        Bun.write(join(output, 'package.json'), JSON.stringify(packageJson, null, 2)),
        copyIfExists(join(root, 'license.txt'), join(output, 'license.txt')),
        copyIfExists(join(root, 'readme.md'), join(output, 'readme.md')),
      ])
    },
  }
}

export default vitePluginLibIntermediate
