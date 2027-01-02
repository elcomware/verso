import {chapters,chapterClip,attachFirstLine} from '../video/films/firstLine'
import { getSceneAccess } from '../animation/motionAccess'
import { PreviewActions } from '../plans/PreviewActions'
import { useContext,useEffect,useMemo,useRef,useState } from 'react'
import { ArrowUpRight, Play, Plus, Minus, Pause } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { GalleryContext, SourceSwitch, GallerySplit, GalleryPreview } from '../creation/GalleryControls'
import { GalleryBar } from '../creation/CreationModes'
import { Preview } from '../rendering/Preview'
import { browseFocus } from '../rendering/browseFocus'
import { AnnualButton } from '../packs/PackOffers'
import { id, type Project } from '../projects/model'
import { entitled,layerAccessKeys,blockedLayerKey,canReuseLayers,requireLayers } from './access'
import { BrandChoice, useTemplateColours } from '../brand/TemplateColours'
import { templateColours } from '../brand/templatePalette'
import { useCovers } from './CarouselPreview'
import { carousels, collectionAccess, isCarousel, openCollection } from './collections'
import { normalise } from './photos'
import { libraryTemplates, templateSample, type Key, type Kind, type Template } from './templateLibrary'
export { libraryTemplates } from './templateLibrary'
import './gallery.css'

