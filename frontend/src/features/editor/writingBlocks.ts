import { id, type Page } from '../projects/model.ts'
import { contrast } from '../brand/brand.ts'
import { content, revise, validTextRuns, type Layer } from '../layers/layers.ts'
import type { Scene } from '../rendering/scene.ts'

// Use the same block chooser as documents. The final artwork stores ordinary
// layers so it stays editable in Design, Video and earlier project readers.
export const paragraphKinds = ['paragraph','h2','h3','list','ordered','quote','callout','button'] as const
export const writingKinds = [...paragraphKinds,'image','table','divider','pagebreak'] as const
export type ParagraphKind = typeof paragraphKinds[number]
export type WritingKind = typeof writingKinds[number]

export function paragraphStyle(kind:ParagraphKind, page:Page):Partial<Layer> {
  const brand=page.brand
  const base={size:36,leading:1.4,face:brand?.font,italic:false,bold:false}
  switch(kind) {
    case 'h2':case 'h3':return {...base,face:brand?.heading??brand?.font,
      size:kind==='h2'?64:46,leading:1.16,bold:true}
    case 'quote':return {...base,italic:true,size:42,leading:1.3}
    case 'button':case 'callout':{
      const button=kind==='button'
      const paper=button?brand?.accent??'#126d61':brand?.paper??'#fff6d5'
      const dark=brand?.ink??'#172725',light=brand?.paper??'#ffffff'
      let ink=contrast(dark,paper)>=contrast(light,paper)?dark:light
      if(contrast(ink,paper)<4.5)ink=contrast('#000000',paper)>4.5?'#000000':'#ffffff'
      return {...base,bold:true,align:button?'center':'left',size:button?31:36,
        textBackground:paper,ink,
        padding:{left:.025,right:.025,top:.015,bottom:.015}}
    }
    default:return base
  }
}

// Prefer an open band below existing copy. Never reposition a template's
// existing text, photos, animation paths or decorative background.
export function writingTop(scene:Scene,height:number):number {
  const occupied=scene.items.filter(({l,raw})=>!l.hidden&&
    (l.kind==='image'||l.kind==='line'||l.kind==='text'&&(raw||!l.field)))
    .map(it=>[it.y/scene.h,(it.y+it.h)/scene.h]).sort((a,b)=>a[0]-b[0])
  const last=scene.items.filter(({l,raw})=>!l.hidden&&l.kind==='text'&&l.field!=='footer'&&raw.trim())
    .reduce((bottom,it)=>Math.max(bottom,(it.y+it.h)/scene.h+.024),.09)
  // Keep new paragraphs after the headline in reading order when possible.
  let y=.09
  for(const start of [last,.09]){
    y=start
    for(const [top,bottom] of occupied){
      if(top>y+height+.02)break
      y=Math.max(y,bottom+.024)
    }
    if(y+height<=.94)return y
  }
  return Math.max(0,.94-height)
}

export function writingLayer(kind:Exclude<WritingKind,'table'|'pagebreak'>,name:string,page:Page,scene:Scene,photo?:string):Layer {
  const image=kind==='image',divider=kind==='divider'
  const height=image ? .24 : divider ? .004 : kind==='h2' ? .1 : .075
  const frame={id:id(),name,x:.09,y:writingTop(scene,height),w:.82}
  if(image)return {...frame,kind:'image',h:height,photo,photoFit:'fit'}
  if(divider)return {...frame,id:'divider-'+frame.id,kind:'line',h:height,ink:page.brand?.accent}
  const prefix=kind==='list'?'• ':kind==='ordered'?'1. ':''
  return {...frame,kind:'text',en:prefix,fr:prefix,...paragraphStyle(kind,page)}
}

// Markers are plain text in both Design and exports. Enter continues the list,
// a second Enter ends it and Shift+Enter leaves the next line unmarked.
export function listBreak(raw:string,at:number) {
  const start=raw.slice(0,at).lastIndexOf('\n')+1
  const match=/^(•|(\d{1,4})\.) /.exec(raw.slice(start,at))
  if(!match)return
  if(start+match[0].length===at&&(!raw[at]||raw[at]==='\n'))return {from:start,text:''}
  return {from:at,text:'\n'+(match[2]?Number(match[2])+1+'. ':'• ')}
}

// Map each run through the changed line prefixes. A single large text
// replacement would throw away inline formatting on the middle lines.
export function styleBlock(page:Page,layer:Layer,lang:'en'|'fr',kind:ParagraphKind,name:string,previous?:ParagraphKind) {
  if(layer.locked||layer.kind!=='text')return
  const raw=content(page,layer,lang)
  const isList=kind==='list'||kind==='ordered'
  const remove=isList||previous==='list'||previous==='ordered'
  const before:number[]=[],after:number[]=[]
  let src=0,dst=0
  const text=raw.split('\n').map((line,index)=>{
    const marker=remove?line.match(/^(?:•|\d{1,4}\.) /)?.[0]??'':''
    const prefix=kind==='list'?'• ':kind==='ordered'?(index+1)+'. ':''
    const clean=line.slice(marker.length)
    for(let i=0;i<=line.length;i++){
      const offset=dst+prefix.length+Math.max(0,i-marker.length)
      before[src+i]=i===0?dst:offset
      after[src+i]=offset
    }
    src+=line.length+1
    dst+=prefix.length+clean.length+1
    return prefix+clean
  }).join('\n')
  if(text.length>4000)return
  const runs=(layer.runs?.[lang]??[]).map(r=>({...r,from:after[r.from],to:before[r.to]})).filter(r=>r.to>r.from)
  if(!validTextRuns(runs,text))return
  const patch=revise(page,layer,lang,text)
  const clear=previous==='button'||previous==='callout'?{
    textBackground:undefined,ink:undefined,padding:undefined,align:undefined,
  }:{}
  return {...patch,layers:patch.layers!.map(l=>l.id!==layer.id?l:{
    ...l,...clear,...paragraphStyle(kind,page),runs:{...layer.runs,[lang]:runs},
    name:!layer.field&&(!layer.name||previous)?name:layer.name,
  })}
}
