import {formatInfo,type Project} from '../projects/model'
import {compose,drawScene} from '../rendering/scene'
import {load,paint,renderBlob} from '../rendering/render'
import {legacyMark} from '../brand/legacyMarks'
import {prepareWatermark} from '../export/watermark'
import type {Plan} from '../plans/plans'
import {validPrototype,type Frame,type Interaction} from './model'

export type Part={
  x:number;y:number;w:number;h:number;angle:number
  label:string;text?:string;image?:string;to?:number
  role?:Interaction['role'];pin?:Interaction['pin'];hover?:Interaction['hover']
  ink:string;size:number;bold:boolean;align:string
}
export type Sheet={label:string;layout:Frame['layout'];gap:number;background:string;parts:Part[]}
export type Output={
  lang:'en'|'fr';width:number;height:number;start:number;pages:Sheet[]
  files:Record<string,Blob>;warnings:string[];errors:string[];mark:string
}

export async function prepare(p:Project,plan:Plan,signal:AbortSignal):Promise<Output>{
  if(!p.mockup||!validPrototype(p))throw Error('Invalid prototype')
  const [width,height]=formatInfo(p.format)
  const t=(en:string,fr:string)=>p.locale==='fr'?fr:en
  const target=(id:string)=>p.pages.findIndex(pg=>pg.id===id)
  const start=p.mockup.start?target(p.mockup.start):0
  const warnings:string[]=[],errors:string[]=[],pages:Sheet[]=[]
  if(start<0)errors.push(t('Missing start page','Page de départ manquante'))
  const files:Record<string,Blob>={}
  const canvas=document.createElement('canvas')
  let bytes=0,index=0
  async function snapshot(){
    const path='assets/image-'+(++index)+'.png'
    const blob=await renderBlob(canvas)
    bytes+=blob.size
    if(bytes>64*1024*1024)throw Error(t('Reduce the image sizes before export.','Réduisez les images avant l’export.'))
    files[path]=blob
    return path
  }
  try{
    await document.fonts.ready
    for(const [n,page] of p.pages.entries()){
      signal.throwIfAborted()
      const label=page.frame?.name||t('Frame ','Écran ')+(n+1)
      const scene=compose(page,p.format,p.locale)
      const unit=width/scene.w
      const parts:Part[]=[]
      const layout=page.frame?.layout??'free'
      if(scene.overflow)warnings.push(label+' · '+t('Text overflow','Débordement de texte'))
      if(page.timing)warnings.push(label+' · '+t('Timing is omitted','Minutage ignoré'))
      await paint(canvas,page,p.format,p.locale,1,0,'',false,undefined,{...scene,items:[]})
      const background=await snapshot()
      for(const item of scene.items){
        signal.throwIfAborted()
        const l=item.l, link=l.interaction??{}
        if(l.hidden || l.opacity===0 || (l.kind==='brand' && page.logo==='none') || (l.kind==='text'&&!item.raw))continue
        const name=label+' · '+(l.name||item.raw.slice(0,30)||l.kind)
        const alt=link.alt?.trim()||item.raw||''
        const to=link.target?target(link.target):undefined
        if(to===-1)errors.push(name+' · '+t('Missing destination','Destination manquante'))
        if(to!==undefined && (!alt || link.role==='decorative'))errors.push(name+' · '+t('Link needs a label','Libellé du lien requis'))
        if((l.kind==='image'||l.kind==='brand')&&!alt&&link.role!=='decorative')
          warnings.push(name+' · '+t('Missing alternative text','Texte alternatif manquant'))
        if(l.kind==='image'&&!l.photo)errors.push(name+' · '+t('Missing image','Image manquante'))
        if(l.motion||l.entrance)warnings.push(name+' · '+t('Motion is flattened','Animation figée'))
        const part:Part={x:item.x*unit,y:item.y*unit,w:item.w*unit,h:item.h*unit,angle:l.angle??0,
          label:alt,to,role:link.role,pin:link.pin,hover:link.hover,
          ink:item.ink,size:item.size*unit,bold:item.bold,align:item.align}
        if(part.x<0||part.y<0||part.x+part.w>width+1||part.y+part.h>height+1)
          warnings.push(name+' · '+t('Outside the frame','Hors du cadre'))
        if(part.w<=0||part.h<=0)continue
if(l.kind==='text') part.text=item.raw
        {
          // Retain the editor’s shaping, masks and private typefaces as pixels.
          // No font binaries, file paths or project metadata enter the archive.
          const scale=Math.min(unit,4096/Math.max(item.w,item.h))
          canvas.width=Math.ceil(item.w*scale)
          canvas.height=Math.ceil(item.h*scale)
          const c=canvas.getContext('2d')!
          c.scale(scale,scale)
          const logo=l.kind!=='brand'?null:page.brand?.logo?await load(page.brand.logo):await legacyMark(page)
          await drawScene(c,{...scene,items:[{...item,x:0,y:0,l:{...l,angle:0}}]},page,logo,load,'')
          part.image=await snapshot()
        }
        parts.push(part)
      }
      pages.push({label,layout,gap:page.frame?.gap??16,background,parts})
    }
    canvas.width=width
    canvas.height=height
    const watermark=await prepareWatermark(plan,p.id)
    watermark(canvas)
    const mark=await snapshot()
    return {width,height,start:Math.max(0,start),pages,warnings,errors,files,mark,lang:p.locale}
  }finally{
    canvas.width=canvas.height=0
  }
}
