// Selection, pagination and preview must refer to the same bilingual manuscript.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/writing-gallery'
await mkdir(out, { recursive:true })
const browser = await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined})
const page = await browser.newPage({viewport:{width:1560,height:1020}})
page.setDefaultTimeout(9000)
const errors = []
page.on('pageerror',e=>errors.push(e.message))
const shelf = page.locator('.ss-writing .starter-gallery')
const preview = page.locator('.starter-expanded')
const board = page.locator('dialog.studio-articles')
const click = (name,scope=shelf) => scope.getByRole('button',{name,exact:true}).click()
const capture = async name => {
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map(img=>img.decode().catch(()=>{})))
  })
  await page.screenshot({path:out+'/'+name+'.png',animations:'disabled',caret:'hide'})
}

try {
  for (const kind of ['article','book']) {
    await page.goto(base+'/#'+kind+'s')
    await shelf.locator('.sh-tile').first().waitFor()
    assert.doesNotMatch(await page.locator('.ss-writing').innerText(),/Browse & import|Your (articles|books)|Saved work appears here/)
    await click('Next results')
    const selected = shelf.locator('.sh-open').first()
    const name = await selected.getAttribute('aria-label')
    await shelf.getByLabel('Writing language').selectOption('fr')
    const title = await selected.locator('small').textContent()
    await click(name)
    assert.equal(await shelf.locator('.sh-details>small').textContent(),title)
    await click('Expand preview')
    assert.equal(await preview.frameLocator('iframe').locator('h1').first().textContent(),title)
    assert.match(await preview.locator('.starter-details').innerText(),/Français/)
    if (kind==='book') {
      await click('Spread', preview)
      await preview.locator('.bk-proof img').waitFor()
    }
    await capture(kind+'-preview')
    await click('Use template',preview)
    assert.equal(await board.locator('.wr-project-title').textContent(), title)
    await click('Save draft',board)
    await board.getByText(/Draft saved/).waitFor()
    await click('Close '+kind+'s',board)
    await click('Previous results')
    await shelf.locator('.sv-gallery-filter select').selectOption(kind==='book'?'policies':'updates')
    assert.ok((await shelf.locator('.sh-tile').count())>1)
    await capture(kind+'-filtered')
  }
  const rows = await (await page.request.get(base+'/api/articles')).json()
  assert.deepEqual(rows.map(row=>row.kind).sort(),['article','book'])
  assert.ok(rows.every(row=>row.locale==='fr'))
  const id=rows.find(row=>row.kind==='book').id
  const saved=await (await page.request.get(base+'/api/articles/'+id)).json()
  assert.ok(saved.layout.cover.elements.length>1)
  assert.deepEqual(errors,[])
  console.log('Article and book pagination, French manuscripts, cover, preview and native saves passed.')
} finally {
  await browser.close()
}
