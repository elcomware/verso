// EW-046. Start with an empty loopback guest workspace and the built editor.
import { chromium } from 'playwright'
import { readFile, mkdir } from 'node:fs/promises'
import { strFromU8, unzipSync } from 'fflate'
import assert from 'node:assert/strict'
import { saveLocal } from '../helpers/save-local.mjs'
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/browser-drafts'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const desktop = { width: 1366, height: 768 }
const context = await browser.newContext({ viewport: desktop, hasTouch: true, acceptDownloads: true })
const errors = []
const network = []
context.on('page', (p) => {
  p.setDefaultTimeout(18000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (p.url().startsWith(url + '/offline/') && r.url().includes('/api/')) network.push(r.url())
  })
})
await context.addInitScript(() => {
  if (!navigator.storage) return
  Object.defineProperty(navigator.storage, 'persisted', { value: async () => false })
  const write = IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put = function (...args) {
    // Throw on the second store, after queuing the draft write. An aborted
    // transaction must preserve both the previous draft and its metadata.
    if (
      window.quotaFull &&
      this.name === 'metadata' &&
      this.transaction.db.name === 'social-studio:guest-drafts:v1'
    )
      throw new DOMException('Quota exceeded', 'QuotaExceededError')
    return write.apply(this, args)
  }
})
let page = await context.newPage()
const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
const storage = () => page.getByRole('dialog', { name: 'Offline drafts' })
const board = () => page.locator('.pe-board canvas').first().waitFor()
const api = async (id = '') =>
  (await context.request.get(url + '/api/projects' + (id ? '/' + id : ''))).json()
