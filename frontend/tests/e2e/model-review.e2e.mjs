import { removeTestOriginals } from '../helpers/missing-originals.mjs'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { saveLocal } from '../helpers/save-local.mjs'
const out = process.env.STUDIO_RESULTS
const base = 'http://127.0.0.1:' + process.env.STUDIO_PORT
await mkdir(out, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER || undefined,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      colorScheme: theme,
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      serviceWorkers: 'block',
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(18000)
    await page.route('**/*', (r) =>
      r
        .request()
        .url()
        .startsWith(base + '/')
        ? r.continue()
        : r.abort(),
    )
    const button = (name, root = page) => root.getByRole('button', { name, exact: true }).first()
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    await page.goto(base + '/#videos')
    await button('Blank video', page.locator('.new-title')).click()
    await page.locator('.sv-modes [data-stage="video"]').click()
    await page.locator('.vm-modes [data-mode="3d"]').click()
    const input = page.locator('input[accept=".glb,.gltf"]')
    const dialog = page.getByRole('dialog', { name: 'Import a 3D model' })
    const object = page.locator('.model-controls small').filter({ hasText: 'Object · no skin' })
    const character = page.locator('.model-controls small').filter({ hasText: 'Skinned mesh' })
    await input.setInputFiles('tests/fixtures/growth.glb')
    await button('Add model', dialog).click({ timeout: 7000 })
    await object.waitFor()
    await input.setInputFiles('tests/fixtures/greeter.glb')
    await dialog.locator('img').waitFor()
    await dialog.getByLabel('View', { exact: true }).selectOption('45')
    await dialog.locator('img').waitFor()
    if(theme==='dark'){
      assert.equal(await dialog.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(35, 39, 39)')
      assert.equal(await dialog.getByLabel('View',{exact:true}).evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(48, 53, 52)')
    }
    const proof=dialog.locator('.vm-model-proof')
    assert.match(await proof.evaluate(el=>getComputedStyle(el).backgroundImage),/rgb\(136, 137, 134\).*rgb\(237, 237, 235\)/)
    assert.ok(await proof.locator('img').evaluate(async img=>{await img.decode();return img.naturalWidth>0&&getComputedStyle(img).filter==='none'}))
    await shot('video-model')
    await button('Cancel', dialog).click()
    await object.waitFor()
    await input.setInputFiles({
      name: 'broken.glb',
      mimeType: 'model/gltf-binary',
      buffer: Buffer.from('bad'),
    })
    await page.locator('.model-controls [role=alert]').waitFor()
    assert.equal(await dialog.count(), 0)
    await object.waitFor()
    await input.setInputFiles('tests/fixtures/greeter.glb')
    await button('Replace model', dialog).click()
    await character.waitFor()
    await button('Undo').click()
    await object.waitFor()
    await button('Redo').click()
    await character.waitFor()
    await saveLocal(page, false)
    await removeTestOriginals(page)
    await page.reload()
    await page.locator('.pm-root').waitFor()
    await page.getByTitle('Export', { exact: true }).first().click()
    const missing = page.getByRole('dialog', { name: 'Missing media' })
    const locate = async (name) => {
      const picker = page.waitForEvent('filechooser')
      await button('Locate file', missing).click()
      await (await picker).setFiles('tests/fixtures/' + name + '.glb')
    }
    await locate('growth')
    await missing.getByRole('alert').filter({ hasText: 'exact original' }).waitFor()
    await locate('greeter')
    const match = page.getByRole('dialog', { name: 'Locate missing media' })
    await match.locator('img').waitFor()
    await button('Relink file', match).click()
    await page.locator('dialog.export-design').getByTitle('Close export').click()
    await page.locator('.vm-modes [data-mode="3d"]').click()
    await character.waitFor()
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
