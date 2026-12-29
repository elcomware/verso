import { mix,type Brand } from '../brand/brand'
import { legibleTint, over, templateColours } from '../brand/templatePalette'
import { fitArtwork } from '../catalog/artFit'
import { catalogue, materialise } from '../creative/catalogue'
import { flow } from '../creative/flow'
import { ideaPalette, topics, usesIndigoWave, type Brief, type Pair, type Topic } from '../creative/ideaTopics'
import { badgeShape,numberLabel,partBounds } from '../creative/parts'
import { photos, type Photo } from '../creative/photos'
import type { Layer, Decoration } from '../layers/layers'
import { blankPage, createProject, id, type Format, type Project } from '../projects/model'
import { compose } from '../rendering/scene'
import { portrait } from './people'
import { editionIdea } from '../creative/editions'
import { carousels } from '../creative/collections'
import { stories } from '../creative/editionCopy'
import { suggestion, type Layout, type Family } from './carouselSuggestions'

const assets=new Map(catalogue.map(e=>[e.key,e]))
const faces={editorial:'Manrope',modern:'SpaceGrotesk',bold:'Narrow',vintage:'Fraunces'} as const
const layouts:Pair[]=[['Field notes','Carnet'],['Violet Grid','Violet Grid'],['Coral Noir','Coral Noir'],['Connected steps','Étapes reliées']]
const maps:Pair[]=[['Process','Processus'],['Grid','Quadrillage'],['Halftone','Demi-teinte'],['Cards','Cartes']]
export type Idea={project:Project;palette:Brand;title:Pair;photo?:Photo;family?:Family}

function decoration(decoration:Decoration,ink:string,x:number,y:number,w:number,h:number,opacity=1):Layer {
  const violet=decoration==='grid'||decoration==='footer'
  return {...badgeShape(id(),{x,y,w,h},ink,0),decoration,opacity,
    name:decoration,libraryPack:violet?'Violet Grid':'Coral Noir'}
}

