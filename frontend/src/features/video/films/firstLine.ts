import {blankPage,createProject,type Project,type Page,type Locale} from '../../projects/model'
import {defaults} from '../../animation/timing'
import type {Layer,Field} from '../../layers/layers'
import type {Cue} from '../../animation/captions'
import type {Slot} from '../audioMix'

const clips = import.meta.glob<string>('../../../../../assets/builtin/videos/firstline/*.mp4',{eager:true,import:'default',query:'?url'})
export const chapters=[
  ['A fresh page','Une page blanche'],['A familiar voice','Une voix familière'],['The starting point','Le point de départ'],
  ['The promise','La promesse'],['Space to read','La lisibilité'],['Finding a face','Trouver un visage'],
  ['The colour of a word','La couleur d’un mot'],['Drawing attention','Attirer le regard'],['The order of things','L’ordre des éléments'],
  ['One last look','Un dernier regard'],['Giving a character life','Donner vie au personnage'],['Where to cut','Où couper'],
  ['Making room for a voice','La place de la voix'],['Reading the sound','Lire le son'],['The final frame','La dernière image'],
]
export const chapterClip=(index:number)=>clips['../../../../../assets/builtin/videos/firstline/'+String(index+1).padStart(2,'0')+'.mp4']
const text=(field:Field,y:number,size:number,ink:string,face:Layer['face']='DM'):Layer=>
  ({id:field,name:field,kind:'text',field,x:.04,w:.92,y,align:'center',size,ink,face,bold:face!=='Fraunces'})
function slate(label:string,title:string,body:string,duration:number,roll=false):Page{
  const page=blankPage()
  for(const c of [page.en,page.fr])Object.assign(c,{label,title,body,alt:title,caption:title})
  return {...page,light:false,fill:'#0B2E30',shade:0,duration,layers:[
    {id:'paper',name:'Paper',kind:'box',x:0,y:0,w:1,h:1,ink:'#0B2E30'},
    {id:'rule',name:'Line',kind:'box',x:.43,w:.14,y:.268,h:.006,ink:'#F7B945'},
    text('label',.313,28,'#88DFBE','SpaceGrotesk'),
    text('title',.395,roll?88:117,'#FFF8E8','Fraunces'),
    text('body',.597,34,'#E2FAEF')
  ],timing:{...defaults,effect:'Title fade',fps:24,seconds:1.15,roll,keys:[]}}
}
export function firstLine(locale:Locale):Project{
  const fr=locale==='fr'
  const pages=[slate('VERSO    /    01',fr?'Dès la première ligne':'From the First Line',
    fr?'La création d’un carrousel':'How a carousel comes to life',6)]
  chapters.forEach((pair,i)=>{
    const lengths=i===0?[9,12,11,12,10]:i===14?[8,10,11,9,8]:[10,14,11,13,12]
    for(let j=0;j<lengths.length;j++){
      const pg=blankPage()
      pg.en.alt=pg.en.caption=pair[0]
      pg.fr.alt=pg.fr.caption=pair[1]
      const duration=lengths[(j+i)%5]
      pages.push({...pg,shade:0,duration,timing:{...defaults,keys:[],effect:'None',fps:24,dissolve:j===0?.38:0}})
    }
  })
  pages.push(slate(fr?'NARRATION   /   VOIX DE SYNTHÈSE':'NARRATION   /   SYNTHETIC VOICE',fr?'Une leçon en images':'A lesson in pictures',
    fr?'Avec Speakwell, Pip et Nori':'Featuring Speakwell, Pip and Nori',7,true))
  pages.push(slate(fr?'MONTAGE ET MUSIQUE ORIGINALE':'PICTURE EDIT   /   ORIGINAL SCORE','Elcomware',
    fr?'Réalisé avec Verso':'Created in Verso',7,true))
  return {...createProject(),pages,locale,videoProject:true,format:'landscape',contentType:'video',name:pages[0][locale].title}
}
type Stem=[Slot,string,string,number,number]
const stems:Stem[]=[
  ['voice','Narrator',new URL('../../../../../assets/builtin/audio/films/firstline/narrator.mp3',import.meta.url).href,0,.96],
  ['soundtrack','First marks',new URL('../../../../../assets/builtin/audio/films/firstline/score1.mp3',import.meta.url).href,0,.14],
  ['soundtrack-2','In colour',new URL('../../../../../assets/builtin/audio/films/firstline/score2.mp3',import.meta.url).href,300,.14],
  ['soundtrack-3','In motion',new URL('../../../../../assets/builtin/audio/films/firstline/score3.mp3',import.meta.url).href,600,.14]
]
async function fileFrom(url:string,name:string,type:string,signal:AbortSignal){
  const r=await fetch(url,{signal})
  if(!r.ok)throw Error('Unable to open '+name)
  return new File([await r.blob()],name,{type})
}
export async function attachFirstLine(p:Project,sound:boolean,progress:(step:number,total:number)=>void=()=>{},signal=new AbortController().signal){
  const [{saveClip,clipKey},{default:shots},{restoreTrack},{default:subtitles}]=await Promise.all([
    import('../motion'),import('../../../../../assets/builtin/videos/firstline/thumbnails.json'),import('../motionAudio'),import('../../../../../assets/builtin/videos/firstline/captions.json')
  ])
  const undo:Array<()=>Promise<unknown>>=[]
  const rollback=()=>Promise.allSettled(undo.splice(0).reverse().map(fn=>fn()))
  const total=chapters.length+(sound?stems.length:0)
  let step=0
  try{
    for(const [i,labels] of chapters.entries()){
      signal.throwIfAborted()
      progress(++step,total)
      const asset='chapter-'+(i+1),address=clipKey(p.id,asset)
      const file=await fileFrom(chapterClip(i),labels[0]+'.mp4','video/mp4',signal)
      const {seconds,pictures}=shots[i]
      const scenes=p.pages.slice(1+i*5,6+i*5)
      const span=scenes.reduce((sum,page)=>sum+page.duration,0)
      const start=i===14?0:.25
      const speed=(Math.min(seconds-.25,i===14?53:seconds)-start)/span
      if(speed<.25||speed>3)throw Error('Check the length of '+labels[0])
      let at=start
      for(const [j,pg] of scenes.entries()){
        pg.picture=pictures[j]
        pg.timing={...pg.timing!,source:{asset,seconds},speed,start:at}
        at+=pg.duration*speed
      }
      await saveClip(address,file,true)
      undo.push(()=>saveClip(address,null))
    }
    const captions={burn:true,cues:subtitles as Cue[]}
    p.captions=captions
    if(p.locale==='fr')p.captionsFr=structuredClone(captions)
    if(sound)for(const [slot,name,url,start,gain] of stems){
      progress(++step,total)
      const file=await fileFrom(url,name+'.mp3','audio/mpeg',signal)
      // The two joined MP3 masters include encoder padding after the fade.
      // Trim it at the source so the export review never reports a cut-off cue.
      const trimEnd=slot==='voice'?0:.1
      undo.push(await restoreTrack(p.id,file,{start,gain,trimEnd,approved:true,muted:false},slot))
    }
    signal.throwIfAborted()
    return rollback
  }catch(e){await rollback();throw e}
}
