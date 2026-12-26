import { usePolicy } from '../Policy'
import { useEffect, useMemo, useRef, useState } from 'react'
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
import { formats, type Project } from '../model'
import { mix } from '../brand'
import { plans, type Plan } from '../plans'
import { Preview } from '../Preview'
import { Dialog } from './UI'
import {
  canUse,
  packs,
  packAssets,
  packProject,
  type PackAsset,
  type Collection,
} from './guidedProjects'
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
  return <Preview p={design.pages[0]} format={design.format} scale={0.21} />
}

// Render the actual finished designs and defer off-screen canvases on phones.
function Samples({ pack, asset }: { pack: Collection; asset: PackAsset }) {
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
    asset === 'Carousel'
      ? ['Carousel', 'Artwork', 'Square post']
      : [asset, asset === 'Artwork' ? 'Infographic' : 'Artwork', 'Carousel']
  return (
    <span aria-hidden="true" ref={ref} className="pk-proof" style={proofStyle(pack)}>
      {shown && pair.map((a) => <Proof pack={pack} asset={a} key={a} />)}
    </span>
  )
}
function Filter({
  label,
  value,
  options,
  pick,
}: {
  label: string
  value: string
  options: readonly string[]
  pick: (s: string) => void
}) {
  return (
    <label className="pk-filter">
      <select aria-label={label} value={value} onChange={(e) => pick(e.target.value)}>
        {options.map((v) => (
          <option key={v} value={v}>
            {industryName(v)}
          </option>
        ))}
      </select>
      <ChevronDown />
    </label>
  )
}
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
  initial: PackAsset
  close: () => void
}) {
  const rights = usePolicy()
  const [asset, select] = useState(initial)
  const [index, page] = useState(0)
  const design = useMemo(() => packProject(item, asset), [item, asset])
  const [w, h] = formats[design.format],
    total = design.pages.length
  const allowed = canUse(item, currentPlan, rights.matrix)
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
  const place =
    asset === 'Carousel' ? 'Quick create' : asset === 'Infographic' ? 'Infographics' : 'the editor'
  return (
    <Dialog title={item.name} width={875} close={close}>
      <div className="pk-detail">
        <div className="pk-display" style={proofStyle(item)}>
          <Preview p={design.pages[index]} format={design.format} scale={0.52} />
          {total > 1 && (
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
                <span>{a}</span>
              </button>
            ))}
          </div>
          <div className="pk-caption" aria-live="polite">
            {w} × {h} px · {total > 1 ? total + ' pages · ' : ''}Opens in {place}
          </div>
          {replaceDraft && allowed ? (
            <div className="pk-confirm">
              <p role="alert">
                Replace your edited draft “{replaceDraft}” in {place}? Saved projects will stay as they
                are.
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
              <button className="sb dark" onClick={start}>
                {allowed ? 'Use ' + asset.toLowerCase() : 'View plan options'}
                <ArrowRight />
              </button>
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
              {allowed
                ? canUse(item, 'Free', rights.matrix)
                  ? 'Free to use'
                  : previewPlan
                    ? 'Available in your ' + currentPlan + ' preview'
                    : 'Included in your ' + currentPlan + ' plan'
                : rights.matrix
                  ? 'Available plans · ' + rights.unlock('pack.' + item.name)
                  : 'Requires ' + item.plan + (item.plan === 'Ultimate' ? '' : ' or higher')}
            </strong>
            {active
              ? allowed
                ? 'Installed on this device. Removing it keeps your designs.'
                : 'Installed here. Your current plan does not include this pack.'
              : allowed
                ? 'Install to pin this style in Carousel and Infographic on this device.'
                : 'You can still preview and save the pack.'}
            <span>
              Built into Studio. No separate purchase.{' '}
              {item.sector === 'Technology'
                ? 'Original dashboard illustrations use sample data.'
                : 'Replace sample photos before publishing.'}
            </span>
          </div>
        </div>
      </div>
    </Dialog>
  )
}
export function PackStore(props: Props) {
  const rights = usePolicy()
  const { shelf, currentPlan } = props
  const [section, go] = useState<(typeof shelves)[number]>('All packs')
  const [tier, plan] = useState('All plans')
  const [sector, industry] = useState('All industries')
  const [query, search] = useState('')
  const [asset, choose] = useState<PackAsset>('Carousel')
  const [item, show] = useState<Collection | null>(null)
  const [sort, order] = useState('Featured')
  const selected = section === 'Installed' ? shelf.installed : section === 'Saved' ? shelf.saved : null
  const results = packs.filter(
    (p) =>
      (!selected || selected.includes(p.name)) &&
      (tier === 'All plans' ||
        (rights.matrix ? canUse(p, tier as Plan, rights.matrix) : p.plan === tier)) &&
      (sector === 'All industries' || p.sector === sector) &&
      [p.name, industryName(p.sector), p.topic, p.title, p.brand, p.guide, ...p.copy]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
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
    plan('All plans')
    industry('All industries')
  }
  return (
    <section className="pack-store">
      <div className="pk-head">
        <div>
          <h1>Pack store</h1>
          <p>Coordinated posts, carousels, infographics, artwork and backgrounds.</p>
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
      {section === 'All packs' && !filtered && <PackOffers />}
      <div className="pk-filters">
        <label className="pk-search">
          <Search />
          <input
            type="search"
            aria-label="Search packs"
            placeholder="Search packs or industries"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <Filter
          label="Industry"
          value={sector}
          options={['All industries', ...industries]}
          pick={industry}
        />
        <Filter label="Plan" value={tier} options={['All plans', ...plans]} pick={plan} />
        <Filter
          label="Sort packs"
          value={sort}
          options={['Featured', 'Included first', 'A to Z']}
          pick={order}
        />
        <Filter
          label="Preview content"
          value={asset}
          options={packAssets}
          pick={(a) => choose(a as PackAsset)}
        />
      </div>
      <div className="pk-summary">
        <b aria-live="polite">
          {results.length} {results.length === 1 ? 'pack' : 'packs'}
        </b>
        {filtered && <button onClick={clear}>Clear filters</button>}
        <span>Viewing {asset.toLowerCase()} previews</span>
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
                  <span className={'pk-tier ' + p.plan}>
                    {!allowed && <LockKeyhole />}
                    {rights.matrix ? rights.unlock('pack.' + p.name) : p.plan}
                  </span>
                </span>
                <small>
                  {industryName(p.sector)} · {p.topic}
                </small>
                <small>
                  {packAssets.length} designs
                  {installed && (
                    <span className="pk-installed">
                      <Check />
                      Installed
                    </span>
                  )}
                </small>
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
