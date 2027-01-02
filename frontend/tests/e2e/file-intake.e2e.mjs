import { reviewPhone, reviewShot } from '../helpers/review-shot.mjs'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright'
import { seedDesign } from '../helpers/bundled-design.mjs'
import { envelope, projectInput, versopack } from '../helpers/native.mjs'
const root = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const palette = Buffer.from('{"ink":"#111111","paper":"#ffffff","accent":"#abcd00"}')
const asset = {
  id: 'ink',
  type: 'palette',
  mime: 'application/json',
  file: 'colors.json',
  sha256: createHash('sha256').update(palette).digest('hex'),
  names: { en: 'Ink', fr: 'Encre' },
  keywords: { en: ['blue'], fr: ['bleu'] },
  dependencies: [],
  category: 'Print',
}
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      locale: 'en-GB',
      colorScheme: theme,
      serviceWorkers: 'block',
    })
    page.setDefaultTimeout(18000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === root ? r.continue() : r.abort(),
    )
    const btn = (name, scope = page) => scope.getByRole('button', { name, exact: true })
    const dialog = page.getByRole('dialog')
    const choose = async (file, name = 'Open file') => {
      if (name === 'Open file') {
        await btn(name).click()
        name = 'Choose file'
        await btn(name, dialog).waitFor()
        await dialog.locator('.small-cover img[data-rendered]').first().waitFor()
        await page.waitForFunction(()=>{
          const rows=[...document.querySelectorAll('.file-recent button')]
          return rows.length>0&&rows.every(row=>{
            const image=row.querySelector('img[data-rendered]')
            return image?.complete&&image.naturalWidth>0
          })
        })
        await page.locator('.file-recent img').evaluateAll(images=>Promise.all(images.map(image=>image.decode())))
        await shot('file')
      }
      const wait = page.waitForEvent('filechooser')
      await btn(name, dialog).click()
      const picker = await wait
      assert.match(await picker.element().getAttribute('accept'), /\.verso,\.versopack/)
      await picker.setFiles(file)
    }
    const drop = async (target, file, extra=false) => {
      const transfer = await page.evaluateHandle(({name, bytes, type, extra}) => {
        const data = new DataTransfer()
        if (extra) data.items.add(new File(["unsupported"],"first.txt"))
        data.items.add(new File([Uint8Array.from(atob(bytes), c=>c.charCodeAt(0))],name,{type}))
        return data
      }, {name:file.name, bytes:file.buffer.toString('base64'),type:file.mimeType, extra})
      try {
        await target.dispatchEvent('dragover', {dataTransfer:transfer})
        await target.dispatchEvent('drop', {dataTransfer:transfer})
      } finally { await transfer.dispose() }
    }
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      await reviewShot(page, { path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    const doc = await seedDesign(page, root, theme === 'light' ? 'field' : 'clay')
    const load = async (path = '') => (await page.request.get(root + '/api/projects' + path)).json()
    const original = await load('/' + doc.id)
    const initial = await load()
    const input = projectInput(original)
    await page.goto(root + '/#home')
    await choose({ ...input, buffer: Buffer.from('bad data') })
    await btn('Choose another file', dialog).waitFor()
    await dialog.getByRole('alert').getByText('Invalid or damaged Verso file. No files were added.',{exact:true}).waitFor()
    assert.deepEqual(await load(),initial,'Rejected archive does not add or alter any saved project')
    await shot('fileproblem')
    // Archive validation runs in a worker for larger files. Its typed rejection
    // must cross the worker boundary and preserve the same no-write guarantee.
    await choose({...input,buffer:Buffer.alloc(512*1024)},'Choose another file')
    await dialog.getByRole('alert').getByText('Invalid or damaged Verso file. No files were added.',{exact:true}).waitFor()
    assert.deepEqual(await load(),initial,'Worker-rejected archive does not add or alter any saved project')
    await choose(input, 'Choose another file')
    await btn('Import a copy', dialog).waitFor()
    await dialog.locator('.file-note .small-cover img[data-rendered]').waitFor()
    await shot('duplicate')
    await btn('Cancel', dialog).click()
    assert.deepEqual(await load(), initial)
    await btn('Open file').click()
    await drop(dialog.locator('.file-target'),input)
    await btn('Import a copy', dialog).click()
    await page.locator('.pe-board canvas').first().waitFor()
    const next = await load()
    assert.equal(next.length, initial.length + 1)
    const copy = next.find((v) => !initial.some((item) => item.id === v.id))
    assert.notEqual((await load('/' + copy.id)).pages[0].id, original.pages[0].id)
    assert.deepEqual(await load('/' + doc.id), original)
    await page.goto(root + '/#home')
    await page.reload()
    const photo = Buffer.from(await page.evaluate(() => {
      const canvas=document.createElement('canvas')
      canvas.width=160
      canvas.height=100
      const ctx=canvas.getContext('2d')
      ctx.fillStyle='#185d55'
      ctx.fillRect(0,0,160,100)
      ctx.fillStyle='#e1bc77'
      ctx.beginPath();ctx.arc(120,36,23,0,Math.PI*2);ctx.fill()
      ctx.fillStyle='#103a32'
      ctx.beginPath();ctx.moveTo(0,78);ctx.lineTo(52,22);ctx.lineTo(160,94);ctx.lineTo(160,100);ctx.lineTo(0,100);ctx.fill()
      return canvas.toDataURL('image/jpeg').split(',')[1]
    }), 'base64')
    const picture = {...asset,id:'landscape',type:'image',file:'landscape.jpg',mime:'image/jpeg',
      names:{en:'Hills',fr:'Collines'}, sha256:createHash('sha256').update(photo).digest('hex')}
    const edition = (version) => ({
      name: 'Editorial.versopack',
      mimeType: 'application/vnd.verso.pack+zip',
      buffer: versopack(
        {
          schema: 1,
          id: 'atelier-' + theme,
          version,
          source: 'Original',
          license: 'CC0-1.0',
          plan: 'free',
          assets: [asset,picture],
        },
        { 'colors.json': palette,'landscape.jpg':photo },
      ),
    })
    const pack = edition(1)
    // The approved review shows four sample images. Prepare a separate
    // never-installed fixture from four original, locally generated images,
    // retaining the two-asset pack for all import/update/removal assertions.
    const demoPhotos = [photo, ...await page.evaluate(() =>
      ['#cd8b55','#327c73','#273f67'].map((colour,i)=>{
        const canvas=document.createElement('canvas')
        canvas.width=160; canvas.height=100
        const ctx=canvas.getContext('2d')
        ctx.fillStyle=colour;ctx.fillRect(0,0,160,100)
        ctx.fillStyle='#e1bc77';ctx.beginPath();ctx.arc(28+i*36,35+i*12,20,0,Math.PI*2);ctx.fill()
        ctx.fillStyle='#103a32';ctx.fillRect(0,80,160,20)
        return canvas.toDataURL('image/jpeg').split(',')[1]
      })
    ).then(images=>images.map(data=>Buffer.from(data,'base64')))]
    const sampleFiles = Object.fromEntries(demoPhotos.map((bytes,i)=>['sample-'+i+'.jpg',bytes]))
    const sampleAssets = Object.entries(sampleFiles).map(([file,bytes],i)=>({
      ...picture,id:'sample-'+i,file,sha256:createHash('sha256').update(bytes).digest('hex'),
      names:{en:'Sample '+(i+1),fr:'Exemple '+(i+1)},
    }))
    const samplePack = {
      ...pack,name:'Editorial samples.versopack',
      buffer:versopack({schema:1,id:'editorial-samples-'+theme,version:1,source:'Original',
        license:'CC0-1.0',plan:'free',assets:sampleAssets},sampleFiles),
    }
    const showSamples = async () => {
      await dialog.locator('.pack-samples img').nth(3).waitFor()
      assert.equal(await dialog.locator('.pack-samples img').count(),4)
      const selected=dialog.locator('.pack-selected-preview img')
      await selected.waitFor({timeout:2500})
      const thumbs=dialog.locator('.pack-samples button')
      assert.equal(await thumbs.count(),4)
      await thumbs.nth(1).click()
      assert.equal(await thumbs.nth(1).getAttribute('aria-pressed'),'true')
      assert.equal(await selected.getAttribute('src'),await thumbs.nth(1).locator('img').getAttribute('src'))
      assert.equal(await selected.getAttribute('alt'),'Sample 2')
      assert.equal(await selected.evaluate(el=>getComputedStyle(el).objectFit),'contain','Inspect actual full package artwork without cropping')
      assert.ok(await dialog.locator('.pack-samples').evaluate(e=>e.scrollWidth<=e.clientWidth+1))
      await page.evaluate(()=>Promise.all([...document.querySelectorAll('.pack-samples img')].map(img=>img.decode())))
    }
    // Disposable fixtures for repeating the same checks in the native OS picker.
    await writeFile(out+'/sample-'+theme+'.verso',input.buffer)
    await writeFile(out+'/sample-'+theme+'.versopack',pack.buffer)
    await choose(samplePack)
    await showSamples()
    await shot('pack')
    await page.setViewportSize({width:320,height:680})
    await showSamples()
    assert.ok(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
    await shot('pack-samples-phone')
    await page.setViewportSize({width:1480,height:960})
    await btn('Cancel', dialog).click()
    await dialog.waitFor({state:'hidden'})
    await choose(pack)
    await dialog.getByText('CC0-1.0', { exact: true }).waitFor()
    await shot('pack-single')
    await btn('Cancel', dialog).click()
    await dialog.waitFor({ state: 'hidden' })
    await drop(page.locator('.s-shell'),pack,true)
    await dialog.getByRole('alert').filter({hasText:'Open one file at a time.'}).waitFor()
    await btn('Cancel',dialog).click()
    await drop(page.locator('.s-shell'), pack)
    await dialog.getByText(/· Installed packs/).waitFor()
    await btn('Install pack', dialog).click()
    await page.waitForURL('**/#packs')
    const rows = page.locator('.pack-row')
    await rows.getByText('Version 1').waitFor()
    await rows.getByText('2 assets · 0 starters').waitFor()
    const size = ((palette.length+photo.length)/1024).toLocaleString('en',{maximumFractionDigits:1})
    await rows.getByText(size+' KiB').waitFor()
    await rows.getByText('Installed', {exact:true}).waitFor()
    await page.getByText('1 pack on this device').waitFor()
    const installedSearch=page.getByLabel('Search installed packs',{exact:true})
    await installedSearch.fill('not-an-installed-pack')
    await page.getByText('0 of 1 installed pack',{exact:true}).waitFor()
    await page.getByText('No matches',{exact:true}).waitFor()
    assert.equal(await rows.count(),0)
    await installedSearch.fill('')
    await rows.getByText('Version 1').waitFor()
    await page.getByText('1 pack on this device').waitFor()
    await page.getByText('Pack installed',{exact:true}).waitFor({state:'hidden'})
    await shot('packs-installed')
    await rows.getByRole('button', { name: /Original/ }).click()
    await dialog.locator('summary').click()
    await dialog.getByText(/Ink ·/).waitFor()
    await shot('packs-inventory')
    await btn('Close preview', dialog).click()
    await btn('Discover').click()
    await page.locator('.g-pack').first().waitFor()
    await page.evaluate(()=>document.fonts.ready)
    const firstSix=await page.locator('.pk-grid article').evaluateAll(cards=>cards.slice(0,6).map(card=>{
      const r=card.getBoundingClientRect()
      return r.top>=0&&r.bottom<=innerHeight+1
    }))
    assert.deepEqual(firstSix,Array(6).fill(true),'First two product rows including real labels fit the approved desktop viewport')
    assert.equal(await btn('Category shortcuts').getAttribute('aria-expanded'),'false')
    const materialStyles=await page.locator('.pk-grid article').evaluateAll(cards=>cards.map(card=>{
      const label=card.querySelector('.creative-material-caption')
      const art=card.querySelector('.pk-photo-art,.pk-piece-art')
      return {kind:card.dataset.creativeMaterial,swatch:getComputedStyle(label).backgroundColor,
        border:getComputedStyle(label).borderInlineStartWidth,actual:art.querySelectorAll('img,canvas').length}
    }))
    assert.ok(materialStyles.every(row=>row.kind&&row.border==='2px'&&row.actual>0&&row.swatch!=='rgba(0, 0, 0, 0)'))
    assert.ok(new Set(materialStyles.map(row=>row.swatch)).size>=2,'Real content types use distinct shared category tints')
    await shot('packs')
    await page.getByRole('button',{name:/^Explore pack/}).click()
    await dialog.locator('.pk-artwork :is(canvas,img)').waitFor()
    await dialog.locator('.creative-tile:has(img)').first().click()
    await dialog.locator('.pk-artwork img').waitFor()
    assert.equal(await dialog.locator('.pk-artwork img').evaluate(el=>getComputedStyle(el).objectFit),'contain','Retain the complete selected photograph')
    const copyFooter=dialog.locator('.pk-preview-footer')
    await copyFooter.getByRole('button',{name:'Open a copy',exact:true}).waitFor()
    await copyFooter.getByRole('button',{name:'Cancel',exact:true}).waitFor()
    await shot('packs-detail')
    await btn('Close',dialog).click()
    await reviewPhone(page)
    const filters = btn('Pack filters')
    const phoneLabels=await page.locator('.pk-grid .pk-label').evaluateAll(labels=>labels.map(el=>{const s=getComputedStyle(el);return {background:s.backgroundColor,border:s.borderInlineStartWidth}}))
    assert.ok(phoneLabels.length&&phoneLabels.every(s=>s.background==='rgba(0, 0, 0, 0)'&&s.border==='0px'),'Mobile pack rows have clean readable titles without wide coloured backing')
    await shot('packs-mobile')
    await page.setViewportSize({width:360,height:806})
    assert.ok(await page.locator('.pack-store').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    // Supplemental 360px geometry uses the context's native 2x DPR. The
    // approved 390px/3x pair above stays strictly governed by reviewPhone.
    const materialPhone=await page.screenshot({path:out+'/packs-material-phone-'+theme+'.png',animations:'disabled'})
    assert.equal(materialPhone.readUInt32BE(16),720)
    assert.equal(materialPhone.readUInt32BE(20),1612)
    assert.equal(await page.evaluate(()=>devicePixelRatio),2)
    console.log(theme,'packs-material-phone (360×806 @2x)')
    // Subsequent supplemental state is deliberately native 390px @2x,
    // independent of the already captured official 390px @3x pair.
    await page.setViewportSize({width:390,height:844})
    await filters.click()
    await page.getByLabel('Contents',{exact:true}).selectOption('Photos')
    await filters.click()
    await btn('Clear filters').click()
    await page.getByLabel('Search packs',{exact:true}).fill('no-such-pack-2197')
    const emptyPack=page.locator('.pk-empty')
    await emptyPack.locator('.creative-material-emblem [data-category-icon=packs]').waitFor()
    assert.ok(await emptyPack.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    const emptyPhone=await page.screenshot({path:out+'/packs-material-empty-phone-'+theme+'.png',animations:'disabled'})
    assert.equal(emptyPhone.readUInt32BE(16),780)
    assert.equal(emptyPhone.readUInt32BE(20),1688)
    assert.deepEqual(await page.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio})),
      {width:390,height:844,dpr:2})
    console.log(theme,'packs-material-empty-phone (390×844 @2x)')
    await btn('Clear filters').click()
    await page.getByLabel('Search packs',{exact:true}).click()
    await page.getByLabel('Plan',{exact:true}).waitFor()
    await filters.click()
    await page.setViewportSize({width:1480,height:960})
    const fromDisk = async (file, action = 'Install from file') => {
      const wait = page.waitForEvent('filechooser')
      await btn(action).click()
      const picker = await wait
      assert.equal(await picker.element().getAttribute('accept'), '.versopack')
      await picker.setFiles(file)
    }
    await fromDisk(samplePack)
    await showSamples()
    await shot('packs-import')
    await btn('Cancel', dialog).click()
    await btn('Installed packs').click()
    await rows.getByText('Version 1').waitFor()
    await fromDisk(edition(2), 'Update')
    await btn('Install pack', dialog).click()
    await rows.getByText('Version 2').waitFor()
    await rows.getByText('Previous v1 retained',{exact:true}).waitFor()
    await rows.getByText('Installed',{exact:true}).waitFor()
    await btn('Updates').click()
    await btn('Restore v1').click()
    await btn('Restore version', dialog).click()
    await rows.getByText('Version 1').waitFor()
    await rows.getByText('Installed',{exact:true}).waitFor()
    await btn('Installed packs').click()
    const saved = await load('/'+copy.id)
    const url='data:image/jpeg;base64,'+photo.toString('base64')
    saved.pages[0].picture=url
    saved.imageSources=[{working:createHash('sha256').update(url).digest('hex'),digest:picture.sha256,
      size:photo.length,mime:'image/jpeg',revision:1,source:'Original',author:'Test',
      license:'CC0-1.0',attribution:'Fixture',clearance:'relink'}]
    const written=await page.request.put(root+'/api/projects/'+copy.id,{data:saved})
    assert.ok(written.ok(),(await written.text()).slice(0,160))
    await btn('Remove', rows).click()
    await dialog.getByText(/original files/).waitFor()
    // Both themes use the same original image in independent projects.
    const linked=theme==='light'?1:2
    await dialog.getByText(new RegExp('Linked images · 1.*Projects · '+linked)).waitFor()
    await dialog.locator('.pack-usage summary').click()
    await dialog.locator('.pack-usage li').filter({hasText:saved.name}).waitFor()
    await shot('packs-remove')
    await btn('Cancel', dialog).click()
    await btn('Remove', rows).click()
    await btn('Remove pack', dialog).click()
    await rows.waitFor({ state: 'detached' })
    assert.equal((await load('/'+copy.id)).pages[0].picture,url)
    await btn('Discover').click()
    const path = 'projects/starter.verso'
    await fromDisk({
      ...pack,
      buffer: envelope(
        {
          format: 'verso.pack',
          packId: 'local.editorial',
          name: 'Editorial',
          packKind: 'starter-projects',
          releaseStatus: 'local',
          visibility: 'local',
          catalogs: [],
          projects: [
            {
              path,
              starterId: 'local.editorial',
              projectType: JSON.parse(
                Buffer.from((await import('fflate')).unzipSync(input.buffer)['manifest.json']),
              ).projectType,
              locales: ['en', 'fr'],
            },
          ],
        },
        { [path]: input.buffer },
      ),
    })
    await btn('Install starters', dialog).waitFor()
    await dialog.locator('.starter-cover img[data-rendered]').waitFor()
    await shot('starterinstall')
    await btn('Install starters', dialog).click()
    await rows.getByText('Version 1').waitFor()
    await page.reload()
    await btn('Installed packs').click()
    await rows.getByText('Version 1').waitFor()
    assert.equal((await load()).length, next.length)
    assert.deepEqual(await load('/' + doc.id), original)
    await page.setViewportSize({width:320,height:680})
    await page.goto(root+'/#home')
    await btn('Open file').click()
    await dialog.locator('.small-cover img[data-rendered]').first().waitFor()
    assert.ok(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
    assert.ok(await dialog.locator('.file-recent button').evaluateAll(rows => rows.every(row => {
      const name = row.querySelector(':scope > span:last-of-type')
      const date = row.querySelector('small')
      return name && date && name.getBoundingClientRect().bottom <= date.getBoundingClientRect().top
    })))
    await shot('file-phone')
    await dialog.locator('.file-recent button').first().click()
    await page.locator('.pe-board canvas').first().waitFor()
    await page.setViewportSize({width:1480,height:960})
    await page.goto(root+'/#home')
    await page.evaluate(()=>localStorage.setItem('social-studio.account-language','fr'))
    await page.reload()
    const savedBeforeFrench=await load()
    await btn('Ouvrir un fichier').click()
    const chooser=page.waitForEvent('filechooser')
    await btn('Choisir un fichier',dialog).click()
    await (await chooser).setFiles({...input,buffer:Buffer.from('bad data')})
    await dialog.getByRole('alert').getByText('Fichier Verso invalide ou endommagé. Aucun fichier ajouté.',{exact:true}).waitFor()
    assert.deepEqual(await load(),savedBeforeFrench,'French invalid archive rejected without writes')
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
