import type {Project,Summary} from './model'
import type {usePolicy} from '../../app/Policy'
import {prepareProject} from '../workspace/projectReuse'
import {localNamespace} from '../../adapters/platform'
import {retrieve} from '../video/motion'
import {withLocalMediaCopy} from './portable'

// Keep the workspace's linked originals, but duplicate all media keyed by
// project ID. Roll those staged copies back if persisting the document fails.
export async function independentCopy(
  draft:Project,
  rights:ReturnType<typeof usePolicy>,
  suffix:string,
  guard:()=>void,
  persist:(doc:Project)=>Promise<Summary>,
  intent:'copy'|'starter'='copy',
  replacePhotos=false,
){
  guard()
  // Legacy device drafts kept timing under the old project and page IDs.
  const source={...draft,pages:draft.pages.map(page=>{
    const timing=retrieve(draft.id,page)
    return timing&&!page.timing?{...page,timing}:page
  })}
  let doc=await prepareProject(source,localNamespace(),rights,intent)
  if(intent==='starter'&&replacePhotos){
    const {withPhotoPlaceholders,starterPhotoPlaceholder}=await import('../catalog/personalTemplate')
    doc=await withPhotoPlaceholders(doc,starterPhotoPlaceholder())
  }
  guard()
  if(suffix)doc.name=Array.from(draft.name).slice(0,Math.max(1,78-suffix.length)).join('')+' · '+suffix
  return withLocalMediaCopy(source,async id=>{
    guard()
    doc.id=id
    for(const comment of doc.reviewComments??[])comment.projectId=id
    const saved=await persist(doc)
    if(saved.id!==id)throw Error(rights.fr?'Réponse inattendue.':'Unexpected save response.')
    return {...doc,...saved}
  })
}
