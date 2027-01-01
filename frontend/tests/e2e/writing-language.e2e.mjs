import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir,readFile } from 'node:fs/promises'
import { newArticle } from '../../src/features/articles/articlePlan.ts'
import { id } from '../../src/features/projects/model.ts'
import { documentProjects } from '../helpers/writing-gallery.mjs'
const out = process.env.STUDIO_RESULTS
const base = 'http://127.0.0.1:' + process.env.STUDIO_PORT
await mkdir(out, { recursive: true })
// A second independent visual fixture uses the real aligned bundled bilingual
// interview. Nothing is translated by the test, and approvals are never seeded.
const interviewEn=JSON.parse(await readFile('../assets/builtin/starters/articles/clay/project.json','utf8'))
const interviewFr=JSON.parse(await readFile('../assets/builtin/starters/articles/clay/fr.json','utf8'))
assert.equal(interviewEn.blocks.length,10)
assert.deepEqual(interviewEn.blocks.map(b=>b.kind),interviewFr.blocks.map(b=>b.kind))
assert.equal(interviewEn.locale,'en')
assert.equal(interviewFr.locale,'fr')
const paired=[interviewFr.title,interviewFr.excerpt,...interviewFr.blocks.map(b=>b.text)]
assert.ok(paired.every(value=>typeof value==='string'&&value.trim()))
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      colorScheme: theme,
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      serviceWorkers: 'block',
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (r) =>
      r
        .request()
        .url()
        .startsWith(base + '/')
        ? r.continue()
        : r.abort(),
    )
    const button = (name) => page.getByRole('button', { name, exact: true })
    const field = (name) => page.getByLabel(name, { exact: true })
    const title = 'Garden notes · ' + theme
    const translated = 'Notes du jardin · ' + theme
    const paragraph = 'The library doors open onto a small courtyard.'
    const target = 'Les portes de la bibliothèque donnent sur une petite cour.'
    const get = async (path = '') => (await page.request.get(base + '/api/articles' + path)).json()
    await page.goto(base + '/#articles')
    await button('New article').click()
    await field('Headline').fill(title)
    await field('Excerpt').fill('A place for reading')
    await field('Paragraph 1').fill(paragraph)
    await button('Save draft').click()
    await page.getByText(/Draft saved/).waitFor()
    const original = await get('/' + (await get()).find((x) => x.title === title).id)
    const open = async () => {
      await button('Translation review').click()
      await field('Translation 1').waitFor()
    }
    await open()
    await field('Source language').selectOption('fr')
    assert.equal(await field('Target language').inputValue(), 'en')
    await field('Target language').selectOption('fr')
    await field('Translation 1').fill(translated)
    await button('Approve & next').click()
    await field('Translation 2').fill('Un lieu de lecture')
    await button('Approve & next').click()
    await field('Translation 3').fill(target)
    const progress = page.getByRole('progressbar', { name: 'Passages approved' })
    assert.equal(await progress.getAttribute('value'), '2')
    assert.equal(await progress.getAttribute('max'), '3')
    await button('Previous passage').click()
    assert.equal(await field('Translation 2').evaluate((e) => document.activeElement === e), true)
    await button('Next passage').click()
    assert.equal(await field('Translation 3').inputValue(), target)
    assert.equal(await button('Next passage').isDisabled(), true)
    assert.equal(await page.locator('.tr-layout section[data-approved="true"]').count(), 2)
    await page.screenshot({ path: out + '/wrLanguage-short-' + theme + '.png', animations: 'disabled' })
    await button('Back to editor').click()
    await button('Discard unapproved edits').click()
    assert.equal(await field('Paragraph 1').innerText(), paragraph)
    await page.reload()
    await (await documentProjects(page, 'article')).filter({ hasText: title }).click()
    await open()
    assert.equal(await field('Translation 1').inputValue(), translated)
    assert.equal(await field('Translation 2').inputValue(), 'Un lieu de lecture')
    assert.equal(await field('Translation 3').inputValue(), '')
    await field('Translation 3').fill(target)
    await button('Approve & next').click()
    await button('Save translated copy').click()
    await page.getByText('Translated copy saved.', { exact: true }).waitFor()
    const row = (await get()).find((x) => x.title === translated)
    assert.notEqual(row.id, original.id)
    const copy = await get('/' + row.id)
    assert.equal(copy.locale, 'fr')
    assert.equal(copy.blocks[0].text, target)
    assert.equal(copy.status, 'draft')
    assert.deepEqual(await get('/' + original.id), original)
    await page.setViewportSize({ width: 360, height: 740 })
    assert.ok(await page.locator('.wr-translation').evaluate((e) => e.scrollWidth <= e.clientWidth))
    await button('Back to editor').click()
    assert.equal(await field('Paragraph 1').innerText(), paragraph)
    console.log(theme, 'approved segments, reopen and separate draft')
    // The previous smoke test remains intact. Review a longer genuine article
    // as a separate saved document with independent real approval history.
    await page.setViewportSize({width:1480,height:960})
    await button('Return to workspace').click()
    await page.locator('dialog.studio-articles').waitFor({state:'hidden'})
    const long={
      ...newArticle('UTC','en'),
      title:interviewEn.title,excerpt:interviewEn.excerpt,
      blocks:interviewEn.blocks.map(block=>({...block,id:id()})),
    }
    const response=await page.request.put(base+'/api/articles/'+long.id,{data:long})
    assert.ok(response.ok(),await response.text())
    const source=await get('/'+long.id)
    assert.equal(source.title,interviewEn.title)
    assert.deepEqual(source.blocks.map(b=>b.text),interviewEn.blocks.map(b=>b.text))
    await page.reload()
    const library=await documentProjects(page,'article')
    const entries=library.filter({hasText:source.title})
    // Recent projects sorts the newest saved copy first. Confirm the exact
    // document's approval key below, including in the offline/local adapter.
    await entries.first().click()
    assert.equal(await field('Headline').inputValue(),source.title)
    await open()
    const desk=page.locator('.wr-translation')
    assert.equal(await progress.getAttribute('max'),String(paired.length))
    assert.equal(await desk.locator('section[data-current=true] textarea').getAttribute('aria-label'),'Translation 1')
    const approve=async(i,expected)=>{
      await field('Translation '+i).fill(paired[i-1])
      await button('Approve & next').click()
      await page.waitForFunction(count=>document.querySelector('.tr-progress progress')?.value===count,expected)
    }
    await approve(1,1)
    await approve(2,2)
    // Keep the third passage deliberately unapproved; review later passages
    // through the actual navigation and then return to the genuine draft.
    await field('Translation 3').fill(paired[2])
    await button('Next passage').click()
    for(let i=4;i<=10;i++)await approve(i,i-1)
    await desk.locator('.tr-layout > aside button').nth(2).click()
    assert.equal(await field('Translation 3').inputValue(),paired[2])
    assert.equal(await progress.getAttribute('value'),'9')
    assert.equal(await desk.locator('section[data-current=true] textarea').getAttribute('aria-label'),'Translation 3')
    assert.equal(await desk.locator('section[data-approved=true]').count(),9)
    // Read the application's own review history after its nine UI approvals.
    // Verify the exact saved document's key without injecting a single approval.
    const reviewed=await page.evaluate(async key=>{
      for(const {name} of await indexedDB.databases()){
        if(!name?.endsWith('.writing-translations'))continue
        const result=await new Promise((resolve,reject)=>{
          const request=indexedDB.open(name)
          request.onerror=()=>reject(request.error)
          request.onsuccess=()=>{
            const db=request.result
            const tx=db.transaction('reviews','readonly')
            const read=tx.objectStore('reviews').get(key)
            tx.oncomplete=()=>{db.close();resolve(read.result)}
            tx.onabort=()=>{db.close();reject(tx.error)}
          }
        })
        if(result)return result
      }
    },source.id+':en:fr')
    assert.equal(reviewed?.version,9)
    assert.deepEqual(Object.values(reviewed.approved).map(v=>v.value).sort(),paired.filter((_,i)=>i<10&&i!==2).sort())
    assert.equal(await button('Save translated copy').isDisabled(),true)
    // Normal reading position: display the beginning of the actual source
    // and target article in the scroll viewport, no mocked progress state.
    await desk.locator('.tr-layout main').evaluate(el=>{el.scrollTop=0})
    await page.evaluate(async()=>{await document.fonts.ready})
    await page.screenshot({path:out+'/wrLanguage-'+theme+'.png',animations:'disabled'})
    assert.deepEqual(await get('/'+long.id),source)
    await button('Back to editor').click()
    await button('Discard unapproved edits').click()
    await open()
    assert.equal(await progress.getAttribute('value'),'9')
    assert.equal(await field('Translation 3').inputValue(),'')
    assert.equal(await field('Translation 4').inputValue(),paired[3])
    await button('Back to editor').click()
    assert.deepEqual(await get('/'+long.id),source)
    assert.deepEqual(errors, [])
    console.log(theme,'genuine bilingual 12-passage interview, nine approvals, unapproved passage and unchanged source')
    await page.close()
  }
} finally {
  await browser.close()
}
