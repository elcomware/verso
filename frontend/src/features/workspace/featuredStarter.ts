import { useState } from 'react'
import { usePolicy } from '../../app/Policy'
import { useOperation } from '../../ui/useOperation'
import { entries } from '../creative/starterSources'
import { readStarter } from '../creative/official'
import { canReuseLayers, layerAccessKeys } from '../creative/access'
import type { WorkProps } from './Workspace'

export type FeaturedStarter = (typeof entries)[number]
export type FeaturedStarterContext = Pick<WorkProps,'workspace'|'createStarter'|'notify'>

export function useFeaturedStarter({ workspace, createStarter, notify }:FeaturedStarterContext) {
  const rights=usePolicy(), locale=rights.fr?'fr':'en'
  const [busy,wait]=useState(false)
  const begin=useOperation(workspace,rights.plan,rights.matrix,rights.licences,locale)
  async function start(entry:FeaturedStarter) {
    if(busy || !rights.requireAccess(entry.m.gate)) return false
    const guard=begin()
    wait(true)
    try {
      const doc=readStarter(entry.m,await entry.source(locale),locale,[])
      guard()
      if(!('pages' in doc))throw Error()
      const layers=doc.pages.flatMap(p=>p.layers??[])
      const available=()=>{
        guard()
        return rights.can('assets.read')&&rights.can('projects.write')&&
          doc.pages.length<=rights.projectLimit(doc)&&
          ['tool.templates','tool.graphics','create.poster',entry.m.gate,...layerAccessKeys(layers)].every(k=>rights.enabled(k))&&
          canReuseLayers(layers,rights)
      }
      if(!available())throw Error()
      await createStarter(doc,available)
      return true
    }catch(e){
      if((e as Error).name!=='AbortError')notify(rights.fr?'Vérifiez les droits et le stockage.':'Check access and available storage.')
      return false
    }finally{wait(false)}
  }
  return {busy,start}
}
