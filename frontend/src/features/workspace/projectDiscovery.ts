export const normalized = (text:string) => text.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()

// Match every query word against recorded list metadata. No project body,
// remote lookup, synthetic owner or access inference is involved.
export function matchesMetadata(query:string,fields:readonly (string|undefined)[]) {
  const terms=normalized(query).split(/\s+/).filter(Boolean)
  if(!terms.length)return true
  const haystack=fields.flatMap(field=>field?[normalized(field)]:[])
  return terms.every(term=>haystack.some(field=>field.includes(term)))
}

export function compareSavedDates(a:string,b:string,oldestFirst:boolean) {
  const left=Date.parse(a), right=Date.parse(b)
  if(!Number.isFinite(left)||!Number.isFinite(right))return Number(Number.isFinite(right))-Number(Number.isFinite(left))
  return (right-left)*(oldestFirst?-1:1)
}

// Only group the initial discoverable menu; query relevance stays ranked.
export function groupContiguously<T extends {group:string}>(items:T[]):T[]{
  const groups=new Map<string,T[]>()
  for(const item of items){
    if(!groups.has(item.group))groups.set(item.group,[])
    groups.get(item.group)!.push(item)
  }
  return [...groups.values()].flat()
}

// Map normalized search offsets back to authored text, including accents.
// No additional reads, indexing or inferred document contents.
export function matchedExcerpt(text:string,query:string){
  const line=text.trim()
  if(!query)return undefined
  let folded=''
  const starts:number[]=[],ends:number[]=[]
  let offset=0
  for(const character of line){
    const part=character.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    const end=offset+character.length
    if(!part && ends.length)ends[ends.length-1]=end
    for(let j=0;j<part.length;j++){starts.push(offset);ends.push(end)}
    folded+=part
    offset=end
  }
  const found=folded.indexOf(query)
  if(found<0)return undefined
  const first=starts[found],last=ends[found+query.length-1]
  const start=Math.max(0,first-45),end=Math.min(line.length,Math.max(last, start+152))
  return {before:(start?'…':'')+line.slice(start,first),match:line.slice(first,last),after:line.slice(last,end)+(end<line.length?'…':'')}
}
