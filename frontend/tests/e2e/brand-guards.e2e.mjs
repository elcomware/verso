// EW-081. Personal template, approved colours and simulated phone input.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {createProject, makePage} from '../../src/features/projects/model.ts'
import {stack} from '../../src/features/layers/layers.ts'
import {neutral, withBrand} from '../../src/features/brand/brand.ts'
import {saveLocal} from '../helpers/save-local.mjs'
import {mkdir} from 'node:fs/promises'

const base = 'http://127.0.0.1:'+(process.env.STUDIO_PORT || '7891')
const output=process.env.STUDIO_RESULTS || 'test-results/brand-guards'
await mkdir(output,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:360,height:806},isMobile:true,hasTouch:true,deviceScaleFactor:2})
page.setDefaultTimeout(12000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const tap=name=>page.getByRole('button',{name,exact:true}).first().tap()
const api=async(id='')=>(await page.request.get(base+'/api/projects'+(id?'/'+id:''))).json()
const board=page.locator('.pe-board')
const getNew=async(...known)=>{
  await board.waitFor()
  await saveLocal(page,false)
  const next=(await api()).find(row=>!known.includes(row.id))
  assert.ok(next)
  return api(next.id)
}
try {
  await page.goto(base+'/#projects')
  const logo=await page.evaluate(()=>{
    const c=document.createElement('canvas')
    c.width=120;c.height=60
    const ctx=c.getContext('2d')
    ctx.fillStyle='#807523'
    ctx.fillRect(10,10,100,40)
    return c.toDataURL()
  })
  const brand={...neutral,name:'Field lab',paper:'#F7F2E2',ink:'#192A31',logo}
  const master=createProject(brand)
  master.name='Field day'
  const first=master.pages[0]
  first.en.title='Field notes'
  first.layers=stack(first).map(l=>l.kind==='brand'?{...l,locked:true}:l)
  master.pages.push(makePage(1))
  assert.equal(withBrand(first,neutral),first)
  await page.locator('.ss-projects input[accept*=".json"]').setInputFiles({
    name:'master.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(master))
  })
  const original=await getNew()
  await page.goto(base+'/#templates')
  await page.getByLabel('Template collection').selectOption({label:'My templates'})
  await page.locator('.sh-open').filter({hasText:master.name}).first().tap()
  const modal=page.getByRole('dialog',{name:master.name})
  await modal.getByLabel('Choose size').selectOption('story')
  assert.equal(await modal.locator('.sh-copy-lock input').isChecked(),false)
  await modal.getByRole('button',{name:'Use template'}).tap()
  await board.waitFor()
  await tap('Edit on canvas')
  const editor=page.locator('.direct-copy')
  await editor.waitFor()
  assert.equal(await editor.textContent(),'Field notes')
  await page.keyboard.insertText('Meet the team')
  await page.keyboard.press('Control+Enter')
  await editor.waitFor({state:'detached'})
  await tap('Backgrounds')
  await page.getByLabel('Page colour hex').fill(brand.paper)
  await tap('Apply page colour')
  await tap('Close tools')
  const copy=await getNew(original.id)
  assert.equal(copy.format,'story')
  const protectedPage=copy.pages[0]
  assert.equal(protectedPage.en.title,'Meet the team')
  assert.equal(protectedPage.fill.toUpperCase(),brand.paper)
  assert.deepEqual(protectedPage.brand,brand)
  assert.deepEqual(protectedPage.layers.find(l=>l.kind==='brand'),first.layers[0])
  await page.goto(base+'/#brand')
  await tap('Apply to design')
  await tap('Choose pages in Current · '+copy.name)
  const picker=page.getByRole('dialog',{name:'Choose pages'})
  assert.ok(await picker.getByRole('button',{name:'Page 1 · protected'}).isDisabled())
  await tap('Select all')
  assert.equal(await picker.locator('button[aria-pressed=true]').count(),1)
  await tap('Apply to 1 page')
  const changed=await getNew(original.id,copy.id)
  assert.deepEqual(changed.pages[0],protectedPage)
  assert.notDeepEqual(changed.pages[1],copy.pages[1])
  assert.deepEqual(await api(original.id),original)
  assert.deepEqual(await api(copy.id),copy)
  assert.deepEqual(errors,[])
  console.log('360px story copy, headline and background, protected logo, selective kit and intact originals passed.')
} catch(error) {
  await page.screenshot({path:output+'/failure.png'})
  throw error
} finally {await browser.close()}
