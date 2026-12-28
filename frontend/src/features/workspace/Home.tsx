import { patterns,patternDesign } from '../backgrounds/PatternDesigns'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { lazy, Suspense, useState, useEffect, useRef, type ReactNode } from 'react'
import { copyDoc, customSizes, lockedCount, photoLocked, withStockPhoto } from '../catalog/personalTemplate'
import {
  ArrowRight,
  Building2,
  ChevronDown,
  SwatchBook,
  FolderClosed,
  Settings2,
  Bookmark,
  Globe2,
  ClipboardPaste,
  ChevronLeft,
  ChevronRight,
  Image,
  Ratio,
  Languages,
  Maximize2,
  Plus,
} from 'lucide-react'
import type { Nav } from '../../app/types'
import { Art, gallery, covers } from '../catalog/Art'
import { Dialog } from '../../ui/UI'
import { type Summary, type Project, type Platform, type Format, type Locale, formats, formatInfo } from '../projects/model'
import { request, type PreviewLookup } from '../projects/project'
import { Preview } from '../rendering/Preview'
import { buildDesign } from '../catalog/catalog'
import { platforms, createProject } from '../projects/model'
import { EditorialLayouts } from '../catalog/EditorialLayouts'
import { editorialMatches, reflowEditorial } from '../catalog/EditorialData'
import { Badge, suggestedFormat, targetOf } from '../publishing/PlatformPicker'
import { Stock } from '../media/Stock'
import { GalleryBar, GalleryFilter, GalleryReset } from '../creation/CreationModes'
import './home.css'

