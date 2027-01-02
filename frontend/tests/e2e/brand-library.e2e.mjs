import {maisonOraArtwork} from '../../src/features/brand/maisonOraArtwork.ts'
import {chooseFont,fontValue,fontChoices} from '../helpers/font-picker.mjs'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { seedDesign } from '../helpers/bundled-design.mjs'
import { saveLocal } from '../helpers/save-local.mjs'
import { contrast } from '../../src/features/brand/brand.ts'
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
      serviceWorkers: 'block',
    })
    page.setDefaultTimeout(18000)
    const btn = (name, scope = page) => scope.getByRole('button', { name, exact: true })
    const dialog = page.getByRole('dialog')
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === root ? r.continue() : r.abort(),
    )
    const doc = await seedDesign(page, root, theme === 'light' ? 'field' : 'clay')
    const load = async () => (await page.request.get(root + '/api/projects/' + doc.id)).json()
    const original = await load()
    await page.goto(root + '/#brand')
    await btn('New kit').click()
    await dialog.getByLabel('Kit name').fill('Studio Fern')
    await shot('brand-new')
    await btn('Cancel', dialog).click()
    assert.equal(await btn('Studio Fern').count(), 0)
    await btn('New kit').click()
    await dialog.getByLabel('Kit name').fill('Studio Fern')
    await btn('Create kit', dialog).click()
    await btn('Studio Fern').waitFor()
    await btn('Edit palette').click()
    await dialog.getByLabel('Hex value').fill('#124738')
    await btn('Add colour', dialog).click()
    await dialog.getByLabel('Colour name').fill('Sunlight')
    await dialog.getByLabel('Hex value').fill('#F9C65A')
    assert.equal(await dialog.getByLabel('Green',{exact:true}).inputValue(),'198')
    await dialog.getByLabel('Red',{exact:true}).fill('196')
    assert.equal(await dialog.getByLabel('Hex value').inputValue(),'#C4C65A')
    await dialog.getByLabel('Blue',{exact:true}).fill('106')
    assert.equal(await dialog.getByLabel('Hex value').inputValue(),'#C4C66A')
    assert.equal(await btn('Sunlight',dialog).locator('small').innerText(),'#C4C66A')
    const paletteContrast=dialog.getByRole('status',{name:'Palette contrast',exact:true})
    const inkRatio=contrast('#C4C66A','#124738')
    const paperRatio=contrast('#C4C66A','#FAF9F6')
    await paletteContrast.locator('[data-pair=ink]').getByText('On ink · '+inkRatio.toFixed(2)+':1',{exact:true}).waitFor()
    await paletteContrast.locator('[data-pair=paper]').getByText('On paper · '+paperRatio.toFixed(2)+':1',{exact:true}).waitFor()
    assert.match(await paletteContrast.locator('[data-pair=ink]').innerText(),inkRatio>=4.5?/Meets 4.5:1/:/Below 4.5:1/)
    assert.match(await paletteContrast.locator('[data-pair=paper]').innerText(),paperRatio>=4.5?/Meets 4.5:1/:/Below 4.5:1/)
    await dialog.locator('.ss-spectrum>summary').click()
    await dialog.locator('.ss-spectrum-precision>summary').click()
    assert.ok(await dialog.getByLabel('Sunlight · Saturation').isVisible())
    await dialog.locator('.ss-spectrum-precision>summary').click()
    // A true hue track and confirmation must remain legible in both palettes.
    const hue=dialog.getByLabel('Sunlight · Hue')
    const useColour=dialog.locator('.ss-spectrum-apply')
    const painted=await useColour.evaluate(el=>{
      const css=getComputedStyle(el), rgb=s=>'#'+s.match(/\d+/g).slice(0,3).map(n=>Number(n).toString(16).padStart(2,'0')).join('')
      return {ink:rgb(css.color),paper:rgb(css.backgroundColor)}
    })
    assert.ok(contrast(painted.ink,painted.paper)>=4.5,'Custom colour confirmation contrast '+JSON.stringify(painted))
    assert.match(await hue.evaluate(el=>getComputedStyle(el).backgroundImage),/linear-gradient/)
    assert.equal(await hue.evaluate(el=>getComputedStyle(el,'::-webkit-slider-runnable-track').backgroundColor),'rgba(0, 0, 0, 0)')
    await hue.focus()
    await hue.press('Home')
    assert.equal(await hue.inputValue(),'0')
    const changedHue=(await useColour.innerText()).match(/#[0-9A-F]{6}/)[0]
    assert.notEqual(changedHue,'#C4C66A')
    await useColour.click()
    assert.equal(await dialog.getByLabel('Hex value').inputValue(),changedHue)
    await dialog.getByLabel('Hex value').fill('#C4C66A')
    await dialog.locator('.ss-spectrum>summary').click()
    await shot('brand-palette')
    await page.setViewportSize({width:390,height:844})
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await btn('Save palette',dialog).scrollIntoViewIfNeeded()
    assert.ok(await btn('Save palette',dialog).isVisible())
    await page.setViewportSize({width:1480,height:960})
    await btn('Save palette', dialog).click()
    await dialog.waitFor({ state: 'hidden' })
    await page.reload()
    await btn('Studio Fern').click()
    await btn('Edit palette').click()
    assert.ok(await dialog.getByRole('button', { name: 'Sunlight' }).isVisible())
    await btn('Sunlight', dialog).click()
    assert.equal(await dialog.getByLabel('Hex value').inputValue(),'#C4C66A')
    await btn('Remove colour', dialog).click()
    await btn('Cancel', dialog).click()
    await btn('Manage fonts').click()
    await btn('Browse fonts',dialog).first().click()
    await page.getByLabel('Search fonts').fill('Inter')
    await btn('Close fonts').click()
    await chooseFont(dialog.getByLabel('Display title',{exact:true}),'DM')
    await chooseFont(dialog.getByLabel('Label',{exact:true}),'Mono')
    await btn('Apply fonts',dialog).click()
    await btn('Manage media').click()
    for(const name of ['Light & shadow','First light','In the making','Quiet retreat'])
      await btn(name,dialog).click()
    await btn('Apply photos',dialog).click()
    await btn('Save kit').click()
    await btn('Save kit').waitFor({state:'hidden'})
    await page.reload()
    await btn('Studio Fern').click()
    await page.locator('.kit-photos img').nth(3).waitFor()
    await btn('Manage fonts').click()
    assert.equal(await fontValue(dialog.getByLabel('Display title',{exact:true})),'DM')
    assert.equal(await fontValue(dialog.getByLabel('Label',{exact:true})),'Mono')
    await btn('Cancel',dialog).click()
    await page.locator('.ss-body').evaluate(e=>e.scrollTop=0)
    await shot('brand-custom')
    assert.deepEqual(await load(), original)
    await btn('Apply to project').click()
    await dialog.getByRole('combobox', { name: 'Project', exact: true }).selectOption(doc.id)
    await page.locator('.kit-preview canvas[data-rendered]').waitFor()
    const copyChoice=dialog.getByLabel('Apply to a new copy',{exact:true})
    assert.ok(await copyChoice.isChecked(),'The safe independent copy is the default')
    const list=async()=>(await page.request.get(root+'/api/projects')).json()
    const initialIDs=new Set((await list()).map(row=>row.id))
    await shot('brand-apply')
    await page.setViewportSize({width:390,height:844})
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await btn('Apply to copy',dialog).scrollIntoViewIfNeeded()
    assert.ok(await btn('Apply to copy',dialog).isVisible())
    await page.setViewportSize({width:1480,height:960})
    await btn('Cancel', dialog).click()
    assert.deepEqual(await load(), original)
    assert.deepEqual(new Set((await list()).map(row=>row.id)),initialIDs)
    // A real independent copy of the current source, not an autosaved
    // modification or a display-only duplicate. The original stays exact.
    await btn('Apply to project').click()
    await dialog.getByRole('combobox', { name: 'Project', exact: true }).selectOption(doc.id)
    await page.locator('.kit-preview canvas[data-rendered]').waitFor()
    const creation=page.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname.startsWith('/api/projects/')&&
      new URL(r.url()).pathname!=='/api/projects/'+doc.id&&r.request().postData()?.includes('Brand copy'))
    await btn('Apply to copy',dialog).click()
    const response=await creation
    assert.ok(response.ok(),await response.text())
    const copyRow=await response.json()
    await page.locator('.pe-board canvas').first().waitFor()
    await page.reload()
    await page.locator('.pe-board canvas').first().waitFor()
    assert.equal(copyRow.name,original.name+' · Brand copy')
    await page.locator('.pe-title b[title='+JSON.stringify(copyRow.name)+']').waitFor()
    const copied=await (await page.request.get(root+'/api/projects/'+copyRow.id)).json()
    assert.ok(copied.revision>0&&copied.id!==original.id)
    assert.equal(copied.pages.length,original.pages.length)
    assert.equal(copied.pages[0].brand.name,'Studio Fern')
    assert.equal(copied.pages[0].brand.ink,'#124738')
    assert.deepEqual(copied.pages[0].brand.extraSwatches,['#C4C66A'])
    assert.deepEqual(copied.pages[0].brand.labelStyle,{face:'Mono',bold:true})
    assert.ok(copied.pages.every(p=>!original.pages.some(prior=>prior.id===p.id)))
    assert.deepEqual(copied.imageSources,original.imageSources)
    assert.deepEqual(await load(),original)
    assert.deepEqual((await list()).filter(row=>!initialIDs.has(row.id)).map(row=>row.id),[copyRow.id])
    await page.goto(root+'/#brand')
    await btn('Studio Fern').click()
    // Existing in-place edit/Undo remains available only after deliberate choice.
    await btn('Apply to project').click()
    await dialog.getByRole('combobox', { name: 'Project', exact: true }).selectOption(doc.id)
    await copyChoice.uncheck()
    await btn('Apply kit', dialog).click()
    await page.locator('.pe-board canvas').first().waitFor()
    await saveLocal(page).catch(async (e) => {
      console.error((await page.locator('body').innerText()).slice(0, 300), errors)
      throw e
    })
    const changed = await load()
    assert.equal(changed.pages[0].brand.name, 'Studio Fern')
    assert.equal(changed.pages[0].brand.ink, '#124738')
    assert.deepEqual(changed.pages[0].brand.extraSwatches,['#C4C66A'])
    assert.deepEqual(changed.pages[0].brand.labelStyle,{face:'Mono',bold:true})
    assert.equal(changed.id, original.id)
    await page.getByTitle('Undo', { exact: true }).first().click()
    await saveLocal(page).catch(async (e) => {
      console.error((await page.locator('body').innerText()).slice(0, 300), errors)
      throw e
    })
    assert.deepEqual((await load()).pages, original.pages)
    // Real, explicit photo-only replacement in a separate two-page fixture.
    // Use the exact same bundled photo bytes that are visible in this native
    // brand library, not an invented source label or private asset.
    await page.goto(root+'/#brand')
    await btn('Studio Fern').click()
    const actualPhoto=async name=>page.locator('.kit-photos img[alt='+JSON.stringify(name)+']').evaluate(async img=>{
      await img.decode()
      if(img.src.startsWith('data:image/jpeg;base64,'))return img.src
      const canvas=document.createElement('canvas')
      canvas.width=img.naturalWidth;canvas.height=img.naturalHeight
      canvas.getContext('2d').drawImage(img,0,0)
      return canvas.toDataURL('image/jpeg',.93)
    })
    const priorPhoto=await actualPhoto('Light & shadow'), chosenPhoto=await actualPhoto('First light')
    const uid=()=>globalThis.crypto.randomUUID().replace(/-/g,'')
    const image=(layerId,other={})=>({id:layerId,kind:'image',name:layerId,photo:priorPhoto,libraryItem:'photo.studio-facade',x:.1,y:.1,w:.33,h:.3,photoFit:'fill',cropX:.3,cropY:.6,zoom:1.1,...other})
    const fixture={...original,id:uid(),revision:0,name:'Photo scope proof '+theme,contentType:'carousel',imageSources:undefined,reviewComments:undefined,
      pages:[{...original.pages[0],id:uid(),picture:'',background:undefined,ownTheme:undefined,containers:undefined,
        layers:[image('editable'),image('locked',{locked:true,x:.6}),image('unverified',{photo:chosenPhoto,y:.6})]},
        {...original.pages[0],id:uid(),picture:'',background:undefined,ownTheme:undefined,containers:undefined,
        layers:[image('second-page')]}]}
    const proofURL=root+'/api/projects/'+fixture.id
    const made=await page.request.put(proofURL,{data:fixture})
    assert.ok(made.ok(),await made.text())
    const savedProof=await (await page.request.get(proofURL)).json()
    await page.reload()
    await btn('Studio Fern').click()
    await btn('Apply to project').click()
    await dialog.getByRole('combobox',{name:'Project',exact:true}).selectOption(fixture.id).catch(async e=>{await shot('brand-photo-project-failure');console.error((await dialog.innerText().catch(()=>'' )).slice(0,700));throw e})
    await page.locator('.kit-preview canvas[data-rendered]').waitFor()
    const disclosure=dialog.locator('.kit-photo-replacement > summary')
    await disclosure.click()
    const brandChoices=dialog.getByRole('group',{name:'Brand replacement photo'})
    await btn('First light',brandChoices).click()
    const placements=dialog.getByRole('group',{name:'Photo layers to replace'})
    assert.deepEqual(await placements.getByRole('checkbox').count(),2,'No locked or mismatched-source layer offered')
    if(await dialog.getByLabel('Logo',{exact:true}).isChecked())await dialog.getByLabel('Logo',{exact:true}).uncheck()
    await dialog.getByLabel('Brand colours',{exact:true}).uncheck()
    await dialog.getByLabel('Heading and body fonts',{exact:true}).uncheck()
    assert.ok(await btn('Apply to copy',dialog).isDisabled(),'No replacement before explicit target selection')
    await placements.getByLabel('Page 1 · editable',{exact:true}).check()
    await placements.getByLabel('Page 2 · second-page',{exact:true}).check()
    await dialog.getByLabel('Apply to all pages',{exact:true}).uncheck()
    assert.equal(await placements.getByRole('checkbox',{checked:true}).count(),0,'Scope change clears the consent')
    await dialog.getByLabel('Apply to all pages',{exact:true}).check()
    await placements.getByLabel('Page 1 · editable',{exact:true}).check()
    await placements.getByLabel('Page 2 · second-page',{exact:true}).check()
    // A long selection must not push the final action beyond the dialog.
    // Assert its actual viewport and modal bounds, not Playwright's automatic scroll.
    const footerFits=async()=>dialog.evaluate(el=>{
      const rect=el.getBoundingClientRect(), footer=el.querySelector('footer').getBoundingClientRect()
      return {top:footer.top,bottom:footer.bottom,modalTop:rect.top,modalBottom:rect.bottom,viewport:innerHeight}
    })
    let bounds=await footerFits()
    assert.ok(bounds.top>=bounds.modalTop&&bounds.bottom<=Math.min(bounds.modalBottom,bounds.viewport)+1,
      'Expanded photo selection must keep the action footer visible: '+JSON.stringify(bounds))
    await page.setViewportSize({width:390,height:844})
    bounds=await footerFits()
    assert.ok(bounds.top>=bounds.modalTop&&bounds.bottom<=Math.min(bounds.modalBottom,bounds.viewport)+1,
      'Mobile photo selection must keep the action footer visible: '+JSON.stringify(bounds))
    await page.setViewportSize({width:1480,height:960})
    // Resize and scope edits repopulate the async thumbnail. A blank or
    // stale preview is not visual evidence; wait for the selected page and
    // genuine photograph pixels inside its known frame.
    await page.waitForFunction(id=>{
      const canvas=document.querySelector('.kit-preview canvas[data-rendered]')
      if(!canvas||!canvas.dataset.rendered?.startsWith(id+':'))return false
      const ctx=canvas.getContext('2d')
      const patch=ctx.getImageData(Math.floor(canvas.width*.14),Math.floor(canvas.height*.14),
        Math.floor(canvas.width*.20),Math.floor(canvas.height*.18)).data
      const colours=new Set()
      for(let i=0;i<patch.length;i+=16)if(patch[i+3])colours.add(patch[i]+','+patch[i+1]+','+patch[i+2])
      return colours.size>100
    },savedProof.pages[1].id)
    await shot('brand-apply-photo-scope')
    const copiedProof=page.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname.startsWith('/api/projects/')&&
      new URL(r.url()).pathname!==('/api/projects/'+fixture.id)&&r.request().postData()?.includes('Photo scope proof'))
    await btn('Apply to copy',dialog).click()
    const proofResponse=await copiedProof
    assert.ok(proofResponse.ok(),await proofResponse.text())
    const createdPhotoCopy=await proofResponse.json()
    const photoCopy=await (await page.request.get(root+'/api/projects/'+createdPhotoCopy.id)).json()
    assert.deepEqual(await (await page.request.get(proofURL)).json(),savedProof,'Original source stayed unchanged')
    for(const [n,id] of [[0,'editable'],[1,'second-page']]){
      const old=savedProof.pages[n].layers.find(l=>l.name===id)
      const replacement=photoCopy.pages[n].layers.find(l=>l.name===id)
      assert.equal(replacement.photo,chosenPhoto)
      assert.equal(replacement.libraryItem,'photo.studio-valley')
      assert.equal(replacement.cropX,undefined)
      assert.equal(replacement.cropY,undefined)
      assert.equal(replacement.zoom,undefined)
      assert.deepEqual([replacement.x,replacement.y,replacement.w,replacement.h,replacement.photoFit],[old.x,old.y,old.w,old.h,old.photoFit])
      assert.deepEqual(photoCopy.pages[n].brand,savedProof.pages[n].brand,'Photo-only action must not restyle')
    }
    for(const name of ['locked','unverified']){
      const old=savedProof.pages[0].layers.find(l=>l.name===name)
      const untouched=photoCopy.pages[0].layers.find(l=>l.name===name)
      assert.deepEqual({...untouched,id:old.id},old)
    }
    assert.deepEqual(photoCopy.imageSources??[],[])
    // The four logo roles contain distinct original diagnostic PNGs. Their
    // authored surface mapping and selected role must determine real canvas
    // pixels, not merely a label or a CSS-inverted primary image.
    await page.goto(root+'/#brand')
    await btn('Studio Fern').click()
    const logos=page.locator('.bv-logos')
    const logoStatus=page.locator('.bv-live .bv-logo-preview-controls [role=status]')
    assert.equal(await logos.locator('[data-logo-stored=true]').count(),0)
    const roleColours={Primary:[237,43,38],Reversed:[31,112,231],Monogram:[25,183,86],Monochrome:[165,44,205]}
    async function uploadRole(role,colour,chooseDark=false){
      await btn('Edit '+role+' logo').click()
      const logoDialog=page.getByRole('dialog',{name:'Logo artwork',exact:true})
      if(chooseDark)await logoDialog.getByLabel('Primary artwork surface').selectOption('dark')
      const data=await page.evaluate(colour=>{
        const c=document.createElement('canvas');c.width=160;c.height=64
        const g=c.getContext('2d');g.fillStyle='rgb('+colour.join(',')+')';g.fillRect(0,0,c.width,c.height)
        return c.toDataURL('image/png').split(',')[1]
      },colour)
      await logoDialog.getByLabel('Upload logo').setInputFiles({name:role+'.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')})
      await logoDialog.waitFor({state:'hidden'})
      await logos.locator('[data-logo-role='+role.toLowerCase()+'][data-logo-stored=true] img').waitFor()
    }
    await uploadRole('Primary',roleColours.Primary,true)
    assert.equal(await logoStatus.getAttribute('data-logo-role'),'reversed')
    assert.equal(await logoStatus.getAttribute('data-logo-stored'),'false','Missing reversed artwork is not silently substituted')
    assert.match(await logoStatus.innerText(),/text wordmark only/)
    await uploadRole('Reversed',roleColours.Reversed)
    await uploadRole('Monogram',roleColours.Monogram)
    await uploadRole('Monochrome',roleColours.Monochrome)
    const stored=await logos.locator('img').evaluateAll(nodes=>Object.fromEntries(nodes.map(img=>[img.alt,img.src])))
    assert.equal(Object.keys(stored).length,4)
    assert.equal(new Set(Object.values(stored)).size,4,'All four source images are distinct')
    await btn('Save kit').click()
    await btn('Save kit').waitFor({state:'hidden'})
    await page.reload()
    await btn('Studio Fern').click()
    await logos.locator('img').nth(3).waitFor()
    assert.deepEqual(await logos.locator('img').evaluateAll(nodes=>Object.fromEntries(nodes.map(img=>[img.alt,img.src]))),stored)
    async function renderedRole(role,surface) {
      assert.equal(await logoStatus.getAttribute('data-logo-role'),role.toLowerCase())
      assert.equal(await logoStatus.getAttribute('data-logo-stored'),'true')
      assert.match(await logoStatus.innerText(),new RegExp(surface+' surface'))
      await page.waitForFunction(colour=>{
        const canvas=document.querySelector('.bv-live .bv-visual canvas[data-rendered]')
        if(!canvas)return false
        const context=canvas.getContext('2d')
        const w=canvas.width,h=canvas.height
        const bytes=context.getImageData(Math.floor(w*.075),Math.floor(h*.04),Math.floor(w*.29),Math.floor(h*.15)).data
        let pixels=0
        for(let i=0;i<bytes.length;i+=4){
          if(bytes[i+3]>200&&colour.every((v,j)=>Math.abs(bytes[i+j]-v)<10))pixels++
        }
        return pixels>100
      },roleColours[role])
    }
    await renderedRole('Reversed','Light')
    await btn('Next page',page.locator('.bv-live')).click()
    await renderedRole('Primary','Dark')
    const roleSelect=page.locator('.bv-live').getByLabel('Preview logo',{exact:true})
    await roleSelect.selectOption('monogram')
    await renderedRole('Monogram','Dark')
    await roleSelect.selectOption('monochrome')
    await renderedRole('Monochrome','Dark')
    await shot('brand-logo-roles')
    await page.setViewportSize({width:360,height:806})
    assert.ok(await logos.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    assert.ok(await roleSelect.evaluate(el=>el.getBoundingClientRect().height>=40))
    await roleSelect.selectOption('auto')
    await page.setViewportSize({width:1480,height:960})
    await renderedRole('Primary','Dark')
    // The editable sample generated from this exact proof carries the chosen
    // per-page stored logo, while arbitrary Apply kit remains primary-only.
    const beforeLogos=new Set((await list()).map(r=>r.id))
    await btn('Apply to design').click()
    await btn('How we work',dialog).click()
    await page.locator('.pe-board canvas').first().waitFor()
    await saveLocal(page)
    const logoCopyRow=(await list()).find(r=>!beforeLogos.has(r.id))
    assert.ok(logoCopyRow)
    const logoCopy=await (await page.request.get(root+'/api/projects/'+logoCopyRow.id)).json()
    assert.equal(logoCopy.pages[0].brand.logo,stored.Reversed)
    assert.equal(logoCopy.pages[1].brand.logo,stored.Primary)
    // Save a copy of the actual bundled Maison Ora sample rather than imitate
    // the private reference brand. Preserve editable wordmark and palette.
    await page.goto(root+'/#brand')
    await btn('Workspace default').click()
    await btn('New kit').click()
    await dialog.getByLabel('Kit name').fill('Maison Ora')
    await dialog.getByLabel('Copy · Maison Ora').check()
    await btn('Create kit',dialog).click()
    await btn('Maison Ora').waitFor()
    await btn('Manage fonts').click()
    await btn('Apply fonts',dialog).click()
    await btn('Manage media').click()
    for(const name of ['Coastal forms','Quiet retreat','In the making','Light & shadow'])await btn(name,dialog).click()
    await btn('Apply photos',dialog).click()
    await btn('Save kit').click()
    await btn('Save kit').waitFor({state:'hidden'})
    await page.reload()
    await btn('Maison Ora').click()
    const sampleCards=page.locator('.bv-logos [data-logo-sample=true] img')
    await sampleCards.nth(3).waitFor()
    assert.equal(await sampleCards.count(),4)
    const storedSample=await sampleCards.evaluateAll(nodes=>Object.fromEntries(nodes.map(img=>[img.alt.toLowerCase(),img.src])))
    assert.deepEqual(storedSample,maisonOraArtwork,'Only the exact original bundled sample PNGs populate the sample')
    const samplePixels=await sampleCards.evaluateAll(async nodes=>{
      const data={}
      for(const img of nodes){
        await img.decode()
        const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight
        const ctx=c.getContext('2d');ctx.drawImage(img,0,0)
        const rgba=ctx.getImageData(0,0,c.width,c.height).data
        let dark=0,light=0,visible=0;const colors=new Set()
        for(let i=0;i<rgba.length;i+=4)if(rgba[i+3]>250){
          visible++;colors.add(rgba.slice(i,i+3).join(','))
          if(rgba[i]<70&&rgba[i+1]<70&&rgba[i+2]<70)dark++
          if(rgba[i]>210&&rgba[i+1]>210&&rgba[i+2]>200)light++
        }
        data[img.alt.toLowerCase()]={dark,light,visible,colors:[...colors]}
      }
      return data
    })
    assert.ok(samplePixels.primary.light>samplePixels.primary.visible*.7,'Cream primary actually contrasts on dark')
    assert.ok(samplePixels.reversed.dark>samplePixels.reversed.visible*.7,'Ink reversed actually contrasts on light')
    assert.ok(samplePixels.monogram.light>samplePixels.monogram.visible*.9)
    assert.deepEqual(samplePixels.monochrome.colors,['33,30,27'],'Monochrome contains one actual colour')
    const proofStatus=page.locator('.bv-live .bv-logo-preview-controls [role=status]')
    assert.equal(await proofStatus.getAttribute('data-logo-role'),'reversed')
    assert.equal(await proofStatus.getAttribute('data-logo-sample'),'true')
    await btn('Next page',page.locator('.bv-live')).click()
    assert.equal(await proofStatus.getAttribute('data-logo-role'),'primary')
    assert.equal(await proofStatus.getAttribute('data-logo-sample'),'true')
    await btn('Previous page',page.locator('.bv-live')).click()
    assert.ok(await sampleCards.evaluateAll(nodes=>nodes.every(img=>{
      const art=img.getBoundingClientRect(),stage=img.parentElement.getBoundingClientRect()
      return getComputedStyle(img).objectFit==='contain'&&art.width>0&&art.height>0&&
        art.left>=stage.left&&art.right<=stage.right&&art.top>=stage.top&&art.bottom<=stage.bottom
    })),'All four real uploaded logo previews stay completely within their stages')
    await page.mouse.move(1,1)
    const activeKit=page.locator('.kit-list button[aria-pressed=true]')
    assert.equal(await activeKit.innerText(),'Maison Ora')
    const activeStyle=await activeKit.evaluate(el=>{
      const s=getComputedStyle(el)
      return {left:s.borderBottomLeftRadius,right:s.borderBottomRightRadius,bottom:s.borderBottomWidth,
        fill:s.backgroundColor,indicator:s.borderBottomColor,colour:s.color}
    })
    assert.deepEqual(activeStyle,{left:'0px',right:'0px',bottom:'2px',fill:'rgba(0, 0, 0, 0)',indicator:activeStyle.colour,colour:activeStyle.colour})
    await page.locator('.kit-photos img').nth(3).waitFor()
    await page.locator('.bv-swatches button').nth(4).waitFor()
    await btn('Manage fonts').click()
    assert.equal(await fontValue(dialog.getByLabel('Display title',{exact:true})),'CormorantGaramond')
    assert.equal(await fontValue(dialog.getByLabel('Body',{exact:true})),'DM')
    await btn('Cancel',dialog).click()
    await page.locator('.ss-body').evaluate(e=>e.scrollTop=0)
    await page.locator('.toast').waitFor({state:'hidden'})
    const photos=page.locator('.kit-photos .kit-photo-grid > img')
    assert.equal(await photos.count(),4)
    await photos.evaluateAll(images=>Promise.all(images.map(image=>image.decode())))
    const desktopFit=await page.evaluate(()=>{
      const body=document.querySelector('.ss-body.ss-brand')
      const boundary=body.getBoundingClientRect()
      const targets=[...document.querySelectorAll('.kit-photos .kit-photo-grid > img'),document.querySelector('.bv-live .kit-apply')]
      return targets.map(el=>{
        const box=el.getBoundingClientRect()
        return {name:el.getAttribute('alt')||el.textContent.trim(),top:box.top,bottom:box.bottom,
          within:box.height>0&&box.top>=Math.max(0,boundary.top)-1&&box.bottom<=Math.min(innerHeight,boundary.bottom)+1&&
            box.x>=boundary.x&&box.right<=boundary.right+1,
          hit:el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))}
      })
    })
    assert.equal(desktopFit.length,5)
    assert.ok(desktopFit.every(item=>item.within&&item.hit),'Initial desktop kit must expose all four photos and Apply to project: '+JSON.stringify(desktopFit))
    await shot('brand')
    assert.deepEqual((await load()).pages, original.pages)
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
