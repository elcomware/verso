import {actionIcons} from '../helpers/category-icons.mjs'
// Run only against the temporary loopback store provided by acceptance.sh.
import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
const root = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      colorScheme: theme,
      serviceWorkers: 'block',
      locale: 'en-GB',
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(12000)
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === root ? r.continue() : r.abort(),
    )
    const click = (name, scope = page) => scope.getByRole('button', { name, exact: true }).click()
    const exported = async name => {
      const download = page.waitForEvent('download',{timeout:12000})
      await open(name,'Export .verso')
      const file = await download
      assert.ok(file.suggestedFilename().endsWith('.verso'))
      const zip = unzipSync(await readFile(await file.path()))
      return JSON.parse(new TextDecoder().decode(zip['manifest.json']))
    }
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    const get = async (id = '') => {
      const res = await page.request.get(root + '/api/projects' + (id ? '/' + id : ''))
      assert.ok(res.ok())
      return res.json()
    }
    const menu = page.locator('.recent-actions')
    const dialog = page.getByRole('dialog')
    const open = async (name, action) => {
      await click('Options for ' + name)
      await click(action, menu)
    }
    await page.goto(root + '/#home')
    if (theme === 'light') {
      const put = page.waitForResponse(
        (r) => r.request().method() === 'PUT' && r.url().includes('/api/projects/'),
      )
      await page.locator('.home-tile').first().click()
      assert.ok((await put).ok())
      await page.locator('.pe-board canvas').first().waitFor()
      await page.goto(root + '/#home')
      await page.reload()
    }
    await page.locator('.home-more').first().waitFor()
    const rows = await get()
    const source = await get(rows[0].id)
    const title = 'Edition ' + theme
    const more = page.getByRole('button', { name: 'Options for ' + source.name, exact: true })
    await more.click()
    await menu.waitFor()
    await menu.getByRole('button',{name:'Move to trash',exact:true}).waitFor()
    await actionIcons(menu,['infographic','diagram','article','carousel','book','slate'])
    assert.equal(await menu.locator('.recent-danger [data-action-icon]').count(),0,'Trash mutation keeps its danger intent')
    const menuFit=await menu.evaluate(el=>{
      const r=el.getBoundingClientRect(),last=el.querySelector('.recent-danger').getBoundingClientRect()
      const x=last.left+last.width/2,y=last.top+last.height/2
      return {menuBottom:r.bottom,viewport:innerHeight,clientHeight:el.clientHeight,scrollHeight:el.scrollHeight,
        itemBottom:last.bottom,itemTop:last.top,menuTop:r.top,hit:!!document.elementFromPoint(x,y)?.closest('.recent-danger')}
    })
    console.log(theme,'authorized recent actions fit',JSON.stringify(menuFit))
    assert.ok(menuFit.scrollHeight<=menuFit.clientHeight+1&&menuFit.itemTop>=menuFit.menuTop&&menuFit.itemBottom<=menuFit.menuBottom+1&&menuFit.itemBottom<=menuFit.viewport&&menuFit.hit,'All authorized actions, including Trash, physically visible before scrolling')
    await shot('project')
    await page.keyboard.press('Escape')
    assert.ok(await more.evaluate((el) => el === document.activeElement))
    assert.equal((await exported(source.name)).projectId,source.id)
    await open(source.name,'View only')
    const proof=page.getByRole('dialog',{name:'View-only project'})
    await proof.locator('.ro-paper canvas[data-rendered]').waitFor()
    await proof.locator('.ro-overlay canvas[data-rendered]').waitFor()
    const viewerColor=await proof.evaluate(el=>getComputedStyle(el).backgroundColor)
    if(theme==='dark')assert.equal(viewerColor,'rgb(35, 39, 39)','View-only canvas uses the shared neutral dark work surface')
    await shot('permission')
    await click('Keep viewing',proof)
    assert.equal(await proof.locator('textarea,[contenteditable],input').count(),0)
    await page.keyboard.press('Delete')
    await click('Make a copy',proof)
    await click('Cancel',dialog)
    assert.deepEqual(await get(source.id),source)
    await open(source.name, 'Rename')
    const field = dialog.getByLabel('Project name')
    await field.fill('   ')
    assert.ok(await dialog.getByRole('button', { name: 'Save changes' }).isDisabled())
    await click('Cancel', dialog)
    assert.deepEqual(await get(source.id), source)
    await open(source.name, 'Rename')
    await field.fill(title)
    await shot('rename')
    await click('Save changes', dialog)
    await dialog.waitFor({ state: 'hidden' })
    const original = await get(source.id)
    assert.equal(original.name, title)
    assert.deepEqual(original.pages, source.pages)
    assert.ok(original.revision > source.revision)
    for (const [action, id, submit] of [
      ['Duplicate', 'projectCopy', 'Create copy'],
      ['Save as starter', 'starter', 'Save starter'],
    ]) {
      if(id==='projectCopy'){
        await open(title,'View only')
        await click('Make a copy',proof)
        await dialog.getByRole('checkbox').uncheck()
      }else await open(title,action)
      const name = title + ' ' + id
      await dialog.getByRole('textbox').fill(name)
      await shot(id)
      await click(submit, dialog)
      await dialog.waitFor({ state: 'hidden' })
      const row = (await get()).find((x) => x.name === name)
      assert.ok(row)
      const copy = await get(row.id)
      assert.notEqual(copy.id, source.id)
      assert.notEqual(copy.pages[0].id, source.pages[0].id)
      assert.equal(copy.pages.length, source.pages.length)
      assert.deepEqual(await get(source.id), original)
      if (id === 'starter')
        assert.ok(
          await page.evaluate(
            (key) =>
              Object.keys(localStorage).some(
                (k) =>
                  k.startsWith('studio:starred-templates:') && JSON.parse(localStorage[k]).includes(key),
              ),
            row.id,
          ),
        )
    }
    await open(title, 'Project details')
    await dialog.locator('.details-data').getByText(title, { exact: true }).waitFor()
    await shot('projectInfo')
    await page.keyboard.press('Escape')
    await open(title, 'Move to trash')
    await shot('trash')
    await click('Cancel', dialog)
    await open(title, 'Move to trash')
    await click('Move to trash', dialog)
    await page
      .getByRole('button', { name: 'Options for ' + title, exact: true })
      .waitFor({ state: 'hidden' })
    assert.deepEqual(await get(source.id), original)
    await page.reload()
    await page.locator('.home-more').first().waitFor()
    assert.equal(
      await page.getByRole('button', { name: 'Options for ' + title, exact: true }).count(),
      0,
    )
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
