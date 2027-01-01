// Local account responses only. No remote checkout or email.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const app = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || '7891')
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(8500)
const out = process.env.STUDIO_RESULTS || 'test-results/pack-recovery'
await mkdir(out, { recursive: true })
const button = (name) => page.getByRole('button', { name, exact: true }).first()
const click = (name) => button(name).tap()
const row = (name) => page.getByRole('button', { name: 'Preview ' + name, exact: true })
const until = new Date(Date.now() + 86400_000).toISOString()
const affected = 'pack.The ritual',
  other = 'pack.Product pulse'
let reason,
  included = false
const session = () => ({
  accountEnabled: true,
  signedIn: true,
  annualMode: true,
  sandbox: true,
  configured: true,
  accountId: 'a'.repeat(32),
  workspace: { id: 'a'.repeat(32), role: 'owner', actions: ['projects.read', 'projects.write', 'assets.read'] },
  email: 'owner@example.test',
  device: 'Web',
  tier: 'mini',
  activated: true,
  expiresAt: until,
  matrix: {
    free: { pages: 5, [affected]: 0, [other]: 0 },
    mini: {
      pages: 20,
      projects: 20,
      queue: 10,
      'tool.templates': 1,
      'tool.graphics': 1,
      [affected]: included ? 1 : 0,
      [other]: 0,
    },
    max: { pages: 20, [affected]: 1, [other]: 1 },
    ultimate: { pages: 20, [affected]: 1, [other]: 1 },
  },
  packs: reason ? { [other]: until } : { [affected]: until, [other]: until },
  packIssues: reason ? { [affected]: reason } : {},
})
const store = async () => {
  await page.goto(app + '/#packs')
  await page.locator('.pack-store').waitFor()
}
const project = async (id) => (await page.request.get(app + '/api/projects/' + id)).json()
try {
  await page.route('**/api/**', (route) =>
    route.continue({ headers: { ...route.request().headers(), 'x-studio-workspace': undefined } }),
  )
  await page.route('**/api/billing', (route) =>
    route.fulfill({ headers: { 'X-Studio-Workspace': 'fixture' }, json: session() }),
  )
  await page.route('**/api/account/collection', (route) => route.fulfill({ status: 403 }))
  await store()
  await row('The ritual').tap()
  const tile=page.locator('.pk-pieces .creative-tile').first()
  await click('Pin pack')
  const label=await tile.locator('strong').innerText()
  await tile.tap()
  await click("Open a copy")
  await page.locator('.pe-board').waitFor()
  await click('Save project')
  const design = await page.waitForFunction(async name =>
    (await (await fetch('/api/projects')).json()).find(p => p.name === name), label,
  )
  const { id } = await design.jsonValue()
  const saved = await project(id)
  assert.ok(saved.pages[0].layers.length)
  reason = 'refund'
  await store()
  await page.reload()
  await row('Product pulse').tap()
  await page.locator('.pk-preview-footer').getByText('Licensed').waitFor()
  await page.keyboard.press('Escape')
  await row('The ritual').tap()
  await page.getByText('The ritual · Refund reported').waitFor()
  assert.equal(await tile.getAttribute('data-plan-locked'),null)
  await tile.tap()
  await page.locator('.pk-preview-footer .sv-preview-plan[data-locked=true]').waitFor()
  await button('Unpin pack').waitFor()
  await click('Open a copy')
  await page.locator('.sv-plan-lock').getByRole('button',{name:'View plans',exact:true}).tap()
  const account = page.locator('dialog.billing')
  await account.locator('.plan-current').getByText('Mini', { exact: true }).waitFor()
  await account.getByText('Product pulse', { exact: true }).waitFor()
  await account.getByText(/Your saved projects are safe/).waitFor()
  await click('Refresh purchases')
  await account.getByLabel('Account and plan language').selectOption('fr')
  await account.getByText('The ritual · Remboursement signalé').waitFor()
  await page.setViewportSize({ width: 320, height: 640 })
  await account.locator('.pack-recovery').scrollIntoViewIfNeeded()
  await page.screenshot({ path: out + '/refund-fr.png' })
  assert.ok(await account.evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
  included = true
  await click('Actualiser mes achats')
  await account.getByText('Votre offre inclut toujours ce pack.').waitFor()
  included = false
  reason = 'retry'
  await click('Actualiser mes achats')
  await account.getByText('The ritual · Vérification en attente').waitFor()
  reason = undefined
  await click('Actualiser mes achats')
  await account.locator('.plan-current').getByText('The ritual', { exact: true }).waitFor()
  assert.equal(await account.locator('.pack-recovery').count(), 0)
  await account.getByLabel('Langue du compte et des offres').selectOption('en')
  await page.getByTitle('Close plan').tap()
  // Returning from plan settings preserves the selected pack.
  await page.locator('.pk-preview-footer').getByText('Licensed').waitFor()
  await tile.waitFor()
  assert.equal(await tile.getAttribute('data-plan-locked'),null)
  assert.deepEqual((await project(id)).pages, saved.pages)
  assert.deepEqual(errors, [])
  console.log(
    'Refund removes only new pack use, preserves artwork and unrelated access. French notices, plan fallback and recovery passed.',
  )
} catch (e) {
  console.error((await page.locator('body').innerText()).slice(-620), errors)
  await page.screenshot({ path: out + '/failed.png' })
  throw e
} finally {
  await browser.close()
}
