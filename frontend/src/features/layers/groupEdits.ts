import {id, type Page} from '../projects/model.ts'
import type {Scene} from '../rendering/scene.ts'
import {inFolder,pathOf,withPath} from './folderTree.ts'
import {groupContents,type LayerGroup} from './layerGroupGeometry.ts'
import {stack,validLayers,type Layer} from './layers.ts'

// Group controls edit the project layers rather than the rendered, localised
// copies. Keep text runs, translations, image crops and any unrelated layers.
export function editMembers(page:Page,key:string,patch:Partial<Layer>,kind?:Layer['kind']){
  const layers=stack(page)
  if(!key||layers.some(l=>l.locked&&inFolder(l,key)))return
  const next=layers.map(l=>inFolder(l,key)&&(!kind||l.kind===kind)?{...l,...patch}:l)
  if(validLayers({...page,layers:next}))return next
}

export function backPanel(group:LayerGroup){
  const first=group.items[0]
  if(first.l.folderId!==group.layer.folderId)return
  if(first.l.kind==='box'&&['Paper','Panel','Group background'].includes(first.l.name??''))return first
  if(groupContents(group).length<group.items.length)return first
}

export function withBackPanel(page:Page,scene:Scene,group:LayerGroup,ink:string){
  const key=group.layer.folderId!
  const source=stack(page)
  if(source.length>=64||group.locked||backPanel(group)||page.containers?.some(c=>c.id===key&&c.layout))return
  const at=source.findIndex(l=>inFolder(l,key))
  if(at<0)return
  const x=Math.max(0,group.x/scene.w),y=Math.max(0,group.y/scene.h)
  const w=Math.min(1-x,(group.x+group.w)/scene.w-x),h=Math.min(1-y,(group.y+group.h)/scene.h-y)
  const paper=withPath({id:id(),kind:'box',name:'Group background',ink,x,y,w,h},pathOf(group.layer))
  const layers=[...source.slice(0,at),paper,...source.slice(at)]
  if(validLayers({...page,layers}))return layers
}
