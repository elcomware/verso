import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, Inbox, Pause, Play } from 'lucide-react'
import { DeliveryApproval, type Approval } from '../planner/DeliveryApproval'
import { formatInfo, type Locale, type Project } from '../projects/model'
import { request } from '../projects/project'
import { frameClock } from '../animation/timing'
import { displayMoment } from './reviewComments'
import { defaults, MissingClip, renderer } from '../video/motion'
import { Dialog } from '../../ui/UI'
import './reviewInbox.css'

type Row = {
  id: string
  project: string
  scheduledAt: string
  status: string
  caption: string
  alt: string
  channel: string
  account: string
  approval?: Approval
}
type Entry = Row & {approval: Approval}

export function ReviewInbox({rows, now, lang}: {rows: Row[]; now: Date; lang: Locale}) {
  const [open, show] = useState(false)
  const [selected, select] = useState<Entry>()
  const [approved, record] = useState('')
  const fr = lang === 'fr'
  const title = fr ? 'À relire' : 'Review inbox'
  const waiting = rows.filter((r): r is Entry =>
    r.status === 'awaiting' && !!r.approval && !r.approval.invalidatedAt
  ).sort((a,b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))
  const due = (r: Row) => Date.parse(r.scheduledAt) <= +now
  const count = waiting.filter(due).length
  function close() {
    select(undefined)
    show(false)
  }
  if (!waiting.length && !open) return null
  const current = selected && waiting.find(r => r.id === selected.id &&
    r.approval.fingerprint === selected.approval.fingerprint)
  return <>
    <button className="ri-open" aria-label={title} onClick={() => show(true)}>
      <Inbox size={19}/><strong>{title}</strong>
      <span>{count ? count + (fr ? ' à traiter' : ' due') : waiting.length + (fr ? ' à venir' : ' upcoming')}</span>
      <ChevronRight size={16}/>
    </button>
    {open && <Dialog title={title} close={close} width={588}>
      {selected ? <>
        <button className="ri-back" onClick={() => select(undefined)}><ArrowLeft size={16}/>{fr ? 'Toutes les demandes' : 'All requests'}</button>
        {approved === selected.approval.fingerprint ? (
          <p role="status">{fr ? 'Approbation enregistrée pour la révision locale ' : 'Approved local revision '}
            {selected.approval.revision} · {selected.channel} · {selected.project}
          </p>
        ) : current ? <ReadOnly key={current.approval.fingerprint} row={current} fr={fr}
          done={() => record(current.approval.fingerprint)} />
          : <p role="alert">{fr ? 'Cette demande a changé.' : 'This request has changed.'}</p>}
      </> : <div className="ri-requests">
        {!waiting.length && <p>{fr ? 'Aucune demande en attente.' : 'No outstanding requests.'}</p>}
        {waiting.map(r => <button key={r.id} onClick={() => select(r)}>
          <span><b>{r.project}</b><small>{r.approval.target?.handle || r.account || r.channel} · #{r.approval.revision}</small></span>
          <time dateTime={r.scheduledAt}>
            {due(r) && <b>{fr ? 'À traiter' : 'Due'}</b>}
            {new Date(r.scheduledAt).toLocaleString(fr ? 'fr' : 'en-GB', {dateStyle:'medium', timeStyle:'short'})}
          </time>
          <ChevronRight size={16}/>
        </button>)}
      </div>}
    </Dialog>}
  </>
}

type RequestProps = {row: Entry; fr: boolean; done: () => void}

function ReadOnly({row, fr, done}: RequestProps) {
  const [doc, set] = useState<Project>()
  const [error, fail] = useState(false)
  const {projectId, revision, pageId} = row.approval
  useEffect(() => {
    let live = true
    request<Project>('/' + encodeURIComponent(projectId)).then(p => {
      if (!live) return
      if (p.id !== projectId || p.revision !== revision || !p.pages.some(g => g.id === pageId)) fail(true)
      else set(p)
    }).catch(() => { if (live) fail(true) })
    return () => { live = false }
  }, [projectId, revision, pageId])
  if (error) return <p role="alert">{fr ? 'Cette version est indisponible. Actualisez le planning.' : 'This version is unavailable. Refresh the planner.'}</p>
  if (!doc) return <p role="status">{fr ? 'Chargement…' : 'Loading…'}</p>
  return <Campaign doc={doc} row={row} fr={fr} done={done}/>
}

