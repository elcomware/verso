import { contrast } from '../brand/brand'
import { fitArtwork } from '../catalog/artFit'
import { createProject, blankPage, type Project } from '../projects/model'
import type { Layer, Field } from '../layers/layers'
import { guides } from '../packs/carousels/guides'
import { portrait } from './people'
import type { Recipe } from './recipe'

// Generate a portrait-led discussion poster with independent person, copy
// and artwork layers. No asset lookup or people photography is involved.
export function portraitPoster(r:Recipe):Project {
  const {item,locale,layout,paper,accent,ink,secondary,tint,seed}=r
  const subject=guides[item.name]
  const page=blankPage()
  const layers:Layer[]=[]
  page.layers=layers
  page.fill=paper
  page.light=contrast(paper,'#000000')>contrast(paper,'#ffffff')
  for(const [i,lang] of (['en','fr'] as const).entries()){
    const title=subject.title[i].replaceAll('\n',' ')
    const body=subject.steps[0][i*2+1]
    const label=lang==='fr'?'EN CONVERSATION':'IN CONVERSATION'
    const alt=(lang==='fr'?'Portrait illustré. ':'Illustrated portrait. ')+title
    page[lang]={title,body,label,footer:item.brand,caption:title+'\n\n'+body,alt}
  }
  const limits:Record<string,number>={}
  function type(field:Field,x:number,y:number,w:number,h:number,size:number,center=false){
    layers.push({kind:'text',id:field,field,x,y,w,h,size,align:center?'center':'left',
      ink:field==='label'?accent:ink,bold:field!=='body',leading:field==='title'?1.02:1.17,
      face:field==='title'?r.heading:field==='label'?'Mono':r.body})
    limits[field]=h
  }
  const wide=layout%2===0
  const d=wide?.57:.55
  const x=wide?(1-d)/2:layout===1?.045:.405
  const y=wide?.32:.36
  for(let n=0;n<3+r.rhythm;n++){
    const ext=.04-n*.03
    layers.push({kind:layout<2?'ellipse':'box',id:'plate'+n,x:x-ext/2,y:y-ext*.4,
      w:d+ext,h:(d+ext)*.8,ink:n%2===0?tint:paper})
  }
  const skin=['#74402e','#d99665','#ac6041','#f4c29b','#4e2c21','#e4af87'][seed%6]
  layers.push(...portrait({head:(seed>>>7)%4,hair:(seed>>>13)%4,body:(seed>>>16)%4,
    skin,cloth:accent,detail:secondary,locale},{x,y,w:d,h:d*.8}))
  type('label',.05,.04,.56,.039,29)
  type('footer',.63,.04,.32,.045,30)
  type('title',.05,.111,.90,.18,121,wide)
  if(wide)type('body',.085,.819,.83,.14,44,true)
  else type('body',layout===1?.64:.05,.405,.31,.373,44)
  layers.push({kind:'box',id:'rule',x:.05,y:.96,w:.90,h:.004,ink:accent})
  fitArtwork(page,'portrait',limits)
  return {...createProject(),contentType:'poster',locale,format:'portrait',name:item.brand+' · '+page[locale].title,pages:[page]}
}
