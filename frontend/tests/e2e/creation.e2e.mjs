import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath:process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width:360,height:806 }, isMobile:true,hasTouch:true })
const loc = s => page.locator(s).first()
const button = name => page.getByRole('button', { name, exact:true }).first()
const shot = name => page.screenshot({path:out+'/'+name+'.png'})
const errors = []
page.on('pageerror', e => errors.push(e.message))
page.setDefaultTimeout(6000)
async function onScreen(selector, width, height) {
  const el = loc(selector)
  await el.waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(180)
  const box = await el.boundingBox()
  assert.ok(box.x >= 0 && box.y >= 0 && box.x+box.width <= width+1 && box.y+box.height <= height+1,
    JSON.stringify({ selector, width, height, box }))
}
try {
  const dialog = page.getByRole('dialog')
  await page.goto(base+'/#templates')
  await loc('.cg-library button').tap()
  await shot('template')
  await button('Open a copy').tap()
  await loc('.pe-board canvas').waitFor()
  await loc('.platform-trigger').tap()
  await loc('.platform-settings').getByLabel('Design platform').selectOption('Pinterest')
  await loc('.platform-settings [data-size="pin"]').tap()
  await shot('pin')
  await loc('.platform-settings footer button').tap()
  await loc('.pe-board canvas[width="1000"][height="1500"]').waitFor()
  assert.match(await loc('.platform-trigger').innerText(),/Pinterest/)

  for (const [view, name] of [['quick','Snapchat'], ['info','WhatsApp']]) {
    await page.goto(base+'/#'+view)
    await button('Build from text').tap()
    // Drafts start empty. Add copy so the design can open in the editor.
    await page.getByLabel(view==='info'?'Heading':'Cover title',{exact:true}).fill('Open day')
    const lines = page.getByPlaceholder('Add a heading')
    for (let i=0,n=await lines.count();i<n;i++) await lines.nth(i).fill('Step '+(i+1))
    await button('Add channel').tap()
    await dialog.getByRole('button',{name,exact:true}).tap()
    await dialog.getByRole('button',{name:'Done',exact:true}).tap()
    const size = page.getByLabel('Design format', { exact:true })
    if (view === 'info') {
      // WhatsApp supports the current portrait size. Request Status explicitly.
      assert.equal(await size.inputValue(),'portrait')
      await size.selectOption('story')
    }
    const active = loc('.g-channels button[aria-pressed=true]')
    await active.waitFor()
    assert.match(await active.innerText(),new RegExp(name))
    await page.reload()
    await button('Build from text').tap()
    await active.waitFor()
    assert.match(await active.innerText(),new RegExp(name))
    await button('Open in editor').tap()
    await loc('.pe-board canvas[width="1080"][height="1920"]').waitFor()
    assert.match(await loc('.platform-trigger').innerText(),new RegExp(name))
  }
  for (const [width,height] of [[1280,720],[1366,768],[1920,1080],[2560,1440]]) {
    await page.setViewportSize({width,height})
    await page.goto(base+'/#home')
    await onScreen('.sh-home .home-actions .home-primary',width,height)
    await onScreen('.sh-home .agenda h2',width,height)
    await page.goto(base+'/#projects')
    assert.equal(await page.locator('.ws-project .sv-shortcuts').count(),0)
    await onScreen('.ws-project .ws-controls',width,height)
    await page.goto(base+'/#templates')
    await onScreen('.cg-library button',width,height)
    await page.goto(base+'/#quick')
    await button('Build from text').click()
    await onScreen('.g-bottom .sb.dark',width,height)
  }
  assert.deepEqual(errors,[])
  console.log('Platform in Templates, saved drafts, infographics and laptop actions passed')
} catch(e) {
  await shot('failed')
  throw e
} finally {
  await browser.close()
}
