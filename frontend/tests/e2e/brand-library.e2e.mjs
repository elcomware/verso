import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { seedDesign } from '../helpers/bundled-design.mjs'
import { saveLocal } from '../helpers/save-local.mjs'
import { contrast } from '../../src/features/brand/brand.ts'
const root = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      colorScheme: theme,
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      serviceWorkers: 'block',
    })
    page.setDefaultTimeout(18000)
    const btn = (name, scope = page) => scope.getByRole('button', { name, exact: true })
    const dialog = page.getByRole('dialog')
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === root ? r.continue() : r.abort(),
    )
    const doc = await seedDesign(page, root, theme === 'light' ? 'field' : 'clay')
    const load = async () => (await page.request.get(root + '/api/projects/' + doc.id)).json()
    const original = await load()
    await page.goto(root + '/#brand')
    await btn('New kit').click()
    await dialog.getByLabel('Kit name').fill('Studio Fern')
    await shot('brand-new')
    await btn('Cancel', dialog).click()
    assert.equal(await btn('Studio Fern').count(), 0)
    await btn('New kit').click()
    await dialog.getByLabel('Kit name').fill('Studio Fern')
    await btn('Create kit', dialog).click()
    await btn('Studio Fern').waitFor()
    await btn('Edit palette').click()
    await dialog.getByLabel('Hex value').fill('#124738')
    await btn('Add colour', dialog).click()
    await dialog.getByLabel('Colour name').fill('Sunlight')
    await dialog.getByLabel('Hex value').fill('#F9C65A')
    assert.equal(await dialog.getByLabel('Green',{exact:true}).inputValue(),'198')
    await dialog.getByLabel('Red',{exact:true}).fill('196')
    assert.equal(await dialog.getByLabel('Hex value').inputValue(),'#C4C65A')
    await dialog.getByLabel('Blue',{exact:true}).fill('106')
    assert.equal(await dialog.getByLabel('Hex value').inputValue(),'#C4C66A')
    assert.equal(await btn('Sunlight',dialog).locator('small').innerText(),'#C4C66A')
    const paletteContrast=dialog.getByRole('status',{name:'Palette contrast',exact:true})
    const inkRatio=contrast('#C4C66A','#124738')
    const paperRatio=contrast('#C4C66A','#FAF9F6')
    await paletteContrast.locator('[data-pair=ink]').getByText('On ink · '+inkRatio.toFixed(2)+':1',{exact:true}).waitFor()
    await paletteContrast.locator('[data-pair=paper]').getByText('On paper · '+paperRatio.toFixed(2)+':1',{exact:true}).waitFor()
    assert.match(await paletteContrast.locator('[data-pair=ink]').innerText(),inkRatio>=4.5?/Meets 4.5:1/:/Below 4.5:1/)
    assert.match(await paletteContrast.locator('[data-pair=paper]').innerText(),paperRatio>=4.5?/Meets 4.5:1/:/Below 4.5:1/)
    await dialog.locator('.ss-spectrum>summary').click()
    await dialog.locator('.ss-spectrum-precision>summary').click()
    assert.ok(await dialog.getByLabel('Sunlight · Saturation').isVisible())
    await dialog.locator('.ss-spectrum-precision>summary').click()
    await shot('brand-palette')
    await page.setViewportSize({width:390,height:844})
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await btn('Save palette',dialog).scrollIntoViewIfNeeded()
    assert.ok(await btn('Save palette',dialog).isVisible())
    await page.setViewportSize({width:1480,height:960})
    await btn('Save palette', dialog).click()
    await dialog.waitFor({ state: 'hidden' })
    await page.reload()
    await btn('Studio Fern').click()
    await btn('Edit palette').click()
    assert.ok(await dialog.getByRole('button', { name: 'Sunlight' }).isVisible())
    await btn('Sunlight', dialog).click()
    assert.equal(await dialog.getByLabel('Hex value').inputValue(),'#C4C66A')
    await btn('Remove colour', dialog).click()
    await btn('Cancel', dialog).click()
    await btn('Manage fonts').click()
    await btn('Browse fonts',dialog).first().click()
    await page.getByLabel('Search fonts').fill('Inter')
    await btn('Close fonts').click()
    await dialog.getByLabel('Display title',{exact:true}).selectOption('DM')
    await btn('Apply fonts',dialog).click()
    await btn('Manage media').click()
    for(const name of ['Light & shadow','First light','In the making','Quiet retreat'])
      await btn(name,dialog).click()
    await btn('Apply photos',dialog).click()
    await btn('Save kit').click()
    await btn('Save kit').waitFor({state:'hidden'})
    await page.reload()
    await btn('Studio Fern').click()
    await page.locator('.kit-photos img').nth(3).waitFor()
    await btn('Manage fonts').click()
    assert.equal(await dialog.getByLabel('Display title',{exact:true}).inputValue(),'DM')
    await btn('Cancel',dialog).click()
    await page.locator('.ss-body').evaluate(e=>e.scrollTop=0)
    await shot('brand-custom')
    assert.deepEqual(await load(), original)
    await btn('Apply to project').click()
    await dialog.getByRole('combobox', { name: 'Project', exact: true }).selectOption(doc.id)
    await page.locator('.kit-preview canvas').waitFor()
    await shot('brand-apply')
    await btn('Cancel', dialog).click()
    assert.deepEqual(await load(), original)
    await btn('Apply to project').click()
    await dialog.getByRole('combobox', { name: 'Project', exact: true }).selectOption(doc.id)
    await btn('Apply kit', dialog).click()
    await page.locator('.pe-board canvas').first().waitFor()
    await saveLocal(page).catch(async (e) => {
      console.error((await page.locator('body').innerText()).slice(0, 300), errors)
      throw e
    })
    const changed = await load()
    assert.equal(changed.pages[0].brand.name, 'Studio Fern')
    assert.equal(changed.pages[0].brand.ink, '#124738')
    assert.equal(changed.id, original.id)
    await page.getByTitle('Undo', { exact: true }).first().click()
    await saveLocal(page).catch(async (e) => {
      console.error((await page.locator('body').innerText()).slice(0, 300), errors)
      throw e
    })
    assert.deepEqual((await load()).pages, original.pages)
    // Save a copy of the actual bundled Maison Ora sample rather than imitate
    // the private reference brand. Preserve editable wordmark and palette.
    await page.goto(root+'/#brand')
    await btn('Workspace default').click()
    await btn('New kit').click()
    await dialog.getByLabel('Kit name').fill('Maison Ora')
    await dialog.getByLabel('Copy · Maison Ora').check()
    await btn('Create kit',dialog).click()
    await btn('Maison Ora').waitFor()
    await btn('Manage fonts').click()
    await btn('Apply fonts',dialog).click()
    await btn('Manage media').click()
    for(const name of ['Coastal forms','Quiet retreat','In the making','Light & shadow'])await btn(name,dialog).click()
    await btn('Apply photos',dialog).click()
    await btn('Save kit').click()
    await btn('Save kit').waitFor({state:'hidden'})
    await page.reload()
    await btn('Maison Ora').click()
    await page.mouse.move(1,1)
    const activeKit=page.locator('.kit-list button[aria-pressed=true]')
    assert.equal(await activeKit.innerText(),'Maison Ora')
    const activeStyle=await activeKit.evaluate(el=>{
      const s=getComputedStyle(el)
      return {left:s.borderBottomLeftRadius,right:s.borderBottomRightRadius,bottom:s.borderBottomWidth,
        fill:s.backgroundColor,indicator:s.borderBottomColor,colour:s.color}
    })
    assert.deepEqual(activeStyle,{left:'0px',right:'0px',bottom:'2px',fill:'rgba(0, 0, 0, 0)',indicator:activeStyle.colour,colour:activeStyle.colour})
    await page.locator('.kit-photos img').nth(3).waitFor()
    await page.locator('.bv-swatches button').nth(4).waitFor()
    await btn('Manage fonts').click()
    assert.equal(await dialog.getByLabel('Display title',{exact:true}).inputValue(),'CormorantGaramond')
    assert.equal(await dialog.getByLabel('Body',{exact:true}).inputValue(),'DM')
    await btn('Cancel',dialog).click()
    await page.locator('.ss-body').evaluate(e=>e.scrollTop=0)
    await page.locator('.toast').waitFor({state:'hidden'})
    const photos=page.locator('.kit-photos .kit-photo-grid > img')
    assert.equal(await photos.count(),4)
    await photos.evaluateAll(images=>Promise.all(images.map(image=>image.decode())))
    const desktopFit=await page.evaluate(()=>{
      const body=document.querySelector('.ss-body.ss-brand')
      const boundary=body.getBoundingClientRect()
      const targets=[...document.querySelectorAll('.kit-photos .kit-photo-grid > img'),document.querySelector('.bv-live .kit-apply')]
      return targets.map(el=>{
        const box=el.getBoundingClientRect()
        return {name:el.getAttribute('alt')||el.textContent.trim(),top:box.top,bottom:box.bottom,
          within:box.height>0&&box.top>=Math.max(0,boundary.top)-1&&box.bottom<=Math.min(innerHeight,boundary.bottom)+1&&
            box.x>=boundary.x&&box.right<=boundary.right+1,
          hit:el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))}
      })
    })
    assert.equal(desktopFit.length,5)
    assert.ok(desktopFit.every(item=>item.within&&item.hit),'Initial desktop kit must expose all four photos and Apply to project: '+JSON.stringify(desktopFit))
    await shot('brand')
    assert.deepEqual((await load()).pages, original.pages)
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
