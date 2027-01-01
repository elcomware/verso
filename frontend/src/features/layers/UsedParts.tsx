import { useEffect, useMemo, useRef, useState } from 'react'
import { BookmarkPlus, ChevronLeft, ChevronRight, Funnel, LockKeyhole, Plus, Search, Trash2, X } from 'lucide-react'
import { localNamespace } from '../../adapters/platform'
import { usePolicy } from '../../app/Policy'
import { accessLabel, blockedLayerKey, canReuseLayers, requireLayers, entitled, type Rights } from '../creative/access'
import { capturePart, placePart, validPart } from './personalParts'
import { listParts, loadPart, savePart, deletePart, type PartKey } from './partStore'
import { pageForSize } from '../projects/copyVariants'
import { blankPage, type Page, type Project } from '../projects/model'
import { compose, drawScene, type Scene } from '../rendering/scene'
import { load } from '../rendering/render'
import { layerBounds } from './layerGroupGeometry'
import { stack, type Layer } from './layers'
import { reusePart, usedParts, type UsedPart } from './partIndex'
import './usedParts.css'

type Props = {
  project: Project
  page: Page
  fr: boolean
  apply: (layers: Layer[], selection: string, folder?: string, containers?:Page['containers']) => void
}

function Sample({ page, scene, items = scene.items }: { page: Page; scene: Scene; items?: Scene['items'] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const buffer = document.createElement('canvas')
    buffer.width = canvas.width
    buffer.height = canvas.height
    const c = buffer.getContext('2d')!
    const frame = layerBounds(items)
    const scale = Math.min(126 / Math.max(frame.w, 1), 78 / Math.max(frame.h, 1))
    c.translate(canvas.width / 2, canvas.height / 2)
    c.scale(scale, scale)
    c.translate(-frame.x - frame.w / 2, -frame.y - frame.h / 2)
    // Decode into a private buffer. A slow photo cannot overwrite a newer sample.
    let current = true
    canvas.hidden = false
    canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height)
    void drawScene(c, { ...scene, items }, page, null, load, '').then(() => {
      if (current) canvas.getContext('2d')!.drawImage(buffer, 0, 0)
    }).catch(() => {
      if (current) canvas.hidden = true
    })
    return () => { current = false }
  }, [scene, items, page])
  return <canvas ref={ref} width={140} height={88} aria-hidden="true"/>
}

const batch = 8
const normal = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase()
const typeLabels = {
  group: ['Group', 'Groupe'], text: ['Text', 'Texte'], image: ['Image', 'Image'], element: ['Vector', 'Vecteur'],
  box: ['Rectangle', 'Rectangle'], ellipse: ['Ellipse', 'Ellipse'], line: ['Line', 'Trait'],
  brand: ['Logo', 'Logo'],
}

function restrictions(layers: readonly Layer[], rights: Rights) {
  const packs = new Set(layers.map(l => l.libraryPack))
  return [...packs].filter(p => p && !entitled(p, rights))
    .map(pack => pack + ' · ' + accessLabel(pack, rights)).join(' / ')
    || (rights.fr ? 'Verrouillé' : 'Locked')
}

function PartSearch({ query, change, label, fr }: {
  query:string; change:(value:string)=>void; label:string; fr:boolean
}) {
  const [open, toggle] = useState(!!query)
  const button = useRef<HTMLButtonElement>(null)
  const close = fr ? 'Fermer la recherche' : 'Close search'
  function dismiss() {
    toggle(false)
    change('')
    requestAnimationFrame(() => button.current?.focus({preventScroll:true}))
  }
  return <>
    <button type="button" ref={button} className="ve-used-search" title={open ? close : label}
      aria-label={open ? close : label} aria-expanded={open}
      onClick={() => open ? dismiss() : toggle(true)}>
      {open ? <X/> : <Search/>}
    </button>
    {open && <input autoFocus type="search" autoComplete="off" aria-label={label}
      placeholder={fr ? 'Rechercher' : 'Search'} value={query} onChange={e => change(e.target.value)}
      onKeyDown={e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); dismiss() }
      }}/>}
  </>
}

