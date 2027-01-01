import { neutral, mix, readable, type Brand } from '../brand/brand.ts'
import { id, formatInfo, type Page, type Format } from '../projects/model.ts'
import type { Layer } from '../layers/layers.ts'
import type { LayerGroup } from '../layers/layerGroupGeometry.ts'

const styles = {
  headline:['A clear idea','Une idée forte',82,'SpaceGrotesk',true],
  subhead:['A second point of view','Un autre regard',52,'Manrope',true],
  paragraph:['Write a short paragraph here.','Écrivez votre paragraphe ici.',36,'Inter',false],
  kicker:['FIELD NOTES   /   01','CARNET   /   01',28,'Mono',false],
  serif:['A closer look','De plus près',77,'PlayfairDisplay',false],
  signature:['With thanks','Merci à vous',76,'Caveat',true],
} as const
export type InsertKind = keyof typeof styles | 'columns' | 'three' | 'article' | 'reading' | 'list' | 'aside' | 'feature' | 'briefing'
// The preview and inserted text are the same existing bilingual presets.
export const brandPairText=(fr:boolean)=>[styles.headline[fr?1:0],styles.kicker[fr?1:0]] as const
export const brandPairAccess=['layer.group','preset.text.headline','preset.text.kicker'] as const
const artboardHeight = (format:Format) => {
  const [w,h]=formatInfo(format)
  return 1080*h/w
}
// Keep the two editable layers together at a bounded placement point. Text
// sizes scale for very wide formats; the applied brand supplies actual faces
// and colour, never a fabricated typography preset.
export function brandTypePair(page:Page,format:Format,brand:Brand,fr=false,point={x:.5,y:.5}):Layer[] {
  const clamp=(value:number,max:number)=>Math.max(0,Math.min(max,value))
  const width=.77,height=.25
  const x=clamp(point.x-width/2,1-width),y=clamp(point.y-height/2,1-height)
  const scale=Math.min(1,artboardHeight(format)/1000)
  const [head]=blockLayers('headline',page,format)
  const [label]=blockLayers('kicker',page,format)
  const ink=page.light?brand.ink:brand.paper
  return [
    {...head,name:fr?'Titre de marque':'Brand heading',libraryItem:'preset.text.headline',
      x,y,w:width,h:.14,size:Math.max(8,Math.round(head.size!*scale)),face:brand.heading??brand.font,ink},
    {...label,name:fr?'Libellé de marque':'Brand label',libraryItem:'preset.text.kicker',
      x,y:y+.17,w:width,h:.08,size:Math.max(8,Math.round(label.size!*scale)),face:brand.labelStyle?.face??brand.font, ...(brand.labelStyle?{bold:brand.labelStyle.bold}:{}),ink},
  ]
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

export type LayoutOptions = {
  rows?: 1 | 2 | 3
  firstWidth?: 40 | 50 | 60
  gap?: number
  padding?: number
  align?: Layer['align']
  marker?: 'number' | 'bullet' | 'letter'
  fr?: boolean
}
export function blockLayers(kind:InsertKind,page:Page,format:Format,photo?:string,options:LayoutOptions={}):Layer[] {
  const rows = options.rows ?? 1
  const padding = Math.max(20, Math.min(52, options.padding ?? 38))
  const gap = Math.max(12, Math.min(56, options.gap ?? 32))
  const leftEdge = .075 + padding / 1080
  const full = .85 - 2 * padding / 1080
  const half = (full - gap / 1080) * (options.firstWidth ?? 50) / 100
  const rightEdge = leftEdge + half + gap / 1080
  const rightSize = full - half - gap / 1080
  const marker = (i: number) => options.marker === 'bullet' ? '•' :
    options.marker === 'letter' ? String.fromCharCode(65 + i) : '0' + (i + 1)
  const align = options.align ?? 'left'
  const b=page.brand ?? neutral
  const H=artboardHeight(format), k=Math.min(1,H/1000)
  if (Object.hasOwn(styles,kind)) {
    const [en,fr,size,face,bold]=styles[kind as keyof typeof styles]
    return [{id:id(),kind:'text',x:.115,y:.38,w:.77,face,size,bold,leading:1.13,en,fr,
      tracking:kind==='kicker'?4:0}]
  }
  // A container is a normal editable group with a backing panel in the first slot.
  const layers:Layer[]=[]
  const grid = kind === 'columns' || kind === 'three'
  const cardHeight=kind==='briefing'?660:kind==='feature'?670:kind==='article'?510:kind==='list'?430:
    grid && rows > 1 ? 2 * padding + rows * 215 + (rows - 1) * gap : 420
  const x=.075, y=(1-cardHeight*k/H)/2
  const ink=b.ink, accent=readable(b,true)
  let child: Partial<Layer> = {}
  function begin(name: string) {
    child = { folderId: id(), folderName: name }
  }
  function panel(name:string, left:number,top:number,width:number,height:number,colour:string) {
    layers.push({...child,id:id(),name,kind:'box',x:left,y:y+top*k/H,w:width,h:height*k/H,ink:colour})
  }
  function text(name:string, left:number, top:number, width:number, size:number, en:string, fr:string, opts:Partial<Layer>={}) {
    layers.push({...child,id:id(),name,kind:'text',align,bold:false,x:left,y:y+top*k/H,w:width,size,face:b.font,leading:1.24,ink,en,fr,...opts})
  }
  panel('Paper',x,0,.85,cardHeight,b.paper)
  const title={bold:true,face:b.heading || b.font}
  const caption={face:'Mono',tracking:2,ink:accent} as const
  if (kind === 'briefing') {
    if (!photo) throw Error('Choose an image first.')
    begin(options.fr ? 'Photo et texte' : 'Photo & text')
    layers.push({ ...child, id:id(), name:'Photo', kind:'image', photo, photoFit:'fill',
      x:leftEdge, y:y+padding*k/H, w:half, h:285*k/H })
    const titleSize = Math.min(42, half * 107)
    text('Headline',leftEdge,360,half,titleSize,'A new chapter','Un nouveau départ',title)
    text('Caption',leftEdge,478,half,Math.min(27,half*74),'Join us for a morning of practical workshops.',
      'Participez à une matinée d’ateliers pratiques.')
    begin(options.fr ? 'Points clés' : 'Key points')
    panel('Panel', rightEdge, padding, rightSize, cardHeight - 2*padding, mix(b.paper, b.ink, .06))
    const inset = .022
    text('Label',rightEdge+inset,padding+33,rightSize-2*inset,19,'ON THE AGENDA','AU PROGRAMME',caption)
    for (let i=0;i<3;i++) {
      const top=padding+119+147*i
      const label = marker(i)
      text('Index', rightEdge+inset, top, .065, 25, label, label, {...title, ink:accent, align:'left'})
      text('Point', rightEdge+inset+.062, top, rightSize-2*inset-.062, Math.min(27,rightSize*74),
        ['Meet the team','Try the tools','Plan your next step'][i],
        ['Rencontrer l’équipe','Tester les outils','Préparer la suite'][i],title)
      if (i<2) panel('Divider',rightEdge+inset,top+104,rightSize-2*inset,3,mix(ink,b.paper,.76))
    }
  } else if (kind==='aside'||kind==='feature') {
    if(!photo) throw Error('Choose an image first.')
    const side=kind==='aside'
    layers.push({id:id(),name:'Photo',kind:'image',photo,x:side?leftEdge:.075,y:y+(side?padding:0)*k/H,w:side?half:.85,h:(side?420-2*padding:365)*k/H,photoFit:'fill'})
    const left=side?rightEdge:.118, width=side?rightSize:.76, top=side?52:401
    text('Label',left,top,width,21,'IN FOCUS','À LA UNE',caption)
    text('Headline',left,top+56,width,Math.min(43,width*102),'Behind the image','En coulisses',title)
    text('Caption',left,top+(side?175:132),width,Math.min(29,width*77),'Give the story behind this moment.','Racontez l’histoire de cet instant.')
  } else if (kind==='list') {
    for (let i=0;i<3;i++){
      const top=49+122*i
      text('Index',.118,top,.105,42,marker(i),marker(i),{...title,ink:accent})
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
    const n=kind==='three'?3:2
    const count = grid ? rows : 1
    const top=kind==='article'?175:padding
    if(kind==='article'){
      text('Masthead',.114,30,.76,62,'The weekly edition','La semaine en bref',{face:'PlayfairDisplay',bold:true})
      panel('Rule',.114,127,.765,4,ink)
    }
    const cell=(full-2*gap/1080)/3
    for(let r=0;r<count;r++) for(let j=0;j<n;j++){
      const index = r*n+j+1
      const left = n===3 ? leftEdge+j*(cell+gap/1080) : j ? rightEdge : leftEdge
      const width = n===3 ? cell : j ? rightSize : half
      const y0 = top+r*(215+gap)
      const compact = count>1
      begin((options.fr?'Colonne ':'Column ')+index)
      text('Heading',left,y0,width,compact?23:n===3?28:34,
        ['Context','Action','Result'][j],['Contexte','Action','Résultat'][j],{...title,ink:accent})
      text('Column',left,y0+(compact?47:73),width,compact?20:n===3?26:30,
        ['Tell readers what changed and why it matters.','Describe the next step and who can help.','Share a result that readers can verify.'][j],
        ['Présentez le changement et son importance.','Expliquez la suite et qui peut aider.','Partagez un résultat vérifiable.'][j],
        {face:kind==='article'?'LiberationSerif':b.font,leading:1.34})
    }
  }
  return layers
}
