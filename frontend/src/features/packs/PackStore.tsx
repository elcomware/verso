import { buildAccess, inBuild } from '../plans/buildAccess'
import { features } from '../../app/release'
import { SectorResources } from './SectorResources'
import type { Article } from '../articles/articlePlan'

import { PackMovie } from './PackMovie'
import { categories, findStyle, requestedView, tagLine, viewName, type PackView } from './packDiscovery'
import { PackRecovery } from './PackRecovery'
import { Organisation } from '../teams/Organisation'
import { usePolicy } from '../../app/Policy'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  LockKeyhole,
  Search,
} from 'lucide-react'
import { campaigns, campaignProject, campaignVideo } from '../catalog/Campaigns'
import { formatInfo, type Format, type Locale, type Project } from '../projects/model'
import { mix } from '../brand/brand'
import { plans, type Plan } from '../plans/plans'
import { Preview } from '../rendering/Preview'
import { Dialog } from '../../ui/UI'
import {
  canUse,
  packs,
  packAssets,
  packRule,
  packProject,
  type PackAsset,
  type Collection,
} from '../catalog/guidedProjects'
import { PackDownloads, PackNavigation, type PackMode } from './PackDownloads'
import { PackOffers } from './PackOffers'
import './packStore.css'

// The photos, artwork recipes and layouts ship inside the app. Store only references
// per local account. Neither these preferences nor past installations grant access.
function readShelf(key?: string): string[] {
  if (!key) return []
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(rows) ? packs.filter((p) => rows.includes(p.name)).map((p) => p.name) : []
  } catch {
    return []
  }
}
export function usePackShelf(prefix?: string) {
  const installedKey = prefix && prefix + 'installed-v1'
  const savedKey = prefix && prefix + 'saved'
  const [installed, setInstalled] = useState(() => readShelf(installedKey))
  const [saved, setSaved] = useState(() => readShelf(savedKey))
  const [error, setError] = useState('')
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (!e.key || e.key === installedKey) setInstalled(readShelf(installedKey))
      if (!e.key || e.key === savedKey) setSaved(readShelf(savedKey))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [installedKey, savedKey])
  function toggle(name: string, action: 'bookmark' | 'install') {
    const install = action === 'install',
      key = install ? installedKey : savedKey
    if (!key) return setError('Local storage is unavailable in this workspace.')
    const rows = readShelf(key)
    const next = rows.includes(name) ? rows.filter((n) => n !== name) : [...rows, name]
    try {
      localStorage.setItem(key, JSON.stringify(next))
      if (install) setInstalled(next)
      else setSaved(next)
      setError('')
    } catch {
      setError('Could not update this device. Check your storage space and try again.')
    }
  }
  return { installed, saved, toggle, error, clear: () => setError('') }
}

type Props = {
  currentPlan: Plan
  previewPlan?: boolean
  plan: () => void
  open: (p: Project) => void
  guided: (p: Collection, m: 'quick' | 'info') => void
  editedDraft: (m: 'quick' | 'info') => string | undefined
  shelf: ReturnType<typeof usePackShelf>
}
const industryName = (name: string) => (name === 'Nonprofit' ? 'Nonprofit / NGO' : name)
const industries = [...new Set(packs.map((p) => p.sector))].sort()
const shelves = ['All packs', 'Installed', 'Saved'] as const
function proofStyle(pack: Collection) {
  return { backgroundColor: mix(pack.color, '#faf9f5', 0.84) }
}

function Proof({ pack, asset }: { pack: Collection; asset: PackAsset }) {
  const design = useMemo(() => packProject(pack, asset), [pack, asset])
  const { fr } = usePolicy()
  return <Preview p={design.pages[0]} format={design.format} lang={fr ? 'fr' : 'en'} scale={0.21} />
}

