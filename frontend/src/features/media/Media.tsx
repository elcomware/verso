import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  HardDrive,
  Bookmark,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  FolderPlus,
  FileWarning,
  Tag,
  Link2,
  Globe,
  Image as ImageIcon,
  Layers3,
  Maximize2,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react'
import { library, PackPanel } from '../brand/Kits'
import { blankPage, createProject, id, type Page } from '../projects/model'
import { stack, type Layer } from '../layers/layers'
import { acceptedImages, imageIssue, prepareImage, matchesSearch, sameImage } from './mediaFiles'
import { Dialog } from '../../ui/UI'
import { RecordingSearch } from './RecordingSearch'
import { Generate, type Mode } from '../ai/Generate'
import { Component } from 'lucide-react'
import { type Creation, labelFor } from './recordingLibrary'
import { usePolicy } from '../../app/Policy'
import { OnlineMediaNotice, Stock } from './Stock'
import type { WorkProps } from '../workspace/Workspace'
import { jpegSource } from '../catalog/catalog'
import { validLayerPhoto } from './raster'
import { photo } from '../rendering/render'
import {
  recordChoice,
  included,
  installed,
  offlineBackgrounds,
  preferences,
  storage,
  type Details,
  type Asset,
  type Preferences,
} from './mediaStore'
import './media.css'

const PhotoLibrary = lazy(() => import('../creative/PhotoLibrary'))
type PickerProps = {
  tab?: 'Saved'
  layer?: boolean
  choose: (url: string, credit?: string, libraryPack?: Layer['libraryPack'], libraryItem?:string) => void
  close: () => void
  workspace: string
}
type Panel = 'details' | 'new' | 'filter' | 'zoom' | 'collection' | 'delete' | 'packs' | null
type Tab = 'On device' | 'Photos' | 'My uploads' | 'Backgrounds' | 'Collections' | 'Saved'
const tabs: Tab[] = ['My uploads', 'Backgrounds', 'Collections', 'Saved']
const gap = <span className="spacer" />
const photoName = (name: string) =>
  name
    .replace(/\.[^.]+$/, '')
    .slice(0, 80)
    .trim() || 'Untitled image'
const asAsset = (src: string, name: string, credit?: string): Asset => ({
  id: Date.now() + '-' + id(),
  src,
  name,
  source: credit ? 'Online stock' : 'My uploads',
  category: credit ? 'Stock' : 'Imported',
  kind: 'Photo',
  tags: credit || '',
  collection: 'My uploads',
  credit,
})