function Campaign({doc, row, fr, done}: RequestProps & {doc: Project}) {
  const pageId = row.approval.pageId
  const [lang, language] = useState(doc.locale)
  const [playing, play] = useState(false)
  const [error, fail] = useState('')
  const [time, seek] = useState(0)
  const target = useRef<HTMLCanvasElement>(null)
  // A seek can finish after the next touch. Pin the image actually painted
  // on screen, including the language it was rendered in.
  const [painted, setPainted] = useState<{pageId:string; locale: Locale; frame:number}>()
  const touch = useRef<{x:number; y:number; id:number} | undefined>(undefined)
  const clock = useMemo(() => frameClock(doc.pages), [doc])
  const frame = Math.min(clock.frames - 1, clock.indexAt(time))
  const index = clock.cuts.filter(c => frame >= c.first).length - 1
  const track = lang === 'fr' ? doc.captionsFr : doc.captions
  const cue = track?.cues.find(c => time*1000 >= c.start && time*1000 < c.end)
  const project = useMemo(() => ({
    ...doc, locale: lang,
    captions: doc.captions && {...doc.captions, burn:false},
    captionsFr: doc.captionsFr && {...doc.captionsFr, burn:false}
  }), [doc,lang])
  const engine = useMemo(renderer, [project])
  const queue = useRef(Promise.resolve())
  useEffect(() => () => { void queue.current.finally(() => engine.dispose()) }, [engine])
  useEffect(() => {
    let live = true
    const dst = target.current!
    const page = project.pages[index]
    const scale = Math.min(1, 840 / Math.max(formatInfo(project.format)[0], formatInfo(project.format)[1]))
    const temp = document.createElement('canvas')
    const draw = async () => {
      if (!live) return
      await engine.draw(temp, project, page, clock.timeAt(frame) - clock.cuts[index].start, page.timing || defaults, scale)
      if (!live) return
      dst.width = temp.width
      dst.height = temp.height
      dst.getContext('2d')!.drawImage(temp,0,0)
      dst.dataset.page = page.id
      dst.dataset.language = lang
      dst.dataset.frame = String(frame)
      setPainted({pageId: page.id, locale: lang, frame})
      fail('')
    }
    queue.current = queue.current.then(draw).catch(e => {
      if (!live) return
      dst.width = 0
      play(false)
      fail(e instanceof MissingClip
        ? fr ? 'Restaurez la vidéo originale sur cet appareil.' : 'Restore the original clip on this device.'
        : fr ? 'Aperçu indisponible.' : 'Preview unavailable.')
    })
    return () => { live = false }
  }, [frame, index, project, engine, clock, lang, fr])

  // Never start a second decode while an earlier frame is still rendering.
  useEffect(() => {
    if (!playing) return
    let live = true
    const start = performance.now()
    let timer = 0
    void queue.current.then(() => {
      if (!live) return
      timer = window.setTimeout(() => {
        if (!live) return
        const next = Math.max(clock.timeAt(frame + 1), time + (performance.now()-start)/1000)
        if (next >= clock.duration) play(false)
        seek(Math.min(next,clock.duration))
      }, Math.max(0, (clock.timeAt(frame+1)-time)*1000 - (performance.now()-start)))
    })
    return () => { live = false; clearTimeout(timer) }
  }, [playing,frame,clock,time,lang])
  useEffect(() => {
    const pause = () => { if (document.hidden) play(false) }
    document.addEventListener('visibilitychange',pause)
    return () => document.removeEventListener('visibilitychange',pause)
  }, [])
  function move(step:number) {
    if (!clock.cuts[index+step]) return
    play(false)
    seek(clock.cuts[index+step].start)
  }
  const pageName = 'Page ' + (index+1) + ' / ' + doc.pages.length
  const label = (en:string, french:string) => fr ? french : en
  return <>
  <section className="ri-film" aria-label={label('Campaign preview','Aperçu de la campagne')}>
    <div className="ri-meta">
      <strong>{doc.name}</strong>
      <small>#{doc.revision} · {label('Read only','Lecture seule')}</small>
    </div>
    <div className="ri-stage" tabIndex={0} role="group" aria-label={pageName}
      onKeyDown={e => {
        if (['ArrowLeft','ArrowRight'].includes(e.key)) {
          e.stopPropagation()
          e.preventDefault()
          move(e.key === 'ArrowLeft' ? -1 : 1)
        }
      }}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) { touch.current=undefined; return }
        e.currentTarget.setPointerCapture(e.pointerId)
        touch.current={x:e.clientX,y:e.clientY,id:e.pointerId}
      }}
      onPointerCancel={() => { touch.current=undefined }}
      onPointerUp={e => {
        const at=touch.current
        touch.current=undefined
        if (!at || at.id!==e.pointerId) return
        const dx=e.clientX-at.x
        if (Math.abs(dx)>=40 && Math.abs(dx)>1.6*Math.abs(e.clientY-at.y)) move(dx>0?-1:1)
      }}>
      <canvas ref={target} aria-label={pageName}/>
      {error && <span role="alert">{error}</span>}
    </div>
    {track && <div className="ri-caption" lang={lang}>{cue?.text}</div>}
    <div className="ri-row">
      <button disabled={!index} aria-label={label('Previous page','Page précédente')} onClick={() => move(-1)}><ChevronLeft/></button>
      <span>{pageName}{doc.pages[index].id === pageId && <small>{label('For review','À relire')}</small>}</span>
      <button disabled={index===doc.pages.length-1} aria-label={label('Next page','Page suivante')} onClick={() => move(1)}><ChevronRight/></button>
      <div className="ri-lang">{(['en','fr'] as const).map(l =>
        <button key={l} aria-pressed={lang===l} onClick={() => { play(false); language(l) }}>{l.toUpperCase()}</button>)}</div>
    </div>
    <div className="ri-row">
      <button aria-label={playing?'Pause':label('Play preview','Lire l’aperçu')} disabled={!!error} onClick={() => {
        if (time >= clock.duration) seek(0)
        play(!playing)
      }}>{playing?<Pause/>:<Play/>}</button>
      <input type="range" min={0} max={clock.frames} step={1} aria-label={label('Preview frame','Image de l’aperçu')}
        value={time===clock.duration?clock.frames:frame}
        onChange={e=> {play(false); seek(clock.timeAt(+e.target.value))}}/>
      <span>{displayMoment(Math.floor(time)*1000)}<small>{label('Muted','Sans son')}</small></span>
    </div>
  </section>
  {painted && <DeliveryApproval item={row} fr={fr} onApproved={done}
    position={{
      available: !error,
      locale: painted.locale,
      pageId: painted.pageId,
      atMs: Math.round(1000 * clock.timeAt(painted.frame)),
      pause: () => {
        play(false)
        language(painted.locale)
        seek(clock.timeAt(painted.frame))
      },
      jump: (ms, locale) => {
        play(false)
        language(locale)
        seek(clock.nearest(ms / 1000))
        target.current?.parentElement?.focus({preventScroll:true})
        target.current?.scrollIntoView({block:'center'})
      },
    }}
  />}
  </>
}
