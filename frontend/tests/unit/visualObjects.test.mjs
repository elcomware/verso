import test from 'node:test'
import assert from 'node:assert/strict'
import { blankPage, formats, createProject, importProject } from '../../src/features/projects/model.ts'
import { stack, validLayers } from '../../src/features/layers/layers.ts'
import {
  graphicNames, graphicDefaults, graphicLayers, graphicLimit, graphicStyle,
} from '../../src/features/catalog/graphicLayers.ts'

test('eight editable graphics fit all seven formats in both languages, themes and three placements', () => {
  assert.equal(graphicNames.length, 8)
  assert.equal(Object.keys(formats).length, 7)
  const page = blankPage()
  const before = JSON.stringify(page)
  for (const name of graphicNames) {
    for (const [format, [pw, ph]] of Object.entries(formats)) {
      const h = 1080 * ph / pw
      for (const lang of ['en', 'fr']) {
        for (const theme of ['light', 'dark']) {
          for (const position of ['top', 'middle', 'bottom']) {
            const style = { position, theme, accent: '#308871' }
            const layers = graphicLayers(name, graphicDefaults(name, lang), style, format)
            const result = { ...page, layers: [...stack(page), ...layers] }
            assert.ok(validLayers(result), name + ' / ' + format)
            assert.equal(new Set(layers.map((l) => l.id)).size, layers.length)
            assert.ok(layers.every((l) => l.folderId && l.folderId === layers[0].folderId && l.folderName === name))
            assert.ok(layers.some((l) => l.kind === 'text' && l.en && l.fr))
            assert.ok(layers.some((l) => l.ink === style.accent))
            assert.ok(layers.every((l) => !l.locked && !l.hidden && ['box', 'text'].includes(l.kind)))
            const card = layers[0]
            if (position === 'top') assert.ok(card.y <= 0.07)
            if (position === 'middle') assert.ok(Math.abs(card.y + card.h / 2 - 0.5) < 1e-7)
            if (position === 'bottom') assert.ok(card.y + card.h >= 0.93)
            for (const l of layers) {
              const extent = l.h ?? l[lang].split('\n').length * l.size * Math.min(1, h / 1000) * l.leading / h
              assert.ok(l.x >= card.x - 1e-7 && l.x + l.w <= card.x + card.w + 1e-7, name + ' ' + l.name)
              assert.ok(l.y >= card.y - 1e-7 && l.y + extent <= card.y + card.h + 1e-7, name + ' ' + l.name)
            }
          }
        }
      }
    }
  }
  assert.equal(JSON.stringify(page), before)
})

test('progress and comparisons encode submitted quantities with explicit zero handling', () => {
  const style = graphicStyle(blankPage())
  const build = (percent) => graphicLayers('Progress bar', { Measure: 'Paid', Percent: percent }, style, 'portrait')
  const progress = build('37.5')
  assert.equal(progress.at(-1).en, '37.5%')
  assert.ok(Math.abs(progress[2].w / progress[1].w - 0.375) < 1e-6)
  assert.equal(build('0').some((l) => l.name === 'Progress'), false)
  assert.equal(build('100')[2].w, build('100')[1].w)
  for (const v of ['', '-1', '101', 'NaN', '0.001', '1e4']) assert.throws(() => build(v), /Percent/)
  const compare = graphicDefaults('Compare values', 'en')
  const bars = graphicLayers('Compare values', {
    ...compare, 'Value 1': '10', 'Value 2': '100', 'Value 3': '0',
  }, style, 'wide')
  assert.ok(Math.abs(bars.find((l) => l.name === 'Bar 1').w / bars.find((l) => l.name === 'Bar 2').w - 0.1) < 1e-6)
  assert.equal(bars.some((l) => l.name === 'Bar 3'), false)
  assert.throws(() => graphicLayers('Compare values', { ...compare, 'Label 2': ' ' }, style, 'story'), /Label 2/)
  assert.throws(() => graphicLayers('Compare values', compare, { ...style, accent: 'red' }, 'square'), /accent/)
})

test('graphics preserve existing layers and bilingual text through portable files and enforce the page limit', () => {
  const project = createProject()
  const page = project.pages[0]
  const source = stack(page)
  const additions = graphicLayers('Speaker title', { Name: 'Afi Mensah', Role: 'Éditrice' },
    graphicStyle(page), project.format)
  const design = { ...project, pages: [{ ...page, layers: [...source, ...additions] }] }
  const restored = importProject(JSON.stringify(design))
  assert.deepEqual(restored.pages[0].layers, [...source, ...additions])
  assert.equal(restored.pages[0].layers.at(-1).fr, 'Éditrice')
  assert.equal(graphicLimit(page, 64 - source.length), '')
  assert.match(graphicLimit(page, 65 - source.length), /64/)
})
