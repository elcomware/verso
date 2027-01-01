import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const root = 'http://127.0.0.1:' + process.env.STUDIO_PORT + '/'
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light','dark']) {
    const page = await browser.newPage({ viewport:{width:1480,height:960}, deviceScaleFactor:2,
      colorScheme:theme, serviceWorkers:'block', locale:'en-GB' })
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/*', route => route.request().url().startsWith(root) ? route.continue() : route.abort())
    const btn = (name, scope=page) => scope.getByRole('button',{name,exact:true})
    const input = page.locator('.ft input')
    const search = async text => {
      await page.keyboard.press('Control+k')
      await input.fill(text)
    }
    const trigger = btn('Search Verso Ctrl K')
    await page.goto(root+'#home')
    if (theme==='light') {
      const saved = page.waitForResponse(r => r.request().method()==='PUT' && r.url().includes('/api/projects/'))
      await page.locator('.home-tile').first().click()
      assert.ok((await saved).ok())
      await page.locator('.pe-board canvas').first().waitFor()
      await page.goto(root+'#home')
      await page.reload()
    }
    const title = await page.locator('.home-record b').first().innerText()
    await trigger.click()
    await btn('Favourite '+title).click()
    await input.focus()
    await input.press('ArrowDown')
    assert.equal(await page.locator('.ft-option[data-current=true] .ft-run').getAttribute('aria-label'),'New content')
    await input.press('ArrowUp')
    const headings=await page.locator('.ft-heading').allTextContents()
    assert.equal(headings.length,new Set(headings).size,'One heading per discovery group')
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({path:out+'/search-'+theme+'.png',animations:'disabled'})
    await input.press('Escape')
    await page.locator('.ssearch:focus').waitFor()
    await search('Settings')
    await input.press('Enter')
    await page.waitForURL(root+'#settings')
    await search('Quiet retreat')
    await btn('Quiet retreat').click()
    await page.locator('img.ml-zoom[alt="Quiet retreat"]').waitFor()
    await page.keyboard.press('Escape')
    await page.getByLabel('Upload images',{exact:true}).setInputFiles({
      name:'Façade privée.jpg',mimeType:'image/jpeg',
      buffer:await readFile('../assets/builtin/images/photographs/facade.jpg')
    })
    await page.getByRole('dialog').getByRole('checkbox').check()
    await btn('Import 1 file').click()
    await page.getByRole('dialog').waitFor({state:'hidden'})
    await search('facade privee')
    await btn('Façade privée',page.locator('.ft')).click()
    await page.locator('img.ml-zoom[alt="Façade privée"]').waitFor()
    await page.keyboard.press('Escape')
    await page.setViewportSize({width:320,height:680})
    await search(title)
    await page.locator('.ft-option[data-current=true]').waitFor()
    assert.ok(await page.locator('.ft').evaluate(e=>e.scrollWidth<=e.clientWidth+1))
    await input.press('Enter')
    await page.locator('.pe-board canvas').first().waitFor()
    await page.route(root+'api/billing', async route => {
      const response = await route.fetch()
      const plan = await response.json()
      const id = 'a'.repeat(32)
      return route.fulfill({headers:{"X-Studio-Workspace":response.headers()["x-studio-workspace"]},
        json:{...plan, signedIn:true, accountEnabled:true, accountId:id,
          workspace:{id,role:'editor',actions:['projects.read','projects.write']}}})
    })
    await page.goto(root+'?limited#home')
    await page.locator('.folio-home').waitFor()
    await search('')
    for (const name of ['Media library','Planner','Find free images']) {
      assert.equal(await btn(name,page.locator('.ft')).count(),0)
    }
    await input.fill('facade privee')
    await page.locator('.ft-list p').waitFor()
    for (const key of ['ArrowUp','ArrowDown','Enter']) await input.press(key)
    assert.equal(await page.locator('.ft-run').count(),0)
    await input.fill('Settings')
    await input.press('Enter')
    await page.waitForURL(/#settings$/)
    assert.deepEqual(errors,[])
    console.log(theme,'project, settings, included image, upload and keyboard passed')
    await page.close()
  }
} finally {await browser.close()}
