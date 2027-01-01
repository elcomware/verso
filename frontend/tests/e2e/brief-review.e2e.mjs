import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir, readFile } from 'node:fs/promises'
const root = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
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
        .startsWith(root + '/')
        ? r.continue()
        : r.abort(),
    )
    const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
    const wizard = page.locator('.guided-flow')
    const field = (name) => wizard.getByLabel(name, { exact: true })
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    const open = async () => {
      await page.locator('.home-primary').click()
      await button('Open wizard').click()
      await wizard.waitFor()
    }
    const rows = async () => await (await page.request.get(root + '/api/articles')).json()
    await page.goto(root + '/#home')
    const before = await rows()
    await open()
    await field('Project name').fill('Do not create')
    await button('Cancel', wizard).click()
    assert.deepEqual(await rows(), before)
    await open()
    const title = 'Courtyard study · ' + theme
    await field('Project name').fill(title)
    await field('Brief').fill('How can shade change the way people use a courtyard?')
    await field('Audience').fill('Teachers and architects')
    const wav=Buffer.alloc(44+16000)
    wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8)
    wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22)
    wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34)
    wav.write('data',36);wav.writeUInt32LE(16000,40)
    const recording={name:'courtyard-interview.wav',mimeType:'audio/wav',buffer:wav}
    await wizard.locator('input[type=file]').setInputFiles([
      { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Observe a courtyard at noon.') },
      {
        name: 'facade.jpg',
        mimeType: 'image/jpeg',
        buffer: await readFile('../assets/builtin/images/photographs/facade.jpg'),
      }, recording,
    ])
    await field('Image description').fill('Sunlight on concrete')
    await field('I can use this image').check()
    await wizard.getByText('courtyard-interview.wav',{exact:true}).waitFor()
    assert.equal(await wizard.locator('.gw-source-info').count(),3)
    assert.ok(await button('Choose format',wizard).isDisabled(),'Audio rights gate is required')
    await button('Remove audio',wizard).click()
    assert.equal(await wizard.locator('.gw-source-info').count(),2)
    await wizard.locator('input[type=file]').setInputFiles(recording)
    await field('I can use this audio').check()
    await wizard.locator('.gw-audio-controls summary').click()
    assert.equal(await wizard.locator('.gw-audio-controls audio').getAttribute('src'),'data:audio/wav;base64,'+wav.toString('base64'))
    await wizard.locator('.gw-audio-controls summary').click()
    await button('Remove notes',wizard).click()
    assert.equal(await wizard.locator('.gw-source-info').count(),2)
    assert.match(await wizard.locator('.gw-source-info').first().innerText(), /Photograph.*(KB|MB|B)/s)
    const sourceRect = await wizard.locator('.gw-source').last().boundingBox()
    const briefFooter = await wizard.locator('footer').boundingBox()
    assert.ok(sourceRect && briefFooter && sourceRect.y + sourceRect.height <= briefFooter.y + 2,
      'Both attached source rows should fit above the footer on desktop')
    if (theme === 'dark') {
      const fill = await wizard.locator('main').evaluate(e => {
        const own = getComputedStyle(e).backgroundColor
        return own === 'rgba(0, 0, 0, 0)' ? getComputedStyle(e.parentElement).backgroundColor : own
      })
      const rgb = fill.match(/\d+/g)?.map(Number) ?? []
      assert.ok(rgb.length >= 3 && Math.max(...rgb.slice(0, 3)) - Math.min(...rgb.slice(0, 3)) <= 8,
        'Dark guided flow uses a graphite work surface, not a blue panel: ' + fill)
    }
    await shot('wrBrief')
    // Continue the original non-audio states unchanged. A separate flow below
    // proves the recording is actually saved and reopened.
    await button('Remove audio',wizard).click()
    await wizard.locator('input[type=file]').setInputFiles({name:'notes.txt',mimeType:'text/plain',buffer:Buffer.from('Observe a courtyard at noon.')})
    await wizard.getByText('notes.txt',{exact:true}).waitFor()
    await button('Choose format', wizard).click()
    assert.equal(await wizard.locator('.gw-format-description').count(), await wizard.locator('.gw-card').count())
    assert.ok(await wizard.locator('.gw-format-description').first().isVisible())
    await shot('wrFormat')
    await button('Browse all formats', wizard).click()
    await page.locator('.format-chooser [data-format=articles]').click()
    await button('Build outline', wizard).click()
    await field('Heading 1').fill('Before the sun rises')
    await button('Move section 1 down', wizard).click()
    assert.equal(await field('Heading 2').inputValue(), 'Before the sun rises')
    await button('Add section', wizard).click()
    await wizard.locator('input[aria-label^="Heading "]').last().fill('A different afternoon')
    await wizard.locator('textarea').last().fill('The courtyard is full again.')
    const count=wizard.locator('.gw-outline-count')
    const countBefore=Number(await count.getAttribute('data-words'))
    const visibleWords=[title,...await wizard.locator('.gw-section input,.gw-section textarea').evaluateAll(fields=>fields.map(f=>f.value))]
      .join(' ').match(/\S+/gu)?.length??0
    assert.equal(countBefore,visibleWords)
    await field('Heading 5').fill('A different afternoon today')
    assert.equal(Number(await count.getAttribute('data-words')),countBefore+1)
    await field('Heading 5').fill('A different afternoon')
    const sections=wizard.locator('.gw-section')
    const heading3=await field('Heading 3').inputValue()
    const body3=await field('Section text 3').inputValue()
    const heading4=await field('Heading 4').inputValue()
    const body4=await field('Section text 4').inputValue()
    const handles=sections.locator('.gw-drag-handle[draggable=true]')
    assert.equal(await handles.count(),5)
    await handles.nth(2).dragTo(sections.nth(3))
    assert.equal(await field('Heading 4').inputValue(),heading3)
    assert.equal(await field('Section text 4').inputValue(),body3)
    assert.equal(await field('Heading 3').inputValue(),heading4)
    assert.equal(await field('Section text 3').inputValue(),body4)
    assert.equal(Number(await count.getAttribute('data-words')),countBefore)
    await button('Move section 4 up',wizard).click()
    assert.equal(await field('Heading 3').inputValue(),heading3)
    // A phone uses the same actual Up/Down command without HTML pointer drag.
    await page.setViewportSize({width:360,height:740})
    await button('Move section 3 down',wizard).click()
    assert.equal(await field('Heading 4').inputValue(),heading3)
    await button('Move section 4 up',wizard).click()
    assert.equal(await field('Heading 3').inputValue(),heading3)
    await page.setViewportSize({width:1480,height:960})
    await wizard.locator('main').evaluate((el) => (el.scrollTop = 0))
    const addRect = await button('Add section', wizard).boundingBox()
    const footerRect = await wizard.locator('footer').boundingBox()
    assert.ok(addRect && footerRect && addRect.y + addRect.height <= footerRect.y + 2, 'Five outline rows should fit above the footer on desktop')
    await shot('wrOutline')
    await button('Back', wizard).click()
    await button('Back', wizard).click()
    assert.equal(await field('Project name').inputValue(), title)
    await field('Audience').fill('An updated audience')
    await button('Choose format', wizard).click()
    await button('Build outline', wizard).click()
    assert.equal(await field('Heading 2').inputValue(), 'Before the sun rises')
    await button('Start with a blank page', wizard).click()
    await wizard.getByText('Blank page', { exact: true }).waitFor()
    await button('Back', wizard).click()
    assert.equal(await field('Heading 2').inputValue(), 'Before the sun rises')
    await button('Review project', wizard).click()
    await wizard.getByText('An updated audience', { exact: true }).waitFor()
    await wizard.locator('main').evaluate(el=>{el.scrollTop=0})
    const reviewNotice=await wizard.getByText('Your photograph and outline remain editable in the project.',{exact:true}).boundingBox()
    const reviewFooter=await wizard.locator('footer').boundingBox()
    assert.ok(reviewNotice && reviewFooter && reviewNotice.y+reviewNotice.height<=reviewFooter.y+2,
      'The true source and outline explanation must be visible before Create project')
    await shot('wrReview')
    await page.setViewportSize({ width: 360, height: 740 })
    assert.ok(await wizard.evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
    await button('Create project', wizard).click()
    const editor = page.locator('dialog.studio-articles')
    await editor.getByLabel('Headline', { exact: true }).waitFor()
    assert.equal(await editor.getByLabel('Headline', { exact: true }).inputValue(), title)
    await page.setViewportSize({ width: 1480, height: 960 })
    await button('Save draft', editor).click()
    await editor.getByText(/Draft saved/).waitFor()
    const after = await rows()
    assert.equal(after.length, before.length + 1)
    const item = after.find((row) => row.title === title)
    const doc = await (await page.request.get(root + '/api/articles/' + item.id)).json()
    assert.equal(doc.blocks[0].alt, 'Sunlight on concrete')
    assert.equal(doc.blocks.filter((b) => b.kind === 'h2')[1].text, 'Before the sun rises')
    assert.equal(doc.blocks.filter((b) => b.kind === 'h2')[2].text, heading3)
    assert.equal(doc.blocks.at(-1).text, 'The courtyard is full again.')
    // Independent writing flow: actual local WAV is not a generated claim and
    // is persisted by the editor's ordinary save and reopen path.
    await button('Close articles',editor).click()
    await page.goto(root+'/#home')
    await open()
    const audioTitle='Courtyard recording · '+theme
    await field('Project name').fill(audioTitle)
    await field('Brief').fill('Describe the courtyard in words. The local recording is an additional reference.')
    await wizard.locator('input[type=file]').setInputFiles(recording)
    await field('I can use this audio').check()
    await button('Choose format',wizard).click()
    await button('Browse all formats',wizard).click()
    assert.equal(await page.locator('.format-chooser [data-format=videos]').count(),0)
    await page.locator('.format-chooser [data-format=articles]').click()
    await button('Build outline',wizard).click()
    assert.equal(await button('Start with a blank page',wizard).count(),0,'Do not silently drop the attached recording')
    await button('Review project',wizard).click()
    await button('Create project',wizard).click()
    await editor.getByLabel('Headline',{exact:true}).waitFor()
    await button('Save draft',editor).click()
    await editor.getByText(/Draft saved/).waitFor()
    const audioItem=(await rows()).find(row=>row.title===audioTitle)
    assert.ok(audioItem)
    const audioDoc=await (await page.request.get(root+'/api/articles/'+audioItem.id)).json()
    const savedAudio=audioDoc.blocks.find(b=>b.kind==='audio')
    assert.equal(savedAudio.alt,recording.name)
    assert.equal(savedAudio.src,'data:audio/wav;base64,'+wav.toString('base64'))
    assert.equal(savedAudio.transcript,undefined)
    await button('All articles',editor).click()
    await editor.locator('.ar-row').filter({hasText:audioTitle}).click()
    await editor.locator('audio[aria-label="courtyard-interview.wav"]').first().waitFor({state:'attached'})
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
