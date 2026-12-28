import { useContext,useEffect,useMemo,useRef,useState } from 'react'
import { ArrowUpRight, LockKeyhole, Play, Plus, Minus, Pause } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { GalleryContext, SourceSwitch } from '../creation/GalleryControls'
import { GalleryBar } from '../creation/CreationModes'
import { Preview } from '../rendering/Preview'
import { AnnualButton } from '../packs/PackOffers'
import { id, type Project } from '../projects/model'
import { entitled,accessLabel,canReuseLayers,type CollectionName } from './access'
import { BrandChoice, useTemplateColours } from '../brand/TemplateColours'
import { templateColours } from '../brand/templatePalette'
import { useCovers } from './CarouselPreview'
import { carousels, carouselKeys, isCarousel, openCollection, type CarouselKey } from './collections'
import { normalise } from './photos'
import { flow, approach, type Step } from './flow'
import {doodleStarter,moonFilm} from './explainers'
import enCaptions from '../video/moon/en.srt?raw'
import './gallery.css'

type Key=CarouselKey|'moon'|'doodle'|'infographic'|'diagram'|'video'
type Kind='all'|'carousel'|'poster'|'infographic'|'diagram'|'video'|'article'|'book'
type Template={key:Key;kind:Kind;name:[string,string];pages:number;pack?:CollectionName;preview?:boolean}
export const libraryTemplates:Template[]=[
  ...carouselKeys.map((key):Template=>{
    const {name,pack,pages,preview}=carousels[key]
    return {key,kind:'carousel',name:[name,name],pages,pack,preview}
  }),
  {key:'infographic',kind:'infographic',name:['Step by step','Étape par étape'],pages:1},
  {key:'diagram',kind:'diagram',name:['Process map','Schéma du processus'],pages:1,pack:'Process Studio'},
  {key:'doodle',kind:'video',name:['Doodle animation','Animation dessinée'],pages:1},
  {key:'moon',kind:'video',name:['The Moon That Almost Missed Class','La Lune a failli rater la classe'],pages:12},
  {key:'video',kind:'video',name:['Draw a process','Dessiner le processus'],pages:1,pack:'Process Studio'},
]
const keywords:Partial<Record<Key,string>>={
  moon:'doodle teacher music voiceover lune école',
  indigo:'learn English language learning study education apprendre anglais langue cours',
}
const types:Record<Kind,[string,string]>={
  all:['Templates','Modèles'],poster:['Posters','Affiches'],carousel:['Carousel','Carrousel'],infographic:['Infographic','Infographie'],
  diagram:['Diagram','Diagramme'],video:['Video','Vidéo'],article:['Article','Article'],book:['Book','Livre'],
}
const extra:Step[]=[
  {label:['Review','Évaluer'],note:['Check the results with the team.','Vérifiez les résultats avec l’équipe.'],symbol:87},
  {label:['Refine','Affiner'],note:['Use feedback to improve the next version.','Améliorez la prochaine version grâce aux retours.'],symbol:112}
]
function Film({project,scene}:{project:Project;scene:number}) {
  const ref=useRef<HTMLCanvasElement>(null),[running,play]=useState(false)
  const fr=project.locale==='fr'
  useEffect(()=>{
    const surface=ref.current!,pg=project.pages[scene]
    // Render in isolation. A slow font/image decode from the previous scene
    // cannot paint over a newer selection or race a disposed renderer.
    const buffer=document.createElement('canvas')
    let live=true,frame=0,release=()=>{},painting=false
    void import('../video/motion').then(({renderer})=>{
      if(!live)return
      const player=renderer(),start=performance.now()
      release=()=>player.dispose()
      async function paint(){
        const t=running?(performance.now()-start)/1000:pg.duration-.1
        painting=true
        try{
          await player.draw(buffer,project,pg,t,pg.timing!,.48)
          if(!live)return
          surface.width=buffer.width
          surface.height=buffer.height
          surface.getContext('2d')!.drawImage(buffer,0,0)
        }finally{
          painting=false
          if(!live)release()
        }
        if(!running)return
        if(t>=pg.duration)play(false)
        else frame=requestAnimationFrame(()=>void paint())
      }
      void paint()
    })
    return()=>{live=false;cancelAnimationFrame(frame);if(!painting)release()}
  },[project,running,scene])
  return <button type="button" className="cg-film" onClick={()=>play(!running)}>
    <canvas ref={ref}/><span>{running?<Pause size={16}/>:<Play size={16}/>}
      {running?(fr?'Arrêter':'Stop'):(fr?'Lire la scène':'Play scene')} · {project.pages[scene].duration} s</span></button>
}
type Props={openDraft?:(p:Project)=>Promise<void>;blank?:()=>void;kind:Kind;open:(p:Project)=>void;video:(p:Project)=>void;plan:()=>void;builder?:()=>void}
export default function CreativeGallery({kind,open,openDraft,video,plan,builder,blank}:Props) {
  const rights=usePolicy(),{fr}=rights,i=Number(fr),t=(a:string,b:string)=>fr?b:a
  const {enabled,brand}=useTemplateColours()
  const palette=enabled?brand:null, cover=useCovers()
  const {switchSource,ideas}=useContext(GalleryContext)
  const [query,search]=useState(''),[selected,select]=useState<Key>('violet')
  const [count,setCount]=useState(3),[slide,go]=useState(0)
  const [busy,wait]=useState(false),[issue,say]=useState('')
  const current=useRef(rights);current.current=rights
  const alive=useRef(true)
  useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[])
  const [filter,setFilter]=useState('all')
  const groups=[['all',t('All videos','Toutes les vidéos')],['explainer',t('Explainers','Vidéos explicatives')],['doodle',t('Doodles','Dessins animés')]]
  const section=(e:Template)=>e.key==='doodle'?'doodle':'explainer'
  const list=libraryTemplates.filter(e=>(kind==='all'||kind===e.kind)&&(!e.pack||features.packs)&&
    (e.kind!=='video'||rights.enabled('video')) &&
    (kind!=='video'||filter==='all'||filter===section(e))&&
    normalise([e.kind==='video'?section(e):'',keywords[e.key]??'',...e.name,...types[e.kind],e.pack??''].join(' ')).includes(normalise(query)))
  const choice=list.find(e=>e.key===selected)??list[0]
  const album=choice?.key
  const samples=useMemo(()=>{
    const steps=[...approach,...extra].slice(0,count)
    const make=(kind:'infographic'|'diagram'|'video')=>templateColours(flow(kind,fr?'fr':'en',steps),palette)
    const locale=fr?'fr':'en'
    return {doodle:templateColours(doodleStarter(locale),palette),moon:templateColours(moonFilm(locale,enCaptions),palette),infographic:make('infographic'),diagram:make('diagram'),video:make('video')}
  },[fr,count,palette])
  function sample(e:Template,large=false){
    const key=e.key
    if(isCarousel(key))return cover(key,large&&slide<e.pages?slide:0,large?.55:.28,e.name[i])
    const p=samples[key]
    if(large&&e.kind==='video')return <Film project={p} scene={slide<e.pages?slide:0} key={key+slide}/>
    return <Preview p={p.pages[0]} format={p.format} lang={p.locale} scale={large?.65:.33}/>
  }
  async function launch(e:Template){
    if(!entitled(e.pack,rights))return plan()
    wait(true);say('')
    try {
      const d=isCarousel(e.key)?await openCollection(e.key,rights,()=>current.current):structuredClone(samples[e.key])
      const r=current.current
      if(!alive.current)return
      if(!d || !r.enabled('tool.templates')||!r.can('assets.read')||!entitled(e.pack,r)||d.pages.length>r.pages||
        !canReuseLayers(d.pages.flatMap(p=>p.layers??[]),r)||e.kind==='video'&&!r.enabled('video')){
        say(t('Check your page limit or workspace access.','Vérifiez la limite de pages et vos droits.'));return
      }
      const copy=e.kind==='carousel'?templateColours(d,palette):d
      copy.id=id()
      if(e.kind!=='video')return open(copy)
      let rollback:(()=>Promise<unknown>)|undefined
      try {
        if(e.key==='moon'&&r.enabled('video.audio')){
          const {attachMoonAudio}=await import('../video/motionAudio')
          rollback=await attachMoonAudio(copy.id)
        }
        if(!alive.current || !current.current.can('projects.write') || !current.current.enabled('video') ||
          (rollback&&!current.current.enabled('video.audio'))){await rollback?.();return}
        if(openDraft)await openDraft(copy)
        else video(copy)
      } catch(error){
        await rollback?.()
        if(alive.current)say(error instanceof Error?error.message:t('Could not load the recording.','Audio indisponible.'))
      }
    }catch{if(alive.current)say(t('Could not open this design.','Impossible d’ouvrir cette création.'))}
    finally{if(alive.current)wait(false)}
  }
  return <section className="cg-library">
    <GalleryBar title={kind==='all'?t('Template library','Bibliothèque de modèles'):types[kind][i]}
      search={{term:query,label:t('Search templates','Rechercher un modèle'),set:value=>{search(value);go(0);say('')}}}>
      {builder&&<button className="sb" onClick={builder}>{t('Build from text','À partir du texte')}</button>}
    </GalleryBar>
    <div className="tc-row"><SourceSwitch value="visual" change={switchSource} ideas={ideas}/><BrandChoice/></div>
    {kind==='video'&&<div className="cg-groups" role="group" aria-label={t('Video categories','Catégories de vidéo')}>
      {groups.map(([value,label])=><button type="button" className="sb" key={value} aria-pressed={filter===value}
        onClick={()=>{setFilter(value);go(0);say('')}}>{label}</button>)}
    </div>}
    {choice?<div className="cg-content">
      <div className="cg-cards">
        {list.map(e=><button className="cg-card" key={e.key} aria-pressed={choice.key===e.key}
          onClick={()=>{select(e.key);go(0);say('')}}>
          <span className={e.kind==='video'?'cg-art cg-video':'cg-art'}>{sample(e)}</span>
          <b>{e.name[i]}</b><small>{e.kind==='video'?
            (e.key==='moon'?t('Explainer · 12 scenes · 3 min','Explication · 12 scènes · 3 min'):
            e.key==='doodle'?t('Starter · 1 scene · 9 s','Départ · 1 scène · 9 s'):t('Explainer · 1 scene','Explication · 1 scène')):
            types[e.kind][i]}{e.pages>1&&e.kind!=='video'?' · '+e.pages+' '+t('slides','pages'):''}</small>
          <small>{!entitled(e.pack,rights)&&<LockKeyhole size={12}/>}{accessLabel(e.pack,rights)}</small>
        </button>)}
      </div>
      <aside className="cg-selected">
        <h3>{choice.name[i]}</h3>
        <div className="cg-focus">{sample(choice,true)}</div>
        {choice.key==='moon'?<>
          <div className="cg-slides">{samples.moon.pages.map((page,n)=><button type="button" key={page.id}
            title={page[samples.moon.locale].title} aria-label={t('Scene ','Scène ')+(n+1)} aria-pressed={slide===n}
            onClick={()=>go(n)}><Preview p={page} format={samples.moon.format} lang={samples.moon.locale} scale={.10}/></button>)}</div>
          <p>{t('Silent scene preview. ','Aperçu sans son. ')}{rights.enabled('video.audio')?
            t('Your copy includes the English voiceover and music on separate tracks.','Votre copie inclut la voix anglaise et la musique sur deux pistes.'):
            t('Audio is unavailable on this plan. Your copy will be silent.','Cette offre ouvre une copie sans audio.')}</p>
          {choice.pages>rights.pages&&<p role="status">{t('This film needs 12 scenes. Try the one-scene Doodle animation starter.','Ce film exige 12 scènes. Essayez Animation dessinée avec une scène.')}</p>}
        </>:choice.key==='doodle'?<p>{t('Change the illustration and words, then press Play to see the hand draw them.','Modifiez le dessin et le texte, puis lancez la lecture pour les voir se dessiner.')}</p>:isCarousel(album)?<div className="cg-slides">
          {Array.from({length:choice.pages},(_,n)=><button key={n} aria-label={'Page '+(n+1)} aria-pressed={slide===n}
            onClick={()=>go(n)}>{cover(album,n,.1)}</button>)}
        </div>:<div className="cg-steps"><button className="sb" aria-label={t('Remove a step','Retirer une étape')} disabled={count===2} onClick={()=>setCount(count-1)}><Minus size={16}/></button>
          <span>{count} {t('steps','étapes')}</span><button className="sb" aria-label={t('Add a step','Ajouter une étape')} disabled={count===5} onClick={()=>setCount(count+1)}><Plus size={16}/></button></div>}
        {!entitled(choice.pack,rights)&&<p>{choice.preview?t('Private preview','Aperçu privé'):choice.pack} · {accessLabel(choice.pack,rights)}{palette&&choice.pages>1&&t(' · Original preview',' · Aperçu original')}</p>}
        {issue&&<p role="alert">{issue}</p>}
        <div className="cg-actions">
          {entitled(choice.pack,rights)?<button type="button" disabled={busy||!rights.can('projects.write')||choice.pages>rights.pages} className="sb dark" onClick={()=>void launch(choice)}>
            {t('Open a copy','Ouvrir une copie')}<ArrowUpRight size={16}/></button>:
            features.plans&&<><button type="button" className="sb" onClick={plan}><LockKeyhole size={15}/>{t('View plans','Voir les offres')}</button>
            {!choice.preview&&<AnnualButton offerKey={'pack.'+choice.pack}/>}</>}
        </div>
      </aside>
    </div>:<div className="cg-empty"><p>{query?t('No matching templates.','Aucun modèle correspondant.'):
      t('Start from a blank page or generate a layout for your topic.','Ouvrez une page vierge ou générez une composition pour votre sujet.')}</p>
      <div className="cg-actions">
      {query?<button type="button" className="sb" onClick={()=>{search('');go(0)}}>{t('Clear search','Effacer la recherche')}</button>
        :blank&&<button type="button" className="sb dark" onClick={blank}><Plus size={16}/>{t('Open blank canvas','Ouvrir le canevas vierge')}</button>}
      {ideas&&<button type="button" className="sb" onClick={()=>switchSource('ideas')}>{t('Generate ideas','Générer des idées')}<ArrowUpRight size={16}/></button>}
      </div>
    </div>}
  </section>
}
