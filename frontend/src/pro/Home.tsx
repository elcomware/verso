import { patterns,patternDesign } from './PatternDesigns'
import { usePolicy } from '../Policy'
import { features } from '../features/release'
import { useState, useEffect, useRef } from 'react'
import { copyDoc, customSizes, lockedCount, photoLocked, withStockPhoto } from './personalTemplate'
import {
  ArrowRight,
  Building2,
  ChevronDown,
  SwatchBook,
  ArrowUpRight,
  Bookmark,
  Check,
  Globe2,
  FilePenLine,
  ClipboardPaste,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Ellipsis,
  GalleryHorizontalEnd,
  Hand,
  Image,
  Ratio,
  Languages,
  Maximize2,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Upload,
} from 'lucide-react'
import type { Nav } from './types'
import { Art, gallery, covers, cardPreview } from './Art'
import { Network, Dialog } from './UI'
import { type Summary, type Project, type Platform, type Format, type Locale, formats, formatInfo } from '../model'
import { request, type PreviewLookup } from '../project'
import { studioFetch } from '../platform'
import { Preview } from '../Preview'
import { buildDesign } from './catalog'
import { platforms, createProject } from '../model'
import { EditorialLayouts } from './EditorialLayouts'
import { editorialMatches, reflowEditorial } from './EditorialData'
import { Badge, suggestedFormat, targetOf } from './PlatformPicker'
import { Stock } from './Stock'
import { GalleryBar, ModeLinks, type Modes } from './CreationModes'
import './home.css'