type LocalProps = Props & { scope: string }
function Browser({ project, page, fr, apply, scope }: LocalProps) {
  const rights = usePolicy()
  const canSave = rights.can('assets.read') && rights.can('assets.write') &&
    !project.pages.some(p => p.edition === 'account-brand')
  const [edit, select] = useState('')
  const [name, rename] = useState('')
  const [busy, wait] = useState(false)
  const [notice, notify] = useState('')
  const t = (en: string, french: string) => fr ? french : en
  const [from, choose] = useState(page.id)
  const [filter, refine] = useState('')
  const [query, search] = useState('')
  const [offset, move] = useState(0)
  const [error, setError] = useState(false)
  const { pages, format, locale } = project
  const master = pages.find(p => p.id === from) ?? page
  const source = useMemo(() => pageForSize(master, format), [master, format])
  const scene = useMemo(() => compose(source, format, locale), [source, format, locale])
  const parts = useMemo(() => usedParts(scene), [scene])
  const room = 64 - stack(page).length
  const category = (part: UsedPart): keyof typeof typeLabels => part.folder ? 'group' : part.items[0].l.kind
  const type = (part: UsedPart) => typeLabels[category(part)][Number(fr)]
  const term = normal(query.trim())
  const kinds = Array.from(new Set(parts.map(category)))
  const activeFilter = kinds.find(k => k === filter)
  const filterLabel = activeFilter && typeLabels[activeFilter][Number(fr)]
  const matches = parts.filter(p => (!activeFilter || category(p) === activeFilter) && (!term ||
    normal([p.name, type(p), ...p.items.map(it => it.raw)].join(' ')).includes(term)))
  const start = offset < matches.length ? offset : 0
  const allowed = (part: UsedPart) => canReuseLayers(part.items.map(it => it.l), rights)
  const editing = canSave && parts.find(p => p.key === edit && !p.locked && allowed(p))
  async function save() {
    if (!editing || !name.trim() || busy) return
    const copy = capturePart(source, scene, edit, format, layers => canReuseLayers(layers, rights))
    wait(true)
    try {
      if (!copy) throw Error()
      await savePart(scope, name, copy)
      select('')
      notify(t('Saved to My elements.', 'Enregistré dans Mes éléments.'))
    } catch {
      notify(t('Could not save locally. Check available storage.', 'Échec de l’enregistrement local. Vérifiez l’espace disponible.'))
    } finally { wait(false) }
  }
  function reuse(part: UsedPart) {
    if(!requireLayers(part.items.map(it=>it.l),rights))return
    const pasted = reusePart(source, scene, part.key, page, layers => canReuseLayers(layers, rights))
    if (!pasted) return setError(true)
    apply(pasted.layers,pasted.selection,pasted.folder,'containers' in pasted?pasted.containers:undefined)
  }
  if (editing) return <div className="ve-used ve-used-save">
    <Sample page={source} scene={scene} items={editing.items}/>
    <label>{t('Element name', 'Nom de l’élément')}
      <input data-access="action.layers.element_name" autoFocus maxLength={60} value={name} disabled={busy} onChange={e => rename(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); void save() }
          if (e.key === 'Escape') { e.stopPropagation(); select(''); notify('') }
        }}/>
    </label>
    <small role="status">{notice || t('Local to this workspace on this device.', 'Dans cet espace sur cet appareil uniquement.')}</small>
    <div className="ve-used-actions">
      <button type="button" disabled={busy} onClick={() => { select(''); notify('') }}>{t('Cancel', 'Annuler')}</button>
      <button type="button" disabled={busy || !name.trim()} onClick={save}>{t('Save', 'Enregistrer')}</button>
    </div>
  </div>
  return <div className="ve-used">
    <div className="ve-used-tools">
      <select aria-label={t('Source page','Page source')} title={t('Source page','Page source')}
        value={master.id} onChange={e => {
          choose(e.target.value); refine(''); move(0); setError(false); notify('')
        }}>
        {pages.map((pg, i) => <option key={pg.id} value={pg.id}>
          Page {i+1}{pg.id === page.id ? t(' · current', ' · actuelle') : ''}
        </option>)}
      </select>
      <label className="ve-used-filter" data-active={!!activeFilter}>
        <Funnel aria-hidden/>
        <select data-access="action.layers.filter_by_type" aria-label={t('Filter by type','Filtrer par type')} value={activeFilter || ''}
          title={filterLabel || t('Filter by type','Filtrer par type')}
          onChange={e => {refine(e.target.value); move(0); notify(''); setError(false)}}>
          <option value="">{t('All types','Tous les types')}</option>
          {kinds.map(kind => <option key={kind} value={kind}>{typeLabels[kind][Number(fr)]}</option>)}
        </select>
      </label>
      <PartSearch fr={fr} label={t('Find a part','Chercher un élément')} query={query}
        change={term => {search(term); move(0); setError(false); notify('')}}/>
    </div>
    <small role="status">{filterLabel && filterLabel+' · '}{notice || (error ? t('Could not add this part.', 'Impossible d’ajouter cet élément.')
      : !room ? t('Page full. Remove a layer first.', 'Page pleine. Supprimez un calque.')
      : !parts.length ? t('No visible parts on this page.', 'Aucun élément visible sur cette page.')
      : !matches.length ? t('No matches.', 'Aucun résultat.')
      : t('Add a copy to page ', 'Ajouter une copie à la page ') + (pages.findIndex(p => p.id === page.id) + 1))}</small>
    {!!matches.length && <div className="ve-used-list">
      {matches.slice(start, start + batch).map(part => {
        const label = part.name || type(part)
        const locked = part.locked || !allowed(part)
        const bookmark = t('Save to My elements', 'Enregistrer dans Mes éléments')
        const reason = part.locked ? t('Locked', 'Verrouillé')
          : locked ? restrictions(part.items.map(it => it.l), rights)
          : part.items.length > room ? t('Not enough space', 'Place insuffisante') : ''
        const detail = part.folder ? part.items.length + t(' layers', ' calques') : type(part)
        return <div key={source.id + ':' + part.key} className="ve-used-card">
          <button type="button" data-access={blockedLayerKey(part.items.map(it=>it.l),rights)}
            disabled={part.locked||!locked&&!!reason}
            aria-label={t('Add ', 'Ajouter ') + label + ' · ' + (reason || detail)}
            title={label + ' · ' + (reason || detail)} onClick={() => reuse(part)}>
            <Sample page={source} scene={scene} items={part.items}/>
            <span>{label}</span>
            <small>{locked ? <LockKeyhole size={12}/> : !reason && <Plus size={13}/>}{reason || detail}</small>
          </button>
          {canSave && !locked && <button type="button" className="ve-used-action" title={bookmark}
            aria-label={bookmark + ' · ' + label} onClick={() => {
              rename(label); select(part.key); setError(false); notify('')
            }}><BookmarkPlus size={15}/></button>}
        </div>
      })}
    </div>}
    <Pager count={matches.length} start={start} move={move} fr={fr}/>
  </div>
}

