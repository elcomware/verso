// Real saved favourite project and book, two isolated browser themes.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {writingDraft} from '../../src/features/articles/writingStarters.ts'
import {seedDesign} from '../helpers/bundled-design.mjs'
const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  const seed=await browser.newPage()
  await seed.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
  const poster=await seedDesign(seed,root,'coast')
  const book=writingDraft('book','UTC','en',1)
  const saved=await seed.request.put(root+'/api/articles/'+book.id,{data:book})
  assert.ok(saved.ok(),await saved.text())
  await seed.close()
  for(const theme of ['light','dark']){
    const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,colorScheme:theme,locale:'en-GB',serviceWorkers:'block'})
    page.setDefaultTimeout(9000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
    await page.goto(root+'/#projects')
    const library=page.locator('.ws-project'),dialog=page.getByRole('dialog'),nav=page.locator('#studio-navigation')
    const btn=(name,scope=library)=>scope.getByRole('button',{name,exact:true})
    const query=library.getByRole('searchbox')
    for(const name of [poster.name,book.title]){
      await query.fill(name)
      await btn('Options for '+name).click()
      await btn('Add to favourites',dialog).click()
      const shortcut=btn(name,nav)
      await shortcut.waitFor()
      assert.equal(await shortcut.locator('.favourite-cover').count(),1,'A real favourite uses a dedicated shared cover rather than a generic bookmark')
      await shortcut.locator('img[data-rendered]').waitFor()
      const artwork=await shortcut.locator('img[data-rendered]').evaluate(img=>({width:img.naturalWidth,height:img.naturalHeight,alt:img.alt}))
      assert.ok(artwork.width>0&&artwork.height>0&&artwork.alt==='','Real rendered cover with nonredundant accessible shortcut name')
    }
    await query.clear()
    await btn('Favourites').click()
    await page.locator('.toast').waitFor({state:'hidden'})
    await page.screenshot({path:out+'/favourites-'+theme+'.png',animations:'disabled'})
    await page.getByRole('button',{name:'Collapse navigation',exact:true}).click()
    for(const name of [poster.name,book.title])assert.ok(await btn(name,nav).locator('.favourite-cover').isVisible())
    await page.getByRole('button',{name:'Expand navigation',exact:true}).click()
    await page.setViewportSize({width:390,height:844})
    await page.locator('.ss-header [aria-controls=studio-navigation]').click()
    await nav.waitFor()
    for(const name of [poster.name,book.title]){
      const shortcut=btn(name,nav)
      await shortcut.locator('.favourite-cover img[data-rendered]').waitFor()
      const target=await shortcut.evaluate(el=>({height:el.getBoundingClientRect().height,min:getComputedStyle(el).minHeight,root:el.closest('.s-shell')?.className}))
      assert.ok(target.height>=44,'Mobile favourite touch target: '+JSON.stringify(target))
    }
    await page.screenshot({path:out+'/favourites-mobile-'+theme+'.png',animations:'disabled'})
    await btn(poster.name,nav).click()
    await page.locator('.pe-board canvas').first().waitFor()
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
