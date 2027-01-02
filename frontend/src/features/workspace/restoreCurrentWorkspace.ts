import {localNamespace,studioFetch} from '../../adapters/platform'
import {parseJSON} from '../../ports/archiveCodec'
import {type usePolicy} from '../../app/Policy'
import {allowed,canRestore} from './workspaceBackup'
import {type prepareCurrentWorkspaceRestore} from './currentWorkspaceSnapshot'
import {localSnapshotScope} from './workspaceSnapshot'
import {beginPendingRestore,type RestoreInput} from './pendingRestore'
import {stageWorkspaceLibrary} from './restoreWorkspaceLibrary'
type Prepared=Awaited<ReturnType<typeof prepareCurrentWorkspaceRestore>>
type Rights=ReturnType<typeof usePolicy>
export async function restoreCurrentWorkspace(prepared:Prepared,settings:Pick<RestoreInput,'name'|'locale'|'zone'>,rights:Rights,guard:()=>void){
  const scope=localNamespace()
  const check=()=>{
    guard()
    if(scope!==localNamespace()||!localSnapshotScope(scope)||rights.signedIn||!allowed(rights)||
      !rights.can('projects.write')||!rights.can('assets.write')||
      prepared.projects.some(p=>!canRestore(p.source.kind,rights)))
      throw Error('Workspace permission changed.')
  }
  check()
  const brand=prepared.index.brands.find(b=>b.kind==='default')
  const projects=prepared.projects.map(p=>({id:p.entry.kind==='visual'?p.entry.project.id:p.entry.article.id,kind:p.source.kind}))
  const reservation=await beginPendingRestore({scope:localNamespace,request:studioFetch,guard:check},
    {...settings,name:settings.name.trim(),manifest:prepared.manifest,projects,brand:!!brand})
  try{
    for(const p of prepared.projects){
      check()
      if(p.entry.kind==='visual'){
        await p.entry.stage(reservation.target)
        await reservation.put('project',p.entry.project.id,p.entry.project)
      }else await reservation.put('article',p.entry.article.id,p.entry.article)
    }
    if(brand){
      const data=parseJSON(prepared.files[brand.path])
      await reservation.put('brand','default',{brand:data.brand,packs:[]})
    }
    await stageWorkspaceLibrary(reservation.target,prepared)
    check()
  }catch(e){
    // Explicit abort first. If scope/transport changed, keep the unpublished
    // allocation rather than deleting potentially unrelated browser state.
    let aborted=false
    try{aborted=await reservation.abort()}catch{/* Keep hidden allocations when unconfirmed. */}
    if(aborted)throw e
    throw Error('Restore interrupted. No new workspace was confirmed. Original content remains unchanged.')
  }
  const outcome=await reservation.commit()
  if(outcome==='committed')return {id:reservation.id,outcome}
  if(outcome==='aborted')throw Error('Restore cancelled before publication. Original content remains unchanged.')
  return {id:reservation.id,outcome} // No automatic cleanup or switch.
}
