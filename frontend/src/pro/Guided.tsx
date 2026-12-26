import { pageLimit, plans, type Plan } from '../plans'
import { pickedCredit } from './mediaStore'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDown,
  ArrowUp,
  Bookmark,
  BriefcaseBusiness,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Columns2,
  Download,
  Ellipsis,
  FileImage,
  FolderOpen,
  GalleryHorizontalEnd,
  GitBranch,
  GripVertical,
  ImagePlus,
  Layers3,
  Lightbulb,
  ListOrdered,
  Maximize2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  SwatchBook,
  Trash2,
  Upload,
} from 'lucide-react'
import { Badge, suggestedFormat } from './PlatformPicker'
import { Dialog } from './UI'
import { photos } from '../editions'
import { fonts } from '../render'
import { neutral, type Brand, validBrand } from '../brand'
import { formats, platforms, type Platform, type Format, type Project } from '../model'
import { deliver } from '../export'
import { Preview } from '../Preview'
import {
  materialize,
  editorial,
  lines,
  shot,
  packs,
  presets,
  sampleBrand,
  procedureNames,
  canUse,
  type Procedure,
  type Collection,
  type Entry,
} from './guidedProjects'
import './guided.css'

type Mode = 'quick' | 'info' | 'packs'
type Props = {
  newBlank: () => void
  mode: Mode
  onMode: (mode: Mode) => void
  open: (p: Project) => void
  currentPlan: Plan
  plan: () => void
  media: (fn: (url: string) => void) => void
  templates: () => void
  workspace?: string
  brand?: Brand | null
}
const names = { quick: 'Quick create', info: 'Infographics', packs: 'Industry packs' }
const options = { Steps: ListOrdered, Workflow: GitBranch, Data: ChartColumn, Compare: Columns2 }
type Channel = Platform
type Doc = 'Post' | Procedure
type Draft = {
  title: string
  rows: Entry[]
  collection: string
  custom: string
  credit?: string
  style: 'sample' | 'mine' | 'neutral'
  format: Format
  channels?: Channel[]
}
const catalog = [editorial, ...packs]
function example(k: Doc, collection: Collection = editorial): Draft {
  const post = k === 'Post',
    step = k === 'Steps'
  return {
    title: post ? collection.title : step ? collection.guide : procedureNames[k],
    rows: post
      ? collection.copy.map((label) => ({ label, detail: '' }))
      : step
        ? collection.steps
        : presets[k],
    collection: collection.name,
    custom: '',
    style: 'sample',
    format: 'portrait',
  }
}
function safeRead<T>(key: string | undefined, fallback: T, check: (v: T) => boolean) {
  try {
    if (key) {
      const v = JSON.parse(localStorage.getItem(key) ?? 'null')
      if (v && check(v)) return v as T
    }
  } catch {}
  return fallback
}
function validDraft(k: Doc, v: Draft) {
  return (
    typeof v.title === 'string' &&
    v.title.length <= 106 &&
    catalog.some((p) => p.name === v.collection) &&
    ['mine', 'sample', 'neutral'].includes(v.style) &&
    Object.hasOwn(formats, v.format) &&
    (v.channels === undefined || (Array.isArray(v.channels) && v.channels.length > 0 &&
      new Set(v.channels).size === v.channels.length && v.channels.every(n => platforms.includes(n)))) &&
    (v.credit === undefined || typeof v.credit === 'string') &&
    typeof v.custom === 'string' &&
    (!v.custom || v.custom.startsWith('data:image/jpeg;base64,')) &&
    Array.isArray(v.rows) &&
    v.rows.length >= 1 &&
    v.rows.length <= limit(k) &&
    (!fixed(k) || v.rows.length === limit(k)) &&
    v.rows.every(
      (r) =>
        typeof r.label === 'string' &&
        typeof r.detail === 'string' &&
        r.label.length <= 160 &&
        r.detail.length <= 220,
    )
  )
}
const limit = (k: Doc) => (k === 'Post' ? 19 : k === 'Workflow' ? 3 : k === 'Compare' ? 2 : 8)
const fixed = (k: Doc) => k === 'Workflow' || k === 'Compare'
const count = (n: number, unit: string) => n + ' ' + unit + (n === 1 ? '' : 's')
const gap = <span className="spacer" />
const tools = (
  <>
    <Plus /> Blank design
  </>
)
function Picker({
  label,
  value,
  values,
  pick,
  icon,
}: {
  label: string
  value: string
  values: string[]
  pick: (s: string) => void
  icon?: ReactNode
}) {
  return (
    <label className="g-select">
      {icon}
      <select aria-label={label} value={value} onChange={(e) => pick(e.target.value)}>
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
      <ChevronDown />
    </label>
  )
}
function PackArt({ pack }: { pack: Collection }) {
  const words = pack.title.split(' '),
    last = words.pop()
  return (
    <div className="g-pack-art" style={{ background: pack.color + '20' }}>
      <div
        style={{ backgroundImage: 'linear-gradient(transparent,#16120491),url(' + shot(pack, 0) + ')' }}
      >
        <span>{pack.brand}</span>
        <strong>
          {words.join(' ')}
          <br />
          <i>{last}</i>
        </strong>
      </div>
      <div style={{ background: pack.color }}>
        <span>{pack.brand}</span>
        <img src={shot(pack, 1)} alt="" />
        <strong>{pack.copy[0]}</strong>
      </div>
      <div style={{ color: pack.color }}>
        <span>{pack.brand}</span>
        <strong>{pack.guide}</strong>
        <span>{pack.topic}</span>
      </div>
    </div>
  )
}
function Collections({
  saved,
  toggle,
  open,
  currentPlan,
  plan,
  onlySaved,
}: {
  saved: string[]
  toggle: (pack: Collection) => void
  open: (p: Collection, m: 'info' | 'quick') => void
  currentPlan: Plan
  plan: () => void
  onlySaved: boolean
}) {
  const [term, query] = useState(''),
    [tier, choose] = useState('All plans'),
    [sector, industry] = useState('All industries'),
    [sort, order] = useState(false),
    [page, change] = useState(0)
  const [item, chooseItem] = useState<Collection | null>(null)
  const choices = packs.filter(
    (p) =>
      (!onlySaved || saved.includes(p.name)) &&
      (tier === 'All plans' || tier === p.plan) &&
      (sector === 'All industries' || sector === p.sector) &&
      [p.name, p.topic, p.sector, p.brand].join(' ').toLowerCase().includes(term.toLowerCase().trim()),
  )
  if (sort) choices.sort((a, b) => a.name.localeCompare(b.name))
  const n = Math.min(page, Math.max(0, Math.ceil(choices.length / 6) - 1))
  const pageItems = choices.slice(n * 6, (n + 1) * 6)
  return (
    <div className="g-collection">
      <div className="sx g-filters">
        <label className="g-search">
          <Search />
          <input
            aria-label="Search packs"
            type="search"
            placeholder="Search industry, speciality or pack"
            value={term}
            onChange={(e) => {
              query(e.target.value)
              change(0)
            }}
          />
        </label>
        <Picker
          label="Industry"
          icon={<BriefcaseBusiness />}
          value={sector}
          values={['All industries', ...new Set(packs.map((p) => p.sector))]}
          pick={(v) => {
            industry(v)
            change(0)
          }}
        />
        <Picker
          label="Plan"
          icon={<Layers3 />}
          value={tier}
          values={['All plans', ...plans]}
          pick={(v) => {
            choose(v)
            change(0)
          }}
        />
        <button
          className="sb"
          onClick={() => {
            order(!sort)
            change(0)
          }}
        >
          <SlidersHorizontal />
          {sort ? 'A to Z' : 'Featured'}
        </button>
      </div>
      <div className="g-packs">
        {pageItems.map((p) => (
          <button key={p.name} onClick={() => chooseItem(p)} className="g-pack">
            <PackArt pack={p} />
            <span className="sx">
              <b>{p.name}</b>
              <span className={'g-level ' + p.plan}>{p.plan}</span>
              {gap}
              {saved.includes(p.name) ? <Bookmark fill="currentColor" /> : <ArrowUpRight />}
            </span>
            <small>
              {p.sector} · {p.topic} · 2 designs
            </small>
          </button>
        ))}
      </div>
      {choices.length === 0 ? (
        <p>
          {onlySaved
            ? 'No saved packs match. Open a pack to save it.'
            : 'No packs match your search. Try another category.'}
        </p>
      ) : (
        <div className="sx">
          <small>
            {1 + n * 6}–{n * 6 + pageItems.length} of {count(choices.length, 'pack')}
          </small>
          {gap}
          <button
            className="iconbtn"
            disabled={!n}
            aria-label="Previous packs"
            onClick={() => change(n - 1)}
          >
            <ChevronLeft />
          </button>
          {Array.from({ length: Math.ceil(choices.length / 6) }, (_, index) => (
            <button
              key={index}
              className="iconbtn"
              aria-current={index === n ? 'page' : undefined}
              onClick={() => change(index)}
            >
              {index + 1}
            </button>
          ))}
          <button
            className="iconbtn"
            disabled={(n + 1) * 6 >= choices.length}
            aria-label="Next packs"
            onClick={() => change(n + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
      {item && (
        <Dialog title={item.name} close={() => chooseItem(null)}>
          <div className="g-dialog">
            <PackArt pack={item} />
            <div className="sx">
              <span className={'g-level ' + item.plan}>{item.plan}</span>
              {item.topic}
              {gap}
              <button className="sb small" onClick={() => toggle(item)}>
                <Bookmark />
                {saved.includes(item.name) ? 'Unsave' : 'Save'}
              </button>
            </div>
            <div>
              <b>{item.title}</b>
              <small>Carousel · {count(item.copy.length + 1, 'page')}</small>
            </div>
            <div>
              <b>{item.guide}</b>
              <small>Infographic · {count(item.steps.length, 'step')}</small>
            </div>
            {canUse(item, currentPlan) ? (
              <>
                <small>Opening a design replaces the current guided draft of that type.</small>
                <div className="sx">
                  <button className="sb" onClick={() => open(item, 'info')}>
                    Use infographic
                  </button>
                  <button className="sb dark" onClick={() => open(item, 'quick')}>
                    Use carousel <ArrowRight />
                  </button>
                </div>
              </>
            ) : (
              <>
                <p>
                  Included with {item.plan}{item.plan === 'Ultimate' ? '' : ' and higher plans'}.{' '}
                  Preview all collections and use any Free pack.
                </p>
                <button
                  className="sb dark"
                  onClick={() => {
                    chooseItem(null)
                    plan()
                  }}
                >
                  View plan options
                </button>
              </>
            )}
          </div>
        </Dialog>
      )}
    </div>
  )
}

type Modal =
  'paste' | 'drafts' | 'image' | 'export' | 'preview' | 'channels' | 'sample' | 'import' | null
export function Guided(props: Props) {
  return <Workspace key={props.workspace} {...props} />
}
function Workspace({
  newBlank,
  workspace,
  brand,
  mode,
  onMode,
  open,
  media,
  currentPlan,
  plan,
  templates,
}: Props) {
  const info = mode === 'info',
    key = workspace ? 'social-studio-guided-v1-' + workspace : undefined
  const [kind, type] = useState<Procedure>('Steps')
  const doc = info ? kind : 'Post'
  const [drafts, write] = useState(
    () =>
      Object.fromEntries(
        (['Post', 'Steps', 'Workflow', 'Data', 'Compare'] as const).map((k) => [
          k,
          safeRead<Draft>(key && key + k, example(k), (v) => validDraft(k, v)),
        ]),
      ) as Record<Doc, Draft>,
  )
  const [remember, setRemember] = useState<boolean | null>(null)
  const [saved, bookmarks] = useState(() => safeRead<string[]>(key && key + 'saved', [], Array.isArray))
  const [showSaved, toggleSaved] = useState(false)
  const [modal, show] = useState<Modal>(null),
    [paste, setPaste] = useState(''),
    [msg, message] = useState(''),
    [busy, working] = useState(false)
  const [pending, choose] = useState<Channel[]>([])
  const [multi, carousel] = useState(false),
    [page, select] = useState(0),
    [entry, edit] = useState(-1)
  const [fontReady, setFontReady] = useState(false)
  const drag = useRef<number | null>(null)
  const dialogError = (e: unknown) => message(e instanceof Error ? e.message : 'Please try again.')
  const draft = drafts[doc],
    { title, rows, format, custom, style } = draft
  const channels: Channel[] = draft.channels ?? (info ? ['Other'] : ['Instagram', 'LinkedIn'])
  const pack = catalog.find((p) => p.name === draft.collection) ?? editorial
  const kit =
    style === 'mine' && brand && validBrand(brand)
      ? brand
      : style === 'neutral'
        ? neutral
        : sampleBrand(pack)
  const usesDeck = !info || multi
  const design = useMemo(
    () => ({
      title,
      rows,
      format,
      pack,
      kit,
      picture: custom,
      credit: draft.credit,
      kind: info ? kind : undefined,
    }),
    [draft, brand, info, kind, fontReady],
  )
  const project = useMemo(
    () => ({ ...materialize(design, usesDeck), platform: channels[0] }),
    [design, usesDeck, channels[0]],
  )
  const pick = Math.min(page, project.pages.length - 1)
  const size = formats[format]
  const unit = info ? (kind === 'Data' ? 'value' : 'step') : 'line'
  const ready = canUse(pack, currentPlan)
  const issue = !ready
    ? 'This style requires ' + pack.plan + '.'
    : !title.trim()
      ? 'Add a title.'
      : rows.some((r) => !r.label.trim())
        ? 'Complete each ' + unit + '.'
        : info &&
            kind === 'Data' &&
            rows.some(
              (r) => !r.detail.trim() || !Number.isFinite(Number(r.detail)) || Number(r.detail) < 0,
            )
          ? 'Use non-negative numbers for the chart.'
          : ''
  const cover = custom || shot(pack, 0)
  useEffect(() => {
    fonts.then(() => setFontReady(true)).catch(() => {})
  }, [])
  useEffect(() => {
    if (!key) return
    try {
      localStorage.setItem(key + doc, JSON.stringify(draft))
      setRemember(true)
    } catch {
      setRemember(false)
    }
  }, [key, doc, draft])
  useEffect(() => {
    edit(-1)
    select(0)
    carousel(false)
    message('')
    show(null)
  }, [doc, mode])
  function replace(k: Doc, next: Draft) {
    write((old) => ({ ...old, [k]: next }))
    if (key)
      try {
        localStorage.setItem(key + k, JSON.stringify(next))
        setRemember(true)
      } catch {
        setRemember(false)
      }
    message('')
  }
  function patch(change: Partial<Draft>) {
    replace(doc, { ...draft, ...change })
  }
  function changeRow(j: number, next: Partial<Entry>) {
    patch({ rows: rows.map((r, i) => (j === i ? { ...r, ...next } : r)) })
  }
  function move(from: number, to: number) {
    if (to < 0 || to >= rows.length || from < 0 || from >= rows.length) return
    const next = rows.slice()
    next.splice(to, 0, ...next.splice(from, 1))
    patch({ rows: next })
    edit(-1)
    if (usesDeck) select(to + 1)
  }
  function openAs(deck: boolean) {
    if (!ready) {
      plan()
      return
    }
    if (issue) {
      message(issue)
      return
    }
    const result = deck === usesDeck ? project : materialize(design, deck)
    if (result.pages.length > pageLimit(currentPlan)) {
      plan()
      return
    }
    if (new Blob([JSON.stringify(result)]).size > 16 * 1024 * 1024) {
      message('The project is larger than 16 MiB. Try a smaller photo or logo.')
      return
    }
    open({ ...result, platform: project.platform })
  }
  function changeChannels(net: Channel) {
    if (pending.includes(net)) {
      if (pending.length > 1) choose(pending.filter(n => n !== net))
    } else choose([net, ...pending])
  }
  function pasteLines(raw: string) {
    const values = lines(raw)
    if (
      values.length === 0 ||
      values.length > limit(doc) ||
      (fixed(doc) && values.length !== limit(doc))
    ) {
      message(
        fixed(doc)
          ? 'Paste exactly ' + limit(doc) + ' lines.'
          : 'Paste 1 to ' + limit(doc) + ' non-empty lines.',
      )
      return
    }
    if (values.some((r) => !r.label.length || r.label.length > 160 || r.detail.length > 220)) {
      message('Use a heading of 1–160 characters and up to 220 characters of detail per line.')
      return
    }
    patch({ rows: values })
    edit(-1)
    select(0)
    show(null)
  }
  async function upload(file?: File) {
    if (!file) return
    try {
      const input = await file.text()
      if (file.size > 100000) throw Error('Import a plain text file up to 100 KB.')
      setPaste(input)
      show('paste')
    } catch (e) {
      dialogError(e)
    }
  }
  const close = () => {
    show(null)
    message('')
  }
  const launch = (m: Modal) => {
    message('')
    show(m)
  }
  const save = (p: Collection) => {
    const next = saved.includes(p.name) ? saved.filter((n) => n !== p.name) : [...saved, p.name]
    bookmarks(next)
    if (key)
      try {
        localStorage.setItem(key + 'saved', JSON.stringify(next))
      } catch {
        message('Saved in memory only. Browser storage is full.')
      }
  }
  const exportNow = async (kind: string) => {
    if (issue || busy) return
    if (project.pages.length > pageLimit(currentPlan) && ['pdf', 'zip'].includes(kind)) {
      close()
      plan()
      return
    }
    working(true)
    try {
      const result = await deliver(project, pick, kind, message)
      show(null)
      message(result === 'cancelled' ? 'Export cancelled.' : 'Export complete.')
    } catch (e) {
      dialogError(e)
    } finally {
      working(false)
    }
  }
  const tabs = (
    <div className="g-tabs">
      {(['quick', 'info', 'packs'] as const).map((m) => (
        <button key={m} aria-current={mode === m ? 'page' : undefined} onClick={() => onMode(m)}>
          {names[m]}
        </button>
      ))}
      <button onClick={newBlank}>Blank design</button>
    </div>
  )
  const preview = (
    <div className="g-paper">
      <div
        style={{
          aspectRatio: size[0] + '/' + size[1],
          width: Math.round((435 * size[0]) / size[1]) + 'px',
        }}
      >
        <Preview p={project.pages[pick]} format={format} scale={0.75} />
      </div>
    </div>
  )
  const picker = (
    <div className="sx g-paging">
      <div className="g-strip">
        {project.pages.map((pg, i) => (
          <button
            key={i}
            aria-label={'Preview page ' + (i + 1)}
            aria-current={i === pick ? 'page' : undefined}
            onClick={() => select(i)}
          >
            <Preview p={pg} format={format} scale={0.11} />
          </button>
        ))}
      </div>
      {gap}
      <small>
        {pick + 1} / {project.pages.length}
      </small>
      <button
        className="iconbtn"
        aria-label="Previous page"
        disabled={pick === 0}
        onClick={() => select(pick - 1)}
      >
        <ChevronLeft />
      </button>
      <button
        className="iconbtn"
        aria-label="Next page"
        disabled={pick === project.pages.length - 1}
        onClick={() => select(pick + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  )
  const formatPicker = (
    <Picker
      label="Design format"
      value={format}
      values={Object.keys(formats)}
      pick={(s) => patch({ format: s as Format })}
      icon={<FileImage />}
    />
  )
  const stylePicker = (
    <Picker
      label="Style"
      value={pack.name}
      values={catalog.map((p) => p.name)}
      pick={(s) => {
        const p = catalog.find((x) => x.name === s)!
        if (!canUse(p, currentPlan)) plan()
        else patch({ collection: s, custom: '', credit: '' })
      }}
      icon={<img src={cover} alt="" />}
    />
  )
  const kitName = brand ? brand.name + ' · My kit' : '',
    sampleName = pack.brand + ' · Sample'
  const brandPicker = (
    <Picker
      label="Brand kit"
      icon={<SwatchBook />}
      values={['No brand', sampleName, ...(brand ? [kitName] : [])]}
      value={style === 'neutral' ? 'No brand' : style === 'mine' && brand ? kitName : sampleName}
      pick={(s) => patch({ style: s === 'No brand' ? 'neutral' : s === kitName ? 'mine' : 'sample' })}
    />
  )
  const notice = msg || issue
  const reset = (
    <button className="g-link" onClick={() => launch('sample')}>
      <Lightbulb /> Use example
    </button>
  )
  const pasteButton = (
    <button
      className="g-link"
      onClick={() => {
        setPaste('')
        launch('paste')
      }}
    >
      <ClipboardPaste /> {info ? 'Paste list' : 'Paste text'}
    </button>
  )
  return (
    <section className="guided">
      <div className="sx g-title">
        <h1>{names[mode]}</h1>
        {gap}
        {mode === 'packs' ? (
          <>
            <button className="sb" aria-pressed={showSaved} onClick={() => toggleSaved(!showSaved)}>
              <Bookmark fill={showSaved ? 'currentColor' : 'none'} />
              {showSaved ? 'All packs' : 'Saved'}
            </button>
            <button className="sb dark" onClick={templates}>
              Templates <ArrowUpRight />
            </button>
          </>
        ) : (
          <>
            <button className="sb g-quick-preview" onClick={() => launch('preview')} aria-label="Preview design">
              <Maximize2 /> Preview
            </button>
            <button className="sb" onClick={() => launch('drafts')}>
              <FolderOpen />
              My drafts
            </button>
            {info ? (
              <button className="sb dark" disabled={!!issue} onClick={() => launch('export')}>
                <Download /> Export <ChevronDown />
              </button>
            ) : (
              <button className="sb" onClick={() => launch('import')}>
                <Upload /> Import <ChevronDown />
              </button>
            )}
          </>
        )}
      </div>
      {tabs}
      {mode === 'packs' ? (
        <Collections
          onlySaved={showSaved}
          saved={saved}
          toggle={save}
          currentPlan={currentPlan}
          plan={plan}
          open={(item, m) => {
            replace(m === 'quick' ? 'Post' : 'Steps', example(m === 'quick' ? 'Post' : 'Steps', item))
            type('Steps')
            onMode(m)
          }}
        />
      ) : (
        <div className="g-grid">
          <div className="g-left">
            {info ? (
              <div className="g-types">
                {(Object.keys(options) as Procedure[]).map((k) => {
                  const Icon = options[k]
                  return (
                    <button key={k} aria-pressed={kind === k} className="sb" onClick={() => type(k)}>
                      <Icon />
                      {k}
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="sx g-intro">
                <h3>Your content</h3>
                {gap}
                {reset}
                <span className="g-divider" />
                {pasteButton}
              </div>
            )}
            <label className="g-label">
              {info ? 'Heading' : 'Cover title'}
              <input
                aria-label={info ? 'Heading' : 'Cover title'}
                value={title}
                maxLength={106}
                onChange={(e) => patch({ title: e.target.value })}
                onFocus={() => select(0)}
              />
            </label>
            <div className="g-lines">
              <div className="sx">
                {info ? (
                  <>
                    <h3>
                      {kind === 'Workflow'
                        ? 'Decision and outcomes'
                        : kind === 'Data'
                          ? 'Chart values'
                          : kind === 'Compare'
                            ? 'Options'
                            : 'Procedure steps'}
                    </h3>
                    {gap}
                    {pasteButton}
                  </>
                ) : (
                  <>
                    <b>One line per slide</b>
                    {gap}
                    <small>{count(rows.length, 'slide')}</small>
                  </>
                )}
              </div>
              <div className={info ? 'g-info-rows' : 'g-rows'}>
                {rows.map((r, j) => (
                  <div
                    key={j}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault()
                      if (drag.current !== null) move(drag.current, j)
                      drag.current = null
                    }}
                  >
                    <div className="sx g-line">
                      <button
                        className="iconbtn"
                        draggable
                        title="Drag to reorder"
                        aria-label={'Reorder line ' + (j + 1)}
                        onClick={() => edit(j === entry ? -1 : j)}
                        onDragStart={(e) => {
                          drag.current = j
                          e.dataTransfer.setData('text/plain', r.label)
                        }}
                        onDragEnd={() => {
                          drag.current = null
                        }}
                      >
                        <GripVertical />
                      </button>
                      {info && (
                        <span className="g-num">
                          {kind === 'Workflow' ? ['?', 'Yes', 'No'][j] : String(j + 1).padStart(2, '0')}
                        </span>
                      )}
                      <div className="g-fields">
                        <input
                          aria-label={'Line ' + (j + 1)}
                          value={r.label}
                          maxLength={160}
                          placeholder="Add a heading"
                          onChange={(e) => changeRow(j, { label: e.target.value })}
                          onFocus={() => {
                            if (usesDeck) select(j + 1)
                          }}
                          onPaste={(e) => {
                            const raw = e.clipboardData.getData('text/plain')
                            if (raw.includes('\n')) {
                              e.preventDefault()
                              setPaste(raw)
                              launch('paste')
                            }
                          }}
                        />
                        {(info || r.detail || j === entry) && (
                          <input
                            aria-label={'Detail ' + (j + 1)}
                            value={r.detail}
                            maxLength={220}
                            placeholder={kind === 'Data' && info ? 'Number' : 'Add a detail'}
                            onChange={(e) => changeRow(j, { detail: e.target.value })}
                          />
                        )}
                      </div>
                      <button
                        className="iconbtn"
                        aria-label={'Edit line ' + (j + 1)}
                        onClick={() => edit(j === entry ? -1 : j)}
                      >
                        {j === entry ? <Check /> : info ? <Pencil /> : <Ellipsis />}
                      </button>
                    </div>
                    {j === entry && (
                      <div className="sx g-row-controls">
                        {gap}
                        <button className="g-link" disabled={j === 0} onClick={() => move(j, j - 1)}>
                          <ArrowUp />
                          Up
                        </button>
                        <button
                          className="g-link"
                          disabled={j === rows.length - 1}
                          onClick={() => move(j, j + 1)}
                        >
                          <ArrowDown />
                          Down
                        </button>
                        {!fixed(doc) && (
                          <button
                            className="g-link"
                            disabled={rows.length === 1}
                            onClick={() => {
                              patch({ rows: rows.filter((_, n) => j !== n) })
                              edit(-1)
                            }}
                          >
                            <Trash2 />
                            Remove
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
                {!fixed(doc) && (
                  <div className="sx g-add">
                    <button
                      className="g-link"
                      disabled={rows.length >= limit(doc)}
                      onClick={() => {
                        patch({ rows: [...rows, { label: '', detail: '' }] })
                        if (usesDeck) select(rows.length + 1)
                      }}
                    >
                      <Plus /> Add {unit}
                    </button>
                    {gap}
                    <small>Drag to reorder</small>
                  </div>
                )}
              </div>
            </div>
            <hr />
            <div className="g-pair">
              <div className="g-label">
                {!info && 'Style'}
                {stylePicker}
              </div>
              <div className="g-label">
                {!info && 'Brand kit'}
                {brandPicker}
              </div>
              <button
                className="sb g-image"
                aria-label="Choose cover photo"
                title="Choose cover photo"
                onClick={() => launch('image')}
              >
                <ImagePlus />
              </button>
            </div>
            <div className="g-label">
                Prepare for
                <div className="sx g-channels">
                  {channels.map((net) => (
                    <button
                      className="sb"
                      aria-pressed={net === channels[0]}
                      key={net}
                      title={'Preview ' + net}
                      onClick={() => {
                        patch({
                          channels: [net, ...channels.filter(n => n !== net)],
                          format: suggestedFormat(net, format),
                        })
                      }}
                    >
                      <Badge name={net} />
                      {net}
                      {net === channels[0] && <Check />}
                    </button>
                  ))}
                  <button className="sb" onClick={() => { choose(channels); launch('channels') }}>
                    <Plus /> {channels.length === platforms.length ? 'Edit channels' : 'Add channel'}
                  </button>
                </div>
            </div>
            <hr />
            <div className="sx g-bottom">
              <small role="status">
                {notice ||
                  (remember === true
                    ? 'Draft saved on this device'
                    : remember === false
                      ? 'Storage full. Open in editor to save.'
                      : 'Session draft')}
              </small>
              {gap}
              <button className="sb dark" disabled={ready && !!issue} onClick={() => openAs(usesDeck)}>
                {ready ? 'Open in editor' : 'View plans'}
                <ArrowRight />
              </button>
            </div>
          </div>
          <div className="g-preview">
            <div className="sx">
              <h3>Live preview</h3>
              {gap}
              <small>{usesDeck ? count(project.pages.length, 'page') : count(rows.length, unit)}</small>
              <span className="g-divider" />
              <button className="iconbtn" aria-label="Expand preview" onClick={() => launch('preview')}>
                <Maximize2 />
              </button>
            </div>
            {preview}
            {usesDeck ? (
              picker
            ) : (
              <div className="sx">
                <Picker
                  label="Output layout"
                  value="Single page"
                  values={['Single page', 'Carousel']}
                  pick={(s) => carousel(s === 'Carousel')}
                  icon={<FileImage />}
                />
                {formatPicker}
              </div>
            )}
            <hr />
            {info ? (
              <div className="sx">
                <GalleryHorizontalEnd />
                <b>{multi ? 'View as infographic' : 'Turn into a carousel'}</b>
                {gap}
                <button
                  className="sb small"
                  disabled={!!issue}
                  onClick={() => {
                    carousel(!multi)
                    select(0)
                  }}
                >
                  {multi ? 'Single page' : 'Create ' + count(rows.length + 1, 'page')}
                </button>
              </div>
            ) : (
              <div className="sx">
                <Badge name={channels[0]} />
                <b>{channels[0]}</b>
                {formatPicker}
                {gap}
                <small>
                  {size[0]} × {size[1]} px
                </small>
              </div>
            )}
          </div>
        </div>
      )}

      {modal && (
        <Dialog
          title={
            {
              paste: 'Paste your content',
              image: 'Cover photograph',
              export: 'Export infographic',
              drafts: 'My drafts',
              preview: 'Design preview',
              channels: 'Prepare for channels',
              sample: 'Use example content?',
              import: 'Import content',
            }[modal]
          }
          close={close}
          width={modal === 'preview' ? 740 : 540}
        >
          <div className="g-dialog">
            {modal === 'paste' && (
              <>
                <p>
                  Paste {fixed(doc) ? 'exactly ' + limit(doc) : 'up to ' + limit(doc)} lines. Separate a
                  heading and its {kind === 'Data' && info ? 'numeric value' : 'detail'} with a vertical
                  bar or a tab. This replaces the list.
                </p>
                <textarea
                  rows={8}
                  autoFocus
                  value={paste}
                  aria-label="Pasted lines"
                  placeholder={
                    kind === 'Data' && info ? 'Category | 42' : 'First step | Optional detail'
                  }
                  onChange={(e) => setPaste(e.target.value)}
                />
                <button className="sb dark" onClick={() => pasteLines(paste)}>
                  Use lines <ArrowRight />
                </button>
              </>
            )}
            {modal === 'preview' && (
              <>
                {preview}
                {usesDeck && picker}
                <button className="sb dark" disabled={!!issue} onClick={() => openAs(usesDeck)}>
                  Open in editor
                </button>
              </>
            )}
            {modal === 'drafts' && (
              <>
                <small>
                  One working draft per design type. Open in the editor to save a new project.
                </small>
                {(Object.keys(drafts) as Doc[]).map((k) => (
                  <button
                    key={k}
                    className="srow"
                    onClick={() => {
                      type(k === 'Post' ? 'Steps' : k)
                      onMode(k === 'Post' ? 'quick' : 'info')
                      close()
                    }}
                  >
                    <b>{k === 'Post' ? 'Quick create' : k}</b>
                    {gap}
                    {drafts[k].title || 'Untitled'}
                    <ChevronRight />
                  </button>
                ))}
                <button className="sb" onClick={templates}>
                  Browse templates
                </button>
              </>
            )}
            {modal === 'channels' && (
              <>
                <small>
                  The last channel you add becomes your preview. Switch channels in the draft.
                  Schedule separately in Planner.
                </small>
                {platforms.map(net => (
                  <button
                    className="srow"
                    key={net}
                    aria-pressed={pending.includes(net)}
                    disabled={pending.length === 1 && pending.includes(net)}
                    onClick={() => changeChannels(net)}
                  >
                    <Badge name={net} />
                    {net}
                    {gap}
                    {pending.includes(net) && <Check />}
                  </button>
                ))}
                <button
                  className="sb dark"
                  onClick={() => {
                    patch({ channels: pending, format: suggestedFormat(pending[0], format) })
                    close()
                  }}
                >
                  Done
                </button>
              </>
            )}
            {modal === 'sample' && (
              <>
                <p>Replace the current draft with a new example? Other drafts will stay as they are.</p>
                <button
                  className="sb dark"
                  onClick={() => {
                    replace(doc, example(doc, pack))
                    close()
                    select(0)
                  }}
                >
                  Use example
                </button>
              </>
            )}
            {modal === 'image' && (
              <>
                <div className="g-thumbs">
                  {photos.map(([name, url]) => (
                    <button
                      title={name}
                      key={name}
                      onClick={() => {
                        patch({ custom: url, credit: '' })
                        select(0)
                        close()
                      }}
                    >
                      <img src={url} alt={name} />
                    </button>
                  ))}
                </div>
                <button
                  className="sb"
                  onClick={() => {
                    patch({ custom: '', credit: '' })
                    close()
                    select(0)
                  }}
                >
                  <RotateCcw />
                  Reset cover
                </button>
                <button
                  className="sb dark"
                  onClick={() => {
                    close()
                    media((url) => {
                      if (!url.startsWith('data:image/jpeg;base64,')) {
                        message('Choose a JPEG photograph.')
                        return
                      }
                      patch({ custom: url, credit: pickedCredit(workspace, url) })
                      select(0)
                    })
                  }}
                >
                  <ImagePlus /> Choose from media library
                </button>
              </>
            )}
            {modal === 'import' && (
              <>
                <p>Choose a plain text file, one line per slide.</p>
                <input
                  aria-label="Import text"
                  type="file"
                  accept=".txt,.tsv,text/plain"
                  onChange={(e) => upload(e.target.files?.[0])}
                />
                <hr />
                <button className="sb" onClick={() => launch('image')}>
                  <ImagePlus /> Replace cover photograph
                </button>
              </>
            )}
            {modal === 'export' &&
              ['png', 'jpg', 'pdf', 'zip', 'json'].map((k) => (
                <button className="srow" key={k} disabled={busy} onClick={() => exportNow(k)}>
                  <Download />
                  {k.toUpperCase()}{' '}
                  {['png', 'jpg'].includes(k)
                    ? '· current page'
                    : k === 'json'
                      ? '· editable project'
                      : '· all pages'}
                </button>
              ))}
            {msg && <small role="status">{msg}</small>}
          </div>
        </Dialog>
      )}
    </section>
  )
}
