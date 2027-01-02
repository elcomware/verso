import {hash,jsonBytes,parseJSON,projectMime,workspaceMediaType,type InventoryRow,type Payload} from '../../ports/archiveCodec.ts'
import {seal,unpack,type Budget} from '../../ports/nativeFiles.ts'

// Deliberately narrow workspace content index. Never accept a raw database,
// localStorage dump, session record, arbitrary provider config or role grant.
export type SnapshotProject={id:string;kind:'visual'|'article'|'book';name:string;revision:number;path:string}
export type SnapshotBrand={id:string;kind:'default'|'profile';name:string;revision:number;path:string}
export type MediaRef={sha256:string;type:string}
export type SnapshotGeneration={engine:{id:string;kind:'image'|'video'|'audio'|'voice';provider:string;model:string;licence:string;format:string};prompt:string;created:number;parent?:string;pacing?:{comma:number;sentence:number;line:number;speed:number;say:{word:string;as:string}[]}}
export type SnapshotMedia={
  id:string;source:'upload'|'generated'|'generated-image';kind:'photo'|'background'|'image'|'video'|'audio'|'voice'
  name:string;category:string;collection:string;tags:string;credit:string;rights:string;creditNote?:string;origin?:string;generatedFrom?:string
  original:MediaRef;preview?:MediaRef;vector?:MediaRef;generation?:SnapshotGeneration
}
export type SnapshotFolder={id:string;name:string;items:string[];parent?:string;colour?:string}
export type SnapshotCollection={id:string;name:string;items:string[]}
export type SnapshotIndex={
  schema:1;created:number;projects:SnapshotProject[];brands:SnapshotBrand[];media:SnapshotMedia[]
  folders:SnapshotFolder[];pins:string[];collections:SnapshotCollection[];builtins:string[];mediaPins:string[]
  omitted:{excludedPacks:number;restrictedProjects:number;unverifiedMedia:number;deletedProjects:number;unavailableReferences:number}
}
type Member={bytes:Uint8Array;type:string}
type Members=Record<string,Member>
type Guard=()=>void
const maxBytes=256<<20
const shortID=(v:unknown):v is string=>typeof v==='string'&&/^[\w-]{1,64}$/.test(v)
const libraryID=(v:unknown):v is string=>typeof v==='string'&&/^[\w.:/-]{1,160}$/.test(v)
const digest=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
const integer=(v:unknown,min=0):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min
const text=(v:unknown,max:number,required=false):v is string=>typeof v==='string'&&v.length<=max&&(!required||!!v.trim())&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(v)
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
function shape(v:unknown,required:readonly string[],optional:readonly string[]=[]):v is Record<string,unknown>{
  return obj(v)&&required.every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>required.includes(k)||optional.includes(k))
}
function rows<T>(value:unknown,max:number,valid:(v:unknown)=>v is T):value is T[]{
  return Array.isArray(value)&&value.length<=max&&value.every(valid)
}
const unique=<T>(values:readonly T[])=>new Set(values).size===values.length
const name=(v:unknown):v is string=>text(v,200,true)
function project(v:unknown):v is SnapshotProject{
  return shape(v,['id','kind','name','revision','path'])&&shortID(v.id)&&
    typeof v.kind==='string'&&['visual','article','book'].includes(v.kind)&&name(v.name)&&integer(v.revision,1)&&v.path==='projects/'+v.id+'.verso'
}
function brand(v:unknown):v is SnapshotBrand{
  return shape(v,['id','kind','name','revision','path'])&&shortID(v.id)&&name(v.name)&&
    (v.kind==='default'?v.id==='default'&&v.revision===0:v.kind==='profile'&&v.id!=='default'&&integer(v.revision,1))&&
    v.path==='brands/'+v.id+'.json'
}
function ref(v:unknown):v is MediaRef{
  return shape(v,['sha256','type'])&&digest(v.sha256)&&workspaceMediaType(v.type)
}
function generation(v:unknown):v is SnapshotGeneration{
  return shape(v,['engine','prompt','created'],['parent','pacing'])&&shape(v.engine,['id','kind','provider','model','licence','format'])&&
    libraryID(v.engine.id)&&typeof v.engine.kind==='string'&&['image','video','audio','voice'].includes(v.engine.kind)&&
    [v.engine.provider,v.engine.model,v.engine.format].every(s=>text(s,200,true))&&text(v.engine.licence,6000,true)&&
    text(v.prompt,20000)&&integer(v.created,1)&&(v.parent===undefined||libraryID(v.parent))&&
    (v.pacing===undefined||pacing(v.pacing))
}
function pacing(v:unknown){
  return shape(v,['comma','sentence','line','speed','say'])&&
    [v.comma,v.sentence,v.line].every(n=>integer(n)&&n<=120000)&&
    typeof v.speed==='number'&&Number.isFinite(v.speed)&&v.speed>=.25&&v.speed<=4&&
    Array.isArray(v.say)&&v.say.length<=100&&v.say.every(s=>shape(s,['word','as'])&&text(s.word,200,true)&&text(s.as,200,true))
}
function media(v:unknown):v is SnapshotMedia{
  return shape(v,['id','source','kind','name','category','collection','tags','credit','rights','original'],['preview','vector','generation','creditNote','origin','generatedFrom'])&&
    libraryID(v.id)&&name(v.name)&&text(v.category,200)&&text(v.collection,200)&&text(v.tags,2000)&&text(v.credit,6000)&&
    text(v.rights,6000)&&(v.creditNote===undefined||text(v.creditNote,6000))&&
    (v.origin===undefined||text(v.origin,200))&&(v.generatedFrom===undefined||libraryID(v.generatedFrom))&&ref(v.original)&&
    (v.preview===undefined||(ref(v.preview)&&v.preview.type.startsWith('image/')))&&
    (v.vector===undefined||(ref(v.vector)&&v.vector.type==='image/svg+xml'))&&
    (typeof v.kind==='string'&&((v.source==='upload'||v.source==='generated-image')?['photo','background'].includes(v.kind)&&v.generation===undefined&&v.original.type.startsWith('image/'):
      v.source==='generated'&&['image','video','audio','voice'].includes(v.kind)&&generation(v.generation)&&
      v.generation.engine.kind===v.kind&&v.original.type.startsWith((v.kind==='voice'?'audio':v.kind)+'/')))
}
function folder(v:unknown):v is SnapshotFolder{
  return shape(v,['id','name','items'],['parent','colour'])&&shortID(v.id)&&name(v.name)&&
    rows(v.items,256,libraryID)&&unique(v.items)&&(v.parent===undefined||shortID(v.parent))&&
    (v.colour===undefined||text(v.colour,64))
}
function collection(v:unknown):v is SnapshotCollection{
  return shape(v,['id','name','items'])&&libraryID(v.id)&&name(v.name)&&rows(v.items,512,libraryID)&&unique(v.items)
}
export function snapshotProjectKey(p:SnapshotProject){return p.kind==='visual'?p.id:'document:'+p.id}
export const mediaPath=(r:MediaRef)=>'media/'+r.sha256
// Whole-workspace copy is initially local-only, never a bulk export of a remote membership.
export const localSnapshotScope=(scope:string)=>/^social-studio\.device(?:\.google\.[a-f0-9]{32})?(?:\.organisation\.[a-f0-9]{32})?$/.test(scope)
export function validSnapshotIndex(v:unknown):v is SnapshotIndex{
  if(!shape(v,['schema','created','projects','brands','media','folders','pins','collections','builtins','mediaPins','omitted'])||v.schema!==1||
    !integer(v.created,1)||!rows(v.projects,256,project)||!rows(v.brands,32,brand)||!rows(v.media,256,media)||
    !rows(v.folders,256,folder)||!rows(v.pins,256,libraryID)||!rows(v.collections,128,collection)||
    !rows(v.builtins,256,libraryID)||!rows(v.mediaPins,512,libraryID)||
    !shape(v.omitted,['excludedPacks','restrictedProjects','unverifiedMedia','deletedProjects','unavailableReferences'])||
    !Object.values(v.omitted).every(c=>integer(c)&&c<=10000000))return false
  const p=new Set(v.projects.map(snapshotProjectKey)),m=new Set(v.media.map(a=>a.id)),f=new Map(v.folders.map(a=>[a.id,a]))
  if(p.size!==v.projects.length||!unique(v.projects.map(a=>a.path))||m.size!==v.media.length||f.size!==v.folders.length||
    !unique(v.brands.map(a=>a.id))||!unique(v.collections.map(a=>a.id))||!unique(v.pins)||
    !v.pins.every(i=>p.has(i))||!unique(v.builtins)||!unique(v.mediaPins)||v.builtins.some(i=>m.has(i)))return false
  const library=new Set([...m,...v.builtins])
  if(!v.collections.every(c=>c.items.every(i=>library.has(i)))||!v.mediaPins.every(i=>library.has(i)))return false
  const assigned=new Set<string>()
  for(const x of v.folders){
    const seen=new Set<string>();let cursor:SnapshotFolder|undefined=x
    while(cursor){
      if(seen.has(cursor.id)||seen.size>=8)return false
      seen.add(cursor.id)
      if(cursor.parent&&!f.has(cursor.parent))return false
      cursor=cursor.parent?f.get(cursor.parent):undefined
    }
    for(const i of x.items){if(!p.has(i)||assigned.has(i))return false;assigned.add(i)}
  }
  if(!v.media.every(a=>(!a.generation?.parent||m.has(a.generation.parent))&&(!a.generatedFrom||m.has(a.generatedFrom))))return false
  // Two resources may share identical bytes, but cannot disagree on MIME.
  try{expectedSnapshotMembers(v as SnapshotIndex)}catch{return false}
  return true
}
function expectedSnapshotMembers(index:SnapshotIndex){
  const expected=new Map<string,string>()
  for(const p of index.projects)expected.set(p.path,projectMime)
  for(const b of index.brands)expected.set(b.path,'application/json')
  for(const m of index.media)for(const r of [m.original,m.preview,m.vector]){
    if(!r)continue
    const path=mediaPath(r),previous=expected.get(path)
    if(previous&&previous!==r.type)throw Error('Conflicting media type')
    expected.set(path,r.type)
  }
  if(expected.size>1021)throw Error('Too many workspace resources')
  return expected
}
export async function sealWorkspaceSnapshot(value:SnapshotIndex,members:Members,guard:Guard){
  guard()
  if(!validSnapshotIndex(value))throw Error('Invalid workspace content index')
  const index=structuredClone(value),expected=expectedSnapshotMembers(index)
  if(Object.keys(members).length!==expected.size)throw Error('Workspace resources changed')
  const payload:Payload=Object.create(null),inventory:InventoryRow[]=[]
  let total=0
  async function add(path:string,bytes:Uint8Array,type:string){
    guard()
    if(!(bytes instanceof Uint8Array)||!bytes.length||(total+=bytes.length)>maxBytes-1024*1024)throw Error('Workspace snapshot exceeds safe size')
    const copy=new Uint8Array(bytes),sha256=await hash(copy)
    guard()
    if(path.startsWith('media/')&&path!==mediaPath({sha256,type}))throw Error('Workspace media changed')
    payload[path]=copy;inventory.push({path,sha256,size:copy.length,type})
  }
  for(const [path,type] of expected){
    const member=members[path]
    if(!Object.hasOwn(members,path)||!member||member.type!==type)throw Error('Missing or damaged workspace resource')
    await add(path,member.bytes,type)
  }
  await add('workspace.json',jsonBytes(index),'application/json')
  const file=await seal('workspace',{scope:'local-workspace-copy'},payload,inventory)
  guard()
  return file
}
// Structural preflight only. The caller must subsequently run the normal
// project, brand and media domain validators, using this same nested budget,
// before allocating or writing a new workspace. No storage side effects.
export async function readWorkspaceSnapshot(file:Blob,guard:Guard,budget:Budget={bytes:maxBytes,entries:1024}){
  guard()
  const opened=await unpack(file,'workspace',budget)
  guard()
  const index= parseJSON(opened.files['workspace.json'])
  if(!validSnapshotIndex(index))throw Error('Invalid workspace content index')
  const expected=expectedSnapshotMembers(index)
  expected.set('workspace.json','application/json')
  if(expected.size!==opened.info.files.length||opened.info.files.some((row:InventoryRow)=>expected.get(row.path)!==row.type))
    throw Error('Unreferenced or missing workspace resource')
  return {index,files:opened.files,budget:opened.budget}
}
