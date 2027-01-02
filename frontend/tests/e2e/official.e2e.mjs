const content=pages=>pages.map(({id,layers,...p})=>({...p,layers:layers?.map(({id,...l})=>l)}))
import assert from 'node:assert/strict'
import {mkdir,readFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {editAudio} from '../helpers/audio-tracks.mjs'
import {openVideoGroups} from '../helpers/video-folds.mjs'
import {saveLocal} from '../helpers/save-local.mjs'

const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/official'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1440,height:980},serviceWorkers:'block'})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(15000)
const button=name=>page.getByRole('button',{name,exact:true}).first()
const shot=name=>page.screenshot({path:out+'/'+name+'.png'})
const select=async (format,lang='en')=>{
  await page.goto('about:blank')
  await page.goto(url+'/#create')
  await button('Official projects').click()
  await button('Filters').click()
  const filters=page.locator('.facet-sheet')
  await filters.getByLabel('Language',{exact:true}).selectOption(lang)
  await filters.getByLabel('Format',{exact:true}).selectOption(format)
  await button('Show starters').click()
  const tile=page.locator(format==='posters'?'.official [data-starter="official:cycle"]':'.official .sh-tile').first()
  await tile.waitFor()
  await tile.locator('.sh-open').click()
  if(format==='posters'){
    assert.equal(await page.locator('.official [data-starter*="elcomware"]').count(),0)
    assert.ok(await page.locator('.official [data-starter*="showcase-"]').count()>0)
  }
  await button('Use starter').waitFor()
  if(format==='carousels'&&await page.locator('.official .sh-details').count()){
    const side=page.locator('.official .sh-details')
    const board=side.getByRole('region',{name:'Starter storyboard'})
    await board.getByRole('button',{name:'Next preview',exact:true}).click()
    const chosen=await board.locator('.starter-storyboard-strip [aria-pressed=true]').getAttribute('aria-label')
    await side.getByRole('button',{name:'Expand preview',exact:true}).click()
    const dialog=page.locator('dialog:has(.starter-expanded)')
    await dialog.waitFor()
    assert.equal(await dialog.locator('.starter-storyboard-strip [aria-pressed=true]').getAttribute('aria-label'),chosen)
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    assert.equal(await board.locator('.starter-storyboard-strip [aria-pressed=true]').getAttribute('aria-label'),chosen)
  }
}
async function launch(){
  const [response]=await Promise.all([page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/projects/')),button('Use starter').click()])
  assert.ok(response.ok(),await response.text())
  const {id}=await response.json()
  return (await page.request.get(url+'/api/projects/'+id)).json()
}
async function exportPNG(name,w,h,lang){
  const command=lang==='fr'?'Exporter':'Export'
  const trigger=page.locator('.pe-head').getByRole('button',{name:command,exact:true})
  assert.equal(await trigger.getAttribute('title'),command)
  if(name==='posters'){
    for(const colorScheme of ['light','dark']){
      await page.emulateMedia({colorScheme})
      await page.mouse.move(0,0)
      await trigger.hover()
      const hint=page.getByRole('tooltip').filter({hasText:/^Exporter$/})
      await hint.waitFor()
      await shot('poster-export-fr-'+colorScheme)
    }
    await page.emulateMedia({colorScheme:'light'})
  }
  await trigger.click()
  const sheet=page.locator('dialog.poster-output')
  await sheet.or(page.locator('.types')).first().waitFor()
  const quick=await sheet.isVisible()
  if(!quick)await page.locator('.types').getByRole('button',{name:/^PNG Current page/}).click()
  const save=quick?sheet.getByRole('button',{name:/^(Export|Exporter) PNG$/}):button('Save PNG')
  const [file]=await Promise.all([page.waitForEvent('download'),save.click()])
  const path=out+'/'+name+'.png'
  await file.saveAs(path)
  const data=await readFile(path)
  assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],[w,h])
}
try{
  await page.addInitScript(()=>window===window.top&&location.protocol==='http:'&&localStorage.setItem('social-studio.account-language','en'))
  await page.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort())
  await page.goto(url+'/#create')
  await button('Official projects').click()
  await page.locator('.official .sh-featured .sh-cover img').first().waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await shot('gallery')
  await select('posters')
  await page.route('**/api/projects/*',route=>route.fulfill({status:409,json:{error:'Test failure'}}),{times:1})
  await button('Use starter').click()
  await page.locator('.official [role=alert]').waitFor()
  assert.equal((await (await page.request.get(url+'/api/projects')).json()).length,0)
  for(const [format,lang,w,h] of [['posters','fr',1080,1350],['carousels','en',1080,1080],['infographics','fr',1080,1350],['diagrams','en',1920,1080]]){
    await select(format,lang)
    const copy=await launch()
    assert.equal(copy.locale,lang)
    await page.locator('.pe-board canvas').first().waitFor()
    await exportPNG(format,w,h,lang)
    console.log(format,lang,'saved and exported')
  }
  await select('posters','fr')
  const a=await launch()
  await page.getByTitle('Templates',{exact:true}).first().click()
  await page.locator('.page-layouts').getByRole('button',{name:'Night market',exact:true}).click()
  await saveLocal(page,false)
  const edited=await (await page.request.get(url+'/api/projects/'+a.id)).json()
  assert.notDeepEqual(edited.pages,a.pages)
  await select('posters','fr')
  const b=await launch()
  assert.notEqual(a.id,b.id)
  assert.notEqual(a.pages[0].id,b.pages[0].id);assert.deepEqual(content(a.pages),content(b.pages))
  await page.locator('.pe-board canvas').first().waitFor()
  await page.getByTitle('Exporter',{exact:true}).first().click()
  await button('Copie .verso').click()
  const saveCopy=button('Enregistrer la copie')
  assert.ok(await saveCopy.isDisabled())
  await page.getByRole('checkbox',{name:'Je peux partager le contenu inclus.'}).check()
  const [archive]=await Promise.all([page.waitForEvent('download'),saveCopy.click()])
  const path=out+'/cycle.verso'
  await archive.saveAs(path)
  await page.goto('about:blank')
  await page.goto(url+'/#home')
  await button('Open file').click()
  const [picker]=await Promise.all([page.waitForEvent('filechooser'),button('Choose file').click()])
  await picker.setFiles(path)
  await button('Import a copy').click()
  await page.locator('.pe-board canvas').first().waitFor()
  await exportPNG('restored',1080,1350,'fr')
  assert.deepEqual(await readFile(out+'/restored.png'),await readFile(out+'/posters.png'))
  for(const format of ['articles','books']){
    await select(format,'fr')
    await page.locator('.starter-proof iframe').first().waitFor()
    await shot(format)
    const [r]=await Promise.all([page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/articles')),button('Use starter').click()])
    assert.ok(r.ok(),await r.text())
    await button('Save draft').waitFor()
  }
  for(const format of ['whiteboard','animation-2d','animation-3d','video']){
    await select(format)
    const copy=await launch()
    assert.ok(copy.videoProject&&copy.pages.every(p=>p.timing))
    await page.locator('.pm-root').waitFor()
    console.log(format,copy.pages.length,'editable scenes')
    if(format==='whiteboard'){
      const gain=page.locator('.pm-mixer').getByLabel('Volume',{exact:true})
      for(const attempt of [1,2]){
        await button('Audio settings').click()
        await editAudio(page,'Voiceover')
        await page.locator('.pm-sound[data-slot="voice"][aria-label$=" · Moon · English narration.mp3"]').waitFor()
        await openVideoGroups(page,'Volume & playback')
        assert.equal(Number(await gain.inputValue()),100)
        if(attempt===1){
          await gain.fill('48')
          await saveLocal(page)
          await select('whiteboard')
          const other=await launch()
          assert.notEqual(other.id,copy.id)
          assert.notEqual(other.pages[0].id,copy.pages[0].id);assert.deepEqual(content(other.pages),content(copy.pages))
          await page.locator('.pm-root').waitFor()
        }
      }
    }
  }
  await page.setViewportSize({width:360,height:800})
  await page.emulateMedia({colorScheme:'dark'})
  await select('posters','fr')
  await page.locator('.starter-expanded canvas').waitFor()
  assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
  await shot('narrow')
  assert.deepEqual(errors,[])
} catch(e){
  console.error(errors,await page.locator('body').innerText().then(s=>s.slice(-650)))
  await shot('failure')
  throw e
} finally {await browser.close()}