function Pager({ count, start, move, fr }: { count: number; start: number; move: (n: number) => void; fr: boolean }) {
  if (count <= batch) return null
  return <div className="ve-used-pager">
    <button type="button" disabled={!start} aria-label={fr ? 'Éléments précédents' : 'Previous parts'}
      onClick={() => move(start - batch)}><ChevronLeft size={16}/></button>
    <span>{start+1}–{Math.min(start + batch, count)} / {count}</span>
    <button type="button" disabled={start + batch >= count} aria-label={fr ? 'Éléments suivants' : 'Next parts'}
      onClick={() => move(start + batch)}><ChevronRight size={16}/></button>
  </div>
}

type LocalCardProps = LocalProps & { entry: PartKey; remove: () => void; fail: () => void }
function LocalCard({ scope, entry, fr, project, page, apply, remove, fail }: LocalCardProps) {
  const rights = usePolicy()
  const [sample, set] = useState<{ source: Page; scene: Scene } | null>()
  const t = (en: string, french: string) => fr ? french : en
  useEffect(() => {
    let live = true
    void loadPart(scope, entry).then(part => {
      if (!live) return
      if (!validPart(part)) return set(null)
      const source = { ...blankPage(), layers: part.layers, containers: part.containers }
      set({ source, scene: compose(source, part.format, project.locale) })
    }).catch(() => { if (live) set(null) })
    return () => { live = false }
  }, [entry, scope, project.locale])
  const name = entry[2]
  const count = sample?.scene.items.length || 0
  const locked = !!sample && !canReuseLayers(sample.source.layers!, rights)
  const detail = !sample ? sample === null ? t('Unavailable', 'Indisponible') : t('Loading…', 'Chargement…')
    : locked ? restrictions(sample.source.layers!, rights)
    : count + stack(page).length > 64 ? t('Not enough space', 'Place insuffisante') : ''
  function add() {
    if (!sample || scope !== localNamespace()) return fail()
    if(!requireLayers(sample.source.layers!,rights))return
    const result = placePart(sample.scene, page, project.format, layers => canReuseLayers(layers, rights), sample.source.containers)
    if (!result) return fail()
    apply(result.layers, result.selection, result.folder, 'containers' in result ? result.containers : undefined)
  }
  const label = t('Remove from My elements', 'Retirer de Mes éléments')
  return <div className="ve-used-card">
    <button type="button" onClick={add} data-access={sample?blockedLayerKey(sample.source.layers!,rights):undefined} disabled={!locked&&!!detail} aria-label={t('Add ', 'Ajouter ') + name + (detail ? ' · ' + detail : '')} title={name}>
      {sample ? <Sample page={sample.source} scene={sample.scene}/> : <span aria-hidden/>}
      <span>{name}</span>
      <small>{locked ? <LockKeyhole size={12}/> : !detail && <Plus size={13}/>}
        {detail || (count === 1 ? t('1 layer', '1 calque') : count + t(' layers', ' calques'))}
      </small>
    </button>
    {rights.can('assets.write') && <button type="button" className="ve-used-action"
      onClick={remove} title={label} aria-label={label + ' · ' + name}><Trash2 size={15}/></button>}
  </div>
}

