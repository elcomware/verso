import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Globe,
  HardDrive,
  LoaderCircle,
  Search,
} from 'lucide-react'
import { desktop, openDesktopURL, studioFetch } from '../../adapters/platform'
import { Dialog } from '../../ui/UI'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { PreviewActions } from '../plans/PreviewActions'
import { stock } from '../catalog/Art'
import { prepareImage } from './mediaFiles'
import { decodeFile } from './recordingLibrary'
import { included, photoAccess, type ProviderRights } from './mediaStore'
import { jpegSource } from '../catalog/catalog'
import './stock.css'

type Source = { id: string; name: string; website: string; enabled: boolean; licenses: string[] }
type Item = {
  id: string
  title: string
  author: string
  source: string
  sourceUrl: string
  license: string
  licenseUrl: string
  attribution: string
  thumbnail: string
  width: number
  height: number
}
type SourceResult = {
  id: string
  count: number
  status: 'ok' | 'error' | 'unavailable'
  message?: string
}
type Results = {
  items: Item[]
  page: number
  more: boolean
  warnings: string[]
  sources?: SourceResult[]
}
class MediaError extends Error {
  constructor(
    message: string,
    readonly sources?: SourceResult[],
  ) {
    super(message)
  }
}
export type Download = { rights: ProviderRights; original: boolean; image: Awaited<ReturnType<typeof prepareImage>> }
type Props = {
  onPick: (url: string, attribution: string, title?: string, provider?: Download) => void | Promise<void>
  close: () => void
  initialQuery?: string
  initialSource?: string
  inline?: boolean
  onUse?: Props['onPick']
  onIncluded?: (url:string,name:string,key:string)=>void|Promise<void>
  onOffline?: () => void
  onGenerate?: (query:string) => void
}
const choices = {
  all: 'All licences',
  public: 'Public domain / CC0',
  by: 'CC BY',
  stock: 'Stock licences',
}
const ideas = [
  ['valley', 'Landscape'],
  ['clay', 'Artisan'],
  ['chair', 'Design'],
  ['facade', 'Architecture'],
  ['hero', 'Coast'],
  ['petal', 'Flowers'],
]
const origins = [
  'www.artic.edu',
  'www.flickr.com',
  'flickr.com',
  'commons.wikimedia.org',
  'creativecommons.org',
  'www.pexels.com',
  'pixabay.com',
  'openverse.org',
  'stocksnap.io',
  'wordpress.org',
]

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await studioFetch('/api/media/' + path, { cache: 'no-store', ...init })
  if (!res.ok) {
    const details = await res.json().catch(() => null)
    throw new MediaError(
      details?.error || 'Could not load photos. Check your connection.',
      details?.sources,
    )
  }
  return res.json()
}

// The search service and the site hosting the original may differ.
function originName(item: Item) {
  if (item.source !== 'openverse') return ''
  try {
    const host = new URL(item.sourceUrl).hostname
    if (host === 'stocksnap.io') return 'StockSnap'
    if (host === 'wordpress.org') return 'WordPress Photo Directory'
    if (host === 'commons.wikimedia.org') return 'Wikimedia Commons'
    if (host === 'www.flickr.com' || host === 'flickr.com') return 'Flickr'
  } catch {
    /* An invalid source URL will be rendered as plain text. */
  }
  return ''
}

export function Reference({ href, children }: { href: string; children: ReactNode }) {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return <span>{children}</span>
  }
  if (url.protocol !== 'https:' || !origins.includes(url.host) || url.username || url.password)
    return <span>{children}</span>
  return (
    <a
      href={url.href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => {
        if (!desktop) return
        e.preventDefault()
        void openDesktopURL(url.href)
          .catch(() => {
            window.prompt('Copy the source link', url.href)
          })
      }}
    >
      {children}
      <ArrowUpRight size={12} />
    </a>
  )
}

