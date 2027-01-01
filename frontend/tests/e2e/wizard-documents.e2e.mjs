// Run with packaging/checks/acceptance.sh wizard-documents on an isolated profile.
// Both documents use one accepted local image. No destination is contacted.
import { documentProjects } from '../helpers/writing-gallery.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || '7891')
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1366, height: 820 } })
page.setDefaultTimeout(8500)
const out = process.env.STUDIO_RESULTS || 'test-results/wizard-documents'
await mkdir(out, { recursive: true })
const shot = name => page.screenshot({ path: out + '/' + name + '.png', animations: 'disabled', caret: 'hide' })
const errors = []
page.on('pageerror', e => errors.push(e.message))
await page.route('**/*', route => {
  const href = route.request().url()
  if (href.startsWith(url + '/') || /^(data|blob):/.test(href)) return route.continue()
  errors.push(href)
  return route.abort()
})

const wizard = page.locator('dialog.cw-shell')
const board = page.locator('dialog.studio-articles')
const button = (root, name) => root.getByRole('button', { name, exact: true })
const field = (root, name) => root.getByLabel(name, { exact: true })
const next = label => button(wizard.locator('footer'), label).click()
const open = () => button(page, 'Content wizard').click()
const accept = wizard.getByRole('checkbox', { name: /I can use this image/ })
const write = button(wizard, 'Open in Write')
const rows = async () => (await page.request.get(url + '/api/articles')).json()
const title = 'School admissions explained'
const alt = 'A speaker at an education forum'
const docs = [
  { kind: 'article', tab: 'Article', close: 'Close articles', text: 'Families can ask for a copy of the checklist.',
    caption: 'A school application checklist to share with parents.', network: 'LinkedIn' },
  { kind: 'book', tab: 'Book', close: 'Close books', text: 'Use the next chapters to plan each stage of admission.',
    caption: 'Read the admissions guide chapter by chapter.', network: 'Facebook' },
]

async function checkSizes(root, selector) {
  for (const [width, height] of [[320, 680], [768, 1024], [1100, 620], [1366, 820]]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    })
    const bad = await root.locator(selector).evaluateAll(els =>
      els.filter(el => el.scrollWidth > el.clientWidth + 2).map(el => [el.className, el.scrollWidth, el.clientWidth]))
    assert.deepEqual(bad, [], 'Unexpected overflow at ' + width + ' × ' + height + ': ' + JSON.stringify(bad))
  }
}

async function preview(network, caption) {
  await button(board, 'Publish').click()
  await button(board, 'Social preview').click()
  await board.locator('.sv-social[data-network="' + network.toLowerCase() + '"]').waitFor()
  assert.equal(await field(board, 'Preview network').inputValue(), network.toLowerCase())
  const group = board.locator('details.sv-fold > summary[aria-label="Post text"]')
  if (!(await group.evaluate(node => node.parentElement.open))) await group.click()
  assert.equal(await board.getByRole('textbox', { name: 'Post text', exact: true }).inputValue(), caption)
  await checkSizes(board, '.ar-scroll,.ar-story,.wr-social-view,.sv-social,.wr-social-caption')
}