export function Media(x: WorkProps) {
  return <Browser key={x.workspace} workspace={x.workspace} x={x} />
}
export function MediaPicker({ workspace, ...props }: PickerProps) {
  return (
    <Dialog title="Choose an image" width={1180} close={props.close}>
      <Browser key={workspace} workspace={workspace} picker={props} />
    </Dialog>
  )
}
function Browser({
  workspace,
  x,
  picker,
}: {
  workspace: string
  x?: WorkProps
  picker?: Omit<PickerProps, 'workspace'>
}) {
  const rights=usePolicy()
  const currentRights=useRef(rights)
  currentRights.current=rights
  const ruleFor=(a:Asset)=>a.source!=='Included on device'?undefined:
    a.kind==='Photo'?'photo.studio-'+a.id:'photo.backdrop-'+a.id.slice(3)
  const [medium,showMedium]=useState<'image'|'video'|'audio'>('image')
  const [mode,view]=useState<Mode>()
  const [creativePrompt,seedPrompt]=useState('')
  const [online, setOnline] = useState(false)
  const [notice, announce] = useState('')
  const [broken, failImage] = useState<string[]>([])
  const [draft, edit] = useState<Details>({ tags: '' })
  const replacement = useRef<HTMLInputElement>(null)
  const localSource = (a: Asset) => a.collection === 'My uploads'
  const missing = (a: Asset) =>
    localSource(a) &&
    (!a.src || broken.includes(a.id) || (a.format && a.source === 'My uploads' && !a.original))
  const fr = x ? x.p.locale === 'fr' : rights.fr
  const message = (e: unknown) => imageIssue(e, fr)
  const [tab, visit] = useState<Tab>(picker?.tab ?? 'On device')
  const [local, save] = useState<Asset[]>([]),
    [packArt, setPacks] = useState<Asset[]>([])
  const [pref, update] = useState(() => preferences(workspace))
  const [query, search] = useState(''),
    [kind, type] = useState('All media'),
    [sector, filter] = useState('All subjects')
  const [selected, pick] = useState('facade'),
    [group, collection] = useState(''),
    [page, change] = useState(0)
  const [label, rename] = useState(''),
    [modal, show] = useState<Panel>(null),
    [error, report] = useState(''),
    [busy, working] = useState(false)
  const [dimensions, measure] = useState<{ id: string; text: string }>()
  const inspector = useRef<HTMLElement>(null)
  const warning = useRef<HTMLParagraphElement>(null)
  const files = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const [backgrounds] = useState(offlineBackgrounds)
  useEffect(() => {
    if (error && !modal) warning.current?.scrollIntoView({ block: 'nearest' })
  }, [error, modal])
  useEffect(() => {
    const capture = camera.current
    // Some system pickers report a refusal as cancellation. Do not assume
    // permission or keep prompting. The regular picker remains available.
    const cancelled = () =>
      announce(
        fr
          ? 'Aucune photo prise. Réessayez ou choisissez une photo enregistrée.'
          : 'No photo taken. Try again or choose a saved photo.',
      )
    capture?.addEventListener('cancel', cancelled)
    return () => capture?.removeEventListener('cancel', cancelled)
  }, [fr])
  useEffect(() => {
    let live = true
    if (workspace)
      storage(workspace)
        .then((assets) => {
          if (live) save(assets)
        })
        .catch((e) => {
          if (live) report(message(e))
        })
    if (rights.enabled('packs') && picker)
      library()
        .then((data) => {
          if (live) setPacks(installed(data.packs))
        })
        .catch(() => {})
    return () => {
      live = false
    }
  }, [workspace])
  const all = [...included, ...local, ...(!rights.enabled('packs') ? [] : x ? installed(x.kits.data.packs) : packArt), ...backgrounds]
  const current = pref.collections.find((g) => g.id === group) ?? pref.collections[0]
  const matches = all.filter(
    (a) =>
      (tab === 'On device' ||
        (tab === 'My uploads' && a.collection === 'My uploads') ||
        (tab === 'Saved' && pref.saved.includes(a.id)) ||
        (tab === 'Backgrounds' && a.kind === 'Background') ||
        (tab === 'Collections' && current?.items.includes(a.id))) &&
      (kind === 'All media' || a.kind === kind) &&
      (sector === 'All subjects' || a.category === sector) &&
      matchesSearch(a, query),
  )
  const split = tab === 'On device' && kind === 'All media' && !query && sector === 'All subjects'
  const results = split ? matches.filter((a) => a.kind === 'Photo') : matches
  const count = split ? 8 : 12,
    pages = Math.ceil(results.length / count),
    n = Math.max(0, Math.min(page, pages - 1))
  const images = results.slice(n * count, (n + 1) * count)
  const visible = split ? [...images, ...backgrounds.slice(0, 4)] : images
  const choice: Asset | undefined = visible.find((a) => a.id === selected) || visible[0]
  function store(next: Preferences) {
    update(next)
    if (!workspace) {
      report('Collections and saved images are available for this session only.')
      return
    }
    try {
      localStorage.setItem(workspace + '.studio-media-v1', JSON.stringify(next))
    } catch {
      report('Cannot save updates. Check storage on this device.')
    }
  }
  function reset(t: Tab) {
    announce('')
    setOnline(false)
    view(undefined)
    showMedium('image')
    visit(t)
    change(0)
    filter('All subjects')
    type('All media')
    search('')
    report('')
    show(null)
  }
  function launch(p: Panel) {
    report('')
    show(p)
  }
  function addGroup() {
    const name = label.trim()
    if (!name) return
    if (pref.collections.some((g) => g.name.toLowerCase() === name.toLowerCase()))
      return report('A collection already uses this name.')
    const item = { id: id(), name, items: choice ? [choice.id] : [] }
    reset('Collections')
    rename('')
    collection(item.id)
    store({ ...pref, collections: [item, ...pref.collections] })
  }
  function toggle(items: string[], id: string) {
    return items.includes(id) ? items.filter((v) => v !== id) : [id, ...items]
  }
  function bookmark(a: Asset) {
    store({ ...pref, saved: toggle(pref.saved, a.id) })
  }
  function addTo(key: string) {
    if (choice)
      store({
        ...pref,
        collections: pref.collections.map((g) =>
          g.id === key ? { ...g, items: toggle(g.items, choice.id) } : g,
        ),
      })
  }
  async function addAssets(items: Asset[]) {
    if (!items.length) return
    const stored = await storage(workspace, { kind: 'add', items })
    save(stored)
    reset('My uploads')
    const first = stored.findIndex((a) => sameImage(a, items[0]))
    pick(stored[first].id)
    change(Math.floor(first / 12))
    if (items.some((item) => !stored.some((a) => a.id === item.id)))
      announce(fr ? 'Les doublons ont été ignorés.' : 'Duplicate images were skipped.')
  }
  function focusSelection() {
    requestAnimationFrame(() => {
      const box = inspector.current
      if (box && (box.parentElement?.offsetWidth ?? 0) <= 830) {
        box.scrollIntoView({ block: 'end' })
        box.focus({ preventScroll: true })
      }
    })
  }
  function openFiles(input: HTMLInputElement | null) {
    report('')
    announce('')
    try {
      input?.click()
    } catch (e) {
      report(message(e))
    }
  }
  async function upload(list: File[]) {
    if (!list.length || busy) return
    if (list.length > 20) return report('Choose up to 20 images at once.')
    report('')
    working(true)
    try {
      const items: Asset[] = []
      for (const file of list) {
        const info = await prepareImage(file)
        items.push({
          ...asAsset(info.src, photoName(file.name)),
          ...info,
          origin: file.name.slice(0, 200),
        })
      }
      await addAssets(items)
      if (list.length === 1) focusSelection()
    } catch (e) {
      report(message(e))
    } finally {
      working(false)
    }
  }
  async function saveDetails() {
    if (!choice || busy || !localSource(choice)) return
    working(true)
    try {
      const values: Details = { tags: draft.tags.trim() }
      if (choice.source === 'My uploads') {
        values.origin = draft.origin?.trim()
        values.rights = draft.rights?.trim()
      }
      save(await storage(workspace, { kind: 'details', id: choice.id, values }))
      launch(null)
      announce(fr ? 'Détails enregistrés.' : 'Details saved.')
    } catch (e) {
      report(message(e))
    } finally {
      working(false)
    }
  }
  async function relink(file?: File) {
    if (!file || !choice || busy || !missing(choice) || choice.source !== 'My uploads') return
    const key = choice.id
    working(true)
    report('')
    try {
      const values = await prepareImage(file)
      save(await storage(workspace, { kind: 'relink', id: key, values }))
      failImage((old) => old.filter((id) => id !== key))
      announce(fr ? 'Original réassocié.' : 'Original relinked.')
    } catch (e) {
      report(message(e))
    } finally {
      working(false)
    }
  }
  async function remove() {
    if (!choice || busy || choice.collection !== 'My uploads') return
    working(true)
    try {
      save(await storage(workspace, { kind: 'remove', id: choice.id }))
      show(null)
      store({
        collections: pref.collections.map((g) => ({
          ...g,
          items: g.items.filter((v) => v !== choice.id),
        })),
        saved: pref.saved.filter((v) => v !== choice.id),
      })
    } catch (e) {
      report(message(e))
    } finally {
      working(false)
    }
  }
  async function stockPhoto(
    url: string,
    credit: string,
    title?: string,
    provider?: { source: string; sourceUrl: string; license: string },
  ) {
    const item = asAsset(
      url,
      title?.trim().slice(0, 80) || 'Stock photo · ' + (credit || 'Imported').slice(0, 38),
      credit,
    )
    item.source = 'Online stock'
    item.tags = ''
    if (provider) {
      item.rights = provider.license
      item.origin = provider.source + ' · ' + provider.sourceUrl
    }
    working(true)
    try {
      await addAssets([item])
      if (picker) {
        recordChoice(workspace, url, credit)
        picker.choose(url, credit)
        picker.close()
      }
    } finally {
      working(false)
    }
  }
  async function generatedImage(item: Creation) {
    const info=await prepareImage(item.file)
    const name=labelFor(item,fr)
    const asset: Asset={...asAsset(info.src,name,item.credit),...info,source:'Generated',category:'Generated',tags:'',rights:item.engine.licence,origin:item.engine.provider+' · '+item.engine.model}
    return asset
  }
  async function insertResult(item:Creation,layer:boolean){
    if(item.engine.kind==='image'){
      const {outputFormat}=await import('./recordingProject')
      return use(await generatedImage(item),layer,outputFormat(item))
    }
    if(!rights.enabled('video') || !x)return
    if(item.engine.kind!=='video'&&!rights.enabled('video.audio'))throw Error('Audio · '+rights.unlock('video.audio'))
    const {newMovie}=await import('./recordingProject')
    x.newVideo(await newMovie(item,x.p.locale,x.kits.data.brand??undefined))
  }
  function generateFrom(text:string) {
    seedPrompt(text);setOnline(false);view('generate');report('');announce('')
  }
  function useLibraryPhoto(src: string, name: string, libraryPack?: Layer['libraryPack'], libraryItem?:string) {
    // This is a project copy. Do not reclassify pack originals as personal uploads.
    return use({ id: id(), name, src, kind: 'Photo', tags: '', category: 'Photo',
      source: libraryPack ? 'Installed pack' : 'Included on device', collection: libraryPack || 'Verso',
    }, true, undefined, libraryPack, libraryItem)
  }
  async function use(a: Asset, layer = false, format?:import('../projects/model').Format, libraryPack?: Layer['libraryPack'], libraryItem=ruleFor(a)) {
    if (busy || libraryItem&&!rights.requireAccess(libraryItem)) return
    working(true)
    report('')
    try {
      // Only image layers support transparency. Recover it from the private
      // original, including uploads made before transparent layers existed.
      const original = a.original
      const asLayer = picker ? picker.layer : layer
      const url = asLayer && original && (original.type === 'image/png' || original.type === 'image/webp')
        ? await photo(original, 'layer', 1920) : await jpegSource(a.src)
      if (!validLayerPhoto(url)) throw Error('Choose a valid image.')
      if(libraryItem&&!currentRights.current.requireAccess(libraryItem))return
      if (picker) {
        recordChoice(workspace, url, a.credit)
        picker.choose(url, a.credit, libraryPack,libraryItem)
        picker.close()
        return
      }
      if (!x) return
      const page: Page = blankPage(x.kits.data.brand ?? undefined)
      const detail = a.credit || ''
      // Camera filenames can include a location, date or person's name.
      // Keep the source label in the private library, out of shared designs.
      const personal = a.source === 'My uploads' && a.format !== 'SVG'
      const name = personal ? 'Photo' : a.name
      page.en = { ...page.en, caption: detail, alt: personal ? '' : name }
      page.fr = { ...page.fr, caption: detail, alt: personal ? '' : name }
      if (layer)
        page.layers = [
          {
            id: id(),
            kind: 'image',
            name: name.slice(0, 60),
            photo: url,
            libraryPack, libraryItem,
            x: 0.08,
            y: 0.14,
            w: 0.84,
            h: 0.72,
          },
          ...stack(page),
        ]
      else {
        page.background = { name: name.slice(0, 80), src: url }
        page.shade = 0
      }
      x.open({ ...createProject(), name, ...(format?{format}:{}), pages: [page] })
    } catch (e) {
      report(message(e))
    } finally {
      working(false)
    }
  }
  const card = (a: Asset) => (
    <div className="ml-card" key={a.id}>
      <button
        className="ml-thumb" data-access={ruleFor(a)}
        aria-label={'Preview ' + a.name}
        aria-pressed={choice?.id === a.id}
        onClick={() => {
          pick(a.id)
          focusSelection()
        }}
      >
        {missing(a) ? (
          <span className="ml-file-warning">
            <FileWarning />
            {fr ? 'Original manquant' : 'Missing original'}
          </span>
        ) : (
          <img
            src={a.src}
            alt=""
            onError={() => {
              if (localSource(a)) failImage((old) => (old.includes(a.id) ? old : [...old, a.id]))
            }}
          />
        )}
      </button>
      <div className="sx">
        <b>{a.name}</b>
        {gap}
        <button
          className="iconbtn"
          title={pref.saved.includes(a.id) ? 'Unsave' : 'Save'}
          aria-label={'Bookmark ' + a.name}
          aria-pressed={pref.saved.includes(a.id)}
          onClick={() => bookmark(a)}
        >
          <Bookmark fill={pref.saved.includes(a.id) ? 'currentColor' : 'none'} />
        </button>
      </div>
    </div>
  )
  function openOnline() {
    report('')
    show(null)
    view(undefined)
    setOnline(true)
  }
  const onlineOffer = (
    <button className="ml-lookup" onClick={openOnline}>
      <Globe size={16} />
      <span>Find {query.trim() ? '“' + query.trim() + '”' : 'free images'} online</span>
      <ArrowRight size={16} />
    </button>
  )
  const groupButton = (
    <button data-access="action.media.new_collection"
      className="sb ml-new"
      aria-label="New collection"
      title="New collection"
      onClick={() => launch('new')}
    >
      <FolderPlus />
      <span>New collection</span>
    </button>
  )
  const uploadButton = (
    <button className="sb dark" disabled={busy} onClick={() => openFiles(files.current)}>
      <Upload />
      {busy ? 'Preparing…' : 'Upload media'}
    </button>
  )
  const onlineNote = choice?.credit && <small className="ml-credit">Photo credit · {choice.credit}</small>
  const chosen = choice && (
    <aside className="ml-selected" tabIndex={-1} ref={inspector} aria-label="Selected image">
      <button
        className="ml-back"
        onClick={() => {
          const thumb = inspector.current?.parentElement?.querySelector<HTMLButtonElement>(
            '.ml-thumb[aria-pressed="true"]',
          )
          thumb?.scrollIntoView({ block: 'center' })
          thumb?.focus({ preventScroll: true })
        }}
      >
        <ChevronLeft size={15} /> Back to images
      </button>
      <div className="sx">
        <h3>{choice.name}</h3>
        {gap}
        <button
          className="iconbtn"
          disabled={!!missing(choice)}
          aria-label="Expand image"
          onClick={() => launch('zoom')}
        >
          <Maximize2 />
        </button>
      </div>
      <small>
        {choice.category} &nbsp;·&nbsp; {choice.kind}
      </small>
      {missing(choice) ? (
        <div className="ml-missing">
          <FileWarning />
          <strong>{fr ? 'Original manquant' : 'Missing original'}</strong>
          {choice.source === 'My uploads' ? (
            <>
              <small>
                {fr
                  ? 'Sélectionnez le fichier initial pour conserver ses détails et collections.'
                  : 'Choose the original file to keep its details and collections.'}
              </small>
              <button data-access="action.media.relink_original" className="sb" disabled={busy} onClick={() => openFiles(replacement.current)}>
                <Link2 />
                {fr ? 'Réassocier l’original' : 'Relink original'}
              </button>
              <input
                type="file"
                hidden
                aria-label="Choose original file"
                accept={acceptedImages}
                ref={replacement}
                onChange={(e) => {
                  void relink(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </>
          ) : (
            <small>
              {fr
                ? 'Réimportez cette image depuis sa source.'
                : 'Import the image again from its provider.'}
            </small>
          )}
        </div>
      ) : (
        <button data-access="action.media.inspect_image" className="ml-full" aria-label="Inspect image" onClick={() => launch('zoom')}>
          <img
            key={choice.id}
            src={choice.src}
            alt={choice.name}
            onLoad={(e) =>
              measure({
                id: choice.id,
                text: e.currentTarget.naturalWidth + ' × ' + e.currentTarget.naturalHeight + ' px',
              })
            }
          />
        </button>
      )}
      <div className="ml-info">
        <div>
          Collection{gap}
          <button data-access="action.media.change_collections"
            className="ml-link"
            aria-label="Change collections"
            onClick={() => launch('collection')}
          >
            {pref.collections.find((g) => g.items.includes(choice.id))?.name ?? choice.collection}
          </button>
        </div>
        <div>
          Dimensions{gap}
          <b>{missing(choice) ? '—' : dimensions?.id === choice.id ? dimensions.text : '…'}</b>
        </div>
        <div>
          Source{gap}
          <b>
            {choice.source}
            {choice.format ? ' · ' + choice.format : ''}
          </b>
        </div>
        {localSource(choice) && (
          <>
            <div className="ml-detail-line">
              {fr ? 'Droits' : 'Rights'}
              {gap}
              <b>{choice.rights || (fr ? 'À vérifier' : 'Unverified')}</b>
            </div>
            {choice.tags && choice.tags !== choice.credit && (
              <div className="ml-detail-line">
                {fr ? 'Mots-clés' : 'Tags'}
                {gap}
                <b>{choice.tags}</b>
              </div>
            )}
            <button data-access="action.media.edit_details"
              className="ml-meta"
              disabled={busy}
              onClick={() => {
                edit({
                  origin: choice.origin ?? '',
                  rights: choice.rights ?? '',
                  tags: choice.tags === choice.credit ? '' : choice.tags,
                })
                launch('details')
              }}
            >
              <Tag size={15} />
              {fr ? 'Modifier les détails' : 'Edit details'}
            </button>
          </>
        )}
      </div>
      {onlineNote}
      {choice.source === 'My uploads' && choice.original && choice.format !== 'SVG' && (
        <small className="ml-private">
          {fr
            ? 'Original sur cet appareil. Le projet reçoit une copie sans données de localisation.'
            : 'Original kept on this device. The design uses a copy without location metadata.'}
        </small>
      )}
      <div className="sx ml-available">
        {!missing(choice) && (
          <>
            <CircleCheck /> Available offline
          </>
        )}
        {gap}
        <button data-access="action.media.add_to_collection"
          className="iconbtn"
          title="Add to collection"
          aria-label="Add to collection"
          onClick={() => launch('collection')}
        >
          <FolderPlus />
        </button>
        {choice.collection === 'My uploads' && (
          <button
            className="iconbtn"
            title="Delete image"
            aria-label="Delete image"
            onClick={() => launch('delete')}
          >
            <Trash2 />
          </button>
        )}
      </div>
      {!missing(choice) && (
        <button className="sb dark" data-access={ruleFor(choice)} disabled={busy} onClick={() => use(choice)}>
          <ImageIcon />
          {picker ? 'Choose image' : 'Use as background'}
        </button>
      )}
      {!picker && !missing(choice) && (
        <button className="sb" data-access={ruleFor(choice)} disabled={busy} onClick={() => use(choice, true)}>
          <Layers3 />
          Insert as layer
        </button>
      )}
    </aside>
  )
  const titles = {
    details: fr ? 'Détails de l’image' : 'Image details',
    new: 'New collection',
    filter: 'Filter media',
    zoom: choice?.name || 'Preview',
    collection: 'Add to collections',
    delete: 'Remove uploaded image?',
    packs: 'Background packs',
  }
  return (
    <section
      className={'ml' + (picker ? ' ml-picker' : '')}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault()
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault()
          void upload(Array.from(e.dataTransfer.files))
        }
      }}
    >
      <input
        hidden
        type="file"
        multiple
        ref={files}
        aria-label="Upload images"
        accept={acceptedImages}
        onChange={(e) => {
          void upload(Array.from(e.target.files || []))
          e.target.value = ''
        }}
      />
      <input data-access="action.media.camera_photo"
        hidden
        type="file"
        ref={camera}
        aria-label={fr ? 'Photo de l’appareil' : 'Camera photo'}
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (file) void upload([file])
          else announce(fr ? 'Choisissez une photo enregistrée.' : 'Choose a saved photo instead.')
        }}
      />
      <div className="sx ml-top">
        {!picker && <h1>Media library</h1>}
        {gap}
        {!online && !mode && groupButton}
        <button data-access="action.media.take_photo" className="sb ml-camera" disabled={busy} onClick={() => openFiles(camera.current)}>
          <Camera />
          {fr ? 'Prendre une photo' : 'Take photo'}
        </button>
        {uploadButton}
      </div>
      <nav className="ml-tabs" aria-label="Media sources">
        <button data-access="action.media.on_device"
          aria-current={!online && !mode && tab === 'On device' ? 'page' : undefined}
          onClick={() => reset('On device')}
        >
          <HardDrive size={16} /> On device
        </button>
        <button data-access="action.media.photos" aria-current={!online && !mode && tab === 'Photos' ? 'page' : undefined}
          onClick={() => reset('Photos')}>
          <ImageIcon size={16}/> Photos
        </button>
        <button data-access="assets.online" className="ml-online" aria-current={online ? 'page' : undefined} onClick={openOnline}>
          <Globe size={16} /> {picker ? (fr ? 'Trouver des images' : 'Find free images') : fr ? 'Rechercher des médias' : 'Find media'}
        </button>
        {rights.enabled('ai') && <button data-access="ai" aria-current={mode?'page':undefined} onClick={()=>generateFrom(query)}>
          <Component size={16}/>{fr?'Générer':'Generate'}
        </button>}
        {tabs.map((name) => (
          <button
            key={name}
            aria-current={!online && !mode && tab === name ? 'page' : undefined}
            onClick={() => reset(name)}
          >
            {name}
          </button>
        ))}
      </nav>
      {error && !modal && (
        <p ref={warning} className="ml-warning" role="alert">
          {error}
        </p>
      )}
      {!error && notice && !modal && (
        <p role="status" className="ml-notice">
          {notice}
        </p>
      )}
      {rights.enabled('ai') && mode ? (
        <Generate fr={fr} mode={mode} change={view} scope={picker?'picker':'home'}
          initial={creativePrompt} initialKind={medium} insert={insertResult}
          saveImage={async item=>{await addAssets([await generatedImage(item)])}}/>
      ) : online && !rights.enabled('assets.online') ? (
        <OnlineMediaNotice inline close={() => setOnline(false)} onOffline={() => reset('On device')} />
      ) : online ? (<>
        {rights.enabled('video') && !picker&&<div className="gen"><div className="gen-head"><div className="gen-types">
          {(['image','video','audio'] as const).map((v,n)=><button key={v} aria-pressed={v===medium} onClick={()=>showMedium(v)}>
            {[fr?'Images':'Images',fr?'Vidéo':'Video','Audio'][n]}
          </button>)}
        </div></div></div>}
        {medium!=='image'?<RecordingSearch key={medium} kind={medium} insert={insertResult} fr={fr} initial={query} generate={generateFrom}/>:<Stock
          inline
          initialQuery={query}
          onGenerate={rights.enabled('ai') ? generateFrom : undefined}
          saveOnly={!picker}
          onPick={stockPhoto}
          close={() => setOnline(false)}
          onOffline={() => reset('On device')}
        />}
      </>
      ) : tab === 'Photos' ? (
        <Suspense fallback={<p>{fr ? 'Chargement…' : 'Loading…'}</p>}>
          <PhotoLibrary choose={useLibraryPhoto}/>
        </Suspense>
      ) : (
        <div className="ml-grid">
          <div className="ml-library">
            <div className="sx ml-search">
              <label>
                <Search />
                <input
                  type="search"
                  aria-label="Search media"
                  placeholder={fr ? 'Nom, mots-clés, source ou droits' : 'Name, tags, source or rights'}
                  value={query}
                  onChange={(e) => {
                    search(e.target.value)
                    change(0)
                  }}
                />
              </label>
              {tab !== 'Backgrounds' && (
                <label>
                  <select data-access="action.media.media_type"
                    aria-label="Media type"
                    value={kind}
                    onChange={(e) => {
                      type(e.target.value)
                      change(0)
                    }}
                  >
                    <option>All media</option>
                    <option>Photo</option>
                    <option>Background</option>
                  </select>
                  <ChevronDown />
                </label>
              )}
              <button data-access="action.media.filters"
                className="sb"
                aria-pressed={sector !== 'All subjects'}
                onClick={() => launch('filter')}
              >
                <SlidersHorizontal />
                Filters
              </button>
            </div>
            {query.trim() && images.length > 0 ? onlineOffer : null}
            {tab === 'Collections' && current && (
              <div className="sx ml-groups">
                <select data-access="action.media.collection"
                  aria-label="Collection"
                  value={current.id}
                  onChange={(e) => {
                    collection(e.target.value)
                    change(0)
                  }}
                >
                  {pref.collections.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
                {gap}
                <button data-access="action.media.browse_media" className="ml-link" onClick={() => reset('On device')}>
                  Browse media <ArrowRight />
                </button>
              </div>
            )}
            {rights.enabled('packs') && tab === 'Backgrounds' && x && (
              <div className="sx ml-groups">
                <h3>Backgrounds</h3>
                {gap}
                <button data-access="action.media.manage_packs" className="sb small" onClick={() => launch('packs')}>
                  <Layers3 />
                  Manage packs
                </button>
              </div>
            )}
            {!!images.length ? (
              <div className="ml-cards">{images.map(card)}</div>
            ) : (
              <div className="ml-empty">
                <h3>
                  {query.trim()
                    ? 'No matching images in this view.'
                    : tab === 'Saved' && !pref.saved.length
                      ? 'Bookmark images to find them here.'
                      : tab === 'Collections'
                        ? 'Select an image to add to a collection.'
                        : tab === 'My uploads'
                          ? 'Upload a JPEG, PNG, WebP or static SVG image.'
                          : 'No images match these filters.'}
                </h3>
                {onlineOffer}
                <button data-access="action.media.explore_all_images" className="sb" onClick={() => reset('On device')}>
                  Explore all images
                </button>
              </div>
            )}
            {split && (
              <>
                <div className="sx ml-bg-title">
                  <h2>Backgrounds</h2>
                  {gap}
                  <button data-access="action.media.browse_all" className="ml-link" onClick={() => reset('Backgrounds')}>
                    Browse all <ArrowRight />
                  </button>
                </div>
                <div className="ml-cards ml-bgs">{backgrounds.slice(0, 4).map(card)}</div>
              </>
            )}
            {pages > 1 && (
              <div className="sx ml-pages">
                <small>
                  {n * count + 1}–{n * count + images.length} of {results.length} images
                </small>
                {gap}
                <button
                  className="iconbtn"
                  aria-label="Previous images"
                  disabled={n === 0}
                  onClick={() => change(n - 1)}
                >
                  <ChevronLeft />
                </button>
                <small>
                  {n + 1} / {pages}
                </small>
                <button
                  className="iconbtn"
                  aria-label="Next images"
                  disabled={n === pages - 1}
                  onClick={() => change(n + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
            )}
          </div>
          {chosen}
        </div>
      )}
      {modal && (
        <Dialog
          title={titles[modal]}
          close={() => launch(null)}
          width={modal === 'zoom' ? 780 : modal === 'packs' ? 640 : 485}
        >
          <div className="ml-dialog">
            {modal === 'details' && choice && (
              <form
                className="ml-details"
                onSubmit={(e) => {
                  e.preventDefault()
                  void saveDetails()
                }}
              >
                <strong>{choice.name}</strong>
                <label>
                  {fr ? 'Mots-clés' : 'Tags'}
                  <input data-access="action.media.tags"
                    maxLength={240}
                    value={draft.tags}
                    onChange={(e) => edit({ ...draft, tags: e.target.value })}
                    placeholder={fr ? 'Équipe, campagne, 2026' : 'Team, campaign, 2026'}
                  />
                </label>
                <label>
                  {fr ? 'Source ou auteur' : 'Source or creator'}
                  <input data-access="action.media.source_or_creator"
                    maxLength={200}
                    readOnly={choice.source !== 'My uploads'}
                    value={draft.origin || ''}
                    onChange={(e) => edit({ ...draft, origin: e.target.value })}
                  />
                </label>
                <label>
                  {fr ? 'Droits d’utilisation' : 'Usage rights'}
                  <input data-access="action.media.usage_rights"
                    maxLength={200}
                    readOnly={choice.source !== 'My uploads'}
                    value={draft.rights || ''}
                    onChange={(e) => edit({ ...draft, rights: e.target.value })}
                    placeholder={fr ? 'À vérifier' : 'Unverified'}
                  />
                </label>
                {onlineNote}
                <small>
                  {fr
                    ? 'Vérifiez les autorisations avant toute publication. Ces notes restent sur cet appareil.'
                    : 'Confirm permission before publishing. These notes stay on this device.'}
                </small>
                {choice.format && choice.format !== 'JPEG' && (
                  <small>
                    {choice.original && (choice.format === 'PNG' || choice.format === 'WebP')
                      ? (fr ? 'La transparence est conservée dans les calques. Les fonds utilisent une copie JPEG.'
                        : 'Image layers keep transparency. Backgrounds use a JPEG copy.')
                      : (fr ? 'Le projet utilise une copie JPEG sur fond blanc.'
                        : 'Designs use a JPEG copy on a white background.')}
                  </small>
                )}
                <button className="sb dark" type="submit" disabled={busy}>
                  {fr ? 'Enregistrer les détails' : 'Save details'}
                </button>
              </form>
            )}
            {modal === 'new' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  addGroup()
                }}
              >
                <label>
                  Collection name
                  <input data-access="action.media.collection_name"
                    autoFocus
                    value={label}
                    maxLength={64}
                    onChange={(e) => rename(e.target.value)}
                  />
                </label>
                {choice && <small>The selected image “{choice.name}” will be included.</small>}
                <button data-access="action.media.create_collection" type="submit" className="sb dark" disabled={!label.trim()}>
                  Create collection
                </button>
              </form>
            )}
            {modal === 'filter' && (
              <>
                <label>
                  Subject
                  <select data-access="action.media.subject"
                    value={sector}
                    onChange={(e) => {
                      filter(e.target.value)
                      change(0)
                    }}
                  >
                    {['All subjects', ...new Set(all.map((a) => a.category))].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <div className="sx">
                  <button className="sb" onClick={() => reset(tab)}>
                    Clear filters
                  </button>
                  {gap}
                  <button data-access="action.media.show" className="sb dark" onClick={() => launch(null)}>
                    Show {matches.length} results
                  </button>
                </div>
              </>
            )}
            {modal === 'zoom' && choice && (
              <>
                <img className="ml-zoom" alt={choice.name} src={choice.src} />
                {onlineNote}
                <button className="sb dark" data-access={ruleFor(choice)} disabled={busy} onClick={() => use(choice)}>
                  {picker ? 'Choose image' : 'Use as background'}
                </button>
              </>
            )}
            {modal === 'collection' && choice && (
              <>
                {pref.collections.map((g) => (
                  <label className="sx" key={g.id}>
                    <input
                      type="checkbox"
                      checked={g.items.includes(choice.id)}
                      onChange={() => addTo(g.id)}
                    />
                    {g.name}
                  </label>
                ))}
                {groupButton}
                <button className="sb dark" onClick={() => launch(null)}>
                  Done
                </button>
              </>
            )}
            {modal === 'delete' && (
              <>
                <p>
                  Remove “{choice?.name}” from this library and its collections? Saved designs retain the
                  embedded image.
                </p>
                <div className="sx">
                  <button className="sb" onClick={() => launch(null)}>
                    Cancel
                  </button>
                  {gap}
                  <button className="sb dark" disabled={busy} onClick={remove}>
                    Remove image
                  </button>
                </div>
              </>
            )}
            {rights.enabled('packs') && modal === 'packs' && x && (
              <PackPanel
                kits={x.kits}
                notify={x.notify}
                apply={(bg) => {
                  show(null)
                  void use({
                    id: id(),
                    name: bg.name,
                    src: bg.src,
                    kind: 'Background',
                    source: 'Installed pack',
                    category: 'Pack',
                    collection: 'Pack',
                    tags: '',
                  })
                }}
              />
            )}
            {error && <small role="alert">{error}</small>}
          </div>
        </Dialog>
      )}
    </section>
  )
}
