// Round-trip through SQLite, the editor, both inert CMS previews and the portable files.
// All media stays local. No website, sign-in or publishing action is involved.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { strFromU8, unzipSync } from 'fflate'
import { PDFDocument } from 'pdf-lib'
import { chromium } from 'playwright'
import { readArticleFile } from '../src/features/articles/articlePlan.ts'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/article-bilingual'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1480, height: 1080 }, timezoneId: 'Africa/Lome' })
page.setDefaultTimeout(9000)
const issues = []
page.on('pageerror', e => issues.push(e.message))
await page.route('**/*', route => {
  const url = route.request().url()
  if (url.startsWith(base + '/') || /^(blob|data):/.test(url)) return route.continue()
  issues.push(url)
  return route.abort()
})

const dialog = page.locator('dialog.studio-articles')
const button = (name, scope = dialog) => scope.getByRole('button', { name, exact: true })
const click = name => button(name).click()
const field = name => dialog.getByLabel(name, { exact: true })
const add = async kind => {
  await field('New block type').selectOption(kind)
  await click('Add block')
}
const photo = fileURLToPath(new URL('../src/photographs/clay.jpg', import.meta.url))
const imageURL = 'https://example.org/media/lome.jpg'
const link = 'https://example.org/atelier?a=1&b=2'
const editions = [
  {
    locale: 'en', cms: 'wordpress', title: 'A day in Lomé’s pottery studio', heading: 'From clay to cup',
    phrase: 'Read the guide', caption: 'The morning workshop · L’atelier du matin',
    alt: 'A potter shapes a red clay vessel', list: ['Shape the clay', 'Dry the bowl'],
    rows: [['Piece', 'Diameter', 'Height'], ['Bowl', '12 cm', '6 cm'], ['Cup', '8 cm', '9 cm']],
  },
  {
    locale: 'fr', cms: 'ghost', title: 'Une journée chez la potière de Lomé', heading: 'De l’argile à la tasse',
    phrase: 'Lire le guide', caption: 'L’atelier du matin · The morning workshop',
    alt: 'Une potière façonne un vase en argile rouge', list: ['Façonner l’argile', 'Sécher le bol'],
    rows: [['Pièce', 'Diamètre', 'Hauteur'], ['Bol', '12 cm', '6 cm'], ['Tasse', '8 cm', '9 cm']],
  },
]

async function checkLink(scope, phrase) {
  const span = scope.locator('.ab-inline-link')
  assert.equal(await span.getAttribute('title'), link)
  assert.equal(await span.textContent(), phrase)
  assert.equal(await span.evaluate(el => getComputedStyle(el).fontWeight), '700')
}

