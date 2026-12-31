import { importBookFixture, openDocumentGroups } from '../helpers/document-folds.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir, readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
const base = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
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
    const board = page.locator('dialog.studio-articles')
    const button = (name, scope = board) => scope.getByRole('button', { name, exact: true })
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    await page.goto(base + '/#books')
    await importBookFixture(page, 'School code')
    const heading = board.getByLabel('Heading 1', { exact: true })
    const original = await heading.innerText()
    await button('Spread').click()
    const pages = board.locator('.wr-sheet')
    const left = await pages.nth(0).boundingBox()
    const right = await pages.nth(1).boundingBox()
    assert.equal(left.y, right.y)
    assert.ok(right.x >= left.x + left.width - 1)
    await heading.fill('Opening & introduction')
    await heading.press('End')
    await heading.press('ArrowLeft')
    const caret = () => page.evaluate(() => window.getSelection().focusOffset)
    const offset = await caret()
    assert.ok(offset > 0)
    await shot('wrBook')
    await button('Cover').click()
    await button('Front').click()
    await openDocumentGroups(page, 'Front text')
    await board.getByLabel('Cover title', { exact: true }).fill('Open air')
    await board.locator('.bc-artboard img').evaluate((el) => el.decode())
    await shot('wrCover')
    await button('Edit pages').click()
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Heading 1')
    assert.equal(await caret(), offset)
    await button('Undo body edit').click()
    assert.equal(await heading.innerText(), original)
    await button('Redo body edit').click()
    assert.equal(await heading.innerText(), 'Opening & introduction')
    await button('Contents').click()
    await button('Update contents').click()
    await board.locator('.wr-contents').getByText('Opening & introduction', { exact: true }).waitFor()
    await shot('wrContents')
    await button('Back to book').click()
    assert.equal(await heading.innerText(), 'Opening & introduction')
    await button('Contents').click()
    await board.locator('.wr-contents button').last().click()
    await page.waitForFunction(() => document.activeElement?.innerText === 'Club record')
    await button('Publish').click()
    await button('Print PDF').click()
    const modal = board.locator('.wr-book-output')
    await modal.getByLabel('Paper', { exact: true }).selectOption('A5')
    await modal.getByLabel('First page').fill('0')
    assert.ok(await button('Print', modal).isDisabled())
    await modal.getByLabel('First page').fill('1')
    await shot('wrPrint')
    await modal.getByLabel('First page').fill('4')
    await page.evaluate(() => {
      const observer = new MutationObserver(() => {
        const frame = document.querySelector('iframe[sandbox*="allow-modals"][srcdoc]')
        if (!frame) return
        window.printSource = frame.srcdoc
        observer.disconnect()
      })
      observer.observe(document.body, { childList: true })
    })
    await button('Print', modal).click()
    await page.waitForFunction(() => !!window.printSource)
    const source = await page.evaluate(() => window.printSource)
    assert.match(source, /size:A5/)
    assert.match(source, /Club record/)
    assert.doesNotMatch(source, /Opening &amp; introduction/)
    const proof = await browser.newPage()
    await proof.setContent(source)
    await proof.pdf({ path: out + '/' + theme + '.pdf', preferCSSPageSize: true })
    await proof.close()
    await button('Cancel', modal).click()
    await button('Digital book').click()
    await modal.getByLabel('File name').fill('School code')
    await shot('wrEbook')
    const download = page.waitForEvent('download')
    await button('Export book', modal).click()
    const file = await download
    assert.equal(file.suggestedFilename(), 'School code.epub')
    await file.saveAs(out + '/' + theme + '.epub')
    const epub = unzipSync(await readFile(await file.path()))
    assert.equal(Object.keys(epub)[0], 'mimetype')
    assert.equal(strFromU8(epub.mimetype), 'application/epub+zip')
    assert.match(strFromU8(epub['EPUB/nav.xhtml']), /Opening &amp; introduction/)
    assert.ok(epub['EPUB/cover.jpg'].length > 100)
    assert.ok(!epub['article.json'])
    await button('Cancel', modal).click()
    await button('Write').click()
    assert.equal(await heading.innerText(), 'Opening & introduction')
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
