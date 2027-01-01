import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {blankPage,createProject} from '../../src/features/projects/model.ts'
import {saveLocal} from '../helpers/save-local.mjs'
const root='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 for(const scene of [false,true])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,serviceWorkers:'block',locale:'en-GB'})
  page.setDefaultTimeout(14000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
  try {
  const project={...createProject(),name:scene?'Grouped scenes':'Grouped design',contentType:scene?'video':'poster',videoProject:scene,format:scene?'landscape':'portrait',
    pages:['First','Second','Third','Fourth'].map((title,n)=>{const g=blankPage();return {...g,duration:3+n,en:{...g.en,title},fr:{...g.fr,title}}})}
  const ids=project.pages.map(g=>g.id)
  const api=root+'/api/projects/'+project.id
  const seeded=await page.request.put(api,{data:project})
  assert.ok(seeded.ok(),await seeded.text())
  await page.goto(root+(scene?'/#motion':'/#canvas'))
  await page.reload()
  if(!scene) await page.getByRole('button',{name:'Pages in structure',exact:true}).click()
  const outline=page.locator('.ss-pages').first()
  const row=id=>outline.locator('[data-outline-page="'+id+'"]')
  const active=()=>outline.locator('[data-outline-page][aria-pressed=true]').getAttribute('data-outline-page')
  const dialog=page.getByRole('dialog',{name:scene?'Scene groups':'Page groups',exact:true})
  const btn=(name,scope=dialog)=>scope.getByRole('button',{name,exact:true})
  const groupName=scene?'Scene groups':'Page groups'
  const unit=scene?'scene':'page'
  const open=()=>btn(groupName,outline).click()
  const read=async()=> (await (await page.request.get(api)).json()).pages
  const saved=async()=>{
    await saveLocal(page)
    return read()
  }
  const create=async name=>{
    await open()
    await dialog.getByLabel('New group name',{exact:true}).fill(name)
    await btn('Create group').click()
    await dialog.waitFor({state:'hidden'})
    return saved()
  }
  const select=async(id)=>{await row(id).click();assert.equal(await active(),id)}
  await row(ids[0]).waitFor()
  await select(ids[0])
  let pages=await create('Opening')
  const opening=pages[0].outlineGroups[0].id
  await select(ids[1]);await open()
  await dialog.getByLabel('Destination group',{exact:true}).selectOption(opening)
  await btn('Move active '+unit).click()
  pages=await saved()
  assert.deepEqual(pages.map(g=>g.id),ids)
  assert.equal(pages[1].outlineGroups[0].id,opening)
  pages=await create('Details')
  const child=pages[1].outlineGroups[1].id
  assert.deepEqual(pages[1].outlineGroups.map(g=>g.id),[opening,child])
  await open()
  await dialog.getByLabel('Group name',{exact:true}).fill('Inner details')
  await btn('Rename group').click();pages=await saved()
  assert.equal(pages[1].outlineGroups[1].name,'Inner details')
  const openingHead=outline.getByRole('button',{name:'Collapse Opening',exact:true})
  const innerHead=outline.getByRole('button',{name:'Collapse Inner details',exact:true})
  const inset=await Promise.all([openingHead,innerHead].map(el=>el.evaluate(e=>parseFloat(getComputedStyle(e).paddingInlineStart))))
  assert.ok(inset[1]>inset[0],'Nested group indentation reflects its real depth')
  await page.screenshot({path:out+'/'+(scene?'scene':'page')+'-nested-'+theme+'.png',animations:'disabled'})
  await btn('Collapse Opening',outline).click()
  assert.equal(await row(ids[0]).count(),0)
  assert.equal(await row(ids[1]).count(),0)
  await btn(scene?'Search scenes':'Search pages',outline).click()
  await outline.getByRole('searchbox').fill('Inner details')
  await row(ids[1]).waitFor()
  assert.equal(await row(ids[0]).count(),0)
  await btn('Close search',outline).click()
  await btn('Expand Opening',outline).click()
  await select(ids[2]);pages=await create('Next section')
  const ruler=page.getByRole('slider',{name:'Timeline playhead',exact:true})
  let priorFrame=0,frameShift=0
  if(scene){
    await ruler.press('PageUp')
    priorFrame=Number(await ruler.getAttribute('aria-valuenow'))
    frameShift=7*Number(await ruler.getAttribute('aria-valuemax'))/18
    assert.ok(priorFrame>frameShift,'Playhead is inside the third scene, not at its start')
  }
  await open();await btn('Move group up').click();pages=await saved()
  assert.deepEqual(pages.map(g=>g.id),[ids[2],ids[0],ids[1],ids[3]])
  assert.equal(await active(),ids[2])
  if(scene){
    assert.equal(await page.locator('.pm-clip[aria-pressed=true]').count(),1)
    assert.equal(Number(await ruler.getAttribute('aria-valuenow')),priorFrame-frameShift)
  }
  await page.getByTitle('Undo',{exact:true}).first().click();pages=await saved()
  assert.deepEqual(pages.map(g=>g.id),ids)
  assert.equal(await active(),ids[2])
  if(scene)assert.equal(Number(await ruler.getAttribute('aria-valuenow')),priorFrame)
  await select(ids[1]);await open()
  await dialog.getByLabel('Group',{exact:true}).selectOption(opening)
  await btn('Ungroup (keep all '+unit+'s)').click();pages=await saved()
  assert.equal(pages[0].outlineGroups,undefined)
  assert.deepEqual(pages[1].outlineGroups.map(g=>g.id),[child])
  assert.deepEqual(pages.map(g=>g.id),ids)
  await page.reload()
  if(!scene)await page.getByRole('button',{name:'Pages in structure',exact:true}).click()
  await row(ids[1]).waitFor()
  await btn('Collapse Inner details',outline).waitFor()
  for(const heading of await outline.locator('.ss-page-group-heading').all()){
    const box=await heading.boundingBox()
    assert.ok(box&&box.height<=44,'Group headers must be compact rows, not thumbnail cards')
  }
  assert.deepEqual((await read()).map(g=>g.id),ids)
  assert.deepEqual(errors,[])
  await page.screenshot({path:out+'/'+(scene?'scene':'page')+'-groups-'+theme+'.png',animations:'disabled'})
  } catch (error) {
    await page.screenshot({path:out+'/'+(scene?'scene':'page')+'-groups-'+theme+'-failure.png'}).catch(()=>{})
    console.log(await page.locator('.ss-pages,dialog[open]').allTextContents().catch(()=>[]))
    throw error
  } finally { await page.close() }
 }
}finally{await browser.close()}
