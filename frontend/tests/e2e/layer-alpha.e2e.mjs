// Run with a fresh profile. Fixtures contain transparent, half-opaque and solid areas.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { unzipSync } from 'fflate'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
page.setDefaultTimeout(20000)
const errors = []
page.on('pageerror', error => errors.push(error.message))
const click = (name, root = page) => root.getByRole('button', { name, exact: true }).first().click()
const board = page.locator('.pe-board canvas[width="1080"]').first()
const source = page.locator('.photo-source img')
const gallery = page.locator('.sv-gallery')
const images = doc => doc.pages[0].layers.filter(l => l.kind === 'image').map(l => l.photo)
async function fixture(kind, opaque = false) {
  const data = await page.evaluate(({ kind, opaque }) => {
    const c = document.createElement('canvas')
    c.width = 160
    c.height = 120
    const ctx = c.getContext('2d')
    if (opaque) ctx.fillRect(0, 0, 160, 120)
    ctx.fillStyle = 'rgba(55,200,60,.5)'
    ctx.fillRect(40, 0, 60, 120)
    ctx.fillStyle = kind === 'webp' ? '#ef1942' : '#1257de'
    ctx.fillRect(100, 0, 60, 120)
    return c.toDataURL('image/' + kind)
  }, {kind, opaque})
  assert.ok(data.startsWith('data:image/' + kind + ';'))
  return { name: 'private-cutout.' + kind, mimeType: 'image/' + kind, buffer: Buffer.from(data.split(',')[1], 'base64') }
}
async function upload(file) {
  await click('Media', page.locator('.sv-band'))
  await gallery.locator('.object-panel input[type=file]').setInputFiles(file)
  await gallery.waitFor({state:'hidden'})
  await click('Image source')
  await source.waitFor()
}
async function checkAlpha() {
  const samples = await source.evaluate(async img => {
    await img.decode()
    const ctx = new OffscreenCanvas(160,120).getContext('2d')
    ctx.drawImage(img,0,0)
    return [10,70,145].map(x=>ctx.getImageData(x,50,1,1).data[3])
  })
  assert.deepEqual(samples,[0,128,255])
  const data = await source.getAttribute('src')
  assert.ok(data.startsWith('data:image/png;base64,'))
  return data
}
try {
  await page.goto(url + '/#create')
  await click('Blank post')
  await page.locator('.sv-modes [data-stage="design"]').click()
  await board.waitFor()
  await click('Media', page.locator('.sv-band'))
  await gallery.locator('.object-panel input[type=file]').setInputFiles({
    name:'invalid.png', mimeType:'image/png', buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
  })
  await page.getByText('Choose a valid JPEG, PNG or WebP image.',{exact:true}).first().waitFor()
  assert.equal(await page.locator('.hit[aria-label="Image"]').count(),0)
  await page.keyboard.press('Escape')
  await gallery.waitFor({state:'hidden'})
  const webp = await fixture('webp')
  await upload(webp)
  const first = await checkAlpha()
  // Check the actual composite too. The clean page must remain visible on
  // the left, blend in the middle and disappear under the solid red area.
  await page.waitForFunction(() => {
    const board = document.querySelector('.pe-board canvas[width="1080"]')
    if (!board) return false
    const c = board.getContext('2d')
    const rgb = x => [...c.getImageData(x*board.width,.46*board.height,1,1).data].slice(0,3)
    const background = rgb(.22), clear = rgb(.36), blend = rgb(.49), red = rgb(.64)
    return red[0] > 160 && red[1] < 100 && clear.every((v,i)=>v === background[i]) &&
      blend[0] > 100 && blend[0] < 190 && blend[1] > 180
  })
  await click('Replace image')
  await click('My uploads')
  await page.getByLabel('Upload images',{exact:true}).setInputFiles(await fixture('png'))
  await click('Choose image')
  await page.waitForFunction(before => {
    const img = document.querySelector('.photo-source img')
    return img && img.src !== before
  }, first)
  const png = await checkAlpha()
  await upload(webp)
  assert.equal(await checkAlpha(), first)
  await upload(await fixture('png',true))
  assert.match(await source.getAttribute('src'), /^data:image\/jpeg;base64,/)
  await saveLocal(page, false)
  const [row] = await (await page.request.get(url+'/api/projects')).json()
  const doc = await (await page.request.get(url+'/api/projects/'+row.id)).json()
  assert.deepEqual(images(doc).slice(0,2),[png,first])
  assert.equal(images(doc).length,3)
  assert.ok(!JSON.stringify(doc).includes('private-cutout'))
  await page.reload()
  await board.waitFor()
  await page.getByTitle('Export',{exact:true}).first().click()
  const sheet = page.locator('dialog.poster-output')
  await click('Save .verso copy', sheet)
  await sheet.getByRole('checkbox', { name: /permission/ }).check()
  const [download] = await Promise.all([page.waitForEvent('download'),click('Save .verso copy',sheet)])
  const bytes = await readFile(await download.path())
  const archived = JSON.parse(Buffer.from(unzipSync(bytes)['project.json']))
  assert.deepEqual(images(archived), images(doc))
  await page.goto(url + '/#home')
  await click('Open file')
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'),click('Choose file')])
  await chooser.setFiles({
    name:'layers.verso', mimeType:'application/zip', buffer:bytes,
  })
  await click('Import a copy')
  await board.waitFor()
  const imported = (await (await page.request.get(url+'/api/projects')).json()).find(r=>r.id!==row.id)
  assert.ok(imported)
  assert.deepEqual(images(await (await page.request.get(url+'/api/projects/'+imported.id)).json()), images(doc))
  assert.deepEqual(errors,[])
  console.log('Direct WebP, library PNG replacement, opacity, JPEG fallback, save, reload and portable reimport passed.')
} finally {
  await browser.close()
}
