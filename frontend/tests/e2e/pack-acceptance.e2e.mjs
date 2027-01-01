import {chooseFont,fontValue,fontChoices} from '../helpers/font-picker.mjs'
import { openProjectFileAction } from '../helpers/project-file-menu.mjs'
import { openExportFormats } from '../helpers/poster-export.mjs'
import { projectInput, packInput, readVisual, backgroundCatalog } from '../helpers/native.mjs'
import { saveLocal } from '../helpers/save-local.mjs'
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
  const board = $('.pe-board')
  const save = async () => {
    await board.waitFor()
    await saveLocal(page, false)
  }
  const importDesign = async (input) => {
    await click('My projects')
    await click('Shared with me')
    const choose = page.waitForEvent('filechooser')
    await openProjectFileAction(page,'Import project')
    await (await choose).setFiles(input)
    await save()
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
    const formats = await openExportFormats(page)
    await formats.getByRole('button', { name: /^PNG Current page/ }).click()
    const data = await download(() => click('Save PNG'))
    assert.equal(data.readUInt32BE(16), 1080)
    assert.equal(data.readUInt32BE(20), 1350)
    return data
  }
  const file = (name, buffer) => ({
    name,
    buffer,
    mimeType: name.endsWith('.verso')
      ? 'application/vnd.verso.project+zip'
      : 'application/vnd.verso.pack+zip',
  })
  const upload = async (data) => {
    const input = page.locator('input[aria-label="Import background pack"]:enabled')
    await input.waitFor({ state: 'attached' })
    await input.setInputFiles(Buffer.isBuffer(data) ? file('pack.versopack', data) : packInput(data))
  }
  const openPacks = async () => {
    await click('Backgrounds')
    await click('My background packs')
    const panel = page.getByRole('region', { name: 'Backgrounds' })
    await panel.getByRole('button', { name: 'Packs', pressed: true }).waitFor()
    await panel.getByLabel('Collection name').waitFor()
  }
  const exportPack = async () => {
    page.once('dialog', (d) => d.accept())
    return backgroundCatalog(await download(() => tool('Export Riviera').click()))
  }
  const getPacks = async () => (await api('kits')).packs
  assert.deepEqual(await api('projects'), [])
  await page.goto(url + '/?start=post#canvas')
  await board.waitFor({ timeout: 30000 })
  await save()
  const original = (await api('projects'))[0].id
  const master = () => api('projects/' + original)
  await tool('Project options').click()
  await label('Project name').fill('Studio Riviera')
  await click('Rename')
  await editTitle('Un matin à Lomé')
  const initial = await master()
  assert.equal(initial.pages[0].en.title, 'Un matin à Lomé')
  const neutral = initial.pages[0].brand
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
  // EW-117 and EW-118. Test workspace identity and downloaded pixels separately.
  assert.equal(neutral.name, 'Personal')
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
  await click('Close tools')
  // The unified workspace has a name and a separate profile photo.
  // Neither is part of the project's brand or artwork.
  await click('Return to workspace')
  const identity = $('.steam')
  // The identity button now switches clients. Personal display settings
  // remain on the Workspace tab and must not alter the current namespace.
  const openSettings = async () => {
    await click('Account menu')
    await click('Account settings')
    await click('Workspace')
  }
  const renameWorkspace = async (name) => {
    await openSettings()
    await click('Rename workspace')
    await label('Workspace name').fill(name)
    await click('Save changes')
  }
  const reopen = async () => {
    await $('.ss-side').getByRole('button', { name: 'My projects', exact: true }).click()
    await click('Options for Studio Riviera')
    await click('Open project')
    await board.waitFor()
  }
  await renameWorkspace('Editorial Desk')
  await click('Appearance')
  const appearance = page.getByRole('dialog', { name: 'Workspace appearance' })
  await label('Workspace wordmark').fill('Riviera')
  const uploadLogo = page.waitForEvent('filechooser')
  await click('Upload logo')
  await (await uploadLogo).setFiles(first)
  await appearance.locator('img[alt="Workspace logo preview"]').waitFor()
  await label('Logo background').fill('#332211')
  await label('Menu selection').fill('#bad')
  assert.ok(await page.getByRole('button', { name: 'Save appearance' }).isDisabled())
  await label('Menu selection').fill('#F1CB73')
  await click('Save appearance')
  await appearance.waitFor({ state: 'hidden' })
  await page.reload()
  await identity.locator('img.ws-mark').waitFor()
  assert.equal(await identity.locator('strong').textContent(), 'Riviera')
  // Settings lives in the account menu. Verify menu selection on a sidebar destination.
  await page.locator('.studio-menu').getByRole('button', { name: 'Home', exact: true }).click()
  const activeColours = await $('.studio-menu .snav.on').evaluate(async (el) => {
    // Read the settled colour, not a frame of the selection transition.
    await Promise.all(el.getAnimations().map((a) => a.finished))
    const style = getComputedStyle(el)
    return [style.color, style.backgroundColor]
  })
  assert.deepEqual(activeColours, ['rgb(0, 0, 0)', 'rgb(241, 203, 115)'])
  assert.equal(
    await identity.locator('b').evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgb(51, 34, 17)',
  )
  await reopen()
  assert.ok(
    art.equals(await png()),
    'Workspace logo, wordmark or menu colours changed the exported pixels',
  )
  await click('Return to workspace')
  await openSettings()
  await click('Appearance')
  await click('Reset appearance')
  await appearance.waitFor({ state: 'hidden' })
  await page.reload()
  await identity.waitFor()
  assert.equal(await identity.locator('strong').textContent(), 'Editorial Desk')
  assert.equal(await identity.locator('img.ws-mark').count(), 0)
  assert.equal(await $('.s-shell').getAttribute('data-custom-look'), null)
  await click('Account')
  await click('Edit profile')
  const choose = page.waitForEvent('filechooser')
  await click('Choose photo')
  await (await choose).setFiles(first)
  await $('img[alt="Profile preview"]').waitFor()
  await click('Save changes')
  await $('.ws-account-toggle img').waitFor()
  await page.reload()
  await $('.ws-account-toggle img').waitFor()
  assert.equal(await $('.steam strong').textContent(), 'Editorial Desk')
  const ratio = await identity.evaluate((el) => {
    const lum = (rgb) =>
      rgb
        .match(/[0-9]+/g)
        .slice(0, 3)
        .reduce((a, k, i) => {
          const c = Number(k) / 255
          return (
            a + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
          )
        }, 0)
    const foreground = lum(getComputedStyle(el.querySelector('strong')).color)
    // The workspace switcher uses the sidebar's surface. Ignore fully
    // transparent layers, which browsers report as rgba(0, 0, 0, 0).
    let surface = el
    while (surface && getComputedStyle(surface).backgroundColor === 'rgba(0, 0, 0, 0)')
      surface = surface.parentElement
    if (!surface) throw Error('No opaque surface behind workspace name')
    const background = lum(getComputedStyle(surface).backgroundColor)
    return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05)
  })
  assert.ok(ratio >= 4.5)
  await $('.studio-menu .snav').first().focus()
  await page.keyboard.press('Shift+Tab')
  assert.equal(
    await identity.evaluate(
      (el) => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle === 'solid',
    ),
    true,
  )
  await reopen()
  assert.ok(art.equals(await png()), 'Workspace identity changed export')
  await click('Return to workspace')
  await renameWorkspace('')
  await click('Account')
  await click('Edit profile')
  await click('Remove')
  await click('Save changes')
  await page.reload()
  await identity.waitFor()
  assert.equal(await $('.steam strong').textContent(), 'My workspace')
  assert.equal(await $('.ws-account-toggle img').count(), 0)
  await reopen()
  assert.equal((await api('kits')).studio, undefined)
  assert.ok(art.equals(await png()))
  console.log(
    'EW-117/118 local logo, wordmark and colour isolation, neutral reset, contrast warning, workspace focus, persistence, and PNG parity passed.',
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
  await openPacks()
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
  await click('Close tools')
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
    [{ ...upgraded, format: 'studio-backgrounds-v99' }, /valid Verso/],
    [{ ...upgraded, version: 0 }, /valid Verso/],
    [{ ...upgraded, backgrounds: [{ name: 'Damage', src: 'data:image/jpeg;base64,QUJD' }] }, /JPEG/],
    [Buffer.alloc(14 * 1024 * 1024 + 1, 32), /14 MiB/],
  ]) {
    await upload(data)
    await alert.filter({ hasText: match }).waitFor()
    assert.deepEqual(await api('kits'), library)
  }
  await page.reload()
  await board.waitFor()
  assert.deepEqual(await master(), before)
  assert.ok((await png()).equals(pinnedPng))
  console.log(
    'EW-130 aborted write, duplicate, incompatible, damaged and oversized transfers preserved library and every saved design.',
  )
  // EW-126. Verify independent revision state and portable, editable artwork.
  await click('Export')
  await page.getByRole('button', { name: /^Portable backup/ }).click()
  const exported = await download(() => click('Save backup'))
  assert.deepEqual(readVisual(exported), before)
  await click('My projects')
  await click('Options for Studio Riviera')
  await click('Save as template')
  await page.getByText('My templates', { exact: true }).first().click()
  await $('.ws-open[title="Preview template"]').filter({ hasText: 'Studio Riviera' }).click()
  const personal = page.getByRole('dialog', { name: 'Studio Riviera' })
  await personal.locator('canvas').waitFor()
  await personal.getByRole('button', { name: 'Open a copy' }).click()
  await save()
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
  await click('Return to workspace')
  await reopen()
  assert.equal(await $('.pe-title b').textContent(), 'Studio Riviera')
  assert.deepEqual(await master(), before)
  assert.ok(pinnedPng.equals(await png()))
  await importDesign(file('master.verso', exported))
  assert.equal((await api('projects')).length, 3)
  assert.ok(pinnedPng.equals(await png()))
  console.log(
    'EW-126 template preview, export, independent edits and revision IDs, original reopen and reimport passed.',
  )
  // EW-120. Reopen an older bilingual file with an embedded logo, explicit
  // headline styling and custom footer. Neither changing defaults nor
  // applying a new kit to another page may disturb this content.
  const older = readVisual(exported)
  older.schema = 2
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
  await importDesign(projectInput(older))
  const oldId = (await api('projects')).find((p) => p.name.startsWith('Older project')).id
  const pages = async () => (await api('projects/' + oldId)).pages
  const imported = await pages()
  assert.notEqual(imported[0].id, pageOne.id)
  for (const [i, p] of imported.entries()) {
    older.pages[i] = {
      ...older.pages[i],
      id: p.id,
      layers: older.pages[i].layers.map((l, j) => ({ ...l, id: p.layers[j].id })),
    }
  }
  assert.deepEqual(imported, older.pages)
  await tool('Brand').click()
  await label('Brand name').fill('New content')
  await label('ink hex').fill('#404040')
  await chooseFont(page.getByLabel('Heading font'),'Inter')
  await label('Upload brand logo').setInputFiles(second)
  await page.waitForFunction(
    (old) => document.querySelector('.brand-proof img').src !== old,
    pageOne.brand.logo,
  )
  await $('.kit-extra-swatches > summary').click()
  await label('Extra hex colour').fill('#A1B2C3')
  await click('Add extra swatch')
  await click('Save as default')
  await $('.toast').filter({ hasText: /Your default is saved/ }).waitFor()
  await page.reload()
  await board.waitFor()
  assert.deepEqual(await pages(), older.pages)
  await tool('Brand').click()
  await click('Load default')
  await label('Apply to every page').uncheck()
  await click('Apply theme')
  await save()
  const [changed, untouched] = await pages()
  assert.deepEqual(untouched, older.pages[1])
  assert.equal(changed.brand.name, 'New content')
  assert.deepEqual(changed.brand.extraSwatches,['#A1B2C3'])
  assert.notEqual(changed.brand.logo, pageOne.brand.logo)
  assert.equal(changed.brand.heading, 'Inter')
  assert.deepEqual(headline(changed), headline(older.pages[0]))
  assert.deepEqual(changed.en, pageOne.en)
  assert.deepEqual(changed.fr, pageOne.fr)
  // Existing genuine embedded logo selects the real brand layer, with no
  // new copy or source mutation. (This is the legacy logo fixture, not the
  // separate Maison Ora comparison image.)
  await tool('Brand').click()
  const logoAssets=$('.brand-extra-section').filter({hasText:'Assets'})
  await logoAssets.locator('summary').click()
  assert.equal(await logoAssets.locator('img').getAttribute('src'),changed.brand.logo)
  await click('Use page logo')
  if(changed.layers.some(l=>l.kind==='brand'&&!l.hidden)){
    // Already visible: selects without saving or adding another logo layer.
    assert.deepEqual(await pages(),[changed,untouched])
  }else{
    // Some imported artwork has no logo layer. Add only the actual brand
    // reference, not another raster or a new synthetic logo.
    await save()
    const [inserted,other]=await pages()
    assert.deepEqual(other,untouched)
    assert.deepEqual(inserted.brand,changed.brand)
    assert.equal(inserted.layers.length,changed.layers.length+1)
    assert.equal(inserted.layers.at(-1).kind,'brand')
    assert.equal(inserted.layers.at(-1).photo,undefined)
    await tool('Undo').click();await save()
    assert.deepEqual(await pages(),[changed,untouched])
  }
  await tool('Undo').click()
  await save()
  assert.deepEqual(await pages(), older.pages)
  await tool('Brand').click()
  await click('Load default')
  await label('Apply to every page').check()
  await click('Apply theme')
  await save()
  for (const [index, updated] of (await pages()).entries()) {
    assert.deepEqual(updated.brand, changed.brand)
    assert.deepEqual(headline(updated), headline(older.pages[index]))
    assert.deepEqual(updated.en, pageOne.en)
    assert.deepEqual(updated.fr, pageOne.fr)
  }
  await tool('Undo').click()
  await save()
  await page.reload()
  await board.waitFor()
  assert.deepEqual(await pages(), older.pages)
  console.log(
    'EW-120 legacy bilingual logo, layer overrides, one-page and all-page application, and undo passed.',
  )
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
