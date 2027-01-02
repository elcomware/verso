import type {Page,Locale,Format} from '../projects/model.ts'
import {validFormat} from '../projects/formats.ts'
import {channelFor} from './copy.ts'
import {matchingStyles} from './captionEdit.ts'
import type {Piece} from '../planner/socialSchedule.ts'

// Manual emphasis is local project metadata, scoped to the authored caption.
// It never changes the plain caption sent over a publishing adapter.
export type CaptionFormatting=Partial<Record<Locale,Record<string,Piece[]>>>
const key=(format:Format,channel?:string)=>channel?'channel:'+channel:'format:'+format
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length>0
function validScope(scope:string){
 const value=scope.slice(scope.indexOf(':')+1)
 return scope.startsWith('channel:')?channelFor(value)?.id===value:scope.startsWith('format:')&&validFormat(value)
}
function validPieces(v:unknown):v is Piece[]{
 return Array.isArray(v)&&v.length>0&&v.length<=1024&&v.every(p=>object(p)&&Object.keys(p).length===2&&
  ['bold','italic','underline','text'].includes(String(p.mark))&&typeof p.mark==='string'&&typeof p.text==='string'&&p.text.length>0&&p.text.length<=4000)&&
  v.some(p=>p.mark!=='text')&&v.map(p=>p.text).join('').length<=4000
}
export function validCaptionFormatting(v:unknown):v is CaptionFormatting{
 return object(v)&&Object.entries(v).every(([lang,scopes])=>
  (lang==='fr'||lang==='en')&&object(scopes)&&Object.keys(scopes).length<=64&&
  Object.entries(scopes).every(([scope,pieces])=>validScope(scope)&&validPieces(pieces)))
}
// Any edit from another tool can change the shared caption. Never apply
// stored marks to a different string, and preserve the underlying plain text.
export function captionFormattingFor(page:Page,lang:Locale,format:Format,channel:string|undefined,text:string){
 return matchingStyles(text,page.captionFormatting?.[lang]?.[key(format,channel)])
}
export function writeCaptionFormatting(page:Page,lang:Locale,format:Format,channel?:string,pieces?:Piece[]):Partial<Page>{
 const scopes={...page.captionFormatting?.[lang]}
 const id=key(format,channel)
 if(pieces?.length){
  if(!validPieces(pieces)||!validScope(id))throw Error('Invalid caption formatting')
  scopes[id]=pieces.map(p=>({...p}))
  if(Object.keys(scopes).length>64)throw Error('Too many formatted caption versions')
 }else delete scopes[id]
 const next={...page.captionFormatting}
 if(Object.keys(scopes).length)next[lang]=scopes
 else delete next[lang]
 return {captionFormatting:Object.keys(next).length?next:undefined}
}
