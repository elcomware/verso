// Loopback acceptance. Exercise the four built-in preview plans first, then
// change an ordinary licence while the app stays mounted. Never start checkout.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/plan-routes'
await mkdir(out, {recursive:true})
const browser = await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined})
const page = await browser.newPage({viewport:{width:1440,height:900},locale:'en-GB'})
page.setDefaultTimeout(7000)
const errors = []
let licence
page.on('pageerror', error => errors.push(error.message))
await page.route('**/*', request => {
  const url = request.request().url()
  if (/^https?:/.test(url) && !url.startsWith(base + '/')) return request.abort()
  if (licence && url === base + '/api/billing') return request.fulfill({json:licence})
  if (url.includes('/api/account/policy')) errors.push('Unexpected owner endpoint request')
  return request.continue()
})

const loc = selector => page.locator(selector)
const button = (name, within = page) => within.getByRole('button', {name,exact:true})
const lock = loc('dialog.sv-plan-lock[open]')
const wizard = loc('.cw-shell')
const editor = loc('dialog.studio-articles[open]')
const modes = loc('.new-modes')
const mp4 = loc('dialog.export-design .types [data-access="export.mp4"]')
const waitTier = tier => loc('#active-plan').filter({hasText:tier}).waitFor()
async function load(route, tier) {
  // A new document exercises cold-start hash handling and drops editor state.
  await page.goto('about:blank')
  await page.goto(base + '/#' + route)
  await waitTier(tier)
}
async function checkPlans(tier) {
  const plans = page.getByRole('dialog',{name:'Verso plan'})
  await plans.locator('.plan-current strong').filter({hasText:tier}).waitFor()
  assert.equal(await button('Manage plan settings',plans).count(),0)
  assert.doesNotMatch(await plans.innerText(), /Verso administrator|Manage plan settings/)
  await plans.getByTitle('Close plan',{exact:true}).click()
  await plans.waitFor({state:'hidden'})
}
async function checkLock(name, tier, compare = false) {
  await lock.waitFor()
  assert.equal(await lock.locator('#locked-name').innerText(),name)
  assert.equal(await lock.locator('#locked-reason').innerText(),
    name === 'MP4' ? 'Available on Max, Ultimate.' : 'Available on Mini, Max, Ultimate.')
  await button('View plans',lock).waitFor()
  if (compare) {
    await button('View plans',lock).click()
    await checkPlans(tier)
  } else await button('Go back',lock).click()
  await lock.waitFor({state:'hidden'})
}
async function activate(control, locked) {
  await control.waitFor()
  assert.equal(await control.getAttribute('data-plan-locked'),locked ? '' : null,String(control))
  if (locked) assert.match(await control.getAttribute('aria-description'),/^Locked/)
  await control.click()
}
async function capture(name) {
  await page.screenshot({path:out + '/' + name + '.png',animations:'disabled',caret:'hide'})
}

try {
  await page.goto(base + '/#create')
  for (const tier of ['Free','Mini','Max','Ultimate']) {
    console.log('Testing',tier)
    const free = tier === 'Free'
    const video = tier === 'Max' || tier === 'Ultimate'
    await page.evaluate(value => sessionStorage.setItem('social-studio.preview-plan',value),tier.toLowerCase())
    await load('create',tier)
    await button('View plans').click()
    await checkPlans(tier)
    await activate(button('Content wizard'),free)
    if (free) {
      await lock.waitFor()
      await capture('free-wizard')
      await checkLock('Content wizard',tier,true)
      assert.equal(await wizard.count(),0)
    } else {
      await wizard.waitFor()
      await button('Close wizard',wizard).click()
    }
    await activate(button('Articles',modes),free)
    if (free) {
      await checkLock('Articles',tier)
      assert.equal(await loc('.ss-writing').count(),0)
      await load('articles',tier)
      await checkLock('Articles',tier)
      assert.equal(await loc('.ss-writing').count(),0,'Cold-start #articles bypassed the gate')
      assert.equal(await editor.count(),0)
    } else {
      await button('New article',loc('.ss-writing')).click()
      await editor.waitFor()
    }

    await load('create',tier)
    await activate(button('Books',modes),false)
    await button('New book',loc('.ss-writing')).click()
    await editor.waitFor()

    await load('create',tier)
    await button('Blank post').click()
    await loc('.sv-modes [data-stage=design]').click()
    await button('Export').click()
    await page.getByText('Watermarks and more formats',{exact:true}).click()
    await button('All export options').click()
    await activate(mp4,!video)
    if (video) {
      await loc('dialog.export-design.export-video').waitFor()
      assert.equal(await mp4.getAttribute('aria-pressed'),'true')
    } else {
      await lock.waitFor()
      if (tier === 'Mini') await capture('mini-mp4')
      await checkLock('MP4',tier,true)
      assert.equal(await mp4.getAttribute('aria-pressed'),'false')
    }
  }

  licence = {configured:true,sandbox:true,activated:true,tier:'ultimate',planOwner:false}
  await load('create','Ultimate')
  await button('View plans').click()
  await checkPlans('Ultimate')
  await activate(button('Content wizard'),false)
  await wizard.waitFor()
  licence.expiresAt = new Date(Date.now() - 60000).toISOString()
  await page.evaluate(() => window.dispatchEvent(new Event('studio:accesschange')))
  await waitTier('Free')
  await wizard.waitFor({state:'hidden'})
  await activate(button('Content wizard'),true)
  await checkLock('Content wizard','Free',true)
  await activate(button('Articles',modes),true)
  await checkLock('Articles','Free')
  assert.deepEqual(errors,[])
  console.log('Plan routes, membership expiry and owner isolation passed')
} catch (error) {
  console.error(page.url(), (await loc('body').innerText()).slice(0,650),errors)
  await capture('plan-routes-failure')
  throw error
} finally {
  await browser.close()
}
