import { agendaMessages, type AgendaKey, type AgendaText } from './agendaMessages'
import { queueRequest as read } from './queueRequest'
import { queueThumbnail } from './queueThumbnail'
import { queueMessage } from './queueMessages'
import { features } from '../../app/release'
import { SocialPost } from '../publishing/SocialPost'
import { StyledCaption } from '../publishing/StyledCaption'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Bell,
  Search,
  ArrowDownUp,
  Newspaper,
  CalendarCheck,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Clock3,
  Download,
  Ellipsis,
  FilePenLine,
  Image as ImageIcon,
  List,
  ListFilter,
  Maximize2,
  Pencil,
  Plus,
  RefreshCw,
  Settings2,
  X,
} from 'lucide-react'
import { id as newId, type Summary, type Locale } from '../projects/model'
import { ConnectedAccounts, identityAvailable, type SocialNetwork, type Target } from './ConnectedAccounts'
import { saveBlob, organisationZone, browserDrafts } from '../../adapters/platform'
import { checkQueueReceipt, retryTime, suggestedTime } from './plannerReceipt'
import { DeliveryApproval, type Approval } from './DeliveryApproval'
import { PlannerReview } from './PlannerReview'
import { Art, covers } from '../catalog/Art'
import { Dialog, Network } from '../../ui/UI'
import { StudioHelp } from '../workspace/StudioHelp'
import { usePolicy } from '../../app/Policy'
import { Board } from '../articles/Articles'
import type { ArticleRow } from '../articles/articlePlan'
import { ReviewInbox } from '../review/ReviewInbox'
import './agenda.css'

