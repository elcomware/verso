// Private local server, including its own preview-plan switcher. No store or external API calls.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { saveLocal } from '../helpers/save-local.mjs'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || '7891')
const out = process.env.STUDIO_RESULTS || 'test-results/pack-store'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: true })
const errors = []
page.on('request', (r) => {
  if (new URL(r.url()).pathname === '/api/account/collection') errors.push('Guest requested private catalogue')
})
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(8500)
const btn = (name) => page.getByRole('button', { name, exact: true }).first()
const click = (name) => btn(name).tap()
const select = (name, value) => page.getByLabel(name, { exact: true }).selectOption(value)
const card = (name) => click('Preview ' + name)
const store = async () => {
  await page.goto(base + '/#packs')
  await page.locator('.pack-store').waitFor()
  await page.evaluate(() => document.fonts.ready)
}
const plan = async (name) => {
  await click('Preview ' + name)
  await btn('Testing ' + name).waitFor()
  await page.getByTitle('Close plan').tap()
}
const shelf = async (name) => page.locator('.pk-shelves button').filter({ hasText: name }).tap()
const tiles = page.locator('dialog[open] .creative-tile')
const dimensions = async (selector) => {
  const clipping = await page
    .locator(selector)
    .evaluateAll((items) =>
      items
        .filter((el) => el.scrollWidth > el.clientWidth + 2)
        .map((el) => [el.className, el.scrollWidth, el.clientWidth]),
    )
  assert.deepEqual(clipping, [])
}
const hub=page.locator('.pack-hub')
const hubTabs=hub.locator(':scope > nav')
const tab=name=>hubTabs.getByRole('button',{name,exact:true})
async function assertPackHeader(){
  const result=await hub.evaluate(el=>{
    const head=el.querySelector(':scope > header'),nav=el.querySelector(':scope > nav')
    const hero=el.querySelector('.pack-hero')
    const h=head.getBoundingClientRect(),n=nav.getBoundingClientRect(),p=hero.getBoundingClientRect()
    const active=nav.querySelector('[aria-pressed=true]'),style=getComputedStyle(active)
    const underline=getComputedStyle(active,'::after')
    const tabs=[...nav.querySelectorAll('button')].map(b=>b.getBoundingClientRect())
    const crumb=document.querySelector('.ws-stage > .ss-header .ws-crumb')?.getBoundingClientRect()
    return {
      gap:p.top-h.top,ordered:h.bottom<=n.top+1&&n.bottom<=p.top+1,
      tabs:tabs.length,selection:nav.querySelectorAll('[aria-pressed=true]').length,
      fits:tabs.every((box,i)=>box.left>=n.left-1&&box.right<=n.right+1&&
        (!i||tabs[i-1].right<=box.left+1)),
      flat:style.borderRadius==='0px'&&underline.borderRadius==='0px'&&
        underline.height==='2px'&&underline.backgroundColor===style.color,
      crumbAlignment:crumb?Math.abs(crumb.left-h.left):0,
      collapsed:!!el.closest('.s-collapse,.ws-compact'),
    }
  })
  assert.deepEqual([result.tabs,result.selection,result.fits,result.ordered,result.flat],[3,1,true,true,true])
  const {width}=page.viewportSize()
  if(width<=560){
    const touch=await hub.locator(':scope > header .sb, :scope > nav button, .pack-hero .sb, .pk-head .pd-nav button, .pk-grid .pk-bookmark').evaluateAll(nodes=>nodes.filter(el=>el.getBoundingClientRect().height>0).map(el=>({name:el.getAttribute('aria-label')||el.textContent,height:el.getBoundingClientRect().height})))
    assert.ok(touch.every(item=>item.height>=44),JSON.stringify(touch))
  }
  assert.ok(result.gap<=(width>=1101?108:154),'Pack Store title and tabs stay compact before the unchanged catalogue')
  if(width>=1101&&!result.collapsed)assert.ok(result.crumbAlignment<=2,'Pack Store breadcrumb uses the actual content gutter')
}
try {
  await store()
  // Exercise the actual guarded top-level routes; these remain ordinary
  // keyboard-operable buttons with one active, square-edged underline.
  await page.setViewportSize({width:1480,height:960})
  for(const colorScheme of ['light','dark']){
    await page.emulateMedia({colorScheme})
    await page.locator('html[data-theme='+colorScheme+']').waitFor({state:'attached'})
    await tab('Installed packs').focus()
    await page.keyboard.press('Enter')
    assert.equal(await tab('Installed packs').getAttribute('aria-pressed'),'true')
    assert.equal(await page.locator('.pack-store').isVisible(),false)
    await tab('Updates').click()
    assert.equal(await tab('Updates').getAttribute('aria-pressed'),'true')
    await hub.getByText(/Choose a newer \.versopack/).waitFor()
    await tab('Discover').click()
    await page.locator('.pack-hero').waitFor()
    assert.equal(await tab('Discover').getAttribute('aria-pressed'),'true')
    await assertPackHeader()
  }
  await page.emulateMedia({colorScheme:'light'})
  await page.locator('.show-plans').tap()
  await plan('Free')
  for (const [width, height] of [
    [320, 650],
    [360, 806],
    [768, 1024],
    [806, 360],
    [1280, 800],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await page.locator('.pack-hub h1').scrollIntoViewIfNeeded()
    await page.locator('.g-pack :is(img, canvas):visible').first().waitFor()
    await dimensions('.pack-hub > header,.pack-hub > nav,.pack-store,.pk-grid,.pk-head,.pk-filters,.pk-summary,.pk-shelves,.pk-label,.g-pack')
    await assertPackHeader()
    await page.screenshot({ path: out + '/' + width + '-store.png' })
    const violet=btn('Preview Violet Grid')
    await violet.locator('.pk-counts').getByText('9 design parts',{exact:true}).waitFor()
    await violet.locator('.pk-counts').getByText('4 photos',{exact:true}).waitFor()
    await card('Violet Grid')
    await page.locator('.pk-artwork canvas').waitFor()
    assert.equal(await tiles.count(), 13)
    const footer=page.locator('.pk-preview-footer')
    await footer.getByRole('button',{name:'Open a copy',exact:true}).waitFor()
    await footer.getByText('The selected item opens as an editable copy. The pack remains unchanged.',{exact:true}).waitFor()
    await dimensions('dialog[open],.pk-pieces,.pk-browser,.pk-item-detail,.creative-actions,.pk-preview-footer,.pk-preview-controls')
    assert.ok(await footer.evaluate(el=>{
      const f=el.getBoundingClientRect(),root=el.closest('.pk-pieces').getBoundingClientRect()
      return f.bottom<=root.bottom+1&&f.top>=root.top-1
    }),'Copy and cancel actions remain within the scrollable pack preview')
    await page.screenshot({ path: out + '/' + width + '-details.png' })
    await tiles.nth(3).tap()
    assert.equal(await tiles.nth(3).getAttribute('aria-pressed'), 'true')
    await footer.getByRole('button',{name:'Cancel',exact:true}).tap()
    await footer.waitFor({state:'hidden'})
  }
  console.log('Pack store cards, previews and controls fit at six screen sizes.')
  const packs = page.locator('.g-pack')
  const query = page.getByLabel('Search packs')
  const category = name => page.getByRole('group', { name: 'Pack categories' }).getByRole('button', { name, exact: true }).tap()
  const total = await packs.count()
  const shortcutToggle=btn('Category shortcuts')
  assert.equal(await shortcutToggle.getAttribute('aria-expanded'),'false')
  await shortcutToggle.tap()
  assert.equal(await shortcutToggle.getAttribute('aria-expanded'),'true')
  await category('Christian')
  assert.equal(await packs.count(), 1)
  await btn('Preview Sunday fellowship').waitFor()
  await click('Clear filters')
  await category('NGO')
  await query.fill('ngo')
  await select('Industry', 'Nonprofit')
  await btn('Preview Field report').waitFor()
  assert.equal(await packs.count(), 1)
  await click('Clear filters')
  await shortcutToggle.tap()
  assert.equal(await shortcutToggle.getAttribute('aria-expanded'),'false')
  await query.fill('ecole')
  assert.ok(await packs.count() > 0, 'French words work without accents')
  await select('Contents', 'Photos')
  await btn('Preview Campus life').waitFor()
  await query.fill('no such pack')
  await page.getByText('No packs here').waitFor()
  await click('Browse all packs')
  assert.equal(await packs.count(), total)
  console.log('Categories, industry aliases, accent-free French search and empty results passed.')

  // Pinning is a local preference. It never grants access.
  await card('Campus life')
  await click('Save pack')
  await click('Pin pack')
  await btn('Unpin pack').waitFor()
  await click('Close')
  await page.reload()
  await shelf('Saved')
  assert.equal(await packs.count(), 1)
  await shelf('Pinned')
  assert.equal(await packs.count(), 1)
  const deny = async (route) => {
    const response = await route.fetch()
    const billing = await response.json()
    const matrix = billing.matrix ?? { free: {}, mini: {}, max: {}, ultimate: {} }
    matrix.free = { ...matrix.free, pages: 5, 'pack.Campus life': 0 }
    matrix.mini = { ...matrix.mini, 'pack.Campus life': 1 }
    await route.fulfill({ response, json: { ...billing, tier: 'free', preview: false, matrix } })
  }
  await page.route('**/api/billing', deny)
  await page.reload()
  await shelf('Pinned')
  await card('Campus life')
  await click('Open a copy')
  const lock = page.locator('.sv-plan-lock')
  await lock.getByText(/Mini/).waitFor()
  await lock.getByRole('button', { name: 'Go back' }).tap()
  assert.equal(await page.locator('.pe-board').count(), 0)
  assert.deepEqual(await (await page.request.get(base + '/api/projects')).json(), [])
  await click('Unpin pack')
  assert.equal(await btn('Pin pack').count(), 0, 'A locked pack cannot be pinned')
  await click('Close')
  await page.unroute('**/api/billing', deny)
  await page.reload()
  await shelf('Pinned')
  assert.equal(await packs.count(), 0)
  console.log('Saved and pinned packs persist. A plan rule locks a pinned pack again.')

  for (const [name, item, kind] of [
    ['Violet Grid', 'Social header'],
    ['Campus life', 'Two students assemble a model of a building in a bright workshop.', 'photo'],
  ]) {
    await store()
    await shelf('All packs')
    await card(name)
    await tiles.filter({ hasText: item }).first().tap()
    await click('Open a copy')
    await page.locator('.pe-board').waitFor()
    await saveLocal(page, false)
    const projects = await (await page.request.get(base + '/api/projects')).json()
    const row = projects.find((entry) => entry.name.startsWith(item.slice(0, 40)))
    assert.ok(row, 'Saved project missing for ' + item)
    const saved = await (await page.request.get(base + '/api/projects/' + row.id)).json()
    assert.equal(saved.format, 'square')
    assert.ok(saved.pages[0].layers.length)
    if (kind) {
      const [layer] = saved.pages[0].layers
      assert.equal(layer.libraryPack, name)
      assert.match(layer.photo, /^data:image\//)
    }
  }
  console.log('A component and an embedded photo open as separate editable projects.')
  await store()
  await card('Studio collection')
  await page.evaluate(() => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key.endsWith('installed-v1')) throw new DOMException('Storage full', 'QuotaExceededError')
      return set.call(this, key, value)
    }
  })
  await click('Pin pack')
  await page.getByText('Could not update this device.', { exact: false }).waitFor()
  assert.equal(await btn('Unpin pack').count(), 0)
  assert.deepEqual(errors, [])
} catch (e) {
  console.error(errors, (await page.locator('body').innerText()).slice(-700))
  await page.screenshot({ path: out + '/failure.png' })
  throw e
} finally {
  await browser.close()
}
