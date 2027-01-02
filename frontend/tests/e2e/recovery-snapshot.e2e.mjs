import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import ts from 'typescript'
import {readFile} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined,headless:true})
try{
 const page=await browser.newPage()
 const root=new URL('../../src/features/workspace/',import.meta.url)
 const origin='http://recovery-snapshot.test'
 await page.route(origin+'/**',async route=>{
   const name=new URL(route.request().url()).pathname.slice(1)
   if(!name)return route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'})
   const source=name==='planner/socialSchedule.ts'?new URL('../planner/socialSchedule.ts',root):
     ['backupStore.ts','backupInventory.ts','backupCalendar.ts'].includes(name)?new URL(name,root):undefined
   if(!source)return route.abort()
   const code=ts.transpileModule(await readFile(source,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText
   return route.fulfill({contentType:'text/javascript',body:code})
 })
 await page.goto(origin)
 const result=await page.evaluate(async()=>{
  const {storeFile,readSelectedBackups,historyEntries}=await import('/backupStore.ts')
  const stamp=1760000000000, blob=new Blob(['actual local backup bytes'])
  const row={key:'a'.repeat(32),project:'project-a',kind:'visual',name:'Selected copy',revision:1,time:stamp,automatic:false,size:blob.size,count:1,media:0}
  const other={...row,key:'b'.repeat(32),name:'Other workspace'}
  let denied=0
  const rejects=async op=>{try{await op()}catch{denied++}}
  await storeFile('scope-a',row,blob,0)
  await storeFile('scope-b',other,blob,0)
  const snapshot=await readSelectedBackups('scope-a',[row],()=>{})
  await rejects(()=>readSelectedBackups('scope-a',[other],()=>{}))
  await rejects(()=>readSelectedBackups('scope-b',[row],()=>{}))
  await rejects(()=>readSelectedBackups('scope-a',[{...row,revision:9}],()=>{}))
  await rejects(()=>readSelectedBackups('scope-a',[row,row],()=>{}))
  await rejects(()=>readSelectedBackups('never-existent',[row],()=>{}))
  const old={...row,key:'c'.repeat(32),automatic:true}
  const newer={...old,key:'d'.repeat(32),time:stamp+2*86400000,revision:2}
  await storeFile('scope-history',old,blob,1)
  const captured=await readSelectedBackups('scope-history',[old],()=>{})
  await storeFile('scope-history',newer,blob,1)
  // The immutable prior capture remains intact but a final current-history
  // recheck must reject this pruned selection rather than silently export it.
  if(await captured.get(old.key).text()!=='actual local backup bytes')throw Error('Captured blob changed')
  await rejects(()=>readSelectedBackups('scope-history',[old],()=>{}))
  let calls=0
  await rejects(()=>readSelectedBackups('scope-a',[row],()=>{if(++calls>1)throw Error('Revoked')}))
  return {text:await snapshot.get(row.key).text(),denied,rows:(await historyEntries('scope-a')).map(r=>r.key),otherRows:(await historyEntries('scope-b')).map(r=>r.key),dbs:(await indexedDB.databases()).map(db=>db.name)}
 })
 assert.equal(result.text,'actual local backup bytes')
 assert.equal(result.denied,7)
 assert.deepEqual(result.rows,['a'.repeat(32)])
 assert.deepEqual(result.otherRows,['b'.repeat(32)])
 assert.ok(!result.dbs.includes('never-existent.project-backups'))
 console.log('Actual isolated Chromium readonly snapshot: exact bytes, 7 denials including concurrent history pruning, two workspaces unchanged, no new DB.')
}finally{await browser.close()}
