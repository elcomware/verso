// SYS-009. Real local saves, a controlled PUT failure and two isolated test identities.
import assert from 'node:assert/strict'
import { rm,mkdir,writeFile } from 'node:fs/promises'
import {join} from 'node:path'
import { chromium } from 'playwright'
import { build, children, home, launch, stopServers } from '../fixtures/account-lab.mjs'
import { button, plan, route, signIn, snapshot } from '../fixtures/account-client.mjs'
import { saveLocal } from '../helpers/save-local.mjs'

const out=process.env.STUDIO_RESULTS
if(out)await mkdir(out,{recursive:true})
const browser = await chromium.launch({executablePath: process.env.STUDIO_BROWSER || undefined})
const errors = []
try {
  const accounts = build('accounts', './internal/adapters/accounthost')
  const studio = build('studio', '-tags', 'server', '.')
  for (const theme of ['light','dark']) {
    const shot=async(page,name)=>{if(out)await page.screenshot({path:join(out,theme+'-'+name+'.png'),animations:'disabled'})}
    const service = await launch(accounts,theme + '-draft-lab')
    const origin = await launch(studio,theme + '-device',service)
    const page = await browser.newPage({viewport:{width:1366,height:768},colorScheme:theme,locale:'en-GB',serviceWorkers:'block'})
    page.setDefaultTimeout(12000)
    page.on('pageerror', e=>errors.push(e.message))
    let deny = false, failed = 0, exits = 0
    await page.route('**/*', r => {
      const req = r.request()
      const url = new URL(req.url())
      if(url.origin !== origin) return r.abort()
      if(url.pathname === '/api/account/logout') exits++
      if(deny && req.method() === 'PUT' && url.pathname.startsWith('/api/projects/')) {
        failed++
        return r.fulfill({status:503,json:{error:'Simulated storage interruption'}})
      }
      return r.continue()
    })
    const logIn = async email => {
      await page.goto(origin + '/#settings')
      await plan(page)
      const id = await signIn(page,email)
      await page.getByTitle('Close plan').click()
      await route(page,'home')
      await page.locator('.sh-home').waitFor()
      return id
    }
    const signOut = async () => {
      const menu = page.locator('#ws-account-options')
      if(await page.locator('.pe-board').isVisible()) {
        await page.getByTitle('Project options').click()
        await page.getByLabel('Project name',{exact:true}).waitFor()
        assert.equal(await button(page,'Account settings').count(),1,'Cannot request sign-out while the editor has unsaved work')
        await button(page,'Account settings').click()
        await button(page,'Sign out on this device').click()
      } else {
        if(!await menu.isVisible()) await button(page,'Account menu').click()
        await button(menu,'Sign out').click()
      }
      await button(page.getByRole('dialog',{name:'Sign out of Verso?'}),'Sign out').click()
    }
    const editor = page.locator('.pe-board')
    const first = await logIn('first@example.test')
    await page.locator('.home-primary').click()
    await page.locator('[data-format=posters]').click()
    await button(page.locator('.new-title'),'Blank poster').click()
    await editor.waitFor()
    await saveLocal(page)
    const [draft] = await snapshot(page,'projects')
    assert.ok(draft.id)
    const revised = 'Kora School open day · 14 June'
    deny=true
    await page.getByTitle('Project options').click()
    await page.getByLabel('Project name',{exact:true}).fill(revised)
    await button(page,'Rename').click()
    await signOut()
    const warning = page.getByRole('dialog',{name:'Couldn’t save your work'})
    await warning.waitFor()
    await shot(page,'failed-save-warning')
    assert.ok(failed>0)
    assert.equal(exits,0)
    await button(warning,'Stay signed in').click()
    await page.getByTitle('Close plan').click()
    await editor.waitFor()
    assert.equal((await snapshot(page,'billing')).accountId,first)
    assert.equal((await snapshot(page,'projects'))[0].name,draft.name)
    await shot(page,'stay-signed-in')
    deny=false
    await saveLocal(page)
    const [saved] = await snapshot(page,'projects')
    assert.equal(saved.id,draft.id)
    assert.equal(saved.name,revised)
    console.log(theme,'SYS-009 failed PUT, warning before logout, cancelled, editor retained, same draft revised after restoring storage')
    await signOut()
    await page.locator('.launch-head').waitFor()
    assert.equal(exits,1)
    const second=await logIn('second@example.test')
    assert.notEqual(first,second)
    assert.deepEqual(await snapshot(page,'projects'),[])
    assert.equal(await page.getByText(revised).count(),0)
    await shot(page,'other-profile-empty')
    await signOut()
    await page.locator('.launch-head').waitFor()
    assert.equal(await logIn('first@example.test'),first)
    const found = await snapshot(page,'projects')
    assert.equal(found.length,1)
    assert.equal(found[0].id,draft.id)
    assert.equal(found[0].name,revised)
    await page.locator('.home-record').filter({hasText:revised}).locator('.home-tile').click()
    await editor.waitFor()
    await page.getByTitle('Project options').click()
    assert.equal(await page.getByLabel('Project name',{exact:true}).inputValue(),revised)
    await shot(page,'original-reopened')
    if(out)await writeFile(join(out,theme+'-draft.json'),JSON.stringify({theme,failed,exits,id:draft.id,previous:draft.name,revised,otherEmpty:true,originalReopened:true},null,2))
    console.log(theme,'SYS-009 second profile had no projects, first profile reopened one copy with the revised 14 June title')
    await page.close()
    await stopServers(children.splice(0))
  }
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
  await stopServers(children)
  await rm(home,{recursive:true,force:true})
}
