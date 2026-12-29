import { contrast, mix } from '../brand/brand'
import type { Recipe } from './recipe'
import { blankPage, createProject, type Project } from '../projects/model'
import type { Field, Layer } from '../layers/layers'
import { fitArtwork } from '../catalog/artFit'
import { sections } from '../packs/sections'
import { stories } from '../packs/posts/stories'

type Slot = [x:number, y:number, w:number, h:number]
type Pair = [en:string, fr:string]
const frame = ([x,y,w,h]:Slot) => ({ x:x/1080, y:y/1350, w:w/1080, h:h/1350 })
const sheet:Slot = [0,0,1080,1350]

// Keep the gallery swatches identical to the pigments on the finished page.
export function posterPalette(r:Recipe) {
  const {paper,ink,accent,secondary,tint}=r
  const subject=sections[r.item.name].image
  if(subject==='ngo' && r.layout===2) return {
    paper:'#fff0cb',ink:'#103f38',accent:mix('#f7592c','#a84418',r.pattern*.028),
    secondary:mix('#587d20','#1f7753',r.ornament*.089),tint:'#ffdc90',
  }
  if(subject==='software' && r.layout===1) return {
    paper:'#0e172c',ink:'#e6f0ff',accent:mix('#89ffde','#96c8fe',r.pattern*.1),
    secondary:'#959eff',tint:'#273655',
  }
  return {paper,ink,accent,secondary,tint}
}

