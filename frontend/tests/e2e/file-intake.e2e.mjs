import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright'
import { seedDesign } from '../helpers/bundled-design.mjs'
import { projectInput, versopack } from '../helpers/native.mjs'
const root = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const palette = Buffer.from('{"ink":"#111111","paper":"#ffffff","accent":"#abcd00"}')
const asset = {
  id: 'ink',
  type: 'palette',
  mime: 'application/json',
  file: 'colors.json',
  sha256: createHash('sha256').update(palette).digest('hex'),
  names: { en: 'Ink', fr: 'Encre' },
  keywords: { en: ['blue'], fr: ['bleu'] },
  dependencies: [],
  category: 'Print',
}
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      locale: 'en-GB',
      colorScheme: theme,
      serviceWorkers: 'block',
    })
    page.setDefaultTimeout(18000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === root ? r.continue() : r.abort(),
    )
    const btn = (name, scope = page) => scope.getByRole('button', { name, exact: true })
    const dialog = page.getByRole('dialog')
    const choose = async (file, name = 'Open file') => {
      if (name === 'Open file') {
        await btn(name).click()
        name = 'Choose file'
        await btn(name, dialog).waitFor()
        await shot('file')
      }
      const wait = page.waitForEvent('filechooser')
      await btn(name, dialog).click()
      const picker = await wait
      assert.match(await picker.element().getAttribute('accept'), /\.verso,\.versopack/)
      await picker.setFiles(file)
    }
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    const doc = await seedDesign(page, root, theme === 'light' ? 'field' : 'clay')
    const load = async (path = '') => (await page.request.get(root + '/api/projects' + path)).json()
    const original = await load('/' + doc.id)
    const initial = await load()
    const input = projectInput(original)
    await page.goto(root + '/#home')
    await choose({ ...input, buffer: Buffer.from('bad data') })
    await btn('Choose another file', dialog).waitFor()
    await shot('fileproblem')
    await choose(input, 'Choose another file')
    await btn('Import a copy', dialog).waitFor()
    await shot('duplicate')
    await btn('Cancel', dialog).click()
    assert.deepEqual(await load(), initial)
    await choose(input)
    await btn('Import a copy', dialog).click()
    await page.locator('.pe-board canvas').first().waitFor()
    const next = await load()
    assert.equal(next.length, initial.length + 1)
    const copy = next.find((v) => !initial.some((item) => item.id === v.id))
    assert.notEqual((await load('/' + copy.id)).pages[0].id, original.pages[0].id)
    assert.deepEqual(await load('/' + doc.id), original)
    await page.goto(root + '/#home')
    await page.reload()
    const pack = {
      name: 'Editorial.versopack',
      mimeType: 'application/vnd.verso.pack+zip',
      buffer: versopack(
        {
          schema: 1,
          id: 'atelier-' + theme,
          version: 1,
          source: 'Original',
          license: 'CC0-1.0',
          plan: 'free',
          assets: [asset],
        },
        { 'colors.json': palette },
      ),
    }
    await choose(pack)
    await dialog.getByText('CC0-1.0', { exact: true }).waitFor()
    await shot('pack')
    await btn('Cancel', dialog).click()
    await dialog.waitFor({ state: 'hidden' })
    await choose(pack)
    await btn('Install pack', dialog).click()
    await page.waitForURL('**/#media')
    await dialog.waitFor({ state: 'hidden' })
    assert.deepEqual(await load('/' + doc.id), original)
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
