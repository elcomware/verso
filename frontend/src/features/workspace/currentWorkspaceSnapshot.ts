import {localNamespace,studioFetch} from '../../adapters/platform'
import {creativeLibrary} from '../../adapters/creativeLibrary'
import type {usePolicy} from '../../app/Policy'
import {type Brand,validBrand,sameBrand} from '../brand/brand'
import {type Kit,validProfile} from '../brand/kitProfile'
import {kitShelf} from '../brand/kitShelf'
import {builtInFaces} from '../typography/faces'
import {storage,included,backgroundIndex,photoAccess,mediaRule,type Preferences} from '../media/mediaStore'
import {library} from '../media/recordingLibrary'
import {prepareImage} from '../media/mediaFiles'
import {decodeTrack} from '../video/motionAudio'
import {localVideo} from '../video/clipPreview'
import {hash,jsonBytes,parseJSON,workspaceMediaType,projectMime} from '../../ports/archiveCodec'
import {foldersOf} from './workspaceFolders'
import {allowed,currentSnapshotProjects,inspectSnapshotProject,prepareSnapshotProject} from './workspaceBackup'
import {mediaPath,readWorkspaceSnapshot,sealWorkspaceSnapshot,snapshotProjectKey,localSnapshotScope,
  type SnapshotBrand,type SnapshotIndex,type SnapshotMedia,type MediaRef} from './workspaceSnapshot'

import {eligibleSnapshotImage,localSnapshotCreation} from './workspaceSnapshotEligibility'

type Rights=ReturnType<typeof usePolicy>
type Guard=()=>void
type Members=Record<string,{bytes:Uint8Array;type:string}>
const bounded=256<<20
const stable=(value:unknown):string=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)&&!(v instanceof Blob)?
  Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
