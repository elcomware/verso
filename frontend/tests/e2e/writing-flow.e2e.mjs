import {projectInput} from '../helpers/native.mjs'
// Keyboard writing, one-operation paste and large document navigation.
// Uses a disposable local database and no external services.
import { importDocument } from '../helpers/writing-gallery.mjs'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { articleFile, newArticle } from '../../src/features/articles/articlePlan.ts'
import { defaultLayout } from '../../src/features/articles/bookDesign.ts'
import { makeBlock } from '../../src/features/articles/articleText.ts'

const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/writing-flow'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true})
page.setDefaultTimeout(12000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
await page.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort())
const dialog=page.locator('dialog.studio-articles')
const button=(name,scope=dialog)=>scope.getByRole('button',{name,exact:true})
const field=name=>dialog.getByLabel(name,{exact:true})
const blocks=dialog.locator('.ab-block')
const shot=async name=>{
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
  await page.screenshot({path:out+'/'+name+'.png',animations:'disabled',caret:'hide'})
}
const paste=(box,text)=>box.evaluate((el,text)=>{
  const data=new DataTransfer()
  data.setData('text/plain',text)
  data.setData('text/html','<b>Ignore formatting and foreign HTML.</b>')
  el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}))
},text)
const active=box=>box.and(page.locator(':focus')).waitFor()
try {
  await page.goto(url+'/#articles')
  await button('New article',page).click()
  await field('Headline').fill('The quiet city')
  await field('Headline').press('Enter')
  await active(field('Excerpt'))
  await page.keyboard.insertText('A notebook on the neighbourhoods along the coast')
  await page.keyboard.press('Enter')
  const first=field('Paragraph 1')
  await active(first)
  await page.keyboard.type('A new day')
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  const second=field('Paragraph 2')
  await active(second)
  assert.equal(await second.textContent(),' new day')
  await page.keyboard.press('Backspace')
  await active(first)
  assert.equal(await first.textContent(),'A new day')
  await page.keyboard.press('Control+a')
  await paste(first,'## At the port\n\nWe gathered where the fishing boats meet the old quay.\n### Morning\n- The first nets\n- The catch\n> The boats bring the town to life.')
  assert.equal(await blocks.count(),5)
  assert.equal(await field('Heading 1').textContent(),'At the port')
  assert.equal(await field('Bulleted list 4').textContent(),'The first nets\nThe catch')
  await page.keyboard.press('Control+z')
  assert.equal(await blocks.count(),1)
  assert.equal(await first.textContent(),'A new day')
  await page.keyboard.press('Control+y')
  assert.equal(await blocks.count(),5)
  await field('Quote 5').press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.press('/')
  const insert=dialog.getByRole('combobox',{name:'Insert block',exact:true})
  await insert.fill('call')
  await shot('inline')
  await insert.press('Enter')
  await active(field('Callout 6'))
  await page.keyboard.insertText('At six, the first boats set out.')
  await page.keyboard.press('Control+Enter')
  await active(field('Paragraph 8'))
  await page.keyboard.insertText('A longer walk')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.insertText('The road follows the river.')
  assert.equal(await field('Paragraph 8').textContent(),'A longer walk\nThe road follows the river.')
  assert.equal(await dialog.locator('.wr-page-list .wr-page-link').count(),2)
  await button('Previous page').click()
  await active(field('Heading 1'))
  await shot('article')
  await button('Save draft').click()
  await dialog.getByText(/Draft saved/).waitFor()
  await button('Close articles').click()
  await importDocument(page, 'book')
  const draft=newArticle('UTC','en','book')
  draft.title='Notes from the coast'
  draft.layout=defaultLayout
  draft.blocks=[]
  for(let i=1;i<=200;i++){
    if(i>1)draft.blocks.push(makeBlock('pagebreak'))
    const part=i===1?'front':i===200?'back':'body'
    draft.blocks.push({...makeBlock('h2'),text:'Place '+i,print:{part}},
      {...makeBlock('h3'),text:'Walk '+i},
      {...makeBlock('paragraph'),text:'On foot, a traveller notices every turn in the road.'})
  }
  await field('Book file').setInputFiles(projectInput(JSON.parse(articleFile(draft))))
  const pages=dialog.locator('.wr-page-list')
  await pages.waitFor()
  assert.equal(await pages.locator('.wr-page-link').count(),200)
  assert.equal(await pages.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight>el.clientHeight),true)
  // Move a middle sheet across the whole main text, with both boundaries intact.
  await button('Page options 75').click()
  const options=dialog.locator('.wr-actions')
  const position=options.getByRole('combobox',{name:'Page position'})
  assert.equal(await position.locator('option').count(),198)
  await position.selectOption('198')
  await button('Apply',options).click()
  await button('Page 198 · Place 76').waitFor()
  assert.equal(await field('Heading 793').textContent(),'Place 76')
  await button('Page i · Place 1').waitFor()
  await button('Page 199 · Place 200').waitFor()
  await button('Undo body edit').click()
  await button('Page 75 · Place 76').waitFor()
  await button('Page 199 · Place 200').click()
  await active(field('Heading 797'))
  const tree=dialog.locator('.wr-index nav')
  await tree.getByText('Walk 200',{exact:true}).waitFor()
  await button('Collapse Back matter').click()
  assert.equal(await pages.locator('.wr-page-link').count(),199)
  assert.equal(await tree.getByText('Walk 200',{exact:true}).count(),1)
  await button('Expand Back matter').click()
  await tree.getByText('Walk 200',{exact:true}).click()
  await active(field('Subheading 798'))
  await page.keyboard.press('End')
  await page.keyboard.insertText(' at sunset')
  assert.equal(await field('Subheading 798').textContent(),'Walk 200 at sunset')
  // An imported 200-page book should not rebuild the focused plain text
  // node or detach its caret on each key. Exercise the real keyboard path.
  const last=field('Paragraph 799')
  await last.press('End')
  const raw=await last.textContent()
  await last.evaluate(el=>{
    const first=el.firstChild
    const samples=[]
    let done
    const start=()=>{
      const t=performance.now()
      done=new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
        samples.push(performance.now()-t)
        resolve()
      })))
    }
    el.addEventListener('beforeinput',start)
    window.nextFrame=()=>done
    window.finishTyping=()=>{
      el.removeEventListener('beforeinput',start)
      delete window.nextFrame
      delete window.finishTyping
      return {retained:first===el.firstChild,caret:getSelection().anchorOffset,samples}
    }
  })
  const addition=' A gentle walk along the quay, past the fishing nets and vendors, ends at the old wooden footbridge.'
  for(const char of addition){
    await page.keyboard.insertText(char)
    await page.evaluate(()=>window.nextFrame())
  }
  const result=await page.evaluate(()=>window.finishTyping())
  assert.equal(result.samples.length,100)
  assert.equal(result.retained,true)
  assert.equal(result.caret,raw.length+addition.length)
  assert.equal(await last.textContent(),raw+addition)
  console.log('Book typing p95, 100 inputs, 200 pages, two frames',result.samples.sort((a,b)=>a-b)[94].toFixed(1),'ms')
  const cdp=await page.context().newCDPSession(page)
  await cdp.send('Input.imeSetComposition',{text:'e',selectionStart:1,selectionEnd:1})
  await cdp.send('Input.insertText',{text:'é'})
  assert.equal(await last.textContent(),raw+addition+'é')
  // An untouched memoised row must dispatch to the latest document after a
  // change elsewhere. Check undo, redo and server persistence on that row.
  await field('Heading 797').press('End')
  await page.keyboard.insertText(' revisited')
  await page.keyboard.press('Control+z')
  assert.equal(await field('Heading 797').textContent(),'Place 200')
  assert.equal(await last.textContent(),raw+addition+'é')
  await page.keyboard.press('Control+y')
  assert.equal(await field('Heading 797').textContent(),'Place 200 revisited')
  await button('Page 199 · Place 200 revisited').waitFor()
  const saved=page.waitForResponse(r=>r.url().includes('/api/articles/')&&r.request().method()==='PUT')
  await button('Save draft').click()
  const stored=await (await saved).json()
  assert.equal(stored.blocks[798].text,raw+addition+'é')
  assert.equal(stored.blocks[797].text,'Walk 200 at sunset')
  assert.equal(stored.blocks[796].text,'Place 200 revisited')
  await dialog.getByText(/Draft saved/).waitFor()
  await shot('long-book')
  await field('Search blocks').fill('Walk 76')
  await tree.getByText('Walk 76',{exact:true}).click()
  await active(field('Subheading 302'))
  await field('Search blocks').fill('')
  await button('Collapse all').click()
  assert.equal(await pages.locator('.wr-part-toggle').count(),3)
  assert.equal(await pages.locator('.wr-page-link').count(),0)
  assert.equal(await tree.locator('.wr-node-link').count(),3)
  await button('Expand all').click()
  assert.equal(await pages.locator('.wr-page-link').count(),200)
  assert.equal(await tree.locator('.wr-node-link').count(),3)
  for(const [width,height] of [[1101,650],[850,600],[390,830],[320,640],[568,320]]) {
    await page.setViewportSize({width,height})
    if(width===1101)await dialog.getByRole('separator',{name:'Resize the page outline'}).press('Home')
    if(width===850)await button('Pages').click()
    const bad=await dialog.locator('.ar-scroll,.wr-outline,.wr-index,.wr-pages header,.wr-pages-title,.wr-page-list,.wr-index nav,.ar-story,.wr-sheet').evaluateAll(
      nodes=>nodes.filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+1).map(el=>el.className))
    assert.deepEqual(bad,[],width+' px')
    if(width===390) {
      for(const list of [pages,tree]) {
        const selected=list.locator('[aria-pressed=true]')
        await selected.waitFor()
        await page.waitForFunction(el=>{
          const {top,bottom}=el.getBoundingClientRect()
          const row=el.querySelector('[aria-pressed=true]').getBoundingClientRect()
          return row.top>=top-1&&row.bottom<=bottom+1
        },await list.elementHandle(),{timeout:2000})
      }
      await shot('phone')
      await dialog.getByRole('separator',{name:'Resize pages and layers'}).press('Home')
      assert.equal(await pages.count(),0)
      await dialog.getByRole('separator',{name:'Resize pages and layers'}).press('ArrowDown')
      await button('Page options 75').tap()
      assert.equal(await options.getAttribute('aria-label'),'Page 75')
      await button('Close',options).tap()
    }
  }
  assert.deepEqual(errors,[])
  console.log('Keyboard split and merge, multi-block paste, undo, inline picker, page breaks and 200-page navigation passed.')
} catch(e) {
  await shot('failure')
  throw e
} finally {
  await browser.close()
}
