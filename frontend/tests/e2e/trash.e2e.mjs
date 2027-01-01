// Real loopback storage in an isolated Chromium profile. No external accounts.
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createProject } from '../../src/features/projects/model.ts'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/trash'
await mkdir(out, { recursive: true })
const profile = await mkdtemp(join(tmpdir(), 'studio-trash-'))
const desktop = { width: 1360, height: 860 }
const phone = { width: 320, height: 720 }
const errors = []
let context, page

async function restart(viewport, route) {
  await context?.close()
  context = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.STUDIO_BROWSER || undefined,
    locale: 'en-GB', viewport, hasTouch: true,
  })
  page = context.pages()[0] || await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror', err => errors.push(err.message))
  page.on('request', r => {
    if (r.url().includes('/api/projects') && r.method() !== 'GET') errors.push(r.method() + ' ' + r.url())
  })
  await go(route)
}

const go = route => page.goto(base + '/#' + route)
const button = name => page.getByRole('button', { name, exact: true })
const options = name => button('Options for ' + name)
const item = name => page.locator('.ws-trash li').filter({ hasText: name })
const api = async (id, data) => {
  const billing = await page.request.get(base + '/api/billing')
  const response = await page.request.fetch(base + '/api/projects/' + id, {
    method: data ? 'PUT' : 'GET', data,
    headers: { 'X-Studio-Workspace': billing.headers()['x-studio-workspace'] },
  })
  assert.ok(response.ok(), 'Project API: ' + response.status())
  return response.json()
}
const save = doc => api(doc.id, doc)
const openTrash = async () => {
  await button('View Trash').click()
  await page.waitForURL('**/#trash')
}
const home = async name => {
  await go('home')
  await page.locator('.sh-home').waitFor()
  assert.equal(await page.locator('.sh-home .ws-open,.sh-home .sv-write').count(),0)
  await go('projects')
  await page.locator('.ws-open').filter({hasText:name}).waitFor()
}
const fits = async control => {
  const box = await control.boundingBox()
  assert.ok(box && box.x >= 0 && box.x + box.width <= page.viewportSize().width, 'Control fits on screen')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
}

try {
  await restart(desktop, 'home')
  const original = await page.locator('.ws-current-client strong').innerText()
  const older = { ...createProject(), name: 'Community workshop' }
  const latest = { ...createProject(), name: 'Illustration workshop in July' }
  await save(older)
  await save(latest)
  const before = await api(latest.id)
  await page.reload()
  await home(latest.name)
  await go('projects')
  await options(latest.name).click()
  await button('Move to Trash').click()
  await button('Cancel').click()
  await button('Move to Trash').click()
  await button('Confirm move').click()
  await options(latest.name).waitFor({ state: 'hidden' })
  await options(older.name).waitFor()
  await openTrash()
  await item(latest.name).waitFor()
  assert.equal(await item(older.name).count(), 0)
  assert.equal(Date.parse(await page.locator('.ws-trash li time.last-edited').getAttribute('datetime')), Date.parse(before.updated))
  await page.screenshot({ path: out + '/desktop.png' })
  await home(older.name)
  assert.equal(await page.locator('.ws-designs').getByText(latest.name).count(), 0)
  assert.deepEqual(await api(latest.id), before)

  // Restart with the same storage, not just a fresh view of the current document.
  await restart(desktop, 'canvas')
  assert.equal(await page.locator('.pe-title b').innerText(), older.name)
  await home(older.name)

  // A different local client can save and see the same document ID.
  await go('home')
  await page.locator('.ws-current-client').click()
  await button('Add a client').click()
  await page.getByLabel('Organisation name').fill('Atelier')
  await button('Create workspace').click()
  await page.locator('.ws-current-client').getByText('Atelier', { exact: true }).waitFor()
  const twin = { ...latest, name: 'Atelier de juillet', locale: 'fr' }
  await save(twin)
  await page.reload()
  await home(twin.name)
  await go('projects')
  await button('Options pour ' + twin.name).click()
  await button('Placer dans la corbeille').click()
  await button('Confirmer le déplacement').click()
  await button('Voir la corbeille').click()
  await item(twin.name).waitFor()
  await button('Corbeille').waitFor()
  await page.locator('.ss-header').getByText('Corbeille', { exact: true }).waitFor()
  await button('Restaurer').click()
  await button('Restaurer le projet').click()
  await page.getByText('La corbeille est vide', { exact: true }).waitFor()
  await button('Ouvrir les projets').click()
  await button('Options pour ' + twin.name).waitFor()
  await go('home')
  await page.locator('.ws-current-client').click()
  await page.locator('.org-panel .org-select').filter({ hasText: 'Espace personnel' }).click()
  await page.locator('.ws-current-client').getByText(original, { exact: true }).waitFor()
  await go('projects')
  await options(older.name).waitFor()
  assert.equal(await options(latest.name).count(), 0)
  await openTrash()
  await item(latest.name).waitFor()
  await button('Restore').click()
  await button('Restore project').click()
  await page.getByText('Trash is empty', { exact: true }).waitFor()
  await button('Open My projects').click()
  await options(latest.name).waitFor()

  await restart(phone, 'projects')
  await options(latest.name).tap()
  await button('Move to Trash').tap()
  // A failed device write must not hide the card or announce success.
  await page.evaluate(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key.endsWith('.trash')) throw new DOMException('Storage full', 'QuotaExceededError')
      return write.call(this, key, value)
    }
  })
  await button('Confirm move').tap()
  await page.getByText('Could not update Trash. Check the storage available on this device.').waitFor()
  await options(latest.name).waitFor()
  await page.reload()
  await options(latest.name).tap()
  await button('Move to Trash').tap()
  await button('Confirm move').tap()
  await options(latest.name).waitFor({ state: 'hidden' })
  await fits(button('View Trash'))
  await button('View Trash').tap()
  await item(latest.name).waitFor()
  await page.reload()
  await item(latest.name).waitFor()
  await fits(button('View plans'))
  await fits(button('Restore'))
  await page.screenshot({ path: out + '/phone.png' })
  await button('Restore').tap()
  const destination=page.getByLabel('Restore to',{exact:true})
  if(await destination.count())await fits(destination)
  await button('Restore project').tap()
  await page.getByText('Trash is empty', { exact: true }).waitFor()
  await fits(button('Open My projects'))
  await page.screenshot({ path: out + '/empty.png' })
  await button('Open My projects').tap()
  await options(latest.name).waitFor()
  await restart(phone, 'canvas')
  assert.equal(await page.locator('.pe-title b').innerText(), latest.name)
  await home(latest.name)
  assert.deepEqual(await api(latest.id), before)
  assert.deepEqual(errors, [])
  console.log('Trash and Restore passed on desktop and phone, including storage failure, restart, Home, editor startup and isolated clients.')
} catch (error) {
  if (page && !page.isClosed()) await page.screenshot({ path: out + '/failed.png' })
  throw error
} finally {
  await context?.close()
  await rm(profile, { recursive: true, force: true })
}
