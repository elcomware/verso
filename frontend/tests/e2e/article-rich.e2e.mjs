// Exercise the actual editor, SQLite and offline handoff. No remote media or CMS.
import { execFileSync } from 'node:child_process'
import { openDocumentGroups } from '../helpers/document-folds.mjs'
import { documentProjects } from '../helpers/writing-gallery.mjs'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { strFromU8, unzipSync } from 'fflate'
import { PDFDocument } from 'pdf-lib'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/article-rich'
await mkdir(out, { recursive: true })
const desktop = { width: 1460, height: 1008 }
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined, args: ['--disable-gpu'] })
const context = await browser.newContext({ viewport: desktop, timezoneId: 'Africa/Lome' })
const issues = []
context.setDefaultTimeout(9000)
context.on('weberror', e => issues.push(e.error().message))
await context.route('**/*', route => {
  const url = route.request().url()
  if (url.startsWith(base + '/') || /^(blob|data):/.test(url)) return route.continue()
  issues.push(url)
  return route.abort()
})
const page = await context.newPage()
const dialog = page.locator('dialog.studio-articles')
const button = (name, scope = dialog) => scope.getByRole('button', { name, exact: true })
const click = name => button(name).click()
const field = name => dialog.getByLabel(name, { exact: true })
const title = 'The shape of a clay pot'
const alt = 'A potter holds a red clay vessel beside the studio window.'
const photo = fileURLToPath(new URL('../../../assets/builtin/images/photographs/clay.jpg', import.meta.url))
const bookURL = 'https://example.org/notebook'
const equation = 'V = \\frac{πd^{2}h}{4}'
const rows = [['Vessel', 'Diameter', 'Height'], ['Tea bowl', '10 cm', '6 cm'], ['Water jug', '14 cm', '19 cm']]
const preview = dialog.locator('.ab-preview')
const open = async () => {
  await page.goto(base + '/#articles')
  await button('New article',page).click()
  await dialog.locator('.ar-scroll[aria-busy="false"]').waitFor()
}
const add = async kind => {
  await field('New block type').selectOption(kind)
  await click('Add block')
}
const select = async (name, phrase) => {
  const target = field(name)
  await target.focus()
  await target.evaluate((el, phrase) => {
    const node = el.firstChild
    const start = node.textContent.indexOf(phrase)
    if (start < 0) throw Error('Selection missing')
    window.getSelection().setBaseAndExtent(node, start, node, start + phrase.length)
  }, phrase)
  await target.dispatchEvent('mouseup')
}
const top = async () => {
  await dialog.locator('.ar-scroll').evaluate(el => { el.scrollTop = 0 })
  await page.mouse.move(1, 1)
}
const fit = async () => {
  for (const selector of ['.ar-top', '.ar-scroll', '.ar-story', 'aside', '.ab-preview']) {
    const item = dialog.locator(selector)
    if (await item.count()) {
      assert.ok(await item.evaluate(el => el.scrollWidth <= el.clientWidth + 1), selector + ' fits at ' + page.viewportSize().width)
    }
  }
}
const shot = async (name, target = page) => {
  await target.evaluate(async () => {
    await document.fonts.ready
    await Promise.all(Array.from(document.images, picture => picture.decode()))
  })
  await target.screenshot({ path: out + '/article-rich-' + name + '.png', animations: 'disabled', caret: 'hide' })
}
const download = async name => {
  const pending = page.waitForEvent('download')
  await click(name)
  return readFile(await (await pending).path())
}
try {
  await open()
  if (await button('New article').isVisible()) await click('New article')
  await dialog.getByRole('textbox', { name: 'Headline', exact: true }).fill(title)
  await field('Excerpt').fill('A morning at the potter’s bench in Lomé.')
  await field('Paragraph 1').fill('The first mark is a hollow. Ama turns a ball of clay in one hand and presses her thumb into its centre. With each turn, the walls rise a little higher.')
  await select('Paragraph 1', 'The first mark is a hollow.')
  await click('Bold')
  await field('Text colour').fill('#95472d')
  await field('Highlight colour').fill('#fcebdc')
  await field('Selection size').selectOption('110')
  await field('Typeface').selectOption('serif')
  await field('Block font size').selectOption('20')
  await field('Line spacing').selectOption('150')
  await click('Insert Image')
  await button('Media library').first().click()
  const library = page.getByRole('dialog',{name:'Choose an image'})
  await library.getByRole('button',{name:'Preview Light & shadow'}).click()
  await library.getByRole('button',{name:'Choose image',exact:true}).click()
  await button('Replace photo').waitFor()
  const libraryPhoto = await dialog.locator('.ab-media img').first().getAttribute('src')
  assert.match(libraryPhoto, /^data:image\/jpeg;base64,/)
  // Record the JPEG conversion surface, then check that the draft keeps
  // only the encoded data once the photo has been added.
  await page.evaluate(()=>{
    const encode=HTMLCanvasElement.prototype.toDataURL
    HTMLCanvasElement.prototype.toDataURL=function(...args){
      if(args[0]==='image/jpeg')window.photoSurface=this
      return encode.apply(this,args)
    }
    window.releaseProbe=()=>{
      HTMLCanvasElement.prototype.toDataURL=encode
      const {width,height}=window.photoSurface
      delete window.photoSurface
      delete window.releaseProbe
      return [width,height]
    }
  })
  await field('Local photo 2').setInputFiles(photo)
  await button('Replace photo').waitFor()
  await page.waitForFunction(old => document.querySelector('.ab-media img')?.src !== old, libraryPhoto)
  assert.deepEqual(await page.evaluate(()=>window.releaseProbe()),[0,0])
  await field('Image 2 · Alt').fill(alt)
  await click('Insert image')
  await field('Caption 2').fill('A vessel takes shape in the morning light.')
  await field('Image layout 2').selectOption('left')
  await click('Featured image')
  await dialog.getByRole('tab',{name:'Sharing'}).click()
  await openDocumentGroups(page, 'Sharing preview')
  await dialog.locator('.ar-share img').waitFor()
  await add('h2')
  await field('Heading 3').fill('Finding the rhythm')
  await add('paragraph')
  await field('Paragraph 4').fill('The rim tells her when to stop. She runs a damp strip of cloth along the edge, then turns the pot towards the window. A thin shadow shows where one side still needs work. Another pass with the cloth smooths it away.')
  await select('Paragraph 4', 'The rim')
  await click('Italic')
  await add('paragraph')
  await field('Paragraph 5').fill('On the bench, a workshop notebook holds sketches of the same form, from a shallow tea bowl to a water jug with a narrow neck. She draws a line along each curve, then notes the width of the rim. Tomorrow she will measure it again as the clay dries.')
  await select('Paragraph 5', 'workshop notebook')
  await click('Insert link')
  await field('Link URL').fill(bookURL)
  await click('Apply link')
  await click('Insert Callout')
  await field('Callout 6').fill('Studio note   ·   Keep an early sketch beside the finished pot. The space between the two shapes tells a story of its own.')
  await field('Callout tone').selectOption('success')
  await select('Callout 6', 'Studio note')
  await click('Bold')
  await add('pagebreak')
  await add('h2')
  await field('Heading 8').fill('Measuring the vessel')
  await click('Insert Table')
  for (const [i, row] of rows.entries())
    for (const [j, value] of row.entries()) await field('Table 9 · ' + (i + 1) + ' × ' + (j + 1)).fill(value)
  await add('paragraph')
  await field('Paragraph 10').fill('For a straight cylinder, the diameter d and height h give this volume.')
  await click('Insert Equation')
  await field('Equation 11').fill(equation)
  await dialog.locator('.ab-formula math mfrac').waitFor()
  for (const [kind,ext,filter] of [['audio','wav','sine=frequency=420:duration=0.5'],['video','mp4','testsrc2=size=320x180:duration=0.6']]) {
    const path = out+'/excerpt.'+ext
    execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i',filter,path])
    await add(kind)
    const block = dialog.locator('.ab-block').last()
    await block.locator('input[type=file]').setInputFiles(path)
    await block.locator(kind).waitFor()
    await block.locator('input[aria-label$="· Title"]').fill('Local '+kind)
  }
  await click('Save draft')
  await dialog.getByText(/Draft saved/).waitFor()

  // Reopen via the library, with no local state or site address to supply missing data.
  await page.reload()
  await (await documentProjects(page, 'article')).filter({ hasText: title }).click()
  await field('Paragraph 1').waitFor()
  assert.equal(await field('Table 9 · 2 × 1').inputValue(), 'Tea bowl')
  assert.equal(await field('Equation 11').inputValue(), equation)
  await dialog.locator('.ab-block').nth(1).click()
  assert.equal(await button('Featured image').getAttribute('aria-pressed'), 'true')
  await field('Paragraph 1').focus()
  await top()
  await fit()
  await shot('editor')
  await click('Preview')
  await preview.locator('figure[data-layout="left"] img').waitFor()
  assert.equal(await preview.locator('img').getAttribute('alt'), alt)
  assert.equal(await preview.locator('.ab-inline-link').getAttribute('title'), bookURL)
  assert.equal(await preview.locator('th').count(), 3)
  assert.equal(await preview.locator('math mfrac').count(), 1)
  assert.equal(await preview.locator('[data-kind=callout]').count(), 1)
  for (const kind of ['audio','video']) await preview.locator(kind).evaluate(async el => {
    await el.play(); el.pause()
    if (!el.duration) throw Error('missing playback')
  })
  await top()
  await fit()
  await page.setViewportSize({ ...desktop, height: 972 })
  await shot('desktop')
  await page.setViewportSize({ ...desktop, height: 1440 })
  await shot('full')
  const details = async () => {
    await preview.locator('[data-kind=callout]').evaluate(el => el.scrollIntoView({ block: 'start' }))
    await fit()
  }
  await page.setViewportSize({ ...desktop, height: 1100 })
  await details()
  await shot('details')
  for (const width of [320, 414, 768]) {
    await page.setViewportSize({ width, height: 896 })
    await top()
    await fit()
    if (width === 414) {
      await shot('phone')
      await details()
      await shot('phone-details')
    }
  }
  await page.setViewportSize(desktop)
  await click('Publishing tools')
  await dialog.getByRole('tab',{name:'Files'}).click()
  await openDocumentGroups(page, 'Reading copy', 'Editable archive')
  const html = (await download('Download offline book')).toString()
  const zip = unzipSync(await download('Export article ZIP'))
  assert.equal(strFromU8(zip['book.html']), html)
  const draft = JSON.parse(strFromU8(unzipSync(zip['draft.verso'])['article.json']))
  assert.equal(draft.site, '')
  const [lead, image] = draft.blocks
  assert.equal(lead.font, 'serif')
  assert.equal(lead.size, 20)
  assert.equal(lead.leading, 150)
  assert.deepEqual(lead.runs, [{ from: 0, to: 27, bold: true, ink: '#95472d', highlight: '#fcebdc', scale: 110 }])
  assert.equal(draft.blocks[3].runs[0].italic, true)
  assert.equal(draft.blocks[5].tone, 'success')
  assert.deepEqual(draft.blocks[8].cells, rows)
  const file = 'featured-' + image.id + '.jpg'
  assert.equal(Buffer.from(zip[file]).toString('base64'), image.src.split(',')[1])
  const body = strFromU8(zip['body.html'])
  assert.ok(body.includes('src="' + file + '"'))
  assert.doesNotMatch(body, /data:image/)
  assert.match(body, /<aside data-tone="success"/)
  assert.match(body, /<th scope="col">Vessel<\/th>/)
  assert.match(body, /<mfrac>/)
  assert.match(html, /break-after:page/)
  assert.ok(html.includes(image.src))
  for (const [kind,ext] of [['video','mp4'],['audio','wav']]) {
    const row=draft.blocks.find(b=>b.kind===kind)
    assert.ok(html.includes(row.src))
    assert.deepEqual(Buffer.from(zip[kind+'-'+row.id+'.'+ext]), await readFile(out+'/excerpt.'+ext))
  }

  await page.close()
  const reader = await context.newPage()
  const requests = []
  reader.on('request', req => requests.push(req.url()))
  await reader.setViewportSize({ width: 960, height: 1320 })
  await reader.setContent(html)
  for (const kind of ['audio','video']) await reader.locator(kind).evaluate(async el => {
    await el.play(); el.pause()
  })
  await shot('book', reader)
  assert.ok(await reader.locator('article img').evaluate(img => img.naturalWidth > 0))
  const photoBottom = await reader.locator('figcaption').evaluate(el => el.getBoundingClientRect().bottom)
  const calloutTop = await reader.locator('aside').evaluate(el => el.getBoundingClientRect().top)
  assert.ok(calloutTop >= photoBottom, 'Callout should clear wrapped photos')
  const pdf = await PDFDocument.load(await reader.pdf({ preferCSSPageSize: true }))
  assert.ok(pdf.getPageCount() >= 2)
  const { width, height } = pdf.getPage(0).getSize()
  assert.ok(Math.abs(width - 595) < 2 && Math.abs(height - 842) < 2)
  assert.deepEqual(requests, [])
  assert.deepEqual(issues, [])
  console.log('Rich article saved and reopened. Verified typography, featured photo, table, callout, equation, offline book, A4 printing and ZIP.')
} finally {
  await browser.close()
}
