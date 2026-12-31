import {projectInput} from '../helpers/native.mjs'
// Real local SQLite workspace. No live site, sign-in, or publishing channel.
import { documentProjects, importDocument } from '../helpers/writing-gallery.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createProject } from '../../src/features/projects/model.ts'
import { mkdir, readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/articles'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({
  viewport: { width: 1400, height: 920 },
  timezoneId: 'Africa/Lome',
  permissions: ['clipboard-read', 'clipboard-write'],
})
page.setDefaultTimeout(7000)
const issues = []
page.on('pageerror', (e) => issues.push(e.message))
await page.route('**/*', (route) => {
  const url = route.request().url()
  if (url.startsWith(base + '/') || url.startsWith('blob:') || url.startsWith('data:'))
    return route.continue()
  issues.push(url)
  return route.abort()
})
const dialog = page.locator('dialog.studio-articles')
const button = (n, el = dialog) => el.getByRole('button', { name: n, exact: true })
const click = (n, el) => button(n, el).click()
const inspect = (name) => dialog.getByRole('tab',{name,exact:true}).click()
const group = async (name) => {
  const header = dialog.locator(`#wr-properties summary[aria-label="${name}"]:visible`)
  await header.waitFor()
  if (!(await header.evaluate(node => node.parentElement.open))) await header.click()
}
const label = (n) => dialog.getByLabel(n, { exact: true })
const shot = async (n) => {
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: out + '/' + n + '.png' })
}
const list = async () => await (await page.request.get(base + '/api/articles')).json()
const open = async () => {
  await page.goto(base + '/#projects')
  await importDocument(page, 'article')
  await dialog.waitFor()
}
const expectFit = async () =>
  assert.ok(
    await dialog.evaluate((el) =>
      ['.ar-scroll', '.ar-story', 'aside', '.ar-top', '.ar-list'].every((s) => {
        const node = el.querySelector(s)
        return !node || node.scrollWidth <= node.clientWidth + 1
      }),
    ),
    'Article editor fits',
  )
