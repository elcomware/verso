import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { build } from 'esbuild'

// Render the same editor panel in isolation so all 244 draws can be verified
// without creating or saving hundreds of slides.
const bundle = await build({
  stdin: {
    loader: 'tsx',
    contents: [
      "import { createRoot } from 'react-dom/client'",
      "import Elements from './src/features/layers/elements/ElementPicker'",
      "import { PortraitProperties } from './src/features/layers/PortraitProperties'",
      "export * from './src/features/layers/elements/catalog'",
      "export { peoplePaths } from './src/features/layers/elements/people'",
      "export { portrait } from './src/features/composition/people'",
      "export { drawElement } from './src/features/layers/elements/draw'",
      "export { traceInk } from './src/features/animation/strokePaths'",
      "export * from './src/features/rendering/scene'",
      "export * from './src/features/layers/layers'",
      "import { policy, PolicyContext } from './src/app/Policy'",
      "const root = createRoot(document.body)",
      "const render=child=>root.render(<PolicyContext.Provider value={policy('Ultimate')}>{child}</PolicyContext.Provider>)",
      "export function edit(layers) {window.added=layers; render(<PortraitProperties fr={true} format='portrait' group={{layer: layers[0], locked: false}} page={{layers}} change={patch=>edit(patch.layers)}/>)}",
      "export function mount(fr,drawable=false) {render(<Elements key={String(drawable)} drawable={drawable} page={{light:true}} format='portrait' fr={fr} insert={layers => window.added = layers}/>)}",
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
  assert.equal(await page.locator('input[type=color], input[type=checkbox]').count(),0)
  await page.evaluate(() => toolkit.mount(true))
  await page.getByRole('button', {name: 'Coude', exact:true}).click()
  assert.equal(await page.evaluate(() => window.added[0].name), 'Coude')
  assert.equal(await page.evaluate(() => window.added[0].elementPaper), undefined)
  await page.getByLabel('Catégorie').selectOption('Illustrations')
  await page.getByRole('searchbox').fill('feuille gravee')
  const leaf = page.getByRole('button', {name:'Feuille gravée', exact:true})
  assert.ok(await leaf.locator('linearGradient').count() > 0)
  await leaf.click()
  const added = await page.evaluate(() => window.added[0])
  assert.equal(added.elementId,191)
  assert.equal(added.paths,undefined)
  await page.getByLabel('Catégorie').selectOption('People')
  assert.equal(await page.locator('.ve-person button').count(),8)
  assert.equal(await page.locator('.ve-person select,.ve-person input').count(),0)
  const person=page.getByRole('button',{name:'Personnage 1',exact:true})
  await person.click()
  const first=await page.evaluate(()=>window.added)
  assert.equal(first.length,10)
  await person.click()
  const more=await page.evaluate(()=>window.added)
  assert.equal(new Set([...first,...more].map(l=>l.id)).size,20)
  await page.evaluate(()=>{
    window.added[0].ink='#184652'
    window.added[2].x=.15
    toolkit.edit([...window.added].reverse())
  })
  await page.getByRole('combobox',{name:'Visage',exact:true}).selectOption('2')
  await page.getByRole('combobox',{name:'Tenue',exact:true}).selectOption('1')
  await page.getByRole('combobox',{name:'Coiffure',exact:true}).selectOption('3')
  await page.getByRole('button',{name:'Teint #e2a375'}).click()
  await page.getByLabel('Tissu',{exact:true}).fill('#123456')
  await page.getByLabel('Détail',{exact:true}).fill('#abcdef')
  const parts=await page.evaluate(()=>[...window.added].reverse())
  assert.deepEqual(parts.map(l=>l.id),more.map(l=>l.id))
  assert.equal(parts[1].elementId,153)
  assert.equal(parts[0].elementId,170)
  assert.equal(parts[7].elementId,180)
  assert.equal(parts[0].ink,'#184652')
  assert.equal(parts[1].ink,'#e2a375')
  assert.equal(parts[2].x,.15)
  assert.equal(parts[7].ink,'#123456')
  assert.equal(parts[8].ink,'#abcdef')
  await page.getByRole('button',{name:'Autre combinaison'}).click()
  const shuffled=await page.evaluate(()=>[...window.added].reverse())
  assert.ok(shuffled.every((l,i)=>l.id===parts[i].id && l.elementId!==parts[i].elementId))
  assert.ok(await page.evaluate(()=>toolkit.validLayers({layers:window.added})))
  await page.evaluate(()=>toolkit.edit(window.added.slice(1)))
  await page.locator('.ve-person-properties').waitFor({state:'detached'})
  await page.evaluate(()=>toolkit.mount(false,true))
  assert.equal(await page.getByLabel('Category').inputValue(),'Drawable')
  await page.getByLabel('Search elements').fill('doodle moon')
  await page.getByRole('button',{name:'Crater moon',exact:true}).click()
  const moon=await page.evaluate(()=>window.added)
  assert.equal(moon.length,1)
  assert.equal(moon[0].elementId,232)
  assert.ok(await page.evaluate(()=>toolkit.validLayers({layers:window.added})))
  await page.getByLabel('Category').selectOption('People')
  await page.getByLabel('Search elements').fill('teacher')
  await page.getByRole('button',{name:'Teacher with pencil',exact:true}).click()
  assert.equal(await page.evaluate(()=>window.added[0].elementId),233)
  assert.equal(await page.locator('.ve-person button').count(),0)
  await page.getByLabel('Search elements').fill('portrait 6')
  assert.equal(await page.locator('.ve-person button').count(),1)
  await page.getByLabel('Search elements').fill('crater moon')
  await page.getByRole('button',{name:'Search all categories'}).click()
  assert.equal(await page.getByLabel('Category').inputValue(),'')
  await page.getByRole('button',{name:'Crater moon',exact:true}).click()
  await page.getByLabel('Search elements').fill('unmatched search')
  await page.getByRole('button',{name:'Show hand-drawn artwork'}).click()
  assert.equal(await page.getByLabel('Category').inputValue(),'Drawable')
  const stats=await page.evaluate(async ([moon])=>{
    const canvas=document.createElement('canvas')
    canvas.width=500
    canvas.height=440
    const c=canvas.getContext('2d',{willReadFrequently:true})
    const l={...moon,elementPalette:{'#FFBE49':'#F600B0'}}
    const item={l,x:0,y:0,w:500,h:440,ink:moon.ink}
    const painted=()=>{
      const pixels=c.getImageData(0,0,500,440).data
      let count=0
      for(let i=0;i<pixels.length;i+=4)if(pixels[i]===246&&pixels[i+1]===0&&pixels[i+2]===176&&pixels[i+3]===255)count++
      return count
    }
    const trace=(item,t,settings={})=>{
      c.clearRect(0,0,500,440)
      const tip=toolkit.traceInk(c,item,settings,t)
      if(!Number.isFinite(tip?.x)||!Number.isFinite(tip?.y))throw Error('Missing pen position for '+item.l.elementId)
      return tip
    }
    for(let id=232;id<=244;id++)for(const t of [0,.11,.49,.95,1])trace({...item,l:{...l,elementId:id}},t)
    const tip=trace(item,.72),partial=painted(),first=canvas.toDataURL()
    trace(item,.72,{fillMode:'none'})
    const outlines=painted()
    trace(item,.17)
    trace(item,.72)
    const repeat=canvas.toDataURL()
    c.clearRect(0,0,500,440)
    await toolkit.drawScene(c,{items:[item]}, {}, null,()=>{throw Error('unexpected image')},'')
    const complete=painted()
    const timed={...item,l:{...l,window:{start:0,end:1}}}
    const title={timing:{effect:'Line reveal',phase:'In',seconds:1},duration:3,time:.72}
    c.clearRect(0,0,500,440)
    await toolkit.drawScene(c,{items:[timed]}, {}, null,()=>{throw Error('unexpected image')},'',title)
    return {tip,partial,outlines,complete,deterministic:first===repeat,matchingPreset:first===canvas.toDataURL()}
  },moon)
  assert.ok(stats.partial>1000)
  assert.ok(stats.complete>1000)
  assert.equal(stats.outlines,0)
  assert.ok(stats.deterministic)
  assert.ok(stats.matchingPreset)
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
  assert.equal(count, 244)
  assert.deepEqual(errors, [])
  console.log('Elements — English and French insertion, 244 native vectors and 64 bilingual portrait combinations verified')
} finally {
  await browser.close()
}
