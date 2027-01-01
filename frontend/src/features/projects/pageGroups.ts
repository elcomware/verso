// Page order is the real timeline/export order. Membership never sorts it.
export type OutlineGroup={id:string;name:string}
export type GroupedPage={id:string;outlineGroups?:OutlineGroup[]}
export const maxGroupDepth=4
export const groupPath=(page:GroupedPage)=>page.outlineGroups??[]
const validId=(v:unknown)=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(v)
export const validGroupName=(v:unknown):v is string=>typeof v==='string'&&!!v.trim()&&v===v.trim()&&
  !/\p{Cc}/u.test(v)&&new TextEncoder().encode(v).length<=80
const same=(a:OutlineGroup[],b:OutlineGroup[])=>a.length===b.length&&a.every((g,i)=>g.id===b[i].id)
const includes=(a:OutlineGroup[],b:OutlineGroup[])=>a.length>=b.length&&b.every((g,i)=>a[i].id===g.id)
export function validPageGroups(pages:unknown[],schema=2){
  const registry=new Map<string,{name:string;parent:string}>()
  for(const page of pages){
    if(!page||typeof page!=='object')return false
    const path=(page as GroupedPage).outlineGroups
    if(path===undefined)continue
    if(schema!==2||!Array.isArray(path)||!path.length||path.length>maxGroupDepth)return false
    const seen=new Set<string>()
    for(let i=0;i<path.length;i++){
      const g=path[i]
      if(!g||!validId(g.id)||!validGroupName(g.name)||seen.has(g.id))return false
      const parent=JSON.stringify(path.slice(0,i).map(p=>p.id))
      const old=registry.get(g.id)
      if(old&&(old.name!==g.name||old.parent!==parent))return false
      registry.set(g.id,{name:g.name,parent})
      seen.add(g.id)
    }
  }
  return true
}
export function groupsOf(pages:GroupedPage[]){
  const result=new Map<string,{path:OutlineGroup[];indices:number[]}>()
  pages.forEach((p,i)=>groupPath(p).forEach((g,n)=>{
    const found=result.get(g.id)
    if(found)found.indices.push(i)
    else result.set(g.id,{path:groupPath(p).slice(0,n+1),indices:[i]})
  }))
  return result
}
export function withGroupPath<T extends GroupedPage>(page:T,path:OutlineGroup[]):T{
  const {outlineGroups:_,...rest}=page
  return (path.length?{...rest,outlineGroups:path.map(g=>({...g}))}:rest) as T
}
export const contiguous=(indices:number[])=>indices.every((n,i)=>n===indices[0]+i)
function lastIndex<T>(items:T[],test:(item:T)=>boolean){for(let n=items.length-1;n>=0;n--)if(test(items[n]))return n;return -1}
function assigned<T extends GroupedPage>(pages:T[],pageId:string,path:OutlineGroup[]):T[]|undefined{
  const at=pages.findIndex(p=>p.id===pageId)
  if(at<0||path.length>maxGroupDepth)return undefined
  const old=groupPath(pages[at])
  if(same(old,path))return undefined
  const next=pages.slice(),member=withGroupPath(next[at],path)
  if(includes(old,path)&&old.length>path.length){
    const child=old.slice(0,path.length+1)
    const end=lastIndex(pages,p=>includes(groupPath(p),child))
    next.splice(at,1);next.splice(end,0,member)
  }else if(includes(path,old)){
    // A root member entering an existing folder moves to its end.
    const end=lastIndex(pages,p=>includes(groupPath(p),path))
    if(end>=0){next.splice(at,1);next.splice(end<at?end+1:end,0,member)}
    else next[at]=member
  }else{
    const end=path.length?lastIndex(pages,p=>includes(groupPath(p),path)):pages.length-1
    next.splice(at,1);next.splice(end<at?end+1:end,0,member)
  }
  return validPageGroups(next)?next:undefined
}
export function movePageToGroup<T extends GroupedPage>(pages:T[],pageId:string,groupId:string):T[]|undefined{
  const path=groupId?groupsOf(pages).get(groupId)?.path:[]
  return path?assigned(pages,pageId,path):undefined
}
export function createPageGroup<T extends GroupedPage>(pages:T[],pageId:string,parentId:string,group:OutlineGroup):T[]|undefined{
  const registry=groupsOf(pages),parent=parentId?registry.get(parentId)?.path:[]
  if(!parent||parent.length>=maxGroupDepth||registry.has(group.id)||!validId(group.id)||!validGroupName(group.name))return undefined
  const member=pages.find(p=>p.id===pageId)
  if(!member)return undefined
  const path=[...parent,group]
  if(same(groupPath(member),parent)){
    const next=pages.map(p=>p.id===pageId?withGroupPath(p,path):p)
    return validPageGroups(next)?next:undefined
  }
  const placed=movePageToGroup(pages,pageId,parentId)
  return placed?.map(p=>p.id===pageId?withGroupPath(p,path):p)
}
export function renamePageGroup<T extends GroupedPage>(pages:T[],id:string,name:string):T[]|undefined{
  const group=groupsOf(pages).get(id)
  if(!group||!validGroupName(name)||group.path.at(-1)?.name===name)return undefined
  return pages.map(p=>groupPath(p).some(g=>g.id===id)?withGroupPath(p,groupPath(p).map(g=>g.id===id?{...g,name}:g)):p)
}
export function ungroupPages<T extends GroupedPage>(pages:T[],id:string):T[]|undefined{
  if(!groupsOf(pages).has(id))return undefined
  return pages.map(p=>groupPath(p).some(g=>g.id===id)?withGroupPath(p,groupPath(p).filter(g=>g.id!==id)):p)
}
export function movePageGroup<T extends GroupedPage>(pages:T[],id:string,delta:-1|1):T[]|undefined{
  const group=groupsOf(pages).get(id)
  if(!group||!contiguous(group.indices))return undefined
  const first=group.indices[0],last=group.indices.at(-1)!,parent=group.path.slice(0,-1)
  const neighbour=delta<0?first-1:last+1
  if(neighbour<0||neighbour>=pages.length||!includes(groupPath(pages[neighbour]),parent))return undefined
  const sibling=groupPath(pages[neighbour]).slice(0,group.path.length)
  const indices=sibling.length===parent.length?[neighbour]:pages.flatMap((p,n)=>includes(groupPath(p),sibling)?[n]:[])
  if(!contiguous(indices))return undefined
  const a=indices[0],b=indices.at(-1)!
  return delta<0&&b===first-1?[...pages.slice(0,a),...pages.slice(first,last+1),...pages.slice(a,b+1),...pages.slice(last+1)]:
    delta>0&&a===last+1?[...pages.slice(0,first),...pages.slice(a,b+1),...pages.slice(first,last+1),...pages.slice(b+1)]:undefined
}
export function moveGroupInto<T extends GroupedPage>(pages:T[],id:string,parentId:string):T[]|undefined{
  const registry=groupsOf(pages),g=registry.get(id),parent=parentId?registry.get(parentId)?.path:[]
  if(!g||!parent||parent.some(p=>p.id===id)||same(g.path.slice(0,-1),parent))return undefined
  const memberIndices=new Set(g.indices)
  const moved=pages.filter((_,n)=>memberIndices.has(n)).map(p=>withGroupPath(p,[...parent,...groupPath(p).slice(g.path.length-1)]))
  const rest=pages.filter((_,n)=>!memberIndices.has(n))
  const end=parent.length?lastIndex(rest,p=>includes(groupPath(p),parent)):rest.length-1
  rest.splice(end+1,0,...moved)
  return validPageGroups(rest)?rest:undefined
}
