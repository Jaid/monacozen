import type {Browser} from 'puppeteer-core'

import {expect, test} from 'bun:test'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import fs from 'fs-extra'
import puppeteer from 'puppeteer-core'

import {buildConsumer} from './buildConsumer.ts'

test('a clean consumer loads editors, styles and language grammars only on demand', async () => {
  await using fixture = await fs.promises.mkdtempDisposable(join(tmpdir(), 'monacozen-browser-'))
  const folder = fixture.path
  await buildConsumer(folder)
  let browser: Browser | undefined
  let server: Bun.Server<undefined> | undefined
  const errors: Array<string> = []
  try {
    const requests: Array<string> = []
    const externalRequests: Array<string> = []
    const schemaRequests: Array<string> = []
    server = Bun.serve({
      hostname: '127.0.0.1',
      port: 0,
      async fetch(request) {
        const url = new URL(request.url)
        const pathname = decodeURIComponent(url.pathname)
        if (pathname === '/schemas/editor.json') {
          schemaRequests.push(pathname)
          return Response.json({
            type: 'object',
            additionalProperties: false,
            required: ['name'],
            properties: {
              name: {
                type: 'string',
                description: 'Name of this editor configuration.',
              },
              mode: {enum: ['fast', 'safe']},
              enabled: {$ref: './types.json#/definitions/enabled'},
            },
          })
        }
        if (pathname === '/schemas/types.json') {
          schemaRequests.push(pathname)
          return Response.json({definitions: {enabled: {type: 'boolean'}}})
        }
        const file = Bun.file(join(folder, 'dist', pathname === '/' ? 'index.html' : pathname.slice(1)))
        return await file.exists() ? new Response(file) : new Response('Not found', {status: 404})
      },
    })
    const origin = server.url.origin
    browser = await puppeteer.launch({
      executablePath: Bun.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
      headless: true,
    })
    const page = await browser.newPage()
    page.on('pageerror', error => errors.push(String(error)))
    page.on('console', message => {
      if (message.type() === 'error' || message.type() === 'warn') {
        errors.push(message.text())
      }
    })
    page.on('requestfailed', request => errors.push(`${request.url()} ${request.failure()?.errorText}`))
    await page.setRequestInterception(true)
    page.on('request', async request => {
      try {
        const url = new URL(request.url())
        if (url.protocol.startsWith('http') && url.origin !== origin) {
          externalRequests.push(url.href)
          await request.abort()
        } else {
          if (url.origin === origin) {
            requests.push(url.pathname)
          }
          await request.continue()
        }
      } catch (error) {
        errors.push(String(error))
      }
    })
    await page.goto(origin)
    await page.waitForFunction('typeof window.setMode === "function"')
    expect(requests.filter(path => path.endsWith('.css'))).toEqual([])
    const initially = [...requests]
    await page.evaluate('window.setMode("dummy")')
    await page.waitForSelector('textarea')
    await page.focus('textarea')
    await page.type('textarea', ' edit')
    const dispatched = ['paste', 'copy', 'cut', 'contextmenu', 'compositionstart', 'compositionend']
    const events = await page.evaluate(types => {
      for (const type of types) {
        globalThis.dummy.dispatchEvent(new Event(type, {bubbles: true}))
      }
      globalThis.dummy.blur()
      return globalThis.events
    }, dispatched)
    for (const event of ['change', 'input', 'focus', 'blur', 'keydown', 'keyup', ...dispatched]) {
      expect(events).toContain(event)
    }
    expect(requests).toEqual(initially)
    const nativeValue = await page.$eval('textarea', input => input.value)
    const darkBackground = await page.$eval('textarea', input => getComputedStyle(input).backgroundColor)
    await page.evaluate('window.setDark(false)')
    await page.waitForFunction(background => getComputedStyle(document.querySelector('textarea')!).backgroundColor !== background, {}, darkBackground)
    await page.evaluate('window.setFont("antimono")')
    await page.waitForFunction('document.fonts.check("14px Antimono") && Array.from(document.styleSheets).some(sheet => sheet.href?.includes("antimono"))')
    expect(requests.some(path => /antimono.*\.css$/.test(path))).toBe(true)
    expect(await page.evaluate('window.monaco === undefined')).toBe(true)
    const requestsBeforeMonaco = requests.length
    await page.evaluate('window.setFont("mono"); window.setDark(true); window.setMode("monaco")')
    await page.waitForFunction('!!window.editor && !!window.monaco', {timeout: 30_000})
    expect(await page.evaluate(() => globalThis.editor.getValue())).toBe(nativeValue)
    expect(await page.$eval('.monaco-editor', element => getComputedStyle(element).backgroundColor)).toBe(darkBackground)
    expect(await page.evaluate('window.editor.getRawOptions()')).toMatchObject({
      ariaLabel: 'Text',
      fontFamily: 'monospace',
      disableMonospaceOptimizations: false,
      padding: {top: 6},
    })
    expect(requests.slice(requestsBeforeMonaco).some(path => path.endsWith('.css'))).toBe(true)
    const languages = await page.evaluate(() => globalThis.monaco.languages.getLanguages().map(language => language.id))
    for (const id of ['logsql', 'metricsql', 'clank']) {
      expect(languages).toContain(id)
    }
    for (const id of ['abap', 'apex', 'lexon', 'sb', 'flow9']) {
      expect(languages).not.toContain(id)
    }
    const samples = {
      logsql: '_time:5m level:error | stats by (service) count() as total # comment',
      metricsql: 'sum(rate(http_requests_total{status=~"5.."}[5m])) by (job) default 0 # comment',
      clank: String.raw`pets {{"pet id" name indoor :
1 Rex true
2 "Mr. Whiskers" false}} note "C:\Program Files\"`,
    }
    for (const [id, sample] of Object.entries(samples)) {
      await page.evaluate(({id: languageId, sample: text}) => {
        globalThis.editor.setValue(text)
        globalThis.setLanguage(languageId)
      }, {
        id,
        sample,
      })
      await page.waitForFunction(`window.monaco.editor.tokenize(window.editor.getValue(), ${JSON.stringify(id)}).flat().some(token => token.type.endsWith('.${id}'))`)
      const tokenTypes = await page.evaluate(`window.monaco.editor.tokenize(window.editor.getValue(), ${JSON.stringify(id)}).flat().map(token => token.type)`) as Array<string>
      expect(tokenTypes).toContain(`key.${id}`)
      expect(tokenTypes).toContain(`number.${id}`)
      expect(tokenTypes).toContain(`keyword.${id}`)
      expect(tokenTypes.some(type => type.includes('invalid'))).toBe(false)
    }
    await page.evaluate('window.setLanguage("json"); window.editor.setValue(\'{"value": }\')')
    await page.waitForFunction('window.monaco.editor.getModelMarkers({resource: window.editor.getModel().uri}).length > 0')
    expect(requests.some(path => path.includes('json.worker'))).toBe(true)
    const inlineSchema = {
      type: 'object',
      additionalProperties: false,
      required: ['name'],
      properties: {
        name: {
          type: 'string',
          description: 'Name of this editor configuration.',
        },
        mode: {enum: ['fast', 'safe']},
        enabled: {type: 'boolean'},
      },
    }
    await page.evaluate(schema => {
      globalThis.setSchema(schema)
      globalThis.editor.setValue('{"name": 42, "enabled": "nope"}')
    }, inlineSchema)
    await page.waitForFunction('window.monaco.editor.getModelMarkers({owner: "json", resource: window.editor.getModel().uri}).length === 2')
    const jsonMessages = await page.evaluate(String.raw`window.monaco.editor.getModelMarkers({owner: "json", resource: window.editor.getModel().uri}).map(marker => marker.message).join("\n")`) as string
    expect(jsonMessages).toContain('string')
    expect(jsonMessages).toContain('boolean')
    await page.evaluate('window.setLanguage("typescript"); window.editor.setValue(\'const count: number = "wrong"\')')
    await page.waitForFunction('window.monaco.editor.tokenize(window.editor.getValue(), "typescript").flat().some(token => token.type === "keyword.ts")')
    expect(await page.evaluate('"typescript" in window.monaco')).toBe(false)
    expect(requests.some(path => path.includes('ts.worker'))).toBe(false)
    expect(requests.some(path => path.includes('yaml.worker'))).toBe(false)
    expect(schemaRequests).toEqual([])
    // Keep the schema prop unchanged across the unsupported language and the switch back to a schema-aware model.
    await page.evaluate(() => {
      globalThis.setLanguage('yaml')
      globalThis.editor.setValue('name: 42\nenabled: nope\n')
    })
    await page.waitForFunction('window.monaco.editor.getModelMarkers({owner: "yaml", resource: window.editor.getModel().uri}).length === 2')
    const inlineYamlMessages = await page.evaluate(String.raw`window.monaco.editor.getModelMarkers({owner: "yaml", resource: window.editor.getModel().uri}).map(marker => marker.message).join("\n")`) as string
    expect(inlineYamlMessages).toContain('string')
    expect(inlineYamlMessages).toContain('boolean')
    expect(schemaRequests).toEqual([])
    const yamlTokens = (lines: Array<string>) => page.evaluate(text => globalThis.monaco.editor.tokenize(text, 'yaml').map(line => line.map(token => token.type)), lines.join('\n'))
    await page.waitForFunction('window.monaco.editor.tokenize(\'key: value\', \'yaml\')[0].some(token => token.type === \'type.yaml\')')
    for (const header of ['|2-', '>-2 # folded', '|+', '>']) {
      const tokens = await yamlTokens([
        `  replacement: ${header}`,
        ' ',
        '        if (!response.body) {',
        '          throw new TypeError()',
        '',
        '        }',
        '        const body: ReadableStream = response.body',
        header.includes('2') ? '    key: still a string' : '        # still a string',
        '  sibling: value',
      ])
      expect(tokens[0]).toContain('type.yaml')
      for (const index of [2, 3, 5, 6, 7]) {
        expect(tokens[index]).toEqual(['string.yaml'])
      }
      expect(tokens[8]).toContain('type.yaml')
    }
    const sequence = await yamlTokens(['- name: |2', '      more: indented', '    still: text', '  next: |-', '  empty: >', '- |2-', '  key: text', '- next: value'])
    for (const index of [1, 2, 6]) {
      expect(sequence[index]).toEqual(['string.yaml'])
    }
    for (const index of [0, 3, 4, 7]) {
      expect(sequence[index]).toContain('type.yaml')
    }
    const stream = await yamlTokens(['--- |', 'key: root text', '...', '---', '"a: b": &code !!str |2- # keep spaces', '    more: text', '  key: text', '# outside', 'next: value'])
    expect(stream[1]).toEqual(['string.yaml'])
    expect(stream[2]).toContain('operators.documentEnd.yaml')
    expect(stream[4]).toContain('comment.yaml')
    expect(stream[5]).toEqual(['string.yaml'])
    expect(stream[6]).toEqual(['string.yaml'])
    expect(stream[7]).toEqual(['comment.yaml'])
    expect(stream[8]).toContain('type.yaml')
    const sortSchema = {
      type: 'object',
      properties: {
        sort: {
          type: 'string',
          enum: ['firstYear', 'renewal', 'threeYears', 'jaid', 'width', 'length', 'original'],
          default: 'threeYears',
        },
        nested: {$ref: '#/$defs/settings'},
        rows: {
          type: 'array',
          items: {$ref: '#/$defs/settings'},
        },
        label: {type: 'string'},
        literal: {enum: ['$HOME']},
      },
      $defs: {
        settings: {
          type: 'object',
          properties: {sort: {enum: ['firstYear', 'threeYears']}},
        },
      },
    }
    const ghostText = 'Array.from(document.querySelectorAll(".ghost-text-decoration")).map(element => element.textContent).join("")'
    const setText = async (text: string, language = 'yaml', column?: number) => {
      await page.keyboard.press('Escape')
      await page.evaluate((value, mode, cursor) => {
        globalThis.setLanguage(mode)
        globalThis.editor.setValue(value)
        globalThis.editor.focus()
        const model = globalThis.editor.getModel()!
        const lineNumber = model.getLineCount()
        globalThis.editor.setPosition({
          lineNumber,
          column: cursor ?? model.getLineMaxColumn(lineNumber),
        })
      }, text, language, column)
      await page.waitForFunction(mode => globalThis.editor.getModel()?.getLanguageId() === mode, {}, language)
      await page.waitForFunction(`${ghostText} === ''`)
    }
    const expectGhost = async (suffix: string) => {
      await page.waitForFunction(`${ghostText} === ${JSON.stringify(suffix)}`, {timeout: 10_000})
    }
    await page.evaluate(schema => globalThis.setSchema(schema), sortSchema)
    await setText('sort:')
    await page.keyboard.type(' ')
    await page.waitForFunction(`['firstYear', 'threeYears'].includes(${ghostText})`, {timeout: 10_000})
    const firstGhost = await page.evaluate(ghostText) as string
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => globalThis.editor.getValue())).toBe(`sort: ${firstGhost}`)
    for (const prefix of ['sort: ', 'nested:\n  sort: ', 'rows:\n  - sort: ']) {
      await setText(prefix)
      await page.keyboard.type('th')
      await expectGhost('reeYears')
      await page.keyboard.press('Tab')
      expect(await page.evaluate(() => globalThis.editor.getValue())).toBe(`${prefix}threeYears`)
    }
    await setText('literal: ')
    await page.keyboard.type('$')
    await expectGhost('HOME')
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => globalThis.editor.getValue())).toBe('literal: $HOME')
    for (const text of ['sort: unrelated', '# sort: th', 'label: th']) {
      await setText(text)
      await page.evaluate('window.editor.getAction("editor.action.inlineSuggest.trigger").run()')
      expect(await page.evaluate(ghostText)).toBe('')
    }
    await page.evaluate('window.editor.updateOptions({inlineSuggest: {enabled: false}})')
    await setText('sort: ')
    await page.keyboard.type('th')
    expect(await page.evaluate(ghostText)).toBe('')
    await page.evaluate('window.editor.updateOptions({inlineSuggest: {enabled: true}})')
    await setText('{"sort": ""}', 'json', 11)
    await page.keyboard.type('th')
    await expectGhost('reeYears')
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => globalThis.editor.getValue())).toBe('{"sort": "threeYears"}')
    await setText('{"sort": "', 'json')
    await page.keyboard.type('th')
    await expectGhost('reeYears"')
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => globalThis.editor.getValue())).toBe('{"sort": "threeYears"')
    await setText('sort: ')
    await page.keyboard.type('th')
    await expectGhost('reeYears')
    await page.evaluate('window.setSchema({type: "object", properties: {sort: {enum: ["third"]}}})')
    await page.waitForFunction(`${ghostText} !== 'reeYears'`)
    await page.keyboard.type('i')
    await expectGhost('rd')
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => globalThis.editor.getValue())).toBe('sort: third')
    await setText('sort: ')
    await page.keyboard.type('th')
    await expectGhost('ird')
    await page.evaluate(() => globalThis.setSchema())
    await page.waitForFunction(`${ghostText} === ''`)
    await page.waitForFunction('window.monaco.editor.getModelMarkers({owner: "yaml", resource: window.editor.getModel().uri}).length === 0')
    // YAML schema directives still work without importing or configuring monaco-yaml in the consumer.
    const directive = `# yaml-language-server: $schema=${origin}/schemas/editor.json`
    const invalidYaml = `${directive}\nname: 42\nenabled: nope\n`
    await page.evaluate(`window.setLanguage('yaml'); window.editor.setValue(${JSON.stringify(invalidYaml)})`)
    await page.waitForFunction('window.monaco.editor.getModelMarkers({owner: "yaml", resource: window.editor.getModel().uri}).length === 2')
    await page.waitForFunction('window.markers?.filter(marker => marker.owner === "yaml").length === 2')
    const yamlMessages = await page.evaluate(String.raw`window.markers.map(marker => marker.message).join("\n")`) as string
    expect(yamlMessages).toContain('string')
    expect(yamlMessages).toContain('boolean')
    expect(schemaRequests).toContain('/schemas/editor.json')
    expect(schemaRequests).toContain('/schemas/types.json')
    expect(requests.some(path => path.includes('yaml.worker'))).toBe(true)
    // Filename detection and multiple models use the same YAML service.
    const yamlWorkersBeforeSecondModel = await page.evaluate('window.workerLabels.filter(label => label === "yaml").length') as number
    const secondYaml = `${directive}\nname: false\n`
    await page.evaluate(`window.secondModel = window.monaco.editor.createModel(${JSON.stringify(secondYaml)}, undefined, window.monaco.Uri.parse(${JSON.stringify(`${origin}/settings.yml`)}))`)
    expect(await page.evaluate('window.secondModel.getLanguageId()')).toBe('yaml')
    await page.waitForFunction('window.monaco.editor.getModelMarkers({owner: "yaml", resource: window.secondModel.uri}).some(marker => marker.message.includes("string"))')
    await page.evaluate('window.secondModel.dispose()')
    expect(await page.evaluate('window.monaco.editor.getModelMarkers({owner: "yaml", resource: window.editor.getModel().uri}).length')).toBe(2)
    expect(await page.evaluate('window.workerLabels.filter(label => label === "yaml").length')).toBe(yamlWorkersBeforeSecondModel)
    const completionYaml = `${directive}\nname: Monacozen\nmode: `
    await page.evaluate(`window.editor.setValue(${JSON.stringify(completionYaml)}); window.editor.focus(); window.editor.setPosition({lineNumber: 3, column: 7}); window.editor.trigger('test', 'editor.action.triggerSuggest', {})`)
    await page.waitForFunction('document.querySelector(".suggest-widget.visible")?.textContent.includes("safe")')
    const suggestions = await page.$eval('.suggest-widget.visible', element => element.textContent)
    expect(suggestions).toContain('fast')
    expect(suggestions).toContain('safe')
    await page.keyboard.press('Escape')
    await page.evaluate('window.editor.setPosition({lineNumber: 2, column: 2}); window.editor.trigger("test", "editor.action.showHover", {})')
    await page.waitForFunction('Array.from(document.querySelectorAll(".monaco-hover")).some(element => element.textContent.includes("Name of this editor configuration."))')
    await page.keyboard.press('Escape')
    const unformattedYaml = `${directive}\nname: Monacozen\nmode:   safe\nenabled:    true`
    await page.evaluate(`window.editor.setValue(${JSON.stringify(unformattedYaml)})`)
    await page.evaluate('window.editor.getAction("editor.action.formatDocument").run()')
    expect(await page.evaluate(() => globalThis.editor.getValue())).toBe(`${directive}\nname: Monacozen\nmode: safe\nenabled: true\n`)
    await page.waitForFunction('window.monaco.editor.getModelMarkers({owner: "yaml", resource: window.editor.getModel().uri}).length === 0')
    const aliasSchema = {
      type: 'object',
      additionalProperties: false,
      properties: {
        base: {$ref: '#/$defs/item'},
        copy: {$ref: '#/$defs/item'},
      },
      $defs: {
        item: {
          type: 'object',
          additionalProperties: false,
          required: ['name'],
          properties: {name: {type: 'string'}},
        },
      },
    }
    await page.evaluate(schema => {
      globalThis.setLanguage('yaml')
      globalThis.setSchema(schema)
      globalThis.editor.setValue('base: &base\n  name: 42\ncopy: *base\n')
    }, aliasSchema)
    await page.waitForFunction('window.monaco.editor.getModelMarkers({owner: "yaml", resource: window.editor.getModel().uri}).some(marker => marker.message.includes("string"))')
    expect(await page.evaluate('window.monaco.editor.getModelMarkers({owner: "yaml", resource: window.editor.getModel().uri}).some(marker => marker.code === "recursive-alias")')).toBe(false)
    await page.evaluate(() => {
      globalThis.editor.setValue('entries: &loop\n  child: *loop\n')
      globalThis.editor.focus()
    })
    await page.waitForFunction('window.monaco.editor.getModelMarkers({owner: "yaml", resource: window.editor.getModel().uri}).some(marker => marker.code === "recursive-alias")')
    const recursiveMarker = await page.evaluate('window.monaco.editor.getModelMarkers({owner: "yaml", resource: window.editor.getModel().uri}).find(marker => marker.code === "recursive-alias")') as {message: string}
    expect(recursiveMarker.message).toContain('Recursive YAML alias *loop')
    await page.evaluate(async () => {
      globalThis.editor.setPosition({
        lineNumber: 2,
        column: 15,
      })
      await globalThis.editor.getAction('editor.action.inlineSuggest.trigger')!.run()
    })
    await page.evaluate(() => globalThis.setSchema())
    await page.evaluate(String.raw`window.editor.setValue("duplicate: true\nduplicate: false\n")`)
    await page.waitForFunction('window.monaco.editor.getModelMarkers({owner: "yaml", resource: window.editor.getModel().uri}).some(marker => marker.message.includes("unique"))')
    await page.evaluate(String.raw`window.editor.setValue("duplicate: true\n")`)
    await page.waitForFunction('window.monaco.editor.getModelMarkers({owner: "yaml", resource: window.editor.getModel().uri}).length === 0')
    await page.evaluate(text => globalThis.editor.setValue(text), samples.clank)
    await page.evaluate('window.setMode("dummy")')
    await page.waitForSelector('textarea')
    expect(await page.$eval('textarea', input => input.value)).toBe(samples.clank)
    expect(externalRequests).toEqual([])
    expect(errors).toEqual([])
  } catch (error) {
    console.error('Browser errors:', errors)
    if (browser) {
      const pages = await browser.pages()
      console.error('Browser state:', await pages.at(-1)?.evaluate('({labels: window.workerLabels, markers: window.monaco?.editor.getModelMarkers({}), language: window.editor?.getModel()?.getLanguageId(), value: window.editor?.getValue()})'))
    }
    throw error
  } finally {
    await browser?.close()
    await server?.stop(true)
  }
}, {timeout: 120_000})
