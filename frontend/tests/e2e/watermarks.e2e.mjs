import { createProject } from '../../src/features/projects/model.ts'
import { chromium } from 'playwright'
import { readFile, mkdir } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import assert from 'node:assert/strict'
const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/watermarks'
await mkdir(out, {recursive:true})
const browser = await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined})
const page = await browser.newPage({viewport:{width:1380,height:906}, acceptDownloads:true})
page.setDefaultTimeout(8000)
const errors = []
page.on('pageerror', e => errors.push(e.message))
let tier = 'mini'
await page.route('**/api/billing**', route => route.fulfill({
  json: {tier, configured:true, activated:tier !== 'free', sandbox:true},
}))
const button = (name, el = page) => el.getByRole('button',{name,exact:true})
const click = (name, el) => button(name, el).click()
const panel = page.locator('dialog.wm-panel')
const checkbox = panel.getByLabel('Show Verso')
const brand = panel.getByLabel('Brand name')
const save = () => click('Save watermarks',panel)
const shot = async name => {
  await page.evaluate(()=>document.fonts.ready)
  await page.screenshot({path:out+'/'+name+'.png'})
}
const settings = async () => {
  await page.goto(base + '/#settings')
  await click('Preferences', page.locator('.ws-settings'))
  await click('Edit watermarks')
  await button('Save watermarks').waitFor()
}
const open = async () => {
  await page.goto(base + '/#canvas')
  await click('Export')
  await page.locator('.export-design[open]').waitFor()
}
const download = async (kind = 'PNG') => {
  const dlg = page.locator('.export-design[open]')
  await dlg.locator('.types button').filter({hasText:kind}).first().click()
  const pending = page.waitForEvent('download')
  await dlg.locator('button.gold').click()
  return readFile(await (await pending).path())
}
const pixels = async file => page.evaluate(async src => {
  const im = new Image()
  im.src = 'data:image/png;base64,' + src
  await im.decode()
  const cv = document.createElement('canvas')
  const {width:w,height:h} = im
  cv.width = w
  cv.height = h
  const c = cv.getContext('2d')
  c.drawImage(im,0,0)
  return [[0,0],[w-400,0],[0,h-150],[w-400,h-150]].map(([x,y]) => {
    const bytes = c.getImageData(x,y,400,150).data
    return bytes.reduce((sum,v) => sum + v,0)
  })
},Buffer.from(file).toString('base64'))
try {
  const original = createProject()
  assert.ok((await page.request.put(base+'/api/projects/'+original.id, { data: original })).ok())
  await settings()
  assert.ok(await checkbox.isEnabled())
  await checkbox.uncheck()
  await click('Where will marks appear?')
  const pop = page.getByRole('dialog',{name:'Where will marks appear?'})
  await pop.waitFor()
  assert.ok(await pop.evaluate(el => {
    const { top, bottom } = el.getBoundingClientRect()
    const last = el.lastElementChild.getBoundingClientRect()
    return top >= 0 && bottom <= innerHeight && bottom - last.bottom < 5
  }), 'Short help panels fit their content and stay inside the viewport')
  await shot('help')
  await page.keyboard.press('Escape')
  await pop.waitFor({state:'hidden'})
  assert.ok(await button('Where will marks appear?').evaluate(b => b === document.activeElement))
  await save()
  await open()
  const clean = await pixels(await download())
  await settings()
  await brand.fill('Atelier Lomé')
  await panel.locator('input[type=file]').setInputFiles('public/icon.png')
  await button('Replace logo').waitFor()
  await panel.getByLabel('Brand position').selectOption('tl')
  await shot('workspace')
  await save()
  await open()
  const custom = await pixels(await download())
  assert.notEqual(custom[0], clean[0])
  assert.deepEqual(custom.slice(1),clean.slice(1))
  await open()
  await click('This project')
  await panel.getByLabel('Use workspace brand').uncheck()
  await brand.fill('Work in progress')
  await panel.getByLabel('Brand position').selectOption('br')
  await shot('project')
  await page.setViewportSize({width:360,height:800})
  assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth+1))
  await shot('phone')
  await save()
  await page.setViewportSize({width:1380,height:906})
  const single = await pixels(await download())
  assert.deepEqual(single.slice(0,3),clean.slice(0,3))
  assert.notEqual(single[3], clean[3])
  await open()
  const zip = unzipSync(await download('carousel'))
  assert.deepEqual(await pixels(zip['01.png']),single)
  await settings()
  assert.equal(await brand.inputValue(),'Atelier Lomé')
  await click('Cancel',panel)
  tier = 'free'
  await page.reload()
  await settings()
  assert.ok(await checkbox.isDisabled() && await checkbox.isChecked())
  await shot('required')
  await click('Cancel',panel)
  await open()
  const free = await pixels(await download())
  assert.notEqual(free[2],single[2], 'required Studio mark shifts clear of the project mark')
  assert.equal(free[3],single[3])
  assert.deepEqual(errors,[])
  console.log('Paid opt-out, workspace logo, project override, help focus, phone width, PNG, ZIP and downgrade pixels passed.')
} catch (error) {
  await shot('failure')
  console.error((await page.locator('body').innerText()).slice(-440),errors)
  throw error
} finally {await browser.close()}
