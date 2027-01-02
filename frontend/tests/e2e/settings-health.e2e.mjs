import { reviewDesktop } from '../helpers/review-viewport.mjs'
// Browser and media capabilities are real. No capture, notification request,
// installation, external connection or account change is permitted here.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir,readFile} from 'node:fs/promises'
import {seedDesign} from '../helpers/bundled-design.mjs'
const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/settings-health'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const errors=[]
async function check(theme){
  const page=await browser.newPage({serviceWorkers:'block',...reviewDesktop,colorScheme:theme})
  page.setDefaultTimeout(10000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>new URL(route.request().url()).origin===url?route.continue():route.abort())
  const projection=await seedDesign(page,url,theme==='light'?'field':'clay')
  const endpoint=url+'/api/projects/'+projection.id
  const saved=async()=>(await page.request.get(endpoint)).json()
  const project=await saved()
  const source={...project,name:'Private title · '+theme}
  assert.ok((await page.request.put(endpoint,{data:source})).ok())
  const original=await saved()
  await page.goto(url+'/#settings')
  const nav=page.locator('.ws-sections')
  const dialog=page.getByRole('dialog')
  const button=(label,root=page)=>root.getByRole('button',{name:label,exact:true})
  const tab=label=>button(label,nav).click()
  const shot=async id=>{
    await page.evaluate(()=>document.fonts.ready)
    await page.screenshot({path:out+'/'+id+'-'+theme+'.png',animations:'disabled'})
    console.log(theme,id)
  }
  await tab('Permissions')
  const permissions=page.locator('.ds-permissions')
  await page.waitForFunction(()=>document.querySelectorAll('[data-permission]').length===3&&
    [...document.querySelectorAll('[data-permission]')].every(el=>el.textContent!=='…'))
  await shot('settings-access')
  await button('How to manage access',permissions).click()
  await dialog.getByText(/Open site settings/).waitFor()
  await button('Done',dialog).click()
  await button('Refresh',permissions).click()
  await button('Manage storage',permissions).click()
  await page.locator('.ds-settings').getByRole('heading',{name:'Storage',exact:true}).waitFor()
  await tab('Diagnostics and recovery')
  const pane=page.locator('.ds-diagnostics')
  await button('Run checks',pane).click()
  await button('Rescan library',pane).click()
  await button('Preview report',pane).click()
  const text=await dialog.locator('pre').innerText()
  const report=JSON.parse(text)
  assert.ok(report.drawing)
  assert.equal(report.library,'readable')
  assert.ok(report.revisions>=1)
  assert.ok(!text.includes(original.name)&&!text.includes(original.id))
  await button('Done',dialog).click()
  await shot('settings-diagnostics')
  await button('Review copies',pane).click()
  const history=page.locator('.device-history')
  await button('Version 1',history).click()
  await history.locator('figure canvas[data-rendered]').waitFor()
  await history.locator('figure').getByText(project.name,{exact:true}).waitFor()
  await button('Back to diagnostics',history).click()
  assert.deepEqual(await saved(),original)
  await button('Check updates',pane).click()
  await dialog.locator('.ds-updates').waitFor()
  await dialog.getByText('Not checked',{exact:true}).waitFor()
  const actualVersion=JSON.parse(await readFile(new URL('../../package.json',import.meta.url),'utf8')).version
  await dialog.getByText('App version · '+actualVersion,{exact:true}).waitFor()
  await dialog.locator('.ds-update-brand img[src="/verso.svg"]').waitFor()
  assert.equal(await dialog.locator('.ds-update-brand img').evaluate(image=>image.complete&&image.naturalWidth>0),true)
  await dialog.getByText('This is the web build.',{exact:false}).waitFor()
  await shot('checkupdate')
  await button('Third-party notices',dialog).click()
  const notices=dialog.locator('.ds-notices pre')
  await notices.waitFor()
  const disclosure=await notices.innerText()
  assert.match(disclosure,/BROWSER PACKAGES \([1-9][0-9]*\)/)
  assert.match(disclosure,/react@19\./)
  assert.match(disclosure,/SIL OPEN FONT LICENSE/i)
  assert.ok(!disclosure.includes('/workspace/scratch/')&&!disclosure.includes('node_modules/react/'))
  await shot('third-party-notices')
  await button('Back',dialog).click()
  await dialog.locator('.ds-updates').waitFor()
  await button('Check for updates',dialog).click()
  await dialog.getByRole('status').waitFor()
  await dialog.getByText(/No release source is configured/).waitFor()
  await dialog.getByText('Not configured',{exact:true}).waitFor()
  await page.route('**/api/updates',r=>r.fulfill({json:{configured:true,signed:true,version:'999999.0.0'}}),{times:1})
  await button('Check for updates',dialog).click()
  await dialog.getByText(/999999.0.0/).waitFor()
  await dialog.getByText(/A newer version is available/).waitFor()
  await dialog.getByText('Signature verified',{exact:true}).waitFor()
  await page.route('**/api/updates',r=>r.fulfill({json:{configured:true,version:'999999.0.0'}}),{times:1})
  await button('Check for updates',dialog).click()
  await dialog.getByText(/Could not verify the release source/).waitFor()
  await page.route('**/api/updates',r=>r.fulfill({json:{configured:true,signed:true,version:'oops'}}),{times:1})
  await button('Check for updates',dialog).click()
  await dialog.getByText(/Could not verify the release source/).waitFor()
  await page.keyboard.press('Escape')
  const graphics=dialog.locator('.ds-graphics')
  const openGraphics=async()=>{
    await button('Check 3D preview',pane).click()
    await dialog.locator('.ds-graphics:is([data-result=ready],[data-result=slow])').waitFor()
    await graphics.getByText(/512 × 288/).waitFor()
    await graphics.getByLabel('Lightweight preview').check()
  }
  await openGraphics()
  for(const [width,height] of [[1480,960],[390,844],[320,640]]){
    await page.setViewportSize({width,height})
    const row=graphics.getByLabel('Lightweight preview').locator('..')
    await row.scrollIntoViewIfNeeded()
    const actual=await row.evaluate(label=>{
      const input=label.querySelector('input')
      const text=[...label.childNodes].find(node=>node.nodeType===Node.TEXT_NODE&&node.textContent.trim())
      const range=document.createRange()
      range.selectNode(text)
      const radio=input.getBoundingClientRect(), word=range.getBoundingClientRect()
      const probe=document.createElement('i');probe.style.color='var(--sv-accent)';label.append(probe)
      const accent=getComputedStyle(probe).color
      probe.remove()
      return {
        accent,radioAccent:getComputedStyle(input).accentColor,
        aligned:word.left>=radio.right&&Math.abs((word.top+word.bottom-radio.top-radio.bottom)/2)<=3,
        fits:label.scrollWidth<=label.clientWidth+1
      }
    })
    assert.equal(actual.radioAccent,actual.accent,theme+' semantic graphics radio')
    assert.ok(actual.aligned&&actual.fits,theme+' '+width+' graphics radio and label stay on one line')
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  }
  await page.setViewportSize({width:1480,height:960})
  await dialog.evaluate(el=>{el.scrollTop=0})
  await shot('graphics')
  await button('Cancel',graphics).click()
  assert.deepEqual(await saved(),original)
  await openGraphics()
  await button('Open 3D studio',graphics).click()
  await page.locator('.vm-modes [data-mode="3d"][aria-pressed=true]').waitFor({timeout:18000})
  await page.locator('.pv-device:not([data-state="checking"])').waitFor()
  await shot('graphics-studio')
  assert.deepEqual(await saved(),original)
  await page.close()
}
try{
  for(const theme of ['light','dark'])await check(theme)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
