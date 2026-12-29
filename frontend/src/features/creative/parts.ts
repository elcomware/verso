import type { Decoration, Layer } from '../layers/layers.ts'
import { formatInfo, id, type Format } from '../projects/model.ts'
import type { Pack } from './access.ts'
import { over } from '../brand/templatePalette.ts'
import { contrast, mix, neutral, type Brand } from '../brand/brand.ts'
type Pair=readonly [string,string]
export type Part={key:string; title:Pair; pack?:Pack; color:string; aspect:number; number?:number}
const navy='#0b0928', violet='#5139d6', coral='#ff4059', paper='#ffffff'
const standard={...neutral,ink:navy,paper}
export const parts:Part[]=[
  {key:'number',title:['Number badge','Numéro'],color:violet,aspect:1.4,number:1},
  {key:'frame',title:['Outline frame','Cadre'],color:navy,aspect:1.45},
  {key:'tab',title:['Chapter tab','Onglet'],color:violet,aspect:2.6,pack:'Violet Grid',number:2},
  {key:'header',title:['Social header','Bandeau social'],color:navy,aspect:6.8,pack:'Violet Grid'},
  {key:'step',title:['Step card','Carte étape'],color:violet,aspect:1.5,pack:'Violet Grid',number:3},
  {key:'next',title:['Next button','Bouton suivant'],color:violet,aspect:1,pack:'Violet Grid'},
  {key:'discount',title:['Discount seal','Pastille de remise'],color:coral,aspect:1,pack:'Coral Noir',number:25},
  {key:'offer',title:['Price headline','Prix en vedette'],color:navy,aspect:2.1,pack:'Coral Noir',number:15},
  {key:'heading',title:['Framed headline','Titre encadré'],color:navy,aspect:2.2,pack:'Coral Noir'},
  {key:'dots',title:['Social signature','Signature sociale'],color:coral,aspect:3.2,pack:'Coral Noir'},
  {key:'wave',title:['Rolling wave','Vague douce'],color:'#ffbb14',aspect:5,pack:'Violet Grid'},
  {key:'swell',title:['High wave','Grande vague'],color:'#ffbb14',aspect:1080/338,pack:'Violet Grid'},
  {key:'orbit',title:['Orbit frame','Cadre orbital'],color:'#ffbb14',aspect:1,pack:'Violet Grid'},
  {key:'lesson',title:['Lesson tab','Onglet de leçon'],color:'#ffbb14',aspect:3.8,pack:'Violet Grid',number:1},
  {key:'soundwave',title:['Voice mark','Onde vocale'],color:'#ffbb14',aspect:1.25,pack:'Violet Grid'},
  {key:'sequence',title:['Connected steps','Étapes reliées'],color:violet,aspect:4,pack:'Process Studio',number:3},
  {key:'marker',title:['Milestone','Jalon'],color:'#116350',aspect:1.4,pack:'Process Studio',number:4},
  {key:'pinstripe',title:['Vertical stripes','Rayures verticales'],color:'#513482',aspect:1},
  {key:'pennant',title:['Numbered pennant','Fanion numéroté'],color:'#dfec36',aspect:.84,number:1},
  {key:'arc',title:['Double arc','Double arc'],color:'#483984',aspect:3},
  {key:'spark',title:['Asterisk','Astérisque'],color:'#826ac5',aspect:1},
  {key:'ticket',title:['Scalloped ticket','Billet festonné'],color:'#5cdd49',aspect:.9},
  {key:'rosette',title:['Rosette','Rosace'],color:'#21ba57',aspect:1},
  {key:'rail',title:['Folded page tab','Onglet de page plié'],color:'#44cd45',aspect:10,number:1},
  {key:'port',title:['Rounded photo panel','Panneau photo arrondi'],color:'#accc38',aspect:1.18},
  {key:'current',title:['Flowing gradient','Vague en dégradé'],color:'#552e92',aspect:4},
  {key:'echo',title:['Concentric rings','Anneaux concentriques'],color:'#9f60b8',aspect:1},
]
// A recipe is materialised as ordinary editable shapes with independent IDs.
export function badgeShape(key:string,box:Pick<Layer,'x'|'y'|'w'|'h'>,ink:string,cornerRadius=18):Layer {
  return {id:key,kind:'box',...box,ink,cornerRadius}
}
export const numberLabel=(value:number)=>String(value).padStart(2,'0')
export function partColour(part:Part,b?:Brand|null) {
  if(!b)return part.color
  return part.color===navy?b.ink:b.accent
}
export function partBounds(part:Part,format:Format,thumb=false) {
  const [pw,ph]=formatInfo(format), height=1080*ph/pw
  const w=Math.min(thumb?900:780, (thumb?545:Math.min(400,height*.42))*part.aspect)
  const h=w/part.aspect
  return {height,w,h,x0:(1080-w)/2,y0:(height-h)/2}
}
export function buildPart(part:Part,format:Format,fr:boolean,value=part.number??1,colour?:string,thumb=false,b?:Brand|null):Layer[] {
  const ink=colour??partColour(part,b)
  const base=b?.ink??navy, sheet=b?.paper??paper, trim=b?.accent??coral
  const {height,w,h,x0,y0}=partBounds(part,format,thumb), k=Math.min(1,height/1000)
  const amount=Number.isFinite(value)?Math.max(0,Math.min(part.key==='discount'||part.key==='offer'?100:999,Math.round(value))):1
  const n=numberLabel(amount), light=b?over(ink,b):contrast(ink,paper)>=3?paper:navy
  const layers:Layer[]=[]
  function unit(l:Layer,name:string) {layers.push(part.pack?{...l,name,libraryPack:part.pack}:{...l,name})}
  function box(x:number,y:number,dx:number,dy:number,color:string,r=0,stroke=0){
    const l=badgeShape(id(),{x:(x0+w*x)/1080,y:(y0+h*y)/height,w:Math.max(.01,dx*w/1080),h:Math.max(.001,dy*h/height)},color,r)
    if(stroke)Object.assign(l,{strokeInk:color,strokeWidth:stroke,outlineOnly:true})
    unit(l,stroke?'Frame':r===50?'Disc':'Panel')
  }
  function words(label:Pair,cx:number,y:number,size:number,color:string,width=.95,serif=false){
    unit({id:id(),kind:'text',en:label[0],fr:label[1],face:serif?'LiberationSerif':'Montserrat',bold:true,align:'center',
      x:(x0+(cx-width/2)*w)/1080,y:(y0+y*h)/height,w:width*w/1080,leading:1,size:Math.max(8,Math.min(400,h*size/k)),ink:color},label[Number(fr)])
  }
  function icon(elementId:number,x:number,y:number,b:number,d:number,color:string){
    unit({id:id(),kind:'element',elementId,ink:color,x:(x0+x*w)/1080,y:(y0+y*h)/height,w:b*w/1080,h:d*h/height},'Vector')
  }
  function contour(name:Decoration,props:Partial<Layer>={}){
    unit({...badgeShape(id(),{x:x0/1080,y:y0/height,w:w/1080,h:h/height},ink,0),decoration:name,...props},part.title[Number(fr)])
  }
  switch(part.key){
    case 'number': box(0,0,1,1,ink,20);words([n,n],.5,.19,n.length===3?.57:.62,light);break
    case 'frame': box(.015,.015,.97,.97,ink,12,2.7);break
    case 'tab': box(0,0,1,1,ink,16);words(['STEP '+n,'ÉTAPE '+n],.5,.33,.31,light);break
    case 'header':
      box(0,0,1,1,ink,50);words(['@youraccount','@votrecompte'],.31,.34,.31,light,.54)
      for(let i=0;i<4;i++)box(.8+i*.042,.416,.024,.164,light,50)
      break
    case 'step':
      box(0,.12,1,.88,base,5);box(.37,0,.26,.27,ink,17)
      words([n,n],.5,.045,.157,light,.23)
      words(['One clear idea','Une idée claire'],.5,.37,.134,sheet)
      words(['Introduce the next step.','Présentez la suite.'],.5,.65,.072,b?.paper??'#d8d6ef');break
    case 'next':box(0,0,1,1,ink,50);icon(128,.20,.20,.6,.6,light);break
    case 'discount':
      box(0,0,1,1,ink,50);words([amount+'%',amount+' %'],.5,.17,amount===100?.23:.28,light,.84,true)
      words(['OFF','REMISE'],.5,.48,.185,light,.88);box(.36,.752,.28,.024,light);break
    case 'offer':
      box(0,0,1,1,ink);words(['SALE','SOLDES'],.5,.10,.36,light,.93,true);box(.19,.55,.62,.018,trim)
      words([amount+'% OFF','–'+amount+' %'],.5,.666,.19,light);break
    case 'heading':
      box(0,0,1,1,ink);box(.04,.085,.92,.83,light,0,.9)
      words(['BEAUTY','BEAUTÉ'],.5,.25,.31,light,.84,true);box(.25,.68,.5,.022,trim);break
    case 'dots':
      words(['FOLLOW US','SUIVEZ-NOUS'],.35,.38,.23,base,.68,true)
      box(.741,.35,.09,.288,ink,50);box(.89,.35,.09,.288,ink,50);break
    case 'wave':
    case 'swell':
    case 'pinstripe':
    case 'spark':
    case 'ticket':
    case 'rosette':
    case 'port':
    case 'echo':
      contour(part.key)
      break
    case 'pennant':
      contour('pennant')
      words([n,n],.5,n.length===3?.27:.2,n.length===3?.31:.46,over(ink,b??standard),.8)
      break
    case 'arc':
      contour('arc',{opacity:.15})
      contour('arc',{y:(y0+h*.38)/height,h:h*.62/height})
      layers[0].name=fr?'Arc clair':'Pale arc'
      layers[1].name=fr?'Arc plein':'Solid arc'
      break
    case 'rail': {
      const tab=b?over(ink,b):contrast(ink,'#105738')>=3?'#105738':light
      box(0,.24,1,.76,ink)
      contour('rail',{ink:mix(tab,'#000000',.48),x:(x0+.396*w)/1080,w:.208*w/1080,h:.248*h/height})
      box(.42,0,.16,1,tab)
      words([n,n],.5,n.length===3?.315:.26,n.length===3?.37:.48,over(tab,b??standard),.147)
      layers[0].name=fr?'Bandeau':'Footer band'
      layers[1].name=fr?'Plis':'Folds'
      layers[2].name=fr?'Onglet':'Page tab'
      break
    }
    case 'current':
      contour('current',{elementPaper:b?mix(ink,over(ink,b),.48):colour?mix(ink,paper,.48):'#bb4e9f'})
      break
    case 'orbit':
      box(0,0,1,1,ink,50,.38)
      box(.032,.032,.936,.936,ink,50,4)
      box(.094,.151,.115,.115,ink,50)
      break
    case 'lesson':
      box(0,0,1,1,ink,50)
      words(['LESSON '+n,'LEÇON '+n],.5,.285,.39,b?light:contrast(ink,'#171550')>=4.5?'#171550':light)
      break
    case 'soundwave':
      for (const [i,ratio] of [.32,.72,1,.55,.32].entries())
        box(.213*i,(1-ratio)/2,.148,ratio,ink,50)
      break
    case 'sequence': {
      const count=Math.max(2,Math.min(5,amount)), span=1/count,d=Math.min(.182,span*.7)
      for(let j=0;j<count;j++){
        const x=span*(j+.5)
        if(j)icon(23,x-span+d*.53,.32,span-d*1.06,.36,ink)
        const s=numberLabel(j+1)
        box(x-d/2,.5-d*2,d,d*4,ink,50);words([s,s],x,.5-d*.64,d*1.26,light,d)
      }
      break
    }
    case 'marker':box(.2,.02,.6,.84,ink,50,4);words([n,n],.5,.255,.35,ink,.6);box(.476,.79,.048,.204,ink,50);break
  }
  return layers
}
