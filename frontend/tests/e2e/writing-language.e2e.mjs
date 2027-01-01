import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { documentProjects } from '../helpers/writing-gallery.mjs'
const out = process.env.STUDIO_RESULTS
const base = 'http://127.0.0.1:' + process.env.STUDIO_PORT
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      colorScheme: theme,
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      serviceWorkers: 'block',
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (r) =>
      r
        .request()
        .url()
        .startsWith(base + '/')
        ? r.continue()
        : r.abort(),
    )
    const button = (name) => page.getByRole('button', { name, exact: true })
    const field = (name) => page.getByLabel(name, { exact: true })
    const title = 'Garden notes · ' + theme
    const translated = 'Notes du jardin · ' + theme
    const paragraph = 'The library doors open onto a small courtyard.'
    const target = 'Les portes de la bibliothèque donnent sur une petite cour.'
    const get = async (path = '') => (await page.request.get(base + '/api/articles' + path)).json()
    await page.goto(base + '/#articles')
    await button('New article').click()
    await field('Headline').fill(title)
    await field('Excerpt').fill('A place for reading')
    await field('Paragraph 1').fill(paragraph)
    await button('Save draft').click()
    await page.getByText(/Draft saved/).waitFor()
    const original = await get('/' + (await get()).find((x) => x.title === title).id)
    const open = async () => {
      await button('Translation review').click()
      await field('Translation 1').waitFor()
    }
    await open()
    await field('Source language').selectOption('fr')
    assert.equal(await field('Target language').inputValue(), 'en')
    await field('Target language').selectOption('fr')
    await field('Translation 1').fill(translated)
    await button('Approve & next').click()
    await field('Translation 2').fill('Un lieu de lecture')
    await button('Approve & next').click()
    await field('Translation 3').fill(target)
    const progress = page.getByRole('progressbar', { name: 'Passages approved' })
    assert.equal(await progress.getAttribute('value'), '2')
    assert.equal(await progress.getAttribute('max'), '3')
    await button('Previous passage').click()
    assert.equal(await field('Translation 2').evaluate((e) => document.activeElement === e), true)
    await button('Next passage').click()
    assert.equal(await field('Translation 3').inputValue(), target)
    assert.equal(await button('Next passage').isDisabled(), true)
    assert.equal(await page.locator('.tr-layout section[data-approved="true"]').count(), 2)
    await page.screenshot({ path: out + '/wrLanguage-' + theme + '.png', animations: 'disabled' })
    await button('Back to editor').click()
    await button('Discard unapproved edits').click()
    assert.equal(await field('Paragraph 1').innerText(), paragraph)
    await page.reload()
    await (await documentProjects(page, 'article')).filter({ hasText: title }).click()
    await open()
    assert.equal(await field('Translation 1').inputValue(), translated)
    assert.equal(await field('Translation 2').inputValue(), 'Un lieu de lecture')
    assert.equal(await field('Translation 3').inputValue(), '')
    await field('Translation 3').fill(target)
    await button('Approve & next').click()
    await button('Save translated copy').click()
    await page.getByText('Translated copy saved.', { exact: true }).waitFor()
    const row = (await get()).find((x) => x.title === translated)
    assert.notEqual(row.id, original.id)
    const copy = await get('/' + row.id)
    assert.equal(copy.locale, 'fr')
    assert.equal(copy.blocks[0].text, target)
    assert.equal(copy.status, 'draft')
    assert.deepEqual(await get('/' + original.id), original)
    await page.setViewportSize({ width: 360, height: 740 })
    assert.ok(await page.locator('.wr-translation').evaluate((e) => e.scrollWidth <= e.clientWidth))
    await button('Back to editor').click()
    assert.equal(await field('Paragraph 1').innerText(), paragraph)
    assert.deepEqual(errors, [])
    console.log(theme, 'approved segments, reopen and separate draft')
    await page.close()
  }
} finally {
  await browser.close()
}
