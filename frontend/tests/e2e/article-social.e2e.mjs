// Independent, in-memory captions on the article and book Publish surface.
// All source records are disposable. Never visit a destination or send a post.
import { importBookFixture, openDocumentGroups } from '../helpers/document-folds.mjs'
import { documentProjects } from '../helpers/writing-gallery.mjs'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { channels } from '../../src/features/publishing/copy.ts'
import { createProject } from '../../src/features/projects/model.ts'
const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/article-social'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1366,height:830}, permissions:['clipboard-write','clipboard-read']})
page.setDefaultTimeout(9000)
const dialog=page.locator('dialog.studio-articles')
const button=(name,scope=dialog)=>scope.getByRole('button',{name,exact:true})
const field=name=>['Post text','Texte du post'].includes(name)
  ? dialog.locator('textarea[aria-label="'+name+'"]')
  : dialog.getByLabel(name,{exact:true})
const capture=name=>page.screenshot({path:out+'/'+name+'.png',animations:'disabled',caret:'hide'})
const issues=[]
page.on('pageerror',e=>issues.push(e.message))
await page.route('**/*',route=>{
  const href=route.request().url()
  if(href.startsWith(url+'/')||/^(blob|data):/.test(href))return route.continue()
  issues.push(href)
  return route.abort()
})
const social=async()=>{
  await button('Publish').click()
  await button('Social preview').click()
  await dialog.locator('.sv-social').waitFor()
}
const fit=async()=>{
  await page.evaluate(()=>document.fonts.ready)
  const bad=await dialog.locator('.ar-scroll,.ar-story,.wr-social-view,.sv-social,#wr-properties,.wr-social-caption').evaluateAll(els=>
    els.filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>[el.className,el.scrollWidth,el.clientWidth]))
  assert.deepEqual(bad,[])
}
try {
  await page.goto(url+'/#articles')
  await button('New article',page).click()
  const title='A morning in the studio'
  const excerpt='Spend an hour with our printmakers.'
  const caption='Join us on Saturday at 10! #atelier'
  await field('Headline').fill(title)
  await field('Excerpt').fill(excerpt)
  await field('Paragraph 1').fill('Every Saturday we open the workshop to our neighbours.')
  await button('Save draft').click()
  await dialog.getByText(/Draft saved/).waitFor()
  await social()
  const network=field('Preview network')
  const post=field('Post text')
  assert.equal(await post.inputValue(),excerpt)
  await dialog.locator('.wr-social-card').getByText(title,{exact:true}).waitFor()
  assert.deepEqual(await network.locator('option').allTextContents(),channels.map(c=>c.name))
  await openDocumentGroups(page, 'Post text')
  await post.fill(caption)
  await dialog.locator('.sv-social[data-network=linkedin] .sv-social-copy').waitFor()
  assert.ok((await dialog.locator('.sv-social').innerText()).includes('Saturday'))
  await openDocumentGroups(page, 'Copy & reset')
  await button('Copy text').click()
  await dialog.getByText('Post text copied.',{exact:true}).waitFor()
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),caption)
  await capture('article-linkedin')
  await page.setViewportSize({width:320,height:680})
  for(const c of channels){
    await network.selectOption(c.id)
    await dialog.locator('.sv-social[data-network="'+c.id+'"]').waitFor()
    assert.equal(await post.inputValue(),c.id==='linkedin'?caption:excerpt)
    await fit()
  }
  await network.selectOption('instagram')
  await openDocumentGroups(page, 'Post text')
  await post.fill('A second version.')
  await capture('article-instagram-phone')
  await openDocumentGroups(page, 'Copy & reset')
  await button('Use excerpt').click()
  assert.equal(await post.inputValue(),excerpt)
  await network.selectOption('linkedin')
  await button('Write').click()
  assert.equal(await field('Excerpt').inputValue(),excerpt)
  await social()
  assert.equal(await post.inputValue(),caption)
  await button('Document').click()
  assert.equal(await field('Website platform').inputValue(),'wordpress')
  assert.equal(await field('Publication time').count(),1)
  assert.equal(await button('Save draft').isDisabled(),true)
  await button('Close articles').click()
  await (await documentProjects(page, 'article')).filter({hasText:title}).click()
  await social()
  assert.equal(await post.inputValue(),excerpt)
  const rows=await (await page.request.get(url+'/api/articles')).json()
  assert.equal(rows.length,1)
  assert.equal(rows[0].excerpt,excerpt)
  assert.equal(rows[0].revision,1)
  await button('Close articles').click()
  await page.setViewportSize({width:1280,height:850})
  await page.emulateMedia({colorScheme:'dark'})
  await page.goto(url+'/#books')
  await importBookFixture(page, 'School code')
  await social()
  await network.selectOption('facebook')
  await openDocumentGroups(page, 'Post text')
  await post.fill('Our school reading guide')
  await dialog.locator('.wr-social-cover img').evaluate(el=>el.decode())
  await fit()
  await capture('book-facebook-dark')
  await page.setViewportSize({width:360,height:760})
  await fit()
  assert.equal(await field('Site address').count(),0)
  await button('Close books').click()
  await page.setViewportSize({width:1280,height:810})
  await page.goto(url+'/#projects')
  const french={...createProject(),locale:'fr'}
  await page.locator('.ss-projects input[accept*=".json"]').setInputFiles({
    name:'campagne.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(french)),
  })
  await page.locator('.pe-board canvas').first().waitFor()
  await page.goto(url+'/#articles')
  await button('Nouvel article',page).click()
  await field('Titre').fill('L’atelier du samedi')
  await field('Extrait').fill('Bienvenue à Lomé.')
  await button('Publier').click()
  await button('Aperçu social').click()
  await field('Réseau à prévisualiser').selectOption('threads')
  assert.equal(await field('Texte du post').inputValue(),'Bienvenue à Lomé.')
  await openDocumentGroups(page, 'Texte du post')
  await field('Texte du post').fill('Rejoignez-nous samedi !')
  await dialog.locator('.sv-social[data-network=threads][lang=fr]').waitFor()
  await fit()
  await capture('article-threads-fr')
  assert.deepEqual(await (await page.request.get(url+'/api/deliveries')).json(),[])
  assert.deepEqual(issues,[])
  console.log('Article and book previews, '+channels.length+' network layouts, copied text, per-network session reset, unchanged CMS and empty queue passed.')
} catch(e) {
  await capture('failure')
  throw e
} finally { await browser.close() }
