// Disposable local database. Exercise native input through the real editors.
import { documentProjects } from '../helpers/writing-gallery.mjs'
import { createProject, clonePage } from '../../src/features/projects/model.ts'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || '7891')
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1366, height: 810 } })
page.setDefaultTimeout(7500)
const errors = []
page.on('pageerror', e => errors.push(e.message))
const board = page.locator('dialog.studio-articles')
const panel = page.locator('.vs-spelling-panel')
const button = (name, root = page) => root.getByRole('button', { name, exact: true })
const field = name => board.getByLabel(name, { exact: true })
const press = key => page.keyboard.press(key)
const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
const original = 'Good xriting starts here.'
const revised = 'Good writing starts here.'
const focusWord = async (el, text) => {
  await el.focus()
  await el.evaluate((node, word) => {
    const tree = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
    for (let part = tree.nextNode(); part; part = tree.nextNode()) {
      const start = part.textContent.indexOf(word)
      if (start < 0) continue
      window.getSelection().setBaseAndExtent(part, start, part, start + word.length)
      return
    }
    throw Error('Missing text ' + word)
  }, text)
  await el.dispatchEvent('mouseup')
}
async function fix(el, viaButton = false) {
  if (viaButton) await button('Check spelling').click()
  else await press('F7')
  await panel.locator('mark').waitFor()
  assert.equal(await panel.locator('mark').textContent(), 'xriting')
  await button('writing', panel).click()
  await panel.waitFor({ state: 'hidden' })
  await settle()
  assert.ok(await el.evaluate(node => document.activeElement === node))
}
async function documentCheck(kind) {
  const book = kind === 'book'
  const name = 'Proofreading a ' + kind
  await page.goto(base + '/#' + kind + 's')
  await button('New ' + kind).click()
  await field('Headline').fill(name)
  if (book) await field('Heading 1').fill('First chapter')
  const paragraph = field('Paragraph ' + (book ? 2 : 1))
  await paragraph.fill('They has the file.')
  await focusWord(paragraph,'has')
  await button('Bold',board).click()
  await focusWord(paragraph,'has')
  await press('F7')
  await button('has → have',panel).click()
  await settle()
  assert.equal(await paragraph.textContent(),'They have the file.')
  assert.equal(await page.evaluate(()=>getSelection().toString()),'have')
  assert.equal(await paragraph.evaluate(el=>[...el.querySelectorAll('span')].some(node=>node.style.fontWeight==='700'&&node.textContent==='have')),true)
  await press('Control+z')
  assert.equal(await paragraph.textContent(),'They has the file.')
  await press('Control+y')
  assert.equal(await paragraph.textContent(),'They have the file.')
  await paragraph.fill(original)
  await focusWord(paragraph, 'xriting')
  await button('Bold', board).click()
  await focusWord(paragraph, 'xriting')
  await button('Insert link', board).click()
  await field('Link URL').fill('https://example.org/guide')
  await button('Apply link', board).click()
  await focusWord(paragraph, 'xriting')
  const link = paragraph.locator('.ab-inline-link')
  assert.equal(await link.textContent(), 'xriting')
  await fix(paragraph, book)
  assert.equal(await paragraph.textContent(), revised)
  assert.equal(await page.evaluate(() => getSelection().toString()), 'writing')
  assert.equal(await link.textContent(), 'writing')
  assert.equal(await link.evaluate(node => node.style.fontWeight), '700')
  await press('Control+z')
  assert.equal(await paragraph.textContent(), original)
  assert.equal(await link.textContent(), 'xriting')
  await press('Control+y')
  assert.equal(await paragraph.textContent(), revised)
  await button('Save draft', board).click()
  await board.getByText(/Draft saved/).waitFor()
  await button('Close ' + kind + 's', board).click()
  await page.reload()
  await (await documentProjects(page, kind)).filter({ hasText: name }).click()
  await link.waitFor()
  assert.equal(await link.textContent(), 'writing')
  assert.equal(await link.getAttribute('title'), 'https://example.org/guide')
  assert.equal(await link.evaluate(node => node.style.fontWeight), '700')
  await button('Close ' + kind + 's', board).click()
  console.log(kind, 'rich replacement, selection, undo/redo, link, save and reopen passed')
}

try {
  await documentCheck('article')
  await documentCheck('book')
  // A new workspace has no example carousel to proofread.
  const carousel=createProject()
  carousel.contentType='carousel'
  carousel.pages.push(clonePage(carousel.pages[0]))
  assert.ok((await page.request.put(base+'/api/projects/'+carousel.id,{data:carousel})).ok())
  await page.reload()
  await (await documentProjects(page, 'carousel')).first().click()
  await page.locator('.pe-board canvas').first().waitFor()
  await page.locator('.sv-modes button[data-stage=write]').click()
  const headline = page.locator('.sv-field[data-field=title] .sv-copy').first()
  await headline.fill(original)
  await focusWord(headline, 'xriting')
  await fix(headline)
  assert.equal(await headline.textContent(), revised)
  assert.equal(await page.evaluate(() => getSelection().toString()), 'writing')
  await page.locator('.sv-modes button[data-stage=publish]').click()
  await page.locator('.sv-inspector summary[aria-label="Caption"]').click()
  const caption = page.getByLabel('Post caption', { exact: true })
  await caption.fill('Keep thiss line.\n' + original)
  await caption.evaluate(el => {
    const at = el.value.indexOf('xriting')
    el.setSelectionRange(at, at + 7)
  })
  await button('Bold').click()
  await settle()
  await fix(caption)
  assert.equal(await caption.inputValue(), 'Keep thiss line.\n' + revised)
  assert.equal(await page.locator('.cap-manual .sp-rich strong').textContent(), 'writing')
  await press('Control+z')
  assert.equal(await caption.inputValue(), 'Keep thiss line.\n' + original)
  assert.deepEqual(errors, [])
  console.log('Project writing, caption paragraph scope, bold and native undo passed')
} catch (e) {
  console.error(await panel.innerText({timeout: 250}).catch(() => ''), errors)
  throw e
} finally {
  await browser.close()
}
