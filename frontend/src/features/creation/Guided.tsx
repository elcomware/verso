import { profileKeys } from '../../adapters/profileKeys.ts'
import { StarterGallery } from './StarterGallery'
import { GalleryFilter } from './CreationModes'
import { features } from '../../app/release'
import { buildAccess } from '../plans/buildAccess'
import {usePolicy} from '../../app/Policy'
import { type Plan } from '../plans/plans'
import { pickedCredit } from '../media/mediaStore'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowDown,
  ArrowUp,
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
  ListOrdered,
  Maximize2,
  Pencil,
  Plus,
  RotateCcw,
  SwatchBook,
  Trash2,
  Upload,
} from 'lucide-react'
import { Badge, suggestedFormat } from '../publishing/PlatformPicker'
import { Dialog } from '../../ui/UI'
import { photos } from '../catalog/editions'
import { fonts } from '../rendering/render'
import { neutral, type Brand, validBrand } from '../brand/brand'
import { formats, formatInfo, platforms, type Platform, type Format, type Project } from '../projects/model'
import { deliver } from '../export/export'
import { Preview } from '../rendering/Preview'
import {
  materialize,
  coastalFrench,
  editorial,
  lines,
  shot,
  packs,
  presets,
  sampleBrand,
  procedureNames,
  canUse,
  packRule,
  type Procedure,
  type Collection,
  type Entry,
} from '../catalog/guidedProjects'
import type { PackDiscoveryTarget } from '../media/discoveryIndex'
import { PackStore, usePackShelf } from '../packs/PackStore'
import './guided.css'

