import { execFileSync } from 'node:child_process'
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
    page.setDefaultTimeout(8000)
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
    const insert = page.locator('.wr-media-insert')
    const action = (name) => insert.getByRole('button', { name, exact: true })
    await field('Paragraph 1').press('Home')
    await field('Paragraph 1').press('Control+Home')
    await button('Insert Image').click()
    const sources=insert.getByRole('group',{name:'Included on device',exact:true})
    await sources.getByRole('button',{name:'Light & shadow',exact:true}).waitFor()
    assert.equal(await sources.locator('.wr-included-photo').count(),6)
    const shelf=await sources.locator('.wr-included-grid').evaluate(el=>{
      const box=el.getBoundingClientRect()
      return [...el.querySelectorAll('button')].map(btn=>{
        const item=btn.getBoundingClientRect(), label=btn.querySelector('span').getBoundingClientRect()
        return {visible:item.top>=box.top&&item.bottom<=box.bottom+1&&label.bottom<=box.bottom+1,name:btn.textContent}
      })
    })
    assert.ok(shelf.every(item=>item.visible),'Six initial photos and their labels fit without a partly cut row: '+JSON.stringify(shelf))
    const photoFooter=await insert.locator('footer').boundingBox()
    assert.ok(photoFooter&&photoFooter.y+photoFooter.height<=960,'Photo insertion actions remain visible in standard desktop')
    await shot('wrMedia')
    await sources.getByRole('searchbox',{name:'Search included photos'}).fill('hospitality')
    assert.equal(await sources.locator('.wr-included-photo').count(),1)
    await sources.getByRole('button',{name:'Quiet retreat',exact:true}).click()
    await action('Replace photo').waitFor()
    const chosen=await insert.locator('.wr-frame-view img').getAttribute('src')
    assert.ok(chosen.startsWith('data:image/jpeg;base64,'))
    await insert.getByLabel(/· Alt/).fill('A quiet courtyard near a pool')
    await insert.getByLabel(/^Caption /).fill('A quiet retreat')
    await action('Insert image').click()
    await field('Paragraph 2').waitFor()
    assert.equal(await page.locator('.ab-block figure img').first().getAttribute('src'),chosen)
    await button('Undo body edit').click()
    assert.equal(await field('Paragraph 1').innerText(),sentence)
    await field('Paragraph 1').press('Control+Home')
    await button('Insert Image').click()
    await insert
      .locator('input[type=file]')
      .setInputFiles('../assets/builtin/images/photographs/facade.jpg')
    await action('Replace photo').waitFor()
    await insert.getByLabel(/· Alt/).fill('Sunlight on a building façade')
    await insert.getByLabel(/^Caption /).fill('Light and shade in the city')
    await insert.getByLabel('Framing').selectOption(String(16/9))
    await insert.getByRole('slider').fill('36')
    await shot('wrMedia-framing')
    await action('Insert image').click()
    await field('Paragraph 2').waitFor()
    await button('Undo body edit').click()
    assert.equal(await field('Paragraph 1').innerText(), sentence)
    await button('Redo body edit').click()
    const figure = page.locator('.ab-block figure img').first()
    const original = await figure.evaluate(async el=>{await el.decode();return el.src})
    assert.ok(Math.abs(await figure.evaluate(el=>el.naturalWidth/el.naturalHeight)-16/9)<.01)
    await figure.click()
    await button('Design image').click()
    await insert.getByLabel('Framing').selectOption('1')
    await action('Cancel').click()
    assert.equal(await figure.getAttribute('src'),original)
    await button('Replace photo').click()
    await insert.locator('input[type=file]').setInputFiles('../assets/builtin/images/photographs/clay.jpg')
    await action('Replace photo').waitFor()
    assert.equal(await insert.getByLabel(/· Alt/).inputValue(),'Sunlight on a building façade')
    assert.equal(await insert.getByLabel(/^Caption /).inputValue(),'Light and shade in the city')
    await insert.getByLabel('Framing').selectOption('1')
    await action('Apply image').click()
    await page.waitForFunction(old=>document.querySelector('.ab-block figure img').src!==old,original)
    assert.equal(await figure.evaluate(async el=>{await el.decode();return el.naturalWidth/el.naturalHeight}),1)
    assert.equal(await page.locator('.ab-block').count(),2)
    await button('Undo body edit').click()
    assert.equal(await figure.getAttribute('src'),original)
    await field('Paragraph 2').press('Control+End')
    await button('Insert Image').click()
    await insert.locator('.wr-project-clips button').first().click()
    assert.equal(await insert.locator('.wr-frame-view img').getAttribute('src'),original)
    await page.keyboard.press('Escape')
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Paragraph 2')
    assert.equal(await page.evaluate(()=>getSelection().focusOffset),sentence.length)
    await field('Paragraph 2').press('Control+Home')
    await field('Paragraph 2').press('ArrowRight')
    await button('Insert voice excerpt').click()
    await action('Generate voice').click()
    const voices = page.getByRole('dialog', { name: 'Generate voice', exact: true })
    await voices.getByRole('button', { name: 'Voice', exact: true }).waitFor()
    assert.equal(await voices.locator('.gen-types button').count(), 1)
    await voices.getByRole('button', { name: 'Back to excerpt' }).click()
    await action('Cancel').click()
    assert.equal(await field('Paragraph 2').innerText(), sentence)
    await button('Insert voice excerpt').click()
    const clip = out + '/clip.wav'
    execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'anoisesrc=sample_rate=16000:color=pink:seed=2024',
      '-t',
      '0.5',
      clip,
    ])
    // Exercise real consent, history and insertion, replacing only the local engine endpoint.
    const rendered=[]
    const wav = (await readFile(clip)).toString('base64')
    await page.route('**/api/media/generation/**',async route=>{
      const req=route.request()
      if (req.url().endsWith('/engines')) return route.fulfill({json:{engines:[
        {id:'reviewvoice',provider:'Piper',model:'Review',kind:'voice',format:'WAV',licence:'Local test'}
      ]}})
      if(req.url().endsWith('/render')) {
        rendered.push(req.postDataJSON())
        return route.fulfill({status:202,json:{id:'review'}})
      }
      if(req.url().endsWith('/render/review')) return route.fulfill({json:{state:'ready',type:'audio/wav',data:wav}})
      return route.abort()
    })
    await action('Generate voice').click()
    await voices.getByRole('combobox',{name:'Provider & model'}).selectOption('reviewvoice')
    await voices.getByLabel('Voice-over script').fill('Test of offline insertion')
    const generate=voices.locator('.gen-controls').getByRole('button',{name:'Generate',exact:true})
    assert.ok(await generate.isDisabled())
    await voices.getByLabel(/Send only the text/).check()
    await generate.click()
    const use=voices.getByRole('button',{name:'Use excerpt'})
    await use.waitFor()
    assert.ok(await use.isDisabled())
    await voices.getByLabel(/I checked the rights/).check()
    await use.click()
    await insert.getByLabel('Start (s)').waitFor()
    assert.equal(rendered.length,1)
    assert.equal(rendered[0].prompt,'Test of offline insertion')
    assert.equal(await insert.getByLabel(/^Caption /).inputValue(),'AI · Piper · Review')
    await action('Remove clip').click()
    await action('From History').click()
    await insert.getByRole('button',{name:/AI · Piper/}).click()
    await insert.getByLabel('Start (s)').waitFor()
    await action('Cancel').click()
    // Genuine 32-second mono WAV from three original locally synthesized
    // speech segments. No music, remote voice provider or fictitious signal.
    // Pad each original phrase to the exact authored source boundary so the
    // selected 18 seconds contain the actual supplied transcript.
    const longClip=out+'/courtyard-field-note.wav'
    const transcript='At noon, every shaded seat offers a place to rest, read and talk. A tree can make the whole courtyard welcoming. Look for places where students gather and follow the shade as the day changes.'
    execFileSync('ffmpeg',[
      '-loglevel','error','-y',
      '-f','lavfi','-i','flite=text=Welcome to our courtyard field note.:voice=slt',
      '-f','lavfi','-i','flite=text='+transcript.replaceAll(',', '\\,')+':voice=slt',
      '-f','lavfi','-i','flite=text=Take these ideas into your next school visit.:voice=slt',
      '-filter_complex','[0:a]apad,atrim=duration=6[a];[1:a]apad,atrim=duration=18[b];[2:a]apad,atrim=duration=8[c];[a][b][c]concat=n=3:v=0:a=1[out]',
      '-map','[out]','-ar','16000','-ac','1','-c:a','pcm_s16le',longClip,
    ])
    await button('Insert voice excerpt').click()
    await insert.locator('input[type=file]').setInputFiles(longClip)
    const sourcePlayer=insert.locator('audio')
    await sourcePlayer.waitFor()
    await insert.getByLabel('Source duration',{exact:true}).filter({hasText:'32.00 s'}).waitFor()
    await sourcePlayer.evaluate(async el=>{
      if(!el.readyState)await new Promise(resolve=>el.addEventListener('loadedmetadata',resolve,{once:true}))
    })
    assert.equal(await sourcePlayer.evaluate(el=>el.duration),32)
    const wave=insert.locator('.pm-cut-wave path')
    assert.ok((await wave.getAttribute('d')).length>100)
    await insert.getByLabel(/· Title/).fill('Courtyard field note')
    await insert.getByLabel(/^Caption /).fill('Why the courtyard matters')
    await insert.getByLabel('Start (s)').fill('25')
    await insert.getByLabel('End (s)').fill('24')
    assert.ok(await action('Insert excerpt').isDisabled())
    await insert.getByLabel('Start (s)').fill('6')
    await insert.getByLabel('End (s)').fill('6.2')
    await sourcePlayer.evaluate(el=>el.play())
    await page.waitForFunction(()=>{const el=document.querySelector('.wr-media-insert audio');return el?.paused&&el.currentTime>=6.2&&el.currentTime<7})
    await insert.getByLabel('End (s)').fill('24')
    assert.equal(await insert.getByLabel('Selected duration',{exact:true}).innerText(),'Selected: 18.00 s')
    const selected=await insert.locator('.pm-cut-wave span').evaluate(el=>({left:parseFloat(el.style.left),width:parseFloat(el.style.width)}))
    assert.ok(Math.abs(selected.left-18.75)<.01&&Math.abs(selected.width-56.25)<.01)
    await insert.getByLabel(/Include transcript/).check()
    await insert.getByLabel('Transcript placement',{exact:true}).selectOption('paragraph')
    assert.ok(await action('Insert excerpt').isDisabled())
    await insert.getByLabel('Transcript of selected range').fill(transcript)
    await sourcePlayer.evaluate(el=>{el.currentTime=6})
    const bounds=await insert.boundingBox(),footer=await insert.locator('footer').boundingBox()
    assert.ok(bounds&&footer&&footer.y+footer.height<=bounds.y+bounds.height+1,'Range and insert action are visible together')
    await shot('wrVoice')
    await page.setViewportSize({width:390,height:844})
    assert.ok(await insert.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await page.setViewportSize({width:1480,height:960})
    await action('Insert excerpt').click()
    const player = page.locator('.ab-block audio').first()
    await player.waitFor()
    const duration = await player.evaluate(async (el) => {
      el.preload = 'metadata'
      if (!el.readyState)
        await new Promise((resolve) => el.addEventListener('loadedmetadata', resolve, { once: true }))
      return el.duration
    })
    assert.ok(Math.abs(duration - 18) < 0.002, duration)
    assert.equal(await field('Paragraph 2').innerText(), 'A')
    assert.equal(await field('Paragraph 4').innerText(), transcript)
    assert.equal(await field('Paragraph 5').innerText(), sentence.slice(1))
    await button('Undo body edit').click()
    assert.equal(await field('Paragraph 2').innerText(), sentence)
    await field('Paragraph 2').waitFor()
    await field('Paragraph 2').click()
    await field('Paragraph 2').press('Home')
    await button('Insert voice excerpt').click()
    await insert.locator('input[type=file]').setInputFiles(longClip)
    await insert.getByLabel('Source duration',{exact:true}).filter({hasText:'32.00 s'}).waitFor()
    await insert.getByLabel(/· Title/).fill('Linked field note')
    await insert.getByLabel('Start (s)').fill('6')
    await insert.getByLabel('End (s)').fill('24')
    await insert.getByLabel(/Include transcript/).check()
    assert.equal(await insert.getByLabel('Transcript placement',{exact:true}).inputValue(),'media')
    await insert.getByLabel('Transcript of selected range').fill(transcript)
    await action('Insert excerpt').click()
    await page.locator('.ab-block audio').first().waitFor()
    const attached=page.locator('.ab-block').filter({has:page.locator('audio')}).getByLabel(/^Transcript /).first()
    assert.equal(await attached.inputValue(),transcript)
    await attached.fill('Author corrected the transcript.')
    assert.equal(await attached.inputValue(),'Author corrected the transcript.')
    await button('Undo body edit').click()
    await button('Undo body edit').click()
    await field('Paragraph 2').waitFor()
    assert.equal(await field('Paragraph 2').innerText(),sentence)
    await button('Save draft').click()
    await page.getByText(/Draft saved/).waitFor()
    await page.locator('.ar-story').evaluate((el) => (el.scrollTop = 0))
    await figure.click()
    await page.locator('.wr-design-image img').waitFor()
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
      const dimensions = preview.getByLabel('Preview dimensions')
      await dimensions.waitFor({ timeout: 3000 })
      assert.match(await dimensions.innerText(), new RegExp('^' + width + ' × [0-9]+ px$'))
      if (name === 'Mobile') {
        assert.equal(await dimensions.innerText(), '390 × 768 px')
        assert.equal(await preview.locator('article').evaluate((el) => el.offsetHeight), 768)
      }
      assert.equal(await preview.locator('h1').textContent(), title)
      assert.equal(await preview.getByLabel('Estimated reading time',{exact:true}).innerText(),'About 1 min read')
      await preview.getByRole('img', { name: 'Sunlight on a building façade' }).waitFor()
      assert.match(await preview.locator('.ab-preview').innerText(), /canopy of leaves/)
      if (name !== 'Tablet') await shot(name === 'Mobile' ? 'wrPhone' : 'wrBlog')
    }
    await button('Export HTML').click()
    await shot('wrTransfer')
    await button('Cancel').click()
    assert.equal(await button('Mobile').getAttribute('aria-pressed'), 'true')
    await button('Export HTML').click()
    const form = page.locator('.wr-transfer-dialog')
    const pack=form.getByLabel('Package media as separate files (.zip)',{exact:true})
    assert.equal(await pack.isChecked(),false)
    const directDownload=page.waitForEvent('download')
    await form.getByRole('button',{name:'Export HTML',exact:true}).click()
    const directFile=await directDownload
    assert.ok(directFile.suggestedFilename().endsWith('.html'))
    const directHTML=await readFile(await directFile.path(),'utf8')
    assert.match(directHTML,/default-src 'none'; img-src data:/)
    assert.match(directHTML,/src="data:image\/jpeg;base64,/)
    assert.ok(directHTML.includes(sentence))
    const offline=await browser.newPage({offline:true})
    await offline.setContent(directHTML)
    assert.ok(await offline.locator('article img').first().evaluate(img=>img.complete&&img.naturalWidth>0))
    await offline.close()
    await pack.check()
    const download = page.waitForEvent('download')
    await form.getByRole('button', { name: 'Export HTML', exact: true }).click()
    const files = unzipSync(await readFile(await (await download).path()))
    assert.ok(strFromU8(files['body.html']).includes(sentence))
    assert.ok(!files['draft.verso'] && !files['article.json'] && !files['body.md'])
    const media = strFromU8(files['body.html']).match(/src="([^"]+)"/)[1]
    assert.ok(files[media]?.length > 0, media)
    assert.ok(strFromU8(files['body.html']).includes('<h1>' + title + '</h1>'))
    assert.ok(!strFromU8(files['body.html']).includes('class="byline"'))
    await form.getByLabel('Include byline and date').check()
    assert.ok(await form.getByRole('button',{name:'Export HTML'}).isDisabled())
    await form.getByLabel('Author',{exact:true}).fill('Arts & Design <editor>')
    await form.getByLabel('Date',{exact:true}).fill('2026-05-17')
    const signedExport=page.waitForEvent('download')
    await form.getByRole('button',{name:'Export HTML'}).click()
    const signed=unzipSync(await readFile(await (await signedExport).path()))
    assert.match(strFromU8(signed['body.html']),/Arts &amp; Design &lt;editor&gt; · 2026-05-17/)
    await form.getByRole('radio',{name:'PDF'}).check()
    await page.evaluate(()=>{
      const observer=new MutationObserver(()=>{
        const frame=document.querySelector('iframe[sandbox*="allow-modals"][srcdoc]')
        if(!frame)return
        window.handoff=frame.srcdoc
        observer.disconnect()
      })
      observer.observe(document.body,{childList:true})
    })
    await form.getByRole('button',{name:'Print',exact:true}).click()
    await form.getByRole('status').filter({hasText:/Choose Save as PDF/}).waitFor()
    const proof=await browser.newPage()
    await proof.setContent(await page.evaluate(()=>window.handoff))
    assert.equal(await proof.locator('.byline').innerText(),'Arts & Design <editor> · 2026-05-17')
    const proofPDF=await proof.pdf({path:out+'/'+theme+'.pdf',preferCSSPageSize:true})
    assert.ok(proofPDF.byteLength>2048)
    await proof.close()
    await form.getByRole('radio',{name:'HTML'}).check()
    await form.getByLabel('File name').fill('../bad')
    assert.ok(await form.getByRole('button', { name: 'Export HTML' }).isDisabled())
    await form.getByLabel('File name').fill('Courtyard')
    await form.getByRole('radio',{name:'Markdown'}).check()
    await pack.uncheck()
    const markdownDownload=page.waitForEvent('download')
    await form.getByRole('button',{name:'Export Markdown',exact:true}).click()
    const markdownFile=await markdownDownload
    assert.equal(markdownFile.suggestedFilename(),'Courtyard.md')
    const standaloneMarkdown=await readFile(await markdownFile.path(),'utf8')
    assert.match(standaloneMarkdown,/^# The art of making shade/)
    assert.match(standaloneMarkdown,/Arts &amp; Design &lt;editor&gt; · 2026-05-17/)
    assert.doesNotMatch(standaloneMarkdown,/data:image|\]\(featured-.*?\.jpg\)/)
    await pack.check()
    for (const format of ['Markdown', 'Verso project']) {
      await form.getByRole('radio', { name: format }).check()
      const pending = page.waitForEvent('download')
      await button('Export ' + format).click()
      const file = await pending
      const entries = unzipSync(await readFile(await file.path()))
      if (format === 'Markdown') {
        assert.equal(file.suggestedFilename(), 'Courtyard.zip')
        assert.ok(strFromU8(entries['body.md']).includes(media))
        assert.match(strFromU8(entries['body.md']),/Arts &amp; Design &lt;editor&gt; · 2026-05-17/)
        assert.deepEqual(Object.keys(entries).sort(), ['body.md', media].sort())
      } else {
        assert.equal(file.suggestedFilename(), 'Courtyard.verso')
        assert.equal(JSON.parse(strFromU8(entries['article.json'])).title, title)
        assert.ok(!strFromU8(entries['article.json']).includes('Arts & Design'))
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
