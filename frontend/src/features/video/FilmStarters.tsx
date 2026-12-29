import { PreviewActions } from '../plans/PreviewActions'
import { StarterGallery } from '../creation/StarterGallery'
import { GalleryFilter } from '../creation/CreationModes'
import { usePolicy } from '../../app/Policy'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Download, Languages, Pause, Play } from 'lucide-react'
import type { Locale, Project } from '../projects/model'
import { saveBlob } from '../../adapters/platform'
import { renderBlob } from '../rendering/render'
import { Preview } from '../rendering/Preview'
import { Dialog } from '../../ui/UI'
import { renderer } from './motion'
import { buildFilmStarter, filmPoster, starterKeys, starterLabel, type Starter } from './FilmStartersData'
import { ReelPoster, ReelPreview, startReel } from './Reel'
import './FilmStarters.css'

type Open = { open: (p: Project) => void; defaultLocale?: Locale; openDraft?:(p:Project)=>Promise<void> }
const duration = (p: Project) => p.pages.reduce((sum, g) => sum + g.duration, 0)
const clock = (seconds: number) => Math.floor(seconds/60)+':' + String(Math.floor(seconds%60)).padStart(2, '0')

function FilmPreview({ project, open, close, access, featureAction }: { featureAction?:React.ReactNode; project: Project; access:string; close: () => void } & Open) {
  const {fr,can,requireAccess}=usePolicy()
  const [playing, play] = useState(false)
  const [time, seek] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notice, status] = useState('')
  const monitor = useRef<HTMLCanvasElement>(null)
  const total = duration(project)
  const cuts = useMemo(() => {
    let at = 0
    return project.pages.map((page) => {
      const start = at
      at += page.duration
      return { page, start }
    })
  }, [project])
  const active = cuts.filter((c) => time >= c.start).at(-1)!
  useEffect(() => {
    if (!playing) return
    const origin = performance.now() - time * 1000
    let frame = 0,
      previous = -1
    const advance = (now: number) => {
      const elapsed = Math.max(0, (now - origin) / 1000)
      if (elapsed >= total) {
        seek(total)
        play(false)
        return
      }
      // Throttle the small gallery monitor. Saved video still renders at 30 fps.
      if (elapsed - previous >= 1 / 15) {
        seek(elapsed)
        previous = elapsed
      }
      frame = requestAnimationFrame(advance)
    }
    frame = requestAnimationFrame(advance)
    return () => cancelAnimationFrame(frame)
  }, [playing, total])
  const engine = useMemo(() => renderer(), [project])
  const queue = useRef(Promise.resolve())
  useEffect(() => () => engine.dispose(), [engine])
  useEffect(() => {
    let current = true
    queue.current = queue.current
      .then(async () => {
        if (!current || !monitor.current) return
        await engine.draw(
          monitor.current,
          project,
          active.page,
          time - active.start,
          active.page.timing!,
          0.34,
        )
      })
      .catch(() => {
        if (current) {
          play(false)
          status(fr?'Aperçu indisponible.':'Unable to preview this frame.')
        }
      })
    return () => {
      current = false
    }
  }, [time, active, engine, project])
  function jump(to: number) {
    play(false)
    seek(to)
    status('')
  }
  async function cover() {
    if(!requireAccess(access))return
    play(false)
    setBusy(true)
    status('')
    // Render the chosen frame independently of the reduced gallery preview.
    const full = renderer()
    const canvas = document.createElement('canvas')
    try {
      await full.draw(canvas, project, active.page, time - active.start, active.page.timing!)
      const result = await saveBlob(await renderBlob(canvas), 'video-cover.png')
      status(result === 'cancelled' ? (fr?'Enregistrement annulé.':'Cover save cancelled.') : (fr?'Couverture exportée.':'Cover exported.'))
    } catch {
      status(fr?'Export impossible. Réessayez.':'Unable to export the cover. Try again.')
    } finally {
      canvas.width = 0
      full.dispose()
      setBusy(false)
    }
  }
  return (
    <Dialog title={project.name} close={close} closeLabel={fr?'Fermer':'Close'} width={730}>
      <div className="fs-preview">
        <div className="fs-monitor">
          <canvas aria-label={fr?"Image sélectionnée":"Selected video frame"} ref={monitor} />
        </div>
        <div className="fs-panel">
          <small>{cuts.length} {fr?'scènes':'scenes'} · {featureAction?'1920 × 1080':'1080 × 1920'} px · {project.locale.toUpperCase()}</small>
          <div className="fs-transport">
            <button
              className="sb dark"
              aria-label={playing ? (fr?'Mettre en pause':'Pause preview') : (fr?'Lire l’aperçu':'Play preview')}
              onClick={() => {
                if (time >= total) seek(0)
                play(!playing)
              }}
            >
              {playing ? <Pause /> : <Play />}
            </button>
            <input
              aria-label={fr?"Position de lecture":"Preview time"}
              type="range"
              min={0}
              max={total * 30}
              step={1}
              value={Math.round(time * 30)}
              onChange={(e) => jump(+e.target.value / 30)}
            />
            <small>
              {clock(time)} / {clock(total)}
            </small>
          </div>
          <div className="fs-list" aria-label={fr?"Scènes":"Scenes"} role="group">
            {cuts.map(({ page, start }, i) => (
              <button
                key={page.id}
                aria-pressed={page === active.page}
                onClick={() => jump(start + Math.ceil(30 * (page.timing?.dissolve ?? 0)) / 30)}
              >
                <span>{String(i + 1).padStart(2, '0')}</span>
                <b>{(page[project.locale].title||page[project.locale].alt).replaceAll('\n', ' ')}</b>
                <small>{page.duration}s</small>
              </button>
            ))}
          </div>
          <small>
            {fr?'Choisissez une image de couverture. Dans Vidéo, sélectionnez une scène puis Texte pour la modifier.'
              :'Choose a frame to save as your cover. In Video, select a scene and choose Text to change the wording.'}
          </small>
          <div className="fs-actions">
            <PreviewActions access={[access,'tool.templates']}>
            <button className="sb" disabled={busy} onClick={cover}>
              <Download />
              {fr?'Enregistrer la couverture':'Save cover'}
            </button>
            {featureAction??(can('projects.write')&&<button className="sb dark"  data-access={access} disabled={busy} onClick={() => {if(requireAccess(access))open(project)}}>
              {fr?'Utiliser le modèle':'Use template'}
              <ArrowRight />
            </button>)}
            </PreviewActions>
          </div>
          {notice && <small role="status">{notice}</small>}
        </div>
      </div>
    </Dialog>
  )
}

