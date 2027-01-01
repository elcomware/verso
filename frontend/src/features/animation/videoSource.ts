/** Portable source identity. Never store filesystem paths or browser handles. */
export type VideoSource = {asset:string;seconds:number;name?:string;sha256?:string}
export const validSourceName=(value:unknown):value is string=>
  typeof value==='string'&&!!value.trim()&&[...value].length<=160&&!/[\p{Cc}\p{Cf}\\/:]/u.test(value)
export const validSourceDigest=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)
export function validVideoSource(source:VideoSource):boolean {
  return !!source&&typeof source==='object'&&!Array.isArray(source)&&
    Object.keys(source).every(k=>['asset','seconds','name','sha256'].includes(k))&&
    typeof source.asset==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(source.asset)&&
    Number.isFinite(source.seconds)&&source.seconds>=1&&source.seconds<=86400&&
    (source.name===undefined||validSourceName(source.name))&&
    (source.sha256===undefined||validSourceDigest(source.sha256))
}
// Old cuts may lack identity while a later reused cut holds checked metadata.
export function mergeVideoSource(source:VideoSource,other:VideoSource):VideoSource {
  if(source.asset!==other.asset)throw Error('Different video sources')
  if(source.sha256&&other.sha256&&source.sha256!==other.sha256)throw Error('Conflicting source checksums')
  const name=source.name||other.name,sha256=source.sha256||other.sha256
  return {...source,...(name?{name}:{}),...(sha256?{sha256}:{})}
}
export function sourceChecksum(project:{pages:readonly {timing?:{source?:VideoSource}}[]},asset:string):string|undefined {
  let expected:VideoSource|undefined
  for(const page of project.pages){
    const source=page.timing?.source
    if(source?.asset===asset)expected=expected?mergeVideoSource(expected,source):source
  }
  return expected?.sha256
}
