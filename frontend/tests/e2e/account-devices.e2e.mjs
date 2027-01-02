// SYS-006. Three isolated installations competing for a two-slot sandbox.
import assert from 'node:assert/strict'
import { rm,mkdir,writeFile } from 'node:fs/promises'
import {join} from 'node:path'
import { chromium } from 'playwright'
import { build, children, home, launch, stopServers } from '../fixtures/account-lab.mjs'
import { button, plan, signIn, snapshot } from '../fixtures/account-client.mjs'
import { googleLogin } from '../fixtures/google-fixture.mjs'

const out=process.env.STUDIO_RESULTS
if(out)await mkdir(out,{recursive:true})
const browser = await chromium.launch({executablePath: process.env.STUDIO_BROWSER || undefined})
const account = 'creator@example.test'
const errors = []
try {
  const accounts = build('accounts', './internal/adapters/accounthost')
  const studio = build('studio', '-tags', 'server', '.')
  for (const theme of ['light','dark']) {
    const shot=async(page,name)=>{if(out)await page.screenshot({path:join(out,theme+'-'+name+'.png'),animations:'disabled'})}
    const service = await launch(accounts,theme + '-lab',undefined,'','',2)
    const open = async name => {
      const origin = await launch(studio,theme + '-' + name,service)
      const page = await browser.newPage({viewport:{width:1366,height:768},colorScheme:theme,locale:'en-GB',serviceWorkers:'block'})
      page.setDefaultTimeout(15000)
      page.on('pageerror', e => errors.push(e.message))
      await page.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort())
      await page.goto(origin + '/#settings')
      await plan(page)
      return page
    }
    const west = await open('west')
    const east = await open('east')
    const third = await open('replacement')
    const alias = await signIn(west,account)
    assert.equal(await signIn(east,account),alias)
    await googleLogin(third,account,true)
    await third.locator('.billing').getByText(/device limit \(2\)/).waitFor()
    await shot(third,'replacement-denied')
    const roster = async () => {
      const values = await Promise.all([west,east,third].map(page=>snapshot(page,'billing')))
      return values.map(v=>v.signedIn ? v.devicesUsed : 0)
    }
    const before = [2,2,0]
    assert.deepEqual(await roster(),before)
    await west.reload()
    await button(west.locator('.ws-profile'),'Manage devices').click()
    const menu = west.locator('.device-sessions')
    await menu.getByText(/Active sessions 2 \/ 2/).waitFor()
    await shot(west,'before-roster')
    const eastAction = button(menu.locator('.po-row'),'Sign out')
    assert.equal(await eastAction.count(),1)
    await eastAction.click()
    await button(menu,'Cancel').click()
    assert.deepEqual(await roster(),before)
    await shot(west,'cancelled-removal')
    await eastAction.click()
    await west.route('**/api/account/logout-device', r=>r.fulfill({status:503,json:{ok:false}}),{times:1})
    await button(menu,'Confirm sign-out').click()
    await menu.getByRole('alert').waitFor()
    await shot(west,'failed-removal')
    assert.deepEqual(await roster(),before)
    console.log(theme,'SYS-006 West + East 2/2. Replacement denied, cancel and failed revocation leave both active, alert visible.')
    await button(menu,'Cancel').click()
    await eastAction.click()
    await button(menu,'Confirm sign-out').click()
    await menu.getByText(/Active sessions 1 \/ 2/).waitFor()
    assert.deepEqual(await roster(),[1,0,0])
    await shot(west,'one-slot-free')
    assert.equal(await signIn(third,account),alias)
    assert.deepEqual(await roster(),[2,0,2])
    await shot(third,'replacement-active')
    if(out)await writeFile(join(out,theme+'-roster.json'),JSON.stringify({theme,before,afterCancel:before,failed:before,revoked:[1,0,0],final:await roster(),aliases:['West','East','Replacement']},null,2))
    console.log(theme,'SYS-006 East revoked, West 1/2. Replacement retry successful, West + replacement 2/2, East signed out.')
    for(const page of [west,east,third]) await page.close()
    await stopServers(children.splice(0))
  }
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
  await stopServers(children)
  await rm(home,{recursive:true,force:true})
}
