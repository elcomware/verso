import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { build } from 'esbuild'

// Render the same editor panel in isolation so all 150 draws can be verified
// without creating or saving hundreds of slides.
const bundle = await build({
  stdin: {
    loader: 'tsx',
    contents: [
      "import { createRoot } from 'react-dom/client'",
      "import Elements from './src/features/layers/elements/ElementPicker'",
      "export * from './src/features/layers/elements/catalog'",
      "export * from './src/features/rendering/scene'",
      "export * from './src/features/layers/layers'",
      "const root = createRoot(document.body)",
      "export function mount(fr) {root.render(<Elements page={{light:true}} format='portrait' fr={fr} insert={layers => window.added = layers}/>)}",
    ].join(';\n'),
    resolveDir: process.cwd(),
  },
  bundle: true, jsx: 'automatic', globalName: 'toolkit', loader: { '.jpg': 'dataurl' },
  write: false, outdir: 'in-memory',
})
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  for (const file of bundle.outputFiles) {
    if (file.path.endsWith('.css')) await page.addStyleTag({ content: file.text })
    else await page.addScriptTag({ content: file.text })
  }
  await page.evaluate(() => toolkit.mount(false))
  await page.getByRole('button', {name: 'Next elements'}).click()
  await page.getByLabel('Category').selectOption('Connectors')
  await page.getByLabel('Search elements').fill('coude')
  await page.getByRole('button', {name: 'Elbow', exact:true}).click()
  assert.ok(await page.evaluate(() => toolkit.validLayers({layers: window.added})))
  assert.equal(await page.evaluate(() => window.added[0].elementPaper), undefined)
  await page.getByLabel('Transparent background').uncheck()
  await page.evaluate(() => toolkit.mount(true))
  await page.getByRole('button', {name: 'Coude', exact:true}).click()
  assert.equal(await page.evaluate(() => window.added[0].name), 'Coude')
  assert.equal(await page.evaluate(() => window.added[0].elementPaper), '#ffffff')
  const count = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 96
    const ctx = canvas.getContext('2d', {willReadFrequently: true})
    async function draw(item, paper) {
      const l = { kind:'element', id:'one', elementId:item.id, elementPaper:paper }
      const layer = { l, x:0, y:0, w:96, h:96, ink:'#101820' }
      ctx.clearRect(0, 0, 96, 96)
      await toolkit.drawScene(ctx, {items:[layer]}, {}, null, () => {throw Error('unexpected image')}, '')
      return ctx.getImageData(0, 0, 96, 96).data
    }
    for (const item of toolkit.elements) {
      const pixels = await draw(item)
      if (!pixels.some((v,i) => i % 4 === 3 && v > 55) || pixels[3]) throw Error(item.en)
    }
    const paper = await draw(toolkit.elements[0], '#FFFFFF')
    if (paper[3] !== 255 || paper[0] !== 255) throw Error('background')
    return toolkit.elements.length
  })
  assert.equal(count, 150)
  assert.deepEqual(errors, [])
  console.log('Elements — English and French insertion, 150 native vector renders verified')
} finally {
  await browser.close()
}
