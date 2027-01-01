import { useState } from 'react'
import { usePolicy } from '../../app/Policy'
import { useOperation } from '../../ui/useOperation'
import { entries } from '../creative/starterSources'
import { readStarter } from '../creative/official'
import { getSceneAccess } from '../animation/motionAccess'
import type {Article} from '../articles/articlePlan'
import {resources} from '../../../../assets/builtin/manifest.json'
import { canReuseLayers, layerAccessKeys } from '../creative/access'
import type { WorkProps } from './Workspace'

export type FeaturedStarter = (typeof entries)[number]
export type FeaturedStarterContext = Pick<WorkProps,'workspace'|'createStarter'|'notify'> & {openDocument?:(doc:Article)=>void}

export function useFeaturedStarter({ workspace, createStarter, notify, openDocument }:FeaturedStarterContext) {
  const rights=usePolicy(), locale=rights.fr?'fr':'en'
  const [busy,wait]=useState(false)
  const begin=useOperation(workspace,rights.plan,rights.matrix,rights.licences,locale)
  async function start(entry:FeaturedStarter) {
    if(busy || !rights.requireAccess(entry.m.gate)) return false
    const guard=begin()
    wait(true)
    try {
      const doc=readStarter(entry.m,await entry.source(locale),locale,resources)
      guard()
      if(!('pages' in doc)){
        if(!openDocument||!doc.kind||!rights.enabled(doc.kind==='book'?'books':'articles')||!rights.enabled('tool.templates')||
          !rights.enabled(entry.m.gate)||!rights.can('articles.write')||!rights.can('projects.read'))throw Error()
        guard();openDocument(doc);return true
      }
      const layers=doc.pages.flatMap(p=>p.layers??[])
      const available=()=>{
        guard()
        return rights.can('assets.read')&&rights.can('projects.write')&&
          doc.pages.length<=rights.projectLimit(doc)&&
          ['tool.templates','tool.graphics',doc.videoProject?'video':'create.'+doc.contentType,entry.m.gate,...doc.pages.flatMap(p=>getSceneAccess(p.timing)),...layerAccessKeys(layers)].every(k=>rights.enabled(k))&&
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