type Movie = { key: Starter|'beam'|'reel'; name: string; kind: string }
function Still({movie,locale,large=false}:{movie:Movie;locale:Locale;large?:boolean}) {
  const {fr}=usePolicy()
  const [poster,ready]=useState<Awaited<ReturnType<typeof filmPoster>>>()
  const [failed,fail]=useState(false)
  useEffect(()=>{
    if(movie.key==='reel')return
    let live=true
    const get=movie.key==='beam'?import('./films/feature').then(({featureProject})=>{
      const p=featureProject('beam',locale,true)
      return {page:p.pages[0],format:p.format,count:p.pages.length,seconds:duration(p)}
    }):filmPoster(movie.key)
    get.then(doc=>{if(live)ready(doc)}).catch(()=>{if(live)fail(true)})
    return ()=>{live=false}
  },[movie.key,locale])
  if(failed)return <small>{fr?'Aperçu indisponible':'Preview unavailable'}</small>
  if(!poster&&movie.key!=='reel')return <small>{fr?'Chargement…':'Loading…'}</small>
  return <>
    {poster?<Preview p={poster.page} format={poster.format} lang={locale} scale={large?.56:.32}/>
      :<ReelPoster locale={locale}/>}
    {!large&&<span className="fs-duration"><Play size={13} fill="currentColor"/>{clock(poster?.seconds??9)}</span>}
  </>
}

function UseFilm({movie,locale,open,openDraft}:{movie:Movie;locale:Locale}&Open) {
  const {fr,can,requireAccess}=usePolicy()
  const [failed,fail]=useState(false)
  const [busy,wait]=useState(false)
  const job=useRef<AbortController|null>(null)
  useEffect(()=>()=>job.current?.abort(),[])
  const access=movie.key==='beam'?'template.beam':'template.film.'+movie.key
  async function edit(){
    if(job.current||!requireAccess(access))return
    const controller=job.current=new AbortController()
    wait(true);fail(false)
    try {
      if(movie.key==='beam'){
        if(!openDraft)throw Error('Unavailable')
        await (await import('./films/feature')).startFeature(movie.key,locale,openDraft,controller.signal)
      }else if(movie.key==='reel'){
        if(openDraft)await startReel({name:movie.name,locale,open:openDraft},controller.signal)
      }else{
        const doc=await buildFilmStarter(movie.key,locale)
        if(!controller.signal.aborted)open(doc)
      }
    } catch {if(!controller.signal.aborted)fail(true)}
    finally {job.current=null;if(!controller.signal.aborted)wait(false)}
  }
  if(!can('projects.write'))return <small>{fr?'Aperçu uniquement':'Preview only'}</small>
  return <>
    <button className="sb dark" data-access={access} type="button" onClick={edit} disabled={busy}>
      {busy?(fr?'Ouverture…':'Opening…'):(fr?'Utiliser le modèle':'Use template')} <ArrowRight size={16}/>
    </button>
    {failed&&<small role="alert">{fr?'Ouverture impossible. Réessayez.':'Could not open this template. Try again.'}</small>}
  </>
}

