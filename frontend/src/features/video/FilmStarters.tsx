import { GalleryBar, GalleryReset } from '../../pro/CreationModes'
import { usePolicy } from '../../Policy'
import { features } from '../release'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Download, Languages, Pause, Play } from 'lucide-react'
import type { Locale, Project } from '../../model'
import { saveBlob } from '../../platform'
import { renderBlob } from '../../render'
import { Preview } from '../../Preview'
import { Dialog } from '../../pro/UI'
import { renderer } from './motion'
import { buildFilmStarter, starterKeys, starterLabel, type Starter } from './FilmStartersData'
import './FilmStarters.css'

type Open = { open: (p: Project) => void; defaultLocale?: Locale }
const duration = (p: Project) => p.pages.reduce((sum, g) => sum + g.duration, 0)
const clock = (seconds: number) => '0:' + String(Math.floor(seconds)).padStart(2, '0')

function FilmPreview({ project, open, close }: { project: Project; close: () => void } & Open) {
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
          status('Unable to preview this frame.')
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
    try {
      const canvas = document.createElement('canvas')
      await full.draw(canvas, project, active.page, time - active.start, active.page.timing!)
      const result = await saveBlob(await renderBlob(canvas), 'video-cover.png')
      status(result === 'cancelled' ? 'Cover save cancelled.' : 'Cover exported.')
    } catch {
      status('Unable to export the cover. Try again.')
    } finally {
      full.dispose()
      setBusy(false)
    }
  }
  return (
    <Dialog title={project.name} close={close} width={730}>
      <div className="fs-preview">
        <div className="fs-monitor">
          <canvas aria-label="Selected video frame" ref={monitor} />
        </div>
        <div className="fs-panel">
          <div className="fs-transport">
            <button
              className="sb dark"
              aria-label={playing ? 'Pause preview' : 'Play preview'}
              onClick={() => {
                if (time >= total) seek(0)
                play(!playing)
              }}
            >
              {playing ? <Pause /> : <Play />}
            </button>
            <input
              aria-label="Preview time"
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
          <div className="fs-list" aria-label="Scenes" role="group">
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
            Choose a frame to save as your cover. In Video, select a scene and choose Text to change the
            wording.
          </small>
          <div className="fs-actions">
            <button className="sb" disabled={busy} onClick={cover}>
              <Download />
              Save cover
            </button>
            <button className="sb dark" disabled={busy} onClick={() => open(project)}>
              Use template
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
  const [project, ready] = useState<Project>()
  const [failed, fail] = useState(false)
  const [revision, retry] = useState(0)
  const { name, kind } = starterLabel(starter, locale)
  useEffect(() => {
    let live = true
    fail(false)
    buildFilmStarter(starter, 'en')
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
  const selected = project && { ...project, name, locale }
  return (
    <article className="fs-card">
      {failed ? (
        <button className="fs-retry" onClick={() => retry(revision + 1)}>
          Reload {name}
        </button>
      ) : (
        <button
          className="fs-art"
          disabled={!selected}
          aria-label={'Preview ' + name}
          onClick={() => selected && preview(selected)}
        >
          {selected && (
            <>
              <Preview p={selected.pages[0]} format={selected.format} lang={locale} scale={0.32} />
              <span>
                <Play size={14} fill="currentColor" /> {clock(duration(selected))}
              </span>
            </>
          )}
        </button>
      )}
      <div className="fs-caption">
        <div>
          <h3>{name}</h3>
          <small>
            {kind} · {project?.pages.length || '…'} scenes
          </small>
        </div>
        <button
          className="sb"
          aria-label={'Use ' + name}
          disabled={!selected}
          onClick={() => selected && open(selected)}
        >
          Use
          <ArrowRight size={16} />
        </button>
      </div>
    </article>
  )
}

export function FilmStarters(props: Open) {
  return features.video ? <VideoTemplates {...props} /> : null
}
function VideoTemplates({ open, defaultLocale = 'en' }: Open) {
  const [locale, language] = useState<Locale>(defaultLocale)
  const [selected, preview] = useState<Project>()
  const {fr}=usePolicy()
  const [term,search]=useState('')
  const visible=starterKeys.filter(key=>{
    const {name,kind}=starterLabel(key,locale)
    return (name+' '+kind).toLocaleLowerCase().includes(term.trim().toLocaleLowerCase())
  })
  return (
    <section className="fs-gallery" aria-label="Video templates">
      <div className="fs-heading">
        <GalleryBar title={fr?'Modèles vidéo':'Video templates'}
          search={{label:fr?'Rechercher une vidéo':'Search videos',term,set:search}}>
          <label className="sv-language">
            <Languages size={16} />
            <select aria-label="Template language" value={locale}
              onChange={(e) => language(e.target.value as Locale)}>
              <option value="en">English</option>
              <option value="fr">Français</option>
            </select>
          </label>
        </GalleryBar>
      </div>
      {!visible.length&&<GalleryReset fr={fr} clear={()=>search('')}/>}
      <div className="fs-grid">
        {visible.map((key) => (
          <FilmCard key={key} starter={key} locale={locale} preview={preview} open={open} />
        ))}
      </div>
      {selected && <FilmPreview project={selected} open={open} close={() => preview(undefined)} />}
    </section>
  )
}
