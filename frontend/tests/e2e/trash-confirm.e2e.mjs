// Only temporary projects created inside this suite are ever purged.
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { createProject } from '../../src/features/projects/model.ts'
const origin = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      viewport: { width: 1480, height: 960 },
      colorScheme: theme,
      deviceScaleFactor: 2,
      locale: 'en-GB',
      serviceWorkers: 'block',
    })
    page.setDefaultTimeout(9000)
    const errors = [],
      removed = []
    page.on('pageerror', (e) => errors.push(e.message))
    const headers = {
      'X-Studio-Workspace': (await page.request.get(origin + '/api/billing')).headers()[
        'x-studio-workspace'
      ],
    }
    const fixtures = ['Field studies', 'Garden notes'].map((name) => ({
      ...createProject(),
      name: name + ' ' + theme,
    }))
    for (const doc of fixtures)
      assert.ok(
        (await page.request.put(origin + '/api/projects/' + doc.id, { headers, data: doc })).ok(),
      )
    let pending = false
    await page.route('**/*', (r) => {
      const request = r.request(),
        url = new URL(request.url())
      if (url.origin !== origin) return r.abort()
      if (request.method() === 'DELETE') {
        const id = url.pathname.split('/').pop()
        if (!fixtures.some((f) => f.id === id)) return r.abort()
        removed.push(id)
      }
      if (pending && url.pathname === '/api/deliveries')
        return r.fulfill({
          json: [{ status: 'queued', approval: { projectId: fixtures[0].id } }],
          headers,
        })
      return r.continue()
    })
    const btn = (label, where = page) => where.getByRole('button', { name: label, exact: true })
    const dialog = page.getByRole('dialog')
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      const container = id === 'projectBin' ? page.locator('.ws-trash ul') : dialog
      await container.locator('.small-cover [data-rendered]').first().waitFor()
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    await page.goto(origin + '/#home')
    for (const doc of fixtures) {
      await btn('Options for ' + doc.name).click()
      await btn('Move to trash', page.locator('.recent-actions')).click()
      await btn('Move to trash', dialog).click()
    }
    await btn('Trash', page.locator('#studio-navigation')).click()
    const rows = page.locator('.ws-trash li')
    await rows.nth(1).waitFor()
    await shot('projectBin')
    const search = page.getByRole('searchbox', { name: 'Search trash' })
    await search.fill('Garden')
    assert.equal(await rows.count(), 1)
    await search.clear()
    const first = rows.filter({ hasText: fixtures[0].name })
    await btn('Restore', first).click()
    await shot('projectRecover')
    await btn('Cancel', dialog).click()
    assert.equal(await rows.count(), 2)
    await btn('Empty trash').click()
    await shot('projectPurge')
    assert.equal(await page.locator('.trash-confirm .purge').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(184, 50, 36)')
    await btn('Cancel', dialog).click()
    assert.deepEqual(removed, [])
    const rowsBefore = await (await page.request.get(origin + '/api/projects', { headers })).json()
    const stale = rowsBefore.find((row) => row.id === fixtures[0].id)
    await btn('Empty trash').click()
    const newer = { ...fixtures[0], revision: stale.revision, name: fixtures[0].name + ' updated' }
    assert.ok(
      (await page.request.put(origin + '/api/projects/' + newer.id, { headers, data: newer })).ok(),
    )
    await btn('Delete permanently', dialog).click()
    await dialog.getByRole('alert').filter({ hasText: 'Trash changed' }).waitFor()
    assert.deepEqual(removed, [])
    await page.keyboard.press('Escape')
    await page.reload()
    await rows.nth(1).waitFor()
    fixtures[0].name = newer.name
    pending = true
    await btn('Empty trash').click()
    await btn('Delete permanently', dialog).click()
    await dialog.getByRole('alert').waitFor()
    assert.deepEqual(removed, [])
    await page.keyboard.press('Escape')
    pending = false
    await btn('Restore', first).click()
    await btn('Restore project', dialog).click()
    await first.waitFor({ state: 'hidden' })
    await btn('Empty trash').click()
    await btn('Delete permanently', dialog).click()
    await page.getByText('Trash is empty', { exact: true }).waitFor()
    assert.deepEqual(removed, [fixtures[1].id])
    const read = (id) => page.request.get(origin + '/api/projects/' + id, { headers })
    assert.equal((await read(fixtures[1].id)).status(), 404)
    assert.equal((await (await read(fixtures[0].id)).json()).name, fixtures[0].name)
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
