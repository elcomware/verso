import { startFilmGallery, importFilm } from '../helpers/film-gallery.mjs'
import { openVideoGroups } from '../helpers/video-folds.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { saveLocal } from '../helpers/save-local.mjs'
const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({viewport:{width:1440,height:900}})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(12000)
const button = name => page.getByRole('button',{name,exact:true}).first()
const clip = page.locator('.fs-reel video')
let vite
try {
  vite = await startFilmGallery()
  await page.goto(vite.resolvedUrls.local[0] + 'tests/fixtures/film-gallery.html')
  await button('Motion studies').click()
  await page.locator('[data-starter="reel"] canvas[data-rendered]').waitFor()
  assert.equal(await page.locator('.fs-gallery video').count(),0)
  await button('Preview video').click()
  await button('Play preview').click()
  await page.waitForFunction(()=>document.querySelector('.fs-reel video')?.currentTime > .1)
  const url = await clip.getAttribute('src')
  await clip.evaluate(el=>el.currentTime=el.duration-.15)
  await page.waitForFunction(url=>{
    const el=document.querySelector('.fs-reel video')
    return el && el.src!==url && el.currentTime>.05
  },url)
  await button('Pause preview').click()
  await button('Close').click()
  await clip.waitFor({state:'detached'})
  await importFilm(page, base, () => button('Use template').click())
  assert.equal(await page.locator('.pm-clip').count(),3)
  await page.locator('.pm-clip').last().click()
  await button('Text settings').click()
  await openVideoGroups(page, 'Text content')
  await page.getByLabel('Scene text',{exact:true}).fill('The final crossing')
  await saveLocal(page)
  const list=await (await page.request.get(base+'/api/projects')).json()
  const saved=list.find(row=>row.name==='Motion studies (copy)')
  assert.ok(saved)
  const doc=await (await page.request.get(base+'/api/projects/'+saved.id)).json()
  assert.equal(doc.videoProject,true)
  assert.equal(doc.pages.length,3)
  assert.equal(new Set(doc.pages.map(g=>g.timing.source.asset)).size,3)
  for (const g of doc.pages) {
    assert.equal(g.duration,3)
    assert.ok(g.timing.source.seconds>=2.99)
    assert.ok(g.picture.startsWith('data:image/jpeg'))
  }
  await button('My projects').click()
  await page.locator('.ws-open').filter({hasText:saved.name}).first().click()
  await page.locator('.pm-root').waitFor()
  assert.equal(await page.locator('.pm-clip').count(),3)
  assert.match(await page.locator('.pm-clip .pm-scene-title').last().textContent(),/final crossing/)
  assert.deepEqual(errors,[])
  console.log('Video gallery preview, source change, three editable MP4 clips and reopen passed.')
} finally {
  await vite?.close()
  await browser.close()
}
