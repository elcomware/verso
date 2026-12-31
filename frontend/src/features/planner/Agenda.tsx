import { ChannelFilters, DateNavigation, ReleasePages } from './AgendaControls'
import { type Job, socialNames, articleJobs, phase, label, endpoint, key, wall, add, first, localZone, zoned, dateOf, clock } from './agendaModel'
import { examples } from './agendaExamples'
import { Badge, JobImage, Post } from './AgendaPreview'
import { agendaMessages } from './agendaMessages'
import { queueRequest as read } from './queueRequest'
import { queueMessage } from './queueMessages'
import { features } from '../../app/release'
import { StyledCaption } from '../publishing/StyledCaption'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Bell,
  Search,
  ArrowDownUp,
  Newspaper,
  CalendarCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Ellipsis,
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
import { ConnectedAccounts, identityAvailable, type SocialNetwork } from './ConnectedAccounts'
import { saveBlob, organisationZone, browserDrafts } from '../../adapters/platform'
import { checkQueueReceipt, retryTime, suggestedTime } from './plannerReceipt'
import { DeliveryApproval } from './DeliveryApproval'
import { PlannerReview } from './PlannerReview'
import { Dialog, Network } from '../../ui/UI'
import { StudioHelp } from '../workspace/StudioHelp'
import { usePolicy } from '../../app/Policy'
import { Board } from '../articles/Articles'
import type { ArticleRow } from '../articles/articlePlan'
import { ReviewInbox } from '../review/ReviewInbox'
import { ScheduleViews } from './ScheduleViews'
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
  const [filtersOpen, showFilters] = useState(false)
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
  const compact = home && !empty
  const showSearch = !compact || filtersOpen
  const filterCount = [filter, status, term, order !== 'priority'].filter(Boolean).length
  const views = (
    <ScheduleViews
      t={t} fr={fr} compact={compact} empty={!!empty}
      view={calendar ? 'calendar' : allDates ? 'all' : 'agenda'}
      onChange={next => {
        if (next === 'all') resetView()
        else setPage(0)
        setView(next)
      }}
    />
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
        {compact && <>
          {views}
          <button type="button" className="sb ag-filter-toggle" aria-expanded={filtersOpen}
            onClick={() => showFilters(!filtersOpen)}>
            <ListFilter size={16} />{fr ? 'Filtres' : 'Filters'}{filterCount > 0 && ' (' + filterCount + ')'}
          </button>
        </>}
        {showSearch && !empty && (
          <ChannelFilters t={t} filterName={filterName} accounts={accounts} names={names}
            filter={filter} status={status} hasQueue={!!queue?.length}
            onFilter={v => {setFilter(v);resetView()}} onStatus={v => {setStatus(v);resetView()}} />
        )}
        {empty && scheduling && (
          <button className="iconbtn" aria-label={t('settings')} title={t('settings')} onClick={() => setSettings(true)}>
            <Settings2 size={17} />
          </button>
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
          {(!compact || !allDates) && <div className="ag-tools">
            {allDates ? <strong className="ag-total">{queue && messages.posts(items.length)}</strong> : <>
              <DateNavigation t={t} start={start} when={when} go={go} today={today} calendar={calendar} move={move} />
            </>}
            <span className="spacer" />
            {!compact && views}
          </div>}
          {showSearch && !empty && (!!queue?.length || example || !!term) && <div className="ag-browse">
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
          {results.length > 6 && <ReleasePages t={t} fr={fr} position={position} perPage={perPage} total={results.length}
            pageCount={pageCount} offset={offset} shown={visible.length}
            onPage={n => {setPage(n);setSelected('')}} onSize={n => {setPerPage(n);setPage(0);setSelected('')}} />}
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