function same(a:unknown,b:unknown){return stable(a)===stable(b)}
function portableBrand(b:Brand):Brand{
  if(!validBrand(b)||[b.font,b.heading,b.labelStyle?.face].some(f=>f!==undefined&&!builtInFaces.some(face=>face===f)))
    throw Error('Replace unavailable or local-only brand fonts before exporting.')
  return {name:b.name,logo:b.logo,accent:b.accent,ink:b.ink,paper:b.paper,font:b.font,
    ...(b.heading?{heading:b.heading}:{}),...(b.labelStyle?{labelStyle:{face:b.labelStyle.face,bold:b.labelStyle.bold}}:{}),
    ...(b.extraSwatches?.length?{extraSwatches:[...b.extraSwatches]}:{})}
}
function portableProfile(k:Kit,refs:Set<string>,omit:()=>void):Kit{
  if(!validProfile(k)||k.styles.some(s=>!builtInFaces.some(f=>f===s.face)))throw Error('Invalid brand profile or local-only font')
  return {brand:portableBrand(k.brand),wordmark:k.wordmark,variations:[...k.variations],
    ...(k.monochrome!==undefined?{monochrome:k.monochrome}:{}),...(k.primarySurface?{primarySurface:k.primarySurface}:{}),
    colors:k.colors.map(c=>({name:c.name,hex:c.hex,...(c.role?{role:c.role}:{})})),
    styles:k.styles.map(s=>({name:s.name,face:s.face,bold:s.bold,example:s.example})),
    rules:k.rules,tone:k.tone,rights:k.rights,
    ...(k.series?{series:structuredClone(k.series)}:{}),
    ...(k.photos?{photos:k.photos.filter(i=>{if(refs.has(i))return true;omit();return false})}:{})}
}
function strings(value:unknown):string[]{
  if(!Array.isArray(value)||!value.every(v=>typeof v==='string')||new Set(value).size!==value.length)throw Error('Invalid workspace references')
  return value
}
function readPrefs(scope:string):Preferences{
  const v=JSON.parse(localStorage.getItem(scope+'.studio-media-v1')??'{"saved":[],"collections":[]}')
  if(!v||!Array.isArray(v.collections))throw Error('Invalid media collections')
  return {saved:strings(v.saved),collections:v.collections.map((c:Preferences['collections'][number])=>{
    if(!c||typeof c.id!=='string'||typeof c.name!=='string')throw Error('Invalid media collection')
    return {id:c.id,name:c.name,items:strings(c.items)}
  })}
}
function previewBlob(src:string){
  const match=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+=*)$/.exec(src)
  if(!match||match[2].length>64*1024*1024)throw Error('Missing or invalid image preview')
  return new Blob([Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0))],{type:match[1]})
}
async function inspectMedia(blob:Blob){
  if(!workspaceMediaType(blob.type)||!blob.size)throw Error('Invalid workspace media')
  if(blob.type==='image/svg+xml'){
    await prepareImage(new File([blob],'original.svg',{type:blob.type}))
  }else if(blob.type.startsWith('image/')){
    const bitmap=await createImageBitmap(blob);bitmap.close()
  }else if(blob.type.startsWith('audio/')){
    await decodeTrack(new File([blob],'audio',{type:blob.type}))
  }else if(blob.type.startsWith('video/')){
    const video=await localVideo(new File([blob],'video',{type:blob.type}))
    URL.revokeObjectURL(video.src);video.removeAttribute('src');video.load()
  }else throw Error('Unsupported standalone workspace media')
}
async function captureLocal(scope:string,rights:Rights,check:Guard,projects:SnapshotIndex['projects']){
  check()
  const members:Members=Object.create(null),media:SnapshotMedia[]=[],brands:SnapshotBrand[]=[]
  let size=0,unverifiedMedia=0,unavailableReferences=0
  const omitted=()=>{unavailableReferences++}
  async function add(path:string,bytes:Uint8Array,type:string){
    check()
    if(Object.hasOwn(members,path)){
      if(members[path].type!==type||await hash(members[path].bytes)!==await hash(bytes))throw Error('Conflicting workspace content')
      return
    }
    if(!bytes.length||(size+=bytes.length)>bounded-1024*1024)throw Error('Workspace archive exceeds safe size')
    members[path]={bytes,type}
  }
  async function mediaRef(blob:Blob):Promise<MediaRef>{
    check()
    if(!(blob instanceof Blob)||!workspaceMediaType(blob.type)||!blob.size||blob.size>bounded)throw Error('Missing or damaged original')
    const bytes=new Uint8Array(await blob.arrayBuffer()),sha256=await hash(bytes)
    check()
    const ref={sha256,type:blob.type}
    await add(mediaPath(ref),bytes,ref.type)
    return ref
  }
  const creations=await library();check()
  const localIds=new Set(creations.filter(localSnapshotCreation).map(c=>c.id))
  for(const c of creations){
    check()
    if(!localIds.has(c.id)){unverifiedMedia++;continue}
    const {id,kind,provider,model,licence,format}=c.engine
    const pacing=c.pacing?{comma:c.pacing.comma,sentence:c.pacing.sentence,line:c.pacing.line,speed:c.pacing.speed,
      say:c.pacing.say.map(s=>({word:s.word,as:s.as}))}:undefined
    const parent=c.parent&&localIds.has(c.parent)?c.parent:undefined
    if(c.parent&&!parent)omitted()
    media.push({id:c.id,source:'generated',kind,name:c.file.name||model,category:'Generated',collection:'Generated',
      tags:'',credit:c.credit,rights:licence,original:await mediaRef(c.file),
      generation:{engine:{id,kind,provider,model,licence,format},prompt:c.prompt,created:c.created,...(parent?{parent}:{}),...(pacing?{pacing}:{})}})
  }
  const assets=await storage(scope);check()
  for(const a of assets){
    if(!eligibleSnapshotImage(a,localIds)){unverifiedMedia++;continue}
    if(!a.original)throw Error('Missing original: '+a.name)
    const original=await mediaRef(a.original),preview=await mediaRef(previewBlob(a.src))
    // Raw SVG originals are stored inertly as octet-stream on this device.
    // The archive identifies their actual type; their bytes remain unchanged.
    const vector=a.vectorSource?await mediaRef(new Blob([a.vectorSource],{type:'image/svg+xml'})):undefined
    if(a.digest&&a.digest!==(vector??original).sha256)throw Error('Image original changed: '+a.name)
    const generatedFrom=a.generatedFrom&&localIds.has(a.generatedFrom)?a.generatedFrom:undefined
    media.push({id:a.id,source:a.source==='My uploads'?'upload':'generated-image',kind:a.kind==='Photo'?'photo':'background',
      name:a.name,category:a.category,collection:a.collection,tags:a.tags,credit:a.credit??'',rights:a.rights??'',
      ...(a.creditNote?{creditNote:a.creditNote}:{}),...(a.origin?{origin:a.origin}:{}),...(generatedFrom?{generatedFrom}:{}),
      original,preview,...(vector?{vector}:{})})
  }
  const builtins=[...included,...backgroundIndex()].filter(a=>{const key=mediaRule(a);return !key||photoAccess(key).every(k=>rights.enabled(k))}).map(a=>a.id)
  const refs=new Set([...media.map(m=>m.id),...builtins])
  const keep=(ids:string[],valid:Set<string>)=>ids.filter(i=>{if(valid.has(i))return true;omitted();return false})
  const response=await studioFetch('/api/kits',{cache:'no-store'})
  if(!response.ok)throw Error('Cannot read brand library')
  const kits:{brand:Brand|null;packs:unknown[]}=await response.json()
  if(!kits||!Array.isArray(kits.packs))throw Error('Invalid brand library')
  check()
  if(kits.brand){
    const path='brands/default.json',b=portableBrand(kits.brand)
    const raw=localStorage.getItem('studio-brand-palette-v1-'+scope)
    const extended=raw?JSON.parse(raw) as Kit:undefined
    const profile=extended&&validProfile(extended)&&sameBrand(extended.brand,kits.brand)?portableProfile(extended,refs,omitted):undefined
    await add(path,jsonBytes({brand:b,...(profile?{profile}:{})}),'application/json')
    brands.push({id:'default',kind:'default',name:b.name,revision:0,path})
  }
  for(const row of await kitShelf(scope,validProfile)){
    check()
    const path='brands/'+row.id+'.json',profile=portableProfile(row.kit,refs,omitted)
    await add(path,jsonBytes(profile),'application/json')
    brands.push({kind:'profile',id:row.id,name:profile.brand.name,revision:row.revision,path})
  }
  const excludedPacks=kits.packs.length+(await creativeLibrary(scope,check).list()).length
  const prefs=readPrefs(scope),projectKeys=new Set(projects.map(snapshotProjectKey))
  const rawPins=strings(JSON.parse(localStorage.getItem(scope+'.stars')??'[]'))
  const folders=foldersOf(scope).map(f=>({id:f.id,name:f.name,items:keep(f.items,projectKeys),...(f.parent?{parent:f.parent}:{}),...(f.colour?{colour:f.colour}:{})}))
  const collections=prefs.collections.map(c=>({...c,items:keep(c.items,refs)}))
  const pins=keep(rawPins,projectKeys),mediaPins=keep(prefs.saved,refs)
  const metadata={brands:brands.sort((a,b)=>a.id.localeCompare(b.id)),media:media.sort((a,b)=>a.id.localeCompare(b.id)),
    builtins:builtins.sort(),folders,collections,pins,mediaPins,excludedPacks,unverifiedMedia,unavailableReferences}
  const signature=stable({metadata,files:await Promise.all(Object.keys(members).sort().map(async path=>[path,members[path].type,await hash(members[path].bytes)]))})
  check()
  return {metadata,members,signature}
}

