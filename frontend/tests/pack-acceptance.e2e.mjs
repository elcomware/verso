// Run against an empty loopback workspace. No internet or real account needed.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 930 }, acceptDownloads: true })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(9000)
  const $ = (s) => page.locator(s)
  const label = (name) => page.getByLabel(name, { exact: true })
  const tool = (title) => page.getByTitle(title, { exact: true })
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const api = async (path) => (await page.request.get(url + '/api/' + path)).json()
  const saved = tool('Saved locally · Ctrl+S')
  const save = async () => {
    await page.keyboard.press('Control+s')
    await saved.waitFor()
  }
  const editTitle = async (text) => {
    await $('[data-layer="title"]').dblclick()
    await $('.direct-copy').waitFor()
    await page.keyboard.press('Control+a')
    await page.keyboard.insertText(text)
    await tool('Finish editing').click()
    await save()
  }
  const download = async (action) => {
    const ready = page.waitForEvent('download')
    await action()
    return readFile(await (await ready).path())
  }
  const png = async () => {
    await click('Export')
    await page.getByRole('button', { name: /^PNG Current page/ }).click()
    const data = await download(() => click('Save PNG'))
    assert.equal(data.readUInt32BE(16), 1080)
    assert.equal(data.readUInt32BE(20), 1350)
    return data
  }
  const file = (name, buffer) => ({ name, buffer, mimeType: 'application/json' })
  const upload = async (data) =>
    label('Import background pack').setInputFiles(
      file('pack.json', Buffer.isBuffer(data) ? data : Buffer.from(JSON.stringify(data))),
    )
  const openPacks = async () => {
    await tool('Backgrounds').click()
    await tool('Packs').click()
  }
  const exportPack = async () => {
    page.once('dialog', (d) => d.accept())
    return JSON.parse(await download(() => tool('Export Riviera').click()))
  }
  const getPacks = async () => (await api('kits')).packs
  assert.deepEqual(await api('projects'), [])
  await page.goto(url + '/#advanced')
  await click('Announcement')
  await click('Use template')
  await saved.waitFor()
  const original = (await api('projects'))[0].id
  const master = () => api('projects/' + original)
  await label('Project name').fill('Studio Riviera')
  await editTitle('Un matin à Lomé')
  const neutral = (await master()).pages[0].brand
  const art = await png()
  const image = async (name, colour) => ({
    name: name + '.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      await page.evaluate((colour) => {
        const canvas = document.createElement('canvas')
        canvas.width = 320
        canvas.height = 210
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = colour
        ctx.fillRect(0, 0, 320, 210)
        return canvas.toDataURL().split(',')[1]
      }, colour),
      'base64',
    ),
  })
  const first = await image('Dawn', '#c3bdd4')
  const second = await image('Noon', '#399ba9')
  // EW-117 and EW-118. Test the header and actual downloaded pixels separately.
  assert.equal(await $('.studio').getAttribute('data-appearance'), 'neutral')
  await tool('Brand').click()
  await label('ink hex').fill('#faf9f6')
  await page.getByText(/Low contrast between/).waitFor()
  await label('paper hex').fill('#ffffff')
  await label('ink hex').fill('#162940')
  await $('.brand-proof').waitFor()
  assert.equal(await page.getByText(/Low contrast between/).count(), 0)
  await click('Neutral')
  for (const key of ['paper', 'ink', 'accent'])
    assert.equal(await label(key + ' hex').inputValue(), neutral[key])
  await label('Workspace appearance').selectOption('forest')
  await $('.studio-settings summary').click()
  await label('Workspace wordmark').fill('Editorial Desk')
  await label('Upload workspace logo').setInputFiles(first)
  await $('img[alt="Workspace proof"]').waitFor()
  await click('Save identity')
  await $('.identity img.custom-mark').waitFor()
  await page.reload()
  await $('.studio[data-appearance=forest] .identity img.custom-mark').waitFor()
  assert.equal(await $('.identity b').textContent(), 'Editorial Desk')
  const ratio = await $('.identity').evaluate((el) => {
    const lum = (rgb) =>
      rgb
        .match(/[0-9]+/g)
        .slice(0, 3)
        .reduce((a, k, i) => {
          const c = Number(k) / 255
          return a + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
        }, 0)
    return (
      (lum(getComputedStyle(el).color) + 0.05) /
      (lum(getComputedStyle(el.parentElement).backgroundColor) + 0.05)
    )
  })
  assert.ok(ratio >= 4.5)
  await label('Project name').focus()
  await page.keyboard.press('Shift+Tab')
  assert.equal(
    await $('.identity').evaluate(
      (el) => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle === 'solid',
    ),
    true,
  )
  assert.ok(art.equals(await png()), 'Workspace identity changed export')
  await tool('Brand').click()
  await $('.studio-settings summary').click()
  await click('Reset workspace')
  await $('.studio[data-appearance=neutral] .identity b[title="Social Studio"]').waitFor()
  await page.reload()
  await $('.studio[data-appearance=neutral] .identity b[title="Social Studio"]').waitFor()
  assert.equal((await api('kits')).studio, undefined)
  assert.ok(art.equals(await png()))
  console.log(
    'EW-117/118 neutral reset, contrast warning, header focus, persistence, and PNG parity passed.',
  )
  // EW-128/129. Add a collection, preview and upgrade it, then roll back.
  await openPacks()
  await label('Collection name').fill('Riviera')
  await label('Add images to new pack').setInputFiles(first)
  await tool('Use Dawn').click()
  await save()
  const pinned = (await master()).pages[0].background
  const pinnedPng = await png()
  assert.ok(!pinnedPng.equals(art))
  const originalPack = await exportPack()
  assert.equal(originalPack.version, 1)
  assert.equal(originalPack.backgrounds[0].src, pinned.src)
  assert.equal((await api('kits')).brand, null)
  const pixel = await tool('Use Dawn')
    .locator('img')
    .evaluate((el) => {
      const ctx = document.createElement('canvas').getContext('2d')
      ctx.drawImage(el, 0, 0)
      return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3)
    })
  assert.ok(pixel.every((v, i) => Math.abs(v - [195, 189, 212][i]) <= 3))
  await label('Update Riviera').setInputFiles(second)
  await $('.preview-pack img[alt="Noon"]').waitFor()
  assert.equal((await getPacks())[0].version, 1)
  await click('Cancel')
  assert.equal((await getPacks())[0].version, 1)
  await label('Update Riviera').setInputFiles(second)
  await click('Apply update')
  await tool('Use Noon').waitFor()
  const upgraded = await exportPack()
  assert.equal(upgraded.id, originalPack.id)
  assert.equal(upgraded.version, 2)
  assert.equal(upgraded.previous, undefined)
  assert.ok((await png()).equals(pinnedPng))
  await page.reload()
  await openPacks()
  page.once('dialog', (d) => d.accept())
  await click('Restore v1')
  await tool('Use Dawn').waitFor()
  assert.deepEqual(await exportPack(), originalPack)
  await upload(upgraded)
  await click('Apply update')
  await tool('Use Noon').waitFor()
  page.once('dialog', (d) => d.accept())
  await tool('Remove Riviera').click()
  await tool('Use Noon').waitFor({ state: 'detached' })
  assert.equal((await getPacks()).length, 0)
  await upload(originalPack)
  await click('Install pack')
  await tool('Use Dawn').waitFor()
  assert.deepEqual(await exportPack(), originalPack)
  assert.deepEqual((await master()).pages[0].background, pinned)
  console.log('EW-128/129 colour, preview, import, stable revision, rollback and pinned PNG passed.')
  // EW-130. Interrupt a write, then deliver invalid inputs without changing the installed collection.
  const library = await api('kits')
  const before = await master()
  const alert = $('.kit [role="alert"]')
  await upload(upgraded)
  await page.route('**/api/kits', (r) =>
    r.request().method() === 'PUT' ? r.abort('failed') : r.continue(),
  )
  await click('Apply update')
  await alert.waitFor()
  await page.unroute('**/api/kits')
  await click('Cancel')
  assert.deepEqual(await api('kits'), library)
  for (const [data, match] of [
    [originalPack, /already installed/],
    [{ ...upgraded, format: 'studio-backgrounds-v99' }, /valid Studio/],
    [{ ...upgraded, version: 0 }, /valid Studio/],
    [{ ...upgraded, backgrounds: [{ name: 'Damage', src: 'data:image/jpeg;base64,QUJD' }] }, /JPEG/],
    [Buffer.alloc(14 * 1024 * 1024 + 1, 32), /14 MiB/],
  ]) {
    await upload(data)
    await alert.filter({ hasText: match }).waitFor()
    assert.deepEqual(await api('kits'), library)
  }
  await page.reload()
  await saved.waitFor()
  assert.deepEqual(await master(), before)
  assert.ok((await png()).equals(pinnedPng))
  console.log(
    'EW-130 aborted write, duplicate, incompatible, damaged and oversized transfers preserved library and every saved design.',
  )
  // EW-126. Verify independent revision state and portable, editable artwork.
  await tool('Projects').click()
  await tool('Preview Studio Riviera as template').click()
  await $('.master-preview canvas[width="702"]').waitFor()
  const exported = await download(() => click('Export template'))
  assert.deepEqual(JSON.parse(exported), before)
  await tool('Close template preview').click()
  await tool('Use Studio Riviera as template').click()
  await saved.waitFor()
  const copy = (await api('projects')).find((p) => p.id !== original)
  assert.equal(copy.revision, 1)
  assert.deepEqual((await api('projects/' + copy.id)).pages, before.pages)
  await editTitle('Independent copy')
  const edited = await api('projects/' + copy.id)
  assert.ok(edited.revision > copy.revision)
  assert.equal(edited.pages[0].en.title, 'Independent copy')
  assert.deepEqual(
    edited.pages[0].layers.map((l) => l.id),
    before.pages[0].layers.map((l) => l.id),
  )
  await page.reload()
  await tool('Projects').click()
  await $('.saved')
    .filter({ has: tool('Use Studio Riviera as template') })
    .locator('button')
    .first()
    .click()
  await saved.waitFor()
  assert.equal(await label('Project name').inputValue(), 'Studio Riviera')
  assert.deepEqual(await master(), before)
  assert.ok(pinnedPng.equals(await png()))
  await tool('Projects').click()
  await page.getByLabel('Import project').setInputFiles(file('master.json', exported))
  await saved.waitFor()
  assert.equal((await api('projects')).length, 3)
  assert.ok(pinnedPng.equals(await png()))
  console.log(
    'EW-126 template preview, export, independent edits and revision IDs, original reopen and reimport passed.',
  )
  // EW-120. Reopen an older bilingual file with an embedded logo, explicit
  // headline styling and custom footer. Neither changing defaults nor
  // applying a new kit to another page may disturb this content.
  const older = JSON.parse(exported)
  older.schema = 1
  older.name = 'Older project'
  const pageOne = older.pages[0]
  pageOne.brand = {
    ...neutral,
    name: 'Legacy',
    logo: 'data:image/png;base64,' + first.buffer.toString('base64'),
    ink: '#261b69',
    heading: 'Montserrat',
  }
  pageOne.logo = 'full'
  pageOne.en.footer = 'Independent footer'
  pageOne.fr.footer = 'Signature indépendante'
  const headline = (pg) => pg.layers.find((l) => l.field === 'title')
  Object.assign(headline(pageOne), { ink: '#194c46', face: 'LiberationSerif' })
  older.pages.push({ ...pageOne, id: 'anotherpage' })
  await tool('Projects').click()
  await page
    .getByLabel('Import project')
    .setInputFiles(file('legacy.json', Buffer.from(JSON.stringify(older))))
  await saved.waitFor()
  const oldId = (await api('projects')).find((p) => p.name.startsWith('Older project')).id
  const pages = async () => (await api('projects/' + oldId)).pages
  assert.deepEqual(await pages(), older.pages)
  await tool('Brand').click()
  await label('Brand name').fill('New design')
  await label('ink hex').fill('#404040')
  await page.getByLabel('Heading font').selectOption('Inter')
  await label('Upload brand logo').setInputFiles(second)
  await page.waitForFunction(
    (old) => document.querySelector('.brand-proof img').src !== old,
    pageOne.brand.logo,
  )
  await click('Save as default')
  await page.getByText(/Your default is saved/).waitFor()
  await page.reload()
  await saved.waitFor()
  assert.deepEqual(await pages(), older.pages)
  await tool('Brand').click()
  await click('Load default')
  await label('Apply to every page').uncheck()
  await click('Apply theme')
  await save()
  const [changed, untouched] = await pages()
  assert.deepEqual(untouched, older.pages[1])
  assert.equal(changed.brand.name, 'New design')
  assert.notEqual(changed.brand.logo, pageOne.brand.logo)
  assert.equal(changed.brand.heading, 'Inter')
  assert.deepEqual(headline(changed), headline(pageOne))
  assert.deepEqual(changed.en, pageOne.en)
  assert.deepEqual(changed.fr, pageOne.fr)
  await tool('Undo').click()
  await save()
  assert.deepEqual(await pages(), older.pages)
  await tool('Brand').click()
  await click('Load default')
  await label('Apply to every page').check()
  await click('Apply theme')
  await save()
  for (const updated of await pages()) {
    assert.deepEqual(updated.brand, changed.brand)
    assert.deepEqual(headline(updated), headline(pageOne))
    assert.deepEqual(updated.en, pageOne.en)
    assert.deepEqual(updated.fr, pageOne.fr)
  }
  await tool('Undo').click()
  await save()
  await page.reload()
  await saved.waitFor()
  assert.deepEqual(await pages(), older.pages)
  console.log(
    'EW-120 legacy bilingual logo, layer overrides, one-page and all-page application, and undo passed.',
  )
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
