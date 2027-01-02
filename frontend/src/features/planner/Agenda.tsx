import { useNarrowTools } from '../editor/useNarrowTools'
import { CalendarScopePicker, DisplayZone, PlannerMonth, PlannerViews, type CalendarScope, type Mode } from './PlannerViews'
import { DeliveryInsights } from './DeliveryInsights'
import { ChannelFilters, DateNavigation, ReleasePages } from './AgendaControls'
import { type Job, socialNames, articleJobs, phase, label, endpoint, key, add, first, monthCellCount, localZone, zoned, dateOf, clock } from './agendaModel'
import { examples } from './agendaExamples'
import { Badge, JobImage, Post } from './AgendaPreview'
import { agendaMessages } from './agendaMessages'
import { queueRequest as read } from './queueRequest'
import { queueMessage } from './queueMessages'
import { features } from '../../app/release'
import { ReleaseDialog, type ChangeTime } from './ReleaseDialog'
import { QueueEvidenceInspector } from './QueueEvidenceInspector'
import { deliveryEvidenceTitle } from './DeliveryEvidence'
import { ReleaseFilters } from './ReleaseFilters'
import { expandSchedule, initialRule } from './socialSchedule'
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  Search,
  ArrowDownUp,
  Newspaper,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  List,
  Maximize2,
  Pencil,
  Plus,
  RefreshCw,
  Settings2,
  X,
} from 'lucide-react'
import { id as newId, type Summary, type Locale } from '../projects/model'
import { ConnectedAccounts, identityAvailable, type SocialNetwork } from './ConnectedAccounts'
import { saveBlob, organisationZone, browserDrafts } from '../../adapters/platform'
import { checkQueueReceipt, retryTime } from './plannerReceipt'
import { Network } from '../../ui/UI'
import { releaseOptions } from './releaseOptions'
import { ReleaseSettings } from './ReleaseSettings'
import { usePolicy } from '../../app/Policy'
import { Board } from '../articles/Articles'
import type { ArticleRow } from '../articles/articlePlan'
import { ReviewInbox } from '../review/ReviewInbox'
import { ScheduleViews } from './ScheduleViews'
import './agenda.css'
import './releaseWidget.css'
import './plannerViews.css'

const ReleaseSetup=lazy(()=>import('./ReleaseSetup').then(module=>({default:module.ReleaseSetup})))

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
export function Agenda(props: Props) {
  return features.planner ? <ActiveAgenda {...props} /> : null
}

