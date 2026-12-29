import { blankPage, createProject, id, type Locale, type Project } from '../projects/model.ts'
import type { Layer } from '../layers/layers.ts'
import { defaults } from '../animation/timing.ts'
import { badgeShape, numberLabel } from './parts.ts'

type Pair=[string,string]
export type Step={label:Pair;note:Pair;symbol:number}
export const approach:Step[]=[
  {label:['Discover','Découvrir'],note:['Ask the people doing the work where they lose time.','Demandez à l’équipe où elle perd du temps.'],symbol:77},
  {label:['Develop','Développer'],note:['Build a small prototype and test it with the team.','Créez un prototype et testez-le avec l’équipe.'],symbol:110},
  {label:['Deploy','Déployer'],note:['Train the team and check what got easier.','Formez l’équipe et vérifiez ce qui a changé.'],symbol:123},
]
const paper='#f9f7f2',dark='#15143a'
const tones=['#5436c2','#006b60','#af3825','#3855ac','#943258']
const tints=['#e6e0fe','#d4f2e6','#ffdfc9','#dfe8fd','#ffe0eb']
export function flow(kind:'video'|'diagram'|'infographic',locale:Locale,steps:Step[]=approach,
  heading:Pair=['How we work','Notre méthode'],brand='ELCOMWARE'):Project {
  if(steps.length<2||steps.length>5)throw Error('Choose 2–5 steps')
  const video=kind==='video', vertical=kind==='infographic', h=vertical?1350:607.5
  const k=Math.min(1,h/1000),i=Number(locale==='fr'),duration=3+2.4*steps.length
  const p=blankPage()
  p.duration=video?Math.ceil(duration):5
  const layers:Layer[]=[]
  p.layers=layers;p.fill=paper
  if(video)p.timing={...defaults,effect:'Line reveal',phase:'In',seconds:1.05,ease:'Ease in-out',keys:[]}
  const pack=kind!=='infographic'?'Process Studio' as const:undefined
  let folderId='',folderName='',at=0
  function put(l:Layer,name:string,start=at) {
    layers.push({...l,name,libraryPack:pack,...(folderId?{folderId,folderName}:{}),
      ...(video && start>0?{window:{start:start/p.duration,end:1}}:{})})
  }
  function rect(x:number,y:number,w:number,b:number,ink:string,r=0) {
    put(badgeShape(id(),{x:x/1080,y:y/h,w:w/1080,h:b/h},ink,r),'Shape')
  }
  function text(s:Pair,x:number,y:number,w:number,size:number,color:string,opts:Partial<Layer>={},start=at) {
    put({id:id(),kind:'text',en:s[0],fr:s[1],face:'DM',ink:color,size:size/k,bold:false,x:x/1080,y:y/h,
      w:w/1080,leading:1.18,...opts},s[i].slice(0,50),start)
  }
  function vector(elementId:number,x:number,y:number,w:number,b:number,ink:string,start=at) {
    put({id:id(),kind:'element',elementId,x:x/1080,y:y/h,w:w/1080,h:b/h,ink},elementId===23?'Arrow':'Icon',start)
  }
  const n=steps.length
  for(const j of [0,1] as const){
    const content=steps.map((step,index)=>numberLabel(index+1)+'  '+step.label[j]+'\n'+step.note[j]).join('\n\n')
    Object.assign(p[j?'fr':'en'],{title:heading[j],body:content,caption:heading[j]+'\n\n'+content,alt:content})
  }
  const a=vertical?70:54
  rect(a,vertical?69:40,vertical?33:19,vertical?33:19,tones[0],50)
  layers[0].id='process-mark'
  text([brand,brand],vertical?122:84,vertical?72:42,650,vertical?26:15,dark,{bold:true,tracking:2,face:'Montserrat'})
  const time=[n+' STEPS',n+' ÉTAPES'] as Pair
  text(time,730,vertical?72:42,350-a,vertical?24:15,tones[0],{bold:true,align:'right',tracking:1.5})
  text(heading,a,vertical?138:84,1080-a*2,vertical?87:56,dark,{field:'title',face:'Manrope',bold:true,leading:1.05,tracking:-1.5})
  rect(a,vertical?278:176,1080-a*2,vertical?2:1.5,'#d7d4e2')
  const span=974/n,dy=955/n
  steps.forEach(({label,note,symbol},j)=>{
    const c=tones[j],tint=tints[j],index=numberLabel(j+1)
    folderId=id();folderName=index+' '+label[i].slice(0,40)
    at=1.15+2.4*j
    if(vertical){
      const cy=329+(j+.5)*dy,d=Math.min(175,dy*.68)
      if(j)rect(152,cy-dy+d/2,12,dy-d,'#e4e2eb')
      rect(158-d/2,cy-d/2,d,d,tint,50)
      vector(symbol,158-d*.30,cy-d*.30,d*.6,d*.6,c)
      rect(292,cy-dy*.31,72,48,c,24)
      text([index,index],292,cy-dy*.31+9,72,27,paper,{align:'center',bold:true,face:'Montserrat'})
      text(label,386,cy-dy*.31-2,606,42,dark,{bold:true,face:'Manrope'})
      text(note,292,cy-dy*.31+67,700,n>3?28:34,'#44435b',{leading:1.19})
    }else{
      const cx=53+(j+.5)*span,d=Math.min(148,span*.47),cy=308
      if(j)vector(23,cx-span+d*.57,cy-29,span-d*1.14,58,tones[j-1],at-.82)
      rect(cx-d/2,cy-d/2,d,d,tint,50)
      if(video){
        // A short-lived ring directs attention to the step being explained.
        put({id:id(),kind:'box',cornerRadius:50,strokeInk:c,strokeWidth:.95,outlineOnly:true,
          x:(cx-d/2-6)/1080,y:(cy-d/2-6)/h,w:(d+12)/1080,h:(d+12)/h,ink:c,opacity:.58},'Focus ring',at+.1)
        layers.at(-1)!.window!.end=Math.min(1,(at+2.29)/p.duration)
      }
      vector(symbol,cx-d*.312,cy-d*.312,d*.624,d*.624,c,at+.04)
      rect(cx-d*.54,cy-d*.52,41,31,c,27)
      text([index,index],cx-d*.54,cy-d*.52+5,41,17,paper,{bold:true,align:'center'})
      text(label,cx-span/2+6,402,span-12,n>=4?29:38,dark,{face:'Caveat',bold:true,align:'center'},at+.66)
      text(note,cx-span/2+15,463,span-30,n>=4?15:19,'#42415c',{align:'center',leading:1.27},at+1)
    }
  })
  return {...createProject(),locale,name:heading[i],contentType:kind,format:vertical?'portrait':'landscape',
    ...(video?{videoProject:true,platform:'Other' as const}:{}),pages:[p]}
}