const keywords:Partial<Record<Key,string>>={
  characters:'Ada Eli Tari 2D 3D walk turn point notebook marche rotation carnet personnages animation',
  wheel:'math mathematics maths mathématiques 3D cercle circle π pi radius rayon geometry géométrie lesson leçon',
  firstline:'documentary design creative process carousel Speakwell sous-titres documentaire montage',
  beam:'3D animation lighthouse robots phare film cinéma',
  moon:'doodle teacher music voiceover lune école',
}
const types:Record<Kind,[string,string]>={
  all:['Templates','Modèles'],poster:['Posters','Affiches'],carousel:['Carousel','Carrousel'],infographic:['Infographic','Infographie'],
  diagram:['Diagram','Diagramme'],video:['Video','Vidéo'],article:['Article','Article'],book:['Book','Livre'],
}
function ChapterPreview({index,fr}:{index:number;fr:boolean}){
  const [src,setSrc]=useState('')
  const [failed,fail]=useState(false)
  useEffect(()=>{
    const request=new AbortController()
    let url=''
    // The web and desktop players consume only local blob playback URLs.
    fetch(chapterClip(index),{signal:request.signal}).then(async r=>{
      if(!r.ok)throw Error()
      const clip=await r.blob()
      if(request.signal.aborted)return
      url=URL.createObjectURL(clip)
      setSrc(url)
    }).catch(()=>{if(!request.signal.aborted)fail(true)})
    return ()=>{request.abort();if(url)URL.revokeObjectURL(url)}
  },[index])
  if(failed)return <p role="status">{fr?'Aperçu indisponible sur cet appareil.':'Preview unavailable on this device.'}</p>
  return src?<video controls muted playsInline preload="metadata" className="cg-film" src={src}
    aria-label={chapters[index][Number(fr)]} onError={()=>fail(true)}/>:<p role="status">{fr?'Chargement…':'Loading…'}</p>
}
export function Film({project,scene,still=false,stillScale=.19,browse=false}:{project:Project;scene:number;still?:boolean;stillScale?:number;browse?:boolean}) {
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
      // Show the finished drawing and the approaching walk before the turn.
      const stage=pg.timing?.stage
      const poster=stage?pg.duration*(stage.pip==='roundTrip'?.25:stage.pip==='point'?.82:.5):pg.duration-.1
      async function paint(){
        const t=running?(performance.now()-start)/1000:poster
        painting=true
        try{
          await player.draw(buffer,project,pg,t,pg.timing!,still?stillScale:.48)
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
  },[project,running,scene,still,stillScale])
  if(still){
    const focus=browse?browseFocus(project.pages[scene],project.format,project.locale):undefined
    return <canvas ref={ref} style={focus?{objectPosition:focus.x+' '+focus.y}:undefined}/>
  }
  return <button type="button" className="cg-film" onClick={()=>play(!running)}>
    <canvas ref={ref}/><span>{running?<Pause size={16}/>:<Play size={16}/>}
      {running?(fr?'Arrêter':'Stop'):(fr?'Lire la scène':'Play scene')} · {project.pages[scene].duration} s</span></button>
}
type Props={openDraft?:(p:Project)=>Promise<void>;blank?:()=>void;kind:Kind;open:(p:Project)=>void;video:(p:Project)=>void;plan:()=>void;builder?:()=>void}
export default function CreativeGallery({kind,open,openDraft,video,plan,builder,blank}:Props) {
  const rights=usePolicy(),{fr}=rights,i=Number(fr),t=(a:string,b:string)=>fr?b:a
  const {enabled,brand}=useTemplateColours()
  const palette=enabled?brand:null, cover=useCovers(kind==='carousel'||kind==='all')
  const {switchSource,ideas}=useContext(GalleryContext)
  const detail=useRef<HTMLElement>(null)
  const [query,search]=useState(''),[selected,select]=useState<Key>(()=>{
    const key=history.state?.versoTemplate
    return kind==='carousel'&&isCarousel(key)?key:'violet'
  })
  const [count,setCount]=useState(3),[slide,go]=useState(0)
  const [progress,updateProgress]=useState('')
  const [busy,wait]=useState(false),[issue,say]=useState('')
  const current=useRef(rights);current.current=rights
  const alive=useRef(true)
  useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[])
  const [filter,setFilter]=useState('all')
  const groups=[['all',t('All videos','Toutes les vidéos')],['explainer',t('Explainers','Vidéos explicatives')],['doodle',t('Doodles','Dessins animés')],['film',t('Short films','Courts métrages')]]
  const section=(e:Template)=>e.key==='beam'||e.key==='characters'||e.key==='firstline'?'film':e.key==='doodle'?'doodle':'explainer'
  const term=normalise(query)
  const matches=libraryTemplates.filter(e=>(kind==='all'||kind===e.kind)&&(!e.pack||features.packs)&&
    (e.kind!=='video'||features.video) &&
    (kind!=='video'||filter==='all'||filter===section(e))&&
    normalise([e.kind==='video'?section(e):'',isCarousel(e.key)?carousels[e.key].keywords:keywords[e.key]??'',...e.name,...types[e.kind],e.pack??''].join(' ')).includes(term))
  const exact=term&&matches.find(e=>e.name.some(title=>normalise(title)===term))
  const list=exact?[exact]:matches
  const choice=list.find(e=>e.key===selected)??list[0]
  const album=choice?.key
  const samples=useMemo(()=>{
    const make=(key:Parameters<typeof templateSample>[0])=>templateColours(templateSample(key,fr?'fr':'en',count),palette)
    return {'poster.market':make('poster.market'),'poster.atelier':make('poster.atelier'),characters:make('characters'),wheel:make('wheel'),firstline:make('firstline'),beam:make('beam'),doodle:make('doodle'),moon:make('moon'),infographic:make('infographic'),diagram:make('diagram'),video:make('video')}
  },[fr,count,palette])
  function sample(e:Template,large=false){
    const key=e.key
    if(isCarousel(key))return cover(key,large&&slide<e.pages?slide:0,large?.55:.28,e.name[i])
    const p=samples[key]
    if(key==='firstline'&&large&&slide>0&&slide<=chapters.length)
      return <ChapterPreview index={slide-1} key={slide} fr={fr}/>
    if(key==='firstline')return <Film project={p} scene={0} still={!large} key={key}/>
    if(key==='characters'&&!large)return <Film project={p} scene={5} still/>
    if(key==='wheel'&&!large)return <Film project={p} scene={0} still/>
    if(key==='beam'&&!large)return <Film project={p} scene={1} still/>
    if(large&&e.kind==='video')return <Film project={p} scene={slide<e.pages?slide:0} key={key+slide}/>
    return <Preview p={p.pages[0]} format={p.format} lang={p.locale} scale={large?.65:.33}/>
  }
  // Keep previews available, including those with more scenes than this plan.
  // Only the real copy can load recordings, original photos or editable layers.
  function sceneKeys(e:Template){
    if(e.key==='firstline')return ['video.clips']
    if(e.key==='beam')return ['video.stage']
    if(e.key==='characters'||e.key==='wheel')
      return [...new Set(samples[e.key].pages.flatMap(p=>getSceneAccess(p.timing)))]
    return []
  }
  function rule(e:Template,r=rights){
    const key='template.'+e.key
    if(isCarousel(e.key))return collectionAccess(e.key).find(k=>!r.enabled(k))??key
    if(!r.enabled(key))return key
    const blocked=sceneKeys(e).find(k=>!r.enabled(k))
    if(blocked)return blocked
    if(!r.enabled('tool.templates'))return 'tool.templates'
    if(e.kind==='video'&&!r.enabled('video'))return 'video'
    return blockedLayerKey(samples[e.key].pages.flatMap(p=>p.layers??[]),r)??key
  }
  const locked=(e:Template)=>!rights.enabled(rule(e))||!entitled(e.pack,rights)
  function requirements(e:Template) {
    if(isCarousel(e.key))return collectionAccess(e.key)
    return ['template.'+e.key,...sceneKeys(e),'tool.templates','tool.graphics',...(e.kind==='video'?['video']:[]),
      ...(e.pack?['pack.'+e.pack]:[]),
      ...layerAccessKeys(samples[e.key].pages.flatMap(p=>p.layers??[]))]
  }
  async function launch(e:Template){
    if(!rights.requireAccess(rule(e)))return
    if(!entitled(e.pack,rights))return plan()
    wait(true);say('')
    try {
      const d=isCarousel(e.key)?await openCollection(e.key,rights,()=>current.current):structuredClone(samples[e.key])
      const r=current.current
      if(!alive.current)return
      if(!r.requireAccess(rule(e,r))||d&&!requireLayers(d.pages.flatMap(p=>p.layers??[]),r))return
      if(!d || !r.enabled('tool.templates')||!r.can('assets.read')||!entitled(e.pack,r)||d.pages.length>r.projectLimit(d)||
        !canReuseLayers(d.pages.flatMap(p=>p.layers??[]),r)||e.kind==='video'&&!r.enabled('video')){
        say(t('Check your page limit or workspace access.','Vérifiez la limite de pages et vos droits.'));return
      }
      const copy=e.kind==='carousel'?templateColours(d,palette):d
      copy.id=id()
      if(e.kind!=='video')return open(copy)
      let rollback:(()=>Promise<unknown>)|undefined
      try {
        if(e.key==='firstline')rollback=await attachFirstLine(copy,r.enabled('video.audio'),(n,total)=>updateProgress(n+' / '+total))
        if(e.key==='beam'){
          const {attachFeature}=await import('../video/films/feature')
          rollback=await attachFeature(copy,r.enabled('video.audio'))
        }
        if(e.key==='moon'&&r.enabled('video.audio')){
          const {attachMoonAudio}=await import('../video/motionAudio')
          rollback=await attachMoonAudio(copy.id)
        }
        if(!alive.current || !current.current.requireAccess(rule(e,current.current)) || !current.current.can('projects.write') || !current.current.enabled('video') ||
          (rollback&&r.enabled('video.audio')&&!current.current.enabled('video.audio'))){await rollback?.();return}
        if(openDraft)await openDraft(copy)
        else video(copy)
      } catch(error){
        await rollback?.()
        if(alive.current)say(error instanceof Error?error.message:t('Could not load the recording.','Audio indisponible.'))
      }
    }catch{if(alive.current)say(t('Could not open this design.','Impossible d’ouvrir cette création.'))}
    finally{if(alive.current){wait(false);updateProgress('')}}
  }
  return <section className="cg-library" data-kind={kind}>
    <GalleryBar title={kind==='all'?t('Template library','Bibliothèque de modèles'):kind==='poster'?t('Page templates','Modèles de page'):types[kind][i]}
      help={kind==='poster'?{label:t('About page templates','À propos des modèles de page'),text:t('Reusable page layouts. Official projects are complete editable starters.','Compositions réutilisables. Les projets officiels sont des projets complets et modifiables.')}:undefined}
      search={{term:query,label:t('Search templates','Rechercher un modèle'),set:value=>{search(value);go(0);say('')}}}>
      {builder&&<button className="sb" onClick={builder}>{t('Build from text','À partir du texte')}</button>}
    </GalleryBar>
    <div className="tc-row"><SourceSwitch value="visual" change={switchSource} ideas={ideas}/><BrandChoice/></div>
    {kind==='video'&&<div className="cg-groups" role="group" aria-label={t('Video categories','Catégories de vidéo')}>
      {groups.map(([value,label])=><button type="button" className="sb" key={value} aria-pressed={filter===value}
        onClick={()=>{setFilter(value);go(0);say('')}}>{label}</button>)}
    </div>}
    {choice?<GallerySplit className="cg-content" results={<div className="cg-cards">
        {list.map(e=><button className="cg-card" key={e.key} data-template={e.key} aria-pressed={choice.key===e.key}
          onClick={()=>{
            select(e.key);go(0);say('')
            if(window.innerWidth<=900)requestAnimationFrame(()=>detail.current?.scrollIntoView({block:'center'}))
          }}>
          <span className={e.kind==='video'?'cg-art cg-video':'cg-art'}>{sample(e)}</span>
          <b>{e.name[i]}</b><small>{e.kind==='video'?
            (e.key==='characters'?t('2D and 3D · 9 scenes','2D et 3D · 9 scènes'):
            e.key==='wheel'?t('Maths · '+e.pages+' scenes','Maths · '+e.pages+' scènes'):
            e.key==='firstline'?t('Documentary · 15 chapters · 15 min','Documentaire · 15 chapitres · 15 min'):e.key==='beam'?t('3D film · 28 scenes · 5 min','Film 3D · 28 scènes · 5 min'):e.key==='moon'?t('Explainer · 12 scenes · 3 min','Explication · 12 scènes · 3 min'):
            e.key==='doodle'?t('Starter · 1 scene · 9 s','Départ · 1 scène · 9 s'):t('Explainer · 1 scene','Explication · 1 scène')):
            types[e.kind][i]}{e.pages>1&&e.kind!=='video'?' · '+e.pages+' '+t('slides','pages'):''}</small>
        </button>)}
      </div>} preview={<GalleryPreview className="cg-selected" title={choice.name[i]} heading="h3"
        label={t('Selected preview','Aperçu de la sélection')} asideRef={detail}>
        <div className="cg-focus">{sample(choice,true)}</div>
        {choice.key==='firstline'?<>
          <label className="cg-shot">{t('Chapter','Chapitre')}<select value={slide} onChange={e=>go(+e.target.value)}>
            <option value={0}>{t('Opening titles','Générique')}</option>
            {chapters.map((pair,n)=><option key={n} value={n+1}>{String(n+1).padStart(2,'0')} · {pair[i]}</option>)}
          </select></label>
          <p>{t('Preview the original recordings. Open a copy to edit the cuts, English subtitles and credits.','Découvrez les prises originales. Ouvrez une copie pour modifier le montage, les sous-titres anglais et le générique.')}</p>
          {rights.enabled('video.audio')&&<p>{t('Includes English narration and three music tracks.','Narration anglaise et trois pistes musicales.')}</p>}
        </>:choice.key==='beam'||choice.key==='characters'||choice.key==='wheel'?<>
          <label className="cg-shot">{t('Scene','Scène')}<select value={slide} onChange={e=>go(+e.target.value)}>
            {samples[choice.key].pages.map((p,n)=><option key={p.id} value={n}>{String(n+1).padStart(2,'0')} · {p[fr?'fr':'en'].title||p[fr?'fr':'en'].alt}</option>)}
          </select></label>
          {choice.key==='characters'?<p>{t('Direct Ada, Eli and Tari. Try the walk towards the camera in scene 9. Add your own voiceover.',
            'Dirigez Ada, Eli et Tari. Essayez la marche vers la caméra dans la scène 9. Ajoutez votre voix.')}</p>:
            choice.key==='wheel'?<p>{t('Change the wheel radius and watch the measurements update. Add your own narration.',
              'Modifiez le rayon de la roue et observez les mesures changer. Ajoutez votre narration.')}</p>:<>
              <p>{t('Silent preview · 3D cast, camera moves and subtitles','Aperçu muet · Personnages 3D, caméra et sous-titres')}</p>
              {rights.enabled('video.audio')&&<p>{t('Includes English dialogue, music and effects on five tracks.','Dialogue anglais, musique et effets sur cinq pistes.')}</p>}
            </>}
        </>:choice.key==='moon'?<>
          <div className="cg-slides">{samples.moon.pages.map((page,n)=><button type="button" key={page.id}
            title={page[samples.moon.locale].title} aria-label={t('Scene ','Scène ')+(n+1)} aria-pressed={slide===n}
            onClick={()=>go(n)}><Preview p={page} format={samples.moon.format} lang={samples.moon.locale} scale={.10}/></button>)}</div>
          <p>{t('Silent scene preview. ','Aperçu sans son. ')}{rights.enabled('video.audio')?
            t('Your copy includes the English voiceover and music on separate tracks.','Votre copie inclut la voix anglaise et la musique sur deux pistes.'):
            t('Audio is unavailable on this plan. Your copy will be silent.','Cette offre ouvre une copie sans audio.')}</p>
          {!locked(choice)&&choice.pages>(choice.kind==='video'?rights.videoScenes:rights.pages)&&<p role="status">{t('This film needs 12 scenes. Try the one-scene Doodle animation starter.','Ce film exige 12 scènes. Essayez Animation dessinée avec une scène.')}</p>}
        </>:choice.key==='doodle'?<p>{t('Change the illustration and words, then press Play to see the hand draw them.','Modifiez le dessin et le texte, puis lancez la lecture pour les voir se dessiner.')}</p>:choice.kind==='poster'?null:isCarousel(album)?<div className="cg-slides">
          {Array.from({length:choice.pages},(_,n)=><button key={n} aria-label={'Page '+(n+1)} aria-pressed={slide===n}
            onClick={()=>go(n)}>{cover(album,n,.1)}</button>)}
        </div>:<div className="cg-steps"><button className="sb" aria-label={t('Remove a step','Retirer une étape')} disabled={count===2} onClick={()=>setCount(count-1)}><Minus size={16}/></button>
          <span>{count} {t('steps','étapes')}</span><button className="sb" aria-label={t('Add a step','Ajouter une étape')} disabled={count===5} onClick={()=>setCount(count+1)}><Plus size={16}/></button></div>}
        {issue&&<p role="alert">{issue}</p>}
        <PreviewActions className="cg-actions" access={requirements(choice)} pages={choice.pages}>
          <button type="button" disabled={busy||!rights.can('projects.write')}
            className="sb dark" onClick={()=>choice.pages>(choice.kind==='video'?rights.videoScenes:rights.pages)?plan():void launch(choice)}>
            {busy?t('Opening','Ouverture')+' '+progress:t('Open a copy','Ouvrir une copie')}<ArrowUpRight size={16}/>
          </button>
        </PreviewActions>
        {choice.pack&&!entitled(choice.pack,rights)&&!choice.preview&&features.plans&&<AnnualButton offerKey={'pack.'+choice.pack}/>}
      </GalleryPreview>}/>:<div className="cg-empty"><p>{query?t('No matching templates.','Aucun modèle correspondant.'):
      t('Start from a blank page or generate a layout for your topic.','Ouvrez une page vierge ou générez une composition pour votre sujet.')}</p>
      <div className="cg-actions">
      {query?<button type="button" className="sb" onClick={()=>{search('');go(0)}}>{t('Clear search','Effacer la recherche')}</button>
        :blank&&<button type="button" className="sb dark" onClick={blank}><Plus size={16}/>{t('Open blank canvas','Ouvrir le canevas vierge')}</button>}
      {ideas&&<button type="button" className="sb" onClick={()=>switchSource('ideas')}>{t('Generate ideas','Générer des idées')}<ArrowUpRight size={16}/></button>}
      </div>
    </div>}
  </section>
}
