import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { seedDesign } from '../helpers/bundled-design.mjs'
import { projectInput,envelope } from '../helpers/native.mjs'
import { unzipSync } from 'fflate'
const root = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      colorScheme: theme,
      locale: 'en-GB',
      serviceWorkers: 'block',
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(15000)
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === root ? r.continue() : r.abort(),
    )
    const gallery = page.locator('.starter-gallery.official')
    const dialog = page.getByRole('dialog')
    const btn = (name, scope = page) => scope.getByRole('button', { name, exact: true })
    const tile = gallery.locator('[data-starter="official:showcase-coastal-forms"] .sh-open')
    const shot = async (id) => {
      // decode() can reject before lazy loading starts after navigation.
      // Wait for real pixels on the current tiles, then require valid decoding.
      await page.waitForFunction(() => {
        const covers = [...document.querySelectorAll('.official .sh-cover img')]
        return covers.length > 0 && covers.every(i => i.complete && i.naturalWidth > 0)
      })
      await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all(
          [...document.querySelectorAll('.official .sh-cover img')].map((i) => i.decode()),
        )
      })
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    const project=await seedDesign(page,root,theme==='light'?'field':'clay')
    const library=page.locator('.ws-project')
    await btn('Options for '+project.name,library).click()
    await btn('Save as template',dialog).click()
    await btn('Starters', library).click()
    await tile.waitFor()
    await shot('projectStarters')
    await tile.click()
    await dialog.locator('.starter-proof canvas[data-rendered]').waitFor()
    await shot('starterpreview')
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    const query=library.getByRole('searchbox',{name:'Search starters and templates'})
    const source=library.getByLabel('Starter collection',{exact:true})
    const kind=library.getByLabel('Starter format',{exact:true})
    assert.equal(await library.getByRole('searchbox').count(),1)
    await query.fill('Coastal Forms')
    await tile.waitFor()
    assert.equal(await gallery.locator('.sh-tile').count(),1)
    assert.equal(await library.locator('.ws-open').count(),0)
    await kind.selectOption('book')
    await tile.waitFor({state:'detached'})
    await source.selectOption('mine')
    await kind.selectOption('all')
    await query.fill(project.name)
    await library.locator('.ws-open').filter({hasText:project.name}).waitFor()
    assert.equal(await gallery.count(),0)
    await source.selectOption('installed')
    await library.getByText('No matching installed starters.').waitFor()
    const original=await (await page.request.get(root+'/api/projects/'+project.id)).json()
    const input=projectInput(original)
    const {projectType}=JSON.parse(Buffer.from(unzipSync(input.buffer)['manifest.json']))
    const path='projects/starter.verso'
    const pack={name:'Fieldwork.versopack',mimeType:'application/vnd.verso.pack+zip',buffer:envelope({
      format:'verso.pack',packId:'local.fieldwork',name:'Fieldwork',
      packKind:'starter-projects',releaseStatus:'local',visibility:'local',catalogs:[],
      projects:[{path,starterId:'local.fieldwork',projectType,locales:['en','fr']}],
    },{[path]:input.buffer})}
    await btn('Import starter',library).click()
    const picking=page.waitForEvent('filechooser')
    await btn('Choose file',dialog).click()
    await (await picking).setFiles(pack)
    await btn('Install starters',dialog).click()
    await dialog.waitFor({state:'hidden'})
    await page.goto(root+'/#projects')
    await btn('Starters',library).click()
    await source.selectOption('installed')
    const installed=library.locator('.ml-portable summary').filter({hasText:project.name}).first()
    await query.fill('nonexistent title')
    await library.getByText('No matching installed starters.').waitFor()
    await query.fill(project.name)
    await kind.selectOption(projectType)
    await installed.click()
    await library.getByText(/Archive verified/).waitFor()
    assert.deepEqual(await (await page.request.get(root+'/api/projects/'+project.id)).json(),original)
    await btn('Reset',library.locator('.starter-bar')).click()
    assert.equal(await query.inputValue(),'')
    await tile.waitFor()
    await page.setViewportSize({width:320,height:680})
    assert.ok(await library.locator('.starter-bar').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await page.setViewportSize({width:1480,height:960})
    await page.goto(root + '/#create')
    await btn('Official projects').click()
    await tile.waitFor()
    await shot('templates')
    const filters = btn('Filters', gallery)
    await filters.click()
    const format = dialog.getByLabel('Format', { exact: true })
    await format.selectOption('carousels')
    await shot('templatefilter')
    await btn('Cancel', dialog).click()
    await tile.waitFor()
    await filters.click()
    await format.selectOption('carousels')
    await btn('Show starters', dialog).click()
    assert.equal(await tile.count(), 0)
    await filters.click()
    await btn('Reset', dialog).click()
    assert.equal(await format.inputValue(), '')
    await btn('Show starters', dialog).click()
    await tile.waitFor()
    await gallery.getByRole('searchbox').fill('Coastal Forms')
    assert.equal(await gallery.locator('.sh-tile').count(), 1)
    await gallery.getByRole('searchbox').clear()
    await page.goto(root + '/#home')
    await page.locator('.home-primary').click()
    await page.locator('[data-format="posters"]').click()
    await tile.waitFor()
    await page.mouse.move(1,1)
    await page.locator('.toast').waitFor({state:'hidden'})
    await shot('create')
    if(projectType==='poster') {
      const installed=page.getByRole('searchbox',{name:'Search installed starters'})
      await installed.waitFor()
      const end=await gallery.evaluate(el=>el.getBoundingClientRect().bottom)
      assert.ok((await installed.boundingBox()).y>=end-1)
    }else assert.equal(await page.getByRole('searchbox',{name:'Search installed starters'}).count(),0)
    const featured=gallery.locator('.sh-featured .sh-tile')
    const more=gallery.locator('.sh-more .sh-tile')
    assert.equal(await featured.count(),5)
    assert.equal(await more.count(),4)
    assert.ok(await more.locator('.sh-cover img').evaluateAll(covers=>
      covers.every(img=>img.clientHeight<=img.parentElement.clientHeight+1)))
    assert.equal(await featured.evaluateAll(cards=>new Set(cards.map(c=>c.offsetTop)).size),1)
    await more.last().locator('.sh-open').click()
    await dialog.locator('.starter-proof canvas[data-rendered]').waitFor()
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    await btn('Next results',gallery).click()
    assert.equal(await tile.count(),0)
    await btn('Previous results',gallery).click()
    await tile.waitFor()
    await filters.click()
    await dialog.getByLabel('Language',{exact:true}).selectOption('fr')
    await btn('Cancel',dialog).click()
    await tile.waitFor()
    await gallery.getByRole('searchbox').fill('Coastal Forms')
    assert.equal(await gallery.locator('.sh-tile').count(),1)
    assert.equal(await more.count(),0)
    await gallery.getByRole('searchbox').clear()
    await btn('Content wizard').click()
    await page.locator('.cw-shell').waitFor()
    await btn('Close wizard').click()
    await btn('Blank poster').click()
    await page.locator('.pe-board canvas[width="1080"][height="1350"]').first().waitFor()
    await page.goto(root+'/#home')
    await page.locator('.home-primary').click()
    await page.locator('[data-format="posters"]').click()
    await tile.click()
    const saved = page.waitForResponse(
      (r) => r.request().method() === 'PUT' && r.url().includes('/api/projects/') && r.request().postData()?.includes('Coastal Forms'),
    )
    await btn('Use starter', dialog).click()
    const response = await saved
    assert.ok(response.ok())
    const { id } = await response.json()
    const copy = await (await page.request.get(root + '/api/projects/' + id)).json()
    assert.ok(copy.pages[0].layers?.length)
    await page.locator('.pe-board canvas').first().waitFor()
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
