// Local editing only. The inspector should stay attached to the same
// document across stage changes, panel resizing and compact tool drawers.
import { importBookFixture, openDocumentGroups } from '../helpers/document-folds.mjs'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const out=process.env.STUDIO_RESULTS || 'test-results/document-inspector'
await mkdir(out,{recursive:true})
const origin='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1440,height:900}})
page.setDefaultTimeout(8000)
const issues=[]
page.on('pageerror',e=>issues.push(e.message))
await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort())
const dialog=page.locator('dialog.studio-articles')
const panel=dialog.locator('#wr-properties')
const btn=(name,root=dialog)=>root.getByRole('button',{name,exact:true})
const field=name=>dialog.getByLabel(name,{exact:true})
const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
async function shot(name) {
  await settle()
  await page.screenshot({path:out+'/'+name+'.png',animations:'disabled',caret:'hide'})
}
async function jump(label,selector) {
  const link=panel.getByRole('tab',{name:label,exact:true})
  await link.click()
  await settle()
  assert.equal(await link.getAttribute('aria-selected'),'true',label)
  assert.equal(await panel.getByRole('tabpanel').count(),1)
  assert.equal(await panel.getByRole('tabpanel').getAttribute('id'),await link.getAttribute('aria-controls'))
  assert.ok(await panel.locator(selector).isVisible(),label+' should show its section')
  const section=panel.locator(selector)
  assert.ok(await section.locator('.sv-fold > summary').first().evaluate(el=>el===document.activeElement),label+' should focus its first summary')
  assert.equal(await section.locator('.sv-fold[open]').count(),0,label+' starts collapsed')
}
async function fit(width,height) {
  await page.setViewportSize({width,height})
  await settle()
  const bad=await dialog.locator('.wr-mobile,.ar-columns,.wr-outline,#wr-properties,.wr-inspector-head,.wr-document,.bc-controls,.bc-switch,.wr-selected,.bk-design').evaluateAll(nodes=>
    nodes.filter(node=>node.clientWidth&&node.scrollWidth>node.clientWidth+1).map(node=>[node.className,node.scrollWidth,node.clientWidth]))
  assert.deepEqual(bad,[],width+' × '+height)
}
try {
  await page.goto(origin+'/#books')
  await importBookFixture(page, 'School code')
  await field('Heading 1').waitFor()
  await field('Search blocks').fill('Missing block 4962')
  await btn('Clear search').click()
  assert.equal(await field('Search blocks').inputValue(),'')
  await jump('Layout','.bk-design')
  const layout = panel.locator('.bk-design')
  await page.keyboard.press('Enter')
  assert.ok(await layout.getByRole('combobox',{name:'Paper',exact:true}).isVisible())
  assert.ok(await field('Author or organisation').isHidden())
  await openDocumentGroups(page, 'Book details')
  await layout.locator('summary[aria-label="Page layout"]').press('Enter')
  assert.ok(await layout.getByRole('combobox',{name:'Paper',exact:true}).isHidden())
  assert.ok(await field('Author or organisation').isVisible())
  await field('Author or organisation').fill('School council')
  await jump('Content','.wr-document')
  await btn('Locate block').click()
  await field('Heading 1').and(page.locator(':focus')).waitFor()
  await jump('Cover','.bk-cover-card')
  await openDocumentGroups(page, 'Book cover')
  await btn('Edit cover').click()
  await btn('Spine',panel).click()
  await openDocumentGroups(page, 'Spine settings')
  await field('Spine title').fill('Our club')
  await shot('spine')
  for(const [w,h] of [[1101,680],[1280,740],[1440,900],[1100,800],[768,820],[390,844],[320,630],[642,360]]) {
    await fit(w,h)
    if(w<=1100) {
      await btn('Cover tools').click()
      await btn('Spine',panel).click()
      await openDocumentGroups(page, 'Spine settings')
      await fit(w,h)
      assert.equal(await field('Spine title').inputValue(),'Our club')
      if(w===390)await shot('cover-phone')
      await btn('Done').click()
    }
  }
  await fit(1440,900)
  await btn('Write').click()
  assert.equal(await field('Author or organisation').inputValue(),'School council')
  await btn('Close books').click()
  await btn('Discard').click()
  await page.emulateMedia({colorScheme:'dark'})
  await page.goto(origin+'/#articles')
  await btn('New article',page).click()
  await field('Headline').fill('The local garden')
  await btn('Remove block 1').click()
  await btn('Remove').click()
  await btn('Add paragraph').click()
  await field('Paragraph 1').fill('A growing season.')
  await jump('Sharing','.ar-feature')
  await openDocumentGroups(page, 'Sharing preview')
  await btn('Add image block').click()
  await btn('Choose photo').waitFor()
  await btn('Undo body edit').click()
  assert.equal(await btn('Choose photo').count(),0)
  await shot('article')
  await btn('Publish').click()
  const contrast=await dialog.locator('.ab-preview p').first().evaluate(node=>{
    function luminance(color) {
      const [r,g,b]=color.match(/[0-9.]+/g).map(n=>+n/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
      return .2126*r+.7152*g+.0722*b
    }
    const paper=luminance(getComputedStyle(node.closest('.ar-story')).backgroundColor)
    const ink=luminance(getComputedStyle(node).color)
    return (paper+.05)/(ink+.05)
  })
  assert.ok(contrast>=4.5,'Dark theme must not turn printed text pale on paper')
  await jump('Site','.wr-site')
  await jump('Time','.wr-schedule')
  await jump('Files','.ar-transfer')
  await shot('files')
  assert.deepEqual(issues,[])
  console.log('Document inspector navigation, compact cover controls, selection recovery and local article editing passed.')
} catch(error) {
  await shot('failed')
  throw error
} finally {await browser.close()}
