import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { build } from 'esbuild'

// Render the same editor panel in isolation so all 230 draws can be verified
// without creating or saving hundreds of slides.
const bundle = await build({
  stdin: {
    loader: 'tsx',
    contents: [
      "import { createRoot } from 'react-dom/client'",
      "import Elements from './src/features/layers/elements/ElementPicker'",
      "export * from './src/features/layers/elements/catalog'",
      "export { peoplePaths } from './src/features/layers/elements/people'",
      "export { portrait } from './src/features/composition/people'",
      "export { drawElement } from './src/features/layers/elements/draw'",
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
  await page.getByLabel('Catégorie').selectOption('Illustrations')
  await page.getByRole('searchbox').fill('feuille gravee')
  const leaf = page.getByRole('button', {name:'Feuille gravée', exact:true})
  assert.ok(await leaf.locator('linearGradient').count() > 0)
  await leaf.click()
  const added = await page.evaluate(() => window.added[0])
  assert.equal(added.elementId,191)
  assert.equal(added.paths,undefined)
  await page.getByLabel('Catégorie').selectOption('People')
  await page.getByRole('combobox',{name:'Visage',exact:true}).selectOption('2')
  await page.getByRole('combobox',{name:'Tenue',exact:true}).selectOption('1')
  await page.getByRole('combobox',{name:'Coiffure',exact:true}).selectOption('3')
  const person=page.getByRole('button',{name:'Ajouter le personnage'})
  await person.click()
  const parts=await page.evaluate(()=>window.added)
  assert.equal(parts.length,10)
  assert.equal(parts[1].elementId,153)
  assert.equal(parts[0].elementId,170)
  assert.equal(parts[7].elementId,180)
  assert.ok(await page.evaluate(()=>toolkit.validLayers({layers:window.added})))
  await person.click()
  const more=await page.evaluate(()=>window.added)
  assert.equal(new Set([...parts,...more].map(l=>l.id)).size,20)
  // All 64 combinations must draw distinct portraits with identical
  // geometry in both languages. Names can change, part IDs cannot.
  const portraits = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const ctx = canvas.getContext('2d', {willReadFrequently:true})
    const results = new Set()
    for (const head of [0,1,2,3]) for (const hair of [0,1,2,3]) for (const body of [0,1,2,3]) {
      const options = {head,hair,body,skin:'#c58354',cloth:'#1d5768',detail:'#f5bf74'}
      const render = locale => {
        const layers = toolkit.portrait({...options,locale}, {x:0,y:0,w:1,h:1})
        if (!toolkit.validLayers({layers}) || new Set(layers.map(l=>l.id)).size!==10)
          throw Error('Invalid portrait layers')
        ctx.clearRect(0,0,128,128)
        for (const l of layers) {
          ctx.save()
          toolkit.drawElement(ctx,l.elementId,128,128,l.ink)
          ctx.restore()
        }
        return {pixels:canvas.toDataURL(),ids:layers.map(l=>l.elementId).join(',')}
      }
      const a=render('en'), b=render('fr')
      if (a.ids!==b.ids || a.pixels!==b.pixels) throw Error('Portrait changed on translation')
      results.add(a.pixels)
    }
    return results.size
  })
  assert.equal(portraits,64)
  const count = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 384
    const ctx = canvas.getContext('2d', {willReadFrequently: true})
    async function draw(item, paper) {
      const l = { kind:'element', id:'one', elementId:item.id, elementPaper:paper }
      const layer = { l, x:0, y:0, w:384, h:384, ink:'#101820' }
      ctx.clearRect(0, 0, 384, 384)
      await toolkit.drawScene(ctx, {items:[layer]}, {}, null, () => {throw Error('unexpected image')}, '')
      return ctx.getImageData(0, 0, 384, 384).data
    }
    const assets = [...toolkit.elements,...toolkit.peoplePaths]
    for (const item of assets) {
      const pixels = await draw(item)
      if (!pixels.some((v,i) => i % 4 === 3 && v > 55) || (item.id <= 190 && pixels[3])) throw Error(item.en)
    }
    const paper = await draw(toolkit.elements[0], '#FFFFFF')
    if (paper[3] !== 255 || paper[0] !== 255) throw Error('background')
    // The same compiled path must respond to new ink, scale and opacity.
    function sample(ink) {
      ctx.clearRect(0, 0, 384, 384)
      ctx.save()
      ctx.globalAlpha = .5
      toolkit.drawElement(ctx, 202, 96, 96, ink)
      ctx.restore()
      return [2,90].map(i => ctx.getImageData(i,i,1,1).data)
    }
    const [redStart,redEnd] = sample('#D01010')
    const [blueStart,blueEnd] = sample('#1010D0')
    if (redStart[0] <= redEnd[0] || blueStart[2] <= blueEnd[2] ||
      redEnd[0] <= blueEnd[0] || redEnd[2] >= blueEnd[2] || Math.abs(redStart[3] - 128)>1)
      throw Error('Tinted gradient must preserve opacity')
    return assets.length
  })
  assert.equal(count, 230)
  assert.deepEqual(errors, [])
  console.log('Elements — English and French insertion, 230 native vectors and 64 bilingual portrait combinations verified')
} finally {
  await browser.close()
}
