import { documentProjects } from '../helpers/writing-gallery.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const url = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const fr = theme === 'dark'
    const page = await browser.newPage({
      colorScheme: theme,
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (r) =>
      r
        .request()
        .url()
        .startsWith(url + '/')
        ? r.continue()
        : r.abort(),
    )
    const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
    const field = (name) => page.getByLabel(name, { exact: true })
    await page.goto(url + '/#articles')
    await button('New article').click()
    const title = fr ? 'Le dossier scolaire' : 'The school courtyard'
    await field('Headline').fill(title)
    const language = page.locator('summary[aria-label="Language"]')
    if (!(await field('Article language').isVisible())) await language.click()
    await field('Article language').selectOption(fr ? 'fr' : 'en')
    const first = field('Paragraph 1')
    const text = fr ? 'La famille ont le dossier.' : 'They has the form.'
    const fixed = fr ? 'La famille a le dossier.' : 'They have the form.'
    await first.fill(text)
    await first.press('End')
    await first.press('Enter')
    const second = field('Paragraph 2')
    await second.fill(fr ? 'La bibliothèquue est ouverte.' : 'A beautifull library is open.')
    await first.press('Home')
    await button('Review writing').click()
    const panel = page.locator('.wr-proof')
    await panel.locator('[data-issue=grammar]').first().waitFor()
    await panel.locator('[data-issue=spelling]').first().waitFor()
    const previous = button('Previous suggestion',panel)
    const next = button('Next suggestion',panel)
    assert.ok(await previous.isDisabled())
    const count = await panel.locator('[data-issue]').count()
    assert.ok(count>=2)
    assert.equal(await panel.locator('[data-issue][data-current=true]').count(),1)
    await next.click()
    await panel.locator('[data-issue]').nth(1).filter({has:button('Show passage')}).waitFor()
    assert.equal(await panel.locator('[data-issue]').nth(1).getAttribute('data-current'),'true')
    assert.equal(await first.innerText(),text)
    const original = await panel.locator('[data-current=true] del').textContent()
    await button('Show passage',panel.locator('[data-current=true]')).click()
    assert.equal(await page.evaluate(()=>getSelection()?.toString()),original)
    assert.equal(await first.innerText(),text)
    await previous.click()
    assert.ok(await previous.isDisabled())
    await page.screenshot({ path: out + '/wrProof-' + theme + '.png', animations: 'disabled' })
    await button('Ignore', panel.locator('[data-issue=spelling]').first()).click()
    assert.equal(await first.innerText(), text)
    await button('Accept', panel.locator('[data-issue=grammar]').first()).click()
    assert.equal(await first.innerText(), fixed)
    assert.ok(
      await first.evaluate(
        (el) => el === document.activeElement && el.contains(getSelection().anchorNode),
      ),
    )
    await button('Undo body edit').click()
    assert.equal(await first.innerText(), text)
    await button('Redo body edit').click()
    assert.equal(await first.innerText(), fixed)
    await button('Save draft').click()
    await page.getByText(/Draft saved/).waitFor()
    await page.reload()
    await (await documentProjects(page, 'article')).filter({ hasText: title }).first().click()
    await first.waitFor()
    assert.equal(await first.innerText(), fixed)
    assert.equal(await field('Article language').inputValue(), fr ? 'fr' : 'en')
    assert.deepEqual(errors, [])
    console.log(theme, 'proof and persistence')
    await page.close()
  }
} finally {
  await browser.close()
}