export function posters(r:Recipe):Project {
  const { item, locale, layout, ornament, rhythm, pattern } = r
  const { paper, ink, accent, secondary, tint } = r
  const subject = sections[item.name].image
  const story = stories[subject]
  const lang = locale==='fr' ? 1 : 0
  const page = blankPage()
  const layers:Layer[] = []
  const limits:Record<string,number> = {}
  page.layers = layers
  page.fill = paper
  page.light = contrast(paper,'#000000') > contrast(paper,'#ffffff')
  for(const key of ['en','fr'] as const){
    const [title,body,section,more] = story[key]
    const headline = title.replaceAll('\n',' ')
    page[key] = { label:item.brand.toUpperCase(), title, body, footer:section.toUpperCase(),
      caption:[headline,body,more].join('\n\n'), alt:headline+' — '+body }
  }

  const labels:Record<Field,Pair>={
    label:['Brand','Marque'],title:['Headline','Titre'],body:['Subheading','Sous-titre'],footer:['Section','Rubrique'],
  }
  function text(field:Field|Pair,slot:Slot,size:number,style:Partial<Layer>={}){
    const title=field==='title', minor=field==='footer'||field==='label'
    const id=typeof field==='string'?field:'note-'+layers.length
    const copy=typeof field==='string'?{field,name:labels[field][lang]}:{en:field[0],fr:field[1],name:field[lang]}
    const layer:Layer={id,kind:'text',...copy,...frame(slot),size,align:'left',ink,
      face:title?r.heading:field==='footer'?'Mono':r.body,
      bold:title?!['Display','PlayfairDisplay','CormorantGaramond','LiberationSerif'].includes(r.heading):field!=='footer',
      leading:title?.96:1.18,tracking:title?-size*.042:minor?2:0,...style}
    layers.push(layer)
    limits[id]=slot[3]/1350
    return layer
  }
  function shape(kind:'ellipse'|'box'|number,slot:Slot,colour:string,name:Pair,angle=0,opacity=1){
    const graphic=typeof kind==='number'?{kind:'element' as const,elementId:kind}:{kind}
    layers.push({id:'art-'+layers.length,name:name[lang],...graphic,...frame(slot),ink:colour,
      folderId:'print',folderName:lang?'Illustration':'Artwork',angle,opacity})
  }
  const dot=(x:number,y:number,d:number,c:string,name:Pair,opacity=1)=>
    shape('ellipse',[x-d/2,y-d/2,d,d],c,name,0,opacity)
  const rule=(x:number,y:number,width:number,opacity=.48)=>
    shape('box',[x,y,width,2],ink,['Rule','Filet'],0,opacity)

  function masthead(){
    text('label',[68,51,402,48],35,{face:'DM',tracking:3.5})
    text('footer',[475,59,537,39],27,{align:'right',tracking:1.7})
    rule(68,124,944)
  }

  function headline(slot:Slot,size:number,center=false){
    const face=subject==='ngo'&&layout===2?'LiberationSerif':r.heading
    const layer=text('title',slot,size,{face,align:center?'center':'left'})
    if(['Display','PlayfairDisplay','CormorantGaramond','LiberationSerif'].includes(face)){
      layer.bold=false
      const italic=(s:string)=>[{from:s.indexOf('\n')+1,to:s.length,italic:true}]
      layer.runs={en:italic(page.en.title),fr:italic(page.fr.title)}
    }
  }

  // The stem and tip of the engraved leaf sit at (26,314) and (232,6)
  // in its 260 by 320 viewBox. Rotate each leaf along a new pair of points.
  function leaf(x:number,y:number,endX:number,endY:number,c:string){
    const dx=endX-x,dy=endY-y
    const scale=Math.hypot(dx,dy)/Math.hypot(206,308)
    const w=260*scale,h=320*scale
    const a=(Math.atan2(dy,dx)-Math.atan2(-308,206))*180/Math.PI
    shape(191,[Math.max(0,(x+endX-w)/2),Math.max(0,(y+endY-h)/2),w,h],
      c,['Veined leaf','Feuille nervurée'],a>180?a-360:a)
  }

  function garden(){
    shape(202,sheet,tint,['Evening light','Lumière du soir'],0,.47)
    dot(973,515+rhythm*10,525,accent,['Setting sun','Soleil couchant'])
    shape(200,[0,820,1080,530],secondary,['Hills','Collines'])
    const green=mix(ink,secondary,.58)
    shape('box',[716,334,16,1100],ink,['Main stem','Tige principale'],20)
    shape('box',[363,906,14,499],ink,['Branch','Rameau'],-34)
    leaf(905,416,913+ornament*4,160,green)
    leaf(861,511,1128,197,secondary)
    leaf(831,589,748,264,green)
    leaf(788,694,1240,467,ink)
    leaf(769,759,692,475,secondary)
    leaf(710,904,1198,720,green)
    leaf(705,906,412,665,secondary)
    leaf(655,1060,1200,958,ink)
    leaf(662,1035,153,742,green)
    leaf(393,1129,-48,865,green)
    leaf(455,1266,5,1176,secondary)
    leaf(542,1338,1242,1119,ink)
    leaf(565,1339,69,1320,ink)
    for(const [x,y,d] of [[864,1030,120],[954,984,76],[797,1079,62],[322,1038,94],[270,1072,59]]){
      dot(x,y,d,accent,['Berry','Baie'])
      dot(x-d*.13,y-d*.19,12,tint,['Glint','Reflet'])
    }
    headline([59,155,633,338],169)
    text('body',[68,537,579,130],46)
  }

  // The spike is illustrative. It carries no invented measured values.
  function chart(plot:Slot){
    const [x,y,w,h]=plot
    for(let k=0;k<4;k++)rule(x,y+h*(.048+.245*k),w,.16)
    shape(195,plot,accent,['Signal','Signal'])
    const pinX=x+w*.6,pinY=y+h*.048
    dot(pinX,pinY,54,accent,['Peak','Pic'])
    dot(pinX,pinY,49,paper,['Inset','Intérieur'])
    dot(pinX,pinY,18,accent,['Point','Point'])
  }

  function analytics(){
    shape(202,sheet,paper,['Night sky','Ciel nocturne'],0,.22)
    headline([59,141,932,347],186)
    chart([0,556,1080,453])
    shape('box',[662,548,60,3],accent,['Pointer','Repère'],-45)
    shape('box',[713,527,299,3],accent,['Callout','Légende'])
    text(['CHECK','À VÉRIFIER'],[761,489,251,37],28,{face:'Mono',ink:accent,align:'right',tracking:2})
    page.en.body='Before you share the chart, check'
    page.fr.body='Avant de publier, vérifiez'
    text('body',[68,1055,944,74],51)
    rule(68,1159,944,.3)
    const keys:Pair[]=[['Dates','Dates'],['Data gaps','Lacunes'],['Weekdays','Jours']]
    for(const [i,x] of [68,318,748].entries()){
      text(['0'+(i+1),'0'+(i+1)],[x,1215,58,47],32,{face:'Mono',ink:accent})
      text(keys[i],[x+65,1205,[177,348,210][i],72],41)
    }
  }

  // Reposition each still life or landscape in the local illustration frame.
  function illustration([x,y,w,h]:Slot){
    const slot=(a:number,b:number,u:number,v:number):Slot=>[x+a*w,y+b*h,u*w,v*h]
    const art=(id:number,box:Slot,c:string,name:Pair,angle=0,opacity=1)=>shape(id,slot(...box),c,name,angle,opacity)
    const disk=(a:number,b:number,d:number,c:string,opacity=1)=>
      dot(x+a*w,y+b*h,d*h,c,['Disc','Disque'],opacity)
    const foliage=(a:number,b:number,u:number,v:number,c:string)=>leaf(x+a*w,y+b*h,x+u*w,y+v*h,c)
    const left=(pattern%4-1.5)*.024
    const tilt=(rhythm-2)*2.2
    const main=page.light?accent:secondary
    const spot=page.light?secondary:accent
    const muted=mix(ink,paper,.77)
    const shadow=(a:number,b:number,width:number)=>shape('ellipse',slot(a-width/2,b,width,.048),ink,['Shadow','Ombre'],0,.18)
    switch(subject){
      case 'ngo':
        disk(.57+left,.44,.82,spot,.83)
        art(200,[0,.45,1,.55],main,['Hills','Collines'])
        art(192,[.28,.04,.48,.96],ink,['Branch','Branche'],tilt)
        foliage(.4,.94,.1,.25,spot)
        foliage(.57,.99,.9,.43,main)
        break
      case 'software':
        chart(slot(0,.08,1,.86))
        break
      case 'hotel':
      case 'travel':
        disk(.59+left,.39,.6,spot)
        if(subject==='hotel'){
          art(222,[0,.29,1,.71],main,['Cove','Crique'])
          foliage(.02,.97,.24,.08,ink)
          foliage(.04,1,.36,.79,ink)
        }else{
          art(200,[0,.13,1,.87],main,['Ridge','Crête'])
          art(196,[0,.36,1,.64],paper,['Elevation lines','Courbes de niveau'],0,.6)
        }
        break
      case 'architecture':
      case 'property':
        disk(.72+left,.32,.52,spot)
        art(subject==='architecture'?194:193,[.055,.025,.89,.95],main,['Arcade','Arcade'])
        if(subject==='property')art(192,[.61,.29,.32,.7],ink,['Plant','Plante'],tilt)
        break
      case 'school':
        art(198,[.09,0,.82,1],muted,['Study','Étude'])
        art(221,[.24+left,.04,.57,.9],main,['Model','Maquette'])
        break
      case 'education':
        art(197,[.04,.21,.87,.71],spot,['Wind','Vent'],0,.7)
        art(217,[.31+left,.05,.54,.74],main,['Paper glider','Avion en papier'],tilt-7)
        break
      case 'summit':
        art(201,[.05,.09,.9,.84],spot,['Sound waves','Ondes sonores'],tilt)
        art(218,[.3,.03,.4,.91],main,['Microphone','Microphone'])
        break
      case 'faith':
        art(199,[.155,0,.69,1],spot,['Sunbeams','Rayons'],tilt,.76)
        art(220,[.24+left,.12,.53,.74],main,['Dove','Colombe'],tilt)
        break
      case 'enterprise':
        art(193,[.17,.035,.66,.9],muted,['Archway','Arche'])
        shadow(.5,.91,.56)
        art(219,[.271,.05,.45,.9],main,['Chair','Chaise'])
        break
      case 'restaurant': {
        foliage(.52,.68,.23,.03,main)
        foliage(.51,.64,.89,.25,main)
        disk(.44+left,.56,.76,ink,.18)
        const d=h*.74
        shape(214,[x+w*(.44+left)-d/2,y+h*.16,d,d],spot,['Citrus','Agrume'],tilt)
        shape(214,[x+w*.52,y+h*.47,d*.65,d*.65],main,['Citrus','Agrume'],tilt+13)
        break
      }
      case 'skincare':
        disk(.51+left,.46,.83,muted)
        foliage(.49,.82,.21,.35,spot)
        foliage(.51,.88,.78,.04,main)
        shadow(.5,.9,.59)
        art(215,[.352,.04,.29,.89],main,['Bottle','Flacon'])
        break
      case 'craft':
        art(201,[.059,.08,.89,.78],spot,['Wheel','Tour'],tilt,.72)
        shadow(.5,.84,.54)
        art(216,[.21,.16,.58,.71],main,['Bowl','Bol'])
        break
      case 'commerce':
        disk(.5+left,.46,.89,spot,.27)
        art(213,[.162,.025,.676,.93],main,['Coffee','Café'])
    }
  }

  if(subject==='ngo'&&layout===2)garden()
  else if(subject==='software'&&layout===1)analytics()
  else if(layout===0){
    headline([63,164,585,330],168)
    text('body',[690,217,322,235],42)
    illustration([0,540,1080,810])
  }else if(layout===1){
    illustration([0,156,1080,745])
    rule(68,933,944)
    headline([60,968,606,325],165)
    text('body',[702,996,311,282],43)
  }else if(layout===2){
    headline([55,151,970,315],160,true)
    illustration([53,481,974,646])
    text('body',[117,1170,846,130],47,{align:'center'})
  }else{
    headline([65,163,942,378],193)
    text('body',[68,573,945,114],43)
    illustration([0,713,1080,637])
  }
  masthead()
  fitArtwork(page,'portrait',limits)
  return {...createProject(),contentType:'poster',format:'portrait',locale,pages:[page],
    name:item.brand+' · '+page[locale].title.replaceAll('\n',' ')}
}