function Personal(props: LocalProps) {
  const rights = usePolicy()
  const { scope, fr } = props
  const t = (en: string, french: string) => fr ? french : en
  const [query, search] = useState('')
  const [offset, move] = useState(0)
  const [keys, set] = useState<PartKey[]>()
  const [confirm, ask] = useState<PartKey>()
  const [error, fail] = useState(false)
  useEffect(() => {
    let live = true
    void listParts(scope).then(result => { if (live) { set(result); fail(false) } })
      .catch(() => { if (live) fail(true) })
    return () => { live = false }
  }, [scope])
  const term = normal(query.trim())
  const matches = keys?.filter(key => normal(key[2]).includes(term)) ?? []
  const start = offset < matches.length ? offset : 0
  async function remove() {
    if (!confirm || !rights.can('assets.write')) return
    try {
      await deletePart(scope, confirm)
      set(previous => previous?.filter(k => k[1] !== confirm[1]))
      fail(false)
    } catch { fail(true) }
    ask(undefined)
  }
  const placeholder = t('Find a saved element', 'Chercher un élément enregistré')
  if (confirm && rights.can('assets.write')) return <div className="ve-used">
    <strong>{t('Remove “', 'Retirer « ')}{confirm[2]}{t('”?', ' » ?')}</strong>
    <small>{t('Existing designs keep their copies.', 'Les créations conservent leurs copies.')}</small>
    <div className="ve-used-actions">
      <button type="button" onClick={() => ask(undefined)}>{t('Cancel', 'Annuler')}</button>
      <button type="button" onClick={remove}>{t('Remove', 'Retirer')}</button>
    </div>
  </div>
  return <div className="ve-used">
    {!!keys?.length && <div className="ve-used-tools">
      <span>{matches.length} {matches.length === 1 ? t('element','élément') : t('elements','éléments')}</span>
      <PartSearch fr={fr} label={placeholder} query={query}
        change={term => {search(term); move(0); fail(false)}}/>
    </div>}
    <small role="status">{error ? t('Could not access the local element.', 'Impossible d’accéder à cet élément local.')
      : !keys ? t('Loading…', 'Chargement…')
      : !keys.length ? t('Open “Used in this design” and select the bookmark beside an element to save it here.', 'Dans « Utilisés dans cette création », sélectionnez le signet pour enregistrer un élément ici.')
      : !matches.length ? t('No matches.', 'Aucun résultat.')
      : t('Saved on this device.', 'Enregistrés sur cet appareil.')}</small>
    <div className="ve-used-list">
      {matches.slice(start, start + batch).map(entry => <LocalCard {...props} key={entry[1]} entry={entry}
        remove={() => ask(entry)} fail={() => fail(true)}/>)}
    </div>
    <Pager count={matches.length} start={start} move={move} fr={fr}/>
  </div>
}

export default function UsedParts({view,...props}: Props & {view:'used'|'saved'}) {
  const scope = localNamespace()
  const rights = usePolicy()
  const key = scope + ':' + props.project.id + ':' + props.page.id
  if (!rights.can('projects.read') || !rights.can('projects.write') || !rights.enabled('tool.graphics')) return null
  if (view === 'used') return <Browser key={key} {...props} scope={scope}/>
  return rights.can('assets.read') ? <Personal key={key} {...props} scope={scope}/> : null
}
