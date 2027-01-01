// Only temporary projects created inside this suite are ever purged.
import { chromium } from 'playwright'
import { mkdir,readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { createProject } from '../../src/features/projects/model.ts'
const origin = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      viewport: { width: 1480, height: 960 },
      colorScheme: theme,
      deviceScaleFactor: 2,
      locale: 'en-GB',
      serviceWorkers: 'block',
    })
    page.setDefaultTimeout(9000)
    const errors = [],
      removed = []
    page.on('pageerror', (e) => errors.push(e.message))
    const headers = {
      'X-Studio-Workspace': (await page.request.get(origin + '/api/billing')).headers()[
        'x-studio-workspace'
      ],
    }
    // Actual rights-cleared editable poster artwork, not blank sample cards.
    const fixtures=await Promise.all(['showcase-form-study','showcase-coastal-forms'].map(async key=>{
      const starter=JSON.parse(await readFile(new URL('../../../assets/builtin/starters/posters/'+key+'/project.json',import.meta.url),'utf8'))
      return {...starter,id:createProject().id,name:starter.name+' '+theme,revision:0,updated:new Date().toISOString()}
    }))
    for (const doc of fixtures)
      assert.ok(
        (await page.request.put(origin + '/api/projects/' + doc.id, { headers, data: doc })).ok(),
      )
    let pending = false
    await page.route('**/*', (r) => {
      const request = r.request(),
        url = new URL(request.url())
      if (url.origin !== origin) return r.abort()
      if (request.method() === 'DELETE') {
        const id = url.pathname.split('/').pop()
        if (!fixtures.some((f) => f.id === id)) return r.abort()
        removed.push(id)
      }
      if (pending && url.pathname === '/api/deliveries')
        return r.fulfill({
          json: [{ status: 'queued', approval: { projectId: fixtures[0].id } }],
          headers,
        })
      return r.continue()
    })
    const btn = (label, where = page) => where.getByRole('button', { name: label, exact: true })
    const dialog = page.getByRole('dialog')
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      const container = id === 'projectBin' ? page.locator('.ws-trash ul') : dialog
      await container.locator('.small-cover [data-rendered]').first().waitFor()
      await page.locator('.toast').waitFor({state:'hidden'})
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    await page.goto(origin + '/#projects')
    const library=page.locator('.ws-project')
    // Create and assign the genuine source folders using the real UI.
    for(const name of ['Editorial','Brand studio']){
      await btn('New folder',library).click()
      await dialog.getByLabel('Folder name').fill(name)
      await btn('Create folder',dialog).click()
    }
    await btn('All projects',library).click()
    const librarySearch=library.getByRole('searchbox')
    for(const [index,name] of ['Editorial','Brand studio'].entries()){
      await librarySearch.fill(fixtures[index].name)
      await btn('Options for '+fixtures[index].name,library).click()
      await btn('Move to folder',dialog).click()
      await dialog.getByRole('radio',{name,exact:true}).check()
      await btn('Move to '+name,dialog).click()
    }
    await librarySearch.fill('')
    await page.goto(origin + '/#home')
    const movedAfter=Date.now()
    for (const doc of fixtures) {
      await btn('Options for ' + doc.name).click()
      await btn('Move to trash', page.locator('.recent-actions')).click()
      await btn('Move to trash', dialog).click()
    }
    await btn('Trash', page.locator('#studio-navigation')).click()
    const rows = page.locator('.ws-trash li')
    await rows.nth(1).waitFor()
    const stamps=await rows.locator('.trashed-at').evaluateAll(times=>times.map(t=>Date.parse(t.dateTime)))
    assert.equal(stamps.length,2)
    assert.ok(stamps.every(t=>t>=movedAfter && t<=Date.now())&&stamps[0]>=stamps[1])
    await page.locator('.trash-column-head').getByText('Folder',{exact:true}).waitFor()
    const firstLocation=rows.filter({hasText:fixtures[0].name}).locator('.trash-location')
    assert.ok((await firstLocation.innerText()).includes('Editorial'))
    assert.ok((await rows.filter({hasText:fixtures[1].name}).locator('.trash-location').innerText()).includes('Brand studio'))
    await shot('projectBin')
    const clocks=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.includes('.trash.when.')))
    const keys=await clocks()
    assert.equal(keys.length,2)
    // Existing lists have no deletion timestamp. Do not show an invented date.
    await page.evaluate(key=>localStorage.removeItem(key),keys[0])
    await page.reload()
    await rows.filter({hasText:'Date unavailable'}).waitFor()
    assert.equal(await rows.locator('.trashed-at').count(),1)
    assert.equal(await rows.locator('.last-edited').count(),2)
    const search = page.getByRole('searchbox', { name: 'Search trash' })
    await search.fill(fixtures[1].name)
    assert.equal(await rows.count(), 1)
    await search.clear()
    const first = rows.filter({ hasText: fixtures[0].name })
    const folderState=()=>page.evaluate(()=>Object.entries(localStorage).filter(([key])=>key.endsWith('.folders')))
    const originalFolders=await folderState()
    const restoreTo=dialog.getByLabel('Restore to',{exact:true})
    await btn('Restore', first).click()
    assert.equal(await restoreTo.locator('option:checked').innerText(),'Editorial')
    await shot('projectRecover')
    await restoreTo.selectOption({label:'Brand studio'})
    await btn('Cancel', dialog).click()
    assert.equal(await rows.count(), 2)
    assert.deepEqual(await folderState(),originalFolders,'Cancelled choice does not move anything')
    // A local storage failure after writing the folder must roll back the
    // membership and keep the document safely in Trash.
    await btn('Restore',first).click()
    await restoreTo.selectOption({label:'Brand studio'})
    await page.evaluate(()=>{
      const write=Storage.prototype.setItem
      Storage.prototype.setItem=function(key,value){
        if(key.endsWith('.trash'))throw new DOMException('Storage full','QuotaExceededError')
        return write.call(this,key,value)
      }
    })
    await btn('Restore project',dialog).click()
    await dialog.getByRole('alert').getByText('Could not restore. Check local storage.').waitFor()
    assert.equal(await rows.count(),2)
    assert.deepEqual(await folderState(),originalFolders)
    await page.reload()
    await first.waitFor()
    assert.deepEqual(await folderState(),originalFolders)

    await btn('Delete permanently: '+fixtures[0].name, first).click()
    await dialog.locator('.purge-warning').getByText('This cannot be undone.').waitFor()
    await shot('projectPurge')
    await btn('Cancel', dialog).click()
    assert.deepEqual(removed, [])
    await btn('Empty trash').click()
    await dialog.locator('.purge-warning').getByText('This cannot be undone.').waitFor()
    await shot('projectBulkPurge')
    assert.equal(await page.locator('.trash-confirm .purge').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(184, 50, 36)')
    await btn('Cancel', dialog).click()
    assert.deepEqual(removed, [])
    const rowsBefore = await (await page.request.get(origin + '/api/projects', { headers })).json()
    const stale = rowsBefore.find((row) => row.id === fixtures[0].id)
    await btn('Empty trash').click()
    const newer = { ...fixtures[0], revision: stale.revision, name: fixtures[0].name + ' updated' }
    assert.ok(
      (await page.request.put(origin + '/api/projects/' + newer.id, { headers, data: newer })).ok(),
    )
    await btn('Delete permanently', dialog).click()
    await dialog.getByRole('alert').filter({ hasText: 'Trash changed' }).waitFor()
    assert.deepEqual(removed, [])
    await page.keyboard.press('Escape')
    await page.reload()
    await rows.nth(1).waitFor()
    fixtures[0].name = newer.name
    pending = true
    await btn('Empty trash').click()
    await btn('Delete permanently', dialog).click()
    await dialog.getByRole('alert').waitFor()
    assert.deepEqual(removed, [])
    await page.keyboard.press('Escape')
    pending = false
    await btn('Restore', first).click()
    assert.equal(await restoreTo.locator('option:checked').innerText(),'Editorial')
    await restoreTo.selectOption({label:'Brand studio'})
    const beforeRestore=await (await page.request.get(origin+'/api/projects/'+fixtures[0].id,{headers})).json()
    await btn('Restore project', dialog).click()
    await first.waitFor({ state: 'hidden' })
    await btn('Empty trash').click()
    await btn('Delete permanently', dialog).click()
    await page.getByText('Trash is empty', { exact: true }).waitFor()
    assert.deepEqual(removed, [fixtures[1].id])
    assert.deepEqual(await clocks(),[])
    const read = (id) => page.request.get(origin + '/api/projects/' + id, { headers })
    assert.equal((await read(fixtures[1].id)).status(), 404)
    assert.deepEqual(await (await read(fixtures[0].id)).json(),beforeRestore,'No project source, media or revision was changed by restore')
    await btn('Open My projects').click()
    const target=library.locator('.ws-folders button.sx').filter({hasText:'Brand studio'})
    await target.click()
    await btn('Options for '+fixtures[0].name,library).waitFor()
    await page.reload()
    await library.locator('.ws-folders button.sx').filter({hasText:'Brand studio'}).click()
    await btn('Options for '+fixtures[0].name,library).waitFor()
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