// Render the actual finished designs and defer off-screen canvases on phones.
function SeriesProof({ name, fr }: { name: string; fr: boolean }) {
  const series = useMemo(() => campaignProject(name, 'portrait', fr ? 'fr' : 'en'), [name, fr])
  return <>{series.pages.map(p =>
    <Preview key={p.id} p={p} format={series.format} lang={series.locale} scale={0.21} />)}</>
}
function Samples({ pack, asset }: { pack: Collection; asset: PackView }) {
  const { fr } = usePolicy()
  const ref = useRef<HTMLSpanElement>(null)
  const [shown, show] = useState(false)
  useEffect(() => {
    if (!('IntersectionObserver' in window)) {
      show(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          show(true)
          observer.disconnect()
        }
      },
      { rootMargin: '220px' },
    )
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  const pair: PackAsset[] =
    asset === 'Campaign series' || asset === 'Video' ? [] :
    asset === 'Carousel'
      ? ['Carousel', 'Artwork', 'Square post']
      : [asset, asset === 'Artwork' ? 'Infographic' : 'Artwork', 'Carousel']
  return (
    <span aria-hidden="true" ref={ref} className="pk-proof" style={proofStyle(pack)}>
      {shown && (pair.length ? pair.map((a) => <Proof pack={pack} asset={a} key={a} />) :
        <SeriesProof name={pack.name} fr={fr} />)}
      {asset === 'Video' && <span className="pk-film-label">▶ 14 s</span>}
    </span>
  )
}
function Filter({
  label,
  value,
  options,
  display = industryName,
  pick,
}: {
  label: string
  value: string
  options: readonly string[]
  display?: (name: string) => string
  pick: (s: string) => void
}) {
  return (
    <label className="pk-filter">
      <select aria-label={label} value={value} onChange={(e) => pick(e.target.value)}>
        {options.map((v) => (
          <option key={v} value={v}>
            {display(v)}
          </option>
        ))}
      </select>
      <ChevronDown />
    </label>
  )
}
const PackBoard = features.articles ? lazy(async () => ({ default: (await import('../articles/Articles')).Board })) : null

function PackDialog({
  item,
  initial,
  close,
  plan,
  currentPlan,
  previewPlan,
  open,
  guided,
  editedDraft,
  shelf,
}: Props & {
  item: Collection
  initial: PackView
  close: () => void
}) {
  const rights = usePolicy()
  const campaign = initial === 'Video' || initial === 'Campaign series'
  const [asset, select] = useState<PackAsset>(campaign ? 'Carousel' : initial)
  const [film, watch] = useState(initial === 'Video')
  const rule = packRule(item)
  const [index, page] = useState(0)
  const [series, chooseSeries] = useState(campaign)
  const [inverse, tone] = useState(false)
  const [format, resize] = useState<Format>('portrait')
  const [locale, language] = useState<Locale>(rights.fr ? 'fr' : 'en')
  const design = useMemo(
    () => series
      ? campaignProject(item.name, format, locale, inverse)
      : { ...packProject(item, asset), locale },
    [item, asset, series, format, locale, inverse],
  )
  const [w, h] = formatInfo(design.format),
    total = design.pages.length
  const allowed = canUse(item, currentPlan, rights.matrix)
  const coverEnabled =
    inBuild(currentPlan,rule) && rights.enabled('tool.templates') && rights.enabled('background.' + design.pages[0].style)
  const permitted =
    allowed &&
    rights.enabled('tool.templates') &&
    total <= rights.pages &&
    design.pages.every((p) => p.style === 12 || rights.enabled('background.' + p.style))
  function begin(video: boolean, cover = false) {
    if ((video && !rights.enabled('video')) || (cover ? !coverEnabled : !permitted)) return
    close()
    if (cover) {
      const first = design.pages[0]
      open({
        ...design,
        pages: [{ ...first, layers: first.layers?.filter((l) => l.id !== 'Sequence') }],
      })
    } else open(video ? campaignVideo(design) : design)
  }
  const active = shelf.installed.includes(item.name),
    saved = shelf.saved.includes(item.name)
  const [replaceDraft, confirm] = useState<string>()
  const target = asset === 'Carousel' ? 'quick' : asset === 'Infographic' ? 'info' : undefined
  function start() {
    if (!canUse(item, currentPlan, rights.matrix)) {
      close()
      plan()
      return
    }
    const existing = target && !replaceDraft && editedDraft(target)
    if (existing) return confirm(existing)
    close()
    if (target) guided(item, target)
    else open(design)
  }
  const [resources, browse] = useState(false)
  const [draft, write] = useState<Article>()
  if (draft && PackBoard) return <Suspense fallback={<span role="status">{rights.fr ? 'Ouverture…' : 'Opening…'}</span>}>
    <PackBoard workspace={item.brand} fr={rights.fr} zone={Intl.DateTimeFormat().resolvedOptions().timeZone}
      kind={draft.kind} locale={draft.locale} initial={{pack:draft}} close={()=>write(undefined)}/>
  </Suspense>
  if (resources) return <Dialog title={item.name} width={875} close={close}>
    <SectorResources item={item} locale={locale} back={()=>browse(false)} allowed={allowed}
      plan={()=>{close();plan()}} open={p=>{close();open(p)}} write={write}/>
  </Dialog>
  const place =
    asset === 'Carousel' ? 'Quick create' : asset === 'Infographic' ? 'Infographics' : 'the editor'
  return (
    <Dialog title={item.name} width={875} close={close}>
      <div className="pk-detail">
        <div className="pk-display" style={proofStyle(item)}>
          {film ? <PackMovie design={design} /> :
            <Preview p={design.pages[index]} format={design.format} lang={design.locale} scale={0.52} />}
          {!film && total > 1 && (
            <div className="pk-flip">
              <button
                aria-label="Previous preview"
                disabled={index === 0}
                onClick={() => page(index - 1)}
              >
                <ChevronLeft />
              </button>
              <span aria-live="polite">
                {index + 1} / {total}
              </span>
              <button
                aria-label="Next preview"
                disabled={index + 1 === total}
                onClick={() => page(index + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          )}
        </div>
        <div className="pk-details">
          <div className="pk-line">
            <span>
              {industryName(item.sector)} · {item.topic}
            </span>
            <button
              aria-label={saved ? 'Unsave pack' : 'Save pack'}
              aria-pressed={saved}
              onClick={() => shelf.toggle(item.name, 'bookmark')}
            >
              <Bookmark fill={saved ? 'currentColor' : 'none'} />
              {saved ? 'Saved' : 'Save'}
            </button>
          </div>
          {rule !== 'pack.' + item.name &&
            <small>{rights.fr ? 'Édition de ' : 'Edition of '}{rule.slice(5)}</small>}
          <PackRecovery name={rule} />
          {campaigns[item.name] && (
            <div className="campaign-tabs">
              <button
                aria-pressed={!series}
                onClick={() => {
                  watch(false)
                  chooseSeries(false)
                  page(0)
                }}
              >
                {rights.fr ? 'Contenu du pack' : 'Pack contents'}
              </button>
              <button
                aria-pressed={series && !film}
                onClick={() => {
                  watch(false)
                  chooseSeries(true)
                  confirm(undefined)
                  page(0)
                }}
              >
                {rights.fr ? 'Campagne' : 'Campaign series'}
              </button>
              <button onClick={()=>browse(true)}>{rights.fr ? 'Ressources' : 'Resources'}</button>
              {rights.enabled('video') && <button
                aria-pressed={film}
                onClick={() => {
                  chooseSeries(true)
                  watch(true)
                  confirm(undefined)
                  page(0)
                }}
              >
                {rights.fr ? 'Vidéo' : 'Video'} · 14 s
              </button>}
            </div>
          )}
          {series ? (
            <div className="campaign-options">
              <strong>{design.pages[0][locale].title}</strong>
              <p>
                {locale === 'fr'
                  ? 'Couverture, infographie et invitation. Modifiez chaque élément dans le studio.'
                  : 'Cover, infographic and invitation. Edit the words, shapes and backgrounds in Verso.'}
              </p>
              <div>
                <select
                  aria-label="Series format"
                  value={format}
                  onChange={(e) => resize(e.target.value as Format)}
                >
                  <option value="portrait">4∶5 · Portrait</option>
                  <option value="square">1∶1 · Square</option>
                  <option value="story">9∶16 · Story</option>
                  <option value="landscape">16∶9 · Landscape</option>
                </select>
                <button
                  onClick={() => language(locale === 'en' ? 'fr' : 'en')}
                  aria-label="Switch series language"
                >
                  {locale.toUpperCase()}
                </button>
                <button onClick={() => tone(!inverse)} aria-pressed={inverse}>
                  Invert tone
                </button>
              </div>
              <p>
                {w} × {h} px · 3 {locale === 'fr' ? 'pages modifiables' : 'editable pages'} ·{' '}
                {Math.ceil(new Blob([JSON.stringify(film ? campaignVideo(design) : design)]).size / 1024)} KiB
              </p>
              {!film && <div className="campaign-thumbs">
                {design.pages.map((p, i) => (
                  <button
                    key={p.id}
                    aria-pressed={index === i}
                    aria-label={'Preview page ' + (i + 1)}
                    onClick={() => page(i)}
                  >
                    <Preview p={p} format={format} lang={locale} scale={0.16} />
                  </button>
                ))}
              </div>}
              <div className="pk-actions">
                {permitted ? (
                  <>
                    {(rights.enabled('video') ? [film, !film] : [false]).map((asVideo, i) => (
                      <button key={String(asVideo)} className={i ? 'sb' : 'sb dark'} onClick={() => begin(asVideo)}>
                        {asVideo
                          ? rights.fr ? 'Modifier la vidéo · 14 s' : 'Edit as video · 14 s'
                          : rights.fr ? 'Utiliser la série' : 'Use series'}
                      </button>
                    ))}
                  </>
                ) : features.plans && (
                  <button
                    className="sb dark"
                    onClick={() => {
                      close()
                      plan()
                    }}
                  >
                    View plan options
                  </button>
                )}
                {coverEnabled && (
                  <button className="sb" onClick={() => begin(false, true)}>
                    Free cover
                  </button>
                )}
              </div>
              <div className="pk-rights">
                <strong>
                  {locale === 'fr'
                    ? 'Création originale · Disponible hors ligne'
                    : 'Verso original · Available offline'}
                </strong>
                {locale === 'fr'
                  ? 'Exemple à personnaliser. Vérifiez les chiffres et les horaires. La diffusion commerciale reste à valider.'
                  : 'Sample copy. Check figures and times. Commercial distribution awaits approval.'}
                <span>{locale === 'fr' ? 'Aucun achat activé.' : 'No purchase enabled.'}</span>
              </div>
            </div>
          ) : (
            <>
              <div className="pk-contents" role="group" aria-label="Pack contents">
                {packAssets.map((a) => (
                  <button
                    key={a}
                    aria-pressed={asset === a}
                    onClick={() => {
                      confirm(undefined)
                      select(a)
                      page(0)
                    }}
                  >
                    <Proof pack={item} asset={a} />
                    <span>{viewName(a, rights.fr)}</span>
                  </button>
                ))}
              </div>
              <div className="pk-caption" aria-live="polite">
                {w} × {h} px · {total > 1 ? total + ' pages · ' : ''}Opens in {place}
              </div>
              {replaceDraft && allowed ? (
                <div className="pk-confirm">
                  <p role="alert">
                    Replace your edited draft “{replaceDraft}” in {place}? Saved projects will stay as
                    they are.
                  </p>
                  <div className="pk-actions">
                    <button className="sb" onClick={() => confirm(undefined)}>
                      Keep draft
                    </button>
                    <button className="sb dark" onClick={start}>
                      Replace draft
                    </button>
                  </div>
                </div>
              ) : (
                <div className="pk-actions">
                  {(allowed || features.plans) && <button className="sb dark" onClick={start}>
                    {allowed ? 'Use ' + asset.toLowerCase() : 'View plan options'}
                    <ArrowRight />
                  </button>}
                  {(allowed || active) && (
                    <button
                      className="sb"
                      onClick={() => {
                        if (active || canUse(item, currentPlan, rights.matrix))
                          shelf.toggle(item.name, 'install')
                      }}
                    >
                      {active ? <Check /> : <Download />}
                      {active ? 'Remove pack' : 'Install pack'}
                    </button>
                  )}
                </div>
              )}
              {shelf.error && <span role="alert">{shelf.error}</span>}
              <div className="pk-rights">
                <strong>
                  {!features.plans
                    ? allowed ? 'Available' : 'Preview only'
                    : allowed
                    ? rights.licences[rule]
                      ? 'Annual pack · ' +
                        new Date(rights.licences[rule]).toLocaleDateString()
                      : canUse(item, 'Free', rights.matrix)
                        ? 'Free to use'
                        : previewPlan
                          ? 'Available in your ' + currentPlan + ' preview'
                          : 'Included in your ' + currentPlan + ' plan'
                    : rights.matrix || Object.hasOwn(buildAccess,rule)
                      ? 'Available plans · ' + rights.unlock(rule)
                      : 'Requires ' + item.plan + (item.plan === 'Ultimate' ? '' : ' or higher')}
                </strong>
                {active
                  ? allowed
                    ? 'Pinned on this device. Removing a built-in style keeps your designs and does not free disk space.'
                    : 'Installed here. Your current plan does not include this pack.'
                  : allowed
                    ? 'Install pins this built-in style in Carousel and Infographic. No additional files are downloaded.'
                    : 'You can still preview and save the pack.'}
                <span>
                  {rights.licences[rule]
                    ? 'Separate annual licence. '
                    : rights.annual?.[rule]
                      ? 'Available separately each year. '
                      : 'Built into Verso. '}
                  {item.sector === 'Technology'
                    ? 'Original dashboard illustrations use sample data.'
                    : 'Replace sample photos before publishing.'}
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </Dialog>
  )
}
export function PackStore(props: Props) {
  return usePolicy().enabled('packs') ? <Catalogue {...props} /> : null
}

function Catalogue(props: Props) {
  const rights = usePolicy()
  const { shelf, currentPlan } = props
  const [mode, chooseMode] = useState<PackMode>('bundled')
  const [section, go] = useState<(typeof shelves)[number]>('All packs')
  const [tier, plan] = useState('All plans')
  const [sector, industry] = useState('All industries')
  const [query, search] = useState('')
  const [asset, choose] = useState<PackView>('Carousel')
  const { fr } = rights
  const [item, show] = useState<Collection | null>(null)
  const [sort, order] = useState('Featured')
  const selected = section === 'Installed' ? shelf.installed : section === 'Saved' ? shelf.saved : null
  const results = packs.filter(
    (p) =>
      (!selected || selected.includes(p.name)) &&
      (tier === 'All plans' ||
        canUse(p, tier as Plan, rights.base)) &&
      (sector === 'All industries' || p.sector === sector) &&
      findStyle(p, query),
  )
  if (sort === 'A to Z') results.sort((a, b) => a.name.localeCompare(b.name))
  if (sort === 'Included first')
    results.sort(
      (a, b) =>
        Number(canUse(b, currentPlan, rights.matrix)) - Number(canUse(a, currentPlan, rights.matrix)),
    )
  const filtered = tier !== 'All plans' || sector !== 'All industries' || !!query
  function clear() {
    search('')
    choose('Carousel')
    plan('All plans')
    industry('All industries')
  }
  const inspect = (name: string) => {
    const match = packs.find((p) => p.name === name)
    if (!match) return
    chooseMode('bundled')
    choose('Carousel')
    show(match)
  }
  if (mode !== 'bundled') return (
    <section className="pack-store">
      <PackDownloads open={props.open} mode={mode} chooseMode={chooseMode} inspect={inspect} />
    </section>
  )
  return (
    <section className="pack-store">
      <div className="pk-head">
        <div>
          <h1>Pack store</h1>
          <p>{!rights.enabled('video')
            ? fr ? 'Carrousels, infographies, publications et fonds modifiables.' : 'Editable carousels, infographics, posts, artwork and backgrounds.'
            : fr ? 'Modèles de carrousels, infographies, publications, fonds et vidéos modifiables.' :
            'Editable carousels, infographics, posts, artwork, backgrounds and short videos.'}</p>
        </div>
        <div className="pk-shelves" role="group" aria-label="Pack library">
          {shelves.map((tab) => (
            <button
              key={tab}
              aria-pressed={section === tab}
              onClick={() => {
                go(tab)
                clear()
              }}
            >
              {tab}
              <span>
                {(tab === 'Installed' ? shelf.installed : tab === 'Saved' ? shelf.saved : packs).length}
              </span>
            </button>
          ))}
        </div>
      </div>
      <PackNavigation mode={mode} chooseMode={chooseMode} />
      {features.teams && rights.signedIn && (
        <Organisation
          open={props.open}
          shelf={section}
          query={query}
          hidden={tier !== 'All plans' || sector !== 'All industries'}
        />
      )}
      {features.plans && section === 'All packs' && !filtered && <PackOffers inspect={inspect} />}
      <div className="pk-categories" role="group" aria-label={fr ? 'Catégories' : 'Pack categories'}>
        {categories.map(([value,en,french]) =>
          <button key={value} aria-pressed={sector === value} onClick={() => industry(value)}>
            {fr ? french : en}
          </button>)}
      </div>
      <div className="pk-filters">
        <label className="pk-search">
          <Search />
          <input
            type="search"
            aria-label={fr ? 'Rechercher des packs' : 'Search packs'}
            placeholder={fr ? 'Mots-clés, formats, secteurs…' : 'Tags, formats, industries…'}
            value={query}
            onChange={(e) => {
              const value = e.target.value
              search(value)
              const view = requestedView(value)
              if (view && (rights.enabled('video') || view !== 'Video')) choose(view)
            }}
          />
        </label>
        <Filter
          label="Industry"
          value={sector}
          options={['All industries', ...industries]}
          pick={industry}
        />
        {features.plans && <Filter label="Plan" value={tier} options={['All plans', ...plans]} pick={plan} />}
        <Filter
          label="Sort packs"
          value={sort}
          options={['Featured', 'Included first', 'A to Z']}
          pick={order}
        />
        <Filter
          label={fr ? 'Format de l’aperçu' : 'Preview content'}
          display={(name) => viewName(name as PackView, fr)}
          value={asset}
          options={[...packAssets, 'Campaign series', ...(rights.enabled('video') ? ['Video'] : [])]}
          pick={(a) => choose(a as PackView)}
        />
      </div>
      <div className="pk-summary">
        <b aria-live="polite">
          {results.length} {results.length === 1 ? 'pack' : 'packs'}
        </b>
        {filtered && <button onClick={clear}>Clear filters</button>}
        <span>{fr ? 'Aperçu · ' + viewName(asset, true) : 'Viewing ' + asset.toLowerCase() + ' previews'}</span>
      </div>
      <div className="pk-grid">
        {results.map((p) => {
          const allowed = canUse(p, currentPlan, rights.matrix)
          const installed = shelf.installed.includes(p.name)
          const saved = shelf.saved.includes(p.name)
          return (
            <article key={p.name}>
              <button className="g-pack" onClick={() => show(p)} aria-label={'Preview ' + p.name}>
                <Samples pack={p} asset={asset} />
                <span className="pk-label">
                  <b>{p.name}</b>
                  {features.plans && <span className={'pk-tier ' + p.plan}>
                    {!allowed && <LockKeyhole />}
                    {rights.licences[packRule(p)]
                      ? 'Annual licence'
                      : rights.matrix || Object.hasOwn(buildAccess,packRule(p))
                        ? rights.unlock(packRule(p))
                        : p.plan}
                  </span>}
                </span>
                <small>
                  {industryName(p.sector)} · {p.topic}
                </small>
                <small>
                  {packAssets.length} {fr ? 'modèles' : 'designs'}{rights.enabled('video') && (fr ? ' + vidéo de 14 s' : ' + 14 s video')}
                  {installed && (
                    <span className="pk-installed">
                      <Check />
                      Installed
                    </span>
                  )}
                </small>
                <span className="pk-tags">{tagLine(p, fr)}</span>
              </button>
              <button
                className="pk-bookmark"
                aria-label={(saved ? 'Unsave ' : 'Save ') + p.name}
                aria-pressed={saved}
                onClick={() => shelf.toggle(p.name, 'bookmark')}
              >
                <Bookmark fill={saved ? 'currentColor' : 'none'} />
              </button>
            </article>
          )
        })}
      </div>
      {!item && shelf.error && <p role="alert">{shelf.error}</p>}
      {!results.length && (
        <div className="pk-empty">
          <h2>
            {filtered
              ? 'No packs found'
              : section === 'Installed'
                ? 'No packs installed here'
                : 'No saved packs yet'}
          </h2>
          <p>
            {filtered
              ? 'Try a different search, industry or plan.'
              : section === 'Installed'
                ? 'Open a pack and choose Install pack to pin its style on this device.'
                : 'Select the bookmark on a pack to keep it here.'}
          </p>
          <button
            className="sb"
            onClick={() => {
              clear()
              go('All packs')
            }}
          >
            Browse all packs
          </button>
        </div>
      )}
      {item && (
        <PackDialog
          {...props}
          item={item}
          initial={asset}
          close={() => {
            shelf.clear()
            show(null)
          }}
        />
      )}
    </section>
  )
}
