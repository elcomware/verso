// Exercise the real editing surface and hit targets, with a disposable guest profile.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/command-bar'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width:1440, height:900 }, hasTouch:true })
page.setDefaultTimeout(7000)
const errors = []
page.on('pageerror', e => errors.push(e.message))
const loc = selector => page.locator(selector)
const button = (name, root=page) => root.getByRole('button', { name, exact:true })
const rail = loc('.pe-rail')
const press = key => page.keyboard.press(key)
const shot = name => page.screenshot({ path:out+'/'+name+'.png', animations:'disabled' })
const size = async (width, height) => {
  await page.setViewportSize({width,height})
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
}
const hit = async (targets) => {
  const blocked = await targets.evaluateAll(els => els.filter(b => {
    const box = b.getBoundingClientRect()
    return box.width && box.height && !b.contains(document.elementFromPoint(box.x + box.width / 2,box.y + box.height / 2))
  }).map(b=>b.title || b.textContent))
  assert.deepEqual(blocked, [])
}
async function layout(video=false) {
  const entry = video ? ['.pm-bin','.pm-monitor','.pm-options'] : ['.pe-layers','.pe-centre','.pe-inspect']
  const [left,centre,right] = await Promise.all(entry.map(e => loc('.pe-work > '+e).boundingBox()))
  assert.ok(left.x+left.width <= centre.x+1 && centre.x+centre.width <= right.x+1)
  assert.ok(centre.width >= 420 && centre.height >= 235)
  const bar = await rail.boundingBox()
  assert.ok(bar.width > centre.width && bar.y+bar.height <= centre.y+1)
  await hit(loc('.pe-rail button, .pe-tools button, .pe-tools select'))
  for (const selector of ['.pe-rail','.pe-tools',entry[0],entry[2]]) {
    const overflow = await loc(selector==='.pe-rail'?selector:'.pe-work '+selector).first().evaluate(el=>el.scrollWidth-el.clientWidth)
    assert.ok(overflow<=1, selector+' overflows by '+overflow)
  }
}
try {
  await page.goto(base+'/#create')
  const tabs = loc('.new-modes button')
  await tabs.first().waitFor()
  const names=['Templates','Posters','Carousel','Infographic','Diagrams','Video','Articles','Books']
  assert.deepEqual(await tabs.allInnerTexts(),names)
  for(const width of [320,360,768,1024,1366,1440]) {
    await size(width,900)
    await hit(tabs)
    assert.ok(await loc('.new-modes').evaluate(n=>n.scrollWidth<=n.clientWidth+1))
  }
  await button('Articles',loc('.new-modes')).tap()
  await loc('.ss-writing').waitFor()
  await shot('articles')
  await button('Books',loc('.new-modes')).tap()
  await button('New book').waitFor()
  await shot('books')
  await page.goto(base+'/#projects')
  await page.locator('.ws-project .ws-open').first().click()
  await loc('.pe-board canvas[width="1080"]').waitFor()
  for (const w of [1101,1280,1366,1440]) { await size(w,820); await layout() }
  const preset = page.getByLabel('Canvas zoom',{exact:true})
  await preset.selectOption('75')
  assert.equal(await loc('.ss-zoom span').innerText(),'75%')
  await preset.selectOption('fit')
  await shot('canvas')
  await size(1101,768)
  for (const grip of ['inspector','outline']) await loc('.ss-grip-'+grip).press('End')
  await layout()
  await hit(loc('.ss-context button,.ss-context select'))
  await button('Edit on canvas').click()
  await hit(loc('.ss-context button,.ss-context select'))
  await button('Cancel edits').click()
  await shot('narrow')
  for (const grip of ['inspector','outline']) await loc('.ss-grip-'+grip).press('Enter')
  await size(1440,820)
  const template = button('Templates',rail)
  await template.focus()
  await press('ArrowRight')
  assert.ok(await button('Insert',rail).evaluate(el=>el===document.activeElement))
  await press('Home')
  assert.ok(await template.evaluate(el=>el===document.activeElement))
  await press('Control+/')
  const find = page.getByRole('dialog',{name:'Find a tool'})
  const input = find.getByRole('searchbox')
  await input.waitFor()
  assert.ok(await input.evaluate(el=>el===document.activeElement))
  await input.fill('safe area')
  const safe = button('Safe area',loc('.pe-tools'))
  const initial = await safe.getAttribute('aria-pressed')
  await press('Enter')
  await find.waitFor({state:'detached'})
  assert.notEqual(await safe.getAttribute('aria-pressed'), initial)
  await button('Find a tool').tap()
  await input.fill('media')
  await shot('commands')
  await press('Escape')
  await find.waitFor({state:'detached'})
  assert.ok(await button('Find a tool').evaluate(el=>el===document.activeElement))
  for (const side of ['inspector','outline']) {
    const grip = loc('.ss-grip-'+side)
    const before=Number(await grip.getAttribute('aria-valuenow'))
    await grip.press('ArrowRight')
    assert.equal(Number(await grip.getAttribute('aria-valuenow')),before+(side==='inspector'?-12:12))
    await grip.press('Enter')
    assert.equal(Number(await grip.getAttribute('aria-valuenow')),before)
  }
  await button('Video editor').click()
  await loc('.pm-monitor').waitFor()
  for (const w of [1101,1280,1366,1440]) { await size(w,820); await layout(true) }
  await shot('video')
  await button('Find a tool').click()
  await input.fill('effects')
  await press('Enter')
  await find.waitFor({state:'detached'})
  assert.equal(await button('Effects',rail).getAttribute('aria-pressed'),'true')
  assert.deepEqual(errors,[])
  console.log('Eight creation tabs, panel placement and resizing, hit targets, keyboard search, command dispatch and focus restoration passed.')
} catch (error) {
  await shot('failure')
  throw error
} finally {
  await browser.close()
}
