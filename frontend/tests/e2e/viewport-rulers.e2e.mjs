import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import {saveLocal} from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/viewport-rulers'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1440,height:900}})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(5000)
const click=name=>page.getByRole('button',{name,exact:true}).click()
const field=name=>page.getByLabel(name,{exact:true})
const focus=name=>page.waitForFunction(n=>document.activeElement?.getAttribute('aria-label')===n,name)
const shot=name=>page.screenshot({path:out+'/'+name+'.png',animations:'disabled',caret:'hide'})
async function edges(){
  const offsets=await page.evaluate(async()=>{
    await document.fonts.ready
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(done))))
    const box=sel=>document.querySelector(sel).getBoundingClientRect()
    const wall=box('.pe-stage'), ruler=box('.sv-rulers'), paper=box('.pe-board')
    return [ruler.left-wall.left,ruler.top-wall.top,
      box('.sv-measure-x .sv-scale').left-paper.left,box('.sv-measure-y .sv-scale').top-paper.top]
  })
  assert.ok(offsets.every(n=>Math.abs(n)<2),JSON.stringify(offsets))
}
const menu=page.locator('.ss-view-menu')
async function zoom(value) {
  const select=page.locator('select[aria-label="Canvas zoom"]:visible')
  if(!await select.isVisible()) await click('Canvas view')
  await select.selectOption(value)
  if(await menu.isVisible()) await page.keyboard.press('Escape')
}
try {
  await page.goto(base+'/#create')
  await click('Blank post')
  await page.getByRole('textbox',{name:'Headline',exact:true}).fill('A day on the coast')
  await page.locator('.sv-ribbon').getByRole('button',{name:'New page',exact:true}).click()
  await page.getByRole('textbox',{name:'Headline',exact:true}).fill('MorningEvening')
  await click('Build from text')
  await field('Line 1').evaluate(el=>{el.focus();el.setSelectionRange(7,7)})
  await page.keyboard.press('Enter')
  await focus('Line 2')
  assert.equal(await field('Line 2').inputValue(),'Evening')
  await page.keyboard.press('Shift+Enter')
  await focus('Detail 2')
  await page.keyboard.insertText('Return with the tide')
  await field('Line 1').selectText()
  await field('Line 1').evaluate(el=>{
    const data=new DataTransfer()
    data.setData('text/plain','First light | Follow the shoreline\nAfternoon | Explore the old port')
    el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
  })
  await focus('Line 2')
  assert.equal(await field('Line 2').inputValue(),'Afternoon')
  assert.equal(await field('Detail 3').inputValue(),'Return with the tide')
  await shot('outline')
  await click('Open in editor')
  await page.locator('.pe-board canvas').first().waitFor()
  await click('Canvas view')
  // A new carousel now opens with rulers. Verify both transitions
  // before measuring the visible ruler against the moving artboard.
  const rulers=menu.getByTitle('Rulers',{exact:true})
  assert.equal(await rulers.getAttribute('aria-pressed'),'true')
  await rulers.click()
  await page.locator('.sv-rulers').waitFor({state:'hidden'})
  await rulers.click()
  await page.locator('.sv-rulers').waitFor()
  await page.keyboard.press('Escape')
  await menu.waitFor({state:'hidden'})
  await edges()
  await shot('fit')
  // Exact real ruler measurements, not a decorative repeating background.
  // px, percentage and print units follow the actual measured board.
  const tune=async (unit,major,ppi)=>{
    await click('Canvas view')
    await menu.getByText('Ruler settings',{exact:true}).click()
    assert.equal(await menu.getByTitle('Grid',{exact:true}).count(),0,'Ruler settings must be a dedicated uncluttered subpanel')
    assert.ok(await menu.getByRole('button',{name:'Back to view',exact:true}).isVisible())
    await field('Ruler units').selectOption(unit)
    if(ppi!==undefined){await field('Ruler pixels per inch').fill(String(ppi));await field('Ruler pixels per inch').press('Tab')}
    await field('Major division').selectOption(String(major))
    await page.keyboard.press('Escape')
    await menu.waitFor({state:'hidden'})
  }
  const measure=async(unit,major,ppi=96)=>{
    await edges()
    const actual=await page.evaluate(()=>{
      const paper=document.querySelector('.pe-board').getBoundingClientRect()
      const canvas=document.querySelector('.pe-board canvas')
      return ['x','y'].map((axis,i)=>{
        const strip=document.querySelector('.sv-measure-'+axis+' .sv-scale'),r=strip.getBoundingClientRect()
        return {unit:strip.dataset.unit,major:Number(strip.dataset.major),
          paperSize:i?paper.height:paper.width,docSize:i?canvas.height:canvas.width,
          tickSize:getComputedStyle(strip).backgroundSize, size:i?r.height:r.width,step:parseFloat(getComputedStyle(strip).getPropertyValue('--ruler-major')),
          labels:[...strip.querySelectorAll('[data-ruler-label]')].map(el=>{
            const box=el.getBoundingClientRect()
            return {value:Number(el.dataset.rulerLabel),offset:i?box.top-r.top:box.left-r.left}
          })}
      })
    })
    for(const a of actual){
      assert.equal(a.unit,unit);assert.equal(a.major,major)
      assert.ok(a.tickSize.split(',')[0].includes('6px'),'Major marks must not cross the full label strip')
      assert.ok(Math.abs(a.size-a.paperSize)<1.5,JSON.stringify(a))
      const docPerUnit=unit==='percent'?a.docSize/100:unit==='cm'?ppi/2.54:1
      assert.ok(Math.abs(a.step-major*docPerUnit*a.paperSize/a.docSize)<.8,JSON.stringify(a))
      assert.ok(a.labels.length>1,'Ruler must actually display multiple accurate labels')
      for(const tick of a.labels)assert.ok(Math.abs(tick.offset-tick.value*docPerUnit*a.paperSize/a.docSize)<1.5,JSON.stringify(tick))
    }
  }
  await tune('px',200)
  await measure('px',200)
  await tune('percent',10)
  await measure('percent',10)
  await tune('cm',1,100)
  await measure('cm',1,100)
  await shot('centimetres')
  await zoom('100')
  await measure('cm',1,100)
  await page.locator('.pe-stage').evaluate(el=>el.scrollTo(92,153))
  await page.waitForFunction(()=>document.querySelector('.pe-stage').scrollTop>0)
  await measure('cm',1,100)
  await shot('detail')
  await page.setViewportSize({width:1280,height:720})
  await edges()
  await zoom('fit')
  await measure('cm',1,100)
  await click('Ruler settings')
  assert.equal(await field('Ruler units').inputValue(),'cm')
  assert.equal(await field('Major division').inputValue(),'1')
  assert.equal(await field('Ruler pixels per inch').inputValue(),'100')
  await shot('ruler-settings')
  await click('Change canvas size')
  await page.getByRole('button',{name:'Custom size',exact:true}).click()
  await field('Width (px)').fill('900')
  await field('Height (px)').fill('1600')
  await page.locator('.platform-settings footer button').last().click()
  await page.locator('.pe-board canvas[width="900"][height="1600"]').first().waitFor()
  await measure('cm',1,100)
  await saveLocal(page,false)
  await page.reload()
  await page.locator('.pe-board canvas[width="900"][height="1600"]').first().waitFor()
  await measure('cm',1,100)
  await page.emulateMedia({colorScheme:'dark'})
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark')
  await measure('cm',1,100)
  await shot('ruler-resize-dark')
  assert.deepEqual(errors,[])
  console.log('Keyboard outline split, detail, paste, ruler placement on fit, zoom, scroll and resize passed')
} finally { await browser.close() }
