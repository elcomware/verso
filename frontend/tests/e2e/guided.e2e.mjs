import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || '7891')
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
const out = process.env.STUDIO_RESULTS || 'test-results/guided'
await mkdir(out, { recursive: true })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(15000)
const btn = (name) => page.getByRole('button', { name, exact: true }).first()
const click = (name) => btn(name).click()
const go = (key) => page.evaluate((key) => (location.hash = key), key)
async function readProject(name) {
  await click('Save project')
  await page.waitForFunction(
    async (name) => (await (await fetch('/api/projects')).json()).some((p) => p.name === name),
    name,
  )
  const rows = await (await page.request.get(base + '/api/projects')).json()
  const row = rows.find((p) => p.name === name)
  return (await page.request.get(base + '/api/projects/' + row.id)).json()
}
try {
  await page.goto(base + '/#info')
  await click('Build from text')
  const heading=page.getByLabel('Heading', { exact:true })
  await heading.fill('Admissions checklist')
  await page.locator('.g-title .sv-back').click()
  await page.locator('.cg-library button').first().waitFor()
  await click('Build from text')
  assert.equal(await heading.inputValue(),'Admissions checklist')
  console.log('Browsing the library preserves an existing working draft')
  await click('Paste list')
  await page
    .getByLabel('Pasted lines')
    .fill(
      'Choose a course | Student\nCheck the dates | Parent\nSend documents | Admissions office\nConfirm your place | Registrar',
    )
  await click('Use lines')
  await page.getByLabel('Line 2', { exact: true }).fill('Check deadlines')
  await click('Edit line 2')
  await click('Up')
  assert.equal(await page.getByLabel('Line 1', { exact: true }).inputValue(), 'Check deadlines')
  await click('Choose cover photo')
  await page.locator('.g-thumbs button').nth(3).click()
  await click('Create 5 pages')
  await click('Open in editor')
  const doc = await readProject('Admissions checklist')
  assert.equal(doc.pages.length, 5)
  assert.equal(doc.pages[1].en.title, 'Check deadlines')
  assert.ok(JSON.stringify(doc.pages[1]).includes('Parent'))
  assert.equal(doc.pages[2].en.title, 'Choose a course')
  assert.ok(JSON.stringify(doc.pages[3]).includes('Admissions office'))
  assert.ok(JSON.stringify(doc.pages[4]).includes('Registrar'))
  console.log('Saved steps, order and owner details in the five-page campaign')
  await go('brand')
  await click('Apply to design')
  await click('Current · Admissions checklist')
  await page.locator('.pe-board').waitFor()
  await click('Save project')
  await page.waitForFunction(async () => (await (await fetch('/api/projects')).json()).length >= 2)
  const saved = await (await page.request.get(base + '/api/projects')).json()
  const copy = saved.find((p) => p.name.startsWith('Admissions checklist · '))
  assert.ok(copy)
  const design = await (await page.request.get(base + '/api/projects/' + copy.id)).json()
  assert.equal(design.pages.length, 5)
  assert.equal(design.pages[1].en.title, 'Check deadlines')
  assert.equal(design.pages[0].brand.name, 'Maison Ora')
  const original = await (await page.request.get(base + '/api/projects/' + doc.id)).json()
  assert.deepEqual(original.pages, doc.pages)
  console.log('Kit applied to a copy with the original intact')
  await go('projects')
  await page.reload()
  await page.getByText(copy.name, { exact: true }).first().waitFor()
  console.log('Projects reopened with the new design')
  await go('info')
  await click('Add a step')
  await click('Open a copy')
  await page.locator('.pe-board').waitFor()
  const visual=await readProject(await page.locator('.pe-title b').getAttribute('title'))
  assert.equal(visual.contentType,'infographic')
  assert.ok(visual.pages[0].layers.some(l=>l.kind==='text'&&l.en&&l.fr))
  assert.deepEqual(errors, [])
  console.log('Infographic pages, step count and editable project passed')
} catch (e) {
  console.error(errors, (await page.locator('body').innerText()).slice(-480))
  await page.screenshot({ path: out + '/failure.png' })
  throw e
} finally {
  await browser.close()
}
