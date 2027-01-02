import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
const root = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
// Open Air is included in a standalone default Free plan. For the approved
// locked-poster state, emulate an operator policy that restricts this capability
// on Free and Mini; use the real registry defaults, keeping all rights enforcement
// and data operations in the running application. Retain the original Moon
// test as independent coverage of the default motion-project entitlement.
const catalogue = JSON.parse(await readFile(new URL('../../../internal/domain/plans/catalogue.json', import.meta.url)))
const tiers = ['Free', 'Mini', 'Max', 'Ultimate']
const matrix = Object.fromEntries(tiers.map((tier, i) => [
  tier.toLowerCase(), {
    ...Object.fromEntries(catalogue.map(({key,minimum}) => [key, Number(i >= tiers.indexOf(minimum))])),
    pages: i === 0 ? 5 : 20,
    'export.pages': i === 0 ? 5 : 20,
    'video.scenes': i === 0 ? 5 : i === 3 ? 150 : 20,
    projects: 100000, queue: 10000,
  },
]))
matrix.free['template.poster.0'] = 0
matrix.mini['template.poster.0'] = 0
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const scenario of ['moon', 'poster']) for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      colorScheme: theme,
      locale: 'en-GB',
      serviceWorkers: 'block',
    })
    page.setDefaultTimeout(15000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', async (r) => {
      const url = new URL(r.request().url())
      if (url.origin !== root) return r.abort()
      if (scenario === 'poster' && url.pathname === '/api/billing' && r.request().method() === 'GET') {
        const response = await r.fetch()
        return r.fulfill({ response, json: { ...await response.json(), matrix } })
      }
      return r.continue()
    })
    const activePlan = scenario === 'poster' ? 'mini' : 'free'
    await page.addInitScript(plan => sessionStorage.setItem('social-studio.preview-plan', plan), activePlan)
    await page.goto(root + (scenario === 'poster' ? '/#home' : '/#projects'))
    await page.locator('#active-plan').filter({ hasText: scenario === 'poster' ? 'Mini' : 'Free' }).waitFor()
    const btn = (name, scope = page) => scope.getByRole('button', { name, exact: true })
    const gallery = page.locator('.official.starter-gallery')
    const preview = page.locator('dialog:has(.starter-expanded)')
    const plans = page.locator('dialog.vp-billing[open]')
    const shot = async (id) => {
      await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all([...document.querySelectorAll('.official .sh-cover img')].map(i => i.decode()))
      })
      await page.screenshot({ path: out + '/' + (scenario === 'moon' ? 'moon-' : '') + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    if (scenario === 'poster') {
      await page.locator('.home-primary').click()
      await page.locator('[data-format="posters"]').click()
      await page.locator('[data-starter="official:showcase-open-air"] .sh-open').click()
      const selected=gallery.locator('.sh-details')
      await selected.getByRole('heading',{name:'Open Air',exact:true}).waitFor()
      await selected.locator('.locked-starter').waitFor()
      assert.equal(await btn('Use starter',selected).count(),0,'Side proof must enforce actual plan before expansion')
      await btn('Expand preview',selected).click()
      await preview.getByRole('heading', {name:'Open Air', exact:true}).waitFor()
      await preview.locator('.starter-proof canvas[data-rendered]').waitFor()
      assert.match(await preview.locator('.locked-starter').innerText(), /This starter is outside your current plan/)
      assert.match(await preview.locator('.locked-starter').innerText(), /Announcement · From Max/)
      assert.equal(await btn('Use starter',preview).count(),0)
      // Keep the real locked starter facts, but remove avoidable vertical
      // whitespace from the desktop preview. Never hide policy or purchase actions.
      const metrics=await preview.evaluate(el=>{
        const box=n=>n.getBoundingClientRect()
        const dialog=box(el)
        const proof=box(el.querySelector('.starter-proof canvas[data-rendered]'))
        return {height:dialog.height,proofHeight:proof.height,clientHeight:el.clientHeight,scrollHeight:el.scrollHeight,
          controls:[...el.querySelectorAll('.locked-starter button')].map(b=>({top:box(b).top,bottom:box(b).bottom,height:box(b).height})),
          top:dialog.top,bottom:dialog.bottom}
      })
      console.log(theme,'locked poster geometry',JSON.stringify(metrics))
      assert.ok(metrics.height<=570,'Locked poster dialog must fit concise desktop composition')
      assert.ok(metrics.proofHeight>=280&&metrics.proofHeight<=365,'Real poster preview stays legible without dominating the modal')
      assert.ok(metrics.scrollHeight<=metrics.clientHeight+2,'Initial desktop preview fits without hidden overflow')
      assert.ok(metrics.controls.every(r=>r.height>=40&&r.top>=metrics.top&&r.bottom<=metrics.bottom),'Both real locked-plan actions fit inside the dialog')
      assert.equal(await preview.locator('.poster-facts li').count(),4,'All four genuine format/layer/locale/source facts remain')
    } else {
      await btn('Starters', page.locator('.ws-project')).click()
      await page.getByRole('searchbox',{ name: 'Search starters and templates' }).fill('The Moon That Almost Missed Class')
      await gallery.locator('[data-starter="official:moon"] .sh-open').click()
    }
    await btn('Compare plans', preview).waitFor()
    await shot('planlocked')
    if(scenario==='poster'){
      const licence=preview.locator('.poster-facts details')
      const structure=preview.locator('.starter-proof details')
      for(const disclosure of [licence,structure]){
        await disclosure.locator('summary').click()
        assert.ok(await disclosure.evaluate(el=>el.open),'Metadata remains available on demand')
        await disclosure.locator('summary').click()
      }
      for(const width of [320,390]){
        await page.setViewportSize({width,height:680})
        assert.ok(await preview.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Locked preview fits phone width')
        const browse=btn('Browse included starters',preview)
        await browse.scrollIntoViewIfNeeded()
        assert.ok(await browse.evaluate(el=>el.getBoundingClientRect().height>=40),'Mobile lock action still has adequate target')
        assert.equal(await btn('Use starter',preview).count(),0)
      }
      await page.setViewportSize({width:1480,height:960})
    }
    await btn('Compare plans', preview).click()
    const compact = page.locator('dialog:has(.plan-comparison)')
    await compact.locator('.vp-grid').waitFor()
    // Native starter remains open underneath for precise keyboard focus
    // restoration, but its panel and scrim must not be painted a second time.
    assert.deepEqual(await preview.evaluate(el=>({
      open:el.open,opacity:getComputedStyle(el).opacity,
      backdrop:getComputedStyle(el,'::backdrop').backgroundColor,
      blur:getComputedStyle(el,'::backdrop').backdropFilter,
    })),{open:true,opacity:'0',backdrop:'rgba(0, 0, 0, 0)',blur:'none'})
    assert.equal(await compact.evaluate(el=>getComputedStyle(el).opacity),'1')
    await page.mouse.move(10,10)
    await shot('upgrades')
    assert.equal(await compact.locator('.vp-summary').count(),4)
    assert.equal(await compact.locator('[data-active=true]').getAttribute('data-tier'),activePlan)
    assert.equal(await compact.locator('.vp-summary').evaluateAll(cards=>new Set(cards.map(el=>el.offsetTop)).size),1)
    for (const name of ['free','mini','max','ultimate']) {
      await compact.locator('[data-tier='+name+']').click()
      await compact.locator('.vp-features li').first().waitFor()
      assert.equal(await page.evaluate(()=>sessionStorage.getItem('social-studio.preview-plan')),activePlan)
    }
    await compact.locator('.vp-compare').click()
    await compact.locator('table').waitFor()
    assert.equal(await compact.locator('thead th').count(), 5)
    await page.setViewportSize({width:320,height:680})
    assert.ok(await compact.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await page.keyboard.press('Escape')
    await compact.waitFor({state:'hidden'})
    assert.ok(await btn('Compare plans',preview).evaluate(el=>el===document.activeElement))
    assert.equal(await preview.evaluate(el=>getComputedStyle(el).opacity),'1')
    assert.ok(await preview.evaluate(el=>el.open),'Closing comparison restores the same starter')

    await page.setViewportSize({width:1480,height:960})
    await btn('Compare plans',preview).click()
    await btn('Manage plan',compact).click()
    await plans.locator('.vp-grid').waitFor()
    await plans.locator('.vp-compare').click()
    await plans.locator('table').waitFor()
    assert.equal(await plans.locator('thead th').count(),5)
    await page.keyboard.press('Escape')
    await plans.waitFor({ state: 'hidden' })
    await btn('Browse included starters', preview).click()
    await preview.waitFor({ state: 'hidden' })
    if (scenario === 'poster') {
      // The current official poster inventory shares template.poster.0.
      // Under this operator policy the Posters collection is entirely locked;
      // the honest included-results state is empty, unlike the Moon test.
      await btn('Show all starters', gallery).waitFor()
      await gallery.getByText('No matching templates.', {exact:true}).waitFor()
      assert.equal(await gallery.locator('.sh-open').count(),0)
      await btn('Show all starters',gallery).click()
      await gallery.locator('[data-starter="official:showcase-open-air"] .sh-open').waitFor()
    } else {
      await gallery.locator('.sh-open').first().click()
      await btn('Use starter', preview).waitFor()
      assert.equal(await btn('Use starter', preview).isDisabled(), false)
      await page.keyboard.press('Escape')
    }
    assert.deepEqual(await (await page.request.get(root + '/api/projects')).json(), [])
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
