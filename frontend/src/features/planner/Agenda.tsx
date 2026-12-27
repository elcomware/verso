import { features } from '../release'
import { StyledCaption } from '../../StyledCaption'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Bell,
  CircleUserRound,
  Bookmark,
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
  Heart,
  Image as ImageIcon,
  List,
  ListFilter,
  Maximize2,
  MessageCircle,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Settings2,
  X,
} from 'lucide-react'
import { id as newId, type Summary } from '../../model'
import { ConnectedAccounts, identityAvailable, type SocialNetwork, type Target } from './ConnectedAccounts'
import { saveBlob, studioFetch, organisationZone } from '../../platform'
import { checkQueueReceipt, retryTime, suggestedTime } from './plannerReceipt'
import { DeliveryApproval, type Approval } from './DeliveryApproval'
import { PlannerReview } from './PlannerReview'
import { Art, covers } from '../../pro/Art'
import { Dialog, Network } from '../../pro/UI'
import { StudioHelp } from '../../pro/StudioHelp'
import { usePolicy } from '../../Policy'
import { ArticlesButton } from '../articles/Articles'
import { ReviewInbox } from '../../pro/ReviewInbox'
import './agenda.css'

type Props = {
  schedule?: () => void
  open?: (id: string) => void
  projects: Summary[]
  workspace: string
  lang?: "en" | "fr"
  allowAutomatic: boolean
}
type Channel = SocialNetwork
type Job = {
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
const names: Record<string, string> = {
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
const states = {
  awaiting: 'Needs approval',
  held: 'On hold',
  queued: 'Scheduled',
  sending: 'Sending',
  manual: 'Ready to post',
  confirmed: 'Posted manually',
  cancelled: 'Cancelled',
  published: 'Published',
  unknown: 'Unconfirmed',
  failed: 'Failed',
  draft: 'Draft',
}
const statusFilters: Record<string, string> = {
  scheduled: 'Scheduled',
  ready: 'Ready to post',
  attention: 'Needs review',
  completed: 'Completed',
  cancelled: 'Cancelled',
}
function phase(row: Job) {
  if (row.replacedBy || row.status === 'cancelled') return 'cancelled'
  if (row.status === 'queued' || row.status === 'sending') return 'scheduled'
  if (row.status === 'manual') return 'ready'
  if (row.status === 'confirmed' || row.status === 'published') return 'completed'
  return 'attention'
}
const label = (row: Job) =>
  row.replacedBy
    ? 'Rescheduled'
    : row.status === 'queued'
      ? row.auto
        ? 'Auto-publish'
        : 'Reminder'
      : states[row.status]
const endpoint = (entry: Job) => '/api/deliveries/' + encodeURIComponent(entry.id)
const pad = (n: number) => String(n).padStart(2, '0')
const key = (d: Date) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
const wall = (d: Date) => key(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes())
const add = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 12)
const first = (d: Date) => add(d, -((d.getDay() + 6) % 7))
const when = (d: Date, params: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-GB', params)
const longDay = (d: Date) => when(d, { weekday: 'long', month: 'long', day: 'numeric' })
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
function examples(today: Date, zone: string): Job[] {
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
      'Coastal Forms',
      'instagram',
      '@maisonora',
      'Carousel  ·  5 pages',
      'Coastal Forms, Resort 27. Silk, sea air and a slower kind of morning. Explore the collection at the link in bio.',
      0,
      10,
      30,
      true,
    ),
    sample(
      'sound',
      'Sound in focus',
      'linkedin',
      'Aural Studio',
      'Image',
      'A closer listen. Discover the new Aural 02 headphones with active noise control.',
      0,
      14,
      0,
      true,
    ),
    sample(
      'film',
      'Resort film',
      'tiktok',
      '@maisonora',
      'Video  ·  0:15',
      'Fifteen seconds by the sea. Discover the Resort 27 film.',
      1,
      9,
      0,
    ),
    sample(
      'forma',
      'The sling chair',
      'instagram',
      '@atelierforma',
      'Image',
      'A tubular steel frame, a single piece of canvas. The sling chair, now in vermilion.',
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
async function read<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await studioFetch(path, { cache: 'no-store', ...init })
  if (!response.ok)
    throw Error(
      (await response.json().catch(() => null))?.error || 'Could not reach the publishing queue.',
    )
  return response.json()
}
function Badge({ row }: { row: Job }) {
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
      {label(row)}
    </span>
  )
}
function JobImage({ row, page = 0 }: { row: Job; page?: number }) {
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (row.example || !el.current) return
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
    if (!ready || row.example || row.status === 'held') return
    let active = true
    read<{ image: string }>(endpoint(row) + '/media')
      .then((v) => {
        if (!active) return
        if (!/^data:image\/(jpeg|png);base64,/.test(v.image)) setFailed(true)
        else setUrl(v.image)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [row.id, row.example, ready, row.status])
  if (row.status === 'held') return <span aria-label="On hold"><Clock3 size={16} /></span>
  if (row.example) return <Art id={row.example === 'coast' ? covers[page] || 'coast' : row.example} />
  return (
    <div ref={el} className="ag-picture">
      {url ? (
        <img src={url} alt={row.alt || row.project} />
      ) : failed ? (
        <span title="Image unavailable">Unavailable</span>
      ) : (
        <ImageIcon size={19} />
      )}
    </div>
  )
}
function Post({ row, workspace }: { row: Job; workspace: string }) {
  const [page, setPage] = useState(0)
  const multi = row.example === 'coast'
  const account = (row.target?.handle || row.account || workspace || names[row.channel] || row.channel).replace(/^@/, '')
  return (
    <div className="ag-post">
      <div className="ag-user">
        <span aria-hidden><CircleUserRound size={20} /></span>
        <strong>{account}</strong>
        <Network id={row.channel} member={!!row.target} handle={row.target?.handle} size={20} />
      </div>
      <div className="ag-frame">
        <JobImage row={row} page={page} />
        {multi && (
          <>
            <span className="ag-counter">{page + 1} / 5</span>
            {page > 0 && (
              <button className="ag-prev" aria-label="Previous page" onClick={() => setPage(page - 1)}>
                <ChevronLeft size={15} />
              </button>
            )}
            {page < 4 && (
              <button className="ag-next" aria-label="Next page" onClick={() => setPage(page + 1)}>
                <ChevronRight size={15} />
              </button>
            )}
          </>
        )}
      </div>
      {row.channel === 'instagram' && (
        <div className="ag-reactions">
          <span aria-hidden="true">
            <Heart size={20} />
            <MessageCircle size={19} />
            <Send size={19} />
          </span>
          {multi && (
            <div>
              {covers.map((c, i) => (
                <button
                  key={c}
                  aria-label={'Preview page ' + (i + 1)}
                  aria-pressed={page === i}
                  onClick={() => setPage(i)}
                />
              ))}
            </div>
          )}
          <Bookmark aria-hidden="true" size={20} />
        </div>
      )}
      <div className="ag-caption">
        <strong>{account}</strong> {row.caption}
      </div>
    </div>
  )
}

export function Agenda(props: Props) {
  return features.planner ? <ActiveAgenda {...props} /> : null
}

function ActiveAgenda({ schedule, open, projects, workspace, allowAutomatic, lang = 'en' }: Props) {
  const { can } = usePolicy()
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
  const [queue, setQueue] = useState<Job[] | null>(null)
  const [calendar, setCalendar] = useState(false)
  const [closed, setClosed] = useState(false)
  const [identities, showIdentities] = useState(false)
  const [settings, setSettings] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<'preview' | 'actions' | 'cancel' | 'confirm' | 'time' | ''>('')
  const [approved, setApproved] = useState(false)
  const [time, setTime] = useState('')
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [demo, setDemo] = useState(true)
  useEffect(() => {
    let active = true,
      loading = false
    const reload = async () => {
      if (loading || document.hidden) return
      loading = true
      try {
        const data = await read<Job[]>('/api/deliveries')
        if (!active) return
        setQueue(data)
        if (data.length) setDemo(false)
        setNow(new Date())
        setError('')
      } catch (e) {
        if (active) setError((e as Error).message)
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
    document.addEventListener('visibilitychange', reload)
    return () => {
      active = false
      clearInterval(timer)
      window.removeEventListener('online', reconnect)
      window.removeEventListener('focus', reload)
      window.removeEventListener('studio:queuechange', reload)
      document.removeEventListener('visibilitychange', reload)
    }
  }, [refresh])

  const example = editable && queue?.length === 0 && demo && !error
  const accounts = useMemo(() => {
    const available = new Map<string, string>()
    for (const row of queue || []) {
      if (row.target) available.set('profile:' + row.target.id, names[row.channel] + ' · ' + row.target.handle)
      else if (row.account)
        available.set(row.channel + ':' + row.account, names[row.channel] + ' · ' + row.account)
    }
    return available
  }, [queue])
  const filterName = accounts.get(filter) || names[filter] || 'All channels'
  const items = useMemo(
    () =>
      [...(example ? examples(today, zone).filter((v) => features.video || v.example !== 'film') : queue || [])]
        .filter(
          (r) =>
            (!filter || r.channel === filter || r.channel + ':' + r.account === filter || (r.target && 'profile:' + r.target.id === filter)) &&
            (!status || phase(r) === status),
        )
        .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt)),
    [example, key(today), zone, queue, filter, status],
  )
  const start = focus || dateOfFirst(items, today, zone)
  const month = new Date(start.getFullYear(), start.getMonth(), 1, 12)
  const week = first(calendar ? month : start)
  const next = add(start, 1)
  const byDay = new Map<string, Job[]>()
  for (const row of items) {
    const day = key(dateOf(row, zone))
    if (!byDay.has(day)) byDay.set(day, [])
    byDay.get(day)!.push(row)
  }
  const rows = (d: Date) => byDay.get(key(d)) || []
  const visible = [...rows(start), ...rows(next)]
  // A background refresh can reorder or remove rows. A pending confirmation
  // must never fall through to a different post, even when dates change.
  const active = dialog
    ? items.find((row) => row.id === selected)
    : visible.find((row) => row.id === selected) || visible[0]
  const moveable =
    can('jobs.write') &&
    !!active &&
    !active.example &&
    !active.approval &&
    !active.replacedBy &&
    ['queued', 'manual', 'failed'].includes(active.status) &&
    (!active.auto ||
      (allowAutomatic &&
        channels.some((c) => c.id === active.channel && identityAvailable(c,active.account))))
  const cancellable =
    can('jobs.cancel') &&
    !!active && !active.example && !active.replacedBy && ['queued', 'manual', 'awaiting', 'held'].includes(active.status)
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
      setNotice('This delivery changed. Check its current status before continuing.')
    }
  }, [dialog, busy, active, moveable, cancellable, publish])
  const days = [...byDay.keys()]
  const previousDay = !example && days.filter((d) => d < key(start)).at(-1)
  const laterDay = !example && days.find((d) => d > key(next))
  const resetView = () => {
    setFocus(null)
    setSelected('')
    setClosed(false)
    setNotice('')
  }
  const go = (d: Date) => {
    setFocus(d)
    setSelected('')
    setNotice('')
    setDialog('')
  }
  const move = (n: number) =>
    go(calendar ? new Date(start.getFullYear(), start.getMonth() + n, 1, 12) : add(start, n * 7))
  const dayLabel = (d: Date) =>
    key(d) === key(today)
      ? 'Today'
      : key(d) === key(add(today, 1))
        ? 'Tomorrow'
        : when(d, { weekday: 'long' })
  const matching = projects.filter((p) => p.name === active?.project)
  const editId = !editable ? '' : active?.approval
    ? projects.find(p => p.id === active.approval?.projectId)?.id
    : active?.example || (matching.length === 1 ? matching[0].id : '')
  const select = (row: Job, view: 'preview' | 'actions' | '' = '') => {
    setSelected(row.id)
    setClosed(false)
    setNotice('')
    setDialog(view)
  }
  const openTime = () => {
    if (!active || !moveable) return
    setTime(wall(suggestedTime(active)))
    setApproved(false)
    setDialog('time')
  }
  const act = async (action: 'cancel' | 'confirm' | 'time' | 'caption' | 'image') => {
    if (busy || !active || active.example) return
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
          if (!mime) throw Error('The original is unavailable.')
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
            ? 'Download cancelled.'
            : result === 'shared'
              ? 'Shared with your device.'
              : 'File sent for download.',
        )
        return
      }
      if (action === 'cancel') {
        checkQueueReceipt(await read(endpoint(active), { method: 'DELETE' }), 'cancelled')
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
          throw Error('Choose a valid future time and approve automatic posting when required.')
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
          checkQueueReceipt(receipt, { ...body, channel: active.channel })
          setFocus(zoned(date, zone))
          setSelected(body.id)
        } else checkQueueReceipt(receipt, 'confirmed')
      }
      setStatus('')
      setNotice(
        action === 'confirm'
          ? 'Manual publication recorded.'
          : action === 'cancel'
            ? 'Delivery cancelled.'
            : 'New delivery time saved.',
      )
      setDialog('')
      setRefresh((n) => n + 1)
    } catch (e) {
      setNotice((e as Error).message)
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
        aria-label={longDay(d) + ', ' + jobs.length + (jobs.length === 1 ? ' post' : ' posts')}
        aria-current={key(d) === key(today) ? 'date' : undefined}
        aria-pressed={picked}
        onClick={() => go(d)}
      >
        <span>
          {when(d, { weekday: 'short' })}
          {key(d) === key(today) && <i />}
        </span>
        <b>{d.getDate()}</b>
        <span className={key(d) < key(today) && !picked ? 'ag-dim' : ''}>
          {!icons.length ? (
            <Minus size={14} />
          ) : (
            icons.slice(0, 2).map((c) => <Network key={c} id={c} member={jobs.some(j => j.channel === c && !!j.target)} />)
          )}
          {icons.length > 2 && <small>+{icons.length - 2}</small>}
        </span>
      </button>
    )
  }
  const group = (d: Date) => {
    const jobs = rows(d)
    return (
      <div className="ag-group" key={key(d)}>
        <div className="ag-section">
          <strong>{dayLabel(d)}</strong>
          <span>·</span>
          {longDay(d).replace(new RegExp('^' + dayLabel(d) + ' '), '')}
          <code>
            {jobs.length} {jobs.length === 1 ? 'post' : 'posts'}
          </code>
        </div>
        {jobs.length === 0 ? (
          <div className="ag-empty">No posts for this date{filter ? ' on ' + filterName : ''}.</div>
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
                  <JobImage row={r} />
                </span>
                <span className="ag-name">
                  <strong>{r.project}</strong>
                  <span>{r.format || 'Image'}</span>
                </span>
                <span
                  className="ag-channel"
                  title={[names[r.channel], r.target?.handle || r.account].filter(Boolean).join(' · ')}
                >
                  <Network id={r.channel} member={!!r.target} handle={r.target?.handle} />
                  <span>{r.target?.handle || r.account || names[r.channel] || r.channel}</span>
                </span>
                <Badge row={r} />
              </button>
              <button
                className="iconbtn"
                aria-label={(scheduling ? 'Actions for ' : lang === 'fr' ? 'Détails de ' : 'Details for ') + r.project}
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
          {dayLabel(dateOf(active, zone))} at {clock(active, zone)}
        </strong>
        <small>
          {label(active)} · {zone}
        </small>
      </span>
      {active.example ? (
        <button className="sb small" onClick={() => open?.(active.example!)}>
          <Pencil size={15} /> Edit post
        </button>
      ) : (
        <button className="sb small" onClick={() => select(active, 'actions')}>
          {scheduling ? <><Settings2 size={15} /> Manage</> : lang === 'fr' ? 'Détails' : 'Details'}
        </button>
      )}
    </div>
  )
  return (
    <div className="agenda" ref={agenda}>
      <div className="ag-head" data-live={!!queue?.length}>
        <h1>Planner</h1>
        {example && (
          <button
            className="ag-sample"
            title="Hide example posts"
            onClick={() => {
              setDemo(false)
              go(today)
            }}
          >
            Example queue <X size={13} />
          </button>
        )}
        <div className="spacer" />
        <label className="ag-filter">
          <ListFilter size={16} />
          <span title={filterName}>{filterName}</span>
          <ChevronDown size={15} />
          <select
            aria-label="Channel"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value)
              resetView()
            }}
          >
            <option value="">All channels</option>
            {accounts.size > 0 && (
              <optgroup label="Accounts">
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
        </label>
        {!!queue?.length && (
          <label className="ag-filter ag-status">
            <span>{statusFilters[status] || 'All statuses'}</span>
            <ChevronDown size={15} />
            <select
              aria-label="Delivery status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value)
                resetView()
              }}
            >
              <option value="">All statuses</option>
              {Object.entries(statusFilters).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
        {features.articles && can('projects.read') && <ArticlesButton fr={lang === 'fr'} workspace={workspace} zone={zone}/>}
        {scheduling && <button className="sb dark" onClick={schedule}>
          <Plus size={17} /> Schedule post
        </button>}
      </div>
      {error && (
        <div className="ag-notice" role="alert">
          {error}
          <button onClick={() => setRefresh((n) => n + 1)}>
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      )}
      {notice && !dialog && (
        <div className="ag-notice" role="status">
          {notice}
          <button aria-label="Dismiss" onClick={() => setNotice('')}>
            <X size={16} />
          </button>
        </div>
      )}
      {editable && <ReviewInbox rows={queue || []} now={now} lang={lang}/>}
      <div className="ag-layout">
        <div className="ag-main">
          <div className="ag-tools">
            <label className="ag-date">
              <strong>{when(start, { month: 'long', year: 'numeric' })}</strong>
              <ChevronDown size={16} />
              <input
                aria-label="Go to date"
                type="date"
                value={key(start)}
                onChange={(e) => {
                  const date = new Date(e.target.value + 'T12:00')
                  if (Number.isFinite(+date)) go(date)
                }}
              />
            </label>
            <button
              aria-label={calendar ? 'Previous month' : 'Previous week'}
              className="iconbtn"
              onClick={() => move(-1)}
            >
              <ChevronLeft size={15} />
            </button>
            <button
              aria-label={calendar ? 'Next month' : 'Next week'}
              className="iconbtn"
              onClick={() => move(1)}
            >
              <ChevronRight size={15} />
            </button>
            <button className="sb small" onClick={() => go(today)}>
              Today
            </button>
            <span className="spacer" />
            <div className="ag-switch">
              <button aria-pressed={!calendar} onClick={() => setCalendar(false)}>
                <List size={16} />
                Agenda
              </button>
              <button aria-pressed={calendar} onClick={() => setCalendar(true)}>
                <CalendarDays size={15} />
                Calendar
              </button>
            </div>
          </div>
          <div className={'ag-week' + (calendar ? ' monthly' : '')}>
            {calendar &&
              Array.from({ length: 7 }, (_, i) => (
                <span className="ag-weekday" aria-hidden key={i}>
                  {when(add(week, i), { weekday: 'short' })}
                </span>
              ))}
            {Array.from({ length: calendar ? 42 : 7 }, (_, i) => day(add(week, i)))}
          </div>
          {queue === null ? (
            !error && <p aria-live="polite">Loading posts…</p>
          ) : !items.length && (status || filter) ? (
            <div className="ag-empty ag-no-match">
              No posts match these filters.
              <button
                className="sb"
                onClick={() => {
                  setFilter('')
                  setStatus('')
                  resetView()
                }}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <>
              {group(start)}
              {group(next)}
              {(previousDay || laterDay) && (
                <div className="ag-jump">
                  {previousDay && (
                    <button className="sb small" onClick={() => go(new Date(previousDay + 'T12:00'))}>
                      <ChevronLeft size={15} /> Earlier posts
                    </button>
                  )}
                  {laterDay && (
                    <button className="sb small" onClick={() => go(new Date(laterDay + 'T12:00'))}>
                      Later posts <ChevronRight size={15} />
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
              {new Intl.DateTimeFormat('en', { timeZone: zone, timeZoneName: 'shortOffset' })
                .formatToParts(start)
                .find((v) => v.type === 'timeZoneName')
                ?.value.replace(/^GMT$/, 'GMT+0')}
              )<ChevronDown size={13} />
              <select
                aria-label="Display time zone"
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
            {scheduling && <button onClick={() => setSettings(true)}>
              <Settings2 size={16} />
              Publishing settings
            </button>}
          </div>
        </div>
        {active && !closed && active.status !== 'held' && (
          <div className="ag-preview">
            <div className="ag-preview-head">
              <strong>Post preview</strong>
              <span className="spacer" />
              <button
                className="iconbtn"
                aria-label="Expand preview"
                onClick={() => select(active, 'preview')}
              >
                <Maximize2 size={17} />
              </button>
              <button className="iconbtn" aria-label="Close preview" onClick={() => setClosed(true)}>
                <X size={17} />
              </button>
            </div>
            <Post key={active.id} row={active} workspace={workspace} />
            {previewActions}
          </div>
        )}
      </div>
      {identities && <ConnectedAccounts fr={lang==='fr'} workspace={workspace} close={()=>{
        showIdentities(false)
        window.dispatchEvent(new Event('studio:queuechange'))
      }}/>}
      {settings && scheduling && (
        <Dialog title="Publishing settings" close={() => setSettings(false)}>
          <div className="ag-summary">
            <button type="button" className="sb" onClick={()=>{setSettings(false);showIdentities(true)}}>
              {lang==='fr'?'Comptes associés':'Connected accounts'}
            </button>
            <StudioHelp
              fr={lang === 'fr'}
              title={lang === 'fr' ? 'Rappels et publication automatique' : 'Reminders and automatic posting'}
              icon={Bell}
              tone="blue"
            >
              {lang === 'fr'
                ? 'Un rappel vous indique quand publier dans l’application du réseau. Confirmez ensuite la publication dans le calendrier. Seuls les comptes associés et autorisés peuvent publier automatiquement avec votre accord.'
                : 'A reminder tells you when to post in the social app. Afterwards, mark the post as published in the planner. Only authorised connected accounts can post automatically with your approval.'}
            </StudioHelp>
          </div>
          {!!channels.length && (
            <p>
              {allowAutomatic && channels.some((c) => c.connected)
                ? lang === 'fr'
                  ? 'Pour les envois automatiques, laissez Social Studio ou son serveur en marche.'
                  : 'Keep Social Studio or its server running for automatic posts.'
                : lang === 'fr'
                  ? 'Rappels uniquement. Vous publiez dans l’application du réseau.'
                  : 'Reminders only. You publish in the social app.'}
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
                    ? c.account || (lang === 'fr' ? 'Associé' : 'Connected')
                    : lang === 'fr' ? 'Envoi manuel' : 'Manual handoff'}
                </small>
              </div>
            ))
          ) : (
            <p>{lang === 'fr' ? 'Détails des réseaux indisponibles.' : 'Channel details are unavailable.'}</p>
          )}
          <div className="ag-actions">
            <button
              className="sb"
              onClick={() => {
                setDemo((v) => !v)
                setSettings(false)
              }}
            >
              {demo ? 'Hide' : 'Show'} examples when empty
            </button>
            <button
              className="sb dark"
              onClick={() => {
                setSettings(false)
                schedule()
              }}
            >
              Schedule post
            </button>
          </div>
        </Dialog>
      )}
      {active && dialog && (
        <Dialog
          key={active.id + dialog}
          title={dialog === 'preview' ? 'Post preview' : active.project}
          close={() => {
            if (!busy) setDialog('')
          }}
          width={dialog === 'preview' ? 615 : 535}
        >
          {dialog === 'preview' && active.status !== 'held' ? (
            <div className="ag-large">
              <Post key={active.id} row={active} workspace={workspace} />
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
                      On this device · {longDay(dateOf(active, localZone))} · {clock(active, localZone)}
                    </time>
                  )}
                </div>
                <Badge row={active} />
              </div>
              {active.example ? (
                <p>This example has no scheduled delivery. Open the design to make your own version.</p>
              ) : (
                <>
                  {active.styles?.length?<StyledCaption parts={active.styles} fr={lang==='fr'} copyLabel={publish&&active.status==='manual'?(lang==='fr'?'Copier le texte enrichi':'Copy formatted caption'):undefined}/>:<p>{active.caption || 'No caption'}</p>}
                  {active.error && <p>{active.error}</p>}
                </>
              )}
              {dialog === 'actions' && (
                <>
                  {publish && !active.example && (
                    <PlannerReview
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
                  {active.receipt && <p>Receipt · {active.receipt}</p>}
                  {active.verifiedAt && (
                    <p>Verified by provider · {new Date(active.verifiedAt).toLocaleString()}</p>
                  )}
                  {active.confirmedAt && (
                    <p>Confirmed by you · {new Date(active.confirmedAt).toLocaleString()}</p>
                  )}
                  {active.replacedBy && <p>This post was moved to a new delivery.</p>}
                  {scheduling && active.auto &&
                    !active.approval &&
                    !moveable &&
                    !active.replacedBy &&
                    ['queued', 'failed'].includes(active.status) && (
                      <p>
                        {allowAutomatic
                          ? 'Reconnect the same account to reschedule this automatic post.'
                          : 'Automatic rescheduling requires Ultimate.'}
                      </p>
                    )}
                  {editId && !active.example && !active.approval && (
                    <p>Editing the original leaves this scheduled copy unchanged.</p>
                  )}
                  <div className="ag-actions">
                    {active.status !== 'held' && (
                      <button className="sb" onClick={() => setDialog('preview')}>
                        Preview
                      </button>
                    )}
                    {editId && (
                      <button className="sb" onClick={() => open?.(editId)}>
                        <Pencil size={14} />
                        {active.example ? 'Edit post' : 'Open project'}
                      </button>
                    )}
                    {!active.example && (
                      <>
                        {publish && !['cancelled', 'sending', 'unknown', 'held', 'awaiting'].includes(active.status) && (
                          <>
                            <button className="sb" disabled={busy} onClick={() => act('image')}>
                              <Download size={15} />
                              Image
                            </button>
                            <button className="sb" disabled={busy} onClick={() => act('caption')}>
                              <Download size={15} />
                              Caption
                            </button>
                          </>
                        )}
                        {publish && active.status === 'manual' && (
                          <button
                            className="sb dark"
                            disabled={busy}
                            onClick={() => setDialog('confirm')}
                          >
                            Mark as posted
                          </button>
                        )}
                        {moveable && (
                          <button className="sb" disabled={busy} onClick={openTime}>
                            Reschedule
                          </button>
                        )}
                        {cancellable && (
                          <button className="sb" disabled={busy} onClick={() => setDialog('cancel')}>
                            Cancel delivery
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
                        <p>Provider limit until {new Date(active.retryAt!).toLocaleString()} on this device.</p>
                      )}
                      <label>
                        New date and time in {localZone}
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
                          I approve automatic posting to {active.account} at this time.
                        </label>
                      )}
                    </div>
                  ) : (
                    <p>
                      {dialog === 'cancel'
                        ? 'Cancel this delivery? The project stays in your workspace.'
                        : 'Confirm that you posted this yourself. This records the handoff without publishing again.'}
                    </p>
                  )}
                  <div className="ag-actions">
                    <button disabled={busy} className="sb" onClick={() => setDialog('actions')}>
                      Back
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
                        ? 'Save time'
                        : dialog === 'cancel'
                          ? 'Confirm cancellation'
                          : 'I posted this'}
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
