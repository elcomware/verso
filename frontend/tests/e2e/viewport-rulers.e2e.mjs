import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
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
  await zoom('100')
  await edges()
  await page.locator('.pe-stage').evaluate(el=>el.scrollTo(92,153))
  await page.waitForFunction(()=>document.querySelector('.pe-stage').scrollTop>0)
  await edges()
  await shot('detail')
  await page.setViewportSize({width:1280,height:720})
  await edges()
  await zoom('fit')
  await edges()
  assert.deepEqual(errors,[])
  console.log('Keyboard outline split, detail, paste, ruler placement on fit, zoom, scroll and resize passed')
} finally { await browser.close() }