async function title(old, next) {
  await click('Edit on canvas')
  const edit = page.locator('.direct-copy')
  await edit.waitFor()
  if (old !== null) assert.equal(await edit.textContent(), old)
  if (next) await page.keyboard.insertText(next)
  await page.keyboard.press(next ? 'Control+Enter' : 'Escape')
  await edit.waitFor({ state: 'detached' })
}
async function localDraft() {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('social-studio:guest-drafts:v1')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const tx = db.transaction(['drafts', 'metadata'], 'readonly')
      const list = (name) =>
        new Promise((resolve) => {
          const req = tx.objectStore(name).getAll()
          req.onsuccess = () => resolve(req.result)
        })
      return await Promise.all([list('drafts'), list('metadata')])
    } finally {
      db.close()
    }
  })
}
try {
  assert.deepEqual(await api(), [])
  await page.goto(url + '/?start=post#canvas')
  // Simulate the old browser profile before the first history-aware save.
  await page.evaluate(()=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('social-studio:guest-drafts:v1',1)
    request.onupgradeneeded=()=>{
      for(const name of ['drafts','metadata'])request.result.createObjectStore(name,{keyPath:'id'})
    }
    request.onsuccess=()=>{request.result.close();resolve()}
    request.onerror=()=>reject(request.error)
  }))
  await board()
  await title(null, 'Before leaving')
  await saveLocal(page)
  const [original] = await api()
  const before = await api(original.id)
  assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0)
  await click('Project options')
  await click('Offline drafts')
  await storage().getByText('Browser storage may be temporary').waitFor()
  await click('Save and open offline copy')
  await page.waitForURL(url + '/offline/studio.html#canvas', { timeout: 20000 })
  await board()
  await click('Continue editing')
  const saved = await localDraft()
  const [[draft], [meta]] = saved
  assert.equal(draft.revision, meta.revision)
  assert.notEqual(draft.id, original.id)
  assert.equal(draft.pages[0].en.title, 'Before leaving')
  const cache = await page.evaluate(async () => {
    const worker = navigator.serviceWorker.controller?.scriptURL
    const keys = (await caches.keys()).filter((k) => k.startsWith('studio-offline-shell-'))
    const paths = (await (await caches.open(keys[0])).keys()).map((r) => new URL(r.url).pathname)
    return { worker, paths }
  })
  assert.equal(cache.worker, url + '/offline/worker.js')
  assert.ok(cache.paths.includes('/offline/studio.html'))
  assert.ok(
    cache.paths.every((path) =>
      /^\/(offline\/studio\.html|assets\/[\w.-]+\.(js|css|woff2|ttf|webp)|fonts\/[\w.-]+\.ttf|studio\/[\w.-]+\.jpg|spelling\/(en\.bin|fr\.bin|notices\.txt|sources\.zip)|(third-party-notices|provider-notices)\.txt|icon\.png|(studio|verso|verso-inverse)\.svg)$/.test(
        path,
      ),
    ),
  )
  const bookmark = page.url()
  console.log('Guest copy prepared with a static asset cache.')
  await page.close()
  await context.setOffline(true)
  page = await context.newPage()
  const response = await page.goto(bookmark)
  assert.equal(response.fromServiceWorker(), true)
  // Resolve only fixed bundled language assets with the network disconnected.
  for (const name of ['en.bin','fr.bin','notices.txt','sources.zip']) {
    const path = '/spelling/' + name
    assert.ok(cache.paths.includes(path))
    assert.ok(await page.evaluate(async path => {
      const r = await fetch(path, {credentials: 'omit'})
      return r.ok && (await r.arrayBuffer()).byteLength > 1000
    }, path))
  }
  await board()
  await click('Continue editing')
  await title('Before leaving')
  await page.evaluate(() => (window.quotaFull = true))
  await title('Before leaving', 'Work during outage')
  await storage().getByRole('alert').filter({ hasText: 'Browser storage is full' }).waitFor()
  assert.deepEqual(await localDraft(), saved)
  await page.setViewportSize({ width: 320, height: 640 })
  assert.ok(await storage().evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await page.screenshot({ path: out + '/quota-320.png' })
  const event = page.waitForEvent('download')
  await click('Download portable backup')
  const file = await event
  const bytes = await readFile(await file.path())
  assert.match(file.suggestedFilename(), /\.verso$/)
  const backup = JSON.parse(strFromU8(unzipSync(bytes)['project.json']))
  assert.equal(backup.pages[0].en.title, 'Work during outage')
  await page.evaluate(() => (window.quotaFull = false))
  await click('Retry save')
  await storage().getByText('Saved in this browser.').waitFor()
  assert.equal((await localDraft())[0][0].revision, meta.revision + 1)
  await page.setViewportSize(desktop)
  await page.reload()
  await board()
  await click('Continue editing')
  await title('Work during outage')
  console.log('Interrupted save recovered from the browser and portable backup.')
  const firstTab = page
  page = await context.newPage()
  await page.goto(bookmark)
  await board()
  await click('Continue editing')
  await title('Work during outage')
  // The offline editor stays isolated even after reconnection.
  await context.setOffline(false)
  await title('Work during outage', 'Browser only')
  await page.keyboard.press('Control+s')
  await page.getByText('Saved in this browser', { exact: true }).waitFor()
  const latest = page
  page = firstTab
  await page.bringToFront()
  await title('Work during outage', 'Stale tab')
  await storage().getByRole('alert').filter({ hasText: 'another tab' }).waitFor()
  assert.equal((await localDraft())[0][0].pages[0].en.title, 'Browser only')
  await context.setOffline(true)
  await page.setViewportSize({ width: 320, height: 640 })
  await page.locator('.draft-comparison canvas[data-rendered]').nth(1).waitFor()
  assert.deepEqual(await page.locator('.draft-comparison figcaption span').allTextContents(), [
    'Browser only',
    'Stale tab',
  ])
  assert.equal(await storage().evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true)
  await page.screenshot({ path: out + '/conflict-320.png' })
  await click('Keep both drafts')
  await storage().getByText('Both drafts saved. You are editing your copy.').waitFor()
  const [branches] = await localDraft()
  assert.equal(branches.length, 2)
  assert.equal(branches.find((d) => d.id === draft.id).pages[0].en.title, 'Browser only')
  assert.equal(branches.find((d) => d.id !== draft.id).pages[0].en.title, 'Stale tab')
  await click('Continue editing')
  await page.setViewportSize(desktop)
  await title('Stale tab', 'My own version')
  await page.keyboard.press('Control+s')
  await page.getByText('Saved in this browser', { exact: true }).waitFor()
  const [revised] = await localDraft()
  assert.equal(revised.find((d) => d.id === draft.id).pages[0].en.title, 'Browser only')
  assert.equal(revised.find((d) => d.id !== draft.id).pages[0].en.title, 'My own version')
  await context.setOffline(false)
  await page.close()
  page = latest
  await page.bringToFront()
  console.log('Conflicting tab was stopped before replacing the latest draft.')
  assert.deepEqual(await api(original.id), before)
  assert.deepEqual(network, [])
  // Reopen the disconnected library. Restoring a version must not replace
  // the host project, lose either branch, or send an API request.
  await context.setOffline(true)
  const editor=page
  page=await context.newPage()
  await page.goto(bookmark.replace('#canvas','#projects'))
  await click('Continue editing')
  const shelf=page.locator('.ws-project')
  const listing=shelf.locator('.ws-designs .ws-open')
  await listing.nth(1).waitFor()
  await shelf.getByRole('button',{name:'Options for '+draft.name,exact:true}).click()
  await click('Project details')
  await click('Version history')
  const rows=page.locator('.history-rows')
  await rows.locator('.history-thumb img[data-rendered]').nth(2).waitFor()
  await click('Version '+draft.revision)
  await page.locator('.history-proof canvas[data-rendered]').waitFor()
  await click('Restore this version')
  await click('Restore version')
  await page.locator('.device-history').waitFor({state:'detached'})
  const [restored]=await localDraft()
  assert.equal(restored.length,2)
  assert.equal(restored.find(d=>d.id===draft.id).pages[0].en.title,'Before leaving')
  assert.equal(restored.find(d=>d.id!==draft.id).pages[0].en.title,'My own version')
  assert.deepEqual(network, [])
  await page.close()
  page=editor
  await context.setOffline(false)
  assert.deepEqual(await api(original.id), before)
  console.log('Offline version rail, restore and host isolation passed.')
  await click('Project options')
  await click('Offline drafts')
  await click('Return to connected projects')
  await page
    .locator('.ss-projects input[accept*=".verso,"]')
    .setInputFiles({ name: 'rescue.verso', mimeType: 'application/zip', buffer: bytes })
  await board()
  await title('Work during outage')
  const all = await api()
  assert.equal(all.length, 2)
  assert.deepEqual(await api(original.id), before)
  // An account session must not offer or install guest recovery. Reuse
  // the host's project records to prove that project IDs alone give no grant.
  await page.route('**/api/**', (r) => {
    const path = new URL(r.request().url()).pathname
    const profile = {
      '/api/billing': {
        tier: 'free',
        configured: true,
        accountEnabled: true,
        signedIn: true,
        accountId: 'a'.repeat(32),
        workspace: { id: 'a'.repeat(32), role: 'owner', actions: ['projects.read', 'projects.write'] },
      },
      '/api/projects': [original],
      ['/api/projects/' + original.id]: before,
      '/api/kits': { brand: null, packs: [] },
    }
    return r.fulfill({ headers: { 'X-Studio-Workspace': 'test-generation' }, json: profile[path] ?? {} })
  })
  await page.goto(url + '/?account=test#canvas')
  await board()
  await click('Project options')
  await page.getByRole('dialog', { name: 'Project options' }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Offline drafts', exact: true }).count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'Opt-in guest copy, static-only cache, fresh offline tab, quota rollback, backup of unsaved work, retry, reload, host isolation and independent restore passed.',
  )
} catch (e) {
  console.error(e, page.url(), errors)
  await page.screenshot({ path: out + '/browser-draft-error.png', timeout: 2500 }).catch(() => {})
  throw e
} finally {
  await browser.close()
}
