import { defaults } from '../../animation/timing.ts'
import { blankPage, type Locale, type Page } from '../../projects/model.ts'
import type { Layer } from '../../layers/layers.ts'

export type PhotoShot = {
  id:string
  src:string
  thumb:string
  name:string
  ratio:number
  x:number
  y:number
  fit:boolean
  caption:string
  sample?:string
}
export type CameraStyle='gentle'|'punch'|'still'
export type Options={duration:number;camera:CameraStyle;blend:boolean}
export const photoSamples=[
  ['arch','By the sea','Au bord de la mer'],
  ['hero','A breath of wind','Un souffle de vent'],
  ['veil','One last ray of sun','Un dernier rayon de soleil'],
] as const

// A drag is in fractions of the frame. Only the cropped part of the image
// can travel. Keep a full-height or full-width edge flush on the other axis.
export function reposition(shot:PhotoShot,frameRatio:number,dx:number,dy:number) {
  const shift=(v:number,d:number,extra:number)=>extra>.001?Math.min(1,Math.max(0,v-d/extra)):v
  if(shot.fit)return {x:shot.x,y:shot.y}
  return {
    x:shift(shot.x,dx,shot.ratio/frameRatio-1),
    y:shift(shot.y,dy,frameRatio/shot.ratio-1),
  }
}

export function reorder(shots:PhotoShot[],index:number,delta:number) {
  const next=index+delta
  if(!shots[index]||!shots[next])return shots
  const result=shots.slice()
  result.splice(next,0,...result.splice(index,1))
  return result
}

// Leave these as ordinary native layers and time keys. No flattened movie,
// temporary file handle, or dependence on the original device is persisted.
export function storyPage(shot:PhotoShot,index:number,options:Options,locale:Locale,brand?:Page['brand']):Page {
  const page=blankPage(brand)
  const {duration,camera,blend}=options
  const fr=locale==='fr'
  const sample=photoSamples.find(([id])=>id===shot.sample)
  const caption=shot.caption.trim()
  const untouched=sample&&sample[fr?2:1]===caption
  const name='Photo '+(index+1)
  const copy=(lang:Locale)=>{
    const title=untouched?sample[lang==='fr'?2:1]:caption
    return {...page[lang],title,caption:title,alt:title||name}
  }
  const layers:Layer[]=[{
    id:'image',kind:'image',name,x:0,y:0,w:1,h:1,photo:shot.src,
    ...(shot.fit?{photoFit:'fit' as const}:{cropX:shot.x,cropY:shot.y}),
    ...(shot.sample?{libraryItem:'photo.studio-'+shot.sample}:{}),
  }]
  if(caption){
    layers.push({
      id:'title',kind:'text',field:'title',name:fr?'Légende':'Caption',x:.5,y:.755,
      align:'center',size:caption.length>35?36:caption.length>22?43:51,bold:true,tracking:-.7,
      ink:'#FFFFFF',textBackground:'#102A2C',padding:{left:.072,top:.016,bottom:.014,right:.072},
    })
  }
  // A fit request keeps all four edges visible throughout the motion.
  const zoom=shot.fit||camera==='still'?100:camera==='gentle'?108:116
  const pull=index%2===1
  return {
    ...page,id:shot.id,duration,shade:0,light:false,fill:'#102427',layers,
    en:copy('en'),fr:copy('fr'),
    timing:{
      ...defaults,effect:zoom>100?'Zoom':'Still',
      keys:zoom>100?[{time:0,scale:pull?zoom:100},{time:duration,scale:pull?100:zoom}]:[],
      ...(index&&blend?{dissolve:Math.min(.4,duration/6)}:{}),
    },
  }
}
