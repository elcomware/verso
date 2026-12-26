// Private local server, including its own preview-plan switcher. No store or external API calls.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || '7891')
const out = process.env.STUDIO_RESULTS || 'test-results/pack-store'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: true })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(8500)
const btn = (name) => page.getByRole('button', { name, exact: true }).first()
const click = (name) => btn(name).tap()
const select = (name, value) => page.getByLabel(name, { exact: true }).selectOption(value)
const card = (name) => click('Preview ' + name)
const store = async () => {
  await page.goto(base + '/#packs')
  await page.locator('.pack-store').waitFor()
  await page.evaluate(() => document.fonts.ready)
}
const plan = async (name) => {
  await click('Preview ' + name)
  await btn('Testing ' + name).waitFor()
  await page.getByTitle('Close plan').tap()
}
const shelf = async (name) => page.locator('.pk-shelves button').filter({ hasText: name }).tap()
const contents = page.getByRole('group', { name: 'Pack contents' })
const dimensions = async (selector) => {
  const clipping = await page
    .locator(selector)
    .evaluateAll((items) =>
      items
        .filter((el) => el.scrollWidth > el.clientWidth + 2)
        .map((el) => [el.className, el.scrollWidth, el.clientWidth]),
    )
  assert.deepEqual(clipping, [])
}
try {
  await store()
  await page.locator('.show-plans').tap()
  await plan('Free')
  for (const [width, height] of [
    [320, 650],
    [360, 806],
    [768, 1024],
    [806, 360],
    [1280, 800],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await page.locator('.pack-store h1').scrollIntoViewIfNeeded()
    await page.locator('.pk-proof canvas[data-rendered]').first().waitFor()
    await dimensions('.pack-store,.pk-grid,.pk-head,.pk-filters,.pk-summary,.pk-shelves,.pk-label,.g-pack')
    await page.screenshot({ path: out + '/' + width + '-store.png' })
    await card('Studio collection')
    await page.locator('.pk-display canvas[data-rendered]').waitFor()
    assert.equal(await contents.getByRole('button').count(), 6)
    await dimensions('dialog[open],.pk-detail,.pk-contents button,.pk-actions,.pk-actions button,.pk-rights')
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    await page.screenshot({ path: out + '/' + width + '-details.png' })
    await click('Next preview')
    assert.ok((await page.locator('.pk-flip').innerText()).includes('2 / 4'))
    await click('Close')
  }
  console.log('Pack store shelves, previews and controls fit at six screen sizes.')
  await select('Industry', 'Education')
  await page.getByLabel('Search packs').fill('Admissions')
  assert.equal(await page.locator('.g-pack').count(), 1)
  await card('Campus life')
  await click('Save pack')
  assert.equal(await btn('Install pack').count(), 0)
  assert.equal(await btn('Use carousel').count(), 0)
  await click('View plan options')
  await plan('Max')
  await card('Campus life')
  await click('Install pack')
  await btn('Remove pack').waitFor()
  await click('Close')
  await page.reload()
  await shelf('Saved')
  await card('Campus life')
  await btn('Remove pack').waitFor()
  await click('Close')
  await shelf('Installed')
  assert.equal(await page.locator('.g-pack').count(), 1)
  await card('Campus life')
  await click('Use carousel')
  const pinned = page.locator('select[aria-label="Style"] optgroup[label="Installed"] option')
  await page.locator('.ss-quick').waitFor()
  assert.ok((await pinned.allTextContents()).includes('Campus life'))
  assert.equal(await page.getByLabel('Cover title', { exact: true }).inputValue(), 'Make your mark.')
  await page.locator('.show-plans').tap()
  await plan('Free')
  assert.equal(await pinned.count(), 0)
  await store()
  await shelf('Installed')
  await card('Campus life')
  assert.equal(await btn('Use carousel').count(), 0)
  await btn('View plan options').waitFor()
  await click('Remove pack')
  await click('Close')
  await page.reload()
  await shelf('Installed')
  await page.getByText('No packs installed here').waitFor()
  console.log('Bookmarks and installed styles persist. A plan downgrade locks paid designs again.')
  await shelf('All packs')
  await select('Plan', 'Free')
  await card('Summit series')
  await click('Install pack')
  await contents.getByRole('button', { name: 'Infographic' }).tap()
  await click('Use infographic')
  await page.locator('.ss-info').waitFor()
  assert.equal(await page.getByLabel('Heading', { exact: true }).inputValue(), 'Host a roundtable')
  assert.ok((await pinned.allTextContents()).includes('Summit series'))
  const heading = page.getByLabel('Heading', { exact: true })
  await heading.fill('Keep this custom draft')
  await store()
  await card('Studio collection')
  await contents.getByRole('button', { name: 'Infographic' }).tap()
  await click('Use infographic')
  await click('Keep draft')
  await click('Close')
  await page.goto(base + '/#info')
  assert.equal(await heading.inputValue(), 'Keep this custom draft')
  await store()
  await card('Studio collection')
  await contents.getByRole('button', { name: 'Infographic' }).tap()
  await click('Use infographic')
  await click('Replace draft')
  assert.equal(await heading.inputValue(), 'Find your perfect fit')
  console.log('Replacing an edited guided draft requires confirmation.')
  for (const asset of ['Artwork', 'Square post', 'Photo background', 'Pattern background']) {
    await store()
    await select('Preview content', asset)
    await card('Studio collection')
    await click('Use ' + asset.toLowerCase())
    await page.locator('.pe-board').waitFor()
    await click('Save project')
    const name = 'Studio collection · ' + asset
    await page.waitForFunction(
      async (name) => (await (await fetch('/api/projects')).json()).some((row) => row.name === name),
      name,
    )
    const row = (await (await page.request.get(base + '/api/projects')).json()).find(
      (row) => row.name === name,
    )
    const saved = await (await page.request.get(base + '/api/projects/' + row.id)).json()
    if (asset === 'Photo background') assert.match(saved.pages[0].picture, /^data:image\/jpeg;base64,/)
    else assert.ok(saved.pages[0].layers.length >= 4)
    if (asset === 'Artwork') assert.equal(saved.format, 'story')
    if (asset === 'Square post') assert.equal(saved.format, 'square')
  }
  await store()
  await card('Studio collection')
  await page.evaluate(() => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key.endsWith('installed-v1')) throw new DOMException('Storage full', 'QuotaExceededError')
      return set.call(this, key, value)
    }
  })
  await click('Install pack')
  await page.getByText('Could not update this device.', { exact: false }).waitFor()
  assert.equal(await btn('Remove pack').count(), 0)
  assert.deepEqual(errors, [])
  console.log('All six content types open, including four independent editable projects saved locally.')
} catch (e) {
  console.error(errors, (await page.locator('body').innerText()).slice(-700))
  await page.screenshot({ path: out + '/failure.png' })
  throw e
} finally {
  await browser.close()
}