try {
  await page.goto(url + '/#create')
  await open()
  await field(wizard, 'Topic or idea').fill('School admissions')
  await next('Choose formats')
  for (const box of await wizard.locator('.cw-formats input').all()) await box.uncheck()
  for (const doc of docs) await field(wizard, doc.tab).check()
  await next('Find a headline')
  await wizard.locator('.cw-options button').first().click()
  await wizard.getByRole('textbox', { name: 'Headline', exact: true }).fill(title)
  await next('Create drafts')
  for (const doc of docs) {
    await button(wizard, doc.tab).click()
    const paragraph = field(wizard, 'Paragraph 1')
    assert.ok((await paragraph.inputValue()).length)
    await paragraph.fill(doc.text)
  }
  await button(wizard, docs[0].tab).click()
  await next('Review')
  await button(wizard,'Single draft').click()
  await wizard.locator('.cw-suggestions button').first().click()
  await field(wizard, 'Image description').fill(alt)
  const label = await wizard.locator('.cw-photo span').innerText()
  const credit = label === 'Selected for all formats' ? '' : label

  for (const [i, doc] of docs.entries()) {
    await button(wizard, doc.tab).click()
    await wizard.getByRole('combobox', { name: 'Destination' }).selectOption(doc.network)
    await field(wizard, 'Accompanying text').fill(doc.caption)
    await wizard.locator('.cw-preview article').getByText(doc.text, { exact: true }).waitFor()
    await wizard.locator('.cw-preview img').evaluate(img => img.decode())
    await checkSizes(wizard, '.cw-top,.cw-bottom,.cw-content,.cw-inner,.cw-adjust,.cw-review,.cw-preview,.cw-photo')
    assert.equal(await field(wizard, 'Accompanying text').inputValue(), doc.caption)
    assert.equal(await field(wizard, 'Image description').inputValue(), alt)
    assert.equal(await accept.isChecked(), false)
    assert.equal(await write.isDisabled(), true)
    await accept.check()
    await shot(doc.kind + '-review')
    await write.click()
    await field(board, 'Headline').waitFor()
    assert.equal(await field(board, 'Headline').inputValue(), title)
    assert.equal(await field(board, 'Excerpt').inputValue(), '')
    assert.equal((await rows()).length, i)
    const paragraph = board.locator('.ab-field').filter({ hasText: doc.text })
    await paragraph.waitFor()
    await shot(doc.kind + '-write')
    doc.updated = doc.text + ' Edited in Write.'
    await paragraph.fill(doc.updated)
    await button(board, 'Save draft').click()
    await board.getByText(/Draft saved/).waitFor()
    await preview(doc.network, [doc.caption, credit].filter(Boolean).join('\n\n'))
    await shot(doc.kind + '-social')
    if (doc.kind === 'book') {
      await board.locator('.wr-social-cover img').evaluate(img => img.decode())
      await button(board, 'Design').click()
      await button(board, 'Cover').click()
      await board.locator('.bc-artboard img').evaluate(img => img.decode())
      const front=button(board.getByRole('group',{name:'Active panel',exact:true}), 'Add to Front')
      await front.click()
      assert.equal(await front.getAttribute('aria-pressed'),'true')
      await board.getByRole('status',{name:'Cover inspector selection',exact:true}).getByText('Front',{exact:true}).waitFor()
      await shot('book-design')
      const face = await board.locator('.bc-artboard img').getAttribute('src')
      assert.ok(decodeURIComponent(face).includes('data:image/jpeg;base64,'))
    } else {
      await board.locator('.wr-social-card img').evaluate(img => img.decode())
      assert.equal(await board.locator('.wr-social-card img').getAttribute('alt'), alt)
    }
    await button(board, doc.close).click()
    await wizard.waitFor()
    await button(wizard,'Single draft').click()
    const list = await rows()
    assert.equal(list.length, i + 1)
    const record = list.find(r => (r.kind || 'article') === doc.kind)
    assert.equal(record.status, 'draft')
    assert.equal(record.revision, 1)
    assert.equal(record.excerpt, '')
    assert.ok(!record.scheduledAt)
    const saved = await (await page.request.get(url + '/api/articles/' + record.id)).json()
    assert.ok(saved.blocks.some(b => b.text === doc.updated))
    assert.equal(saved.blocks[0].alt, alt)
    assert.equal(saved.blocks[0].caption || '', credit)
    if(doc.kind==='article')assert.equal(saved.editorial.socialCaptions[doc.network.toLowerCase()], [doc.caption,credit].filter(Boolean).join('\n\n'))
    if (doc.kind === 'book') {
      assert.equal(saved.layout.toc, true)
      assert.equal(saved.layout.cover.elements[0].src, saved.blocks[0].src)
    }
  }
  await button(wizard, 'Close wizard').click()
  await page.reload()
  await open()
  await button(wizard,'Single draft').click()
  await field(wizard, 'Image description').waitFor()
  assert.equal(await field(wizard, 'Image description').inputValue(), alt)
  assert.equal(await accept.isChecked(), false)
  for (const doc of docs) {
    await button(wizard, doc.tab).click()
    assert.equal(await field(wizard, 'Accompanying text').inputValue(), doc.caption)
  }
  await button(wizard, 'Close wizard').click()
  for (const doc of docs) {
    await (await documentProjects(page, doc.kind)).filter({ hasText: title }).click()
    await board.locator('.ab-field').filter({ hasText: doc.updated }).waitFor()
    await button(board, 'Preview').click()
    if (doc.kind === 'book') {
      const reader = page.frameLocator('.bk-preview iframe')
      await reader.locator('#contents').waitFor()
      await reader.getByText(doc.updated).waitFor()
    } else {
      await board.locator('.wr-web').getByText(doc.updated).waitFor()
      await button(board, 'Back to editor').click()
    }
    // Article private-network captions now persist by design; neither they
    // nor the book wizard's temporary caption changes the saved CMS excerpt.
    await preview('LinkedIn', doc.kind==='article'&&doc.network==='LinkedIn'?[doc.caption,credit].filter(Boolean).join('\n\n'):'')
    await button(board, doc.close).click()
  }
  assert.deepEqual(errors, [])
  console.log('Wizard article and book passed with accepted photo, captions, editable cover, save and reopen.')
} catch (e) {
  console.error((await page.locator('dialog[open]').last().innerText({ timeout: 500 }).catch(() => '')).slice(0, 1000))
  throw e
} finally {
  await browser.close()
}