type Props = {
  home?: boolean
  showSamples?: boolean
  schedule?: () => void
  open?: (id: string) => void
  projects: Summary[]
  articleRows?: () => Promise<ArticleRow[]>
  workspace: string
  lang?: Locale
  allowAutomatic: boolean
}
type Channel = SocialNetwork
type Job = {
  article?: string
  styles?:import('./socialSchedule').Piece[]
  target?: Target
  seriesId?: string
  id: string
  project: string
  channel: string
  account: string
  scheduledAt: string
  caption: string
  alt: string
  approval?: Approval
  status:
    | 'awaiting'
    | 'held'
    | 'queued'
    | 'sending'
    | 'manual'
    | 'confirmed'
    | 'cancelled'
    | 'published'
    | 'unknown'
    | 'failed'
    | 'draft'
  auto: boolean
  error?: string
  replacedBy?: string
  receipt?: string
  verifiedAt?: string
  retryAt?: string
  checkedAt?: string
  confirmedAt?: string
  example?: string
  format?: string
}
const socialNames: Record<string, string> = {
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  mastodon: 'Mastodon',
  bluesky: 'Bluesky',
  youtube: 'YouTube',
  pinterest: 'Pinterest',
  x: 'X',
  threads: 'Threads',
  whatsapp: 'WhatsApp',
}
const statusFilters: Record<string, AgendaKey> = {
  scheduled: 'filterScheduled',
  ready: 'filterReady',
  attention: 'filterAttention',
  completed: 'filterCompleted',
  cancelled: 'filterCancelled',
}
// Articles share the schedule and filters with social deliveries. They always
// keep their own review state and never use a social delivery endpoint.
function articleJobs(rows:ArticleRow[], now:number): Job[] {
  return rows.flatMap(a=>{
    if(a.kind==='book' || a.status==='draft' || !Number.isFinite(Date.parse(a.scheduledAt))) return []
    const site = a.site.split('/')[2]
    return [{id:'article:'+a.id,article:a.id,project:a.title,channel:'article',format:'Article',
      account:site||a.cms,scheduledAt:a.scheduledAt,caption:a.excerpt,alt:'',auto:false,
      status:a.status==='queued' && Date.parse(a.scheduledAt)<=now?'manual':a.status}]
  })
}
function phase(row: Job) {
  if (row.replacedBy || row.status === 'cancelled') return 'cancelled'
  if (row.status === 'queued' || row.status === 'sending') return 'scheduled'
  if (row.status === 'manual') return 'ready'
  if (row.status === 'confirmed' || row.status === 'published') return 'completed'
  return 'attention'
}
function label(row: Job, t: AgendaText) {
  if (row.replacedBy) return t('rescheduled')
  return row.status === 'queued' ? t(row.auto ? 'auto' : 'reminder') : t(row.status)
}
const endpoint = (entry: Job) => '/api/deliveries/' + encodeURIComponent(entry.id)
const pad = (n: number) => String(n).padStart(2, '0')
const key = (d: Date) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
const wall = (d: Date) => key(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes())
const add = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 12)
const first = (d: Date) => add(d, -((d.getDay() + 6) % 7))
const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
function zoned(date: Date, zone: string) {
  if (zone === localZone) return date
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  )
  return new Date(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute)
}
const dateOf = (row: Job, zone: string) => zoned(new Date(row.scheduledAt), zone)
const clock = (row: Job, zone: string) => wall(dateOf(row, zone)).slice(-5)
function examples(today: Date, zone: string, t: AgendaText): Job[] {
  function sample(
    example: string,
    project: string,
    channel: string,
    account: string,
    format: string,
    caption: string,
    day: number,
    hh: number,
    mm: number,
    auto = false,
  ): Job {
    const d = add(today, day)
    d.setHours(hh, mm)
    const offset = zoned(d, zone).getTime() - d.getTime()
    return {
      id: 'sample-' + example,
      example,
      project,
      format,
      channel,
      account,
      caption,
      alt: project,
      scheduledAt: new Date(d.getTime() - offset).toISOString(),
      status: example === 'forma' ? 'draft' : 'queued',
      auto,
    }
  }
  const upcoming = [
    sample(
      'coast',
      t('coastProject'),
      'instagram',
      '@maisonora',
      t('coastFormat'),
      t('coastCaption'),
      0,
      10,
      30,
      true,
    ),
    sample(
      'sound',
      t('soundProject'),
      'linkedin',
      'Aural Studio',
      t('image'),
      t('soundCaption'),
      0,
      14,
      0,
      true,
    ),
    sample(
      'film',
      t('filmProject'),
      'tiktok',
      '@maisonora',
      t('filmFormat'),
      t('filmCaption'),
      1,
      9,
      0,
    ),
    sample(
      'forma',
      t('chairProject'),
      'instagram',
      '@atelierforma',
      t('image'),
      t('chairCaption'),
      1,
      17,
      30,
    ),
  ]
  const past: [number, string, number][] = [
    [-5, 'linkedin', 1],
    [-5, 'instagram', 0],
    [-4, 'tiktok', 2],
    [-3, 'instagram', 3],
    [-3, 'facebook', 0],
    [-2, 'linkedin', 1],
  ]
  const history = past.map(([day, channel, index], i): Job => {
    const row = upcoming[index]
    const date = add(today, day)
    date.setHours(10 + (i % 2) * 4, 30)
    return {
      ...row,
      id: 'past-' + i,
      channel,
      scheduledAt: new Date(2 * date.getTime() - zoned(date, zone).getTime()).toISOString(),
      status: 'published',
    }
  })
  return [...upcoming, ...history]
}
function Badge({ row, t }: { row: Job; t: AgendaText }) {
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
function JobImage({ row, t, page = 0, thumbnail = false }: { row: Job; t: AgendaText; page?: number; thumbnail?: boolean }) {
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
function Post({ row, workspace, t, fr, compact }: { row: Job; workspace: string; t: AgendaText; fr:boolean; compact?:boolean }) {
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

export function Agenda(props: Props) {
  return features.planner ? <ActiveAgenda {...props} /> : null
}

function ActiveAgenda({ home = false, showSamples = true, schedule, open, projects, articleRows, workspace, allowAutomatic, lang = 'en' }: Props) {
  const messages = useMemo(() => agendaMessages(lang), [lang])
  const { t, locale, when, longDay, dateTime } = messages
  const { can, enabled } = usePolicy()
  const editable = can('projects.read') && can('projects.write') && !!open
  const scheduling = can('jobs.write') && !!schedule
  const publish = can('jobs.publish')
  const agenda = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState('')
  const [zone, setZone] = useState(() => {
    const configured = organisationZone()
    if(configured){
      try { zoned(new Date(),configured); return configured } catch { /* Device zone database may be older. */ }
    }
    return localZone
  })
  const [now, setNow] = useState(new Date())
  const today = zoned(now, zone)
  const [focus, setFocus] = useState<Date | null>(null)
  const [selected, setSelected] = useState('')
  const [channels, setChannels] = useState<Channel[]>([])
  const [filter, setFilter] = useState('')
  const canReadArticles = !browserDrafts && enabled('articles') && can('projects.read')
  const [article, selectArticle] = useState('')
  const [received, setQueue] = useState<Job[] | null>(null)
  const queue = useMemo(()=>canReadArticles || !received ? received :
    received.filter(row=>!row.article), [received,canReadArticles])
  const [articleError, setArticleError] = useState(false)
  const [view, setView] = useState<'all' | 'agenda' | 'calendar'>(home ? 'all' : 'agenda')
  const [page, setPage] = useState(0)
  const [perPage, setPerPage] = useState(12)
  const [order, setOrder] = useState('priority')
  const [search, setSearch] = useState('')
  const term=search.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
  const [error, setError] = useState('')
  const [demo, setDemo] = useState(!home && showSamples)
  const example = editable && queue?.length === 0 && demo && !error && !articleError
  const [expanded, expand] = useState(false)
  const empty = home && queue?.length === 0 && !example && !error && !articleError
  const allDates = view === 'all' && !empty
  const calendar = view === 'calendar' || (view === 'all' && empty)
  const fr = lang === 'fr'
  const [closed, setClosed] = useState(false)
  const [identities, showIdentities] = useState(false)
  const [settings, setSettings] = useState(false)
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState<'preview' | 'actions' | 'cancel' | 'confirm' | 'time' | ''>('')
  const [approved, setApproved] = useState(false)
  const [time, setTime] = useState('')
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    let active = true,
      loading = false
    const reload = async () => {
      if (loading || document.hidden) return
      loading = true
      try {
        const [posts, articles] = await Promise.all([
          read<Job[]>('/api/deliveries'),
          canReadArticles ? (articleRows ? articleRows() : read<ArticleRow[]>('/api/articles')).catch(()=>null) : [],
        ])
        if (!active) return
        setArticleError(!Array.isArray(articles))
        const data = [...posts,...articleJobs(Array.isArray(articles)?articles:[],Date.now())]
        setQueue(data)
        if (data.length) setDemo(false)
        setNow(new Date())
        setError('')
      } catch (e) {
        if (active) setError(queueMessage(e, lang))
      } finally {
        loading = false
      }
    }
    read<Channel[]>('/api/channels')
      .then((c) => {
        if (active) setChannels(c)
      })
      .catch(() => {
        if (active) setChannels([])
      })
    void reload()
    // Re-check the queue as soon as connectivity returns. Invalidate a read
    // started before going offline, even if it has not resolved yet.
    const reconnect = () => setRefresh(value => value + 1)
    const timer = window.setInterval(reload, 8000)
    window.addEventListener('online', reconnect)
    window.addEventListener('focus', reload)
    window.addEventListener('studio:queuechange', reload)
    window.addEventListener('studio:articleschanged', reconnect)
    document.addEventListener('visibilitychange', reload)
    return () => {
      active = false
      clearInterval(timer)
      window.removeEventListener('online', reconnect)
      window.removeEventListener('focus', reload)
      window.removeEventListener('studio:queuechange', reload)
      window.removeEventListener('studio:articleschanged', reconnect)
      document.removeEventListener('visibilitychange', reload)
    }
  }, [refresh, lang, canReadArticles, articleRows])

  const names = useMemo(()=> canReadArticles ? {...socialNames,article:'Article'} : socialNames,[canReadArticles])
  const accounts = useMemo(() => {
    const available = new Map<string, string>()
    for (const row of queue || []) {
      if (row.target) available.set('profile:' + row.target.id, names[row.channel] + ' · ' + row.target.handle)
      else if (row.account)
        available.set(row.channel + ':' + row.account, names[row.channel] + ' · ' + row.account)
    }
    return available
  }, [queue,names])
  const filterName = accounts.get(filter) || names[filter] || t('allChannels')
  const items = useMemo(
    () =>
      [...(example ? examples(today, zone, t).filter((v) => features.video || v.example !== 'film') : queue || [])]
        .filter(
          (r) =>
            (!filter || r.channel === filter || r.channel + ':' + r.account === filter || (r.target && 'profile:' + r.target.id === filter)) &&
            (!status || phase(r) === status) &&
            (!term || [r.project,r.caption,r.account,r.target?.handle,names[r.channel]].join(' ')
              .toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').includes(term)),
        )
        .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt)),
    [example, key(today), zone, queue, filter, status, term, names, t],
  )
  const start = focus || dateOfFirst(items, today, zone)
  const month = new Date(start.getFullYear(), start.getMonth(), 1, 12)
  const week = first(calendar ? month : start)
  const next = add(start, 1)
  // Keep the full schedule searchable without mounting its full set of images.
  // Index once per queue or zone change, including while dialogs are edited.
  const { byDay, ordered } = useMemo(() => {
    const byDay = new Map<string, Job[]>()
    for (const row of items) {
      const day = key(dateOf(row, zone))
      if (!byDay.has(day)) byDay.set(day, [])
      byDay.get(day)!.push(row)
    }
    const pending: string[] = []
    const history: string[] = []
    for (const [day, jobs] of byDay) {
      const active = jobs.some(r => !['completed','cancelled'].includes(phase(r)))
      if (active) pending.push(day)
      else history.push(day)
    }
    const dates=order==='priority'?[...pending,...history.reverse()]:[...byDay.keys()]
    const ordered = dates.flatMap(day=>byDay.get(day)!)
    if (order==='latest') ordered.reverse()
    return {byDay,ordered}
  }, [items, zone, order])
  const rows = (d: Date) => byDay.get(key(d)) || []
  const near=allDates?[]:[...rows(start),...rows(next)]
  if (order==='latest') near.reverse()
  const results=allDates?ordered:near
  const pageCount = Math.ceil(results.length / perPage)
  const position = Math.min(page, Math.max(0, pageCount - 1))
  const offset=position*perPage
  const visible=results.slice(offset,offset+perPage)
  const pageRows=new Map<string,Job[]>()
  for(const row of visible){
    const day=key(dateOf(row,zone))
    if(!pageRows.has(day)) pageRows.set(day,[])
    pageRows.get(day)!.push(row)
  }
  useEffect(()=>{if(page!==position)setPage(position)},[page,position])
  // A background refresh can reorder or remove rows. A pending confirmation
  // must never fall through to a different post, even when dates change.
  const active = dialog
    ? items.find((row) => row.id === selected)
    : visible.find((row) => row.id === selected) || visible[0]
  const moveable =
    can('jobs.write') &&
    !!active &&
    !active.example && !active.article &&
    !active.approval &&
    !active.replacedBy &&
    ['queued', 'manual', 'failed'].includes(active.status) &&
    (!active.auto ||
      (allowAutomatic &&
        channels.some((c) => c.id === active.channel && identityAvailable(c,active.account))))
  const cancellable =
    can('jobs.cancel') &&
    !!active && !active.example && !active.article && !active.replacedBy && ['queued', 'manual', 'awaiting', 'held'].includes(active.status)
  useEffect(() => {
    if (!dialog || busy) return
    if (
      !active ||
      (dialog === 'preview' && active.status === 'held') ||
      (dialog === 'time' && !moveable) ||
      (dialog === 'cancel' && !cancellable) ||
      (dialog === 'confirm' && (!publish || active.status !== 'manual'))
    ) {
      setDialog('')
      setApproved(false)
      setNotice(t('changed'))
    }
  }, [dialog, busy, active, moveable, cancellable, publish, t])
  const days = [...byDay.keys()]
  const previousDay = !example && days.filter((d) => d < key(start)).at(-1)
  const laterDay = !example && days.find((d) => d > key(next))
  const resetView = () => {
    setPage(0)
    setFocus(null)
    setSelected('')
    setClosed(false)
    setNotice('')
  }
  const go = (d: Date) => {
    setPage(0)
    setFocus(d)
    setSelected('')
    setNotice('')
    setDialog('')
  }
  const move = (n: number) =>
    go(calendar ? new Date(start.getFullYear(), start.getMonth() + n, 1, 12) : add(start, n * 7))
  const dayLabel = (d: Date) =>
    key(d) === key(today)
      ? t('today')
      : key(d) === key(add(today, 1))
        ? t('tomorrow')
        : when(d, { weekday: 'long' })
  const matching = projects.filter((p) => p.name === active?.project)
  const editId = !editable ? '' : active?.approval
    ? projects.find(p => p.id === active.approval?.projectId)?.id
    : active?.example || (matching.length === 1 ? matching[0].id : '')
  const select = (row: Job, view: 'preview' | 'actions' | '' = '') => {
    setSelected(row.id)
    setClosed(false)
    setNotice('')
    if(row.article && view) { selectArticle(row.article); setDialog(''); return }
    setDialog(view)
  }
  const openTime = () => {
    if (!active || !moveable) return
    setTime(wall(suggestedTime(active)))
    setApproved(false)
    setDialog('time')
  }
  const act = async (action: 'cancel' | 'confirm' | 'time' | 'caption' | 'image') => {
    if (busy || !active || active.example || active.article) return
    if (
      (['image', 'caption'].includes(action) && (!publish || ['held', 'awaiting'].includes(active.status))) ||
      (action === 'cancel' && !cancellable) ||
      (action === 'time' && !moveable) ||
      (action === 'confirm' && (!publish || active.status !== 'manual'))
    )
      return
    setBusy(true)
    setNotice('')
    try {
      if (action === 'caption' || action === 'image') {
        let file = new Blob([active.caption], { type: 'text/plain;charset=utf-8' }),
          ext = '.txt'
        if (action === 'image') {
          const { image } = await read<{ image: string }>(endpoint(active) + '/media')
          const mime = /^data:(image\/(png|jpeg));base64,/.exec(image)
          if (!mime) throw Error(t('originalUnavailable'))
          file = new Blob([Uint8Array.from(atob(image.slice(mime[0].length)), (c) => c.charCodeAt(0))], {
            type: mime[1],
          })
          ext = mime[2] === 'png' ? '.png' : '.jpg'
        }
        const name = (active.project + '-' + active.channel)
          .replace(/[^\p{L}\p{N} _-]+/gu, '')
          .slice(0, 100)
        const result = await saveBlob(file, name + ext)
        setNotice(
          result === 'cancelled'
            ? t('cancelledDownload')
            : result === 'shared'
              ? t('shared')
              : t('download'),
        )
        return
      }
      if (action === 'cancel') {
        checkQueueReceipt(await read(endpoint(active), { method: 'DELETE' }), { id: active.id, status: 'cancelled' })
      } else {
        const date = new Date(time)
        if (
          action === 'time' &&
          (!Number.isFinite(+date) ||
            wall(date) !== time ||
            +date <= Date.now() ||
            +date < retryTime(active) ||
            (active.auto && !approved))
        )
          throw Error(t('invalidTime'))
        const body =
          action === 'time'
            ? {
                id: newId(),
                scheduledAt: date.toISOString(),
                localTime: time,
                timeZone: localZone,
                auto: active.auto,
                account: active.account,
              }
            : { posted: true }
        const receipt = await read(endpoint(active) + (action === 'time' ? '/replace' : '/confirm'), {
          method: 'POST',
          body: JSON.stringify(body),
          headers: { 'Content-Type': 'application/json' },
        })
        if (body.id) {
          checkQueueReceipt(receipt, { ...body, profileID: active.target?.id, channel: active.channel })
          setFocus(zoned(date, zone))
          setSelected(body.id)
        } else checkQueueReceipt(receipt, { id: active.id, status: 'confirmed' })
      }
      setStatus('')
      setNotice(
        action === 'confirm'
          ? t('manualRecorded')
          : action === 'cancel'
            ? t('cancelledDelivery')
            : t('newTime'),
      )
      setDialog('')
      setRefresh((n) => n + 1)
    } catch (e) {
      setNotice(queueMessage(e, lang))
    } finally {
      setBusy(false)
    }
  }
  function dateOfFirst(list: Job[], day: Date, tz: string) {
    if (list.some((r) => [key(day), key(add(day, 1))].includes(key(dateOf(r, tz))))) return day
    const first = list.find((r) => r.status === 'manual' || r.status === 'queued') || list.at(-1)
    return first ? dateOf(first, tz) : day
  }
  const day = (d: Date) => {
    const jobs = rows(d),
      picked = key(d) === key(start)
    const icons = [...new Set(jobs.map((r) => r.channel))]
    return (
      <button
        type="button"
        key={key(d)}
        className={'ag-day' + (d.getMonth() !== month.getMonth() && calendar ? ' ag-dim' : '')}
        aria-label={longDay(d) + ', ' + messages.posts(jobs.length)}
        aria-current={key(d) === key(today) ? 'date' : undefined}
        aria-pressed={picked}
        onClick={() => go(d)}
      >
        <span>
          {when(d, { weekday: 'short' })}
        </span>
        <b>{d.getDate()}</b>
        <span className={key(d) < key(today) && !picked ? 'ag-dim' : ''}>
          {icons.slice(0, 2).map(c => c === 'article'
            ? <Newspaper key={c} size={14} aria-label="Article" />
            : <Network key={c} id={c} member={jobs.some(j => j.channel === c && !!j.target)} />)}
          {icons.length > 2 && <small>+{icons.length - 2}</small>}
        </span>
      </button>
    )
  }
  const group = (d: Date) => {
    const jobs = pageRows.get(key(d)) || []
    return (
      <div className="ag-group" key={key(d)}>
        <div className="ag-section">
          <strong>{dayLabel(d)}</strong>
          <span>·</span>
          {longDay(d).replace(new RegExp('^' + dayLabel(d) + ' '), '')}
          {allDates && d.getFullYear() !== today.getFullYear() && ' ' + d.getFullYear()}
          <code>
            {messages.posts(jobs.length)}
          </code>
        </div>
        {jobs.length === 0 ? (
          <div className="ag-empty">{t('empty')}{filter ? ' ' + t('on') + ' ' + filterName : ''}.</div>
        ) : (
          jobs.map((r) => (
            <div className={'ag-job' + (active?.id === r.id && !closed ? ' selected' : '')} key={r.id}>
              <button
                className="ag-pick"
                aria-pressed={active?.id === r.id && !closed}
                onClick={() => {
                  select(r, r.status === 'held' ? 'actions' : (agenda.current?.clientWidth ?? 0) <= 865 ? 'preview' : '')
                }}
              >
                <time dateTime={r.scheduledAt} title={zone}>
                  {clock(r, zone)}
                </time>
                <span className="ag-thumb">
                  <JobImage t={t} row={r} thumbnail />
                </span>
                <span className="ag-name">
                  <strong>{r.project}</strong>
                  <span>{r.format || t('image')}</span>
                </span>
                <span
                  className="ag-channel"
                  title={[names[r.channel], r.target?.handle || r.account].filter(Boolean).join(' · ')}
                >
                  {r.article?<Newspaper size={14}/>:<Network id={r.channel} member={!!r.target} handle={r.target?.handle} />}
                  <span>{r.target?.handle || r.account || names[r.channel] || r.channel}</span>
                </span>
                <Badge t={t} row={r} />
              </button>
              <button
                className="iconbtn"
                aria-label={t(scheduling ? 'actions' : 'detailsFor') + ' ' + r.project}
                onClick={() => select(r, 'actions')}
              >
                <Ellipsis size={18} />
              </button>
            </div>
          ))
        )}
      </div>
    )
  }
  const previewActions = active && (
    <div className="ag-bottom">
      <CalendarCheck size={19} />
      <span>
        <strong>
          {dayLabel(dateOf(active, zone))} {t('at')} {clock(active, zone)}
        </strong>
        <small>
          {label(active, t)} · {zone}
        </small>
      </span>
      {active.example ? (
        <button className="sb small" onClick={() => open?.(active.example!)}>
          <Pencil size={15} /> {t('editPost')}
        </button>
      ) : (
        <button className="sb small" onClick={() => select(active, 'actions')}>
          {scheduling ? <><Settings2 size={15} /> {t('manage')}</> : t('details')}
        </button>
      )}
    </div>
  )
  return (
    <div className="agenda" ref={agenda} lang={lang} data-home={home} data-empty={empty} data-expanded={expanded}>
      <div className="ag-head" data-live={!!queue?.length}>
        {home ? <h2>{fr ? 'Calendrier de publication' : 'Publishing schedule'}</h2> : <h1>{t('planner')}</h1>}
        {example && (
          <button
            className="ag-sample"
            title={t('hideSample')}
            onClick={() => {
              setDemo(false)
              setSearch('')
              setOrder('priority')
              setStatus('')
              setFilter('')
              go(today)
            }}
          >
            {t('samples')} <X size={13} />
          </button>
        )}
        <div className="spacer" />
        {!empty && <label className="ag-filter">
          <ListFilter size={16} />
          <span title={filterName}>{filterName}</span>
          <ChevronDown size={15} />
          <select
            aria-label={t('channel')}
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value)
              resetView()
            }}
          >
            <option value="">{t('allChannels')}</option>
            {accounts.size > 0 && (
              <optgroup label={t('accounts')}>
                {[...accounts].map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </optgroup>
            )}
            {Object.entries(names).map(([c, name]) => (
              <option key={c} value={c}>
                {name}
              </option>
            ))}
          </select>
        </label>}
        {!!queue?.length && (
          <label className="ag-filter ag-status">
            <span>{t(statusFilters[status] || 'allStatuses')}</span>
            <ChevronDown size={15} />
            <select
              aria-label={t('deliveryStatus')}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value)
                resetView()
              }}
            >
              <option value="">{t('allStatuses')}</option>
              {Object.entries(statusFilters).map(([id, key]) => (
                <option key={id} value={id}>
                  {t(key)}
                </option>
              ))}
            </select>
          </label>
        )}
        {empty && <button className="sb" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{fr?"Calendrier":"Calendar"}</button>}
        {scheduling && <button className="sb dark" onClick={schedule}>
          <Plus size={17} /> {t('schedule')}
        </button>}
      </div>
      {article && canReadArticles && <Board fr={lang==='fr'} workspace={workspace} zone={zone}
        initial={{row:article}} queueOnly close={()=>{selectArticle('');setRefresh(n=>n+1)}}/>}
      {articleError && !error && <div className="ag-notice" role="alert">
        {lang==='fr'?'Impossible de charger les publications du site.':'Website posts could not be loaded.'}
        <button onClick={()=>setRefresh(n=>n+1)}>{t('retry')}</button>
      </div>}
      {error && (
        <div className="ag-notice" role="alert">
          {error}
          <button onClick={() => setRefresh((n) => n + 1)}>
            <RefreshCw size={14} /> {t('retry')}
          </button>
        </div>
      )}
      {notice && !dialog && (
        <div className="ag-notice" role="status">
          {notice}
          <button aria-label={t('dismiss')} onClick={() => setNotice('')}>
            <X size={16} />
          </button>
        </div>
      )}
      {editable && <ReviewInbox rows={(queue||[]).filter(r=>!r.article)} now={now} lang={lang}/>}
      <div className="ag-layout">
        <div className="ag-main">
          <div className="ag-tools">
            {allDates ? <strong className="ag-total">{queue && messages.posts(items.length)}</strong> : <>
              <label className="ag-date">
                <strong>{when(start, { month: 'long', year: 'numeric' })}</strong>
                <ChevronDown size={16} />
                <input
                  aria-label={t('goToDate')}
                  type="date"
                  value={key(start)}
                  onChange={(e) => {
                    const date = new Date(e.target.value + 'T12:00')
                    if (Number.isFinite(+date)) go(date)
                  }}
                />
              </label>
              <button
                aria-label={calendar ? t('previousMonth') : t('previousWeek')}
                className="iconbtn"
                onClick={() => move(-1)}
              >
                <ChevronLeft size={15} />
              </button>
              <button
                aria-label={calendar ? t('nextMonth') : t('nextWeek')}
                className="iconbtn"
                onClick={() => move(1)}
              >
                <ChevronRight size={15} />
              </button>
              <button className="sb small" onClick={() => go(today)}>
                {t('today')}
              </button>
            </>}
            <span className="spacer" />
            <div className="ag-switch">
              {!empty && <button aria-pressed={allDates} onClick={() => {setView('all');resetView()}}>
                <ListFilter size={16} />{fr?'Toutes les dates':'All dates'}
              </button>}
              <button aria-pressed={!allDates && !calendar} onClick={() => {setPage(0);setView('agenda')}}>
                <List size={16} />
                {t('agenda')}
              </button>
              <button aria-pressed={calendar} onClick={() => {setPage(0);setView('calendar')}}>
                <CalendarDays size={15} />
                {t('calendar')}
              </button>
            </div>
          </div>
          {!empty && (!!queue?.length || example || !!term) && <div className="ag-browse">
            <label className="ag-find"><Search size={15}/>
              <input type="search" aria-label={fr?'Rechercher une publication':'Search releases'}
                placeholder={fr?'Projet ou légende':'Project or caption'} value={search}
                onChange={e=>{setSearch(e.target.value);resetView()}}/>
            </label>
            <label className="ag-order"><ArrowDownUp size={14}/>
              <select data-access="action.planner.sort_releases" aria-label={fr?'Ordre des publications':'Sort releases'} value={order}
                onChange={e=>{setOrder(e.target.value);setPage(0);setSelected('')}}>
                <option value="priority">{fr?'À venir en premier':'Upcoming first'}</option>
                <option value="earliest">{fr?'Date croissante':'Earliest first'}</option>
                <option value="latest">{fr?'Date décroissante':'Latest first'}</option>
              </select>
            </label>
          </div>}
          {!allDates && <div className={'ag-week' + (calendar ? ' monthly' : '')}>
            {calendar &&
              Array.from({ length: 7 }, (_, i) => (
                <span className="ag-weekday" aria-hidden key={i}>
                  {when(add(week, i), { weekday: 'short' })}
                </span>
              ))}
            {Array.from({ length: calendar ? 42 : 7 }, (_, i) => day(add(week, i)))}
          </div>}
          {results.length>6&&<nav className="ag-pages" data-jump={pageCount>5} aria-label={fr?'Pages du calendrier':'Release pages'}>
            <span aria-live="polite">{offset+1}–{offset+visible.length} {fr?'sur':'of'} {results.length}</span>
            <label><select data-access="action.planner.releases_per_page" aria-label={fr?'Publications par page':'Releases per page'} value={perPage}
              onChange={e=>{setPerPage(+e.target.value);setPage(0);setSelected('')}}>
              {[6,12,24,48].map(size=><option key={size} value={size}>{size} / page</option>)}
            </select></label>
            {pageCount>1&&<div className="ag-turn">
              <button className="iconbtn" aria-label={t('earlier')} disabled={!position}
                onClick={()=>{setPage(position-1);setSelected('')}}><ChevronLeft size={16}/></button>
              {Array.from({length:Math.min(5,pageCount)},(_,i)=>Math.max(0,Math.min(pageCount-5,position-2))+i)
                .map(i=><button key={i} aria-current={i===position?'page':undefined}
                  aria-label={'Page '+(i+1)} onClick={()=>{setPage(i);setSelected('')}}>{i+1}</button>)}
              <button className="iconbtn" aria-label={t('later')} disabled={position>=pageCount-1}
                onClick={()=>{setPage(position+1);setSelected('')}}><ChevronRight size={16}/></button>
            </div>}
            {pageCount>5&&<label>Page <input type="number" min={1} max={pageCount} key={position}
              aria-label={fr?'Aller à la page':'Go to page'} defaultValue={position+1}
              onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
              onBlur={e=>{
                const n=e.target.valueAsNumber
                if(Number.isInteger(n)&&n>=1&&n<=pageCount){setPage(n-1);setSelected('')}
                else e.target.value=String(position+1)
              }}/> / {pageCount}</label>}
          </nav>}
          {queue === null ? (
            !error && <p aria-live="polite">{t('loading')}</p>
          ) : !items.length && (status || filter || term) ? (
            <div className="ag-empty ag-no-match">
              {t('noMatches')}
              <button
                className="sb"
                onClick={() => {
                  setFilter('')
                  setSearch('')
                  setStatus('')
                  resetView()
                }}
              >
                {t('clear')}
              </button>
            </div>
          ) : empty ? null : allDates ? (
            [...pageRows.keys()].map(d=>group(new Date(d+'T12:00')))
          ) : (
            <>
              {(order==='latest'&&rows(next).length?[next,start]:[start,next])
                .filter(d=>!rows(d).length||pageRows.has(key(d))).map(group)}
              {(previousDay || laterDay) && (
                <div className="ag-jump">
                  {previousDay && (
                    <button className="sb small" onClick={() => go(new Date(previousDay + 'T12:00'))}>
                      <ChevronLeft size={15} /> {t('earlier')}
                    </button>
                  )}
                  {laterDay && (
                    <button className="sb small" onClick={() => go(new Date(laterDay + 'T12:00'))}>
                      {t('later')} <ChevronRight size={15} />
                    </button>
                  )}
                </div>
              )}
            </>
          )}
          <div className="ag-foot">
            <label>
              <Clock3 size={15} />
              {zone} (
              {new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: 'shortOffset' })
                .formatToParts(start)
                .find((v) => v.type === 'timeZoneName')
                ?.value.replace(/^(GMT|UTC)$/, '$1+0')}
              )<ChevronDown size={13} />
              <select
                aria-label={t('zone')}
                value={zone}
                onChange={(e) => {
                  setZone(e.target.value)
                  setFocus(null)
                  setSelected('')
                }}
              >
                {[
                  ...new Set([
                    localZone,
                    zone,
                    'UTC',
                    'Africa/Lome',
                    'Africa/Douala',
                    'Africa/Nairobi',
                    'Europe/London',
                    'Europe/Paris',
                    'America/New_York',
                    'America/Los_Angeles',
                    'Asia/Dubai',
                    'Asia/Kolkata',
                    'Asia/Tokyo',
                  ]),
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <span className="spacer" />
            {scheduling && !empty && <button onClick={() => setSettings(true)}>
              <Settings2 size={16} />
              {t('settings')}
            </button>}
          </div>
        </div>
        {empty && <aside className="ag-start">
          <div className="ag-start-date">
            <CalendarCheck size={18}/>
            <strong>{longDay(start)}{start.getFullYear() !== today.getFullYear() && ' ' + start.getFullYear()}</strong>
          </div>
          <h3>{fr ? 'Aucune publication planifiée' : 'No releases scheduled'}</h3>
          <p>{scheduling
            ? (fr ? 'Planifiez le projet actif ou ouvrez un autre projet et choisissez Publier.'
              : 'Schedule the current post or open a project and choose Publish to set its release date.')
            : (fr ? 'Les publications de cet espace apparaîtront ici.' : 'Releases for this workspace will appear here.')}</p>
          {scheduling && <button className="sb" onClick={schedule}>
            <Plus size={16}/>{t('schedule')}
          </button>}
          {showSamples && editable && <button data-access="action.planner.view_sample_schedule" className="sb" onClick={() => {resetView();setView('all');setDemo(true)}}>
            <List size={16}/>{fr ? 'Voir un exemple' : 'View sample schedule'}
          </button>}
        </aside>}
        {active && !closed && active.status !== 'held' && (
          <div className="ag-preview">
            <div className="ag-preview-head">
              <strong>{t('postPreview')}</strong>
              <span className="spacer" />
              <button
                className="iconbtn"
                aria-label={t('expand')}
                onClick={() => select(active, 'preview')}
              >
                <Maximize2 size={17} />
              </button>
              <button className="iconbtn" aria-label={t('closePreview')} onClick={() => setClosed(true)}>
                <X size={17} />
              </button>
            </div>
            <Post t={t} compact fr={fr} key={active.id} row={active} workspace={workspace} />
            {previewActions}
          </div>
        )}
      </div>
      {identities && <ConnectedAccounts fr={lang==='fr'} workspace={workspace} close={()=>{
        showIdentities(false)
        window.dispatchEvent(new Event('studio:queuechange'))
      }}/>}
      {settings && scheduling && (
        <Dialog title={t('settings')} closeLabel={t('close')} close={() => setSettings(false)}>
          <div className="ag-summary">
            <button type="button" className="sb" onClick={()=>{setSettings(false);showIdentities(true)}}>
              {t('connectedAccounts')}
            </button>
            <StudioHelp
              fr={lang === 'fr'}
              title={t('helpTitle')}
              icon={Bell}
              tone="blue"
            >
              {t('help')}
            </StudioHelp>
          </div>
          {!!channels.length && (
            <p>
              {t(allowAutomatic && channels.some((c) => c.connected) ? 'keepRunning' : 'remindersOnly')}
            </p>
          )}
          {channels.length ? (
            channels.map((c) => (
              <div className="srow" key={c.id}>
                <Network id={c.id} decorative />
                <b>{c.name}</b>
                <span className="spacer" />
                <small>
                  {c.connected
                    ? c.account || t('connected')
                    : t('manualHandoff')}
                </small>
              </div>
            ))
          ) : (
            <p>{t('noDetails')}</p>
          )}
          <div className="ag-actions">
            <button
              className="sb dark"
              onClick={() => {
                setSettings(false)
                schedule()
              }}
            >
              {t('schedule')}
            </button>
          </div>
        </Dialog>
      )}
      {active && !active.article && dialog && (
        <Dialog
          key={active.id + dialog}
          closeLabel={t('close')}
          title={dialog === 'preview' ? t('postPreview') : active.project}
          close={() => {
            if (!busy) setDialog('')
          }}
          width={dialog === 'preview' ? 615 : 535}
        >
          {dialog === 'preview' && active.status !== 'held' ? (
            <div className="ag-large">
              <Post t={t} fr={fr} key={active.id} row={active} workspace={workspace} />
              {previewActions}
            </div>
          ) : (
            <>
              <div className="ag-summary">
                <Network id={active.channel} member={!!active.target} handle={active.target?.handle} decorative />
                <div>
                  <strong>
                    {names[active.channel] || active.channel}
                    {active.account && ' · ' + active.account}
                    {active.target && ' · '+active.target.name+' · '+active.target.handle}
                  </strong>
                  <time dateTime={active.scheduledAt}>
                    {longDay(dateOf(active, zone))} · {clock(active, zone)} · {zone}
                  </time>
                  {zone !== localZone && (
                    <time dateTime={active.scheduledAt}>
                      {t('local')} · {longDay(dateOf(active, localZone))} · {clock(active, localZone)}
                    </time>
                  )}
                </div>
                <Badge t={t} row={active} />
              </div>
              {active.example ? (
                <p>{t('example')}</p>
              ) : (
                <>
                  {active.styles?.length?<StyledCaption parts={active.styles} fr={lang==='fr'} copyLabel={publish&&active.status==='manual'?t('copyFormatted'):undefined}/>:<p>{active.caption || t('noCaption')}</p>}
                  {active.error && active.status !== 'unknown' && <p>{t('deliveryError')}</p>}
                </>
              )}
              {dialog === 'actions' && (
                <>
                  {publish && !active.example && (
                    <PlannerReview
                      lang={lang}
                      key={active.id}
                      item={active}
                      channels={channels}
                      onRefresh={(matched) => {
                        if (matched) setStatus('')
                        setRefresh((n) => n + 1)
                      }}
                    />
                  )}
                  {active.approval && (
                    <DeliveryApproval fr={lang === 'fr'} key={active.approval.fingerprint} item={active}
                      refresh={() => setRefresh(n => n + 1)} />
                  )}
                  {active.receipt && <p>{t('receipt')} · {active.receipt}</p>}
                  {active.verifiedAt && (
                    <p>{t('verified')} · {dateTime(active.verifiedAt)}</p>
                  )}
                  {active.confirmedAt && (
                    <p>{t('confirmedByYou')} · {dateTime(active.confirmedAt)}</p>
                  )}
                  {active.replacedBy && <p>{t('moved')}</p>}
                  {scheduling && active.auto &&
                    !active.approval &&
                    !moveable &&
                    !active.replacedBy &&
                    ['queued', 'failed'].includes(active.status) && (
                      <p>
                        {allowAutomatic
                          ? t('reconnect')
                          : t('upgrade')}
                      </p>
                    )}
                  {editId && !active.example && !active.approval && (
                    <p>{t('unchanged')}</p>
                  )}
                  <div className="ag-actions">
                    {active.status !== 'held' && (
                      <button className="sb" onClick={() => setDialog('preview')}>
                        {t('preview')}
                      </button>
                    )}
                    {editId && (
                      <button className="sb" onClick={() => open?.(editId)}>
                        <Pencil size={14} />
                        {active.example ? t('editPost') : t('openProject')}
                      </button>
                    )}
                    {!active.example && (
                      <>
                        {publish && !['cancelled', 'sending', 'unknown', 'held', 'awaiting'].includes(active.status) && (
                          <>
                            <button className="sb" disabled={busy} onClick={() => act('image')}>
                              <Download size={15} />
                              {t('image')}
                            </button>
                            <button className="sb" disabled={busy} onClick={() => act('caption')}>
                              <Download size={15} />
                              {t('caption')}
                            </button>
                          </>
                        )}
                        {publish && active.status === 'manual' && (
                          <button
                            className="sb dark"
                            disabled={busy}
                            onClick={() => setDialog('confirm')}
                          >
                            {t('markPosted')}
                          </button>
                        )}
                        {moveable && (
                          <button className="sb" disabled={busy} onClick={openTime}>
                            {t('reschedule')}
                          </button>
                        )}
                        {cancellable && (
                          <button className="sb" disabled={busy} onClick={() => setDialog('cancel')}>
                            {t('cancelDelivery')}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </>
              )}
              {!active.example && dialog !== 'actions' && (
                <>
                  {dialog === 'time' ? (
                    <div className="ag-change">
                      {retryTime(active) > Date.now() && (
                        <p>{messages.cooldown(active.retryAt!)}</p>
                      )}
                      <label>
                        {t('newDate')} {localZone}
                        <input
                          type="datetime-local"
                          disabled={busy}
                          value={time}
                          onChange={(e) => {
                            setTime(e.target.value)
                            setApproved(false)
                          }}
                        />
                      </label>
                      {active.auto && (
                        <label>
                          <input
                            type="checkbox"
                            disabled={busy}
                            checked={approved}
                            onChange={(e) => setApproved(e.target.checked)}
                          />{' '}
                          {messages.approve(active.account)}
                        </label>
                      )}
                    </div>
                  ) : (
                    <p>
                      {dialog === 'cancel'
                        ? t('cancelQuestion')
                        : t('confirmQuestion')}
                    </p>
                  )}
                  <div className="ag-actions">
                    <button disabled={busy} className="sb" onClick={() => setDialog('actions')}>
                      {t('back')}
                    </button>
                    <button
                      disabled={
                        busy ||
                        (dialog === 'time' &&
                          (!time || Date.parse(time) <= Date.now() || Date.parse(time) < retryTime(active) ||
                            (active.auto && !approved)))
                      }
                      className="sb dark"
                      onClick={() => dialog !== "preview" && act(dialog)}
                    >
                      {dialog === 'time'
                        ? t('saveTime')
                        : dialog === 'cancel'
                          ? t('confirmCancel')
                          : t('posted')}
                    </button>
                  </div>
                </>
              )}
            </>
          )}
          {notice && <p role="status">{notice}</p>}
        </Dialog>
      )}
    </div>
  )
}
