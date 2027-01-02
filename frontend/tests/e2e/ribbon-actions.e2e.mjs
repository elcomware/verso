// EW-113. Inventory the production editor's accessible commands, then verify
// their effects in an isolated profile. No clipboard, picker or export mocks.
import { openVideoGroups } from '../helpers/video-folds.mjs'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const base='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/ribbon-actions'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const desktop={width:1440,height:900}
const page=await browser.newPage({viewport:desktop,locale:'en-GB'})
page.setDefaultTimeout(12000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const loc=selector=>page.locator(selector)
const bar=loc('.sv-ribbon')
const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true})
const command=name=>button(name,loc('.sv-ribbon,.sv-stage [data-context-rail]'))
const dialog=name=>page.getByRole('dialog',{name,exact:true})
const press=key=>page.keyboard.press(key)
const labels={
  write:['Build from text','New page','Paragraph','Insert block','Bold','Italic','Underline','Strike','Highlight',
    'Uppercase','Lowercase','Page','Continuous','Source','Duplicate','Delete'],
  design:['Text','Text styles','Elements','Media','Draw','Brand','Templates','Shapes','Layouts','Graphics',
    'Creative library','Reuse','Backgrounds','Layers',
    'New page','Copy this page','See all pages','Find a tool','Help & shortcuts'],
  video:['Templates','Media library','Find free images','Browse project media','Import media','Text','Audio','Effects','Brand',
    'Browse sample clips','Animate layers','Mixer','Voiceover','Edit captions','Find a tool','Help & shortcuts'],
  publish:['Image','Export pages','PDF','MP4','Send a copy','Backup','Platform & size','Caption','Schedule post'],
}
// Captions can be shorter than tooltips. Lock down both, including the
// icon-only Text styles and Help controls and the full keyboard hint.
const captions={
  'Text styles':'','Creative library':'Library','Find free images':'Free images','Media library':'Media','Copy this page':'Duplicate',
  'See all pages':'Studio board','Find a tool':'Find tool Ctrl /','Help & shortcuts':'',
  'Browse project media':'Clips','Import footage':'Import clip','Browse sample clips':'Samples',
  'Animate layers':'Animate','Edit captions':'Captions','Continuous':'Flow','Source':'Text only','Platform & size':'Size','Schedule post':'Schedule','Voiceover':'Voice',
}
const report={}
let mode
async function settle() {
  await page.evaluate(async()=>{
    await document.fonts.ready
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  })
}
async function inventory(stage) {
  mode=stage
  await loc('.sv-modes [data-stage="'+stage+'"][aria-current="step"]').waitFor()
  await bar.waitFor()
  await settle()
  assert.deepEqual(await loc('.sv-modes button').allInnerTexts(),['Write','Design','Produce','Publish'])
  assert.equal(await bar.getAttribute('aria-label'),({write:'Writing tools',publish:'Publishing tools'})[stage]??'Project tools')
  assert.equal(await loc('.sv-modes [aria-current=step]').count(),1)
  assert.equal(await loc('.sv-modes [aria-pressed=true]').count(),1)
  const readCommands=scope=>scope.evaluateAll(items=>items.map(b=>({
    name:b.getAttribute('aria-label'),title:b.title,group:b.closest('[role=group]')?.getAttribute('aria-label')||'Ribbon',
    caption:b.innerText.trim(),disabled:b.disabled,
  })))
  const ribbon=await readCommands(bar.locator('.sv-band button,.sv-end button'))
  const context=await readCommands(loc('.sv-stage [data-context-rail] button'))
  const moved={write:['Page','Continuous','Source'],video:['Mixer','Voiceover','Edit captions'],publish:['Platform & size','Caption','Schedule post'],design:[]}[stage]
  assert.deepEqual(ribbon.map(c=>c.name),labels[stage].filter(name=>!moved.includes(name)),stage+' ribbon inventory')
  assert.deepEqual(context.map(c=>c.name),moved,stage+' context rail inventory')
  const commands=[...ribbon,...context]
  report[stage]={commands,actions:[]}
  for(const c of commands) {
    assert.equal(c.name,c.title)
    assert.ok(c.group&&c.name)
    const iconOnly=stage==='video'&&c.name==='Find a tool'
    assert.equal(c.caption.replace(/\s+/g,' '),iconOnly?'':captions[c.name]??c.name,c.name+' desktop caption')
    if(iconOnly)assert.ok(await command(c.name).locator('svg').first().isVisible())
    assert.equal(c.disabled,stage==='write'&&c.name==='Delete',stage+' initial state of '+c.name)
    const b=command(c.name)
    await b.scrollIntoViewIfNeeded()
    assert.ok(await b.evaluate(el=>{
      const box=el.getBoundingClientRect()
      return box.width>=24&&box.height>=24&&el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))
    }),stage+' hit area of '+c.name)
    assert.equal(await command(c.name).count(),1)
  }
  const enabled=bar.locator('.sv-group button:enabled')
  await enabled.first().focus()
  for(const [key,target] of [['ArrowRight',enabled.nth(1)],['End',enabled.last()],['Home',enabled.first()]]){
    await press(key)
    assert.ok(await target.evaluate(el=>el===document.activeElement),stage+' '+key)
  }
  await command('Collapse ribbon').click()
  assert.equal(await bar.locator('.sv-band').isVisible(),false)
  assert.equal(await command('Expand ribbon').getAttribute('aria-expanded'),'false')
  await command('Expand ribbon').click()
  assert.equal(await command('Collapse ribbon').getAttribute('aria-expanded'),'true')
  await page.setViewportSize({width:360,height:800})
  await settle()
  report[stage].controls=['Collapse ribbon','Expand ribbon']
  const strip=bar.locator('.sv-band')
  if(await strip.evaluate(el=>el.scrollWidth>el.clientWidth+1)) {
    assert.ok(await command('Previous tools').isDisabled(),stage+' start of strip')
    await command('Next tools').click()
    await page.waitForFunction(()=>document.querySelector('.sv-band').scrollLeft>1)
    await command('Previous tools').click()
    await page.waitForFunction(()=>document.querySelector('.sv-band').scrollLeft<=1)
    report[stage].controls.push('Next tools','Previous tools')
  }
  if(stage==='design'||stage==='video') {
    const menu=dialog(stage==='design'?'More tools':'Clip tools')
    const visible=await bar.locator('button:visible').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')))
    if(stage==='design'){
      assert.deepEqual(await strip.locator('button:visible').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label'))),
        ['Text','Shapes','Elements','Layouts','Media','Draw','Layers','Open inspector','More'])
      await command('Shapes').click()
      await gallery('shapes').waitFor()
      await button('Rectangle',gallery('shapes')).waitFor()
      await dismiss(gallery('shapes'))
    }
    await command('More').click()
    await menu.waitFor()
    const actions=await menu.locator(':scope > div > button:visible').allInnerTexts()
    assert.deepEqual(actions,stage==='design'?
      ['Text styles','Graphics','Reuse','Backgrounds','Templates','Creative library','Brand','Rulers','Grid','Help & shortcuts']:
      ['Project uploads','Upload audio','New scene','Templates','Animate layers','Voiceover','Sample clips','Adjust colour','Edit captions','Help & shortcuts'])
    assert.deepEqual(actions.filter(name=>visible.includes(name)),[],'No duplicated compact command')
    report[stage].overflow=actions
    if(stage==='design'){
      assert.ok(!await command('Creative library').isVisible())
      await button('Creative library',menu).click()
      await dialog('Creative library').waitFor()
      await dismiss(dialog('Creative library'))
    }else await dismiss(menu)
  }
  await page.setViewportSize(desktop)
  await settle()
}
async function click(name) {
  const c=command(name)
  assert.ok(await c.isEnabled(),mode+' '+name+' disabled')
  await c.click()
  report[mode].actions.push(name)
}
async function dismiss(panel) {
  await press('Escape')
  await panel.waitFor({state:'hidden'})
}
async function opens(label,name) {
  await click(label)
  await dialog(name).waitFor()
  await dismiss(dialog(name))
}
async function find(name) {
  await press('Control+/')
  const finder=dialog('Find a tool')
  const search=finder.getByRole('searchbox')
  await search.fill(name)
  assert.equal(await finder.locator('.ss-commands button').first().getAttribute('aria-label'),name)
  await search.press('Enter')
  await finder.waitFor({state:'hidden'})
  report[mode].palette.push(name)
}
const gallery=kind=>loc('.sv-gallery[role=dialog][data-kind='+kind+']')
async function galleries(){
  const layers=loc('.pe-tree .pe-layer')
  await layers.first().waitFor()
  const initial=await layers.count()
  assert.ok(await command('Text styles').evaluate(b=>b.matches('.sv-text-styles')))
  for(const [name,kind,item] of [['Text styles','text','Headline'],['Shapes','shapes','Rectangle'],
      ['Elements','elements'],['Layouts','layouts','Two columns'],['Graphics','graphics','Process steps'],['Reuse','reuse']]){
    const trigger=command(name)
    assert.equal(await trigger.getAttribute('aria-haspopup'),'dialog')
    assert.equal(await trigger.getAttribute('aria-expanded'),'false')
    await click(name)
    const menu=gallery(kind)
    await menu.waitFor()
    assert.equal(await trigger.getAttribute('aria-expanded'),'true')
    assert.equal(await menu.getAttribute('aria-label'),name)
    assert.equal(await loc('.sv-gallery:visible').count(),1)
    assert.notEqual(await menu.getAttribute('aria-modal'),'true')
    assert.ok(await menu.evaluate(el=>{
      const r=el.getBoundingClientRect()
      return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1
    }),name+' gallery fits the viewport')
    if(kind==='elements'){
      await menu.getByRole('searchbox',{name:'Search elements'}).waitFor()
      assert.ok(await menu.locator('.ve-grid button').count()>0)
    }else if(kind==='reuse'){
      await menu.locator('.ve-used-card').first().waitFor()
      const saved=button('My elements',menu)
      const used=button('Used in this design',menu)
      assert.equal(await used.getAttribute('aria-pressed'),'true')
      await saved.click()
      assert.equal(await saved.getAttribute('aria-pressed'),'true')
      await menu.getByRole('status').filter({hasText:'bookmark'}).waitFor()
      await used.click()
      await menu.locator('.ve-used-card').first().waitFor()
    }else await button(item,menu).waitFor()
    if(kind==='shapes'){
      await button(item,menu).click()
      await menu.waitFor({state:'hidden'})
      assert.equal(await layers.count(),initial+1)
      await button('Undo').click()
    }else {
      await dismiss(menu)
      assert.ok(await trigger.evaluate(b=>b===document.activeElement))
    }
    assert.equal(await trigger.getAttribute('aria-expanded'),'false')
    assert.equal(await layers.count(),initial,name+' preview should not modify the design')
  }
  // Another ribbon command replaces the open gallery without a detour.
  await command('Layouts').click()
  await gallery('layouts').waitFor()
  await command('Media').click()
  await gallery('media').waitFor()
  await gallery('layouts').waitFor({state:'hidden'})
  await dismiss(gallery('media'))
}
async function tools() {
  for(const [name,title] of [['Find free images','Find free images'],['Media library','Choose an image']]){
    if(mode==='video')await opens(name,title)
    else {
      await click('Media')
      const media=gallery('media')
      await media.waitFor()
      await button('Upload image',media).waitFor()
      await button(name,media).click()
      await media.waitFor({state:'hidden'})
      await dialog(title).waitFor()
      await dismiss(dialog(title))
    }
  }
  await opens('Brand','Brand settings')
  await opens('Help & shortcuts','Help & shortcuts')
  await click('Find a tool')
  const finder=dialog('Find a tool')
  const search=finder.getByRole('searchbox')
  report[mode].palette=[]
  const entries=await finder.locator('.ss-commands button').allInnerTexts()
  assert.equal(new Set(entries).size,entries.length,'Duplicate command in tool search')
  report[mode].finderInventory=entries
  const paletteOnly=mode==='video'?['Split','Edit video','Doodle','2D animation','3D studio','New scene','Animated lesson','Photo movie','2D character',
    'Animate layers','Voiceover','Captions','Import video','Upload audio','Project uploads','Safe area','Change platform and size']:
    ['New page','Copy this page','See all pages','Find free images','Media library','Used in this design','My elements',
      'Change platform and size','Safe area','Rulers','Grid','Fit canvas','Focus canvas','Inspector']
  // Search retains its category order independently of the desktop toolbar.
  const commands=mode==='design'?
    ['Templates','Text','Text styles','Shapes','Elements','Layouts','Graphics','Creative library','Reuse',
      'Media','Backgrounds','Draw','Brand','Layers']:
    labels.video.slice(0,labels.video.indexOf('Browse sample clips'))
  assert.deepEqual(entries,[...commands,...paletteOnly,'Help & shortcuts'])
  await search.fill('unknown operation')
  assert.equal(await finder.getByRole('status').innerText(),'No matching tools')
  await search.fill('safe area')
  const safe=loc(mode==='video'?'.pm-screen > div > canvas + div':'.pe-board .safe-guide')
  const before=await safe.isVisible()
  await search.press('Enter')
  await finder.waitFor({state:'hidden'})
  await safe.waitFor({state:before?'hidden':'visible'})
  report[mode].palette.push('Safe area')
  await find('Change platform and size')
  await dialog('Platform and size').waitFor()
  await dismiss(dialog('Platform and size'))
  if(mode==='video'){
    // Exercise cancellation via the same live input as the Import shortcut.
    const pending=page.waitForEvent('filechooser')
    await find('Import video')
    const picker=await pending
    const count=await loc('.pm-clip').count()
    await picker.setFiles([])
    await settle()
    assert.equal(await loc('.pm-clip').count(),count)
    for (const [name, panel] of [['Doodle','Motion settings'],['2D animation','Motion settings'],
      ['3D studio','Stage settings'],['Edit video','Video settings']]) {
      await find(name)
      await loc('.pm-tabs').getByRole('button',{name:panel,exact:true}).waitFor()
      assert.equal(await button(name==='Edit video'?'Edit':name).getAttribute('aria-pressed'),'true')
    }
    for (const name of ['Animated lesson','Photo movie','Project uploads']) {
      await find(name)
      await dialog(name).waitFor()
      await dismiss(dialog(name))
    }
    const audio=page.waitForEvent('filechooser')
    await find('Upload audio')
    assert.match(await (await audio).element().getAttribute('accept'),/audio/)
    await find('2D character')
    const cast=dialog('2D character')
    if (await cast.isVisible()) await dismiss(cast)
    else {
      assert.equal(await button('2D animation').getAttribute('aria-pressed'),'true')
      await press('Control+z')
      await find('Edit video')
    }
    await find('Captions')
    await dialog('Timed captions').waitFor()
    await dismiss(dialog('Timed captions'))
    await find('New scene')
    await loc('.pm-clip').nth(count).waitFor()
    await button('Write a title').waitFor()
    await press('Control+z')
    await loc('.pm-clip').nth(count).waitFor({state:'detached'})
    assert.equal(await loc('.pm-clip').count(),count)
    return
  }
  for(const [name,title] of [['Find free images','Find free images'],['Media library','Choose an image']]){
    await find(name)
    await dialog(title).waitFor()
    await dismiss(dialog(title))
  }
  for(const name of ['Used in this design','My elements']){
    await find(name)
    const menu=gallery('reuse')
    await menu.waitFor()
    assert.equal(await button(name,menu).getAttribute('aria-pressed'),'true')
    await dismiss(menu)
  }
  const view=button('Canvas view')
  const menu=loc('.ss-view-menu')
  const zoom=loc('select[aria-label="Canvas zoom"]:visible')
  await view.click()
  await menu.getByTitle('Zoom out',{exact:true}).click()
  await dismiss(menu)
  assert.equal(await zoom.inputValue(),'custom')
  await find('Fit canvas')
  assert.equal(await zoom.inputValue(),'fit')
  await find('Focus canvas')
  await loc('.pe-focus').waitFor()
  await view.click()
  await menu.getByTitle('Focus canvas',{exact:true}).click()
  if (await menu.isVisible()) await dismiss(menu)
  await bar.waitFor()
  await button('Toggle inspector').click()
  await loc('.pe-inspect').waitFor({state:'hidden'})
  await find('Inspector')
  await loc('.pe-inspect').waitFor()
  for(const [name,target] of [['Rulers','.sv-rulers'],['Grid','.sv-grid']]){
    // Carousel projects start with rulers enabled. Check both transitions
    // without assuming that every overlay starts hidden.
    const visible=await loc(target).isVisible()
    await find(name)
    await loc(target).waitFor({state:visible?'hidden':'visible'})
    await view.click()
    await menu.getByTitle(name,{exact:true}).click()
    await loc(target).waitFor({state:visible?'visible':'hidden'})
    await dismiss(menu)
  }
}
const edit=async stage=>{
  await loc('.sv-modes [data-stage="'+stage+'"]').click()
  await inventory(stage)
}
try {
  await page.goto(base+'/#create')
  await button('Blank post').click()
  await inventory('write')
  const title=page.getByRole('textbox',{name:'Headline',exact:true})
  const body=page.getByRole('textbox',{name:'Supporting text',exact:true})
  await title.fill('Studio notes')
  await body.fill('Field journal')
  await body.press('Control+a')
  await body.press('Control+c')
  await body.fill('replace this')
  await body.press('Control+a')
  await body.press('Control+v')
  await page.waitForFunction(()=>document.querySelector('.sv-paper [data-field=body] [role=textbox]')?.innerText==='Field journal')
  assert.ok(await command('Delete').isDisabled(),'The only page must survive')
  for(const name of ['Bold','Italic','Underline','Strike','Highlight']) {
    await body.press('Control+a')
    const before=await command(name).getAttribute('aria-pressed')
    await click(name)
    assert.notEqual(await command(name).getAttribute('aria-pressed'),before,name)
  }
  const styling=await body.locator('span').first().evaluate(el=>({
    weight:el.style.fontWeight,italic:el.style.fontStyle,decoration:el.style.textDecorationLine,fill:el.style.backgroundColor,
  }))
  assert.equal(styling.weight,'700')
  assert.equal(styling.italic,'italic')
  assert.match(styling.decoration,/underline/)
  assert.match(styling.decoration,/line-through/)
  assert.equal(styling.fill,'rgb(247, 221, 142)')
  for(const [name,expected] of [['Uppercase','FIELD JOURNAL'],['Lowercase','field journal']]) {
    await body.press('Control+a')
    await click(name)
    assert.equal(await body.innerText(),expected)
  }
  await click('Source')
  await loc('.sv-paper textarea').first().waitFor()
  for(const name of labels.write.slice(4,11))assert.ok(await command(name).isDisabled(),name+' in Source')
  await click('Page')
  await body.waitFor()
  await click('Insert block')
  await page.getByRole('option',{name:'Table',exact:true}).waitFor()
  await press('Escape')
  await click('Paragraph')
  await page.getByRole('textbox',{name:'Paragraph',exact:true}).fill('Third line')
  await click('Duplicate')
  await click('Continuous')
  assert.deepEqual(await loc('.sv-paper [data-field=title] [role=textbox]').allInnerTexts(),['Studio notes','Studio notes'])
  await click('Delete')
  await button('Delete page',dialog('Delete page 2?')).click()
  assert.equal(await loc('.sv-paper').count(),1)
  await click('New page')
  assert.equal(await loc('.sv-paper').count(),2)
  await click('Build from text')
  assert.equal(await dialog('Build from text').getByLabel('Cover title',{exact:true}).inputValue(),'Studio notes')
  await dismiss(dialog('Build from text'))

  // A fresh multi-page template exercises the layer clipboard and all four
  // workspace types without requiring network media or a publishing account.
  await page.goto(base+'/#create')
  await loc('.cg-card').filter({hasText:'Violet Grid'}).click()
  assert.equal(await loc('.cg-slides button').count(),5)
  await button('Open a copy',loc('.cg-selected')).click()
  await inventory('design')
  await tools()
  await opens('Templates','Page templates')
  await click('Creative library')
  const library=dialog('Creative library')
  await library.waitFor()
  assert.deepEqual(await library.getByRole('group',{name:'Library sections'}).getByRole('button').allInnerTexts(),
    ['Components','Elements','Patterns','Photos'])
  await dismiss(library)
  await click('Backgrounds')
  const backgrounds=page.getByRole('region',{name:'Backgrounds',exact:true})
  await backgrounds.waitFor()
  await click('Draw')
  await loc('.canvas-brushes').first().waitFor()
  await backgrounds.waitFor({state:'hidden'})
  await click('Draw')
  await loc('.canvas-brushes').first().waitFor({state:'hidden'})
  assert.equal(await command('More').count(),0)
  await galleries()
  await click('Layers')
  await loc('.pe-tree').waitFor({state:'hidden'})
  await click('Layers')
  await loc('.pe-tree').waitFor()
  const layers=loc('.pe-tree .pe-layer')
  const paste=page.getByTitle('Paste layers',{exact:true})
  assert.ok(await paste.isDisabled())
  const count=await layers.count()
  await click('Text')
  assert.equal(await layers.count(),count+1)
  await page.getByTitle('Copy layer',{exact:true}).click()
  assert.ok(await paste.isEnabled())
  await click('New page')
  const blank=await layers.count()
  await paste.click()
  assert.equal(await layers.count(),blank+1)
  await click('Copy this page')
  await click('See all pages')
  assert.equal(await dialog('Studio board').locator('[data-board-page]').count(),7)
  await dismiss(dialog('Studio board'))
  await page.setViewportSize({width:960,height:768})
  await settle()
  const compactInspector=command('Open inspector')
  await compactInspector.waitFor()
  assert.equal(await compactInspector.getAttribute('title'),'Open inspector')
  report.design.compactCommand='Open inspector'
  await click('Open inspector')
  await loc('.pe-inspect').waitFor()
  await press('Escape')
  await page.setViewportSize(desktop)

  await edit('video')
  await click('Mixer')
  await button('Close mixer',loc('.vm-mixer')).click()
  await tools()
  await opens('Templates','Scene templates')
  assert.equal(await command('More').count(),0)
  await click('Animate layers')
  await button('Layer animation').waitFor()
  await click('Voiceover')
  await button('Import audio for voiceover').waitFor()
  await opens('Edit captions','Timed captions')
  await click('Browse project media')
  await loc('.pm-library-open').waitFor()
  await button('Close project media').click()
  for(const [name,tab] of [['Text','Text'],['Effects','Motion'],['Audio','Audio']]){
    await click(name)
    assert.equal(await button(tab+' settings',loc('.pm-tabs')).getAttribute('aria-pressed'),'true')
  }
  await click('Browse sample clips')
  await loc('.pm-samples video').first().waitFor()
  await button('Add Orbit clip').click()
  await button('Video settings').click()
  await openVideoGroups(page, 'Clip timing')
  await page.getByLabel('Trim start',{exact:true}).waitFor()
  const clips=loc('.pm-clip')
  const n=await clips.count()
  const chooser=page.waitForEvent('filechooser')
  await click('Import media')
  const imports=dialog('Import media')
  assert.deepEqual(await imports.locator('.pm-import-menu button').allInnerTexts(),['Import clip','Upload audio','Project uploads'])
  await button('Import clip',imports).click()
  const picker=await chooser
  assert.match(await picker.element().getAttribute('accept'),/video/)
  const {default:encoded}=await import('../../src/features/video/samples/crossing.ts')
  await picker.setFiles({name:'crossing.mp4',mimeType:'video/mp4',buffer:Buffer.from(encoded,'base64')})
  await clips.nth(n).waitFor()
  const playhead=page.getByRole('slider',{name:'Timeline playhead'})
  await playhead.press('End')
  await find('Split')
  await page.getByText('Move the playhead at least one second inside the clip.',{exact:true}).first().waitFor()
  assert.equal(await clips.count(),n+1)
  await playhead.press('PageDown')
  await button('Split clip',loc('.pm-controls')).click()
  assert.equal(await clips.count(),n+2)

  await loc('.sv-modes [data-stage="publish"]').click()
  const format=page.getByLabel('Post format',{exact:true})
  assert.equal(await format.inputValue(),'movie')
  // Planner works with a still image. The video is a manual handoff.
  await format.selectOption('page')
  await inventory('publish')
  await opens('Platform & size','Platform and size')
  await click('Export pages')
  const pages=dialog('Export carousel')
  await pages.getByLabel('Output').selectOption('zip')
  await button('Export ZIP',pages).waitFor()
  await dismiss(pages)
  await click('Send a copy')
  const copyDialog=dialog('Send a project copy')
  await copyDialog.waitFor()
  assert.ok(await button('Save .verso copy',copyDialog).isDisabled())
  assert.equal(await copyDialog.getByRole('checkbox').isChecked(),false)
  await dismiss(copyDialog)
  for(const [name,expected] of [['Image','PNG'],['PDF','PDF document'],
    ['MP4','MP4 · H.264'],['Backup','Portable backup']]) {
    await click(name)
    const exportPanel=dialog('Export design')
    await exportPanel.waitFor()
    const selected=exportPanel.locator('.types .chosen[aria-pressed=true]')
    assert.equal(await selected.evaluate(el=>el.firstChild.textContent.trim()),expected)
    await dismiss(exportPanel)
  }
  await click('Caption')
  const caption=loc('textarea[aria-label="Post caption"]')
  await settle()
  assert.ok(await caption.evaluate(el=>document.activeElement===el))
  await caption.fill('An edit from two clips')
  await click('Schedule post')
  await loc('dialog.ew-planner').waitFor()
  await dismiss(loc('dialog.ew-planner'))
  assert.equal(await caption.inputValue(),'An edit from two clips')
  for(const [stage,expected] of Object.entries(labels)){
    assert.deepEqual(expected.filter(name=>!report[stage].actions.includes(name)),[],stage+' untested')
    const tested=[...report[stage].actions,...(report[stage].palette||[])]
    assert.deepEqual((report[stage].finderInventory||[]).filter(name=>!tested.includes(name)),[],stage+' search-only command untested')
    console.log(stage,expected.length,'desktop commands,',report[stage].controls.length,'ribbon controls,',
      report[stage].palette?.length||0,'search dispatches verified')
  }
  assert.ok(report.design.actions.includes('Open inspector'))
  assert.deepEqual(errors,[])
  console.log('Compact inspector, disabled commands, clipboard, clip import and split, and export format selection passed.')
} catch(e) {
  console.log(mode,report[mode]?.actions,errors)
  await page.screenshot({path:out+'/failure.png',animations:'disabled'})
  throw e
} finally {
  await writeFile(out+'/inventory.json',JSON.stringify(report,null,2)+'\n')
  await browser.close()
}