function social(brief:Brief,palette:Brand,slot:number,edition:number,wave:boolean,topic:Topic,photo?:Photo):Project {
  const {locale,style}=brief,fr=locale==='fr'
  const poster=brief.kind==='poster',format:Format=poster?'portrait':'square',k=poster?.8:1
  const {paper,ink,accent}=palette, dark=slot===2||wave, bg=dark?ink:paper,fg=over(bg,palette)
  const strong=legibleTint(accent,bg,palette,3),tint=mix(bg,accent,.135)
  const pages=Array.from({length:poster?1:5},(_,slide)=>{
    const p=blankPage(palette),layers:Layer[]=[],limits:Record<string,number>={}
    p.fill=bg;p.light=!dark;p.layers=layers
    const step=topic.steps[slide-1],end=slide===4,content=end?topic.closing:step
    const title:Pair=content?.label??(end?['Your next step','À vous de jouer']:topic.title)
    const body:Pair=content?.note??(end?['Which step will you try first?','Par quelle étape allez-vous commencer ?']:topic.intro)
    for(const [i,lang] of (['en','fr'] as const).entries()){
      const label=topic.label[i].toUpperCase()
      p[lang]={title:title[i],body:body[i],label,footer:'',caption:title[i]+'\n\n'+body[i],alt:title[i]+'. '+body[i]}
    }
    function rect(x:number,y:number,w:number,h:number,c:string,r=0){
      layers.push({...badgeShape(id(),{x,y,w,h},c,r),name:fr?'Forme':'Shape'})
    }
    function text(field:'title'|'body'|'label',x:number,y:number,w:number,h:number,size:number,align:Layer['align']='left',color=fg){
      const heading=field==='title',label=field==='label'
      layers.push({kind:'text',field,id:field,x,y,w,size,align,ink:color,
        face:heading?(slot===2&&style==='editorial'?'LiberationSerif':faces[style]):label?'Montserrat':'DM',
        bold:field!=='body',leading:heading?1.04:1.2,tracking:label?2:heading?-1.5:0})
      limits[field]=h
    }
    // Retain each native child and its pack when scaling a library component.
    // The producer uses a centred reference box; only its registration changes.
    function part(key:string,x:number,y:number,w:number,value:number,c:string,rename?:Pair){
      const item=assets.get('part/'+key)
      if(item?.kind!=='component')throw Error('Missing component '+key)
      const children=materialise(item,format,p,fr,value,c,false,palette)
      const bounds=partBounds(item.part,format)
      const folderId=id(),folderName=item.name[Number(fr)],scale=w*1080/bounds.w
      for(const child of children){
        const placed={...child,folderId,folderName,x:x+(child.x!-bounds.x0/1080)*scale,
          y:y+(child.y!-bounds.y0/bounds.height)*scale,w:Math.max(.01,child.w!*scale)}
        if(child.h)placed.h=child.h*scale
        if(child.size)placed.size=Math.max(8,child.size*scale)
        if(rename&&placed.kind==='text'){
          Object.assign(placed,{en:rename[0],fr:rename[1],name:rename[Number(fr)],ink:key==='header'||key==='lesson'?over(c,palette):fg})
          limits[placed.id]=w*k/item.part.aspect*.4
        }
        layers.push(placed)
      }
    }
    function art(x:number,y:number,w:number,h:number,surface=bg){
      const colour=legibleTint(accent,surface,palette,3)
      if(photo){
        layers.push({kind:'image',id:id(),name:photo.label[Number(fr)].slice(0,60),photo:photo.preview,
          libraryPack:photo.pack,photoFit:'fill',mask:wave?'ellipse':slot===1?'round':undefined,x,y,w,h})
        return
      }
      if(poster&&brief.artwork==='people'){
        const side=Math.min(w,h/k),index=slot+edition
        layers.push(...portrait({head:index,body:slot+edition*3,hair:3-slot+edition,
          skin:['#74402e','#d99665','#ac6041','#f4c29b','#4e2c21','#e4af87'][index%6],cloth:accent,detail:fg,locale},
          {x:x+(w-side)/2,y:y+h-side*k,w:side,h:side*k}))
        return
      }
      const symbol=content?.symbol??(end?123:topic.artwork)
      const item=assets.get('vector/'+symbol)
      if(item?.kind!=='vector')throw Error('Missing illustration '+symbol)
      const [layer]=materialise(item,format,p,fr,undefined,colour)
      const ratio=k*item.asset.height/item.asset.width,dx=Math.min(w,h/ratio),dy=dx*ratio
      layers.push({...layer,x:x+(w-dx)/2,y:y+(h-dy)/2,w:dx,h:dy})
    }
    const n=step?slide:slide+1
    const label:Pair=[p.en.label,p.fr.label]
    const align=edition%2?'center':'left'
    if(slot===0){
      part('number',.065,.054,.089,slide+1,accent)
      text('label',.184,.066,.7,.05,29,'left',legibleTint(accent,bg,palette))
      rect(.065,.152,.87,.003,mix(fg,bg,.74))
      const top=edition%2===1
      const y=top?.18:.552
      rect(.065,y,.87,.385,tint,edition%2?0:5)
      art(.065,y,.87,.385,tint)
      text('title',.065,top?.593:.187,.87,.211,115,align)
      text('body',.065,top?.822:.411,.87,.11,39,align)
    }else if(wave){
      text('label',.067,.065,.58,.05,29)
      part('lesson',.685,.045,.25,n,accent,step?['STEP '+numberLabel(n),'ÉTAPE '+numberLabel(n)]:
        end?['YOUR TURN','À VOUS']:poster?['WARM-UP','EXERCICE']:['3 STEPS','3 ÉTAPES'])
      text('title',.07,.14,.86,.205,108,'center')
      text('body',.102,.364,.796,.112,39,'center')
      // Keep the ring circular on 4:5 posters and square video scenes alike.
      const d=.44/k, cy=.716, diameter=d*(photo?.86:.57)
      part('wave',0,1-.2*k,1,n,accent)
      rect(.5-d*.45,cy-d*.45*k,d*.9,d*.9*k,paper,50)
      part('orbit',.5-d/2,cy-d*k/2,d,n,accent)
      art(.5-diameter/2,cy-diameter*k/2,diameter,diameter*k,paper)
    }else if(slot===1){
      layers.push(decoration('grid',ink,0,0,1,1,.58),decoration('footer',ink,0,.79,1,.21))
      if(step){
        part('tab',.39,.05,.22,n,accent)
      }else part('header',.13,.05,.74,n,ink,label)
      const top=edition%2===0
      art(.16,top?.181:.50,.68,.273)
      text('title',.09,top?.472:.19,.82,.184,99,'center')
      text('body',.11,top?.676:.38,.78,.111,38,'center')
      part('next',.451,.867-.049*k,.098,n,accent)
    }else if(slot===2){
      layers.push(decoration('halftoneBand',fg,0,0,1,.24,.055),decoration('lowerDiagonal',accent,.81,.464,.19,.536))
      part('dots',.073,.047,.34,n,accent,step?['STEP 0'+n,'ÉTAPE 0'+n]:label)
      const top=edition%2===1
      art(.074,top?.171:.576,.7,.324)
      text('title',.07,top?.532:.176,.752,.209,111)
      rect(.075,top?.755:.398,.38,.009,accent)
      text('body',.075,top?.79:.442,.725,.12,37)
    }else{
      const offset=edition%2?.08:.55
      rect(0,0,1,.452,ink)
      art(offset,.049,.37,.347,ink)
      if(step)part('marker',offset===.55?.16:.65,.147,.18,n,over(ink,palette))
      else part('sequence',offset===.55?.044:.52,.17,.43,3,over(ink,palette))
      text('label',.07,.512,.83,.05,28,'left',legibleTint(accent,bg,palette))
      text('title',.07,.587,.86,.20,106)
      text('body',.07,.814,.85,.113,38)
      rect(.07,.963,.86,.006,strong)
    }
    fitArtwork(p,format,limits)
    // Reserve the taller translation when aligning the title above its body.
    const heading=layers.find(l=>l.field==='title')!
    const heights=(['en','fr'] as const).map(lang=>compose(p,format,lang).items.find(i=>i.l.id==='title')!.h)
    heading.y=heading.y!+Math.max(0,limits.title-Math.max(...heights)/(1080/k))*.62
    return p
  })
  return {...createProject(),name:pages[0][locale].title,locale,contentType:poster?'poster':'carousel',format,pages}
}