function ActiveAgenda({ home = false, showSamples = true, schedule, open, projects, articleRows, workspace, allowAutomatic, lang = 'en' }: Props) {
  const messages = useMemo(() => agendaMessages(lang), [lang])
  const { t, when, longDay } = messages
  const { can, enabled } = usePolicy()
  const editable = can('projects.read') && can('projects.write') && !!open
  const scheduling = can('jobs.write') && !!schedule
  const publish = can('jobs.publish')
  const agenda = useRef<HTMLDivElement>(null)
  const inspectorId=useId()
  const [wideQueueSpace,setWideQueueSpace]=useState(false)
  useEffect(()=>{
    const element=agenda.current
    if(!element)return
    const measure=()=>setWideQueueSpace(element.clientWidth>=1060)
    measure()
    const observer=new ResizeObserver(measure)
    observer.observe(element)
    return ()=>observer.disconnect()
  },[])
  const [status, setStatus] = useState('')
  const [zone, setZone] = useState(() => {
    const configured = releaseOptions()?.zone || organisationZone()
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
  const phone=useNarrowTools()==='phone'
  const [view,setView]=useState<Mode>(home?'all':phone?'agenda':'calendar')
  const insights=view==='insights'
  const [calendarScope,setCalendarScope]=useState<CalendarScope>('month')
  const fullCalendar=!home&&!phone&&view==='calendar'
  const weeklyCalendar=fullCalendar&&calendarScope==='week'
  const [page, setPage] = useState(0)
  const [perPage, setPerPage] = useState(12)
  const [order, setOrder] = useState('priority')
  const [search, setSearch] = useState('')
  const term=search.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
  const [error, setError] = useState('')
  const [demo, setDemo] = useState(!home && showSamples)
  const example = !insights && editable && queue?.length === 0 && demo && !error && !articleError
  const [range,setRange]=useState({from:'',until:''})
  const [expanded, expand] = useState(false)
  const empty = home && queue?.length === 0 && !example && !error && !articleError
  const allDates = view === 'all' && !empty
  const calendar = view === 'calendar' || (view === 'all' && empty)
  const priorityQueue = !home && !phone && allDates && order==='priority'
  const fr = lang === 'fr'
  const queueInspector=!home&&!phone&&allDates&&wideQueueSpace
  const supportsInspector=(row:Job)=>queueInspector&&!row.article&&!!deliveryEvidenceTitle(row,fr)
  const [closed, setClosed] = useState(false)
  const [setup,startSetup]=useState(false)
  const [recovery,recover]=useState<{approval:NonNullable<Job['approval']>;status:'held'|'failed'}>()
  const [accountFor,showAccount]=useState('')
  const designs=projects.filter(p=>p.contentType!=='video'&&!p.id.startsWith('document:'))
  const canSetup=scheduling && can('projects.read') && enabled('publish.schedule') && designs.length>0
  const prepare=()=>canSetup?startSetup(true):schedule?.()
  const [settings, setSettings] = useState(false)
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState<'preview' | 'actions' | 'cancel' | 'confirm' | 'time' | ''>('')
  const [proposal, propose] = useState('')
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
            (!range.from || key(dateOf(r,zone))>=range.from) &&
            (!range.until || key(dateOf(r,zone))<=range.until) &&
            (!term || [r.project,r.caption,r.account,r.target?.handle,names[r.channel]].join(' ')
              .toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').includes(term)),
        )
        .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt)),
    [example, key(today), zone, queue, filter, status, term, names, t, range],
  )
  const start = focus || dateOfFirst(items, today, zone)
  const month = new Date(start.getFullYear(), start.getMonth(), 1, 12)
  const monthNavigation=calendar&&!weeklyCalendar
  const week = first(monthNavigation ? month : start)
  const next = add(start, 1)
  // Keep the full schedule searchable without mounting its full set of images.
  // Index once per queue or zone change, including while dialogs are edited.
  const queueGroups = ['attention','upcoming','completed','cancelled'] as const
  type QueueGroup = typeof queueGroups[number]
  function queueGroup(row:Job):QueueGroup {
    const stage=phase(row)
    return stage==='scheduled'||stage==='ready'?'upcoming':stage
  }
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
    const ordered = priorityQueue
      ? queueGroups.flatMap(bucket=>{
        const matches=items.filter(row=>queueGroup(row)===bucket)
        return bucket==='completed'||bucket==='cancelled'?matches.reverse():matches
      })
      : dates.flatMap(day=>byDay.get(day)!)
    if (order==='latest') ordered.reverse()
    return {byDay,ordered}
  }, [items, zone, order, priorityQueue])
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
  const showInspector=!!active&&!closed&&active.id===selected&&supportsInspector(active)
  const closeInspector=()=>{
    // Return focus to the selected row before the evidence region unmounts.
    agenda.current?.querySelector<HTMLButtonElement>('.ag-pick[aria-pressed=true]')?.focus()
    setClosed(true)
  }
  const canMove = (active:Job) =>
    can('jobs.write') &&
    !active.example && !active.article &&
    !active.approval &&
    !active.replacedBy &&
    ['queued', 'manual', 'failed'].includes(active.status) &&
    (!active.auto ||
      (allowAutomatic &&
        channels.some((c) => c.id === active.channel && identityAvailable(c,active.account))))
  const moveable = !!active && canMove(active)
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
    go(monthNavigation ? new Date(start.getFullYear(), start.getMonth() + n, 1, 12) : add(start, n * 7))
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
  const select = (row: Job, view: 'preview' | 'actions' | 'time' | '' = '', proposedTime='') => {
    propose(proposedTime)
    setSelected(row.id)
    setClosed(false)
    setNotice('')
    if(row.article && view) { selectArticle(row.article); setDialog(''); return }
    setDialog(view)
  }
  const act = async (action:'cancel'|'confirm'|'time'|'caption'|'image', change?:ChangeTime,link?:string) => {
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
        const time=change?.time??''
        const target=change?.zone??localZone
        const date = action==='time'?expandSchedule(time,target,{...initialRule,fold:change?.fold??''}).rows[0]?.at:new Date()
        if (
          action === 'time' &&
          (!Number.isFinite(+date) ||
            +date <= Date.now() ||
            +date < retryTime(active) ||
            (active.auto && !change?.approved))
        )
          throw Error(t('invalidTime'))
        const body =
          action === 'time'
            ? {
                id: newId(),
                scheduledAt: date.toISOString(),
                localTime: time,
                timeZone: target,
                auto: active.auto,
                account: active.account,
              }
            : { posted: true, ...(link?{manualPostLink:link}:{}) }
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
        data-date={key(d)}
        className={'ag-day' + (d.getMonth() !== month.getMonth() && calendar ? ' ag-dim' : '')}
        aria-label={longDay(d) + ', ' + messages.posts(jobs.length)}
        aria-current={key(d) === key(today) ? 'date' : undefined}
        aria-pressed={picked}
        onClick={() => {
          go(d)
          if((home||phone) && calendar && jobs.length) select(jobs[0],jobs[0].status==='held'?'actions':'preview')
        }}
      >
        <span>
          {when(d, { weekday: 'short' })}
        </span>
        <b>{d.getDate()}</b>
        <span className={key(d) < key(today) && !picked ? 'ag-dim' : ''}>
          {calendar && jobs.length>0 && <em>{messages.posts(jobs.length)}</em>}
          {icons.slice(0, 2).map(c => c === 'article'
            ? <Newspaper key={c} size={14} aria-label="Article" />
            : <Network key={c} id={c} member={jobs.some(j => j.channel === c && !!j.target)} />)}
          {icons.length > 2 && <small>+{icons.length - 2}</small>}
        </span>
      </button>
    )
  }
  const groupNames:Record<QueueGroup,string> = {
    attention:fr?'À vérifier':'Needs attention',
    upcoming:fr?'À venir':'Upcoming',
    completed:fr?'Terminées récemment':'Recently completed',
    cancelled:fr?'Annulées ou remplacées':'Cancelled or replaced',
  }
  const group = (d: Date, bucket?:QueueGroup, entries?:Job[]) => {
    const jobs = entries || pageRows.get(key(d)) || []
    return (
      <div className="ag-group" key={bucket||key(d)} data-queue-group={bucket}>
        <div className="ag-section">
          {bucket?<strong>{groupNames[bucket]}</strong>:<>
            <strong>{dayLabel(d)}</strong>
            <span>·</span>
            {longDay(d).replace(new RegExp('^' + dayLabel(d) + ' '), '')}
            {allDates && d.getFullYear() !== today.getFullYear() && ' ' + d.getFullYear()}
          </>}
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
                aria-controls={showInspector&&active?.id===r.id?inspectorId:undefined}
                onClick={() => {
                  if(supportsInspector(r)){select(r);return}
                  const compact=(agenda.current?.clientWidth??0)<=865
                  const detail=!home&&allDates&&!compact&&!r.example&&!r.article&&r.status!=='queued'
                  select(r, r.status==='held'||detail?'actions':compact?'preview':'')
                }}
              >
                <time dateTime={r.scheduledAt} title={zone}>
                  {bucket&&<span>{when(dateOf(r,zone),{day:'numeric',month:'short',year:dateOf(r,zone).getFullYear()!==today.getFullYear()?'numeric':undefined})}</span>}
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
  const compact = home && !empty
  const showSearch = !compact && !phone
  const changeView=(next:Mode)=>{
    if(next==='all')resetView()
    else setPage(0)
    setView(next)
  }
  const displayZone=<DisplayZone {...{messages,zone,start}} change={value=>{
    setZone(value);setFocus(null);setSelected('')
  }}/>
  const filters=<ReleaseFilters {...{t,fr,accounts,names}} value={{filter,status,order,search,...range}}
    apply={v=>{
      setFilter(v.filter);setStatus(v.status);setOrder(v.order);setSearch(v.search)
      setRange({from:v.from,until:v.until});resetView()
    }}/>
  const choices=showSearch&&!empty && <ChannelFilters t={t} filterName={filterName} accounts={accounts} names={names}
    filter={filter} status={status} hasQueue={!!queue?.length}
    onFilter={v => {setFilter(v);resetView()}} onStatus={v => {setStatus(v);resetView()}} />
  const views = (
    <ScheduleViews
      t={t} fr={fr} compact={compact} empty={!!empty}
      view={calendar ? 'calendar' : allDates ? 'all' : 'agenda'}
      onChange={changeView}
    />
  )
  return (
    <div className="agenda" ref={agenda} lang={lang} data-home={home} data-view={view} data-empty={empty} data-expanded={expanded}>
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
        {!home&&<PlannerViews view={view} fr={fr} set={changeView}/>}
        <div className="spacer" />
        {!home&&!phone&&displayZone}
        {compact&&<>{views}{filters}</>}
        {(empty||!home) && scheduling && (
          <button className="iconbtn" aria-label={t('settings')} title={t('settings')} onClick={() => setSettings(true)}>
            <Settings2 size={17} />
          </button>
        )}
        {empty && <button className="sb" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{fr?"Calendrier":"Calendar"}</button>}
        {scheduling && <button className="sb dark" onClick={prepare}>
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
      {!home&&phone&&<div className="ag-phone-controls">
        {displayZone}{filters}
      </div>}
      {insights?<>{!phone&&<div className="ag-tools">{choices}{filters}</div>}
        <DeliveryInsights items={items} {...{messages,names,fr,zone}} queue={()=>changeView('all')}
          select={row=>select(row,'actions')}/>
      </>:<div className="ag-layout">
        <div className={priorityQueue?"ag-main ag-priority":"ag-main"}>
          {(!compact || !allDates) && <div className="ag-tools">
            {allDates ? <strong className="ag-total">{queue && messages.posts(items.length)}</strong> : <>
              <DateNavigation t={t} start={start} when={when} go={go} today={today} calendar={monthNavigation} rangeStart={weeklyCalendar?week:undefined} move={move} />
            </>}
            <span className="spacer" />
            {home&&!compact&&views}
            {!home&&choices}
            {fullCalendar&&<CalendarScopePicker fr={fr} scope={calendarScope} change={next=>{setCalendarScope(next);setPage(0)}}/>}
          </div>}
          {showSearch && !fullCalendar && !empty && (!!queue?.length || example || !!term) && <div className="ag-browse">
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
          {fullCalendar&&<PlannerMonth {...{messages,zone,fr,today,start,week,rows,go,canMove}} scope={calendarScope}
            drop={(row,date)=>select(row,'time',key(date)+'T'+clock(row,zone))}
            select={row=>select(row,row.status==='held'?'actions':'preview')}/>}
          {!allDates && !fullCalendar && <div className={'ag-week' + (calendar ? ' monthly' : '')}>
            {calendar &&
              Array.from({ length: 7 }, (_, i) => (
                <span className="ag-weekday" aria-hidden key={i}>
                  {when(add(week, i), { weekday: 'short' })}
                </span>
              ))}
            {Array.from({ length: calendar ? monthCellCount(month) : 7 }, (_, i) => day(add(week, i)))}
          </div>}
          {results.length > 6 && <ReleasePages t={t} fr={fr} position={position} perPage={perPage} total={results.length}
            pageCount={pageCount} offset={offset} shown={visible.length}
            onPage={n => {setPage(n);setSelected('')}} onSize={n => {setPerPage(n);setPage(0);setSelected('')}} />}
          {queue === null ? (
            !error && <p aria-live="polite">{t('loading')}</p>
          ) : !items.length && (status || filter || term || range.from || range.until) ? (
            <div className="ag-empty ag-no-match">
              {t('noMatches')}
              <button
                className="sb"
                onClick={() => {
                  setFilter('')
                  setSearch('')
                  setStatus('')
                  setRange({from:'',until:''})
                  setOrder('priority')
                  resetView()
                }}
              >
                {t('clear')}
              </button>
            </div>
          ) : empty ? null : allDates ? (
            priorityQueue?<div className="ag-priority-list">
              <div className="ag-priority-head" aria-hidden="true">
                <span>{fr?'Publication':'Post'}</span><span>{fr?'Réseau':'Channel'}</span>
                <span>{fr?'Date et heure':'Date & time'}</span><span>{fr?'Statut':'Status'}</span>
              </div>
              {queueGroups.map(bucket=>{
                const entries=visible.filter(row=>queueGroup(row)===bucket)
                return entries.length?group(today,bucket,entries):null
              })}
            </div>:[...pageRows.keys()].map(d=>group(new Date(d+'T12:00')))
          ) : (
            <>
              {(order==='latest'&&rows(next).length?[next,start]:[start,next])
                .filter(d=>!rows(d).length||pageRows.has(key(d))).map(d=>group(d))}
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
          {home&&<div className="ag-foot">
            {displayZone}
            <span className="spacer" />
            {scheduling && !empty && <button onClick={() => setSettings(true)}>
              <Settings2 size={16} />
              {t('settings')}
            </button>}
          </div>}
        </div>
        {empty && <aside className="ag-start">
          <div className="ag-start-date">
            <CalendarCheck size={18}/>
            <strong>{longDay(start)}{start.getFullYear() !== today.getFullYear() && ' ' + start.getFullYear()}</strong>
          </div>
          <h3>{fr ? 'Aucune publication planifiée' : 'No releases scheduled'}</h3>
          <p>{scheduling
            ? (fr ? 'Choisissez un projet et une heure pour votre première publication.'
              : 'Choose a project and a time for your first post.')
            : (fr ? 'Les publications de cet espace apparaîtront ici.' : 'Releases for this workspace will appear here.')}</p>
          {scheduling && <button className="sb" onClick={prepare}>
            <Plus size={16}/>{t('schedule')}
          </button>}
          {showSamples && editable && <button data-access="action.planner.view_sample_schedule" className="sb" onClick={() => {resetView();setView('all');setDemo(true)}}>
            <List size={16}/>{fr ? 'Voir un exemple' : 'View sample schedule'}
          </button>}
        </aside>}
        {showInspector&&active&&<QueueEvidenceInspector key={active.id} row={active} {...{lang,zone,publish,scheduling}}
          id={inspectorId} close={closeInspector} manage={()=>select(active,'actions')}/>}
        {active && !closed && !fullCalendar && !showInspector && active.status !== 'held' && (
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
            {!home&&allDates&&!active.example&&!active.article&&(moveable||editId)&&<div className="ag-quick">
              {moveable&&<button className="sb dark" onClick={()=>select(active,'time')}>
                <CalendarCheck size={15}/>{fr?'Modifier l’horaire':'Edit schedule'}
              </button>}
              {editId&&<button className="sb" onClick={()=>open?.(editId)}>
                <Pencil size={15}/>{t('openProject')}
              </button>}
            </div>}
          </div>
        )}
      </div>}
      {settings && scheduling && <ReleaseSettings {...{fr,zone,workspace,channels,allowAutomatic}}
        close={()=>setSettings(false)} refresh={()=>setRefresh(n=>n+1)} schedule={prepare}
        save={next=>{
          setZone(next);setFocus(null);setSelected('');setSettings(false)
          setNotice(fr?'Paramètres enregistrés sur cet appareil.':'Settings saved on this device.')
        }}/>}
      {setup && canSetup && <Suspense fallback={<progress/>}>
        <ReleaseSetup {...{fr,zone,workspace,allowAutomatic}} projects={designs}
          recovery={recovery?.approval} recoveryStatus={recovery?.status} day={!recovery&&focus?key(focus):undefined}
          close={()=>{startSetup(false);recover(undefined);setRefresh(n=>n+1)}}/>
      </Suspense>}
      {accountFor && can('channels.manage') && <ConnectedAccounts initialChannel={accountFor} fr={fr} workspace={workspace}
        close={()=>{showAccount('');setRefresh(n=>n+1)}}/>}
      {active && !active.article && dialog && <ReleaseDialog key={active.id + dialog}
        {...{active,lang,workspace,zone,proposal,channels,dialog,busy,notice,publish,scheduling,allowAutomatic,moveable,cancellable,setDialog,act}}
        detailed={!home&&allDates}
        reconnect={can('channels.manage')&&active.auto&&active.status==='failed'?
          ()=>showAccount(active.channel):undefined}
        restart={(active.status==='held'||active.status==='failed')&&active.approval&&!active.replacedBy&&canSetup&&designs.some(p=>p.id===active.approval?.projectId)?
          ()=>{recover({approval:active.approval!,status:active.status as 'held'|'failed'});setDialog('');startSetup(true)}:undefined}
        edit={editId?()=>open?.(editId):undefined}
        refresh={matched=>{if(matched)setStatus(''); setRefresh(n=>n+1)}}/>}
    </div>
  )
}
