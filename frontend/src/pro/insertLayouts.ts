import { neutral, mix, readable } from '../brand.ts'
import { id, formatInfo, type Page, type Format } from '../model.ts'
import type { Layer } from '../layers.ts'
import type { LayerGroup } from '../layerGroupGeometry.ts'

const styles = {
  headline:['A clear idea','Une idée forte',82,'SpaceGrotesk',true],
  subhead:['A second point of view','Un autre regard',52,'Manrope',true],
  paragraph:['Write a short paragraph here.','Écrivez votre paragraphe ici.',36,'Inter',false],
  kicker:['FIELD NOTES   /   01','CARNET   /   01',28,'Mono',false],
  serif:['A closer look','De plus près',77,'PlayfairDisplay',false],
  signature:['With thanks','Merci à vous',76,'Caveat',true],
} as const
export type InsertKind = keyof typeof styles | 'columns' | 'three' | 'article' | 'reading' | 'list' | 'aside' | 'feature'
const artboardHeight = (format:Format) => {
  const [w,h]=formatInfo(format)
  return 1080*h/w
}
export function containerChild(group:LayerGroup, format:Format, page:Page, photo?:string): Layer {
  const h=artboardHeight(format)
  const clamp=(v:number,max:number)=>Math.min(max,Math.max(0,v))
  const w=Math.max(.01, Math.min(.86, group.w*.72/1080))
  const height=Math.max(.02, Math.min(.4,group.h*.45/h))
  const x=clamp((group.x+group.w/2)/1080-w/2,1-w)
  const y=clamp((group.y+group.h/2)/h-height/2,1-height)
  const brand=page.brand ?? neutral
  const base={id:id(),x,y,w}
  if (photo) return {...base,kind:'image',h:height,photo}
  return {...base,kind:'text',en:'New text',fr:'Nouveau texte',align:'center',
    size:Math.max(8,Math.min(36,w*145,group.h*.2)),face:brand.font,
    ink:group.items.find(i=>i.l.kind==='text')?.ink ?? (page.light?brand.ink:brand.paper)}
}

export function blockLayers(kind:InsertKind,page:Page,format:Format,photo?:string):Layer[] {
  const b=page.brand ?? neutral
  const H=artboardHeight(format), k=Math.min(1,H/1000)
  if (Object.hasOwn(styles,kind)) {
    const [en,fr,size,face,bold]=styles[kind as keyof typeof styles]
    return [{id:id(),kind:'text',x:.115,y:.38,w:.77,face,size,bold,leading:1.13,en,fr,
      tracking:kind==='kicker'?4:0}]
  }
  // A container is a normal editable group with a backing panel in the first slot.
  const layers:Layer[]=[]
  const cardHeight=kind==='feature'?670:kind==='article'?510:kind==='list'?430:420
  const x=.075, y=(1-cardHeight*k/H)/2
  const ink=b.ink, accent=readable(b,true)
  function panel(name:string, left:number,top:number,width:number,height:number,colour:string) {
    layers.push({id:id(),name,kind:'box',x:left,y:y+top*k/H,w:width,h:height*k/H,ink:colour})
  }
  function text(name:string, left:number, top:number, width:number, size:number, en:string, fr:string, opts:Partial<Layer>={}) {
    layers.push({id:id(),name,kind:'text',x:left,y:y+top*k/H,w:width,size,face:b.font,leading:1.24,ink,en,fr,...opts})
  }
  panel('Paper',x,0,.85,cardHeight,b.paper)
  const title={bold:true,face:b.heading || b.font}
  const caption={face:'Mono',tracking:2,ink:accent} as const
  if (kind==='aside'||kind==='feature') {
    if(!photo) throw Error('Choose an image first.')
    const side=kind==='aside'
    layers.push({id:id(),name:'Photo',kind:'image',photo,x:side?.096:.075,y:y+(side?22:0)*k/H,w:side?.346:.85,h:(side?376:365)*k/H,photoFit:'fill'})
    const left=side?.48:.118, width=side?.406:.76, top=side?52:401
    text('Label',left,top,width,21,'IN FOCUS','À LA UNE',caption)
    text('Headline',left,top+56,width,43,'Behind the image','En coulisses',title)
    text('Caption',left,top+(side?190:132),width,29,'Give the story behind this moment.','Racontez l’histoire de cet instant.')
  } else if (kind==='list') {
    for (let i=0;i<3;i++){
      const top=49+122*i
      text('Index',.118,top,.105,42,'0'+(i+1),'0'+(i+1),{...title,ink:accent})
      text('Point',.249,top,.617,36,
        ['Choose a question','Gather the evidence','Share what you learned'][i],
        ['Poser une question','Recueillir les faits','Partager les leçons'][i],title)
      if(i<2) panel('Divider',.118,top+87,.757,2,mix(ink,b.paper,.74))
    }
  } else if(kind==='reading') {
    panel('Accent',.075,0,.018,420,b.accent)
    text('Label',.14,50,.7,21,'DAILY READING','LECTURE DU JOUR',caption)
    text('Reflection',.14,121,.707,47,'What gave you hope today ?', 'Quelle est votre raison d’espérer ?', {face:'Fraunces'})
    text('Notes',.14,297,.72,29,'Take a moment to write it down.','Prenez le temps de le noter.')
  } else {
    const n=kind==='three'?3:2,cell=.78/n
    const top=kind==='article'?175:54
    if(kind==='article'){
      text('Masthead',.114,30,.76,62,'The weekly edition','La semaine en bref',{face:'PlayfairDisplay',bold:true})
      panel('Rule',.114,127,.765,4,ink)
    }
    for(let j=0;j<n;j++){
      const left=.114+j*cell, width=cell-.039
      if(j>0)panel('Column rule',left-.025,top,.01,cardHeight-top-54,mix(b.paper,accent,.25))
      text('Heading',left,top,width,n===3?28:34,
        ['Context','Action','Result'][j],['Contexte','Action','Résultat'][j],{...title,ink:accent})
      text('Column',left,top+73,width,n===3?26:30,
        ['Tell readers what changed and why it matters.','Describe the next step and who can help.','Share a result that readers can verify.'][j],
        ['Présentez le changement et son importance.','Expliquez la suite et qui peut aider.','Partagez un résultat vérifiable.'][j],
        {face:kind==='article'?'LiberationSerif':b.font,leading:1.34})
    }
  }
  return layers
}
