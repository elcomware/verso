// Fit the real authored facing sheets rather than repainting a proof image.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { importBookFixture } from '../helpers/document-folds.mjs'
import { mkdir } from 'node:fs/promises'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const btn=(root,name)=>root.getByRole('button',{name,exact:true})
const shot=async(page,name)=>page.screenshot({path:out+'/'+name+'.png',animations:'disabled'})
try{
 for(const theme of ['light','dark']){
  const page=await browser.newPage({colorScheme:theme,viewport:{width:1480,height:740},serviceWorkers:'block'})
  page.setDefaultTimeout(8000)
  const issues=[];page.on('pageerror',e=>issues.push(e.message))
  await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
  await page.goto(base+'/#books')
  await importBookFixture(page,'School code')
  const board=page.locator('dialog.studio-articles')
  const story=board.locator('.ar-story')
  const pages=story.locator('.wr-sheet')
  const heading=board.getByLabel('Heading 1',{exact:true})
  const initialTitle=await heading.innerText()
  await btn(board,'Preview').click()
  const frame=board.locator('.bk-preview iframe')
  await frame.waitFor()
  const originalOutput=await frame.getAttribute('srcdoc')
  assert.ok(originalOutput?.includes(initialTitle))
  await btn(board,'Write').click()
  await btn(board,'Spread').click()
  const fit=btn(board,'Fit whole spread')
  // Active page 1 and 2 must be actual editable sheets and retain their
  // authored folios, dimensions, and ink across viewport-only scaling.
  const geometry=()=>pages.evaluateAll(rows=>rows.map(el=>({
    folio:el.dataset.page,width:el.offsetWidth,height:el.offsetHeight,
    font:getComputedStyle(el.querySelector('.ab-field')??el).fontSize,
    ink:getComputedStyle(el).color,paper:getComputedStyle(el).backgroundColor
  })))
  const fitPair=async(index)=>{
    await page.waitForFunction(index=>{
      const story=document.querySelector('.studio-articles .ar-story')
      const rows=[...story.querySelectorAll('.wr-sheet')]
      const r=story.getBoundingClientRect(),a=rows[index]?.getBoundingClientRect(),b=rows[index+1]?.getBoundingClientRect()
      const scale=new DOMMatrixReadOnly(getComputedStyle(story.querySelector('.ab-editor')).transform).a
      return story.dataset.fit==='true'&&scale>0&&scale<=1&&a&&b&&Math.abs(a.y-b.y)<1&&
        b.left>=a.right-1&&Math.min(a.top,b.top)>=r.top-1&&Math.max(a.bottom,b.bottom)<=r.bottom+1&&
        Math.min(a.left,b.left)>=r.left-1&&Math.max(a.right,b.right)<=r.right+1
    },index)
  }
  await heading.focus()
  await heading.press('Control+End')
  await heading.press('ArrowLeft')
  const caret=()=>heading.evaluate(el=>{
    const sel=window.getSelection()
    if(!sel?.focusNode||!el.contains(sel.focusNode))return -1
    const r=document.createRange();r.selectNodeContents(el);r.setEnd(sel.focusNode,sel.focusOffset)
    return r.toString().length
  })
  const offset=await caret()
  const before=await geometry()
  assert.ok(before.length>=4)
  await fit.click()
  await fitPair(0)
  assert.equal(await fit.getAttribute('aria-pressed'),'true')
  assert.ok(await story.locator('.ab-editor').evaluate(el=>new DOMMatrixReadOnly(getComputedStyle(el).transform).a<1))
  assert.deepEqual(await geometry(),before,'Fit never reformats or repaginates the actual sheets')
  console.log(theme,'First actual spread',await story.locator('.ab-editor').evaluate(el=>new DOMMatrixReadOnly(getComputedStyle(el).transform).a),before.map(g=>[g.folio,g.width,g.height]))
  assert.equal(await heading.innerText(),initialTitle)
  assert.equal(await caret(),offset,'Fit preserves the logical editing selection')
  await shot(page,'spread-fit-'+theme)
  // A later actual sheet on another spread must become the fitted target.
  const later=pages.nth(2).locator('.ab-field[contenteditable]').first()
  await later.focus()
  await fitPair(2)
  assert.deepEqual((await geometry()).map(g=>g.folio),before.map(g=>g.folio))
  await page.setViewportSize({width:1480,height:820})
  await fitPair(2)
  await heading.focus()
  await fitPair(0)
  assert.ok(await heading.evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}),'The real transformed text remains pointer-hit-testable')
  await heading.click()
  await heading.fill(initialTitle+' — review')
  await fitPair(0)
  await btn(board,'Undo body edit').click()
  assert.equal(await heading.innerText(),initialTitle)
  await fitPair(0)
  // Narrow spread is readable ordinary single sheets, not two tiny pages.
  await page.setViewportSize({width:390,height:844})
  await page.waitForFunction(()=>document.querySelector('.studio-articles .ar-story')?.dataset.fit!=='true')
  assert.equal(await fit.isDisabled(),true)
  assert.equal(await story.locator('.ab-editor').evaluate(el=>getComputedStyle(el).transform),'none')
  const mobile=await pages.first().boundingBox()
  assert.ok(mobile.x>=0&&mobile.width<=390&&mobile.x+mobile.width<=391)
  await page.setViewportSize({width:1480,height:740})
  await fitPair(0)
  await fit.click()
  assert.equal(await fit.getAttribute('aria-pressed'),'false')
  assert.equal(await story.locator('.ab-editor').evaluate(el=>getComputedStyle(el).transform),'none')
  await btn(board,'Preview').click()
  await frame.waitFor()
  assert.equal(await frame.getAttribute('srcdoc'),originalOutput,'The generated offline book is unchanged')
  assert.deepEqual(issues,[])
  console.log(theme,'Exact output, active spread, 390px fallback and authored Undo passed.')
  await page.close()
 }
}finally{await browser.close()}
