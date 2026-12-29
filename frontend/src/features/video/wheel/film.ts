import {blankPage,createProject,id,type Locale,type Page,type Project} from '../../projects/model.ts'
import {defaults} from '../../animation/timing.ts'
import type {Cue} from '../../animation/captions.ts'
import type {Layer} from '../../layers/layers.ts'
import {presenters} from '../characters/wardrobe.ts'
import {restyle} from '../characters/parts.ts'
import {sections,story} from './story.ts'
import {script} from './script.ts'
import {beats} from './beats.ts'

export const wheelSceneCount=story.length
const mint='#59E4CC',gold='#FFBB52',paper='#FFF6E5'
const sectionName=(n:number,i:0|1)=>(n>0&&n<7?String(n).padStart(2,'0')+'   /   ':'')+sections[n][i]
function chapter(i:number,locale:Locale):Page {
  const [section,view,en,fr,answer,réponse,turns=1,radius=30]=story[i]
  const [duration,,,reveal]=beats[i]
  const pg=blankPage()
  pg.en.alt=pg.en.caption=en.replaceAll('\n',' ')
  pg.fr.alt=pg.fr.caption=fr.replaceAll('\n',' ')
  const layers:Layer[]=[]
  const title=(name:string,a:string,b:string,x:number,y:number,width:number,size:number,ink:string,
    face:Layer['face'],delay:number,bold=true)=>{
    layers.push({id:id(),kind:'text',name,en:a,fr:b,x:x/1920,y:y/1080,w:width/1920,
      size:size/1.08,face,ink,bold,leading:1.04,align:'left',
      entrance:delay>0?'rise':'fade',entranceDelay:delay,entranceDuration:delay>0?620:300})
  }
  const box=(name:string,x:number,y:number,w:number,h:number,ink:string,opacity=1)=>{
    layers.push({id:id(),kind:'box',name,x:x/1920,y:y/1080,w:w/1920,h:h/1080,ink,opacity})
  }
  const head=locale==='fr'?'Titre':'Headline',result=locale==='fr'?'Résultat':'Reveal'
  const timing={...defaults,keys:[],fps:24 as const,dissolve:i===0?0:.36}
  const page={...pg,light:false,shade:0,fill:'#071626',duration,layers}
  if(view==='host'||view==='notebook'){
    const presenter=restyle(presenters[0],'portrait')
    const reading=view==='notebook'
    box('Ink',80,85,490,174,'#071626',.9)
    box('Marker',80,85,20,174,mint)
    title('Chapter',sectionName(section,0),sectionName(section,1),114,117,438,24,mint,'Mono',0,false)
    title(head,en,fr,114,166,442,43,paper,'Fraunces',180)
    return {...page,timing:{...timing,stage:{setting:'studio',castStyle:'body',
      pipModel:presenter.model,pipLook:presenter.look,pipSkin:presenter.skin,pipOutfit:presenter.outfit,
      noriModel:'hidden',camera:reading?'pair':i===1?'pip':'pair',move:'still',backdrop:'loft',
      pip:reading?'look':'idle',speaker:'none'}}}
  }
  const start=section===0||section===8
  const unit=locale==='fr'?'Repère':'Chapter'
  const x=118
  for(let j=1;j<=6;j++)box(unit+' '+j,x+54*(j-1),159,43,6,start||section>=j?mint:'#365166')
  title(unit,sectionName(section,0),sectionName(section,1),x,199,656,30,mint,'Mono',0,false)
  const length=Math.max(...[en,fr].flatMap(s=>s.split('\n').map(v=>v.length)))
  const size=length>=15?72:length>=13?81:length>=11?91:104
  title(head,en,fr,x,317,689,size,paper,'Fraunces',130)
  box('Rule',x,610,592,2,'#405867')
  title(result,answer,réponse,x,655,674,Math.max(answer.length,réponse.length)>21?42:51,gold,'SpaceGrotesk',start?1650:reveal-250)
  return {...page,timing:{...timing,wheel:{view,radius,turns,seed:1}}}
}

// A copy opens with its editable subtitles and enough time for each answer.
// Voice takes stay in the creator's portable project.
export function wheelFilm(locale:Locale):Project{
  const captions:Cue[]=[],captionsFr:Cue[]=[]
  let offset=0
  const pages=story.map((_,i)=>{
    const page=chapter(i,locale)
    const [,a,b,c,d]=beats[i]
    for(const [j,start,end] of [[0,a,b],[1,c,d]]){
      const [en,fr]=script[2*i+j]
      const time={start:offset+start,end:offset+end}
      captions.push({...time,text:en.replace(/\bpie\b/g,'π')})
      captionsFr.push({...time,text:fr})
    }
    offset+=page.duration*1000
    return page
  })
  return {...createProject(),locale,format:'landscape',contentType:'video',videoProject:true,
    name:locale==='fr'?'Une roue, six questions':'One Wheel, Six Questions',
    pages,captions:{burn:true,cues:captions},captionsFr:{burn:true,cues:captionsFr}}
}

