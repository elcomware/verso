// Opt-in only. Use a separate checkout and rebuild the host after Vite.
// In that checkout only, set each root module switch to false, leaving planAccess intact.
// npm --prefix frontend run build
// bash packaging/build/server.sh
// bash packaging/checks/acceptance.sh feature-gates
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const origin = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const output = process.env.STUDIO_RESULTS || 'test-results/feature-gates'
await mkdir(output, { recursive: true })
const disabled = ['agent', 'ai', 'articles', 'drive', 'google', 'packs', 'planner', 'plans', 'teams', 'video']
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const context = await browser.newContext({
  locale: 'en-GB', viewport: { width: 1366, height: 900 }, serviceWorkers: 'block',
})
const page = await context.newPage()
page.setDefaultTimeout(9000)
const errors = new Set()
const button = (name, area = page) => area.getByRole('button', { name, exact: true })
const visit = async (hash, ready) => {
  // A fresh document tests cold-start routing even when navigating from the
  // same URL. Live hash changes are exercised separately below.
  await page.goto('about:blank')
  await page.goto(origin + '/#' + hash)
  await page.locator(ready).first().waitFor()
}
const absent = async (screen, names, area = page) => {
  const buttons = await area.locator('button:visible,a:visible,[role="tab"]:visible,[role="button"]:visible').evaluateAll(
    (nodes) => nodes.flatMap(node => [node.innerText, node.getAttribute('aria-label'), node.title])
      .filter(Boolean).map(s => s.trim().replace(/\s+/g, ' ')),
  )
  for (const name of names) {
    if (buttons.includes(name)) errors.add(screen + ' exposed ' + name)
  }
}
const nav = ['Content wizard', 'Planner', 'Pack store', 'Plans', 'Connected accounts', 'Video templates', 'Articles', 'Books']
const shot = (name) => page.screenshot({ path: output + '/' + name + '.png' })
page.on('pageerror', (error) => errors.add(error.message))
page.on('response', (res) => {
  if (res.url().startsWith(origin + '/api/') && res.status() >= 400)
    errors.add('UI called ' + new URL(res.url()).pathname + ' (' + res.status() + ')')
})
await page.route('**/*', (route) => {
  if (new URL(route.request().url()).origin === origin) return route.continue()
  errors.add('Unexpected external request')
  return route.abort()
})
try {
  // The same manifest must govern both the bundled JavaScript and the Go
  // handlers. Refuse to exercise mutations against a normal application.
  const manifest = await context.request.get(origin + '/features.json')
  assert.equal(manifest.status(), 200)
  assert.deepEqual(await manifest.json(), { disabled }, 'Build the reduced frontend and recompile the host first')
  const status = await (await context.request.get(origin + '/api/billing')).json()
  assert.equal(status.tier, 'free')
  assert.equal(status.configured, false)
  assert.ok(!status.accountEnabled && !status.localGoogle && !status.signedIn)
  for (const path of ['projects', 'kits', 'media/sources']) {
    assert.equal((await context.request.get(origin + '/api/' + path)).status(), 200, path)
  }
  const blocked = {
    GET: ['account/google/status', 'articles', 'channels', 'deliveries', 'drive', 'media/generation/providers',
      'pack-catalog', 'project-sources', 'kit-releases', 'v1/workspaces/current/jobs'],
    POST: ['account/google/start', 'account/server', 'billing/activate', 'billing/deactivate',
      'drive/folder', 'media/generation/start', 'pack-media/step', 'project-sync/reduced'],
  }
  for (const [method, paths] of Object.entries(blocked)) {
    for (const path of paths) {
      const r = await context.request.fetch(origin + '/api/' + path, { method, ...(method === 'POST' && { data: {} }) })
      assert.equal(r.status(), 404, method + ' ' + path)
      assert.equal(r.headers()['cache-control'], 'no-store', 'Expected a feature guard on ' + path)
    }
  }
  await visit('', 'button')
  await absent('Landing', ['Pricing', 'Sign in', 'View account and access', ...nav])
  await visit('home', '.ss-home')
  await absent('Home', nav)
  if (/Ultimate preview|Mini preview|Max preview/.test(await page.locator('body').innerText()))
    errors.add('Home exposed a preview plan')
  await page.keyboard.press('Control+k')
  const search = page.getByLabel('Search tools, projects and templates', { exact: true })
  await search.waitFor()
  for (const query of ['planner', 'pack store', 'video', 'articles', 'books']) {
    await search.fill(query)
    await absent('Search for ' + query, nav)
  }
  await page.keyboard.press('Escape')
  await visit('settings', '.ws-settings')
  const settings = page.locator('.ws-settings')
  await absent('Settings', [...nav, 'Publishing', 'Profile and plan'])
  for (const name of ['Account', 'Preferences']) {
    const tab = button(name, settings)
    if (name === 'Account' && !(await tab.count())) continue
    await tab.click()
    await absent(name, ['Plan details', 'Compare plans', 'Preview Mini', 'Sign in with Google',
      'Connect Google Drive', 'Connect account server', 'Sync preferences', 'Publishing'], settings)
    if (/Connected accounts|Compare plans|Google Drive|Sync preferences/.test(await settings.innerText()))
      errors.add(name + ' referred to a disabled service')
  }
  await shot('settings')
  await visit('create', '.new-modes')
  await absent('New content', [...nav, 'Video', 'Blank video'])
  for (const name of ['Templates', 'Posters', 'Carousel', 'Infographic', 'Diagrams']) {
    await button(name, page.locator('.new-modes')).waitFor()
  }
  await button('Blank post').click()
  await page.locator('.sv-modes [data-stage=design]').click()
  await page.locator('.pe-board canvas').first().waitFor()
  await absent('Canvas', ['Video', 'Open video editor', 'Animation', 'Schedule', 'Sync project', 'Add to planner'])
  await button('Export').first().click()
  const formats = page.getByRole('group', { name: 'Export format' })
  await formats.waitFor()
  assert.match(await formats.innerText(), /PNG/)
  if (/MP4/i.test(await formats.innerText())) errors.add('Canvas still offers MP4')
  await shot('export')
  const downloading = page.waitForEvent('download')
  await button('Save PNG').click()
  const file = await downloading
  assert.match(file.suggestedFilename(), /\.png$/i)
  assert.equal(await file.failure(), null)
  await visit('media', '.ml-tabs')
  await absent('Media library', [...nav, 'Generate', 'Get packs'])
  await button('Find media', page.locator('.ml-tabs')).click()
  await absent('Media search', ['Video', 'Audio', 'Generate', 'Generate instead'])
  await page.setViewportSize({ width: 360, height: 800 })
  await visit('home', '.ws-dock')
  await absent('Mobile shortcuts', nav)
  await button('New content', page.locator('.ws-dock')).click()
  await page.getByRole('dialog').getByRole('button',{name:'Browse templates',exact:true}).click()
  await page.locator('.new-modes').waitFor()
  await absent('Mobile creation', [...nav, 'Video', 'Blank video'])
  await shot('mobile')
  for (const hash of ['videos', 'motion', 'planner', 'packs', 'articles', 'books']) {
    const target = ['motion', 'videos'].includes(hash) ? '.pe-board canvas' :
      ['articles','books'].includes(hash) ? '.new-modes' : '.ss-home'
    await visit('settings', '.ws-settings')
    await page.evaluate((value) => { location.hash = value }, hash)
    await page.locator(target).first().waitFor()
    // Some aliases canonicalise the URL, so explicitly open the original hash.
    await visit(hash, target)
    await absent('Hash ' + hash, [...nav, 'Blank video'])
    if (await page.locator('.ss-videos, .ss-planner, .ss-packs, .pm-root, .ss-writing, .studio-articles').count())
      errors.add('Reached disabled route ' + hash)
  }
  assert.deepEqual([...errors], [])
  console.log('Reduced build passed desktop, phone, settings, navigation, creation, PNG export, disabled routes and server guards.')
} catch (error) {
  console.log([...errors], (await page.locator('body').innerText()).slice(0, 550))
  await shot('failure').catch(() => {})
  throw error
} finally {
  await browser.close()
}