function MotionPreview({movie,locale,open,close,openDraft}:{
  movie:Movie; locale:Locale; close:()=>void
}&Open){
  const {fr}=usePolicy()
  const [project,ready]=useState<Project>()
  const [failed,fail]=useState(false)
  useEffect(()=>{
    if(movie.key==='reel')return
    let live=true
    const get=movie.key==='beam'?import('./films/feature').then(f=>f.featureProject('beam',locale,true)):buildFilmStarter(movie.key,locale)
    get.then(p=>{if(live)ready(p)}).catch(()=>{if(live)fail(true)})
    return ()=>{live=false}
  },[movie.key,locale])
  if(project)return <FilmPreview featureAction={movie.key==='beam'?<UseFilm movie={movie} locale={locale} open={open} openDraft={openDraft}/>:undefined} access={movie.key==='beam'?'template.beam':'template.film.'+movie.key} project={project} open={open} close={close}/>
  return <Dialog title={movie.name} close={close} closeLabel={fr?'Fermer':'Close'} width={730}>
    <p role="status">{failed?(fr?'Aperçu indisponible. Réessayez.':'Preview unavailable. Try again.'):
      (fr?'Chargement…':'Loading…')}</p>
  </Dialog>
}

export function FilmStarters(props: Open) {
  return usePolicy().enabled('video') ? <VideoTemplates {...props} /> : null
}
const genres:Record<Movie['key'],string> = {
  beam:'story',
  tip:'tutorial', crop:'tutorial', testimonial:'story', film:'story', reel:'story',
  demo:'product', service:'product', event:'event', running:'event',
}
function VideoTemplates({ open, openDraft, defaultLocale }: Open) {
  const {fr,pages}=usePolicy()
  const [locale,language]=useState<Locale>(defaultLocale??(fr?'fr':'en'))
  const [selected,preview]=useState<Movie>()
  const [term,search]=useState('')
  const [category,filter]=useState('all')
  const movies:Movie[]=starterKeys.map(key=>({key,...starterLabel(key,locale)}))
  if(openDraft&&pages>=3)movies.unshift({key:'reel',name:locale==='fr'?'Études de mouvement':'Motion studies',
    kind:fr?'3 séquences MP4':'3 MP4 clips'})
  if(openDraft)movies.push({key:'beam',name:locale==='fr'?'Le dernier rayon':'The Last Beam',
    kind:fr?'Animation 3D · Voix anglaises':'3D animation · English voices'})
  const visible=movies.filter(({key,name,kind})=>
    (category==='all'||genres[key]===category) &&
    (name+' '+kind+(key==='reel'?(fr?' animation montage':' animation'):'')).toLocaleLowerCase()
      .includes(term.trim().toLocaleLowerCase()))
  const close=()=>preview(undefined)
  const use=(movie:Movie)=><UseFilm key={movie.key+locale} movie={movie} locale={locale} open={open} openDraft={openDraft}/>
  return <>
    <StarterGallery
      className="fs-gallery"
      title={fr?'Modèles vidéo':'Video templates'}
      search={{label:fr?'Rechercher une vidéo':'Search videos',term,set:search}}
      filters={<>
        <GalleryFilter label={fr?'Catégorie':'Category'} value={category} set={filter} options={[
          ['all',fr?'Toutes les catégories':'All categories'], ['tutorial',fr?'Tutoriels':'Tutorials'],
          ['story',fr?'Récits':'Stories'], ['product',fr?'Produits et services':'Products and services'],
          ['event',fr?'Événements':'Events'],
        ]}/>
        <label className="sv-language">
          <Languages size={16}/>
          <select aria-label={fr?'Langue du modèle':'Template language'} value={locale}
            onChange={e=>language(e.target.value as Locale)}>
            <option value="en">English</option><option value="fr">Français</option>
          </select>
        </label>
      </>}
      clear={()=>{search('');filter('all')}}
      items={visible}
      identify={movie=>movie.key}
      name={movie=>movie.name}
      summary={movie=>movie.kind}
      thumbnail={movie=><Still key={movie.key} movie={movie} locale={locale}/>}
      preview={movie=><Still key={movie.key} movie={movie} locale={locale} large/>}
      details={movie=><small>{movie.key==='beam'?'1920 × 1080':movie.key==='reel'?'1080 × 1350':'1080 × 1920'} px · {locale.toUpperCase()}</small>}
      onExpand={preview}
      access={movie=>movie.key==='beam'?'template.beam':'template.film.'+movie.key}
      previewAction={movie=><button className="sb" type="button" onClick={()=>preview(movie)}>
          <Play size={15}/> {fr?'Lire la vidéo':'Preview video'}
        </button>}
      actions={use}
    />
    {selected&&(selected.key==='reel'?
      <ReelPreview fr={fr} locale={locale} name={selected.name} close={close} action={<PreviewActions access={['template.film.reel','tool.templates']}>{use(selected)}</PreviewActions>}/>:
      <MotionPreview movie={selected} locale={locale} open={open} openDraft={openDraft} close={close}/>)}
  </>
}