const download = async (n) => {
  const result = page.waitForEvent('download')
  await click(n)
  const file = await result
  return readFile(await file.path())
}
const approve = async () => {
  await group('Review')
  await label('Approved by').fill('Studio editor')
  assert.ok(await button('Approve reminder').isDisabled())
  await dialog.getByRole('checkbox').check()
  await click('Approve reminder')
  await dialog.getByText(/Reminder scheduled/).waitFor()
}
try {
  await open()
  await click('New article')
  const title = 'Inside the print workshop'
  await dialog.getByRole('textbox', { name: 'Headline', exact: true }).fill(title)
  await label('Excerpt').fill('A morning with the artists keeping hand printing alive in Lomé.')
  await label('Paragraph 1').fill(
    'Every Saturday, the doors open at **nine**. Our team sets out the paper, rollers and inks before the first visitors arrive.',
  )
  await label('New block type').selectOption('h2')
  await click('Add block')
  await label('Heading 2').fill('From sketch to print')
  await label('New block type').selectOption('paragraph')
  await click('Add block')
  await label('Paragraph 3').fill(
    'Follow a design from the first pencil line to the final pull. [Reserve a place](https://example.org/visit) or come to watch.',
  )
  // A dropped response must leave the author in control of the draft.
  await page.route('**/api/articles/*', async (route) => {
    if (route.request().method() === 'PUT') return route.abort('internetdisconnected')
    return route.fallback()
  })
  await label('Paragraph 3').press('Control+s')
  await dialog.getByText(/Verso could not confirm/).waitFor()
  assert.equal(await dialog.getByRole('textbox', { name: 'Headline', exact: true }).inputValue(), title)
  assert.equal((await list()).length, 0)
  await page.unroute('**/api/articles/*')
  await click('Publish')
  await group('Destination')
  await label('Site address').fill('example.org')
  await label('Site address').press('Control+s')
  await dialog.getByText(/Draft saved/).waitFor()
  await inspect('Files')
  assert.equal(await dialog.locator('.ar-transfer details[open]').count(), 0)
  await group('Editable archive')
  await dialog.getByText(/Enter a complete HTTPS site address/).waitFor()
  assert.ok(await button('Export article ZIP').isDisabled())
  await inspect('Site')
  await group('Destination')
  await label('Site address').fill('https://example.org/journal')
  await label('URL slug (optional)').fill('inside-the-print-workshop')
  await inspect('Time')
  await group('Schedule')
  await dialog.getByRole('combobox', { name: 'Time zone', exact: true }).selectOption('Africa/Lome')
  await label('Publication time').fill('2038-09-14T10:30')
  await click('Write')
  await dialog.getByRole('textbox', { name: 'Headline', exact: true }).focus()
  await dialog.locator('.ar-scroll').evaluate((n) => (n.scrollTop = 0))
  await expectFit()
  await shot('write')
  await click('Preview')
  await click('Publishing tools')
  await inspect('Files')
  await group('Editable archive')
  assert.ok(await button('Export article ZIP').isDisabled())
  await click('Write')
  await click('Save draft')
  await dialog.getByText(/Draft saved/).waitFor()
  await click('Preview')
  await click('Publishing tools')
  await inspect('Files')
  await group('Copy to your CMS')
  await group('Editable archive')
  await dialog.locator('.ab-preview strong').getByText('nine').waitFor()
  await expectFit()
  await shot('preview')
  await click('Copy')
  await dialog.getByText(/Copied\./).waitFor()
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /From sketch to print/)
  await dialog.locator('.ar-transfer summary[aria-label="Copy to your CMS"]').press('Space')
  assert.equal(await button('Copy').count(), 0)
  assert.ok(await button('Export article ZIP').isVisible())
  const exported = unzipSync(await download('Export article ZIP'))
  assert.match(strFromU8(exported['body.html']), /<strong>nine<\/strong>/)
  assert.match(strFromU8(exported['body.md']), /## From sketch to print/)
  assert.match(strFromU8(exported['README.txt']), /2038-09-14T10:30/)
  await inspect('Time')
  await group('Review')
  await click('Submit for review')
  await approve()
  await inspect('Files')
  await group('Calendar reminder')
  const rem = (await download('Calendar reminder')).toString()
  assert.match(rem, /DTSTART:20380914T103000Z/)
  await group('CMS request preview')
  await click('CMS request preview')
  const wp = JSON.parse(await label('Request preview').inputValue())
  assert.equal(wp.body.status, 'future')
  assert.match(wp.url, /journal\/wp-json\/wp\/v2\/posts$/)
  assert.match(wp.body.content, /<strong>nine<\/strong>/)
  assert.equal((await list())[0].status, 'queued')
  await dialog.locator('.ar-scroll').evaluate((el) => (el.scrollTop = 0))
  await shot('wordpress')
  assert.equal(JSON.parse(strFromU8(unzipSync(exported['draft.verso'])['article.json'])).title, title)
  for (const width of [320, 360, 768, 1024]) {
    await page.setViewportSize({ width, height: 820 })
    await expectFit()
    if (width === 360) {
      await dialog.locator('.ar-scroll').evaluate((n) => (n.scrollTop = 0))
      await shot('phone')
    }
  }
  await page.setViewportSize({ width: 1400, height: 920 })
  await click('Close articles')
  await page.goto(base+'/#planner')
  await page.locator('.ag-job').filter({hasText:title}).waitFor()
  assert.equal(await button('Articles',page).count(),0)
  await shot('planner')
  await page.locator('.ag-job').filter({hasText:title}).locator('.iconbtn').click()
  await dialog.getByText('Reminder set',{exact:true}).waitFor()
  await click('Close articles')
  await (await documentProjects(page, 'article')).filter({hasText:title}).click()
  await group('Reminder actions')
  await click('Return to draft')
  await click('Confirm')
  await button('Save draft').waitFor()
  assert.equal((await list())[0].by, undefined)
  await click('Publish')
  await group('Destination')
  await dialog.getByRole('combobox', { name: 'Website platform', exact: true }).selectOption('ghost')
  await inspect('Time')
  await group('Review')
  await click('Submit for review')
  await approve()
  await inspect('Files')
  await group('CMS request preview')
  await click('CMS request preview')
  const ghost = JSON.parse(await label('Request preview').inputValue())
  assert.equal(ghost.body.posts[0].status, 'scheduled')
  await inspect('Time')
  await group('Reminder actions')
  await click('Cancel reminder')
  await click('Confirm')
  await dialog.getByText('Cancelled', { exact: true }).waitFor()
  await group('Reminder actions')
  await click('Return to draft')
  await click('Confirm')
  await click('Publish')
  await group('Destination')
  await dialog.getByRole('combobox', { name: 'Website platform', exact: true }).selectOption('manual')
  await inspect('Time')
  await group('Schedule')
  await click('Now')
  await group('Review')
  await click('Submit for review')
  await approve()
  await group('Publication')
  await label('Published URL (optional)').fill('https://example.org/journal/workshop')
  await dialog.getByRole('checkbox').check()
  await click('Mark as published')
  await dialog.getByText(/Manually confirmed/).waitFor()
  await click('Duplicate as draft')
  await dialog.getByRole('textbox', { name: 'Headline', exact: true }).waitFor()
  await dialog.getByRole('textbox', { name: 'Headline', exact: true }).fill('A new draft')
  await click('All articles')
  assert.ok(await button('Keep working').evaluate((el) => el === document.activeElement))
  await page.keyboard.press('Enter')
  await click('Save draft')
  await dialog.getByText(/Draft saved/).waitFor()
  await click('All articles')
  await dialog.locator('.ar-row').nth(1).waitFor()
  await shot('articles')
  assert.equal((await list()).length, 2)
  await click('Close articles')
  await open()
  await dialog.locator('.ar-row').filter({ hasText: 'A new draft' }).click()
  const row = (await list()).find((r) => r.status === 'draft')
  const address = base + '/api/articles/' + row.id
  const prev = await (await page.request.get(address)).json()
  assert.ok((await page.request.put(address, { data: { ...prev, title: 'An intervening edit' } })).ok())
  await dialog.getByRole('textbox', { name: 'Headline', exact: true }).fill('Keep both versions')
  await click('Save draft')
  await click('Save a separate copy')
  await dialog.getByText(/Draft saved/).waitFor()
  assert.deepEqual(
    (await list()).map((r) => r.title).sort(),
    ['An intervening edit', 'Keep both versions (copy)', title].sort(),
  )
  await click('Delete draft')
  await click('Confirm')
  await dialog.getByText('Draft removed.').waitFor()
  assert.equal((await list()).length, 2)
  await dialog
    .locator('input[type="file"]')
    .setInputFiles({name:'draft.verso',mimeType:'application/vnd.verso.project+zip',buffer:Buffer.from(exported['draft.verso'])})
  await dialog.getByText(/New unsaved copy/).waitFor()
  assert.equal(await dialog.getByRole('textbox', { name: 'Headline', exact: true }).inputValue(), title)
  assert.equal((await list()).length, 2)
  await page.setViewportSize({ width: 360, height: 800 })
  await expectFit()
  await shot('import-phone')
  await click('Save draft')
  await dialog.getByText(/Draft saved/).waitFor()
  const imported = (await list()).find((item) => item.title === title && item.status === 'draft')
  assert.equal(imported.revision, 1)
  await click('All articles')
  await dialog.locator('.ar-row').nth(2).waitFor()
  await expectFit()
  await shot('queue-phone')
  await click('Close articles')
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto(base + '/#projects')
  const french = createProject()
  french.locale = 'fr'
  await page.locator('.ss-projects input[accept*=".verso,"]').setInputFiles(projectInput(french))
  await page.locator('.pe-board canvas').first().waitFor()
  await open()
  await click('Nouvel article')
  await dialog.getByRole('textbox', { name: 'Titre', exact: true }).fill('Une matinée à l’atelier')
  await label('Paragraphe 1').fill(
    'Chaque samedi à **neuf heures**, nous ouvrons les portes de notre atelier de gravure à Lomé.',
  )
  await click('Publier')
  await group('Destination')
  await label('Adresse du site').fill('https://example.org/journal')
  await dialog.locator('.ab-preview strong').getByText('neuf heures').waitFor()
  await expectFit()
  await shot('article-fr')
  await page.setViewportSize({ width: 360, height: 800 })
  await expectFit()
  await shot('article-fr-phone')
  assert.deepEqual(issues, [])
  console.log(
    'Articles passed local drafting, rich copy and ZIP, review, WordPress and Ghost request previews, iCalendar, manual confirmation, narrow layouts, concurrent edits and reopening. No site requests.',
  )
} catch (e) {
  console.error((await dialog.innerText().catch(() => '')).slice(-720))
  await shot('failure')
  throw e
} finally {
  await browser.close()
}
