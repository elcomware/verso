// EW-108, EW-109 and EW-135. Exercise the shared UI with local billing
// profiles only. No store, account, purchase, licence or checkout is used.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const origin = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const { targets } = JSON.parse(await readFile(new URL('../../../packaging/release/checkout-targets.json', import.meta.url)))
const profiles = { Linux:'linux', Windows:'windows', macOS:'darwin', Web:'Web', Android:'android', iOS:'ios' }
assert.deepEqual([...targets].sort(), Object.keys(profiles).sort(), 'Review any new distribution target')
const offer = (plan, devices) => ({
  product: 12, plan, price: 51, currency: 'USD', annualMinor: 3500, devices,
  contents: 'Test', uses: 'Test', refund: 'Test', contentsFr: 'Test', usesFr: 'Test', refundFr: 'Test',
  url: 'https://checkout.freemius.com/product/12/plan/' + plan + '/' +
    (devices ? 'licenses/' + devices + '/' : '') + 'currency/usd/?billing_cycle=12&sandbox=' + 'a'.repeat(32) + '&s_ctx_ts=123',
})
const annual = { mini: offer(11,3), 'pack.Product pulse': offer(14) }
const blocked = []
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  const page = await browser.newPage({ serviceWorkers: 'block' })
  page.setDefaultTimeout(9000)
  page.on('pageerror',error=>blocked.push(error.message))
  await page.exposeFunction('unexpectedOpen',()=>blocked.push('window.open'))
  await page.addInitScript(()=>{ window.open = () => window.unexpectedOpen() })
  const visited=[]
  await page.exposeFunction('recordCheckout',url=>visited.push(url))
  const routes={mini:'https://checkout.freemius.com/product/12/plan/11/',max:'https://checkout.freemius.com/product/12/plan/12/',ultimate:'https://checkout.freemius.com/product/12/plan/13/'}
  // Confirm the local build itself has no direct or catalogue offer.
  const catalog = await page.request.get(origin+'/api/pack-catalog')
  assert.equal(catalog.status(),200)
  assert.deepEqual(await catalog.json(),[])
  const current = await page.request.get(origin+'/api/billing')
  assert.equal(current.status(),200)
  const local = await current.json()
  for(const key of ['checkout','checkoutTier','checkouts','annual']) assert.ok(!local[key],key)
  let billing
  await page.route('**/*',route=>{
    const request=route.request()
    const url=new URL(request.url())
    if(url.origin!==origin || /^\/api\/billing\//.test(url.pathname)){
      blocked.push(url.pathname)
      return route.abort()
    }
    if(url.pathname==='/api/billing')return route.fulfill({headers:{'X-Studio-Workspace':'fixture'},json:billing})
    return route.continue({headers:{...request.headers(),'x-studio-workspace':undefined}})
  })
  async function check(device,sandbox,expectedOffers=false,direct=false) {
    const mobile=device==='android'||device==='ios'
    const label=device+(sandbox?' private fixture':' sales off')
    billing={
      device, signedIn:true, accountEnabled:true, configured:true, tier:'free',
      accountId:'a'.repeat(32), email:'creator@example.test', deviceLimit:3, devicesUsed:1,
      workspace:{id:'a'.repeat(32),role:'owner',actions:['projects.read','projects.write']},
      sandbox, annual, annualMode:true, redeem:Object.keys(annual),
      checkouts:mobile||direct||sandbox?routes:undefined,
      // Store clients must reject even a mistakenly supplied direct URL.
      ...(mobile ? {checkout:'https://checkout.freemius.com/product/12/plan/11/',checkoutTier:'mini'} : {}),
    }
    await page.goto(origin+'/?fixture='+encodeURIComponent(label)+'#packs')
    await page.locator('.pack-store').waitFor()
    assert.equal(await page.locator('.pk-offers details > button').count(),Number(expectedOffers),label)
    await page.evaluate(()=>{location.hash='settings'})
    const settings=page.locator('.ws-settings')
    await settings.getByRole('button',{name:'Account',exact:true}).click()
    await settings.getByRole('button',{name:'Manage account'}).click()
    const plan=page.locator('dialog.billing[open]')
    await plan.locator('.plan-current').getByText('Free',{exact:true}).waitFor()
    assert.equal(await plan.getByRole('button',{name:/Freemius/i}).count(),0,label)
    assert.equal(await plan.getByRole('button',{name:/year$/}).count(),Number(expectedOffers),label)
    const buttons=plan.getByRole('button',{name:/^Review (Mini|Max|Ultimate) pricing/})
    assert.equal(await buttons.count(),direct?3:0,label)
    if(direct){
      assert.deepEqual(visited,[])
      await page.evaluate(()=>{window.open=(url)=>window.recordCheckout(url)})
      for(const tier of ['Mini','Max','Ultimate']){
        await plan.getByRole('button',{name:new RegExp('^Review '+tier+' pricing')}).click()
      }
      await page.waitForTimeout(100)
      assert.deepEqual(visited,Object.values(routes))
    }
    if(mobile)assert.equal(await plan.locator('input[type=password]').count(),0,label)
  }
  // The same synthetic offers must render in a permitted private fixture,
  // proving the absence assertions below cannot pass due to invalid data.
  await check('Web',true,true)
  for(const device of Object.values(profiles))await check(device,false)
  for(const device of ['android','ios'])await check(device,true)
  await check('Web',false,false,true)
  assert.deepEqual(blocked,[])
  console.log('Six sales-off UI profiles, two mobile sandbox exclusions and private fixture control passed.')
} finally {await browser.close()}