type Props = {
  defaultLocale?: Locale
  go: Nav
  projects: Summary[]
  previewOf?: PreviewLookup
  open: (p: Project) => void
  start: (id: string, f?: Format, l?: Locale, platform?: Platform) => void
  workspace: string
  workspaceName: string
  switchWorkspace?: () => void
  addWorkspace?: () => void
  username: string
  notify: (msg: string) => void
}
// Card previews never stand in for editable documents. Only the selected
// personal template needs its entire project in memory for live reflow.
type Cover = Pick<Project, 'locale' | 'format' | 'pages'>
function useRecent(inputs: Summary[], selected?: string, previewOf?: PreviewLookup, workspace = '') {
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
            pages: p.pages.slice(0, 1),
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
  }, [key, selected, previewOf, workspace])
  return { docs, active: active?.id === selected ? active : undefined }
}
export function useSaved(workspace: string, notify: Props['notify']) {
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
export function Home({
  go, workspaceName, switchWorkspace, addWorkspace, username, children,
}: Props & {children?: ReactNode}) {
  const {fr} = usePolicy()
  const date = new Date()
  const greeting = fr ? (date.getHours() < 18 ? 'Bonjour' : 'Bonsoir')
    : 'Good ' + (date.getHours() < 12 ? 'morning' : date.getHours() < 18 ? 'afternoon' : 'evening')
  return (
    <div className="sh-home sv-home">
      <div className="sx sh-top">
        <div>
          <div className="slabel">
            {date.toLocaleDateString(fr ? 'fr-FR' : 'en-GB', {
              weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
            })}
          </div>
          <h1>{greeting}{username ? ', ' + username.split(' ')[0] : ''}</h1>
        </div>
        <span className="spacer" />
        <button type="button" className="sb" onClick={() => go('projects')}>
          <FolderClosed />{fr?'Mes projets':'My projects'}
        </button>
        <button type="button" className="sb dark" onClick={() => go('create')}>
          <Plus />{fr?'Nouveau contenu':'New content'}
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
      {children || <section className="sv-overview">
        <h2>{fr ? 'Votre espace' : 'Your workspace'}</h2>
        <button className="sb" onClick={() => go('media')}>
          <Image />{fr ? 'Médiathèque' : 'Media library'}
        </button>
        <button className="sb" onClick={() => go('settings')}>
          <Settings2 />{fr ? 'Préférences' : 'Workspace settings'}
        </button>
      </section>}
    </div>
  )
}

type Card = { id: string; name: string; category: string; count: number; kind: string; custom?: boolean }
const cards: Card[] = gallery.filter(([, , category]) => features.video || category !== 'Video').map(([id, name, category, count]) => ({
  id,
  name,
  category,
  count,
  kind: ['film', 'running'].includes(id) ? 'Video' : count > 1 ? 'Carousel' : 'Image',
}))
const patterned:Card[]=patterns.map(({id,name})=>({id,name,category:'Patterns',count:1,kind:'Image'}))
cards.splice(1,0,patterned[0])
cards.splice(4,0,patterned[1])
cards.push(...patterned.slice(2))
const subjects:Record<string,string>={
  Fashion:'Mode',Event:'Événement',Collection:'Collection',Product:'Produit',Video:'Vidéo',
  Travel:'Voyage',Editorial:'Édition',Beauty:'Beauté',Craft:'Artisanat',Dining:'Gastronomie',
  Business:'Entreprise',Patterns:'Motifs','My content':'Mon contenu',
}
const collections = [
  ['All templates','Tous les modèles'], ['My templates','Mes modèles'],
  ['Brand templates','Modèles de marque'], ['Patterns','Motifs'],
]
const Ideas=features.packs ? lazy(()=>import('../composition/Ideas')) : null
const IndustryLibrary=features.packs ? lazy(()=>import('../packs/IndustryLibrary')) : null

export function Templates({ account, projects = [], previewOf, open, start, workspace, notify, defaultLocale = 'en', carouselOnly, posterOnly, builder }: Props & {account:()=>void; carouselOnly?:boolean; posterOnly?:boolean; builder?:()=>void}) {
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
    category: 'My content',
    count: 0,
    kind: 'Project',
    custom: true,
  }))
  const includesBrand = (card: Card) => ['coast', 'film', 'forma', 'sound', 'neroli'].includes(card.id)
  const rights = usePolicy()
  const library=rights.enabled('video')?cards:cards.filter(c=>c.category!=='Video')
  const fr = rights.fr
  const generator = !!Ideas && rights.enabled('packs') && rights.enabled('tool.graphics')
  const [collection, switchCollection] = useState(posterOnly && generator ? 'ideas' : 'visual')
  const ideasOnly = generator && collection==='ideas'
  const singleFormat = carouselOnly || posterOnly
  const industries = !singleFormat && !!IndustryLibrary && rights.enabled('packs')
  const industryOnly = industries && collection==='industry'
  const canBrowseEditorial = !singleFormat && rights.enabled('collection.editorial')
  const editorialOnly = canBrowseEditorial && collection==='editorial'
  const visualOnly = !ideasOnly && !industryOnly && !editorialOnly
  const source = !visualOnly ? [] : only
    ? [...library, ...master].filter((c) => saved.includes(c.id))
    : tab === 3 ? patterned : tab === 1
      ? master
      : tab === 2
        ? library.filter(includesBrand)
        : library
  const categories = [...new Set(source.filter(c=>!singleFormat || c.kind===(posterOnly?'Image':'Carousel')).map(c=>c.category))]
  const subject = categories.includes(category) ? category : ''
  const all = source.filter(
    (c) =>
      (!singleFormat || c.kind === (posterOnly?'Image':'Carousel')) &&
      (genre === 'All formats' || c.kind === genre) &&
      (!subject || c.category === subject) &&
      (
        c.name +
        ' ' +
        c.category + ' ' + (fr ? subjects[c.category] ?? '' : '') +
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
  const brief = current?.category === 'Patterns' && patterns.find(b => b.id === current.id)
  const blocked = brief && !rights.enabled('background.' + brief.style)
    ? (rights.fr ? 'Fond réservé · ' : 'Background · ') + rights.unlock('background.' + brief.style)
    : undefined
  const { docs, active: sourceDoc } = useRecent(
    shown.flatMap((c) => (c.custom ? projects.filter((p) => p.id === c.id) : [])),
    current?.custom ? current.id : undefined, previewOf, workspace,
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
      ? sourceDoc && sourceDoc.format !== format && import('../catalog/editions').then(({reflow}) => ({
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
        notify('Unable to duplicate this project.')
      }
  }
  const [w, h] = formatInfo(format)
  const editorialResults = editorialOnly && editorialMatches(term).length > 0
  const createEditorial = (pages: Project['pages']) =>
    open({
      ...createProject(),
      pages,
      name: pages[0][locale].title.replaceAll('\n', ' ').slice(0, 78),
      platform,
      format,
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
      notify('Unable to duplicate this project.')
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
      <GalleryBar title={posterOnly ? (fr?'Modèles d’affiches':'Poster templates') : carouselOnly ? (fr?'Modèles de carrousel':'Carousel templates') : (fr?'Bibliothèque de modèles':'Template library')}
        search={{label:ideasOnly?(posterOnly?(fr?'Ex. affiche pour une ONG':'Try vintage NGO poster'):(fr?'Ex. éducation, carrousel rétro':'Try vintage education carousel')):fr?'Rechercher un modèle':'Search templates',term,set:value=>{search(value);browse(0)}}}>
        {visualOnly&&<GalleryFilter label={fr?'Secteur ou thème':'Industry or subject'} value={subject}
          set={v=>{choose(v);browse(0)}} options={[['',fr?'Tous les thèmes':'All subjects'],
            ...categories.map(n=>[n,fr?subjects[n]??n:n] as const)]}/>}
        {visualOnly&&<button className="sb sh-bookmarks" title={fr?'Modèles enregistrés':'Saved templates'}
          aria-label={fr?'Enregistrés':'Saved'} aria-pressed={only} onClick={()=>{clear();star(!only)}}>
          <Bookmark fill={only?'currentColor':'none'}/>
        </button>}
        {builder && <button type="button" className="sb sv-build" onClick={builder}>
          <ClipboardPaste size={17}/> {fr?'À partir du texte':'Build from text'}
        </button>}
      </GalleryBar>
      <div className={current ? "sh-body" : "sh-body sh-full"}>
        <div className="sh-results">
          <div className="sh-find" data-compact={!!singleFormat}>
            {(generator||canBrowseEditorial||industries) && <div className="sv-library-switch" role="group" aria-label={fr?'Type de modèle':'Template type'}>
              {[['visual',fr?'Visuels':'Visuals'],
                ...(generator?[['ideas',fr?'Idées de création':'Design ideas']]:[]),
                ...(canBrowseEditorial?[['editorial',fr?'Modèles éditoriaux':'Editorial layouts']]:[]),
                ...(industries?[['industry',fr?'Secteurs':'Industries']]:[])].map(([value,label])=>
                <button key={value} type="button" aria-pressed={collection===value}
                onClick={()=>{
                  if(value===collection)return
                  switchCollection(value)
                  clear()
                  if(value==='ideas')search(term || subject)
                  select(0)
                  star(false)
                }}>
                {label}
              </button>)}
            </div>}
            {ideasOnly || industryOnly ? null : editorialOnly ? <>
              <label className="sv-language">
                <Languages size={16}/>
                <select aria-label={fr?'Langue du modèle':'Layout language'} value={locale} onChange={e=>language(e.target.value as Locale)}>
                  <option value="en">English</option><option value="fr">Français</option>
                </select>
              </label>
              {targetPicker}
            </> : <>
              {!singleFormat && <>
                <GalleryFilter label={fr?'Collection de modèles':'Template collection'} value={String(tab)}
                  set={value=>{clear();star(false);select(+value)}}
                  options={collections.map(([name,french],n)=>[String(n),fr?french:name] as const)}/>
                <GalleryFilter label={fr?'Filtrer par format':'Filter by format'} value={genre}
                  set={value=>{filter(value);browse(0)}}
                  options={['All formats', ...(tab===1&&!only ? ['Project'] :
                    ['Image','Carousel',...(rights.enabled('video')?['Video']:[]),...(only?['Project']:[])])]
                    .map(k=>[k,fr?({'All formats':'Tous les formats',Carousel:'Carrousel',Project:'Projet',Video:'Vidéo'} as Record<string,string>)[k]??k:k] as const)}/>
              </>}
            </>}
          </div>
          {ideasOnly && Ideas ? <Suspense fallback={<span role="status">{fr?'Chargement…':'Loading…'}</span>}>
            <Ideas reset={()=>search('')} query={term} locale={fr?'fr':locale} open={open} plan={account}
              fixed={posterOnly?'poster':carouselOnly?'carousel':undefined}/>
          </Suspense> : industryOnly && IndustryLibrary ? <Suspense fallback={<span role="status">{fr?'Chargement…':'Loading…'}</span>}>
            <IndustryLibrary query={term} clear={clear} locale={fr?'fr':locale} open={open} plan={account}/>
          </Suspense> : editorialOnly ? editorialResults ? (
            <EditorialLayouts term={term} format={format} locale={locale}
              apply={page=>createEditorial([page])} createSeries={createEditorial}/>
          ) : <GalleryReset fr={fr} clear={()=>search('')}/> : <>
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
          {!shown.length ? (
            <div className="sh-empty">
              <h2>
                {only && !saved.length
                  ? 'No saved templates yet'
                  : tab === 1 && !projects.length
                    ? 'Your projects appear here'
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
          </>}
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
