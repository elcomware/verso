// Only IDs in the caller's currently entitled bundled catalogue can appear.
// Local collection metadata and recent selections never grant source rights.
const limit=15
function ids(value:unknown,allowed:ReadonlySet<string>,max=Infinity) {
  if(!Array.isArray(value))return []
  const found=new Set<string>()
  for(const id of value) {
    if(typeof id==='string'&&allowed.has(id))found.add(id)
    if(found.size>=max)break
  }
  return [...found]
}
export function photoShelfGroups(allowedIds:readonly string[],recent:unknown,collections:unknown) {
  const allowed=new Set(allowedIds)
  const groups:{id:string;name:string;items:string[]}[]=[]
  const seen=new Set<string>(), duplicate=new Set<string>()
  if(Array.isArray(collections))for(const row of collections) {
    if(!row||typeof row.id!=='string'||!row.id||row.id.length>160)continue
    if(seen.has(row.id))duplicate.add(row.id)
    seen.add(row.id)
    if(typeof row.name!=='string'||!row.name.trim()||row.name.length>64)continue
    const items=ids(row.items,allowed)
    if(items.length)groups.push({id:row.id,name:row.name,items})
  }
  return {recent:ids(recent,allowed,limit),collections:groups.filter(g=>!duplicate.has(g.id))}
}
export function nextPhotoRecent(value:unknown,chosen:string,allowedIds:readonly string[]) {
  const allowed=new Set(allowedIds)
  const recent=ids(value,allowed,limit)
  return allowed.has(chosen)?[chosen,...recent.filter(id=>id!==chosen)].slice(0,limit):recent
}
export function recentPhotoKey(workspace:string|undefined) {
  return workspace?workspace+'.studio-photo-recent-v1':undefined
}