async function checkBooks() {
  const title = 'Carnet de la potière'
  const headings = ['La préparation', 'La cuisson']
  const modes = page.getByRole('navigation', { name: 'Start with' })
  const gallery = page.locator('.ss-writing')
  const library = gallery.locator('.wr-entry')
  const outline = dialog.getByRole('navigation', { name: 'Document outline' })
  const inspector = dialog.locator('.wr-selected')
  const fit = async () => {
    for (const el of [dialog, dialog.locator('.ar-scroll'), dialog.locator('.ar-story'), dialog.locator('aside')])
      assert.ok(await el.evaluate(node => node.scrollWidth <= node.clientWidth + 1), 'Book editor must fit')
  }
  await page.goto(base + '/#create')
  await button('Books', modes).click()
  await page.waitForURL('**/#books')
  await gallery.getByLabel('Writing language').selectOption('fr')
  await button('New book', gallery).click()
  await field('Heading 1').waitFor()
  assert.equal(await field('Article language').inputValue(), 'fr')
  assert.equal(await field('Site address').count(), 0)
  assert.equal(await field('Publication time').count(), 0)
  assert.equal(await button('Submit for review').count(), 0)
  await dialog.getByPlaceholder('Book title', { exact: true }).fill(title)
  await field('Heading 1').fill(headings[0])
  await field('Paragraph 2').fill('Avant de modeler une pièce, je pétris l’argile.')
  await click('Add chapter')
  await field('Heading 4').fill(headings[1])
  await field('Paragraph 5').fill('Le four refroidit lentement. Demain, je découvrirai les couleurs.')
  await field('Search blocks').fill('preparation')
  assert.equal(await outline.getByRole('button').count(), 1)
  await outline.getByText(headings[0], { exact: true }).click()
  await inspector.getByText('Heading 1', { exact: true }).waitFor()
  await field('Search blocks').fill('')
  await outline.getByText(headings[1], { exact: true }).click()
  await inspector.getByText('Heading 4', { exact: true }).waitFor()
  await fit()
  await page.screenshot({ path: out + '/book-editor.png', animations: 'disabled' })
  await click('Save draft')
  await dialog.getByText(/Draft saved/).waitFor()
  await click('Close books')
  await library.filter({ hasText: title }).waitFor()
  assert.equal(await library.count(), 1)
  await page.reload()
  await library.filter({ hasText: title }).click()
  await field('Heading 4').waitFor()
  assert.equal(await field('Heading 4').textContent(), headings[1])
  assert.equal(await field('Paragraph 5').getAttribute('lang'), 'fr')
  await page.setViewportSize({ width: 360, height: 840 })
  await fit()
  await page.screenshot({ path: out + '/book-phone.png', animations: 'disabled' })
  await click('Properties')
  await inspector.waitFor()
  assert.equal(await outline.isVisible(),false)
  await click('Chapters')
  await outline.waitFor()
  assert.equal(await inspector.isVisible(),false)
  await outline.getByText(headings[1], { exact:true }).click()
  await outline.waitFor({ state:'hidden' })
  assert.ok(await field('Heading 4').evaluate(n=>n===document.activeElement))
  await click('Properties')
  await page.keyboard.press('Escape')
  await inspector.waitFor({ state:'hidden' })
  await button('Properties').and(page.locator(':focus')).waitFor()
  assert.ok(await button('Properties').evaluate(n=>n===document.activeElement))
  await page.setViewportSize({ width: 1480, height: 1080 })
  await click('Preview')
  assert.deepEqual(await dialog.locator('.ab-preview h2').allTextContents(), headings)
  assert.equal(await dialog.locator('.ab-preview .ab-break').count(), 1)
  assert.equal(await field('Copy format').count(), 0)
  assert.equal(await button('Calendar reminder').count(), 0)
  const pending = page.waitForEvent('download')
  await click('Export book ZIP')
  const zip = unzipSync(await readFile(await (await pending).path()))
  const doc = readArticleFile(strFromU8(zip['article.json']))
  assert.equal(doc.kind, 'book')
  assert.equal(doc.locale, 'fr')
  assert.equal(doc.site, '')
  assert.equal(doc.scheduledAt, '')
  assert.deepEqual(doc.blocks.map(b => b.kind), ['h2', 'paragraph', 'pagebreak', 'h2', 'paragraph'])
  const reader = await browser.newPage()
  await reader.route('**/*', route => {
    issues.push(route.request().url())
    return route.abort()
  })
  await reader.setContent(strFromU8(zip['book.html']))
  assert.equal(await reader.locator('html').getAttribute('lang'), 'fr')
  assert.equal(await reader.locator('h1').textContent(), title)
  assert.equal(await reader.locator('#contents').textContent(), 'Sommaire')
  assert.deepEqual(await reader.locator('nav li a').allTextContents(), headings)
  assert.deepEqual(await reader.locator('section h2').allTextContents(), headings)
  await reader.locator('nav a').last().click()
  assert.equal(await reader.evaluate(() => location.hash), '#chapter-2')
  const pdf = await PDFDocument.load(await reader.pdf({ preferCSSPageSize: true }))
  assert.equal(pdf.getPageCount(), 2)
  await reader.close()
  const file = { name: 'article.json', mimeType: 'application/json', buffer: Buffer.from(zip['article.json']) }
  await click('All books')
  await dialog.locator('.ar-scroll[aria-busy="false"] .ar-import').waitFor()
  await field('Book file').setInputFiles(file)
  await dialog.getByText(/New unsaved book/).waitFor()
  assert.equal(await field('Heading 4').textContent(), headings[1])
  assert.equal(await field('Article language').inputValue(), 'fr')
  await click('Close books')
  await click('Discard')
  await button('Articles', modes).click()
  await library.filter({ hasText: editions[0].title }).waitFor()
  assert.equal(await library.count(), 2)
  assert.equal(await library.filter({ hasText: title }).count(), 0)
  await button('New article', gallery).click()
  await field('Paragraph 1').waitFor()
  assert.equal(await field('Site address').count(), 1)
  assert.equal(await button('Add chapter').count(), 0)
  await click('Close articles')
  await button('Browse & import', gallery).click()
  await dialog.locator('.ar-scroll[aria-busy="false"] .ar-import').waitFor()
  await field('Article file').setInputFiles(file)
  await dialog.getByRole('alert').getByText(/Choose article.json from a Studio article ZIP/).waitFor()
  assert.equal(await dialog.locator('.ar-row').count(), 2)
  await click('Close articles')
  console.log('Created, saved, reopened and printed a 2-chapter French book. Separate New design galleries, outline, inspector, HTML contents and ZIP passed.')
}