type Props = {
  modes: Modes
  write?: () => void
  defaultLocale?: Locale
  newBlank: () => void
  go: Nav
  projects: Summary[]
  previewOf?: PreviewLookup
  open: (p: Project) => void
  start: (id: string, f?: Format, l?: Locale, platform?: Platform) => void
  importFile: () => void
  workspace: string
  workspaceName: string
  switchWorkspace?: () => void
  addWorkspace?: () => void
  showSamples: boolean
  username: string
  stockSearch: () => void
  notify: (msg: string) => void
}
type QueueItem = {
  id: string
  project: string
  status: string
  auto: boolean
  scheduledAt: string
  channel: string
  target?: { handle: string }
  example?: string
  kind?: string
}
const examples: QueueItem[] = [
  {
    id: 'coast',
    project: 'Coastal Forms',
    status: 'sample',
    auto: true,
    scheduledAt: 'Today, 10:30',
    channel: 'instagram',
    example: 'hero',
    kind: 'Carousel',
  },
  {
    id: 'sound',
    project: 'Sound in focus',
    status: 'sample',
    auto: true,
    scheduledAt: 'Today, 14:00',
    channel: 'linkedin',
    example: 'audio',
    kind: 'Image',
  },
  {
    id: 'film',
    project: 'Resort film',
    status: 'sample',
    auto: false,
    scheduledAt: 'Tomorrow, 09:00',
    channel: 'tiktok',
    example: 'veil',
    kind: 'Video',
  },
]
const sampleCards = [
  ['coast', 'Coastal Forms', 'Carousel', 5],
  ['sound', 'Sound in focus', 'Post', 1],
  ['field', 'Field Notes', 'Post', 1],
  ['neroli', 'Botanical care', 'Video', 3],
  ['forma', 'The sling chair', 'Post', 1],
] as const
const relative = (time: string) => {
  const seconds = Math.max(0, (Date.now() - Date.parse(time)) / 1000)
  return seconds < 60
    ? 'Just now'
    : seconds < 3600
      ? Math.floor(seconds / 60) + ' min ago'
      : seconds < 86400
        ? Math.floor(seconds / 3600) + ' h ago'
        : new Date(time).toLocaleDateString('en-GB', { month: 'short', day: 'numeric' })
}
// Card previews never stand in for editable documents. Only the selected
// personal template needs its entire project in memory for live reflow.
type Cover = Pick<Project, 'locale' | 'format' | 'pages'> & {
  count: number
  kind: string
  duration: number
}
function useRecent(inputs: Summary[], selected?: string, featured = false, previewOf?: PreviewLookup, workspace = '') {
  const [docs, set] = useState<Record<string, Cover>>({})
  const [active, select] = useState<Project>()
  const key = inputs.map((a) => a.id + ':' + a.revision + ':' + a.updated).join(';')
  const covers = useRef({ key, docs })
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    if (covers.current.key !== key) {
      covers.current = { key, docs: {} }
      set({})
    }
    select(undefined)
    // Limit peak JSON/bridge allocations even for eight 16 MB templates.
    const pending = inputs.filter((s) => !covers.current.docs[s.id] || s.id === selected)
    pending.sort((a, b) => Number(b.id === selected) - Number(a.id === selected))
    async function read() {
      while (!signal.aborted && pending.length) {
        const row = pending.shift()!
        try {
          const saved = row.id === selected ? undefined : previewOf?.(row, workspace)
          const p = saved ?? await request<Project>('/' + encodeURIComponent(row.id), { signal })
          if (signal.aborted || p.id !== row.id) continue
          const cover = {
            locale: p.locale, format: p.format,
            pages: p.pages.slice(0, featured && p.id === inputs[0].id ? 3 : 1),
            count: p.pages.length, kind: fmt(p),
            duration: p.pages.reduce((n, page) => n + page.duration, 0),
          }
          covers.current.docs = { ...covers.current.docs, [p.id]: cover }
          set(covers.current.docs)
          if (p.id === selected) select(p)
        } catch {
          // A missing thumbnail must not block the rest of the grid.
        }
      }
    }
    void read()
    void read()
    return () => controller.abort()
  }, [key, selected, featured, previewOf, workspace])
  return { docs, active: active?.id === selected ? active : undefined }
}
function Picture({ job }: { job: QueueItem }) {
  const [src, set] = useState('')
  useEffect(() => {
    if (job.example) return
    let live = true
    void studioFetch('/api/deliveries/' + encodeURIComponent(job.id) + '/media')
      .then((r) => r.json())
      .then((data) => {
        if (live && /^data:image\/(jpeg|png);base64,/.test(data.image)) set(data.image)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [job.id])
  return (
    <div className="sh-thumb">
      {job.example || src ? <img alt="" src={job.example ? cardPreview(job.example) : src} /> : <Image />}
      <Network id={job.channel} member={!!job.target} />
    </div>
  )
}
function useSaved(workspace: string, notify: Props['notify']) {
  const key = 'studio:starred-templates:' + workspace
  const [saved, S] = useState<string[]>(() => {
    try {
      const data = JSON.parse(localStorage.getItem(key) || '[]')
      return Array.isArray(data) ? data : []
    } catch {
      return []
    }
  })
  const toggle = (id: string) => {
    const next = saved.includes(id) ? saved.filter((s) => s !== id) : [...saved, id]
    try {
      localStorage.setItem(key, JSON.stringify(next))
      S(next)
    } catch {
      notify('Storage is full. Could not save this bookmark.')
    }
  }
  return { saved, toggle }
}
const film = (p?: Project) => !!p?.videoProject || !!p?.pages.some((g) => ['film', 'running'].includes(g.edition || ''))
function fmt(p: Project) {
  return film(p) ? 'Video' : p.pages.length > 1 ? 'Carousel' : 'Post'
}
export function Home({
  go,
  projects = [],
  previewOf,
  open,
  start,
  importFile,
  workspace,
  workspaceName,
  switchWorkspace,
  addWorkspace,
  username,
  notify,
  stockSearch,
  write,
  modes,
  showSamples,
}: Props) {
  const { fr } = usePolicy()
  const [queue, Q] = useState<QueueItem[] | null>(null)
  const [offline, O] = useState(false)
  const [action, A] = useState('')
  const { saved, toggle } = useSaved(workspace, notify)
  const { docs } = useRecent(projects.slice(0, 5), undefined, true, previewOf, workspace)
  const recent = projects[0],
    current = recent && docs[recent.id]
  const sample = !recent
  const date = new Date()
  const opening = useRef<AbortController | null>(null)
  useEffect(() => () => opening.current?.abort(), [workspace])
  function launch(id = 'coast', duplicate = false) {
    opening.current?.abort()
    if (!projects.some((s) => s.id === id)) {
      if (duplicate) notify('Unable to duplicate design.')
      else start(id)
      return
    }
    const controller = new AbortController()
    opening.current = controller
    const { signal } = controller
    void request<Project>('/' + encodeURIComponent(id), { signal })
      .then((project) => {
        if (!signal.aborted) open(duplicate ? copyDoc(project) : project)
      })
      .catch(() => {
        if (!signal.aborted) notify(duplicate ? 'Unable to duplicate design.' : 'Cannot open this design.')
      })
  }
  useEffect(() => {
    let live = true
    if (!features.planner) return
    const read = async () => {
      try {
        const r = await studioFetch('/api/deliveries', { cache: 'no-store' })
        if (!r.ok) throw Error()
        const jobs: QueueItem[] = await r.json()
        if (live) {
          Q(
            jobs
              .filter((j) => ['queued', 'manual', 'sending'].includes(j.status))
              .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))
              .slice(0, 3),
          )
          O(false)
        }
      } catch {
        if (live) O(true)
      }
    }
    void read()
    const interval = setInterval(read, 30000)
    return () => {
      live = false
      clearInterval(interval)
    }
  }, [])
  const items = queue?.length ? queue : showSamples ? examples.filter((job) => features.video || job.kind !== 'Video') : []
  const deck = sample
    ? [1, 2, 0]
    : current
      ? current.pages.length > 2
        ? [1, 2, 0]
        : current.pages.length > 1
          ? [1, 0]
          : [0]
      : []
  const cards = [
    ...projects.slice(0, 5).map((s) => ({
      id: s.id,
      name: s.name,
      kind: docs[s.id]?.kind || 'Project',
      info: relative(s.updated),
      count: docs[s.id]?.count || 0,
      doc: docs[s.id],
      demo: false,
    })),
    ...(showSamples ? sampleCards : [])
      .filter(([, name, kind]) => (features.video || kind !== 'Video') && !projects.some((s) => s.name === name))
      .map(([id, name, kind, count]) => ({
        id,
        name,
        kind,
        info: 'Example',
        count,
        doc: undefined,
        demo: true,
      })),
  ].slice(0, 5)
  const selected = cards.find((c) => c.id === action)
  return (
    <div className="sh-home">
      <div className="sx sh-top">
        <div>
          <div className="slabel">
            {date.toLocaleDateString(fr?'fr-FR':'en-GB', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </div>
          <h1>
            {fr?(date.getHours() < 18?'Bonjour':'Bonsoir'):'Good '+(date.getHours() < 12 ? 'morning' : date.getHours() < 18 ? 'afternoon' : 'evening')}
            {username ? ', ' + username.split(' ')[0] : ''}
          </h1>
        </div>
        <span className="spacer" />
        {write && <button className="sb sv-write" title={fr?'Rédiger':'Write'} type="button" onClick={write}>
          <FilePenLine/> {fr?'Rédiger':'Write'}
        </button>}
        <button className="sb" title={fr?'Importer':'Import'} onClick={importFile}>
          <Upload />
          {fr?'Importer':'Import'}
        </button>
        <button className="sb dark" onClick={() => go('create')}>
          <Plus />
          {fr?'Nouveau design':'New design'}
        </button>
      </div>
      {switchWorkspace && (
        <div className="ws-client-bar">
          <button className="ws-current-client" type="button" onClick={switchWorkspace} title={workspaceName}>
            <Building2 />
            <span>
              <small>{fr ? 'Organisations et clients' : 'Organisations & clients'}</small>
              <strong>{workspaceName}</strong>
            </span>
            <ChevronDown />
          </button>
          {addWorkspace && <button type="button" onClick={addWorkspace}>
            <Plus /> {fr ? 'Ajouter un client' : 'Add client'}
          </button>}
          <button type="button" onClick={() => go('brand')}>
            <SwatchBook /> {fr ? 'Kit de marque' : 'Brand kit'}
          </button>
        </div>
      )}
      <ModeLinks modes={modes} go={go} fr={fr} stock={()=>stockSearch()} />
      <div className="sh-pair" style={features.planner ? undefined : { gridTemplateColumns: '1fr' }}>
        {sample && !showSamples ? (
          <div className="sh-hero sh-start">
            <h2>Start your first design</h2>
            <p>Choose a template or open an image from your device.</p>
            <div className="sx">
              <button className="sb dark" onClick={() => go('templates')}>
                Browse templates
              </button>
              <button className="sb" onClick={importFile}>
                Import a file
              </button>
            </div>
          </div>
        ) : (
          <div className="sh-hero">
            <div className="sh-blurb">
              <div className="slabel">{sample ? 'Featured example' : 'Continue editing'}</div>
              <h2 title={recent?.name}>{recent?.name || 'Coastal Forms'}</h2>
              <span>
                {sample ? 'Maison Ora  /  Resort 2027' : current?.pages[0]?.brand?.name || workspaceName}
              </span>
              <div className="sx sh-info">
                <GalleryHorizontalEnd />
                {current?.count || (sample ? 5 : '…')}{' '}
                {current?.count === 1 ? 'page' : 'pages'} <i />
                {current
                  ? formatInfo(current.format)[2] + ' ' + current.kind.toLowerCase()
                  : sample
                    ? 'Instagram carousel'
                    : 'Design'}
              </div>
              <small>{sample ? 'Editable starter' : 'Edited ' + relative(recent.updated)}</small>
              <div className="sx sh-action">
                <button className="sb dark" onClick={() => launch(recent?.id)}>
                  {sample ? 'Use template' : 'Open design'} <ArrowUpRight />
                </button>
                <button
                  className="iconbtn"
                  title="Design options"
                  onClick={() => A(recent?.id || 'coast')}
                >
                  <Ellipsis />
                </button>
              </div>
            </div>
            <button
              className="sh-fan"
              aria-label="Open featured design"
              onClick={() => launch(recent?.id)}
            >
              {deck.map((n) => (
                <div key={n} className={'fan-' + n + (deck.length === 1 ? ' solo' : '')}>
                  {current ? (
                    <Preview
                      p={current.pages[n]}
                      lang={current.locale}
                      format={current.format}
                      scale={0.5}
                    />
                  ) : (
                    <Art id={covers[n]} />
                  )}
                </div>
              ))}
            </button>
          </div>
        )}
        {features.planner && <div className="sh-next">
          <div className="sx">
            <h2>Up next</h2>
            {showSamples && !queue?.length && (
              <small>{offline ? 'Offline · Examples' : 'Examples'}</small>
            )}
            <span className="spacer" />
            <button className="sh-link" onClick={() => go('planner')}>
              Planner <ArrowRight />
            </button>
          </div>
          {!items.length && (
            <p className="sh-empty">
              {offline ? 'The publishing queue could not load.' : 'No posts scheduled.'}
            </p>
          )}
          {items.map((job) => (
            <button key={job.id} className="sh-job" onClick={() => go('planner')}>
              <Picture job={job} />
              <span>
                <b>{projects.find((p) => p.id === job.project)?.name || job.project}</b>
                <small>
                  {job.example
                    ? job.scheduledAt
                    : new Date(job.scheduledAt).toLocaleString('en-GB', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                  &nbsp;·&nbsp; {job.kind || (job.auto ? 'Auto-publish' : 'Reminder')}
                </small>
              </span>
              {job.auto ? <Clock /> : <Hand />}
            </button>
          ))}
        </div>}
      </div>
      <div className="sx sh-recent" hidden={!cards.length}>
        <h2>{sample ? 'Example designs' : 'Recent designs'}</h2>
        <span className="spacer" />
        <button className="sh-link" onClick={() => go('projects')}>
          All projects <ArrowRight />
        </button>
      </div>
      <div className="sh-cards">
        {cards.map((c) => (
          <div className="sh-card" key={c.id}>
            <button className="sh-open" onClick={() => launch(c.id)}>
              <div className="sh-cover">
                {c.demo ? (
                  <Art id={c.id} />
                ) : c.doc ? (
                  <Preview p={c.doc.pages[0]} format={c.doc.format} lang={c.doc.locale} scale={0.5} />
                ) : (
                  <Image />
                )}
                {c.count > 1 && (
                  <span>
                    {c.kind === 'Video' ? (
                      <>
                        <Play />{' '}
                        {c.doc ? c.doc.duration + ' s' : '0:15'}
                      </>
                    ) : (
                      <>
                        <Copy /> {c.count}
                      </>
                    )}
                  </span>
                )}
              </div>
              <b>{c.name}</b>
              <small>
                {c.kind} · {c.info}
              </small>
            </button>
            <button title={'Options for ' + c.name} className="iconbtn" onClick={() => A(c.id)}>
              <Ellipsis />
            </button>
          </div>
        ))}
      </div>
      {selected && (
        <Dialog title={selected.name} close={() => A('')}>
          <div className="sh-choices">
            <button
              className="sb dark"
              onClick={() => {
                A('')
                launch(selected.id)
              }}
            >
              {selected.demo ? 'Use template' : 'Open design'}
            </button>
            <button
              className="sb"
              onClick={() => {
                toggle(selected.id)
                A('')
              }}
            >
              <Bookmark />
              {saved.includes(selected.id) ? 'Remove from saved' : 'Save as template'}
            </button>
            {selected.doc && (
              <button
                className="sb"
                onClick={() => {
                  A('')
                  launch(selected.id, true)
                }}
              >
                <Copy />
                Duplicate design
              </button>
            )}
          </div>
        </Dialog>
      )}
    </div>
  )
}

type Card = { id: string; name: string; category: string; count: number; kind: string; custom?: boolean }
const library: Card[] = gallery.filter(([, , category]) => features.video || category !== 'Video').map(([id, name, category, count]) => ({
  id,
  name,
  category,
  count,
  kind: ['film', 'running'].includes(id) ? 'Video' : count > 1 ? 'Carousel' : 'Image',
}))
const patterned:Card[]=patterns.map(({id,name})=>({id,name,category:'Patterns',count:1,kind:'Image'}))
library.splice(1,0,patterned[0])
library.splice(4,0,patterned[1])
library.push(...patterned.slice(2))
const available = [...new Set(library.map((c) => c.category))]
const tabs = ['All templates', 'My templates', 'Brand templates', 'Editorial', 'Patterns']
export function Templates({ projects = [], open, start, workspace, notify, defaultLocale = 'en', carouselOnly, builder }: Props & {carouselOnly?:boolean; builder?:()=>void}) {
  const [tab, select] = useState(0),
    [term, search] = useState(''),
    [genre, filter] = useState('All formats'),
    [category, choose] = useState('')
  const [selected, show] = useState('coast'),
    [page, turn] = useState(0),
    [number, browse] = useState(0)
  const [platform, destination] = useState<Platform>('Instagram')
  const [format, resize] = useState<Format>('portrait'),
    [locale, language] = useState<Locale>(defaultLocale)
  const [modal, D] = useState(''),
    [only, star] = useState(false),
    [unlocked, unlock] = useState(false),
    [dynamic, set] = useState<Project>()
  const { saved, toggle } = useSaved(workspace, notify)
  const master = projects.map((s) => ({
    id: s.id,
    name: s.name,
    category: 'My designs',
    count: 0,
    kind: 'Design',
    custom: true,
  }))
  const includesBrand = (card: Card) => ['coast', 'film', 'forma', 'sound', 'neroli'].includes(card.id)
  const editorialOnly = tab === 3 && !only
  const source = editorialOnly ? [] : only
    ? [...library, ...master].filter((c) => saved.includes(c.id))
    : tab === 4 ? patterned : tab === 1
      ? master
      : tab === 2
        ? library.filter(includesBrand)
        : library
  const all = source.filter(
    (c) =>
      (!carouselOnly || c.kind === 'Carousel') &&
      (genre === 'All formats' || c.kind === genre) &&
      (!category || c.category === category) &&
      (
        c.name +
        ' ' +
        c.category +
        ' ' +
        c.kind +
        ' ' +
        c.id +
        ' ' +
        (gallery.find((n) => n[0] === c.id)?.[4] || (c.category==='Patterns'?'editable graphic backgrounds no photo illustration pattern motif':'') )
      )
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  )
  const total = Math.max(1, Math.ceil(all.length / 8)),
    index = Math.min(number, total - 1),
    shown = all.slice(index * 8, index * 8 + 8)
  const current = shown.find((c) => c.id === selected) || shown[0]
  const rights = usePolicy()
  const brief = current?.category === 'Patterns' && patterns.find(b => b.id === current.id)
  const blocked = brief && !rights.enabled('background.' + brief.style)
    ? (rights.fr ? 'Fond réservé · ' : 'Background · ') + rights.unlock('background.' + brief.style)
    : undefined
  const { docs, active: sourceDoc } = useRecent(
    shown.flatMap((c) => (c.custom ? projects.filter((p) => p.id === c.id) : [])),
    current?.custom ? current.id : undefined,
  )
  const doc = sourceDoc?.format === format ? sourceDoc :
    dynamic?.format === format && (!current?.custom || dynamic.id === current.id) ? dynamic : undefined
  const active = doc?.pages[Math.min(page, doc.pages.length - 1)]
  const locks = current?.custom && doc ? lockedCount(doc) : 0
  const release = locks > 0 && unlocked
  const protectedPhoto = current?.custom && active && !release && photoLocked(active)
  const lockOption = locks > 0 && (
    <label className="sh-copy-lock" lang={locale}>
      <input type="checkbox" checked={release} onChange={(e) => unlock(e.target.checked)} />
      <span>
        {locale === 'fr'
          ? 'Déverrouiller ' + locks + (locks === 1 ? ' calque' : ' calques') + ' dans ma copie'
          : 'Unlock ' + locks + (locks === 1 ? ' layer' : ' layers') + ' in my copy'}
      </span>
    </label>
  )
  const count = current?.custom ? doc?.pages.length || 0 : current?.count || 0
  const clear = () => {
    filter('All formats')
    choose('')
    browse(0)
    search('')
    show('')
  }
  useEffect(() => {
    turn(0)
    unlock(false)
    set(undefined)
    destination(current?.kind === 'Video' ? 'TikTok' : 'Instagram')
    resize(current?.kind === 'Video' ? 'story' : 'portrait')
  }, [current?.id])
  useEffect(() => {
    if (current?.custom && sourceDoc) {
      destination(targetOf(sourceDoc))
      resize(sourceDoc.format)
      language(sourceDoc.locale)
    }
  }, [current?.id, sourceDoc])
  useEffect(() => {
    if (!current) return
    let live = true
    const preview = current.custom
      ? sourceDoc && sourceDoc.format !== format && import('../editions').then(({reflow}) => ({
          ...sourceDoc, format, pages: sourceDoc.pages.map(page => reflowEditorial(page, sourceDoc.format, format) ?? reflow(page, sourceDoc.format, format)),
        }))
      : buildDesign(current.id, format, locale)
    if (!preview) return
    void preview
      .then((p) => {
        if (live) set(p)
      })
      .catch(() => {
        if (live) notify('This template could not load. Try a different one.')
      })
    return () => {
      live = false
    }
  }, [current?.id, sourceDoc, format, locale])
  const use = () => {
    if (!current || blocked) return
    if (!current.custom) {
      start(current.id, format, locale, platform)
      return
    }
    if (doc)
      try {
        open({ ...copyDoc(doc, release), format, locale, platform })
      } catch {
        notify('Unable to duplicate this design.')
      }
  }
  const [w, h] = formatInfo(format)
  const includeEditorial = !carouselOnly && !only && (tab === 0 || editorialOnly) && !category &&
    (genre === 'All formats' || genre === 'Image') && editorialMatches(term).length > 0
  const createEditorial = (pages: Project['pages']) =>
    open({
      ...createProject(),
      pages,
      name: pages[0][locale].title.replaceAll('\n', ' ').slice(0, 78),
      platform: editorialOnly ? platform : 'Instagram',
      format: editorialOnly ? format : 'portrait',
      locale,
    })
  const targetPicker = (
    <div className="sh-target">
    <label className="sx">
      <Badge name={platform} />
      <select aria-label="Template platform" value={platform} onChange={e => {
        const next = e.target.value as Platform
        destination(next)
        resize(suggestedFormat(next, format))
      }}>
        {platforms.map(name => <option key={name}>{name}</option>)}
      </select>
    </label>
    <label className="sx">
      <Ratio />
      <select
        aria-label="Choose size"
        value={format}
        onChange={(e) => resize(e.target.value as Format)}
      >
        {sourceDoc && customSizes(sourceDoc).map((key) => (
          <option key={key} value={key}>
            {formatInfo(key).slice(0, 2).join(' × ')}
          </option>
        ))}
        {Object.entries(formats).map(([key, v]) => (
          <option key={key} value={key}>
            {v[2]}
          </option>
        ))}
      </select>
    </label>
    </div>
  )
  const replacePhoto = (url: string, credit: string) => {
    if (blocked || !doc || !active || protectedPhoto) return
    try {
      const copy = copyDoc(doc, release)
      copy.pages = copy.pages.map((p) => p.id === active.id ? withStockPhoto(p, url, credit) : p)
      open({ ...copy, platform, format, locale })
    } catch {
      notify('Unable to duplicate this design.')
    }
  }
  const proof = () =>
    active ? (
      <Preview p={active} lang={locale} format={format} scale={modal === 'Preview' ? 1 : 0.58} />
    ) : current && !current.custom && current.category!=='Patterns' ? (
      <Art id={current.id} />
    ) : (
      <Image />
    )
  const icon = (c: Card) => (
    <button
      className="iconbtn"
      aria-label={(saved.includes(c.id) ? 'Unsave ' : 'Save ') + c.name}
      aria-pressed={saved.includes(c.id)}
      onClick={() => toggle(c.id)}
    >
      <Bookmark fill={saved.includes(c.id) ? 'currentColor' : 'none'} />
    </button>
  )
  return (
    <div className="sh-templates">
      <GalleryBar title={carouselOnly?(rights.fr?'Modèles de carrousel':'Carousel templates'):(rights.fr?'Bibliothèque de modèles':'Template library')}>
        {builder && <button type="button" className="sb sv-build" onClick={builder}>
          <ClipboardPaste size={17}/> {rights.fr?'À partir du texte':'Build from text'}
        </button>}
      </GalleryBar>
      <div className={current ? "sh-body" : "sh-body sh-full"}>
        <div className="sh-results">
          <div className="sx sh-find" data-compact={carouselOnly}>
            <label className="sx">
              <Search />
              <input
                type="search"
                aria-label="Search templates"
                placeholder="Style, industry or occasion"
                value={term}
                onChange={(e) => {
                  search(e.target.value)
                  browse(0)
                }}
              />
            </label>
              {!carouselOnly && <select aria-label="Template collection" value={tab}
                onChange={e => { clear(); star(false); select(+e.target.value) }}>
                {tabs.map((name,n) => <option key={name} value={n}>{name}</option>)}
              </select>}
            {!carouselOnly && (editorialOnly ? (
              <select aria-label="Layout language" value={locale} onChange={e=>language(e.target.value as Locale)}>
                <option value="en">English</option><option value="fr">Français</option>
              </select>
            ) : <select
              aria-label="Filter by format"
              value={genre}
              onChange={(e) => {
                filter(e.target.value)
                browse(0)
              }}
            >
              {[
                'All formats',
                ...(tab === 1 && !only
                  ? ['Design']
                  : ['Image', 'Carousel', ...(features.video ? ['Video'] : []), ...(only ? ['Design'] : [])]),
              ].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>)}
            <button className="sb sh-bookmarks" title="Saved templates" aria-label="Saved" aria-pressed={only}
              onClick={() => { clear(); star(!only) }}>
              <Bookmark fill={only ? 'currentColor' : 'none'} />
            </button>
            {editorialOnly ? <button className="sb" aria-label="Show all collections" title="Show all collections"
              onClick={() => {clear(); select(0)}}><ChevronLeft/>All</button> :
            <button className="sb" aria-label="Filters" onClick={() => D('Filters')}>
              <SlidersHorizontal />
              Filters{category ? ' · 1' : ''}
            </button>}
          </div>
          {editorialOnly && <div className="editorial-target">{targetPicker}</div>}
          <div className="sh-grid">
            {shown.map((c) => (
              <div key={c.id} className="sh-tile">
                <button
                  className="sh-open"
                  aria-pressed={current?.id === c.id}
                  onClick={() => {
                    show(c.id)
                    if (innerWidth <= 1100) D('Preview')
                  }}
                >
                  <div className="sh-cover">
                    {c.category === 'Patterns' ? (
                      <Preview p={patternDesign(patterns.find(v=>v.id===c.id)!, 'portrait',locale).pages[0]} format="portrait" lang={locale} scale={0.24} />
                    ) : c.custom ? (
                      docs[c.id] ? (
                        <Preview
                          p={docs[c.id].pages[0]}
                          lang={docs[c.id].locale}
                          format={docs[c.id].format}
                        />
                      ) : (
                        <Image />
                      )
                    ) : (
                      <Art id={c.id} />
                    )}
                    {current?.id === c.id && (
                      <span>
                        <Check />
                      </span>
                    )}
                  </div>
                  <b>{c.name}</b>
                  <small>
                    {c.custom
                      ? 'Editable copy'
                      : c.kind === 'Video'
                        ? 'Video  ·  15 sec'
                        : (c.id === 'coast' ? 'Carousel' : c.category) +
                          '  ·  ' +
                          c.count +
                          (c.count === 1 ? ' page' : ' pages')}
                  </small>
                </button>
                {icon(c)}
              </div>
            ))}
          </div>
          {!shown.length && includeEditorial ? null : !shown.length ? (
            <div className="sh-empty">
              <h2>
                {only && !saved.length
                  ? 'No saved templates yet'
                  : tab === 1 && !projects.length
                    ? 'Your designs appear here'
                    : 'No matching templates'}
              </h2>
              <p>
                {only && !saved.length
                  ? 'Use the bookmark beside a template to save it here.'
                  : tab === 1 && !projects.length
                    ? 'Save a project to reuse it as a starting point.'
                    : 'Try a different format, industry or search.'}
              </p>
              <button
                className="sb"
                onClick={() => {
                  clear()
                  select(0)
                  star(false)
                }}
              >
                Explore templates
              </button>
            </div>
          ) : (
            <div className="sx sh-pagination">
              <small>
                {index * 8 + 1}–{index * 8 + shown.length} of {all.length} templates
              </small>
              <span className="spacer" />
              <button
                aria-label="Previous results"
                className="iconbtn"
                disabled={!index}
                onClick={() => browse(index - 1)}
              >
                <ChevronLeft />
              </button>
              {Array.from({ length: total }, (_, n) =>
                Math.abs(n - index) <= 2 || n === total - 1 || n === 0 ? (
                  <button
                    aria-label={'Results page ' + (n + 1)}
                    key={n}
                    aria-pressed={n === index}
                    onClick={() => browse(n)}
                  >
                    {n + 1}
                  </button>
                ) : n === 1 || n === total - 2 ? (
                  <span key={n}>…</span>
                ) : null,
              )}
              <button
                aria-label="Next results"
                className="iconbtn"
                disabled={index >= total - 1}
                onClick={() => browse(index + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          )}
          {includeEditorial && index === 0 && (
            <EditorialLayouts
              term={term}
              format={editorialOnly ? format : 'portrait'}
              locale={locale}
              apply={(page) => createEditorial([page])}
              createSeries={createEditorial}
            />
          )}
        </div>
        {current && (
          <div className="sh-details">
            <div className="sx">
              <h2>{current.name}</h2>
              <span className="spacer" />
              <button aria-label="Expand preview" className="iconbtn" onClick={() => D('Preview')}>
                <Maximize2 />
              </button>
            </div>
            <small>
              {current.category} &nbsp;·&nbsp;{' '}
              {count ? count + ' editable page' + (count > 1 ? 's' : '') : 'Loading…'}
            </small>
            <button className="sh-sheet" aria-label="View full size" onClick={() => D('Preview')}>
              <div style={{ aspectRatio: w / h, width: 'min(100%, calc(var(--proof-height,356px) * ' + w / h + '))' }}>
                {proof()}
              </div>
            </button>
            <div className="sh-pages">
              {Array.from({ length: count }, (_, n) => (
                <button
                  key={n}
                  aria-label={'Preview page ' + (n + 1)}
                  aria-pressed={page === n}
                  onClick={() => turn(n)}
                >
                  {doc?.pages[n] ? (
                    <Preview p={doc.pages[n]} format={format} lang={locale} scale={0.13} />
                  ) : current.category==='Patterns' ? null : (
                    <Art id={current.id === 'coast' ? covers[n] : current.id} />
                  )}
                </button>
              ))}
            </div>
            {modal !== 'Preview' && targetPicker}
            <div className="sx sh-locale">
              <label className="sx">
                <Languages />
                <select
                  aria-label="Template language"
                  value={locale}
                  onChange={(e) => language(e.target.value as Locale)}
                >
                  <option value="en">English</option>
                  <option value="fr">Français</option>
                </select>
              </label>
              <small>
                {w} × {h} px
              </small>
            </div>
            {modal !== 'Preview' && lockOption}
            {blocked && <small role="status">{blocked}</small>}
            <button className="sb dark" disabled={!!blocked || (current.custom && !doc)} onClick={use}>
              Use template <ArrowRight />
            </button>
            <button className="sb sh-online" disabled={!!blocked || !doc || protectedPhoto} onClick={() => D('Stock')}>
              <Globe2 />
              {protectedPhoto
                ? locale === 'fr' ? 'Photo verrouillée' : 'Photo locked'
                : 'Find free images for page ' + (page + 1)}
            </button>
          </div>
        )}
      </div>
      {modal === 'Stock' && <Stock close={() => D('')} onPick={replacePhoto} />}
      {modal === 'Filters' && (
        <Dialog title="Filters" close={() => D('')}>
          <div className="sh-choices">
            <label>Industry or subject</label>
            <select
              aria-label="Industry or subject"
              value={category}
              onChange={(e) => {
                choose(e.target.value)
                browse(0)
              }}
            >
              <option value="">All subjects</option>
              {(carouselOnly ? [...new Set(library.filter(c=>c.kind==='Carousel').map(c=>c.category))] : [...available, ...(master.length ? ['My designs'] : [])]).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            <button className="sb dark" onClick={() => D('')}>
              Show {all.length} results
            </button>
            <button
              className="sb"
              onClick={() => {
                clear()
                D('')
              }}
            >
              Reset filters
            </button>
          </div>
        </Dialog>
      )}
      {modal === 'Preview' && current && (
        <Dialog title={current.name} close={() => D('')} width={740}>
          <div className={current.custom ? 'sh-expanded sh-personal' : 'sh-expanded'}>{proof()}</div>
          {targetPicker}
          {lockOption}
          <div className="sx">
            <button
              aria-label="Previous page"
              className="iconbtn"
              onClick={() => turn(page - 1)}
              disabled={!page}
            >
              <ChevronLeft />
            </button>
            {page + 1} / {count}
            <button
              aria-label="Next page"
              className="iconbtn"
              onClick={() => turn(page + 1)}
              disabled={page >= count - 1}
            >
              <ChevronRight />
            </button>
            <span className="spacer" />
            {blocked && <small role="status">{blocked}</small>}
            <button className="sb dark" onClick={use} disabled={!!blocked || (current.custom && !doc)}>
              Use template
            </button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
