import type {Project,Summary} from './model'
import type {usePolicy} from '../../app/Policy'
import {prepareProject} from '../workspace/projectReuse'
import {localNamespace} from '../../adapters/platform'
import {withLocalMediaCopy} from './portable'

// Keep the workspace's linked originals, but duplicate all media keyed by
// project ID. Roll those staged copies back if persisting the document fails.
export async function independentCopy(
  draft:Project,
  rights:ReturnType<typeof usePolicy>,
  suffix:string,
  guard:()=>void,
  persist:(doc:Project)=>Promise<Summary>
){
  guard()
  const doc=await prepareProject(draft,localNamespace(),rights,'copy')
  guard()
  if(suffix)doc.name=Array.from(draft.name).slice(0,Math.max(1,78-suffix.length)).join('')+' · '+suffix
  return withLocalMediaCopy(draft,async id=>{
    guard()
    doc.id=id
    for(const comment of doc.reviewComments??[])comment.projectId=id
    const saved=await persist(doc)
    if(saved.id!==id)throw Error(rights.fr?'Réponse inattendue.':'Unexpected save response.')
    return {...doc,...saved}
  })
}