try {
  await page.goto(base + '/#planner')
  for (const { locale, cms, title, heading, phrase, caption, alt, list, rows } of editions) {
    await button('Articles', page).click()
    await dialog.locator('.ar-scroll[aria-busy="false"]').waitFor()
    if (await button('New article').isVisible()) await click('New article')
    await field('Article language').selectOption(locale)
    await dialog.getByRole('textbox', { name: 'Headline', exact: true }).fill(title)
    await field('Excerpt').fill(caption)
    const p = field('Paragraph 1')
    const paragraph = '🏺 Lomé · ' + phrase + ' · <atelier> & studio'
    await p.fill(paragraph)
    await p.evaluate((el, phrase) => {
      const node = el.firstChild
      const start = node.textContent.indexOf(phrase)
      window.getSelection().setBaseAndExtent(node, start, node, start + phrase.length)
    }, phrase)
    await p.dispatchEvent('mouseup')
    await click('Bold')
    await click('Insert link')
    await field('Link URL').fill(link)
    await click('Apply link')
    await checkLink(p, phrase)
    await add('h2')
    await field('Heading 2').fill(heading)
    await click('Insert Image')
    await field('Local photo 3').setInputFiles(photo)
    await button('Replace photo').waitFor()
    await field('Image 3 · Alt').fill(alt)
    await field('Image URL 3').fill(imageURL)
    await field('Caption 3').fill(caption)
    await add('list')
    await field('Bulleted list 4').fill(list[0])
    await field('Bulleted list 4').press('End')
    await field('Bulleted list 4').press('Enter')
    await page.keyboard.insertText(list[1])
    await add('table')
    for (const [i, row] of rows.entries())
      for (const [j, value] of row.entries()) await field('Table 5 · ' + (i + 1) + ' × ' + (j + 1)).fill(value)
    await field('Site address').fill('https://example.org/journal')
    await dialog.getByRole('combobox', { name: 'Website platform', exact: true }).selectOption(cms)
    await field('Publication time').fill('2038-09-14T10:30')
    await click('Save draft')
    await dialog.getByText(/Draft saved/).waitFor()

    await page.reload()
    await button('Articles', page).click()
    await dialog.locator('.ar-row').filter({ hasText: title }).click()
    await p.waitFor()
    assert.equal(await field('Article language').inputValue(), locale)
    assert.equal(await p.getAttribute('lang'), locale)
    assert.equal(await p.textContent(), paragraph)
    await checkLink(p, phrase)
    assert.equal(await field('Heading 2').textContent(), heading)
    assert.equal(await field('Image 3 · Alt').inputValue(), alt)
    assert.equal(await field('Caption 3').inputValue(), caption)
    assert.equal(await field('Bulleted list 4').textContent(), list.join('\n'))
    assert.equal(await field('Table 5 · 3 × 1').inputValue(), rows[2][0])
    await click('Preview')
    const preview = dialog.locator('.ab-preview')
    assert.equal(await preview.getAttribute('lang'), locale)
    assert.equal(await preview.locator('p').textContent(), paragraph)
    await checkLink(preview, phrase)
    assert.equal(await preview.locator('h2').textContent(), heading)
    assert.equal(await preview.locator('img').getAttribute('alt'), alt)
    assert.equal(await preview.locator('figcaption').textContent(), caption)
    assert.deepEqual(await preview.locator('li').allTextContents(), list)
    assert.deepEqual(await preview.locator('th,td').allTextContents(), rows.flat())
    await dialog.locator('.ar-scroll').evaluate(el => { el.scrollTop = 0 })
    await page.screenshot({ path: out + '/article-' + locale + '.png', animations: 'disabled' })

    await field('Copy format').selectOption('html')
    const html = await field('Text to copy').inputValue()
    assert.ok(html.includes('<a href="https://example.org/atelier?a=1&amp;b=2"><strong>' + phrase + '</strong></a>'))
    assert.ok(html.includes('&lt;atelier&gt; &amp; studio'))
    assert.ok(html.includes('<h2>' + heading + '</h2>'))
    assert.ok(html.includes('<li>' + list[1] + '</li>'))
    assert.ok(html.includes('<td>' + rows[2][0] + '</td>'))
    assert.ok(html.includes('<img src="' + imageURL + '" alt="' + alt + '">'))
    const pending = page.waitForEvent('download')
    await click('Export article ZIP')
    const archive = unzipSync(await readFile(await (await pending).path()))
    const portable = readArticleFile(strFromU8(archive['article.json']))
    assert.equal(portable.locale, locale)
    assert.equal(portable.kind, 'article')
    assert.equal(portable.status, 'draft')
    assert.deepEqual(portable.blocks[4].cells, rows)
    // The only expected HTML difference is the local photo source. Verify
    // that the referenced JPEG is the same one embedded in the saved draft.
    const name = Object.keys(archive).find(file => file.endsWith('.jpg'))
    const src = 'data:image/jpeg;base64,' + Buffer.from(archive[name]).toString('base64')
    assert.equal(portable.blocks[2].src, src)
    assert.equal(strFromU8(archive['body.html']).replace('src="' + name + '"', 'src="' + imageURL + '"'), html)
    const book = strFromU8(archive['book.html'])
    assert.ok(book.includes('<html lang="' + locale + '">'))
    assert.ok(book.includes(html.replace('src="' + imageURL + '"', 'src="' + src + '"')))

    await click('Submit for review')
    await field('Approved by').fill('Studio QA')
    await dialog.getByRole('checkbox').check()
    await click('Approve reminder')
    await dialog.getByText(/Reminder scheduled/).waitFor()
    await click('CMS request preview')
    const { body } = JSON.parse(await field('Request preview').inputValue())
    assert.equal(cms === 'wordpress' ? body.content : body.posts[0].html, html)
    await page.reload()
  }
  await checkBooks()
  assert.deepEqual(issues, [])
  console.log('EN/FR editor, SQLite reopen, styled links, pictures, lists, tables, WordPress and Ghost preview, ZIP and offline HTML agree.')
} finally {
  await browser.close()
}
