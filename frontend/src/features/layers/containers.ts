import type {Page} from '../projects/model.ts'
import {stack, type Layer} from './layers.ts'
import {inFolder, pathOf, withPath, maxDepth, validPath, type Folder, type FolderIndex, type MoveSource} from './folderTree.ts'

export type Flow='row'|'column'
export type FlowAlign='start'|'center'|'end'
// Layout gap is in the canonical 1080-wide scene coordinate system. The
// inspector presents current-format pixels; export scaling stays consistent.
export type FlowOptions={gap?:number;align?:FlowAlign}
export type Container=Folder & {parent?:string;layout?:Flow} & FlowOptions
export const maxFlowGap=240
export function validFlowOptions(options:FlowOptions){
  return (options.gap==null||Number.isInteger(options.gap)&&options.gap>=0&&options.gap<=maxFlowGap)&&
    (options.align==null||['start','center','end'].includes(options.align))
}

// The independent hierarchy persists even when a branch has no artwork.
function registered(list:Container[]) {
  const byId=new Map(list.map(c=>[c.id,c]))
  const paths=new Map<string,Folder[]>()
  for(const c of list){
    const path:Folder[]=[]
    let node:Container|undefined=c
    while(node){
      if(path.length>=maxDepth)return
      path.unshift({id:node.id,name:node.name})
      if(!node.parent)break
      node=byId.get(node.parent)
      if(!node)return
    }
    paths.set(c.id,path)
  }
  return paths
}
export function validContainers(page:Page) {
  const list=page.containers
  if(list===undefined)return true
  if(!Array.isArray(list)||list.length>64)return false
  const ids=new Set<string>()
  for(const c of list){
    if(!c||typeof c.id!=='string'||!c.id||ids.has(c.id)||
      (c.parent!==undefined&&(!c.parent||typeof c.parent!=='string'))||
      (c.layout!==undefined&&c.layout!=='row'&&c.layout!=='column')||!validFlowOptions(c)||
      (!c.layout&&(c.gap!=null||c.align!=null)))return false
    ids.add(c.id)
  }
  const paths=registered(list)
  if(!paths)return false
  const index:FolderIndex=new Map()
  for(const path of paths.values()){
    if(!validPath(withPath({id:'',kind:'box'},path),index))return false
  }
  return stack(page).every(l=>validPath(l,index))
}
export function containerPaths(page:Page):Map<string,Folder[]> {
  const paths=registered(page.containers??[])??new Map<string,Folder[]>()
  for(const l of stack(page)){
    const path=pathOf(l)
    path.forEach((f,i)=>{if(!paths.has(f.id))paths.set(f.id,path.slice(0,i+1))})
  }
  return paths
}
function ensure(list:Container[],path:Folder[]) {
  path.forEach(({id,name},i)=>{
    if(!list.some(c=>c.id===id))list.push({id,name,parent:path[i-1]?.id})
  })
}
export function createContainer(page:Page,group:Container):Partial<Page>|undefined {
  const paths=containerPaths(page)
  const path=group.parent?paths.get(group.parent):[]
  if(!path||paths.has(group.id)||path.length>=maxDepth||
    stack(page).some(l=>l.locked&&group.parent&&inFolder(l,group.parent)))return
  const containers=[...(page.containers??[])]
  ensure(containers,path)
  containers.unshift(group)
  if(validContainers({...page,containers}))return {containers}
}
export function editContainer(page:Page,key:string,name:string,layout?:Flow,options?:FlowOptions):Partial<Page>|undefined {
  name=name.trim()
  const path=containerPaths(page).get(key)
  if(!path||!name||name.length>60||stack(page).some(l=>l.locked&&inFolder(l,key)))return
  const registered=[...(page.containers??[])]
  if(layout)ensure(registered,path)
  const containers=registered.map(c=>{
    if(c.id!==key)return c
    const {gap,align,...plain}=c
    return layout?{...plain,name,layout,...(gap===undefined?{}:{gap}),...(align===undefined?{}:{align}),...options}:{...plain,name,layout}
  })
  const layers=stack(page).map(l=>inFolder(l,key)
    ?withPath(l,pathOf(l).map(f=>f.id===key?{id:key,name}:f)):l)
  const result={containers:containers.length?containers:undefined,layers}
  if(!validContainers({...page,...result}))return
  return result
}
export function moveContainer(page:Page,source:MoveSource,target:string):Partial<Page>|undefined {
  const layers=stack(page), paths=containerPaths(page)
  const prefix=target?paths.get(target):[]
  const leaf=layers.find(l=>l.id===source.layer)
  const path=source.folder?paths.get(source.folder):leaf&&pathOf(leaf)
  if(!prefix||!path||prefix.some(f=>f.id===source.folder))return
  const depth=path.length-(source.folder?1:0)
  if((path[depth-1]?.id??'')===target)return
  const chosen=(l:Layer)=>source.folder?inFolder(l,source.folder):l.id===source.layer
  if(layers.some(l=>l.locked&&(chosen(l)||inFolder(l,target))))return
  const containers=[...(page.containers??[])]
  const index=containers.findIndex(c=>c.id===source.folder)
  if(index>=0){
    ensure(containers,prefix)
    containers[index]={...containers[index],parent:target||undefined}
  }
  const result:Partial<Page>={
    layers:layers.map(l=>chosen(l)?withPath(l,[...prefix,...pathOf(l).slice(depth)]):l),
    containers:containers.length?containers:undefined,
  }
  if(validContainers({...page,...result}))return result
}
export function withoutContainer(page:Page,key:string,dissolve=false) {
  const paths=containerPaths(page)
  const parent=paths.get(key)?.at(-2)?.id
  const result=page.containers?.filter(c=>dissolve?c.id!==key:!paths.get(c.id)?.some(f=>f.id===key))
    .map(c=>dissolve&&c.parent===key?{...c,parent}:c)
  return result?.length?result:undefined
}
export function reorderEmpty(page:Page,key:string,delta:number) {
  const list=[...(page.containers??[])]
  const index=list.findIndex(c=>c.id===key)
  if(index<0||!delta)return
  const step=delta>0?-1:1
  const layers=stack(page)
  for(let i=index+step;i>=0&&i<list.length;i+=step){
    if(list[i].parent!==list[index].parent||layers.some(l=>inFolder(l,list[i].id)))continue
    ;[list[i],list[index]]=[list[index],list[i]]
    return list
  }
}
