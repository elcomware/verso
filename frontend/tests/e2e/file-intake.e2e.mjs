import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright'
import { seedDesign } from '../helpers/bundled-design.mjs'
import { envelope, projectInput, versopack } from '../helpers/native.mjs'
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
        await dialog.locator('.small-cover img[data-rendered]').first().waitFor()
        await shot('file')
      }
      const wait = page.waitForEvent('filechooser')
      await btn(name, dialog).click()
      const picker = await wait
      assert.match(await picker.element().getAttribute('accept'), /\.verso,\.versopack/)
      await picker.setFiles(file)
    }
    const drop = async (target, file, extra=false) => {
      const transfer = await page.evaluateHandle(({name, bytes, type, extra}) => {
        const data = new DataTransfer()
        if (extra) data.items.add(new File(["unsupported"],"first.txt"))
        data.items.add(new File([Uint8Array.from(atob(bytes), c=>c.charCodeAt(0))],name,{type}))
        return data
      }, {name:file.name, bytes:file.buffer.toString('base64'),type:file.mimeType, extra})
      try {
        await target.dispatchEvent('dragover', {dataTransfer:transfer})
        await target.dispatchEvent('drop', {dataTransfer:transfer})
      } finally { await transfer.dispose() }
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
    await btn('Open file').click()
    await drop(dialog.locator('.file-target'),input)
    await btn('Import a copy', dialog).click()
    await page.locator('.pe-board canvas').first().waitFor()
    const next = await load()
    assert.equal(next.length, initial.length + 1)
    const copy = next.find((v) => !initial.some((item) => item.id === v.id))
    assert.notEqual((await load('/' + copy.id)).pages[0].id, original.pages[0].id)
    assert.deepEqual(await load('/' + doc.id), original)
    await page.goto(root + '/#home')
    await page.reload()
    const edition = (version) => ({
      name: 'Editorial.versopack',
      mimeType: 'application/vnd.verso.pack+zip',
      buffer: versopack(
        {
          schema: 1,
          id: 'atelier-' + theme,
          version,
          source: 'Original',
          license: 'CC0-1.0',
          plan: 'free',
          assets: [asset],
        },
        { 'colors.json': palette },
      ),
    })
    const pack = edition(1)
    // Disposable fixtures for repeating the same checks in the native OS picker.
    await writeFile(out+'/sample-'+theme+'.verso',input.buffer)
    await writeFile(out+'/sample-'+theme+'.versopack',pack.buffer)
    await choose(pack)
    await dialog.getByText('CC0-1.0', { exact: true }).waitFor()
    await shot('pack')
    await btn('Cancel', dialog).click()
    await dialog.waitFor({ state: 'hidden' })
    await drop(page.locator('.s-shell'),pack,true)
    await dialog.getByRole('alert').filter({hasText:'Open one file at a time.'}).waitFor()
    await btn('Cancel',dialog).click()
    await drop(page.locator('.s-shell'), pack)
    await dialog.getByText(/· Installed packs/).waitFor()
    await btn('Install pack', dialog).click()
    await page.waitForURL('**/#packs')
    const rows = page.locator('.pack-row')
    await rows.getByText('Version 1').waitFor()
    await rows.getByText('1 asset · 0 starters').waitFor()
    await page.getByText('1 pack on this device').waitFor()
    await shot('packs-installed')
    await rows.getByRole('button', { name: /Original/ }).click()
    await dialog.locator('summary').click()
    await dialog.getByText(/Ink ·/).waitFor()
    await shot('packs-detail')
    await btn('Close preview', dialog).click()
    await btn('Discover').click()
    await page.locator('.g-pack').first().waitFor()
    await shot('packs')
    const fromDisk = async (file, action = 'Install from file') => {
      const wait = page.waitForEvent('filechooser')
      await btn(action).click()
      const picker = await wait
      assert.equal(await picker.element().getAttribute('accept'), '.versopack')
      await picker.setFiles(file)
    }
    await fromDisk(edition(2))
    await btn('Install pack', dialog).waitFor()
    await shot('packs-import')
    await btn('Cancel', dialog).click()
    await btn('Installed packs').click()
    await rows.getByText('Version 1').waitFor()
    await fromDisk(edition(2), 'Update')
    await btn('Install pack', dialog).click()
    await rows.getByText('Version 2').waitFor()
    await btn('Updates').click()
    await btn('Restore v1').click()
    await btn('Restore version', dialog).click()
    await rows.getByText('Version 1').waitFor()
    await btn('Installed packs').click()
    await btn('Remove', rows).click()
    await dialog.getByText(/original files/).waitFor()
    await shot('packs-remove')
    await btn('Cancel', dialog).click()
    await btn('Remove', rows).click()
    await btn('Remove pack', dialog).click()
    await rows.waitFor({ state: 'detached' })
    await btn('Discover').click()
    const path = 'projects/starter.verso'
    await fromDisk({
      ...pack,
      buffer: envelope(
        {
          format: 'verso.pack',
          packId: 'local.editorial',
          name: 'Editorial',
          packKind: 'starter-projects',
          releaseStatus: 'local',
          visibility: 'local',
          catalogs: [],
          projects: [
            {
              path,
              starterId: 'local.editorial',
              projectType: JSON.parse(
                Buffer.from((await import('fflate')).unzipSync(input.buffer)['manifest.json']),
              ).projectType,
              locales: ['en', 'fr'],
            },
          ],
        },
        { [path]: input.buffer },
      ),
    })
    await btn('Install starters', dialog).waitFor()
    await shot('starterinstall')
    await btn('Install starters', dialog).click()
    await rows.getByText('Version 1').waitFor()
    await page.reload()
    await btn('Installed packs').click()
    await rows.getByText('Version 1').waitFor()
    assert.equal((await load()).length, next.length)
    assert.deepEqual(await load('/' + doc.id), original)
    await page.setViewportSize({width:320,height:680})
    await page.goto(root+'/#home')
    await btn('Open file').click()
    await dialog.locator('.small-cover img[data-rendered]').first().waitFor()
    assert.ok(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
    assert.ok(await dialog.locator('.file-recent button').evaluateAll(rows => rows.every(row => {
      const name = row.querySelector(':scope > span:last-of-type')
      const date = row.querySelector('small')
      return name && date && name.getBoundingClientRect().bottom <= date.getBoundingClientRect().top
    })))
    await shot('file-phone')
    await dialog.locator('.file-recent button').first().click()
    await page.locator('.pe-board canvas').first().waitFor()
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