// Check access before mounting a provider picker. Policy changes while a
// search is open must also hide the old results and stop new requests.
export function OnlineMediaNotice({ close, onOffline, inline }: Pick<Props, 'close' | 'onOffline' | 'inline'>) {
  const rights = usePolicy()
  const { fr } = rights
  const available = features.plans && rights.eligible('assets.online').join(', ')
  const title = fr ? 'Recherche de médias en ligne' : 'Online media search'
  const body = (
    <div className="sk-plan" lang={fr ? 'fr' : 'en'}>
      <p role="status">
        {available
          ? fr ? 'La recherche en ligne est incluse dans les offres ' + available + '.'
            : 'Online search is included with ' + available + '.'
          : fr ? 'La recherche en ligne est indisponible.' : 'Online search is unavailable.'}
      </p>
      {available && <PreviewActions access="assets.online" fr={fr}>
        <button type="button" className="sb dark" onClick={()=>rights.requireAccess('assets.online')}>
          {fr ? 'Rechercher en ligne' : 'Search online'}
        </button>
      </PreviewActions>}
      {onOffline
        ? <button type="button" className="sb" onClick={onOffline}>
            <HardDrive size={16} /> {fr ? 'Parcourir cet appareil' : 'Browse this device'}
          </button>
        : <button type="button" className="sb" onClick={close}>
            {fr ? 'Retour au modèle' : 'Back to template'}
          </button>}
    </div>
  )
  return inline ? body : <Dialog title={title} close={close} width={460}>{body}</Dialog>
}

export function Stock(props: Props) {
  const rights = usePolicy()
  return rights.enabled('assets.online') ? <ImageSearch {...props} /> : <OnlineMediaNotice {...props} />
}