// Validate the full current copy before offering download; same routines
// will be reused by the future staged local restore (not yet exposed).
export async function inspectCurrentWorkspace(file:Blob,check:Guard){
  const result=await readWorkspaceSnapshot(file,check)
  const {index,files,budget}=result
  for(const row of index.projects){
    await inspectSnapshotProject(row,new Blob([new Uint8Array(files[row.path])],{type:projectMime}),budget,check)
  }
  await inspectSnapshotLibrary(result,check)
  return result
}
async function inspectSnapshotLibrary(result:Awaited<ReturnType<typeof readWorkspaceSnapshot>>,check:Guard){
  const {index,files}=result
  const bundled=new Set([...included,...backgroundIndex()].map(a=>a.id))
  if(!index.builtins.every(id=>bundled.has(id)))throw Error('Unavailable built-in media')
  const refs=new Set([...index.media.map(m=>m.id),...index.builtins])
  const deny=()=>{throw Error('Unreferenced brand photograph')}
  for(const entry of index.brands){
    const data=parseJSON(files[entry.path])
    if(entry.kind==='default'){
      const brand=portableBrand(data.brand),profile=data.profile?portableProfile(data.profile,refs,deny):undefined
      if(entry.name!==brand.name||!same(data,{brand,...(profile?{profile}:{})})||profile&&!sameBrand(brand,profile.brand))
        throw Error('Invalid default brand')
      for(const src of [brand.logo,...(profile?[...profile.variations,profile.monochrome??'']:[])])if(src)await inspectMedia(previewBlob(src))
    }else{
      const profile=portableProfile(data,refs,deny)
      if(entry.name!==profile.brand.name||!same(data,profile))throw Error('Invalid brand profile')
      for(const src of [profile.brand.logo,...profile.variations,profile.monochrome??''])if(src)await inspectMedia(previewBlob(src))
    }
    check()
  }
  const generated=index.media.filter(a=>a.source==='generated')
  const localIds=new Set(generated.map(a=>a.id))
  if(generated.length>40||generated.reduce((n,a)=>n+files[mediaPath(a.original)].length,0)>128*1024*1024||
    generated.some(a=>!a.generation||!localSnapshotCreation({engine:a.generation.engine})||
      !!a.generation.parent&&!localIds.has(a.generation.parent)))throw Error('Invalid local generation library')
  for(const asset of index.media)if(asset.source!=='generated'){
    const source=asset.source==='upload'?'My uploads':'Generated'
    if(!asset.preview||!['image/jpeg','image/png','image/webp'].includes(asset.preview.type)||
      !eligibleSnapshotImage({source,rights:asset.rights,origin:asset.origin,generatedFrom:asset.generatedFrom},localIds))
      throw Error('Invalid local image provenance or preview')
  }
  const seen=new Set<string>()
  for(const asset of index.media)for(const r of [asset.original,asset.preview,asset.vector]){
    if(!r||seen.has(r.sha256))continue
    seen.add(r.sha256)
    await inspectMedia(new Blob([new Uint8Array(files[mediaPath(r)])],{type:r.type}));check()
  }
}
export async function prepareCurrentWorkspaceRestore(file:Blob,check:Guard){
  const result=await readWorkspaceSnapshot(file,check)
  const {index,files,budget}=result
  const projects: {source:SnapshotIndex['projects'][number];entry:Awaited<ReturnType<typeof prepareSnapshotProject>>}[]=[]
  for(const row of index.projects){
    const entry=await prepareSnapshotProject(row,new Blob([new Uint8Array(files[row.path])],{type:projectMime}),budget,check)
    projects.push({source:row,entry})
  }
  await inspectSnapshotLibrary(result,check)
  const manifest=await hash(new Uint8Array(await file.arrayBuffer()));check()
  return {...result,projects,manifest}
}
export async function currentWorkspaceSnapshot(scope:string,rights:Rights,guard:Guard){
  const check=()=>{guard();if(scope!==localNamespace()||!localSnapshotScope(scope)||rights.signedIn||!allowed(rights)||!rights.can('projects.write')||!rights.can('assets.write'))throw Error('Workspace unavailable')}
  check()
  const captured=await currentSnapshotProjects(scope,rights,check)
  const local=await captureLocal(scope,rights,check,captured.projects)
  const {excludedPacks,unverifiedMedia,unavailableReferences,...meta}=local.metadata
  const index:SnapshotIndex={schema:1,created:Date.now(),projects:captured.projects,...meta,
    omitted:{excludedPacks,unverifiedMedia,unavailableReferences,restrictedProjects:captured.restricted,deletedProjects:captured.deleted}}
  const file=await sealWorkspaceSnapshot(index,{...captured.members,...local.members},check)
  await inspectCurrentWorkspace(file,check)
  await captured.recheck()
  const current=await captureLocal(scope,rights,check,captured.projects)
  if(current.signature!==local.signature)throw Error('Workspace library changed. Try again.')
  await captured.recheck()
  check()
  return {file,index}
}
