// Read-only metadata projection. Stable references go back to their owning
// native view; the index never grants reuse, downloads, or copies anything.
export type PackDiscoveryTarget = {revision:string;id:string;digest:string}
type ImageInput = {id:string;title:string;kind:'Photo'|'Background';source:string;evidence:string;preview:string;allowed:boolean}
type RowBase={key:string;title:string;kind:'image'|'video'|'audio';source:string;evidence:string}
export type DiscoveryRow=RowBase & (
  {owner:'image';ref:{id:string};preview:string} |
  {owner:'recording';ref:{id:string;kind:'video'|'audio'|'voice'};terms:string} |
  {owner:'catalogue';ref:PackDiscoveryTarget;terms:string}
)
const id=(s:unknown):s is string=>typeof s==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,160}$/.test(s)
const digest=(s:unknown):s is string=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
const text=(s:unknown,size=200):s is string=>typeof s==='string'&&!!s.trim()&&s.length<=size&&!/[\x00-\x1f\x7f]/.test(s)
function unique<T>(items:readonly T[],key:(v:T)=>string):T[]{
  const counts=new Map<string,number>()
  for(const a of items)counts.set(key(a),(counts.get(key(a))??0)+1)
  return items.filter(a=>counts.get(key(a))===1)
}
export function imageRows(items:readonly ImageInput[]):DiscoveryRow[]{
  return unique(items,a=>a.id).filter(a=>a.allowed&&id(a.id)&&text(a.title)&&!!a.preview)
    .map(a=>({owner:'image',key:JSON.stringify(['image',a.id]),ref:{id:a.id},kind:'image',title:a.title,
      source:a.source,evidence:a.evidence,preview:a.preview}))
}
const audioMime=new Set(['audio/wav','audio/ogg','audio/flac','audio/mpeg','audio/mp4','audio/webm'])
const videoMime=new Set(['video/mp4','video/webm'])
export function recordingRow(raw:unknown,fr:boolean,video:boolean,audio:boolean):DiscoveryRow|undefined{
  if(!raw||typeof raw!=='object')return
  const a=raw as {id?:unknown;created?:unknown;file?:unknown;engine?:Record<string,unknown>;providerRights?:unknown}
  const e=a.engine
  if(!id(a.id)||!e||!text(e.model)||!text(e.provider)||!text(e.licence,600)||!Number.isFinite(a.created)||
    !(a.file instanceof Blob)||a.file.size<1||a.file.size>128*1024*1024)return
  if(e.kind!=='video'&&e.kind!=='audio'&&e.kind!=='voice')return
  if(e.kind==='video'?(!video||!videoMime.has(a.file.type)):(!audio||!audioMime.has(a.file.type)))return
  const created=new Date(a.created as number)
  if(!Number.isFinite(created.getTime()))return
  return {owner:'recording',key:JSON.stringify(['recording',a.id]),ref:{id:a.id,kind:e.kind},
    title:e.model+' · '+created.toLocaleString(fr?'fr':'en',{dateStyle:'short',timeStyle:'short'}),
    kind:e.kind==='video'?'video':'audio',source:e.provider,terms:e.licence,
    evidence:a.providerRights?(fr?'Conditions fournisseur à vérifier':'Provider terms to verify'):
      (fr?'Conditions moteur à vérifier':'Engine terms to verify')}
}
export function catalogueRows(raw:unknown,fr:boolean):DiscoveryRow[]{
  if(!raw||typeof raw!=='object')return []
  const source=(raw as {packs?:unknown}).packs
  if(!Array.isArray(source)||source.length>41)return []
  const packs=unique(source.filter(p=>p&&typeof p==='object'),p=>String(p.revision))
  const out:DiscoveryRow[]=[]
  for(const p of packs){
    if(!id(p.id)||!digest(p.revision)||!Number.isSafeInteger(p.version)||p.version<1||
      !['bundled','signed'].includes(p.origin)||!text(p.name)||!text(p.french)||!text(p.rights,600)||!text(p.rightsFr,600)||
      !Array.isArray(p.items)||p.items.length>250)continue
    for(const a of unique(p.items.filter((v:unknown)=>v&&typeof v==='object'),(v:any)=>String(v.id))){
      if(!id(a.id)||!digest(a.digest)||!text(a.name)||!text(a.french)||!['image/jpeg','video/mp4','audio/wav'].includes(a.mime))continue
      out.push({owner:'catalogue',key:JSON.stringify(['catalogue',p.revision,a.id]),ref:{revision:p.revision,id:a.id,digest:a.digest},
        title:fr?a.french:a.name,kind:a.mime==='image/jpeg'?'image':a.mime==='video/mp4'?'video':'audio',
        source:(fr?p.french:p.name)+' · v'+p.version,
        evidence:p.origin==='signed'?(fr?'Catalogue signé · aperçu':'Signed catalogue · preview'):(fr?'Catalogue intégré · aperçu':'Bundled catalogue · preview'),
        terms:fr?p.rightsFr:p.rights})
    }
  }
  return out
}
export function filterDiscovery(rows:readonly DiscoveryRow[],kind:string,owner:string,query:string){
  const words=query.trim().toLowerCase().split(/\s+/)
  const matches=rows.filter(row=>(!kind||row.kind===kind)&&(!owner||row.owner===owner)&&
    words.every(word=>[row.title,row.source,row.evidence,row.kind].join(' ').toLowerCase().includes(word)))
  if(owner)return matches
  // A mixed first page should show the real owners, not hide recordings and
  // catalogue entries after dozens of image rows. Preserve each owner's order.
  const groups=['image','recording','catalogue'].map(source=>matches.filter(row=>row.owner===source))
  const result:DiscoveryRow[]=[]
  for(let i=0;i<Math.max(...groups.map(group=>group.length));i++)
    for(const group of groups)if(group[i])result.push(group[i])
  return result
}