function ImageSearch({
  onPick,
  close,
  initialQuery = '',
  initialSource = 'all',
  inline = false,
  onUse,
  onIncluded,
  onOffline,
  onGenerate,
}: Props) {
  const rights=usePolicy()
  const { fr }=rights
  const t=(en:string,french:string)=>fr?french:en
  const [fallback,selectFallback]=useState('')
  const current=useRef(rights)
  current.current=rights
  const [sources, setSources] = useState<Source[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState(() => initialQuery.trim().slice(0, 100))
  const [chosen, setChosen] = useState<string[] | null>(() =>
    !initialSource || initialSource === 'all' ? null : initialSource.split(','),
  )
  const [collapsed, collapse] = useState(false)
  const [detail, inspect] = useState(false)
  const [failures, setFailures] = useState<SourceResult[]>([])
  const [license, setLicense] = useState('all')
  const [orientation, setOrientation] = useState('any')
  const [result, setResult] = useState<Results>()
  const [selected, setSelected] = useState<Item>()
  const [busy, setBusy] = useState<'search' | 'import' | ''>('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [load, setLoad] = useState(0)
  const controller = useRef<AbortController | null>(null)
  const credit = useRef<HTMLTextAreaElement>(null)
  const top = useRef<HTMLDivElement>(null)
  const inspector = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!window.matchMedia('(pointer:coarse)').matches) field.current?.focus()
  }, [])
  const pexels = sources.find((s) => s.id === 'pexels')?.enabled
  const pixabay = sources.find((s) => s.id === 'pixabay')?.enabled
  const available = sources.filter((s) => s.enabled)
  const enabled = available.filter((s) => chosen === null || chosen.includes(s.id))
  const active = enabled.filter((s) => license === 'all' || s.licenses.includes(license))
  const allOn = available.length > 0 && available.length === enabled.length
  const source = allOn && !pexels && !pixabay ? 'all' : enabled.map((s) => s.id).join(',')
  const canSearch = active.length > 0 && !loading
  function selectSources(next: string[] | null) {
    setChosen(next)
    collapse(false)
    if (next !== null && !available.some((s) => next.includes(s.id) && s.licenses.includes(license)))
      setLicense('all')
    reset()
  }
  function toggleSource(id: string) {
    const ids = enabled.map((s) => s.id)
    selectSources(ids.includes(id) ? ids.filter((s) => s !== id) : [...ids, id])
  }
  const provider = (id: string) => sources.find((s) => s.id === id)?.name || id
  function byline(item: Item) {
    const origin = originName(item)
    return origin ? origin + ' via ' + provider(item.source) : provider(item.source)
  }
  function sourceSummary(s: Source) {
    if (!s.enabled) return { label: 'API key required', state: 'locked' }
    if (!enabled.includes(s)) return { label: 'Not selected', state: 'idle' }
    if (!active.includes(s)) return { label: 'Licence excluded', state: 'idle' }
    if (busy === 'search') return { label: 'Searching…', state: 'loading' }
    const row = (result?.sources ?? failures).find((x) => x.id === s.id)
    const legacyWarning =
      !row && result?.warnings?.find((w) => w.toLowerCase().includes(s.name.toLowerCase()))
    if (row && row.status !== 'ok')
      return {
        label: row.status === 'unavailable' ? 'Unavailable' : 'Search failed',
        state: 'error',
        note: row.message,
      }
    if (legacyWarning) return { label: 'Unavailable', state: 'error', note: legacyWarning }
    if (!result) return { label: 'Selected', state: 'ready' }
    const count = row?.count ?? result.items.filter((i) => i.source === s.id).length
    return { label: count + (count === 1 ? ' image' : ' images'), state: 'ok' }
  }
  useEffect(() => {
    let active = true
    setLoading(true)
    request<{ sources: Source[] }>('sources')
      .then((v) => {
        if (active) {
          const options=v.sources.filter(s=>s.enabled)
          setSources(options)
          if(!initialSource||initialSource==='all'){
            const standard=options.filter(v=>v.id!=='pixabay'&&v.id!=='pexels')
            if(standard.length!==options.length)setChosen(standard.map(v=>v.id))
          }
        }
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      controller.current?.abort()
    }
  }, [load])
  function reset() {
    inspect(false)
    setFailures([])
    setError('')
    setCopied(false)
    setSelected(undefined)
    setResult(undefined)
  }
  function dismiss() {
    controller.current?.abort()
    close()
  }
  const failed = (result?.sources ?? failures).filter((s) => s.status === 'error')
  const failedIds = failed.map((s) => s.id)
  const noPreviews = failed.length > 0 && !result?.items.length
  async function find(text: string, page = 1, retry = false) {
    const q = text.trim()
    if (!q || busy || !canSearch) return
    const abort = new AbortController()
    controller.current = abort
    setQuery(q)
    setError('')
    if (!retry) {
      inspect(false)
      setFailures([])
      setResult(undefined)
      setSelected(undefined)
      setCopied(false)
    }
    setBusy('search')
    // Keep page sizes aligned with the original multi-source search.
    const subset = retry && page === 1 && failedIds.length > 0 && failedIds.length < active.length
    const params = new URLSearchParams({
      q, page: String(page), source: subset ? failedIds.join(',') : source, license, orientation,
    })
    try {
      const data = await request<Results>('search?' + params.toString(), { signal: abort.signal })
      if (abort.signal.aborted) return
      collapse(true)
      if (retry && result) {
        const keep = result.items
        const urls = new Set(keep.map((i) => i.sourceUrl))
        const additions = data.items.filter((i) => !urls.has(i.sourceUrl))
        const items = [...keep, ...additions]
        const sources = (result.sources ?? []).map((previous) => {
          const row = data.sources?.find((r) => r.id === previous.id)
          const count = items.filter((item) => item.source === previous.id).length
          return count ? { ...previous, count, status: 'ok' as const, message: '' } : row ?? previous
        })
        setResult({ ...result, items, sources, warnings: [], more: result.more || data.more })
        setSelected(selected ?? items[0])
      } else {
        setResult(data)
        setSelected(data.items[0])
        if (top.current) top.current.scrollTop = 0
      }
    } catch (e) {
      if (!abort.signal.aborted) {
        if (retry && result?.items.length) {
          setError('No additional previews loaded. You can still use the images below.')
          return
        }
        collapse(false)
        setError((e as Error).message)
        setFailures(
          e instanceof MediaError && e.sources?.length
            ? e.sources
            : active.map((s) => ({ id: s.id, status: 'error', count: 0 })),
        )
      }
    } finally {
      if (!abort.signal.aborted) setBusy('')
    }
  }
  async function useImage(accept:Props['onPick']) {
    if (!selected || busy || !rights.requireAccess('assets.online')) return
    const abort = new AbortController()
    controller.current = abort
    setError('')
    setBusy('import')
    try {
      const data = await request<Item & { dataUrl: string; originalData?: string }>('import', {
        method: 'POST',
        signal: abort.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: selected.id }),
      })
      if (abort.signal.aborted) return
      const {source, sourceUrl, author, license, licenseUrl} = selected
      if (data.id !== selected.id || data.source !== source || data.sourceUrl !== sourceUrl ||
          data.author !== author || data.license !== license || data.licenseUrl !== licenseUrl ||
          data.attribution !== selected.attribution || !data.dataUrl.startsWith('data:image/jpeg;base64,'))
        throw Error(t('Photo or terms changed. Search again.', 'Photo ou conditions modifiées. Relancez la recherche.'))
      // The host decodes the bounded original and strips metadata for the project.
      // Older hosts only return the rendition; do not identify it as an original.
      const display = await prepareImage(decodeFile(data.dataUrl.slice(23), 'image/jpeg', 'image'))
      if (display.format !== 'JPEG' || Math.max(display.width,display.height) > 1920)
        throw Error(t('Unsupported preview', 'Aperçu non pris en charge'))
      const image = data.originalData
        ? await prepareImage(decodeFile(data.originalData, 'image/jpeg', 'image')) : display
      if (!['PNG','JPEG'].includes(image.format) || image.width * image.height > 16_000_000)
        throw Error(t('Unsupported image', 'Image non prise en charge'))
      if (abort.signal.aborted || !current.current.requireAccess('assets.online')) return
      await accept(data.dataUrl, data.attribution, data.title || selected.title, {
        original: !!data.originalData, image, rights: {source, sourceUrl, author, license, licenseUrl, commercialUse:'verify', redistribution:'verify'},
      })
      if (!inline && !abort.signal.aborted) close()
    } catch (e) {
      if (!abort.signal.aborted) setError((e as Error).message)
    } finally {
      if (!abort.signal.aborted) setBusy('')
    }
  }
  async function useIncluded(src: string, name: string, key:string) {
    const allowed=()=>photoAccess(key).every(id=>current.current.requireAccess(id))
    if (busy||!allowed()) return
    setBusy('import')
    try {
      const url=await jpegSource(src)
      if(!allowed())return
      if(onIncluded)await onIncluded(url,name,key)
      else await onPick(url, '', name)
      if (!inline) close()
    } catch {
      setError('Could not add this photo. Choose a different image.')
    } finally {
      setBusy('')
    }
  }
  async function copy() {
    if (!selected) return
    try {
      await navigator.clipboard.writeText(selected.attribution)
      setCopied(true)
    } catch {
      credit.current?.focus()
      credit.current?.select()
      if (document.execCommand('copy')) setCopied(true)
      else setError('Select and copy the image credit below.')
    }
  }
  const offline = onOffline && (
    <button
      type="button"
      className="sk-local"
      onClick={() => {
        controller.current?.abort()
        onOffline()
      }}
    >
      <HardDrive size={16} />
      {t('Browse on device','Parcourir cet appareil')}
    </button>
  )

  const notes = failed.length
    ? failed.map((row) => provider(row.id) + ' · ' + (row.message || 'Unavailable'))
    : result?.sources?.length ? [] : Array.from(new Set(result?.warnings ?? []))
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  const score = (photo: (typeof included)[number]) => terms.filter((term) =>
    [photo.name, photo.category, photo.tags].join(' ').toLowerCase().includes(term),
  ).length
  const suggestions = noPreviews
    ? [...included].sort((a, b) => score(b) - score(a)).slice(0, 3)
    : []
  const suggestion = suggestions.find(photo=>photo.id===fallback)??suggestions[0]
  function showPreview(){
    inspect(true)
    requestAnimationFrame(() => {
      const box = inspector.current
      if (box && (inline || (box.parentElement?.offsetWidth ?? 0) <= 665)) {
        box.scrollIntoView({ block: (box.parentElement?.offsetWidth ?? 0) > 665 ? 'nearest' : 'start' })
        box.focus({ preventScroll: true })
      }
    })
  }
  function backToResults(){
    inspect(false)
    const card = top.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
    requestAnimationFrame(() => {
      card?.scrollIntoView({ block: 'center' })
      card?.focus({ preventScroll: true })
    })
  }
  const back = (
    <button type="button" className="sk-back" onClick={backToResults}>
      <ChevronLeft size={15} /> {t('Back to results','Retour aux résultats')}
    </button>
  )
  const readyLabel = loading
    ? t('Getting image sources…','Chargement des sources…')
    : !available.length
      ? t('Image sources unavailable','Sources indisponibles')
      : !enabled.length
        ? t('Choose at least one available source.','Sélectionnez au moins une source.')
        : enabled.length + t(' of ',' sur ') + available.length + t(' available sources selected',' sources sélectionnées')
  const body = (
    <div className={'stock-picker' + (inline ? ' sk-inline' : '')}
      onKeyDown={event=>{
        if(inline&&detail&&event.key==='Escape'){
          event.stopPropagation()
          event.preventDefault()
          backToResults()
        }
      }}>
      <div className="sk-heading" data-loaded={!!result?.items.length&&!notes.length&&!error}>
        <div>
          <h3>
            <Globe size={17} />{' '}{t('Search online','Recherche en ligne')}
          </h3>
          <small role="status">{readyLabel}</small>
        </div>
        {(!inline || error || !!notes.length || (!result?.items.length && !!result)) && offline}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void find(query)
        }}
      >
        <fieldset disabled={!!busy}>
          <button
            className="sk-toggle"
            type="button"
            aria-expanded={!collapsed}
            onClick={() => collapse(!collapsed)}
          >
            <Globe size={16} />
            <span>{enabled.length === 1 ? enabled[0].name : 'Sources (' + enabled.length + ')'}</span>
            <b>{collapsed ? 'Change' : 'Hide'}</b>
          </button>
          <div className="sk-sources" data-collapsed={collapsed} role="group" aria-label="Image sources">
            {sources.length > 0 && (
              <label className="sk-source sk-all">
                <input data-access="action.media.all_available_sources"
                  type="checkbox"
                  aria-label="All available sources"
                  ref={(el) => {
                    if (el) el.indeterminate = !allOn && enabled.length > 0
                  }}
                  checked={allOn}
                  disabled={!available.length}
                  onChange={() => selectSources(allOn ? [] : null)}
                />
                <span>All available sources</span>
              </label>
            )}
            {sources.map((s) => {
              const info = sourceSummary(s)
              return (
                <label key={s.id} className="sk-source" data-state={info.state} title={info.note}>
                  <input
                    type="checkbox"
                    aria-label={s.name}
                    disabled={!s.enabled}
                    checked={enabled.includes(s)}
                    onChange={() => toggleSource(s.id)}
                  />
                  <span>
                    {s.name}
                    <small>{info.label}</small>
                  </span>
                </label>
              )
            })}
          </div>
          <div className="sk-field">
            <Search size={16} />
            <input
              ref={field}
              type="search"
              aria-label="Search images"
              placeholder="Search free images"
              value={query}
              maxLength={100}
              onChange={(e) => {
                setQuery(e.target.value)
                reset()
              }}
            />
          </div>
          <button className="sb dark" type="submit" disabled={!canSearch || !query.trim()}>
            {busy === 'search' ? (
              <>
                <LoaderCircle size={16} />
                Searching…
              </>
            ) : (
              t('Search','Rechercher')
            )}
          </button>
          <div className="sk-options">
            <select data-access="action.media.orientation"
              aria-label="Orientation"
              value={orientation}
              onChange={(e) => {
                setOrientation(e.target.value)
                reset()
              }}
            >
              <option value="any">{t('Any orientation','Toute orientation')}</option>
              <option value="landscape">{t('Landscape','Paysage')}</option>
              <option value="portrait">Portrait</option>
              <option value="square">{t('Square','Carré')}</option>
            </select>
            <select
              aria-label="Licence"
              value={license}
              onChange={(e) => {
                setLicense(e.target.value)
                reset()
              }}
            >
              {Object.entries(choices)
                .filter(([id]) => id === 'all' || enabled.some((s) => s.licenses?.includes(id)))
                .map(([id, text]) => (
                  <option key={id} value={id}>
                    {text}
                  </option>
                ))}
            </select>
          </div>
        </fieldset>
      </form>
      <div className="sk-meta">
        <small>{t('Search sends your words and filters to selected sources.','La recherche envoie vos mots et filtres aux sources sélectionnées.')}</small>
        {onGenerate&&query.trim()&&<button data-access="ai" className="sb small" type="button" onClick={()=>onGenerate(query)}>{t('Generate from this search','Générer à partir de cette recherche')}</button>}
        {result && (
          <small role="status">
            {result.items.length} {result.items.length === 1 ? 'image' : 'images'} on page {result.page}
          </small>
        )}
      </div>
      {error && (
        <div role="alert" className="sk-alert">
          {error}{' '}
          {!sources.length && (
            <button
              className="sb small"
              onClick={() => {
                setError('')
                setLoad((n) => n + 1)
              }}
            >
              Retry
            </button>
          )}
        </div>
      )}
      {notes.length > 0 && (
        <div className="sk-recovery" role="status">
          {notes.length === 1 ? (
            <span>{notes[0]}</span>
          ) : (
            <details>
              <summary>{notes.length} sources couldn’t load images</summary>
              {notes.map((note) => <div key={note}>{note}</div>)}
            </details>
          )}
          <button type="button" className="sb small" disabled={!!busy || !canSearch}
            onClick={() => find(query, result?.page || 1, true)}>
            {busy === 'search' ? t('Retrying…','Nouvel essai…') : t('Retry failed sources','Réessayer les sources indisponibles')}
          </button>
        </div>
      )}
      {suggestion && (
        <section className="sk-included">
          <h3>{t('Included on this device','Inclus sur cet appareil')}</h3>
          <small>{t('Choose a built-in photo to keep working offline.','Choisissez une photo intégrée pour continuer hors ligne.')}</small>
          <div className="sk-body" data-detail={detail}>
            <div className="sk-grid" ref={top} role="group" aria-label={t('Photos included on this device','Photos incluses sur cet appareil')}>
              {suggestions.map((photo) => (
                <button key={photo.id} disabled={!!busy} type="button" aria-pressed={photo===suggestion}
                  onClick={()=>{selectFallback(photo.id);showPreview()}}>
                  <img src={photo.src} alt="" /><strong>{photo.name}</strong>
                </button>
              ))}
            </div>
            <div className="sk-inspect" ref={inspector} role="region" tabIndex={-1} aria-label={t('Selected image','Image sélectionnée')}>
              {back}
              <img src={suggestion.src} alt={suggestion.name}/>
              <strong>{suggestion.name}</strong>
              <small>{suggestion.collection} · {suggestion.category}</small>
              <PreviewActions access={photoAccess('photo.studio-'+suggestion.id)} fr={fr}>
                <button type="button" className="sb dark" disabled={!!busy}
                  onClick={()=>useIncluded(suggestion.src,suggestion.name,'photo.studio-'+suggestion.id)}>
                  {t('Use image','Utiliser l’image')}
                </button>
              </PreviewActions>
            </div>
          </div>
        </section>
      )}
      {busy === 'search' && !result?.items.length ? (
        <div role="status" className="sk-working">
          Searching {active.map((s) => s.name).join(', ')}…
        </div>
      ) : !result ? noPreviews ? null : (
        <div className="sk-start">
          <h3>Popular searches</h3>
          <div className="sk-ideas">
            {ideas.map(([id, name]) => (
              <button key={id} disabled={!!busy || !canSearch} onClick={() => find(name)}>
                <img src={stock[id]} alt="" />
                <strong>{name}</strong>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="sk-body" data-detail={detail}>
            {result.items.length ? (
              <div ref={top} className="sk-grid">
                {result.items.map((item) => (
                  <button
                    key={item.id}
                    title={item.title+' · '+byline(item)}
                    aria-label={item.title+' · '+byline(item)+' · '+(item.author||t('Creator unknown','Auteur inconnu'))+' · '+item.license}
                    aria-pressed={selected?.id === item.id}
                    disabled={!!busy}
                    onClick={() => {
                      setSelected(item)
                      showPreview()
                      setCopied(false)
                      setError('')
                    }}
                  >
                    <img src={item.thumbnail} alt={item.title} />
                    {inline && !detail && <span className="sk-preview-action" aria-hidden="true"><ArrowUpRight size={17}/></span>}
                    <div className="sk-origin">
                      <b title={byline(item)}>{originName(item)||provider(item.source)}</b>
                      <small>
                        {item.author || t('Creator unknown','Auteur inconnu')} · {item.license}
                      </small>
                    </div>
                    {selected?.id === item.id && (!inline||detail) && (
                      <span>
                        <Check size={13} />
                      </span>
                    )}
                  </button>
                ))}
              </div>
            ) : noPreviews ? null : (
              <p role="status">
                No usable matches. Try another subject, a different source or fewer filters.
              </p>
            )}
            {selected && (!inline||detail) && (
              <div
                className="sk-inspect"
                ref={inspector}
                tabIndex={-1}
                aria-label={t('Selected image','Image sélectionnée')}
                role="region"
              >
                {back}
                <img src={selected.thumbnail} alt={selected.title} />
                <strong>{selected.title}</strong>
                <div>
                  <Reference href={selected.sourceUrl}>{byline(selected)}</Reference>
                </div>
                <div>{selected.author || t('Creator unknown','Auteur inconnu')}</div>
                <div>
                  <Reference href={selected.licenseUrl}>{selected.license}</Reference> · {selected.width}{' '}
                  × {selected.height} px
                </div>
                <div className="sk-copy">
                  {t('Photo credit','Crédit photo')}
                  <button aria-label={t('Copy attribution','Copier le crédit')} className="iconbtn" onClick={copy}>
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                  </button>
                </div>
                <textarea data-access="action.media.photo_credit"
                  aria-label={t('Photo credit','Crédit photo')}
                  readOnly
                  rows={2}
                  ref={credit}
                  value={selected.attribution}
                />
                <small>
                  {selected.source === 'pixabay'
                    ? t('Use in a new creative design. Do not distribute the photo alone. Check brand and model permissions.', 'Utilisez la photo dans une création. Ne la distribuez pas seule. Vérifiez les autorisations des marques et des modèles.')
                    : t('Verify the rights at the source. Include required credit and state any changes when posting.', 'Vérifiez les droits à la source. Citez l’auteur et indiquez toute modification à la publication.')}
                </small>
                <PreviewActions access="assets.online" fr={fr}>
                  <button type="button" className="sb dark" disabled={!!busy} onClick={()=>useImage(onUse??onPick)}>
                    {busy==='import'?t('Importing…','Importation…'):t('Use image','Utiliser l’image')}
                  </button>
                </PreviewActions>
                {onUse && <button type="button" className="sb" disabled={!!busy} onClick={()=>useImage(onPick)}>
                  <Download size={15} />{t('Save to library','Enregistrer dans la bibliothèque')}
                </button>}
              </div>
            )}
          </div>
          {(result.page > 1 || result.more) && (
            <div className="sk-pages">
              <button
                className="iconbtn"
                disabled={!!busy || result.page === 1}
                aria-label="Previous results"
                onClick={() => find(query, result.page - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <span aria-live="polite">Page {result.page}</span>
              <button
                className="iconbtn"
                disabled={!!busy || !result.more}
                aria-label="Next results"
                onClick={() => find(query, result.page + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </>
      )}
      <div className="sk-disclosure">
        Image search uses <Reference href="https://openverse.org/">Openverse</Reference>. No endorsement
        or certification by Openverse.{' '}
        {pexels && <Reference href="https://www.pexels.com/">Photos by Pexels</Reference>}{' '}
        {pixabay && <Reference href="https://pixabay.com/">Photos by Pixabay</Reference>}
      </div>
    </div>
  )
  return inline ? (
    body
  ) : (
    <Dialog title="Find free images" close={dismiss} width={920}>
      {body}
    </Dialog>
  )
}
