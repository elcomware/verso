// Exercise the actual side rail, splitters and compact drawers on loopback.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { blankPage, createProject } from '../../src/features/projects/model.ts'

const origin='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/page-search'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const desktop={width:1580,height:880}
const page=await browser.newPage({viewport:desktop,hasTouch:true,serviceWorkers:'block'})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(8500)
const outline=page.locator('.ss-pages:visible')
const bar=outline.locator('.ss-outline-bar')
const query=bar.getByRole('searchbox')
const kind=bar.getByRole('combobox')
const list=outline.locator('.ss-page-list')
const toggle=bar.locator('button[aria-expanded]')
const grip=page.locator('.ss-grip-outline')
async function settle() {
  await page.evaluate(async()=>{
    await document.fonts.ready
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  })
}
async function check(label) {
  await bar.waitFor()
  await settle()
  await outline.screenshot({path:out+'/'+label+'.png',animations:'disabled',caret:'hide'})
  const bad=await bar.evaluate(row=>{
    const errors=[]
    const r=row.getBoundingClientRect()
    if(r.height!==(innerWidth>1100?38:42)) errors.push('unexpected height '+r.height)
    if(row.scrollWidth>row.clientWidth+1) errors.push('overflow')
    // Verify effective styles in both themes. Video and dark mode have
    // separate placeholder rules which must never overlap the magnifier.
    const field=row.querySelector('input')
    const magnifier=row.querySelector('.ss-page-find>svg').getBoundingClientRect()
    if(magnifier.width && parseFloat(getComputedStyle(field).paddingLeft)<magnifier.width+6 &&
        (!field.matches(':placeholder-shown') || Number(getComputedStyle(field,'::placeholder').opacity)>0))
      errors.push('search icon obscures text')
    let end=r.left
    for(const node of row.querySelectorAll('button,input,select')) {
      const b=node.getBoundingClientRect()
      const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
      if(b.width<23||b.height<24||b.left<end-1||b.right>r.right+1||b.y<r.y-1||b.bottom>r.bottom+1||
          !node.contains(hit)||!node.getAttribute('aria-label')&&!node.textContent.trim()) {
        errors.push([node.outerHTML.slice(0,85),b.width,b.height,b.x,b.y,hit?.tagName])
      }
      end=b.right
    }
    return errors
  })
  assert.deepEqual(bad,[],label)
}
try {
  const project=createProject()
  project.pages=['Ouverture','Été','Clôture'].map(title=>{
    const p=blankPage()
    p.en.title=title
    p.fr.title=title
    return p
  })
  assert.ok((await page.request.put(origin+'/api/projects/'+project.id,{data:project})).ok())
  await page.goto(origin+'/#canvas')
  const stage=mode=>page.locator('.sv-stage:visible [data-stage="'+mode+'"]').click()
  for(const lang of ['en','fr']) {
    if(lang==='fr') {
      await stage('write')
      await page.locator('.sv-writing-meta select').selectOption('fr')
      await page.emulateMedia({colorScheme:'dark'})
    }
    for(const mode of ['design','video']) {
      const name=lang+'-'+mode
      const film=mode==='video'
      await page.setViewportSize(desktop)
      await settle()
      if(!await page.locator('.sv-stage:visible [data-stage="'+mode+'"][aria-current=step]').count()) await stage(mode)
      await bar.waitFor()
      assert.equal(await toggle.locator('small').innerText(),'3')
      assert.match(await query.getAttribute('aria-label'),lang==='fr'?/Rechercher/:/Search/)
      for(const [key,expected] of [['Enter',270],['End',400],['Home',232]]) {
        await grip.press(key)
        assert.equal(await grip.getAttribute('aria-valuenow'),String(expected))
        await check(name+'-'+expected)
      }
      if(mode==='design' && lang==='en') {
        const actions=bar.locator('button:not([aria-expanded])')
        await actions.last().click()
        assert.match(await list.locator('button').first().innerText(),/Été/)
        await actions.first().click()
        assert.match(await list.locator('button').first().innerText(),/Ouverture/)
      }
      await query.fill('ete')
      assert.equal(await list.getByRole('button').count(),1)
      assert.match(await list.innerText(),/Été/)
      await kind.selectOption('art')
      assert.equal(await list.getByRole('button').count(),1)
      await check(name+'-filtered')
      await toggle.click()
      assert.equal(await list.count(),0)
      await toggle.click()
      assert.equal(await query.inputValue(),'ete')
      assert.equal(await kind.inputValue(),'art')
      await kind.selectOption('video')
      await list.getByRole('button').click()
      assert.equal(await query.inputValue(),'')
      assert.equal(await kind.inputValue(),'')
      assert.equal(await list.getByRole('button').count(),3)
      await page.setViewportSize({width:320,height:730})
      await settle()
      if(!await bar.isVisible()) await page.getByTitle(film?'Browse project media':'Layers',{exact:true}).first().click()
      await check(name+'-phone')
      await page.setViewportSize(desktop)
      await settle()
    }
  }
  assert.deepEqual(errors,[])
  console.log('Design and Video page search, filters, splitters and compact drawers passed in English and French.')
} catch (err) {
  await page.screenshot({path:out+'/failure.png'})
  throw err
} finally {
  await browser.close()
}
