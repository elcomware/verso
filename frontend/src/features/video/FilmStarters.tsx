import { GalleryBar, GalleryFilter, GalleryReset } from '../creation/CreationModes'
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
import { Reel } from './Reel'
import './FilmStarters.css'

type Open = { open: (p: Project) => void; defaultLocale?: Locale; openDraft?:(p:Project)=>Promise<void> }
const duration = (p: Project) => p.pages.reduce((sum, g) => sum + g.duration, 0)
const clock = (seconds: number) => '0:' + String(Math.floor(seconds)).padStart(2, '0')

function FilmPreview({ project, open, close }: { project: Project; close: () => void } & Open) {
  const {fr}=usePolicy()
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
    <Dialog title={project.name} close={close} width={730}>
      <div className="fs-preview">
        <div className="fs-monitor">
          <canvas aria-label={fr?"Image sélectionnée":"Selected video frame"} ref={monitor} />
        </div>
        <div className="fs-panel">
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
                <b>{page[project.locale].title.replaceAll('\n', ' ')}</b>
                <small>{page.duration}s</small>
              </button>
            ))}
          </div>
          <small>
            {fr?'Choisissez une image de couverture. Dans Vidéo, sélectionnez une scène puis Texte pour la modifier.'
              :'Choose a frame to save as your cover. In Video, select a scene and choose Text to change the wording.'}
          </small>
          <div className="fs-actions">
            <button className="sb" disabled={busy} onClick={cover}>
              <Download />
              {fr?'Enregistrer la couverture':'Save cover'}
            </button>
            <button className="sb dark" disabled={busy} onClick={() => open(project)}>
              {fr?'Utiliser le modèle':'Use template'}
              <ArrowRight />
            </button>
          </div>
          {notice && <small role="status">{notice}</small>}
        </div>
      </div>
    </Dialog>
  )
}

function FilmCard({
  starter,
  locale,
  preview,
  open,
}: { starter: Starter; locale: Locale; preview: (p: Project) => void } & Open) {
  const {fr}=usePolicy()
  const [poster, ready] = useState<Awaited<ReturnType<typeof filmPoster>>>()
  const pending = useRef(0)
  const [busy, wait] = useState(false)
  useEffect(() => {
    wait(false)
    return () => { pending.current++ }
  }, [starter, locale])
  async function choose(action: (p:Project) => void) {
    const request = ++pending.current
    wait(true)
    try {
      const doc = await buildFilmStarter(starter, locale)
      if (request === pending.current) action(doc)
    } catch {
      if (request === pending.current) fail(true)
    } finally {
      if (request === pending.current) wait(false)
    }
  }
  const [failed, fail] = useState(false)
  const [revision, retry] = useState(0)
  const { name, kind } = starterLabel(starter, locale)
  useEffect(() => {
    let live = true
    fail(false)
    filmPoster(starter)
      .then((doc) => {
        if (live) ready(doc)
      })
      .catch(() => {
        if (live) fail(true)
      })
    return () => {
      live = false
    }
  }, [starter, revision])
  return (
    <article className="fs-card">
      {failed ? (
        <button className="fs-retry" onClick={() => retry(revision + 1)}>
          {fr?'Recharger':'Reload'} {name}
        </button>
      ) : (
        <button
          className="fs-art"
          disabled={!poster || busy || failed}
          aria-label={(fr?'Aperçu de ':'Preview ') + name}
          onClick={() => choose(preview)}
        >
          {poster && (
            <>
              <Preview p={poster.page} format={poster.format} lang={locale} scale={0.32} />
              <span data-preview={fr?"Aperçu":"Preview"}>
                <Play size={14} fill="currentColor" /> {clock(poster.seconds)}
              </span>
            </>
          )}
        </button>
      )}
      <div className="fs-caption">
        <div>
          <h3>{name}</h3>
          <small>
            {kind} · {poster?.count || '…'} {fr?'scènes':'scenes'}
          </small>
        </div>
        <button
          className="sb"
          aria-label={(fr?'Utiliser ':'Use ') + name}
          disabled={!poster || busy || failed}
          onClick={() => choose(open)}
        >
          {fr?'Utiliser':'Use'}
          <ArrowRight size={16} />
        </button>
      </div>
    </article>
  )
}

export function FilmStarters(props: Open) {
  return usePolicy().enabled('video') ? <VideoTemplates {...props} /> : null
}
const genres:Record<Starter,string> = {
  tip:'tutorial', crop:'tutorial', testimonial:'story', film:'story',
  demo:'product', service:'product', event:'event', running:'event',
}
function VideoTemplates({ open, openDraft, defaultLocale = 'en' }: Open) {
  const [locale, language] = useState<Locale>(defaultLocale)
  const [selected, preview] = useState<Project>()
  const {fr,pages}=usePolicy()
  const [term,search]=useState('')
  const [category,filter]=useState('all')
  const reelName=locale==='fr'?'Études de mouvement':'Motion studies'
  const reel=!!openDraft && pages>=3 && (category==='all'||category==='story') &&
    (reelName+' mp4 '+(fr?'animation montage':'animation clips')).toLocaleLowerCase().includes(term.trim().toLocaleLowerCase())
  const visible=starterKeys.filter(key=>{
    if(category!=='all' && genres[key]!==category)return false
    const {name,kind}=starterLabel(key,locale)
    return (name+' '+kind).toLocaleLowerCase().includes(term.trim().toLocaleLowerCase())
  })
  return (
    <section className="fs-gallery" aria-label="Video templates">
      <div className="fs-heading">
        <GalleryBar title={fr?'Modèles vidéo':'Video templates'}
          search={{label:fr?'Rechercher une vidéo':'Search videos',term,set:search}}>
          <GalleryFilter label={fr?'Catégorie':'Category'} value={category} set={filter} options={[
            ['all',fr?'Toutes les catégories':'All categories'], ['tutorial',fr?'Tutoriels':'Tutorials'],
            ['story',fr?'Récits':'Stories'], ['product',fr?'Produits et services':'Products and services'],
            ['event',fr?'Événements':'Events'],
          ]}/>
          <label className="sv-language">
            <Languages size={16} />
            <select aria-label={fr?"Langue du modèle":"Template language"} value={locale}
              onChange={(e) => language(e.target.value as Locale)}>
              <option value="en">English</option>
              <option value="fr">Français</option>
            </select>
          </label>
        </GalleryBar>
      </div>
      {!reel&&!visible.length&&<GalleryReset fr={fr} clear={()=>{search('');filter('all')}}/>}
      <div className="fs-grid">
        {reel&&<Reel name={reelName} locale={locale} fr={fr} open={openDraft!}/>}
        {visible.map((key) => (
          <FilmCard key={key} starter={key} locale={locale} preview={preview} open={open} />
        ))}
      </div>
      {selected && <FilmPreview project={selected} open={open} close={() => preview(undefined)} />}
    </section>
  )
}
