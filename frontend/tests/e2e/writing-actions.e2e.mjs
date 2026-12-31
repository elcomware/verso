import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { unzipSync } from 'fflate'
import { writingDraft } from '../../src/features/articles/writingStarters.ts'

const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined})
try {
  for (const theme of ['light','dark']) {
    const page=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,serviceWorkers:'block'})
    page.setDefaultTimeout(9500)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
    const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true})
    const dialog=page.getByRole('dialog')
    const menu=page.locator('.recent-actions')
    const open=async(name,action)=>{
      await button('Options for '+name).click()
      await button(action,menu).click()
    }
    const url=root+'/api/articles'
    const get=async id=>(await page.request.get(url+'/'+id)).json()
    for(const kind of ['article','book']){
      const draft=writingDraft(kind,'UTC','en',1)
      draft.title=kind+' '+theme
      const response=await page.request.put(url+'/'+draft.id,{data:draft})
      assert.ok(response.ok())
      await page.goto(root+'/?doc='+draft.id+'#home')
      await open(draft.title,'Rename')
      const name='Revised '+draft.title
      await dialog.getByLabel('Project name').fill(name)
      await button('Save changes',dialog).click()
      await button('Options for '+name).waitFor()
      const original=await get(draft.id)
      assert.equal(original.title,name)
      const download=page.waitForEvent('download')
      await open(name,'Export .verso')
      const file=await download
      assert.ok(file.suggestedFilename().endsWith('.verso'))
      const zip=unzipSync(await readFile(await file.path()))
      const read=path=>JSON.parse(new TextDecoder().decode(zip[path]))
      assert.equal(read('manifest.json').projectType,kind)
      assert.equal(read('manifest.json').projectId,draft.id)
      assert.deepEqual(read('article.json').blocks,original.blocks)
      await open(name,'Project details')
      assert.equal(await button('Version history',dialog).count(),0)
      await button('Duplicate',dialog).click()
      await dialog.getByLabel('Project name').fill(name+' second')
      await dialog.getByRole('checkbox').check()
      await button('Create copy',dialog).click()
      await page.locator('dialog.studio-articles').waitFor()
      await button(kind==='book'?'Close books':'Close articles').click()
      const rows=await (await page.request.get(url)).json()
      const copy=await get(rows.find(row=>row.title===name+' second').id)
      assert.notEqual(copy.id,draft.id)
      assert.notEqual(copy.blocks[0].id,original.blocks[0].id)
      assert.equal(copy.status,'draft')
      assert.ok(!copy.scheduledAt&&!copy.site&&!copy.receipt)
      assert.deepEqual(await get(draft.id),original)
      await open(name,'Rename')
      const newer={...original,title:'Saved elsewhere '+name}
      assert.ok((await page.request.put(url+'/'+draft.id,{data:newer})).ok())
      await dialog.getByLabel('Project name').fill('Outdated edit')
      await button('Save changes',dialog).click()
      await dialog.getByRole('alert').filter({hasText:'This document changed'}).waitFor()
      await button('Cancel',dialog).click()
      assert.equal((await get(draft.id)).title,newer.title)
      console.log(theme,kind,'renamed, exported, duplicated independently and protected a newer revision')
    }
    assert.deepEqual(errors,[])
    await page.close()
  }
} finally {await browser.close()}
