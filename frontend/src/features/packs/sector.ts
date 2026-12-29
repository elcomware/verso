import { blankPage, createProject, type Locale, type Project, type Format } from '../projects/model'
import type { Layer } from '../layers/layers'
import { diagram } from '../catalog/diagrams'
import { fitArtwork } from '../catalog/artFit'
import { type Collection } from '../catalog/guidedProjects'
import { packFrench } from './packFrench'

import { sections } from './sections'
export { sections, alternateAlt } from './sections'

export function sectorDiagram(pack:Collection,locale:Locale):Project{
  const [mode,en,fr]=sections[pack.name].diagram
  const [a,...rows]=en.split('|'),[b,...lines]=fr.split('|')
  const first=diagram(mode,a,rows,0,undefined,'en'),second=diagram(mode,b,lines,0,undefined,'fr')
  const page=first.pages[0], translated=second.pages[0]
  page.fr=translated.fr
  const other=new Map(translated.layers!.map(l=>[l.id,l]))
  for(const layer of page.layers!){
    const target=other.get(layer.id)
    if(!target || layer.kind!=='text')continue
    if(target.fr)layer.fr=target.fr
    if(layer.size&&target.size)layer.size=Math.min(layer.size,target.size)
  }
  return {...first,name:pack.name+' · '+(locale==='fr'?b:a),locale}
}

// Separate wide, banner and vertical layouts. Coordinates are relative to
// the page, so all elements remain editable in the regular Design inspector.
export function sectorGraphic(pack:Collection,format:Format,locale:Locale,dark:boolean):Project{
  const cfg=sections[pack.name],fr=packFrench[pack.name]
  const [deep,paper,accent,gold]=cfg.colours
  const ink=dark?paper:deep,highlight=dark?gold:accent
  const banner=format==='cover',wide=banner||format==='wide'||format==='landscape'
  const square=format==='square'
  const page=blankPage()
  page.fill=dark?deep:paper
  const layers:Layer[]=[],limits:Record<string,number>={}
  page.layers=layers
  const box=(id:string,x:number,y:number,w:number,h:number,color:string,kind:Layer['kind']='box')=>{
    layers.push({id,name:id,kind,x,y,w,h,ink:color})
  }
  const text=(id:string,en:string,french:string,x:number,y:number,w:number,h:number,size:number,color=ink,options:Partial<Layer>={})=>{
    layers.push({id,kind:'text',name:id,x,y,w,h,size,ink:color,leading:1.09,face:'DM',en,fr:french,...options})
    limits[id]=h
  }
  const left=wide?.044:.064
  for(const lang of ['en','fr'] as const){
    const title=lang==='en'?pack.guide:fr.guide
    const steps=lang==='en'?pack.steps.map(s=>s.label+' — '+s.detail):fr.steps.map(s=>s.join(' — '))
    const caption=[title,...steps].join('\n')
    Object.assign(page[lang],{title,label:pack.brand.toUpperCase(),caption,alt:caption})
  }
  const guide=wide?.285:square?.28:.243
  const n=pack.steps.length
  text('Imprint','','',left,wide?.065:.049,.84,banner?.094:.052,banner?46:wide?33:29,highlight,{field:'label',bold:true,tracking:2})
  text('Title','','',left,wide?(banner?.185:.15):.112,.9,banner?.195:wide?.225:guide-.12,banner?96:wide?80:85,ink,{field:'title',face:'Fraunces',tracking:-1})
  const y=wide?.43:guide+.04
  const cell=wide?(1-left*2)/n:(.96-y)/n
  for(let i=0;i<n;i++){
    const x=left+(wide?i*cell:0),top=y+(wide?0:i*cell)
    box('Rule-'+i,x,top,wide?cell-.016:1-left*2,banner?.006:wide?.004:.002,highlight)
    text('Number-'+i,String(i+1).padStart(2,'0'),String(i+1).padStart(2,'0'),x,top+(wide?.036:cell*.17),wide?.1:.13,wide?.104:cell*.58,banner?50:wide?39:49,highlight,{face:'Mono'})
    const tx=wide?x:x+.14, tw=wide?cell-.015:1-left*2-.145
    text('Step-'+i,pack.steps[i].label,fr.steps[i][0],tx,top+(wide?.17:cell*.14),tw,wide?.16:cell*.30,banner?54:wide?40:46,ink,{bold:true})
    text('Detail-'+i,pack.steps[i].detail,fr.steps[i][1],tx,top+(wide?.35:cell*.5),tw,wide?.177:cell*.412,banner?40:wide?32:34)
  }
  fitArtwork(page,format,limits)
  return {...createProject(),contentType:'infographic',format,locale,name:pack.name+' · '+page[locale].title,pages:[page]}
}

export { sectorSequence } from './carousels/sectorSequence'
