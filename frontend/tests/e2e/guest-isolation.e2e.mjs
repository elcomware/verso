// EDU-006. Local profiles share a device but retain separate workspaces.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import {mkdir} from 'node:fs/promises'
import { button, snapshot } from '../fixtures/account-client.mjs'
import { saveLocal } from '../helpers/save-local.mjs'

const root = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const browser = await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page = await browser.newPage({colorScheme:process.env.TEST_THEME || 'light',locale:'en-GB',viewport:{width:1366,height:768},serviceWorkers:'block'})
const out=process.env.STUDIO_RESULTS||'test-results/guest-isolation'
await mkdir(out,{recursive:true})
const errors = []
page.on('pageerror', e=>errors.push(e.message))
page.setDefaultTimeout(10000)
await page.route('**/*', r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
const click = name => button(page,name).click()
const home = () => page.locator('.sh-home').waitFor()
async function welcome() {
  await page.goto(root+'/#welcome')
  await page.locator('.wel-card').waitFor()
}
async function search(title,found){
  await click('Search Verso Ctrl K')
  const input=page.locator('.ft input');await input.fill(title)
  if(found)await page.locator('.ft').getByRole('button',{name:title,exact:true}).first().waitFor()
  else {await page.locator('.ft-list').waitFor();const names=await page.locator('.ft-run').evaluateAll(rows=>rows.map(r=>r.getAttribute('aria-label')));assert.ok(!names.includes(title),'Other-profile project must not appear in discovery: '+JSON.stringify(names));console.log('Search does not expose',title,names.length,'unrelated choices')}
  await input.press('Escape')
}
async function name(label) {
  await page.getByLabel('Display name',{exact:true}).fill(label)
  await click('Save and continue')
  await home()
}
async function poster(label) {
  await page.locator('.home-primary').click()
  await page.locator('[data-format=posters]').click()
  await button(page.locator('.new-title'),'Blank poster').click()
  await page.locator('.pe-board').waitFor()
  await page.getByTitle('Project options').click()
  await page.getByLabel('Project name',{exact:true}).fill(label)
  await click('Rename')
  await page.getByTitle('Text',{exact:true}).first().click()
  await page.keyboard.press('Control+a');await page.keyboard.insertText(label);await page.keyboard.press('Control+Enter')
  await page.locator('.pe-board .direct-copy').waitFor({state:'detached'})
  await saveLocal(page)
  await page.goto(root+'/#home')
  await home()
  const rows = await snapshot(page,'projects')
  assert.equal(rows.length,1)
  assert.equal(rows[0].name,label)
  assert.ok((await snapshot(page,'projects/'+rows[0].id)).pages[0].layers.some(l=>l.en===label),'Actual authored visible title saved')
  return rows[0].id
}
try {
  await welcome()
  await click('Create local profile')
  await name('Amé')
  await welcome()
  await click('Switch profile')
  await click('Create another profile')
  await name('Jules')
  const privateID = await poster('Private hours')
  console.log('EDU-006 Jules saved a private poster', privateID)
  await welcome()
  await button(page,'Continue with local profile · Jules').waitFor()
  assert.equal(await page.locator('.wel-guest').count(),1,'Shared-device guest entry is missing once profiles exist')
  await page.locator('.wel-guest').click()
  await home()
  assert.deepEqual(await snapshot(page,'projects'),[])
  assert.equal(await page.getByText('Private hours').count(),0)
  await search('Private hours',false)
  const gardenID = await poster('Garden hours')
  console.log('EDU-006 Guest created Garden hours',gardenID)
  await click('Account menu')
  await click('Back to start')
  await click('Return to workspace')
  assert.equal((await snapshot(page,'projects'))[0].id,gardenID)
  await click('Account menu');await click('Back to start')
  const retain=page.getByRole('dialog',{name:'Keep your projects'})
  await button(retain,'Save to a profile').click()
  const project=retain.getByLabel('Guest poster',{exact:true}),target=retain.getByLabel('Destination profile',{exact:true})
  await project.selectOption(gardenID);await target.selectOption({label:'Amé'})
  await retain.getByText(/Copy Garden hours to Amé/).waitFor()
  await page.screenshot({path:out+'/guest-transfer.png'})
  await page.setViewportSize({width:390,height:844})
  await button(retain,'Copy poster').scrollIntoViewIfNeeded()
  const fit=await retain.evaluate(e=>({w:e.clientWidth,scroll:e.scrollWidth}))
  assert.ok(fit.scroll<=fit.w+1,'No horizontal guest transfer overflow: '+JSON.stringify(fit))
  assert.ok(await button(retain,'Copy poster').isVisible()&&await button(retain,'Return to workspace').isVisible())
  await page.screenshot({path:out+'/guest-transfer-phone.png'})
  await page.setViewportSize({width:1366,height:768})
  await button(retain,'Copy poster').click()
  await retain.getByText('Copied to Amé. Original kept.').waitFor()
  const before=await snapshot(page,'projects')
  assert.equal(before.length,1);assert.equal(before[0].id,gardenID)
  // Same scoped command with the same immutable destination ID cannot insert
  // a duplicate or overwrite a previous copy.
  const billing=await page.request.get(root+'/api/billing')
  const response=await page.request.post(root+'/api/account/local-spaces/copy-poster',{headers:{'x-studio-workspace':billing.headers()['x-studio-workspace']},data:{project:gardenID,revision:String(before[0].revision),target:'personal'}})
  assert.equal(response.status(),409)
  await Promise.all([page.waitForEvent('load'),button(retain,'Open destination profile').click()]);await home()
  const ame=await snapshot(page,'projects')
  assert.equal(ame.length,1);assert.equal(ame[0].id,gardenID)
  const copied=await snapshot(page,'projects/'+gardenID);assert.ok(copied.pages[0].layers.some(l=>l.en==='Garden hours'))
  await search('Garden hours',true);await search('Private hours',false)
  await welcome();await click('Switch profile')
  await Promise.all([page.waitForEvent('load'),page.getByRole('button',{name:/Jules/}).click()]);await home()
  assert.equal((await snapshot(page,'projects')).length,1)
  assert.equal((await snapshot(page,'projects'))[0].id,privateID)
  await search('Garden hours',false);await search('Private hours',true)
  await welcome();await Promise.all([page.waitForEvent('load'),page.locator('.wel-guest').click()]);await home()
  const guest=await snapshot(page,'projects')
  assert.equal(guest.length,1);assert.equal(guest[0].id,gardenID)
  await search('Private hours',false)
  assert.deepEqual(errors,[])
  console.log('EDU-006 isolated guest, cancel, exact single copy, named profile search and original preservation passed')
} finally {
  await browser.close()
}
