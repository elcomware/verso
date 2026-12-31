import { useEffect, useRef, useState } from 'react'
import { Bell, Newspaper, Check, Clock, Clock3, FilePenLine, Image as ImageIcon, ChevronLeft, ChevronRight } from 'lucide-react'
import { queueRequest as read } from './queueRequest'
import { queueThumbnail } from './queueThumbnail'
import type { AgendaText } from './agendaMessages'
import { SocialPost } from '../publishing/SocialPost'
import { Art, covers } from '../catalog/Art'
import { type Job, socialNames, label, endpoint } from './agendaModel'

export function Badge({ row, t }: { row: Job; t: AgendaText }) {
  const kind = row.status === 'queued' ? (row.auto ? 'auto' : 'remind') : row.status
  const Icon =
    kind === 'remind' || kind === 'manual'
      ? Bell
      : kind === 'draft'
        ? FilePenLine
        : kind === 'published' || kind === 'confirmed'
          ? Check
          : Clock
  return (
    <span className={'ag-badge ag-' + kind}>
      <Icon size={13} />
      {label(row, t)}
    </span>
  )
}
export function JobImage({ row, t, page = 0, thumbnail = false }: { row: Job; t: AgendaText; page?: number; thumbnail?: boolean }) {
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (row.article || row.example || !el.current) return
    if (typeof IntersectionObserver === 'undefined') {
      setReady(true)
      return
    }
    const observer = new IntersectionObserver(([v]) => {
      if (v.isIntersecting) {
        setReady(true)
        observer.disconnect()
      }
    })
    observer.observe(el.current)
    return () => observer.disconnect()
  }, [row.id, row.example])
  useEffect(() => {
    if (!ready || row.article || row.example || row.status === 'held') return
    const controller = new AbortController()
    const { signal } = controller
    const path = endpoint(row) + '/media'
    const task = thumbnail
      ? queueThumbnail(path, signal)
      : read<{ image: string }>(path, { signal }).then(v => v.image)
    task.then(image => {
      if (signal.aborted) return
      if (!/^data:image\/(jpeg|png);base64,/.test(image)) setFailed(true)
      else setUrl(image)
    }).catch(() => {
      if (!signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [row.id, row.example, ready, row.status, thumbnail])
  if (row.article) return <Newspaper size={20} aria-label="Article" />
  if (row.status === 'held') return <span aria-label={t('held')}><Clock3 size={16} /></span>
  if (row.example) return <Art id={row.example === 'coast' ? covers[page] || 'coast' : row.example} />
  return (
    <div ref={el} className="ag-picture">
      {url ? (
        <img src={url} alt={row.alt || row.project} />
      ) : failed ? (
        <span title={t('missingImage')}>{t('unavailable')}</span>
      ) : (
        <ImageIcon size={19} />
      )}
    </div>
  )
}
export function Post({ row, workspace, t, fr, compact }: { row: Job; workspace: string; t: AgendaText; fr:boolean; compact?:boolean }) {
  const [page, setPage] = useState(0)
  if(row.article) return <article className="ar-planner-preview">
    <small><Newspaper size={15}/> {row.account}</small>
    <h2>{row.project}</h2>
    <p>{row.caption}</p>
  </article>
  const multi = row.example === 'coast'
  const author = row.target?.name || row.account || workspace || socialNames[row.channel]
  const handle = row.target?.handle || (row.account?.startsWith('@') ? row.account : undefined)
  const media = row.example ? (
      <div className="ag-frame">
        <JobImage t={t} row={row} page={page} />
        {multi && (
          <>
            <span className="ag-counter">{page + 1} / 5</span>
            {page > 0 && (
              <button className="ag-prev" aria-label={t('previousPage')} onClick={() => setPage(page - 1)}>
                <ChevronLeft size={15} />
              </button>
            )}
            {page < 4 && (
              <button className="ag-next" aria-label={t('nextPage')} onClick={() => setPage(page + 1)}>
                <ChevronRight size={15} />
              </button>
            )}
          </>
        )}
      </div>
  ) : <JobImage row={row} t={t}/>
  return (
    <div className="ag-post ag-network-preview">
      <SocialPost network={row.channel} author={author?.replace(/^@/,'')} handle={handle}
        title={row.project} text={row.caption} media={media} compact={compact} fr={fr} individual={row.target?.kind==='profile'}/>
      {multi && <div className="ag-sample-pages">
        {covers.map((id,i)=><button type="button" key={id} aria-label={t('previewPage')+' '+(i+1)}
          aria-pressed={page===i} onClick={()=>setPage(i)}>{i+1}</button>)}
      </div>}
    </div>
  )
}
