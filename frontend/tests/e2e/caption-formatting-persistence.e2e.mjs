// Actual project save/reopen and export of manual emphasis. No external
// destination or provider, automatic-feed caption remains plain.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,readFile} from 'node:fs/promises'
import {unzipSync} from 'fflate'
import {saveLocal} from '../helpers/save-local.mjs'
const root='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS||'test-results/caption-formatting-persistence'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width:1366,height:768},colorScheme:theme,locale:'en-GB',serviceWorkers:'block',acceptDownloads:true,permissions:['clipboard-read','clipboard-write']})
  const errors=[],external=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():(external.push(r.request().url()),r.abort()))
  page.setDefaultTimeout(12000)
  const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
  const title=name=>page.getByTitle(name,{exact:true}).first()
  const api=async route=>(await page.request.get(root+'/api/'+route)).json()
  const shot=n=>page.screenshot({path:out+'/'+theme+'-'+n+'.png',animations:'disabled'})
  await page.goto(root+'/#home')
  await page.locator('.home-primary').click();await page.locator('[data-format=posters]').click()
  const [r]=await Promise.all([page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/projects/')),button('Blank poster').click()])
  const {id}=await r.json()
  await page.locator('.pe-board canvas').first().waitFor()
  await page.locator('.sv-modes [data-stage=publish]').click()
  await page.getByLabel('Preview network',{exact:true}).selectOption('linkedin')
  const fold=page.locator('.sv-inspector summary[aria-label="Caption"]')
  const openCaption=async()=>{await fold.waitFor();if(!await fold.evaluate(e=>e.parentElement.open))await fold.click()}
  await openCaption()
  const caption=page.getByRole('textbox',{name:'Post caption',exact:true})
  const original='Studio notes\nAïcha 🌿 https://example.invalid'
  await caption.fill(original)
  await caption.focus();await caption.evaluate(e=>e.setSelectionRange(0,12))
  await button('Bold',page.locator('.post-copy')).click()
  const rich=page.locator('.post-copy .sp-rich')
  assert.equal(await rich.locator('strong').textContent(),'Studio notes')
  await saveLocal(page)
  const persisted=await api('projects/'+id)
  assert.equal(persisted.pages[0].channelCaptions.en.linkedin,original)
  assert.deepEqual(persisted.pages[0].captionFormatting?.en?.['channel:linkedin'],[{mark:'bold',text:'Studio notes'},{mark:'text',text:'\nAïcha 🌿 https://example.invalid'}])
  await shot('saved-rich')
  // Full document restart, not just a dialog round trip.
  await page.reload();await page.locator('.pe-board canvas,.sv-publish').first().waitFor()
  if(!await page.locator('.sv-publish').isVisible())await page.locator('.sv-modes [data-stage=publish]').click()
  await page.getByLabel('Preview network',{exact:true}).selectOption('linkedin')
  await openCaption()
  assert.equal(await caption.inputValue(),original)
  assert.equal(await rich.locator('strong').textContent(),'Studio notes')
  await button('Copy formatted draft',page.locator('.post-copy')).click()
  await page.getByRole('status').filter({hasText:'Copied. The destination determines supported styles.'}).waitFor()
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),original)
  await shot('reopened-rich')
  await button('Publish or queue').click()
  const planner=page.locator('dialog.ew-planner')
  await planner.locator('.ep-variants .ep-variant textarea').first().waitFor()
  assert.equal(await planner.locator('.ep-variants .ep-variant textarea').first().inputValue(),original)
  assert.equal(await planner.locator('.ep-variants .sp-rich strong').textContent(),'Studio notes')
  assert.deepEqual(await api('deliveries'),[])
  await button('Close planner',planner).click()
  await planner.waitFor({state:'hidden'})
  // Editing a different network must not inherit the LinkedIn emphasis.
  await page.getByLabel('Preview network',{exact:true}).selectOption('facebook')
  await openCaption()
  await caption.fill('Facebook copy')
  await saveLocal(page)
  assert.equal(await rich.count(),0)
  await page.getByLabel('Preview network',{exact:true}).selectOption('linkedin')
  await openCaption()
  assert.equal(await rich.locator('strong').textContent(),'Studio notes')
  // The editable archive contains only validated plain-text emphasis runs.
  await title('Export').click()
  const output=page.locator('dialog.poster-output')
  const portable=button('Save .verso copy',output)
  await portable.click()
  const permission=output.getByRole('checkbox',{name:/permission/})
  if(await permission.isVisible())await permission.check()
  const [file]=await Promise.all([page.waitForEvent('download'),portable.click()])
  assert.equal(await file.failure(),null)
  const bytes=await readFile(await file.path())
  const archive=JSON.parse(Buffer.from(unzipSync(bytes)['project.json']))
  assert.deepEqual(archive.pages[0].captionFormatting.en['channel:linkedin'],persisted.pages[0].captionFormatting.en['channel:linkedin'])
  assert.equal(archive.pages[0].channelCaptions.en.linkedin,original)
  assert.equal(archive.pages[0].channelCaptions.en.facebook,'Facebook copy')
  assert.deepEqual(await api('deliveries'),[])
  assert.deepEqual(errors,[]);assert.deepEqual(external,[])
  console.log(theme,'manual caption formatting survived project save/reload and editable archive; channel isolated; planner received plain plus manual styles; no sends')
  await page.close()
 }
}finally{await browser.close()}