function explain(brief:Brief,palette:Brand,slot:number,edition:number){
  const topic=topics[brief.topic],vertical=brief.kind==='infographic'
  const doc=templateColours(flow(vertical?'infographic':'diagram',brief.locale,topic.steps,topic.title,
    palette.name==='Verso'?topic.label[Number(brief.locale==='fr')].toUpperCase():palette.name),palette)
  const page=doc.pages[0],layers=page.layers!,limits:Record<string,number>={}
  const dark=slot===2,ink=over(palette.paper,palette)
  for(const l of layers){
    if(l.field==='title')l.face=faces[brief.style]
    if(l.kind==='text'){
      const label=l.field==='title'
      if(!l.folderId&&!label&&l.align!=='right')l.w=.55
      limits[l.id]=label?.099:l.folderId?(l.bold?.094:.174):.05
      if(l.face==='Caveat'&&(edition%2||slot!==0))l.face='Manrope'
    }
    if(l.kind==='box'&&l.cornerRadius===50&&l.folderId)l.cornerRadius=[50,12,0,28][(slot+edition)%4]
    if(!l.folderId&&l.kind==='text'&&dark)l.ink=over(palette.ink,palette)
  }
  const header=vertical?.205:.292
  if(slot===1)layers.unshift(decoration('grid',ink,0,0,1,1,.4))
  if(dark)layers.unshift(badgeShape(id(),{x:0,y:0,w:1,h:header},palette.ink,0),
    decoration('halftoneShort',palette.paper,.63,0,.37,header,.065))
  if(slot===3){
    const cards=topic.steps.map((_,i)=>badgeShape(id(),vertical?{x:.04,y:.25+i*.236,w:.92,h:.21}:
      {x:.044+i*.301,y:.328,w:.288,h:.616},mix(palette.paper,palette.accent,.068),5))
    layers.unshift(...cards)
  }
  fitArtwork(page,doc.format,limits)
  return doc
}

export function libraryIdea(brief:Brief,slot:number,edition:number,brand?:Brand|null,
  layout:Layout='mix',topic:Topic=topics[brief.topic]):Idea{
  const palette=ideaPalette(brief,slot,edition,brand)
  if(brief.kind==='carousel'){
    const recipe=suggestion(layout,brief.style,slot,edition)
    if(recipe){
      const {key,variant}=recipe,name=carousels[key].name
      const colours=!brand&&layout!=='mix'&&slot===0?{...stories[key].brand,name:'Verso'}:palette
      const project=editionIdea(key,topic,colours,brief.locale,variant)
      project.name=topic.title[Number(brief.locale==='fr')]
      return {project,palette:colours,family:key,title:layout==='mix'?[name,name]:['Variation '+(variant+1),'Variante '+(variant+1)]}
    }
  }
  if(brief.kind==='diagram'||brief.kind==='infographic')return {
    project:explain(brief,palette,slot,edition),title:maps[slot],palette,
  }
  let photo:Photo|undefined
  if(brief.kind==='poster'&&brief.artwork==='photo'){
    const shelf=brief.topic==='studio'?'Business briefing':brief.topic==='The ritual'?'Coral Noir':brief.topic
    const choices=photos.filter(p=>shelf==='english'?p.id.startsWith('english-'):p.pack===shelf)
    photo=choices[(slot+edition)%choices.length]
    if(!photo)throw Error("Missing library photograph")
  }
  const wave=usesIndigoWave(brief,slot,edition)
  return {project:social(brief,palette,slot,edition,wave,topic,photo),title:wave?['Indigo Wave','Indigo Wave']:layouts[slot],palette,photo}
}
