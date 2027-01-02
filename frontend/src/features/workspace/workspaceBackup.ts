import { browserDrafts, localNamespace, studioFetch, desktop, saveBlob } from '../../adapters/platform'
import type { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { getSceneAccess } from '../animation/motionAccess'
import type { Article, ArticleRow } from '../articles/articlePlan'
import { blockedLayerKey } from '../creative/access'
import { id, type Project, type Summary } from '../projects/model'
import { request } from '../projects/project'
import { readTrash } from '../projects/projectTrash'
import { privateDesign, readProject, writingFile } from '../projects/verso'
import { checkPictures, makeBackup, prepareRestore } from '../projects/portable'
import { savedFile, storeFile, historyEntries, readSelectedBackups, type Entry, type Schedule } from './backupStore'
import { inventoryLimit, makeRecoveryInventory, sameBackupEntry } from './backupInventory'

import { makeRecoveryArchive } from './recoveryArchive'
import {projectMime,type Budget} from '../../ports/archiveCodec.ts'
import {type SnapshotProject} from './workspaceSnapshot'

type Rights=ReturnType<typeof usePolicy>
type Guard=()=>void
type Source=Pick<Entry,'project'|'kind'|'name'|'revision'>
const articlePath=(id:string)=>'/api/articles/'+encodeURIComponent(id)
export function allowed(rights:Rights){
  return rights.can('projects.read')&&rights.can('assets.read')&&rights.can('revisions.read')
}
function canRead(kind:Entry['kind'],rights:Rights){
  return allowed(rights)&&(kind==='visual'||(!browserDrafts&&features.articles&&rights.enabled(kind==='book'?'books':'articles')))
}
export function canRestore(kind:Entry['kind'],rights:Rights){
  return canRead(kind,rights)&&(kind==='visual'?rights.can('projects.write'):
    rights.can('articles.write')||rights.can('jobs.write'))
}
function verify(scope:string,rights:Rights,guard:Guard){
  guard()
  if(scope!==localNamespace()||!allowed(rights))throw Error('Unavailable')
}
async function sources(scope:string,rights:Rights,guard:Guard){
  const trash=readTrash(scope)
  if(!trash)throw Error('Cannot verify trash')
  const rows=await request<Summary[]>('',{cache:'no-store'})
  const result:Source[]=rows.filter(s=>!trash.includes(s.id)).map(s=>({
    project:s.id,kind:'visual',revision:s.revision,name:s.name,
  }))
  verify(scope,rights,guard)
  if(canRead('book',rights)||canRead('article',rights)){
    const response=await studioFetch('/api/articles',{cache:'no-store'})
    if(!response.ok)throw Error('Cannot list documents')
    const docs:ArticleRow[]=await response.json()
    for(const row of docs){
      const kind=row.kind||'article'
      if(canRead(kind,rights))result.push({project:row.id,kind,name:row.title,revision:row.revision})
    }
  }
  return result
}
async function sealSource(row:Source,rights:Rights,guard:Guard){
  if(row.kind==='visual'){
    const doc=await request<Project>('/'+encodeURIComponent(row.project),{cache:'no-store'})
    guard()
    if(doc.id!==row.project||doc.revision!==row.revision||!rights.exportable('json',doc.pages.length))
      throw Error('Cannot export this revision')
    return makeBackup(doc)
  }
  const response=await studioFetch(articlePath(row.project),{cache:'no-store'})
  if(!response.ok)throw Error('Unavailable')
  const doc:Article=await response.json()
  guard()
  if(doc.id!==row.project||doc.revision!==row.revision||row.kind!==(doc.kind||'article'))throw Error('Changed')
  return writingFile(doc)
}
async function validate(row:Source,file:Blob,intent:'open'|'copy'|'workspace-copy'='copy',budget?:Budget){
  const result=await readProject(file,intent,budget)
  if(result.info.projectId!==row.project||result.info.name!==row.name)throw Error('Invalid backup')
  if(result.kind==='visual'){
    if(row.kind!=='visual'||result.original.revision!==row.revision||privateDesign(result.original))throw Error('Invalid backup')
  }else if((result.article.kind||'article')!==row.kind)throw Error('Invalid writing backup')
  return result
}

// Files are sealed and written sequentially. A missing original or unapproved
// recording never invalidates independent backups of other saved projects.
export async function backUp(scope:string,rights:Rights,guard:Guard,schedule?:Schedule){
  const check=()=>verify(scope,rights,guard)
  check()
  const items=await sources(scope,rights,guard)
  const failed:string[]=[]
  let count=0
  for(const item of items){
    check()
    try{
      const file=await sealSource(item,rights,check)
      const result=await validate(item,file)
      check()
      // Never expire a known recovery point on the strength of checksums
      // alone. Decode the replacement without invoking its restore closure.
      if(result.kind==='visual'){
        await checkPictures(result.project)
        check()
        await prepareRestore(result)
        check()
      }
      const count=result.kind==='writing'?result.article.blocks.length:result.project.pages.length
      const media=result.kind==='writing'?0:Object.keys(result.files).filter(f=>f.startsWith('media/')).length
      await storeFile(scope,{...item,key:id(),time:Date.now(),automatic:!!schedule,size:file.size,count,media},file,schedule?.days??0)
    }catch{check();failed.push(item.name);continue}
    count++
  }
  return {count,failed}
}

export async function readBackup(scope:string,row:Entry,rights:Rights,guard:Guard){
  if(!canRead(row.kind,rights))throw Error('Unavailable')
  verify(scope,rights,guard)
  const file=await savedFile(scope,row)
  const result=await validate(row,file)
  verify(scope,rights,guard)
  return {file,result}
}

// Read-only proof for explicitly selected history rows. Re-read the scoped
// records so a stale selection or concurrently pruned version cannot be exported.
export async function recoveryInventory(scope:string,rows:readonly Entry[],rights:Rights,guard:Guard){
  const check=()=>verify(scope,rights,guard)
  check()
  if(rows.length<1||rows.length>inventoryLimit)throw Error('Invalid inventory selection')
  async function current(){
    const available=await historyEntries(scope)
    check()
    if(rows.some(row=>!canRead(row.kind,rights)||!available.some(entry=>sameBackupEntry(row,entry))))throw Error('Backup history changed')
  }
  await current()
  const manifest=await makeRecoveryInventory(rows,async row=>(await readBackup(scope,row,rights,check)).file,check)
  await current()
  return manifest
}

// Read-only selected RECOVERY POINT archive, not current workspace backup.
export async function recoveryArchive(scope:string,rows:readonly Entry[],rights:Rights,guard:Guard){
  const selection=rows.map(row=>({...row}))
  const check=()=>{
    verify(scope,rights,guard)
    if(selection.some(row=>!canRead(row.kind,rights)))throw Error('Unavailable')
  }
  check()
  const snapshot=await readSelectedBackups(scope,selection,check)
  const file=await makeRecoveryArchive(selection,async row=>{
    check()
    const blob=snapshot.get(row.key)
    if(!blob)throw Error('Backup history changed')
    // Open intent preserves historical writing routing fields, so reject
    // those members rather than silently exporting or rewriting them.
    const validated=await validate(row,blob,'open')
    check()
    if(validated.kind==='writing'){
      if(validated.article.site||validated.article.scheduledAt)throw Error('Writing backup contains site or schedule settings')
    }else{
      await checkPictures(validated.project)
      check()
      // Validate media dependencies and decoding; never invoke the returned
      // restore closure, which is the only part that stages or saves files.
      await prepareRestore(validated)
      check()
    }
    return blob
  },check)
  // Backup storage uses add-only keys; recheck selection against the same
  // metadata/bytes transaction to catch concurrent automatic pruning.
  await readSelectedBackups(scope,selection,check)
  check()
  return file
}

// Current eligible saved content is distinct from historical recovery points.
// Source revisions, active scope and trash inventory are checked again after
// capture; no editing, writes, or publication settings are restored here.
export async function currentSnapshotProjects(scope:string,rights:Rights,guard:Guard){
  const check=()=>verify(scope,rights,guard)
  check()
  const trash=readTrash(scope)
  if(!trash)throw Error('Cannot verify trash')
  const rows=await sources(scope,rights,check)
  const identity=(items:Source[])=>JSON.stringify(items.map(row=>[row.kind,row.project,row.name,row.revision]).sort())
  const baseline=identity(rows)
  const projects:SnapshotProject[]=[]
  const members:Record<string,{bytes:Uint8Array;type:string}>=Object.create(null)
  const budget:Budget={bytes:256<<20,entries:1024}
  let restricted=0
  for(const row of rows){
    check()
    if(trash.includes(row.kind==='visual'?row.project:'document:'+row.project))continue
    let file:Blob
    if(row.kind==='visual'){
      const doc=await request<Project>('/'+encodeURIComponent(row.project),{cache:'no-store'})
      check()
      if(doc.id!==row.project||doc.revision!==row.revision||doc.name!==row.name)throw Error('Project changed')
      if(privateDesign(doc)||!rights.exportable('json',doc.pages.length)){restricted++;continue}
      file=await makeBackup(doc)
    }else{
      const response=await studioFetch(articlePath(row.project),{cache:'no-store'})
      if(!response.ok)throw Error('Cannot read saved document')
      const doc:Article=await response.json()
      check()
      if(doc.id!==row.project||doc.revision!==row.revision||doc.title!==row.name||(doc.kind||'article')!==row.kind)throw Error('Document changed')
      // Independent creative files do not include CMS destination/schedule.
      file=await writingFile({...doc,site:'',cms:'manual',scheduledAt:'',status:'draft'})
    }
    const result=await validate(row,file,'open',budget)
    check()
    if(result.kind==='visual'){await checkPictures(result.project);check();await prepareRestore(result);check()}
    else if(result.article.site||result.article.scheduledAt||result.article.cms!=='manual')throw Error('Document routing retained')
    const path='projects/'+row.project+'.verso'
    if(Object.hasOwn(members,path))throw Error('Duplicate workspace project identity')
    members[path]={bytes:new Uint8Array(await file.arrayBuffer()),type:projectMime}
    projects.push({id:row.project,kind:row.kind,name:row.name,revision:row.revision,path})
    check()
  }
  async function recheck(){
    check()
    if(JSON.stringify(readTrash(scope))!==JSON.stringify(trash)||identity(await sources(scope,rights,check))!==baseline)
      throw Error('Saved workspace content changed. Try again.')
    check()
  }
  await recheck()
  return {projects,members,restricted,deleted:trash.length,recheck}
}

// Use the same real project and media validators on the independent archive
// before it can be offered for a future new-workspace restore.
export async function inspectSnapshotProject(row:SnapshotProject,file:Blob,budget:Budget,check:Guard){
  check()
  const result=await validate({project:row.id,kind:row.kind,name:row.name,revision:row.revision},file,'open',budget)
  check()
  if(result.kind==='visual'){
    await checkPictures(result.project);check();await prepareRestore(result);check()
  }else if(result.article.site||result.article.scheduledAt||result.article.cms!=='manual')throw Error('Unsafe document routing')
  return result
}

// Read a nested archive once against its shared budget, making fresh project
// and block identities while rejecting unsafe original writing routes.
export async function prepareSnapshotProject(row:SnapshotProject,file:Blob,budget:Budget,check:Guard){
  check()
  const result=await validate({project:row.id,kind:row.kind,name:row.name,revision:row.revision},file,'workspace-copy',budget)
  check()
  if(result.kind==='visual'){
    await checkPictures(result.project);check()
    const portable=await prepareRestore(result);check()
    return {kind:'visual' as const,project:portable.project,stage:portable.stage}
  }
  if(result.article.site||result.article.scheduledAt||result.article.cms!=='manual'||result.article.status!=='draft')throw Error('Unsafe document routing')
  return {kind:'writing' as const,article:result.article}
}

// Explicit native handoff only; no automatic download, remote share or restore.
// Callers must supply their committed selection/permission operation guard.
export async function saveRecoveryArchive(scope:string,rows:readonly Entry[],rights:Rights,guard:Guard){
  const selection=rows.map(row=>({...row}))
  const check=()=>{
    verify(scope,rights,guard)
    if(!desktop||selection.some(row=>!canRead(row.kind,rights)))throw Error('Unavailable')
  }
  check()
  const file=await recoveryArchive(scope,selection,rights,check)
  check()
  return saveBlob(file,'Verso-selected-recovery-points.zip',check)
}

export async function recover(scope:string,row:Entry,name:string,rights:Rights,guard:Guard){
  const {result}=await readBackup(scope,row,rights,guard)
  const check=()=>{
    verify(scope,rights,guard)
    if(!name.trim()||!canRestore(row.kind,rights))throw Error('Unavailable')
  }
  check()
  if(result.kind==='writing'){
    const draft=result.article
    if(draft.id===row.project||draft.revision||draft.status!=='draft'||draft.scheduledAt||draft.site)throw Error('Invalid draft')
    const response=await studioFetch(articlePath(draft.id),{
      method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({...draft,title:name.trim()}),
    })
    if(!response.ok)throw Error('Save failed')
    const saved:Article=await response.json()
    if(saved.id!==draft.id||saved.status!=='draft')throw Error('Unexpected recovery receipt')
    window.dispatchEvent(new Event('studio:articleschanged'))
    return
  }
  const {project,restore}=await prepareRestore(result)
  check()
  if(project.id===row.project||project.revision||project.pages.length>rights.projectLimit(project)||
    blockedLayerKey(project.pages.flatMap(page=>page.layers??[]),rights)||
    project.pages.flatMap(p=>getSceneAccess(p.timing)).some(key=>!rights.enabled(key)))throw Error('Access denied')
  await checkPictures(project)
  check()
  project.name=name.trim()
  await restore(()=>request<Summary>('/'+project.id,{
    method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(project),
  }),check)
  window.dispatchEvent(new Event('studio:projectschange'))
}
