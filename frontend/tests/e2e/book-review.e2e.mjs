import { importBookFixture, openDocumentGroups } from '../helpers/document-folds.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir, readFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'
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
    page.setDefaultTimeout(15000)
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
    const pages = board.locator('.wr-sheet')
    const single=await pages.first().evaluate(el=>getComputedStyle(el).backgroundColor)
    if(theme==='dark')assert.equal(single,'rgb(35, 39, 39)','Ordinary book writing uses dark paper')
    await button('Spread').click()
    const spreadColours=await pages.first().evaluate(el=>{
      const sheet=getComputedStyle(el),panel=getComputedStyle(el.closest('.ar-story'))
      const field=el.querySelector('.ab-field'),callout=el.querySelector('[data-kind=callout] .ab-field')
      return {paper:sheet.backgroundColor,ink:getComputedStyle(field).color,workbench:panel.backgroundColor,
        callout:callout?getComputedStyle(callout).backgroundColor:undefined,tone:callout?.closest('[data-tone]').dataset.tone}
    })
    const toneColors={info:'rgb(236, 244, 255)',success:'rgb(230, 245, 238)',warning:'rgb(255, 244, 219)',note:'rgb(241, 238, 255)'}
    assert.equal(spreadColours.paper,'rgb(255, 254, 251)','Spread remains actual light paper')
    assert.equal(spreadColours.ink,'rgb(34, 52, 52)','Editable default ink remains dark on paper')
    assert.equal(spreadColours.callout,toneColors[spreadColours.tone],'Real authored callout uses its original print tone')
    assert.notEqual(spreadColours.workbench,spreadColours.paper,'Only paper changes, not the workbench')
    if(theme==='dark')assert.equal(spreadColours.workbench,'rgb(20, 23, 23)')
    console.log(theme,'Editable spread paper',spreadColours)
    const left = await pages.nth(0).boundingBox()
    const right = await pages.nth(1).boundingBox()
    assert.equal(left.y, right.y)
    assert.ok(right.x >= left.x + left.width - 1)
    const editedTitle='Opening & introduction'
    await heading.fill(editedTitle)
    // Use the logical end of the editable heading, not End (which means
    // the end of the visual line and changes with spread wrapping).
    const positionCaret=async()=>{
      await heading.focus()
      await heading.press('Control+End')
      await heading.press('ArrowLeft')
    }
    const caret=()=>heading.evaluate(el=>{
      const selection=window.getSelection()
      if(!selection?.focusNode||!el.contains(selection.focusNode)||!selection.isCollapsed)return -1
      const range=document.createRange()
      range.selectNodeContents(el)
      range.setEnd(selection.focusNode,selection.focusOffset)
      return range.toString().length
    })
    await positionCaret()
    const offset=editedTitle.length-1
    assert.equal(await caret(),offset,'Keyboard establishes a real logical heading offset')
    await shot('wrBook-edit')
    // Show the actual page-layout inspector beside the same editable spread.
    // The visual proof does not manufacture margins or a page layout.
    await board.getByRole('tab',{name:'Layout',exact:true}).click()
    await openDocumentGroups(page,'Page layout')
    await board.getByRole('combobox',{name:'Paper',exact:true}).waitFor()
    await shot('wrBook')
    await openDocumentGroups(page,'Page margins')
    await board.getByLabel('Mirror margins',{exact:true}).check()
    for(const [label,value] of [['Inside','26'],['Outside','12']]){
      const input=board.getByLabel(label+' margin in mm',{exact:true})
      await input.fill(value)
      await input.press('Enter')
    }
    const sides=await pages.evaluateAll(rows=>rows.slice(0,2).map(el=>{
      const style=getComputedStyle(el)
      return {left:parseFloat(style.paddingLeft),right:parseFloat(style.paddingRight)}
    }))
    assert.ok(sides[0].left<sides[0].right&&sides[1].left>sides[1].right,'Real mirrored custom margins on facing editable sheets')
    await shot('wrBook-margins')
    await button('Reset to paper margins').click()
    assert.equal(await pages.first().getAttribute('data-custom-margins'),'false','Restores the original authored format defaults')
    await page.setViewportSize({width:390,height:844})
    assert.ok(await pages.first().evaluate(el=>{
      const r=el.getBoundingClientRect()
      return r.width<=innerWidth&&r.left>=0&&r.right<=innerWidth+1&&getComputedStyle(el).backgroundColor==='rgb(255, 254, 251)'
    }),'Narrow spread falls back to readable single paper sheets without overflow')
    assert.ok(await board.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await page.setViewportSize({width:1480,height:960})
    await button('Spread').click()
    assert.equal(await pages.first().evaluate(el=>getComputedStyle(el).backgroundColor),single,'Return to ordinary themed editing')
    await button('Spread').click()
    assert.equal(await heading.innerText(),editedTitle,'Responsive spread toggles retain authored text')
    await positionCaret()
    assert.equal(await caret(),offset,'Establish the same logical offset before the independent cover round trip')
    await button('Cover').click()
    await button('Front').click()
    await openDocumentGroups(page, 'Front text')
    await board.getByLabel('Cover title', { exact: true }).fill('Open air')
    await board.locator('.bc-artboard img').evaluate((el) => el.decode())
    const surface=board.locator('.bc-artboard img')
    const photo=board.getByLabel('Cover photo file',{exact:true})
    await photo.setInputFiles('../assets/builtin/images/photographs/facade.jpg')
    await button('Replace image').waitFor()
    const before=await surface.getAttribute('src')
    assert.ok(decodeURIComponent(before).includes('data:image/jpeg'))
    await button('Replace image').click()
    const edit=board.locator('.wr-media-insert')
    await edit.getByLabel(/· Alt/).fill('Discarded description')
    await button('Cancel',edit).click()
    assert.equal(await surface.getAttribute('src'),before)
    await button('Replace image').click()
    await edit.locator('input[type=file]').setInputFiles('../assets/builtin/images/photographs/haven.jpg')
    await button('Replace photo',edit).waitFor()
    await edit.getByLabel(/· Alt/).fill('Filtered light')
    await edit.getByLabel(/^Caption /).fill('Verso collection')
    await edit.getByLabel('Framing').selectOption(String(4/3))
    await button('Apply image',edit).click()
    await edit.waitFor({state:'hidden'})
    const changed=await surface.getAttribute('src')
    assert.ok(decodeURIComponent(changed).includes('Filtered light · Verso collection'))
    await button('Undo cover edit').click()
    assert.equal(await surface.getAttribute('src'),before)
    await button('Redo cover edit').click()
    assert.equal(await surface.getAttribute('src'),changed)
    await surface.evaluate(el=>el.decode())
    await button('Enlarge').click()
    await surface.evaluate(el=>el.decode())
    await shot('wrCover')
    await button('Edit pages').click()
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Heading 1')
    assert.equal(await caret(), offset)
    await button('Undo body edit').click()
    assert.equal(await heading.innerText(), original)
    await button('Redo body edit').click()
    assert.equal(await heading.innerText(), 'Opening & introduction')
    await button('Contents').click()
    const index=board.locator('.wr-index-settings')
    assert.ok(await heading.isHidden())
    assert.equal(await board.getByRole('region',{name:'Contents spread'}).count(),1)
    await index.getByLabel('Contents title').fill('Contents')
    await index.getByLabel('List style').selectOption('numbered')
    await index.getByLabel('Leader').selectOption('dots')
    await index.getByLabel('Link chapter titles').uncheck()
    assert.equal(await board.locator('.wr-contents button').count(),0)
    await index.getByLabel('Link chapter titles').check()
    await index.getByLabel('Show page numbers').uncheck()
    assert.equal(await board.locator('.wr-contents b').count(),0)
    await index.getByLabel('Show page numbers').check()
    assert.equal(await board.locator('.wr-contents b').last().innerText(),'3')
    await button('Update contents').click()
    await index.getByText('Contents up to date').waitFor()
    await board.locator('.wr-contents').getByText('Opening & introduction', { exact: true }).waitFor()
    await shot('wrContents')
    await button('Back to book').click()
    assert.equal(await heading.innerText(), 'Opening & introduction')
    await button('Contents').click()
    assert.equal(await index.getByLabel('Leader').inputValue(),'dots')
    await board.locator('.wr-contents button').last().click()
    await page.waitForFunction(() => document.activeElement?.innerText === 'Club record')
    await button('Publish').click()
    await button('Print PDF').click()
    const modal = board.locator('.wr-book-output')
    await modal.getByLabel('Paper', { exact: true }).selectOption('A5')
    await modal.getByLabel('First page').fill('0')
    assert.ok(await button('Print', modal).isDisabled())
    await modal.getByLabel('First page').fill('1')
    await modal.getByLabel('Show crop marks').check()
    await modal.getByLabel('Add 3 mm bleed').check()
    await modal.getByText(/Print sheet · 164 × 226 mm/).waitFor()
    await shot('wrPrint')
    const observe=async()=>{
    await page.evaluate(() => {
      window.printSource=''
      const observer = new MutationObserver(() => {
        const frame = document.querySelector('iframe[sandbox*="allow-modals"][srcdoc]')
        if (!frame) return
        window.printSource = frame.srcdoc
        observer.disconnect()
      })
      observer.observe(document.body, { childList: true })
    })
    }
    await observe()
    await button('Print', modal).click()
    await page.waitForFunction(()=>!!window.printSource)
    await modal.getByRole('status').filter({hasText:/Choose Save as PDF|system font/}).waitFor()
    const whole=await page.evaluate(()=>window.printSource)
    assert.match(whole,/size:164mm 226mm/)
    assert.match(whole,/<div class="print-jacket">/)
    assert.match(whole,/<div class="print-marks"/)
    assert.match(whole,/data-leader="dots"/)
    const pagesPDF=await browser.newPage()
    await pagesPDF.setContent(whole)
    const bytes=await pagesPDF.pdf({path:out+'/'+theme+'-bleed.pdf',preferCSSPageSize:true,printBackground:true})
    const measure=await PDFDocument.load(bytes)
    const size=measure.getPage(0).getSize()
    assert.ok(Math.abs(size.width*25.4/72-164)<0.6)
    assert.ok(Math.abs(size.height*25.4/72-226)<0.6)
    assert.ok(measure.getPageCount()>3)
    await pagesPDF.close()
    await modal.getByLabel('Show crop marks').uncheck()
    await modal.getByLabel('Add 3 mm bleed').uncheck()
    await modal.getByLabel('First page').fill('4')
    await observe()
    await button('Print', modal).click()
    await page.waitForFunction(() => !!window.printSource)
    const source = await page.evaluate(() => window.printSource)
    assert.match(source, /size:A5/)
    assert.doesNotMatch(source,/<div class="print-(marks|jacket)"/)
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
