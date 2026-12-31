import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
const url = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      colorScheme: theme,
      serviceWorkers: 'block',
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
    const button = (name) => page.getByRole('button', { name, exact: true })
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({
        path: out + '/' + id + '-' + theme + '.png',
        animations: 'disabled',
        caret: 'hide',
      })
      console.log(theme, id)
    }
    await page.goto(url + '/#articles')
    await button('New article').click()
    const field = (name) => page.getByLabel(name, { exact: true })
    const title = 'The art of making shade'
    const sentence =
      'At noon, a courtyard becomes a place to meet. A canopy of leaves filters the sunlight.'
    await field('Headline').fill(title)
    await field('Excerpt').fill('What can a school courtyard teach us about living with the heat?')
    await field('Paragraph 1').fill(sentence)
    await field('New block type').selectOption('image')
    await button('Add block').click()
    await field('Local photo 2').setInputFiles('../assets/builtin/images/photographs/facade.jpg')
    await button('Replace photo').waitFor()
    await field('Image 2 · Alt').fill('Sunlight on a building façade')
    await field('Caption 2').fill('Light and shade in the city')
    await button('Move block 2 up').click()
    await field('Paragraph 2').waitFor()
    await button('Save draft').click()
    await page.getByText(/Draft saved/).waitFor()
    await page.locator('.ar-story').evaluate((el) => (el.scrollTop = 0))
    await shot('article')
    await button('Preview').click()
    const preview = page.locator('.wr-web')
    for (const [name, width] of [
      ['Desktop', 1200],
      ['Tablet', 768],
      ['Mobile', 390],
    ]) {
      await button(name).click()
      assert.equal(await preview.locator('article').evaluate((el) => el.offsetWidth), width)
      assert.equal(await preview.locator('h1').textContent(), title)
      await preview.getByRole('img', { name: 'Sunlight on a building façade' }).waitFor()
      assert.match(await preview.locator('.ab-preview').innerText(), /canopy of leaves/)
      if (name !== 'Tablet') await shot(name === 'Mobile' ? 'wrPhone' : 'wrBlog')
    }
    await button('Export HTML').click()
    await shot('wrTransfer')
    await button('Cancel').click()
    assert.equal(await button('Mobile').getAttribute('aria-pressed'), 'true')
    await button('Export HTML').click()
    const download = page.waitForEvent('download')
    await page
      .locator('.wr-transfer-dialog')
      .getByRole('button', { name: 'Export HTML', exact: true })
      .click()
    const files = unzipSync(await readFile(await (await download).path()))
    assert.ok(strFromU8(files['body.html']).includes(sentence))
    assert.ok(!files['draft.verso'] && !files['article.json'] && !files['body.md'])
    const media = strFromU8(files['body.html']).match(/src="([^"]+)"/)[1]
    assert.ok(files[media]?.length > 0, media)
    assert.ok(strFromU8(files['body.html']).includes('<h1>'+title+'</h1>'))
    const form=page.locator('.wr-transfer-dialog')
    await form.getByLabel('File name').fill('../bad')
    assert.ok(await form.getByRole('button',{name:'Export HTML'}).isDisabled())
    await form.getByLabel('File name').fill('Courtyard')
    for(const format of ['Markdown','Verso project']){
      await form.getByRole('radio',{name:format}).check()
      const pending=page.waitForEvent('download')
      await button('Export '+format).click()
      const file=await pending
      const entries=unzipSync(await readFile(await file.path()))
      if(format==='Markdown'){
        assert.equal(file.suggestedFilename(),'Courtyard.zip')
        assert.ok(strFromU8(entries['body.md']).includes(media))
        assert.deepEqual(Object.keys(entries).sort(),['body.md',media].sort())
      }else{
        assert.equal(file.suggestedFilename(),'Courtyard.verso')
        assert.equal(JSON.parse(strFromU8(entries['article.json'])).title,title)
      }
    }
    await button('Cancel').click()
    await page.setViewportSize({ width: 360, height: 740 })
    await button('Desktop').click()
    assert.ok(await preview.evaluate((el) => el.scrollWidth <= el.clientWidth))
    await button('Back to editor').click()
    assert.equal(await field('Paragraph 2').innerText(), sentence)
    await page.setViewportSize({ width: 1480, height: 960 })
    await button('Preview').click()
    await page.keyboard.press('Escape')
    await field('Headline').waitFor()
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