type Mode = 'quick' | 'info' | 'packs'
type Props = {
  newBlank?: () => void
  mode: Mode
  onMode: (mode: Mode) => void
  open: (p: Project) => void
  currentPlan: Plan
  previewPlan?: boolean
  plan: () => void
  media: (fn: (url: string) => void) => void
  templates?: () => void
  initialKind?: Procedure
  startingDraft?: string
  back?:()=>void
  workspace?: string
  brand?: Brand | null
  packTarget?:PackDiscoveryTarget
  clearPackTarget?:()=>void
}
const names = { quick: 'Carousel', info: 'Infographic' }
const options = { Steps: ListOrdered, Workflow: GitBranch, Data: ChartColumn, Compare: Columns2 }
type Channel = Platform
type Doc = 'Post' | Procedure
type Draft = {
  title: string
  coverDetail?: string
  rows: Entry[]
  collection: string
  custom: string
  credit?: string
  style: 'sample' | 'mine' | 'neutral'
  format: Format
  channels?: Channel[]
}
const catalog = [editorial, ...packs]
function blankDraft(k: Doc, collection: Collection = editorial): Draft {
  return {
    title: '',
    rows: Array.from({ length: fixed(k) ? limit(k) : 3 }, () => ({ label: '', detail: '' })),
    collection: collection.name,
    custom: '',
    style: 'neutral',
    format: 'portrait',
  }
}
function example(k: Doc, collection: Collection = editorial, fr=false): Draft {
  const post = k === 'Post',
    step = k === 'Steps'
  return {
    title: post ? collection.title : step ? collection.guide : procedureNames[k],
    rows: post
      ? collection.copy.map((label) => ({ label, detail: '' }))
      : step
        ? collection.steps
        : presets[k],
    ...(fr&&collection.name===editorial.name?coastalFrench[k]:{}),
    collection: collection.name,
    custom: '',
    style: 'sample',
    format: 'portrait',
  }
}
// Previous builds persisted the built-in example immediately, even without edits.
// Only ignore a full match, including language, style, format, and media.
function readDraft(k: Doc, key?: string): Draft {
  const draft = safeRead<Draft>(key && key + k, blankDraft(k), v => validDraft(k, v))
  if (draft.style !== 'sample') return draft
  const collection = catalog.find(c => c.name === draft.collection)
  const raw = JSON.stringify(draft)
  return [false, true].some(fr => JSON.stringify(example(k,collection,fr)) === raw)
    ? blankDraft(k) : draft
}
// Imported writer copy is a temporary alternative to the saved guided drafts.
// Preserve heading/body pairs and leave the original project untouched.
function fromWriter(raw?: string): Partial<Record<Doc,Draft>> {
  if (!raw?.trim()) return {}
  const [cover, ...pages] = raw.trim().split(/\r?\n[ \t]*\r?\n+/).map(group =>
    group.split(/\r?\n/).map(line=>line.trim()).filter(Boolean)
  ).filter(group=>group.length)
  const [title, ...body] = cover
  const rows = pages.length
    ? pages.map(([label,...detail])=>({label,detail:detail.join(' ')}))
    : body.length ? body.map(label=>({label,detail:''})) : [{label:'',detail:''}]
  const coverDetail=pages.length ? body.join(' ') : ''
  const steps=coverDetail ? [{label:coverDetail,detail:''},...rows] : rows
  return {
    Post:{...blankDraft('Post'),title,coverDetail,rows},
    Steps:{...blankDraft('Steps'),title,rows:steps},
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
    (v.channels === undefined ||
      (Array.isArray(v.channels) &&
        v.channels.length > 0 &&
        new Set(v.channels).size === v.channels.length &&
        v.channels.every((n) => platforms.includes(n)))) &&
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
function Picker({
  label,
  value,
  values,
  pinned,
  access,
  pick,
  icon,
}: {
  label: string
  value: string
  values: string[]
  pinned?: string[]
  access?: (name:string)=>string|undefined
  pick: (s: string) => void
  icon?: ReactNode
}) {
  return (
    <label className="g-select">
      {icon}
      <select aria-label={label} value={value} onChange={(e) => pick(e.target.value)}>
        {!!pinned?.length && (
          <optgroup label="Installed">
            {pinned.map((name) => (
              <option key={name} data-access={access?.(name)}>{name}</option>
            ))}
          </optgroup>
        )}
        {values
          .filter((name) => !pinned?.includes(name))
          .map((v) => (
            <option key={v} data-access={access?.(v)}>{v}</option>
          ))}
      </select>
      <ChevronDown />
    </label>
  )
}
type Modal = 'paste' | 'drafts' | 'image' | 'export' | 'preview' | 'channels' | 'reset' | 'import' | null
export function Guided(props: Props) {
  return <Workspace key={props.workspace} {...props} />
}
function Workspace({
  workspace,
  brand,
  mode,
  onMode,
  open,
  media,
  currentPlan,
  plan,
  templates,
  initialKind,
  startingDraft,
  back,
  packTarget,clearPackTarget,
}: Props) {
  const rights=usePolicy()
  const info = mode === 'info',
    key = workspace ? profileKeys.guidedPrefix + workspace : undefined
  const [kind, type] = useState<Procedure>(initialKind??'Steps')
  const doc = info ? kind : 'Post'
  const [drafts, write] = useState(
    () =>
      Object.fromEntries(
        (['Post', 'Steps', 'Workflow', 'Data', 'Compare'] as const).map((k) => [
          k,
          readDraft(k, key),
        ]),
      ) as Record<Doc, Draft>,
  )
  const [remember, setRemember] = useState<boolean | null>(null)
  const shelf = usePackShelf(key)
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
  // A new builder selection or imported text stays separate from saved drafts.
  const [imported, changeImported] = useState<Partial<Record<Doc,Draft>>>(() =>
    initialKind ? { [initialKind]:blankDraft(initialKind) } : fromWriter(startingDraft))
  const [useSaved, selectSaved] = useState(false)
  const temporary = !useSaved && !!imported[doc]
  const draft = temporary ? imported[doc]! : drafts[doc],
    { title, rows, format, custom, style } = draft
  const channels: Channel[] = draft.channels ?? (info ? ['Other'] : ['Instagram', 'LinkedIn'])
  const pack = catalog.find((p) => p.name === draft.collection) ?? editorial
  const kit =
    style === 'mine' && brand && validBrand(brand) ? brand : style === 'neutral' ? neutral : sampleBrand(pack)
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
      coverDetail: draft.coverDetail,
      kind: info ? kind : undefined,
    }),
    [draft, brand, info, kind, fontReady],
  )
  const project = useMemo(
    () => ({
      ...materialize(temporary ? {
        ...design, title: title.slice(0,106), coverDetail: draft.coverDetail?.slice(0,220),
        rows: rows.slice(0,limit(doc)).map(r=>({label:r.label.slice(0,160),detail:r.detail.slice(0,220)})),
      } : design, usesDeck),
      platform: channels[0],
    }),
    [design, usesDeck, channels[0], temporary],
  )
  const pick = Math.min(page, project.pages.length - 1)
  const size = formatInfo(format)
  const unit = info ? (kind === 'Data' ? 'value' : 'step') : 'line'
  const styleKey=pack.name!==editorial.name&&!rights.enabled(packRule(pack))?packRule(pack):
    info?'template.builder.'+kind:undefined
  const ready = (!styleKey||rights.enabled(styleKey))&&canUse(pack, currentPlan,rights.matrix)
  const issue = !ready
    ? 'This style requires ' + (styleKey?rights.unlock(styleKey):rights.matrix||Object.hasOwn(buildAccess,packRule(pack))?rights.unlock(packRule(pack)):pack.plan) + '.'
    : !title.trim()
      ? 'Add a title.'
      : rows.length > limit(doc) ? 'Keep up to ' + limit(doc) + ' entries for this layout.'
      : title.length > 106 ? 'Shorten the title to 106 characters.'
      : (draft.coverDetail?.length ?? 0) > 220 ? 'Shorten the cover detail to 220 characters.'
      : rows.some(r=>r.label.length>160 || r.detail.length>220)
        ? 'Shorten each heading to 160 characters and each detail to 220.'
      : rows.some((r) => !r.label.trim())
        ? 'Complete each ' + unit + '.'
        : info &&
            kind === 'Data' &&
            rows.some((r) => !r.detail.trim() || !Number.isFinite(Number(r.detail)) || Number(r.detail) < 0)
          ? 'Use non-negative numbers for the chart.'
          : ''
  const cover = custom || shot(pack, 0)
  useEffect(() => {
    fonts.then(() => setFontReady(true)).catch(() => {})
  }, [])
  useEffect(() => {
    if (!key || temporary || mode === 'packs') return
    try {
      localStorage.setItem(key + doc, JSON.stringify(draft))
      setRemember(true)
    } catch {
      setRemember(false)
    }
  }, [key, doc, draft, temporary, mode])
  useEffect(() => {
    edit(-1)
    select(0)
    carousel(false)
    message('')
    show(null)
  }, [doc, mode])
  function replace(k: Doc, next: Draft) {
    if (temporary && imported[k]) {
      changeImported(old=>({...old,[k]:next}))
      message('')
      return
    }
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
  const editor = useRef<HTMLElement>(null)
  function focusLine(index:number, detail=false, caret?:number) {
    requestAnimationFrame(()=>{
      const input=editor.current?.querySelector<HTMLInputElement>('[data-line="'+index+'"] input:nth-child('+(detail?2:1)+')')
      input?.focus()
      if(input) input.setSelectionRange(caret??input.value.length,caret??input.value.length)
    })
  }
  function lineKey(event: React.KeyboardEvent<HTMLInputElement>, j:number, detail=false) {
    if(event.nativeEvent.isComposing || event.metaKey || event.ctrlKey || event.altKey)return
    const field=event.currentTarget
    const offset=field.selectionStart??field.value.length
    if(event.key==='Backspace' && !detail && !rows[j].label && !rows[j].detail && j>0 && !fixed(doc)){
      event.preventDefault()
      patch({rows:rows.filter((_,n)=>j!==n)})
      edit(-1)
      focusLine(j-1)
      return
    }
    if(event.key!=='Enter')return
    event.preventDefault()
    if(!detail && (event.shiftKey || info && !rows[j].detail)){
      edit(j)
      focusLine(j,true)
      return
    }
    if(fixed(doc)||rows.length>=limit(doc)||(!rows[j].label.trim() && !detail)){
      if(j<rows.length-1)focusLine(j+1)
      else if(rows.length>=limit(doc))message(rights.fr?'La dernière ligne est atteinte.':'This layout has reached its last line.')
      return
    }
    const next=rows.slice()
    const tail=detail?'':field.value.slice(field.selectionEnd??offset)
    if(!detail)next[j]={...next[j],label:field.value.slice(0,offset)}
    next.splice(j+1,0,{label:tail,detail:''})
    patch({rows:next})
    edit(-1)
    focusLine(j+1,false,0)
  }
  // Insert a pasted outline at the caret. Surrounding lines and their details
  // survive the edit. Incompatible structured data still gets a review step.
  function insertOutline(event:React.ClipboardEvent<HTMLInputElement>,j:number) {
    const text=event.clipboardData.getData('text/plain')
    if(!/[\r\n]/.test(text))return
    event.preventDefault()
    const data=lines(text.replace(/\r\n?/g,'\n'))
    if(!data.length)return
    const field=event.currentTarget
    const last=data.at(-1)!
    data[0].label=field.value.slice(0,field.selectionStart??0)+data[0].label
    last.label+=field.value.slice(field.selectionEnd??field.value.length)
    if(fixed(doc)||rows.length+data.length-1>limit(doc)||data.some(r=>!r.label||r.label.length>160||r.detail.length>220)||
       (rows[j].detail && data[0].detail)){
      setPaste(text)
      launch('paste')
      return
    }
    data[0].detail ||= rows[j].detail
    const next=rows.slice()
    next.splice(j,1,...data)
    patch({rows:next})
    edit(-1)
    focusLine(j+data.length-1)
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
    if(styleKey&&!rights.requireAccess(styleKey))return
    if (!ready) {
      if (features.plans) plan()
      else message('This option is unavailable.')
      return
    }
    if (issue) {
      message(issue)
      return
    }
    const result = deck === usesDeck ? project : materialize(design, deck)
    if (result.pages.length > rights.pages) {
      if (features.plans) plan()
      else message('This option is unavailable.')
      return
    }
    if (new Blob([JSON.stringify(result)]).size > 16 * 1024 * 1024) {
      message('The project is larger than 16 MiB. Try a smaller photo or logo.')
      return
    }
    open({ ...result, locale:rights.fr?'fr':'en', platform: project.platform })
  }
  function changeChannels(net: Channel) {
    if (pending.includes(net)) {
      if (pending.length > 1) choose(pending.filter((n) => n !== net))
    } else choose([net, ...pending])
  }
  function pasteLines(raw: string) {
    const values = lines(raw)
    if (values.length === 0 || values.length > limit(doc) || (fixed(doc) && values.length !== limit(doc))) {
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
  const exportNow = async (kind: string) => {
    if (issue || busy) return
    if (!rights.exportable(kind,project.pages.length)) {
      close()
      if (features.plans) plan()
      else message('This option is unavailable.')
      return
    }
    working(true)
    try {
      const result = await deliver(project, pick, kind, message, rights.plan)
      show(null)
      message(result === 'cancelled' ? 'Export cancelled.' : 'Export complete.')
    } catch (e) {
      dialogError(e)
    } finally {
      working(false)
    }
  }
  if (mode === 'packs') return <PackStore plan={plan} shelf={shelf} open={open} target={packTarget} clearTarget={clearPackTarget} />
  const preview = (
    <div className="g-paper">
      <div
        style={{
          aspectRatio: size[0] + '/' + size[1],
          width: Math.round((435 * size[0]) / size[1]) + 'px',
        }}
      >
        <Preview p={project.pages[pick]} format={format} lang={rights.fr?'fr':'en'} scale={0.75} />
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
            <Preview p={pg} format={format} lang={rights.fr?'fr':'en'} scale={0.11} />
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
      access={name=>name===editorial.name?undefined:'pack.'+name}
      value={pack.name}
      values={catalog.filter((p) => features.plans || canUse(p, currentPlan, rights.matrix)).map((p) => p.name)}
      pinned={shelf.installed.filter((name) =>
        catalog.some((p) => p.name === name && canUse(p, currentPlan,rights.matrix)),
      )}
      pick={(s) => {
        const p = catalog.find((x) => x.name === s)!
        if (p.name!==editorial.name&&!rights.requireAccess(packRule(p)))return
        if (!canUse(p, currentPlan,rights.matrix)) {
          if (features.plans) plan()
        }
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
    <button className="g-link" onClick={() => launch('reset')}>
      <RotateCcw /> {rights.fr ? 'Effacer' : 'Clear draft'}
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
    <section className="guided" ref={editor}>
      <div className="sx g-title">
        {!back && <div role="group" aria-label={rights.fr?'Format':'Design type'} className="sv-kind">
            {(['quick','info'] as const).map(key=><button className="sb" key={key}
              aria-pressed={key===mode} onClick={()=>onMode(key)}>
              {key==='quick'?<GalleryHorizontalEnd/>:<ChartColumn/>}
              {rights.fr?(key==='quick'?'Carrousel':'Infographie'):names[key]}
            </button>)}
          </div>}
        {back && <button type="button" onClick={back} className="sb sv-back">
          <ChevronLeft/> {rights.fr?'Modèles':'Templates'}
        </button>}
        {back&&<h2>{rights.fr?'À partir du texte':'Build from text'}</h2>}
        {gap}
        <button data-access="action.creation.preview_design" className="sb g-quick-preview" onClick={() => launch('preview')} aria-label="Preview design">
          <Maximize2 /> Preview
        </button>
        <button data-access="action.creation.my_drafts" className="sb" onClick={() => launch('drafts')}>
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
      </div>
      <div className="g-grid">
        <div className="g-left">
          {info ? (
            <div className="g-types">
              {(Object.keys(options) as Procedure[]).map((k) => {
                const Icon = options[k]
                return (
                  <button key={k} aria-pressed={kind === k} data-access={'template.builder.'+k} className="sb" onClick={() => {if(rights.requireAccess('template.builder.'+k))type(k)}}>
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
              onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();focusLine(0,false,0)}}}
              onChange={(e) => patch({ title: e.target.value })}
              onFocus={() => select(0)}
            />
          </label>
          {draft.coverDetail !== undefined && (
            <label className="g-label">Cover detail
              <input data-access="action.creation.cover_detail" value={draft.coverDetail} maxLength={220} onFocus={()=>select(0)}
                onChange={event=>patch({coverDetail:event.target.value})}/>
            </label>
          )}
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
                  <b>{rights.fr?'Diapositives':'Slides'}</b>
                  {gap}
                  <small>{count(rows.length, 'slide')}</small>
                </>
              )}
            </div>
            {!fixed(doc)&&<div className="g-keyhint">{rights.fr?'Entrée pour continuer · Maj + Entrée pour les détails':'Enter to continue · Shift + Enter for details'}</div>}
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
                    <button data-access="action.creation.drag_to_reorder"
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
                    <div className="g-fields" data-line={j}>
                      <input
                        aria-label={'Line ' + (j + 1)}
                        value={r.label}
                        maxLength={160}
                        placeholder="Add a heading"
                        onChange={(e) => changeRow(j, { label: e.target.value })}
                        onFocus={() => {
                          if (usesDeck) select(j + 1)
                        }}
                        onKeyDown={e=>lineKey(e,j)}
                        onPaste={e=>insertOutline(e,j)}
                      />
                      {(info || r.detail || j === entry) && (
                        <input
                          aria-label={'Detail ' + (j + 1)}
                          onKeyDown={e=>lineKey(e,j,true)}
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
                      focusLine(rows.length)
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
            {rights.enabled('packs') && <div className="g-label">
              {!info && 'Style'}
              {stylePicker}
            </div>}
            <div className="g-label" style={rights.enabled('packs') ? undefined : { gridColumn: 'auto' }}>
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
                      channels: [net, ...channels.filter((n) => n !== net)],
                      format: suggestedFormat(net, format),
                    })
                  }}
                >
                  <Badge name={net} />
                  {net}
                  {net === channels[0] && <Check />}
                </button>
              ))}
              <button
                className="sb"
                onClick={() => {
                  choose(channels)
                  launch('channels')
                }}
              >
                <Plus /> {channels.length === platforms.length ? 'Edit channels' : 'Add channel'}
              </button>
            </div>
          </div>
          <hr />
          <div className="sx g-bottom">
            <small role="status">
              {notice ||
                (temporary ? initialKind
                  ? (rights.fr?'Modèle · ouvrez l’éditeur pour enregistrer':'Template · open in editor to save')
                  : 'From Write · opens as a new project' : remember === true
                  ? 'Draft saved on this device'
                  : remember === false
                    ? 'Storage full. Open in editor to save.'
                    : 'Session draft')}
            </small>
            {gap}
            <button className="sb dark" data-access={styleKey} disabled={ready ? !!issue : !features.plans} onClick={() => openAs(usesDeck)}>
              {ready || !features.plans ? 'Open in editor' : 'View plans'}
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
              reset: rights.fr ? 'Effacer le brouillon ?' : 'Clear this draft?',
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
                  heading and its {kind === 'Data' && info ? 'numeric value' : 'detail'} with a vertical bar
                  or a tab. This replaces the list.
                </p>
                <textarea data-access="action.creation.pasted_lines"
                  rows={8}
                  autoFocus
                  value={paste}
                  aria-label="Pasted lines"
                  placeholder={kind === 'Data' && info ? 'Category | 42' : 'First step | Optional detail'}
                  onChange={(e) => setPaste(e.target.value)}
                />
                <button data-access="action.creation.use_lines" className="sb dark" onClick={() => pasteLines(paste)}>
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
                <small>One working draft per design type. Open in the editor to save a new project.</small>
                {imported.Post && <button className="srow" onClick={()=>{
                  selectSaved(false)
                  onMode('quick')
                  close()
                }}>
                  <b>From Write</b>{gap}{imported.Post.title}<ChevronRight/>
                </button>}
                {(Object.keys(drafts) as Doc[]).map((k) => (
                  <button
                    key={k}
                    className="srow"
                    onClick={() => {
                      selectSaved(true)
                      type(k === 'Post' ? 'Steps' : k)
                      onMode(k === 'Post' ? 'quick' : 'info')
                      close()
                    }}
                  >
                    <b>{k === 'Post' ? 'Carousel' : k}</b>
                    {gap}
                    {drafts[k].title || 'Untitled'}
                    <ChevronRight />
                  </button>
                ))}
                {templates && <button data-access="tool.templates" className="sb" onClick={templates}>
                  Browse templates
                </button>}
              </>
            )}
            {modal === 'channels' && (
              <>
                <small>
                  The last channel you add becomes your preview. Switch channels in the draft.{features.planner && ' Schedule separately in Planner.'}
                </small>
                {platforms.map((net) => (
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
            {modal === 'reset' && (
              <>
                <p>{rights.fr ? 'Le texte et la photo de ce brouillon seront retirés.' : 'This removes the text and photo from this draft.'}</p>
                <button
                  className="sb dark"
                  onClick={() => {
                    replace(doc, blankDraft(doc,pack))
                    close()
                    select(0)
                  }}
                >
                  {rights.fr ? 'Effacer' : 'Clear draft'}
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
                <input data-access="action.creation.import_text"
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

// The writer and the gallery share the same drafts, policy checks and page builder.
type BuilderProps = Pick<Props,'currentPlan'|'workspace'|'plan'|'open'|'media'|'brand'|'previewPlan'|'templates'> & {
  close:()=>void
  initial?:'quick'|'info'
  startingDraft?:string
}
export function BuildFromText({ close, initial='quick', ...props }:BuilderProps) {
  const [mode,select]=useState<'quick'|'info'>(initial)
  const {fr}=usePolicy()
  return <Dialog title={fr?'À partir du texte':'Build from text'} close={close} width={1120}>
    <div className="sv-builder">
      <Guided {...props} mode={mode} onMode={next=>{if(next!=='packs')select(next)}}/>
    </div>
  </Dialog>
}

// Stable editions of the same native process maps that power Design ideas.
// The first four choices still lead to the text builder and its saved drafts.
const featured = [
  ['Campus life','modern',2,'Campus visit','Visite du campus'],
  ['Field report','editorial',1,'Community garden','Jardin partagé'],
  ['Product pulse','bold',2,'Dashboard guide','Tableau de bord'],
  ['Summit series','editorial',1,'Roundtable','Table ronde'],
  ['Trail journal','vintage',3,'Group walk','Randonnée en groupe'],
] as const
type InfoCard = {
  id:string; kind:Procedure|'Guides'; name:string; detail:string; title:string
  project?:Project; pack?:Collection
}
type MakeIdea=typeof import('../composition/generate').propose

export function InfoGallery({choose,open,plan}:Pick<Props,'open'|'plan'> & {choose:(kind?:Procedure)=>void}) {
  const rights=usePolicy()
  const {fr,can}=rights
  const lang=fr?'fr':'en'
  const [term,set]=useState('')
  const [type,filter]=useState('')
  const [generate,load]=useState<MakeIdea|null|false>(null)
  const showPacks=features.packs
  useEffect(()=>{
    if(!showPacks)return
    let live=true
    void Promise.all([import('../composition/generate'),fonts]).then(([{propose}])=>{
      if(live)load(()=>propose)
    },()=>{if(live)load(false)})
    return ()=>{live=false}
  },[showPacks])
  const builders=useMemo(() => (Object.keys(options) as Procedure[]).map(kind=>{
    const {title,rows,format}=example(kind,editorial,fr)
    const project=materialize({kind,title,rows,format,picture:'',pack:editorial,kit:sampleBrand(editorial)},false)
    const [name,detail] = ({
      Steps: fr ? ['Étapes','Une séquence numérotée'] : ['Steps','Numbered sequence'],
      Workflow: fr ? ['Processus','Une décision et deux résultats'] : ['Workflow','One decision, two outcomes'],
      Data: fr ? ['Données','Graphique avec valeurs'] : ['Data','Chart with editable values'],
      Compare: fr ? ['Comparaison','Deux options côte à côte'] : ['Compare','Side-by-side options'],
    })[kind]
    return {id:kind,kind,name,detail,project,title}
  }),[fr])
  const guides=useMemo(()=>{
    const list:InfoCard[]=[]
    if(showPacks && generate!==false) for(const [key,style,slot,en,french] of featured){
      const pack=packs.find(p=>p.name===key)
      if(!pack || !features.plans&&!canUse(pack,rights.plan,rights.matrix))continue
      const project=generate?.({item:pack,locale:lang,kind:'infographic',style},0,slot)?.project
      if(generate&&!project)continue
      const name=fr?french:en
      list.push({id:'guide-'+key,kind:'Guides',name,pack,project,title:project?.pages[0][lang].title??name,
        detail:pack.brand+' · '+(fr?'Guide illustré':'Illustrated guide')})
    }
    return list
  },[showPacks,generate,lang,fr,rights.plan,rights.matrix])
  const normalize=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase()
  const query=normalize(term.trim())
  const matches:InfoCard[]=[...builders,...guides].filter(({kind,name,detail,title})=>(!type||type===kind)&&
    normalize(name+' '+detail+' '+title).includes(query))
  function proof({project,title}:InfoCard,scale:number) {
    return project?<Preview p={project.pages[0]} format={project.format} lang={lang}
      description={title} scale={scale}/>:<small>{fr?'Chargement…':'Loading…'}</small>
  }
  const rule=({kind,pack}:InfoCard)=>pack?'template.guide.'+pack.name:'template.builder.'+kind
  function apply(card:InfoCard,close:()=>void) {
    const {kind,project,pack}=card
    if(!project)return null
    if(!can('projects.write'))return <small>{fr?'Aperçu uniquement':'Preview only'}</small>
    return <button type="button" className="sb dark" onClick={()=>{
      if(!rights.requireAccess(rule(card)))return
      if(pack&&(!canUse(pack,rights.plan,rights.matrix)||project.pages.length>rights.pages)){
        if(features.plans){close();plan()}
        return
      }
      close()
      if(kind==='Guides')open(project)
      else choose(kind)
    }}>{fr?'Utiliser le modèle':'Use template'} <ArrowRight size={16}/></button>
  }
  return <StarterGallery
    className="sv-info"
    title={fr?'Modèles d’infographie':'Infographic templates'}
    search={{label:fr?'Rechercher un modèle':'Search templates',term,set}}
    filters={<>
      <GalleryFilter label={fr?'Type d’infographie':'Infographic type'} value={type} set={filter}
        options={[['',fr?'Tous les types':'All types'],...builders.map(c=>[c.kind,c.name] as const),
          ...(guides.length?[['Guides',fr?'Guides illustrés':'Illustrated guides'] as const]:[])]}/>
      <button type="button" className="sb sv-build" onClick={()=>choose()}>
        <ClipboardPaste size={17}/> {fr?'À partir du texte':'Build from text'}
      </button>
    </>}
    clear={()=>{filter('');set('')}}
    items={matches} access={item=>item.pack?[rule(item),'tool.graphics','pack.'+item.pack.name]:rule(item)}
    identify={item=>item.id}
    name={item=>item.name}
    summary={item=>item.detail}
    thumbnail={item=>proof(item,.32)}
    preview={(item,expanded)=>proof(item,expanded?1:.56)}
    details={({project,title})=>project&&<small>{title} · {formatInfo(project.format).slice(0,2).join(' × ')} px</small>}
    actions={apply}
  />
}
