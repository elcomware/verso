import { localNamespace } from '../../adapters/platform'
import { MediaDestination, type Destination } from './MediaDestination'
import { MixedDiscovery } from './MixedDiscovery'
import { imageRows, type PackDiscoveryTarget } from './discoveryIndex'
import { intakeDestinations, type IntakeDestination } from './intakeDestinations'
import { blankContent } from '../creation/blankContent'
import {MediaReview,type MediaStep} from './MediaReview'
import './mediaReview.css'
import {imageOriginal} from '../../adapters/creativeLibrary'
import type {ImageSource} from '../../ports/imageSource'
import {workingHash} from '../projects/dependencies'
import {hash as digestBytes} from '../../ports/nativeFiles'
import {useOperation} from '../../ui/useOperation'
import { ownerScope } from '../../adapters/ownerScope.ts'
import { styleFor } from './versopack'
import { CreativePacks } from './CreativePacks'
import { creativeLibrary } from '../../adapters/creativeLibrary'
import type { Installed } from '../../ports/creative'
import { neutral } from '../brand/brand'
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
  Grid2X2,
  List,
  Image as ImageIcon,
  Layers3,
  Maximize2,
  Pencil,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  Type,
  Box,
  Film,
} from 'lucide-react'
import { library, PackPanel } from '../brand/Kits'
import { blankPage, createProject, id, type Page } from '../projects/model'
import { stack, type Layer } from '../layers/layers'
import { ImageProblem, acceptedImages, imageIssue, prepareImage, matchesSearch, sameImage, rightsEvidence, type RightsEvidence } from './mediaFiles'
import { Dialog } from '../../ui/UI'
import { RecordingSearch } from './RecordingSearch'
import { Generate, type Mode } from '../ai/Generate'
import { Component } from 'lucide-react'
import { type Creation, labelFor } from './recordingLibrary'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { PreviewActions } from '../plans/PreviewActions'
import { OnlineMediaNotice, Stock, type Download } from './Stock'
import type { WorkProps } from '../workspace/Workspace'
import { jpegSource } from '../catalog/catalog'
import { validLayerPhoto } from './raster'
import { photo } from '../rendering/render'
import {
  recordChoice,
  photoAccess,
  mediaRule as ruleFor,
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
import { CategoryIcon, categoryColor } from '../../ui/CategoryIcon'
import '../../ui/creativeMaterial.css'

import type { ShelfKind } from './MediaShelf'
const MediaShelf = lazy(() => import('./MediaShelf'))
const PhotoLibrary = lazy(() => import('../creative/PhotoLibrary'))
type PickerProps = {
  tab?: 'Saved'
  layer?: boolean
  choose: (url: string, credit?: string, libraryPack?: Layer['libraryPack'], libraryItem?:string,sourceImage?:ImageSource) => void
  close: () => void
  workspace: string
}
type Panel = 'intake' | 'destination' | 'details' | 'new' | 'filter' | 'zoom' | 'collection' | 'delete' | 'packs' | null
type Tab = 'Discover' | 'On device' | 'Photos' | 'My uploads' | 'Backgrounds' | 'Collections' | 'Saved'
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

type MediaProps = WorkProps & { reveal?: {id: string; workspace: string}; revealed?: () => void; openPackCatalogue?: (target:PackDiscoveryTarget)=>void }
export function Media(x: MediaProps) {
  return <Browser key={x.workspace} workspace={x.workspace} x={x} />
}
export function MediaPicker({ workspace, ...props }: PickerProps) {
  const {fr}=usePolicy()
  return (
    <Dialog title={fr?'Choisir une image':'Choose an image'} width={1180} close={props.close}>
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
  x?: MediaProps
  picker?: Omit<PickerProps, 'workspace'>
}) {
  const rights=usePolicy()
  const [includeOriginal,approveOriginal]=useState('')
  const beginImage=useOperation(workspace,x?.p.id,rights.plan,JSON.stringify(rights.matrix),JSON.stringify(rights.licences),rights.can('projects.read'),rights.can('assets.read'),rights.can('projects.write'),rights.enabled('packs'))
  const currentRights=useRef(rights)
  currentRights.current=rights
  const [shelf,openShelf]=useState<ShelfKind>()
  const [recordingTarget,setRecordingTarget]=useState<{id:string;kind:'video'|'audio'|'voice'}>()
  const [medium,showMedium]=useState<'image'|'video'|'audio'>('image')
  const [mode,view]=useState<Mode>()
  const [creativePrompt,seedPrompt]=useState('')
  const [online, setOnline] = useState(false)
  const [notice, announce] = useState('')
  const [broken, failImage] = useState<string[]>([])
  const [draft, edit] = useState<Details>({ tags: '' })
  const [publishCredit,includeCredit]=useState(false)
  const replaceInput=useRef<HTMLInputElement>(null)
  const replacement = useRef<HTMLInputElement>(null)
  const localSource = (a: Asset) => a.collection === 'My uploads'
  const missing = (a: Asset) =>
    localSource(a) &&
    (!a.src || broken.includes(a.id) || (a.format && a.source === 'My uploads' && !a.original))
  const fr = x ? x.p.locale === 'fr' : rights.fr
  const t = (en:string, french:string) => fr ? french : en
  const tabLabels: Record<Tab, string> = {
    Discover:'Découvrir', 'On device': 'Sur cet appareil', Photos: 'Photos', 'My uploads': 'Mes imports',
    Backgrounds: 'Arrière-plans', Collections: 'Collections', Saved: 'Favoris',
  }
  const localAccess=(a:Asset,item=ruleFor(a))=>item ? photoAccess(item) : a.source==='Installed pack' ? ['packs'] : []
  const displayName = (a:Asset) => {
    const key=ruleFor(a)
    return fr && key && rights.label(key)!==key ? rights.label(key) : a.name
  }
  const message = (e: unknown) => imageIssue(e, fr)
  const [tab, visit] = useState<Tab>(picker?.tab ?? 'On device')
  const [loaded, markLoaded] = useState(!workspace)
  const [local, save] = useState<Asset[]>([]),
    [packArt, setPacks] = useState<Asset[]>([])
  const [pref, update] = useState(() => preferences(workspace))
  const [query, search] = useState(''),
    [kind, type] = useState('All media'),
    [sector, filter] = useState('All subjects')
  const [expanded,expand]=useState(false)
  const [libraryView,setLibraryView]=useState<'grid'|'list'>('grid')
  const [order,setOrder]=useState<'library'|'name'>('library')
  const [discoverySelection, selectDiscovery] = useState<string>()
  const [selected, pick] = useState('facade'),
    [group, collection] = useState(''),
    [page, change] = useState(0)
  const [label, rename] = useState(''),
    [modal, show] = useState<Panel>(null),
    [error, report] = useState(''),
    [busy, working] = useState(false)
  const [review,stageMedia]=useState<MediaStep>()
  const [progress,showProgress]=useState('')
  const canWrite=rights.can('assets.write')
  const importOptions=intakeDestinations({
    fullWorkspace:!!x&&!picker,canRead:rights.can('assets.read'),canWriteAssets:canWrite,
    canWriteProjects:rights.can('projects.write'),videoScenes:rights.videoScenes,enabled:rights.enabled
  })
  const importRoutes=x&&rights.can('projects.write')&&rights.enabled('video')?[
    rights.enabled('video.audio')
      ?t('Video and audio: Video Maker → Import media.','Vidéo et audio : Studio vidéo → Importer des médias.')
      :t('Video: Video Maker → Import media.','Vidéo : Studio vidéo → Importer des médias.'),
    rights.enabled('video.stage')?t('3D models: use the 3D library tab.','Modèles 3D : onglet 3D de la médiathèque.'):''
  ].filter(Boolean).join(' '):undefined
  const beginIntake=useOperation(workspace,rights.plan,canWrite,rights.can('assets.read'))
  useEffect(()=>{stageMedia(undefined);working(false);showProgress('')},[workspace,rights.plan,canWrite,rights.can('assets.read')])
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
        .finally(() => { if (live) markLoaded(true) })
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
  const [portable,setPortable]=useState<Installed[]>([])
  const beginRefresh=useOperation(workspace,rights.enabled("packs"))
  async function refreshPacks(){
    const guard=beginRefresh()
    const rows=await creativeLibrary(workspace).list()
    guard();setPortable(rows)
  }
  const packsEnabled=rights.enabled('packs')
  useEffect(()=>{
    let live=true
    setPortable([])
    if(workspace && packsEnabled)creativeLibrary(workspace).list().then(rows=>{
      if(live)setPortable(rows)
    }).catch(()=>{if(live)report(message(new DOMException('','NotReadableError')))})
    return ()=>{live=false}
  },[workspace,packsEnabled])
  const reusable:Asset[]=packsEnabled?portable.flatMap(({manifest:m,assets})=>assets.flatMap(({meta:a,preview,recipe})=>
    m.privateWorkspace||!preview||recipe||!['image','background'].includes(a.type)?[]:[{
      id:'verso:'+m.id+':'+a.id,name:a.names[fr?'fr':'en'],src:preview,source:'Installed pack' as const,
      category:a.category,collection:m.id,kind:a.type==='background'?'Background' as const:'Photo' as const,
      tags:[a.names.en,a.names.fr,...a.keywords.en,...a.keywords.fr,a.subject,a.role,a.orientation,a.faceVisibility,a.copySpace,m.provenance].join(' '),
      origin:m.source,rights:m.license,credit:m.source+' · '+m.license,
      packRef:{pack:m,asset:a},
    }])):[]
  const all = [...included, ...local, ...reusable, ...(!rights.enabled('packs') ? [] : x ? installed(x.kits.data.packs) : packArt), ...backgrounds]
  const current = pref.collections.find((g) => g.id === group) ?? pref.collections[0]
  const [facets,setFacets]=useState<Record<string,string>>({})
  const evidenceLabels: Record<RightsEvidence,string> = {
    'provider-review': t('Check provider terms','Vérifier les conditions du fournisseur'),
    'pack-terms': t('Pack licence recorded','Licence du pack renseignée'),
    'user-note': t('My rights note recorded','Ma note de droits renseignée'),
    'source-note': t('Source terms recorded','Conditions de la source renseignées'),
    missing: t('No rights note','Aucune note de droits'),
  }
  const fields=[
    {key:'evidence',label:t('Rights evidence','Informations sur les droits'),values:(a:Asset)=>[rightsEvidence(a)]},
    {key:'license',label:t('Rights or licence note','Note de droits ou de licence'),values:(a:Asset)=>[a.rights]},
    {key:'format',label:t('Source format','Format source'),values:(a:Asset)=>[a.format ?? a.packRef?.asset.mime.split('/')[1]?.toUpperCase()]},
    {key:'role',label:t('Role','Rôle'),values:(a:Asset)=>a.packRef?.asset.role?.split(' ')??[]},
    {key:'orientation',label:t('Orientation','Orientation'),values:(a:Asset)=>[a.packRef?.asset.orientation]},
    {key:'faces',label:t('Face visibility','Visibilité des visages'),values:(a:Asset)=>[a.packRef?.asset.faceVisibility]},
    {key:'source',label:t('Source','Source'),values:(a:Asset)=>[a.packRef?.pack.source??a.source]},
    {key:'subject',label:t('Keyword','Mot-clé'),values:(a:Asset)=>a.packRef?.asset.keywords[fr?'fr':'en']??[]},
  ]
  const matches = all.filter(
    (a) =>
      (tab === 'On device' ||
        (tab === 'My uploads' && a.collection === 'My uploads') ||
        (tab === 'Saved' && pref.saved.includes(a.id)) ||
        (tab === 'Backgrounds' && a.kind === 'Background') ||
        (tab === 'Collections' && current?.items.includes(a.id))) &&
      (kind === 'All media' || a.kind === kind) &&
      fields.every(f=>!facets[f.key]||f.values(a).includes(facets[f.key])) &&
      (sector === 'All subjects' || a.category === sector) &&
      (matchesSearch(a,query) || (fr && matchesSearch({...a,name:displayName(a)},query))),
  )
  const split = !!picker && !Object.values(facets).some(Boolean) && tab === 'On device' && kind === 'All media' && !query && sector === 'All subjects'
  const filtered = split ? matches.filter((a) => a.kind === 'Photo') : matches
  const results = order === 'name' && !picker ? [...filtered].sort((a,b)=>displayName(a).localeCompare(displayName(b),fr?'fr':'en')) : filtered
  const sourceOptions = [...new Set(all.map(a=>a.packRef?.pack.source??a.source))].sort((a,b)=>a.localeCompare(b))
  const sourceLabel=(source:string)=>!fr?source:({'Included on device':'Inclus sur cet appareil','My uploads':'Mes imports','Online stock':'Banque d’images en ligne','Installed pack':'Pack installé','Generated':'Généré'} as Record<string,string>)[source]??source
  const count = split ? 8 : 12,
    pages = Math.ceil(results.length / count),
    n = Math.max(0, Math.min(page, pages - 1))
  const images = results.slice(n * count, (n + 1) * count)
  const visible = split ? [...images, ...backgrounds.slice(0, 4)] : images
  const discoveryChoice=modal&&tab==='Discover'&&discoverySelection?all.filter(a=>a.id===discoverySelection&&!missing(a)&&localAccess(a).every(key=>rights.enabled(key))):undefined
  const choice: Asset | undefined = discoveryChoice?(discoveryChoice.length===1&&rights.can('assets.read')?discoveryChoice[0]:undefined):visible.find((a) => a.id === selected) || visible[0]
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
    selectDiscovery(undefined)
    setRecordingTarget(undefined)
    openShelf(undefined)
    announce('')
    setOnline(false)
    view(undefined)
    showMedium('image')
    visit(t)
    change(0)
    setFacets({})
    filter('All subjects')
    type('All media')
    search('')
    report('')
    show(null)
  }
  function openDiscoveryImage(id:string){
    if(!rights.can('assets.read')||workspace!==localNamespace())return
    const candidates=all.filter(a=>a.id===id)
    const asset=candidates.length===1?candidates[0]:undefined
    if(!asset||missing(asset)||!localAccess(asset).every(key=>rights.enabled(key))){
      report(t('This asset is unavailable.','Ce média est indisponible.'))
      return
    }
    // Use the existing native detail dialog against this exact authorized
    // asset, without replacing Discover or losing its search/scroll state.
    selectDiscovery(asset.id)
    launch('zoom')
  }
  useEffect(() => {
    const target = x?.reveal
    if (!target || !loaded) return
    x.revealed?.()
    if (target.workspace !== workspace || !rights.can('assets.read')) return
    const asset = all.find(a => a.id === target.id)
    if (!asset || !localAccess(asset).every(k => rights.enabled(k))) {
      report(t('This asset is unavailable.', 'Ce média est indisponible.'))
      return
    }
    reset('On device')
    const title = displayName(asset)
    const matches = all.filter(a => matchesSearch(a, title) || (fr && matchesSearch({...a, name:displayName(a)}, title)))
    search(title)
    change(Math.floor(matches.indexOf(asset) / 12))
    pick(asset.id)
    if (!missing(asset)) launch('zoom')
  }, [x?.reveal, loaded, workspace])
  useEffect(()=>{if(x?.incomingPack)launch('packs')},[x?.incomingPack])
  function launch(p: Panel) {
    report('')
    if(p===null){beginImage();selectDiscovery(undefined)}
    show(p)
  }
  function editUsage(asset:Asset){
    includeCredit(!!asset.credit)
    edit({origin:asset.origin??'',rights:asset.rights??'',tags:asset.tags===asset.credit?'':asset.tags,credit:asset.creditNote??asset.credit??''})
    launch('details')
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
  async function addAssets(items: Asset[],guard?:()=>void,destination?:string,name?:string) {
    if (!items.length) return
    const stored = await storage(workspace, { kind: 'add', items },guard)
    guard?.()
    save(stored)
    reset('My uploads')
    expand(true)
    const first = stored.findIndex((a) => sameImage(a, items[0]))
    pick(stored[first].id)
    change(Math.floor(first / 12))
    if(destination) {
      const fresh=preferences(workspace)
      const imported=items.filter(item=>stored.some(a=>a.id===item.id)).map(item=>item.id)
      const group=destination==='new'?{id:id(),name:name!,items:[]}:fresh.collections.find(g=>g.id===destination)
      if(group && !(destination==='new' && fresh.collections.some(g=>g.name.toLowerCase()===group.name.toLowerCase()))) {
        const updated={...group,items:[...imported,...group.items]}
        store({...fresh,collections:destination==='new'?[updated,...fresh.collections]:
          fresh.collections.map(g=>g.id===destination?updated:g)})
      } else report(t('Images imported. The collection changed in another window.',
        'Images importées. La collection a changé dans une autre fenêtre.'))
    }
    if (items.some((item) => !stored.some((a) => a.id === item.id)))
      announce(fr ? 'Les doublons ont été ignorés.' : 'Duplicate images were skipped.')
  }
  function focusSelection() {
    requestAnimationFrame(() => {
      const box = inspector.current
      if (box && (box.parentElement?.offsetWidth ?? 0) <= 830) {
        box.scrollIntoView({ block: 'start' })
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
  async function intake(task:(guard:()=>void)=>Promise<void>){
    if(busy||!canWrite)return
    const guard=beginIntake()
    working(true)
    report('')
    announce('')
    try{
      await task(guard)
    }catch(e){
      if((e as Error)?.name!=='AbortError'){
        stageMedia(undefined)
        report(message(e))
      }
    }finally{
      working(false)
      showProgress('')
    }
  }
  async function upload(list: File[],capture=false) {
    if (!list.length || busy) return
    const previous=review?.kind==='import'?review.items:[]
    if (list.length+previous.length>20) {
      stageMedia(undefined)
      return report(t('Choose up to 20 images at once.','Choisissez au maximum 20 images.'))
    }
    await intake(async guard=>{
      const items:Asset[]=[...previous]
      for(const file of list){
        showProgress(t('Checking images','Vérification des images')+' · '+(items.length+1)+' / '+(previous.length+list.length))
        const info=await prepareImage(file)
        guard()
        items.push({...asAsset(info.src,photoName(file.name)),...info,origin:file.name.slice(0,200)})
      }
      if(items.every(item=>local.some(a=>sameImage(a,item)))){
        const found=local.find(a=>sameImage(a,items[0]))!
        reset('My uploads')
        pick(found.id)
        change(Math.floor(local.indexOf(found)/12))
        announce(t('Duplicate images were skipped.','Les doublons ont été ignorés.'))
      }else if(capture||picker){
        await addAssets(items,guard)
        if(items.length===1)focusSelection()
      }else stageMedia({kind:'import',items})
    })
  }
  function addPattern(file:File,name:string){
    void intake(async guard=>{
      const info=await prepareImage(file)
      guard()
      await addAssets([{...asAsset(info.src,name),...info,source:'Generated',kind:'Background',category:'Pattern',origin:'Verso',tags:'motif pattern svg'}],guard)
      stageMedia(undefined)
      focusSelection()
    })
  }
  function confirmMedia(step:Exclude<MediaStep,{kind:'pattern'}>){
    void intake(async guard=>{
      if(step.kind==='import'){
        await addAssets(step.items,guard,step.destination,step.name)
        focusSelection()
      }else if(step.kind==='replace'){
        const stored=await storage(workspace,{kind:'replace',id:step.previous.id,expected:step.previous,item:step.item},guard)
        guard()
        save(stored)
        approveOriginal('')
        reset('My uploads')
        pick(step.previous.id)
        change(Math.floor(stored.findIndex(a=>a.id===step.previous.id)/12))
        announce(t('Library file replaced.','Fichier remplacé.'))
      }else{
        const files=[{id:step.key,values:step.values},...(step.others??[])]
        const stored=await storage(workspace,{kind:'relink',files},guard)
        guard()
        save(stored)
        failImage(old=>old.filter(id=>!files.some(row=>row.id===id)))
        announce(files.length===1?t('Original relinked.','Original réassocié.'):t('Originals relinked','Originaux réassociés')+' · '+files.length)
      }
      stageMedia(undefined)
    })
  }
  async function saveDetails() {
    if (!choice || busy || !canWrite || !localSource(choice)) return
    working(true)
    try {
      const values: Details = { tags: draft.tags.trim() }
      if (choice.source === 'My uploads') {
        values.origin = draft.origin?.trim()
        values.rights = draft.rights?.trim()
        values.creditNote = draft.credit?.trim() || undefined
        values.credit = publishCredit?values.creditNote:undefined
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
    await intake(async guard=>{
      const values=await prepareImage(file)
      guard()
      if((choice.digest&&choice.digest!==values.digest)||(choice.format&&choice.format!==values.format))
        throw new ImageProblem('mismatch')
      stageMedia({kind:'relink',file:file.name,key:choice.id,values,verified:!!choice.digest})
    })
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
    provider?: Download,
  ) {
    const item = asAsset(
      url,
      title?.trim().slice(0, 80) || 'Stock photo · ' + (credit || 'Imported').slice(0, 38),
      credit,
    )
    item.source = 'Online stock'
    item.tags = ''
    if (provider) {
      item.provider = provider.rights
      item.rights = provider.rights.license
      item.origin = provider.rights.source + ' · ' + provider.rights.sourceUrl
      if (provider.original) {
        const {original, format, digest} = provider.image
        Object.assign(item, {original, format, digest})
      }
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
    const asset: Asset={...asAsset(info.src,name,item.credit),...info,generatedFrom:item.parent ?? item.id,source:'Generated',category:'Generated',tags:'',rights:item.engine.licence,origin:item.engine.provider+' · '+item.engine.model}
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
    openShelf(undefined)
    seedPrompt(text);setOnline(false);view('generate');report('');announce('')
  }
  function useLibraryPhoto(src: string, name: string, libraryPack?: Layer['libraryPack'], libraryItem?:string) {
    // This is a project copy. Do not reclassify pack originals as personal uploads.
    return use({ id: id(), name, src, kind: 'Photo', tags: '', category: 'Photo',
      source: libraryPack ? 'Installed pack' : 'Included on device', collection: libraryPack || 'Verso',
    }, true, undefined, libraryPack, libraryItem)
  }
  async function use(a: Asset, layer = false, format?:import('../projects/model').Format, libraryPack?: Layer['libraryPack'], libraryItem=ruleFor(a),target?:Destination) {
    const guard=beginImage()
    const access = localAccess(a,libraryItem)
    const allowed = () => access.every(key=>currentRights.current.requireAccess(key))
    if (busy || !allowed()) return
    working(true)
    report('')
    try {
      // Only image layers support transparency. Recover it from the private
      // original, including uploads made before transparent layers existed.
      let original = a.original
      let brand=x?.kits.data.brand??neutral
      if(a.packRef){
        const pack=portable.find(p=>p.manifest.id===a.packRef!.pack.id)
        if(!pack)throw Error()
        brand={...brand,...styleFor(pack,a.packRef.asset.id)}
        original=(await creativeLibrary(workspace).open(pack)).blobs.get(a.packRef.asset.sha256)
      }
      const asLayer = picker ? picker.layer : layer
      const raster=original && ['image/png','image/webp','image/jpeg'].includes(original.type)&&original.size<=20*1024*1024?original:undefined
      const url = raster ? await photo(raster, asLayer?'layer':false, 1920) : await jpegSource(a.src)
      let sourceImage:ImageSource|undefined
      if(raster){
        const digest=await digestBytes(new Uint8Array(await raster.arrayBuffer()))
        const authorized=a.source==='My uploads' && includeOriginal===a.id && !a.vectorSource
        sourceImage={working:await workingHash(url),digest,size:raster.size,mime:raster.type,
          revision:a.packRef?.pack.version??1,source:a.provider?.sourceUrl??a.packRef?.pack.source??a.source,
          author:a.provider?.author??'',license:a.provider?.license??a.rights??'verify',
          attribution:a.credit??'',clearance:authorized?'confirmed':'relink'}
        guard()
        if(authorized)await imageOriginal(workspace,digest,raster)
      }
      guard()
      if (!validLayerPhoto(url)) throw Error('Choose a valid image.')
      if(!allowed())return
      if (picker) {
        recordChoice(workspace, url, a.credit)
        picker.choose(url, a.credit, libraryPack,libraryItem,sourceImage)
        picker.close()
        return
      }
      if (!x) return
      const page: Page = blankPage(brand)
      const detail = a.credit || ''
      // Camera filenames can include a location, date or person's name.
      // Keep the source label in the private library, out of shared designs.
      const personal = a.source === 'My uploads' && a.format !== 'SVG'
      const name = personal ? 'Photo' : a.name.slice(0,80)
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
      if(target&&page.layers&&x.placeImage){
        await x.placeImage({...target,layer:page.layers[0],source:sourceImage,credit:a.credit},guard)
        return
      }
      x.open({ ...createProject(), ...(sourceImage?{imageSources:[sourceImage]}:{}),name, ...(format?{format}:{}), pages: [page] })
    } catch (e) {
      if((e as Error)?.name==='AbortError')return
      if(target)return report(t('Cannot insert on this page. Check the project revision, permissions and size.','Insertion impossible. Vérifiez la version, les droits et la taille du projet.'))
      report(a.packRef?t('Original unavailable. Reconnect the drive, use the device copy or reinstall the pack.',
        'Original indisponible. Reconnectez le disque, utilisez la copie locale ou réinstallez le pack.'):message(e))
    } finally {
      working(false)
    }
  }
  const card = (a: Asset) => (
    <div className="ml-card" key={a.id}>
      <button
        className="ml-thumb"
        aria-label={t('Preview ', 'Aperçu de ') + displayName(a)}
        aria-pressed={!!(expanded || picker) && choice?.id === a.id}
        onClick={() => {
          pick(a.id)
          expand(true)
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
        <b>{displayName(a)}</b>
        {!missing(a)&&!picker&&<button className="ml-open-asset" aria-label={t('Asset details: ','Détails du média : ')+displayName(a)} onClick={()=>{pick(a.id);launch('zoom')}}>{a.format||t('Details','Détails')}</button>}
        {gap}
        <button
          className="iconbtn"
          title={pref.saved.includes(a.id) ? 'Unsave' : 'Save'}
          aria-label={t('Bookmark ','Mettre en favori ')+displayName(a)}
          aria-pressed={pref.saved.includes(a.id)}
          onClick={() => bookmark(a)}
        >
          <Bookmark fill={pref.saved.includes(a.id) ? 'currentColor' : 'none'} />
        </button>
      </div>
    </div>
  )
  function openOnline() {
    openShelf(undefined)
    report('')
    show(null)
    view(undefined)
    setOnline(true)
  }
  const onlineOffer = (
    <button className="ml-lookup" onClick={openOnline}>
      <Globe size={16} />
      <span>{fr ? 'Rechercher '+(query.trim()?'« '+query.trim()+' »':'des images libres')+' en ligne'
        : 'Find '+(query.trim()?'“'+query.trim()+'”':'free images')+' online'}</span>
      <ArrowRight size={16} />
    </button>
  )
  const groupButton = (
    <button data-access="action.media.new_collection"
      className="sb ml-new"
      aria-label={t('New collection','Nouvelle collection')}
      title={t('New collection','Nouvelle collection')}
      onClick={() => launch('new')}
    >
      <FolderPlus />
      <span>{t('New collection','Nouvelle collection')}</span>
    </button>
  )
  function chooseIntake(kind:IntakeDestination['kind']){
    if(busy||!importOptions.some(option=>option.kind===kind))return
    launch(null)
    if(kind==='images'){
      openFiles(files.current)
      return
    }
    if(!x||picker)return
    if(kind==='fonts'||kind==='models'){
      reset('On device')
      openShelf(kind)
      return
    }
    // Explicitly creates a native video draft, not a shared library recording.
    x.newVideo(blankContent('videos',x.p.locale,rights.pages,x.kits.data.brand??undefined))
  }
  const uploadButton = (
    <button className="sb dark" disabled={busy||!importOptions.length}
      aria-haspopup={picker?undefined:'dialog'} aria-expanded={picker?undefined:modal==='intake'}
      onClick={() => picker?openFiles(files.current):launch('intake')}>
      <Upload />
      {busy ? t('Preparing…','Préparation…') : picker?t('Upload images','Importer des images'):t('Import assets','Importer des ressources')}
    </button>
  )
  const onlineNote = choice?.credit && <small className="ml-credit">{t('Photo credit','Crédit photo')} · {choice.credit}</small>
  const useActions = choice && !missing(choice) && (
    <div className="ml-use">
      <PreviewActions access={localAccess(choice)} fr={fr} planContext>
        <button type="button" className="sb dark" disabled={busy} onClick={() => use(choice)}>
          <ImageIcon />
          {picker ? t('Choose image','Choisir l’image') : t('New background design','Créer avec ce fond')}
        </button>
      </PreviewActions>
      {!picker && (
        <button type="button" className="ml-layer" disabled={busy} onClick={() => use(choice, true)}>
          <Layers3 size={16} />{t('New image-layer design','Créer avec ce calque')}
        </button>
      )}
    </div>
  )
  const chosen = choice && (
    <aside className="ml-selected" tabIndex={-1} ref={inspector} aria-label={t('Selected image','Image sélectionnée')}>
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
        <ChevronLeft size={15} /> {t('Back to images','Retour aux images')}
      </button>
      <div className="sx">
        <h3>{displayName(choice)}</h3>
        {gap}
        <button
          className="iconbtn"
          disabled={!!missing(choice)}
          aria-label={t('Expand image','Agrandir l’image')}
          onClick={() => launch('zoom')}
        >
          <Maximize2 />
        </button>
      </div>
      <small>
        {choice.category} &nbsp;·&nbsp; {choice.kind==='Background'?t('Background','Arrière-plan'):'Photo'}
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
                aria-label={t('Choose original file','Choisir le fichier d’origine')}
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
        <button data-access="action.media.inspect_image" className="ml-full" aria-label={t('Inspect image','Examiner l’image')} onClick={() => launch('zoom')}>
          <img
            key={choice.id}
            src={choice.src}
            alt={displayName(choice)}
            onLoad={(e) =>
              measure({
                id: choice.id,
                text: e.currentTarget.naturalWidth + ' × ' + e.currentTarget.naturalHeight + ' px',
              })
            }
          />
        </button>
      )}
      {useActions}
      <div className="ml-info">
        <div>
          Collection{gap}
          <button data-access="action.media.change_collections"
            className="ml-link"
            aria-label={t('Change collections','Modifier les collections')}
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
            {fr ? ({
              'Included on device':'Sur cet appareil','Online stock':'Banque en ligne','Generated':'Généré',
              'My uploads':tabLabels['My uploads'],'Installed pack':'Pack installé',
            })[choice.source] : choice.source}
            {choice.format ? ' · ' + choice.format : ''}
          </b>
        </div>
        <small>{t('Static image · placement and crop, not editable parts', 'Image fixe · placement et recadrage, sans éléments modifiables')}</small>
        {choice.original && (choice.source==='My uploads'&&!choice.vectorSource?
          <label><input type="checkbox" checked={includeOriginal===choice.id} onChange={e=>approveOriginal(e.target.checked?choice.id:'')}/>
            {t('I can share the original, including metadata. Include it in editable backups.','Je peux partager l’original et ses métadonnées. Inclure dans les sauvegardes.')}</label>:
          <small>{t('Working image only. Keep the source and licence to relink.','Image de travail uniquement. Gardez la source et sa licence.')}</small>)}
        {choice.provider && <div className="ml-detail-line">
          <b>{choice.provider.author} · {choice.provider.licenseUrl}</b>
          <small>{t('Check commercial use and redistribution at source.', 'Vérifiez l’usage commercial et la redistribution à la source.')}</small>
        </div>}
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
              onClick={()=>editUsage(choice)}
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
            <CircleCheck /> {t('Available offline','Disponible hors ligne')}
          </>
        )}
        {gap}
        <button data-access="action.media.add_to_collection"
          className="iconbtn"
          title={t('Add to collection','Ajouter à la collection')}
          aria-label={t('Add to collection','Ajouter à la collection')}
          onClick={() => launch('collection')}
        >
          <FolderPlus />
        </button>
        {choice.collection === 'My uploads' && (
          <button
            className="iconbtn"
            title={t('Delete image','Supprimer l’image')}
            aria-label={t('Delete image','Supprimer l’image')}
            onClick={() => launch('delete')}
          >
            <Trash2 />
          </button>
        )}
      </div>
    </aside>
  )
  const canDiscover=!!x&&rights.can('assets.read')
  const mediaDestination=mode?'generate':online?'find':shelf||['Discover','Photos','Backgrounds'].includes(tab)?'discover':'library'
  const mediaShelves=([
    ['graphics',t('Graphics','Graphismes'),rights.enabled('tool.graphics')],
    ['video',t('Video','Vidéo'),rights.enabled('video')],
    ['audio','Audio',rights.enabled('video')&&rights.enabled('video.audio')],
    ['models','3D',rights.enabled('video')&&rights.enabled('video.stage')],
    ['fonts',t('Fonts','Polices'),true],
  ] as const)
  const sourceTab=(name:Tab,label=tabLabels[name])=><button key={name}
    aria-current={!shelf&&!online&&!mode&&tab===name?'page':undefined} onClick={()=>reset(name)}>
    {fr?label:name==='Discover'?'All assets':name}
  </button>
  const titles = {
    intake:t('Import assets','Importer des ressources'),
    details:t('Media rights and attribution','Droits et attribution'),
    destination:t('Add to existing project','Ajouter à un projet existant'),
    new: t('New collection','Nouvelle collection'),
    filter: t('Filter media','Filtrer les médias'),
    zoom: t('Asset details','Détails du média'),
    collection: t('Add to collections','Ajouter aux collections'),
    delete: t('Remove uploaded image?','Retirer l’image importée ?'),
    packs: t('Assets / Packs','Ressources / Packs'),
  }
  return (
    <section
      className={'ml' + (picker ? ' ml-picker' : '')} data-search={online} data-library-view={picker?'grid':libraryView}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault()
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault()
          if(Array.from(e.dataTransfer.files).some(f=>/\.(verso|versopack)$/i.test(f.name)))return
          void upload(Array.from(e.dataTransfer.files))
        }
      }}
    >
      <input
        hidden
        type="file"
        multiple
        ref={files}
        aria-label={t('Upload images','Importer des images')}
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
          if (file) void upload([file],true)
          else announce(fr ? 'Choisissez une photo enregistrée.' : 'Choose a saved photo instead.')
        }}
      />
      {review&&<div className="ss folio"><MediaReview step={review} importRoutes={importRoutes} library={local} collections={pref.collections} fr={fr} busy={busy} close={()=>{if(!busy)stageMedia(undefined)}} commit={confirmMedia} add={addPattern} choose={()=>openFiles(files.current)} reselect={file=>void relink(file)}/></div>}
      {progress&&<p role="status">{progress}</p>}
      <div className="sx ml-top">
        {!picker && <h1>{online?t('Find media','Rechercher des médias'):t('Media library','Médiathèque')}</h1>}
        {gap}
        {online&&<button className="sb" aria-label={t('Back to library','Retour à la médiathèque')} onClick={()=>setOnline(false)}>← <span>{t('Back to library','Retour à la médiathèque')}</span></button>}
        {!online&&<>
        {!mode && groupButton}
        <button data-access="action.media.take_photo" className="sb ml-camera" disabled={busy} onClick={() => openFiles(camera.current)}>
          <Camera />
          {fr ? 'Prendre une photo' : 'Take photo'}
        </button>
        {!picker&&canWrite&&<button className="sb ml-pattern" disabled={busy} onClick={()=>stageMedia({kind:'pattern'})}><Component size={16}/>{t('Generate a pattern','Générer un motif')}</button>}
        {uploadButton}
        {rights.enabled('packs') && <button data-access="action.media.manage_packs" className="sb small" onClick={()=>launch('packs')}><Layers3/>{titles.packs}</button>}
        </>}
      </div>
      {picker?<nav className="ml-tabs" aria-label={t('Media sources','Sources multimédias')}>
        <button
          aria-current={!shelf && !online && !mode && tab === 'On device' ? 'page' : undefined}
          onClick={() => reset('On device')}
        >
          <HardDrive size={16} /> {t('On device',tabLabels['On device'])}
        </button>
        <button aria-current={!shelf && !online && !mode && tab === 'Photos' ? 'page' : undefined}
          onClick={() => reset('Photos')}>
          <ImageIcon size={16}/> Photos
        </button>
        <button className="ml-online" aria-current={online ? 'page' : undefined} onClick={openOnline}>
          <Globe size={16} /> {picker ? (fr ? 'Trouver des images' : 'Find free images') : fr ? 'Rechercher des médias' : 'Find media'}
        </button>
        {features.ai && <button aria-current={mode?'page':undefined} onClick={()=>generateFrom(query)}>
          <Component size={16}/>{fr?'Générer':'Generate'}
        </button>}
        {tabs.map((name) => (
          <button
            key={name}
            aria-current={!shelf && !online && !mode && tab === name ? 'page' : undefined}
            onClick={() => reset(name)}
          >
            {fr?tabLabels[name]:name}
          </button>
        ))}
      </nav>:<>
        <nav className="ml-tabs ml-destinations" aria-label={t('Media destinations','Destinations multimédias')}>
          <button aria-current={mediaDestination==='discover'?'page':undefined} onClick={()=>reset(canDiscover?'Discover':'Photos')}>
            <Search size={16}/>{t('Discover','Découvrir')}
          </button>
          <button aria-current={mediaDestination==='library'?'page':undefined} onClick={()=>reset('On device')}>
            <HardDrive size={16}/>{t('My library','Mes médias')}
          </button>
          <button className="ml-online" aria-current={mediaDestination==='find'?'page':undefined} onClick={openOnline}>
            <Globe size={16}/>{t('Find media','Rechercher')}
          </button>
          {features.ai&&<button aria-current={mediaDestination==='generate'?'page':undefined} onClick={()=>generateFrom(query)}>
            <Component size={16}/>{t('Generate','Générer')}
          </button>}
        </nav>
        {mediaDestination==='discover'&&<nav className="ml-subnav" aria-label={t('Discover categories','Catégories à découvrir')}>
          {canDiscover&&sourceTab('Discover',t('All assets','Tout'))}
          {sourceTab('Photos','Photos')}
          {canDiscover&&mediaShelves.map(([id,title,available])=>available&&<button key={id}
            aria-current={shelf===id?'page':undefined} onClick={()=>{reset('Discover');openShelf(id)}}>{title}</button>)}
          {sourceTab('Backgrounds')}
        </nav>}
        {mediaDestination==='library'&&<nav className="ml-subnav" aria-label={t('My library sources','Sources de mes médias')}>
          {(['On device','My uploads','Collections','Saved'] as Tab[]).map(name=>sourceTab(name))}
        </nav>}
      </>}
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
      {x && shelf ? <Suspense fallback={<progress/>}>
        <MediaShelf key={shelf+":"+(recordingTarget?.id??"")} workspace={x} kind={shelf} initialRecording={recordingTarget} close={()=>{setRecordingTarget(undefined);openShelf(undefined)}} insert={insertResult}
          generate={kind=>{showMedium(kind);generateFrom('')}}/>
      </Suspense> : mode ? (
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
        {medium!=='image'&&<RecordingSearch key={medium} kind={medium} insert={insertResult} fr={fr} initial={query} generate={generateFrom}/>}
        <div hidden={medium!=='image'}><Stock
          inline
          initialQuery={query}
          onGenerate={rights.enabled('ai') ? generateFrom : undefined}
          onUse={picker?undefined:(url,credit,title)=>use(asAsset(url,title||t('Stock photo','Photo en ligne'),credit),true)}
          onIncluded={(url,name,key)=>useLibraryPhoto(url,name,undefined,key)}
          onPick={stockPhoto}
          close={() => setOnline(false)}
          onOffline={() => reset('On device')}
        /></div>
      </>
      ) : tab==='Discover' && x && !picker ? (
        <MixedDiscovery key={JSON.stringify([workspace,rights.plan,rights.matrix,rights.licences,rights.can('assets.read'),rights.can('projects.read'),rights.enabled('video'),rights.enabled('video.audio'),rights.enabled('packs')])}
          workspace={workspace} imagesLoading={!loaded}
          images={rights.can('assets.read')&&loaded?imageRows(all.map(a=>({id:a.id,title:displayName(a),kind:a.kind,
            source:sourceLabel(a.packRef?.pack.source??a.source),evidence:evidenceLabels[rightsEvidence(a)],preview:a.src,
            allowed:!missing(a)&&localAccess(a).every(key=>rights.enabled(key))}))):[]}
          openImage={openDiscoveryImage}
          openRecording={target=>{
            if(workspace!==localNamespace()||!rights.can('assets.read')||!rights.enabled('video')||(target.kind!=='video'&&!rights.enabled('video.audio')))return
            setRecordingTarget(target);openShelf(target.kind==='video'?'video':'audio')
          }}
          openPack={target=>x.openPackCatalogue?.(target)}/>
      ) : tab === 'Photos' ? (
        <Suspense fallback={<p>{fr ? 'Chargement…' : 'Loading…'}</p>}>
          <PhotoLibrary access="action.media.photos" choose={useLibraryPhoto}/>
        </Suspense>
      ) : (
        <div className={'ml-grid'+(!picker&&!expanded&&tab==='On device'&&!query?' ml-overview':'')}>
          <div className="ml-library">
            <div className="sx ml-search">
              <label>
                <Search />
                <input
                  type="search"
                  aria-label={t('Search media','Rechercher des médias')}
                  placeholder={fr ? 'Nom, mots-clés, source ou droits' : 'Name, tags, source or rights'}
                  value={query}
                  onChange={(e) => {
                    search(e.target.value)
                    change(0)
                  }}
                />
              </label>
              {!picker && <label className="ml-source-filter"><select aria-label={t('Media source','Source du média')} value={facets.source??''} onChange={e=>{setFacets({...facets,source:e.target.value});change(0)}}><option value="">{t('All sources','Toutes les sources')}</option>{sourceOptions.map(source=><option key={source} value={source}>{sourceLabel(source)}</option>)}</select><ChevronDown/></label>}
              {tab !== 'Backgrounds' && (
                <label>
                  <select data-access="action.media.media_type"
                    aria-label={t('Image type','Type d’image')}
                    value={kind}
                    onChange={(e) => {
                      type(e.target.value)
                      change(0)
                    }}
                  >
                    <option value="All media">{t('All images','Toutes les images')}</option>
                    <option>Photo</option>
                    <option value="Background">{t('Background','Arrière-plan')}</option>
                  </select>
                  <ChevronDown />
                </label>
              )}
              <button data-access="action.media.filters"
                className="sb"
                aria-pressed={sector !== 'All subjects'||Object.values(facets).some(Boolean)}
                onClick={() => launch('filter')}
              >
                <SlidersHorizontal />
                {t('Filters','Filtres')}
              </button>
              {!picker && <>
                <small className="ml-asset-count" role="status">{results.length} {t(results.length===1?'image':'images',results.length===1?'image':'images')}</small>
                <label className="ml-sort"><select aria-label={t('Sort media','Trier les médias')} value={order} onChange={e=>{setOrder(e.target.value==='name'?'name':'library');change(0)}}><option value="library">{t('Library order','Ordre de la médiathèque')}</option><option value="name">{t('Name A–Z','Nom A–Z')}</option></select><ChevronDown/></label>
                <div className="ml-view-switch" role="group" aria-label={t('Media view','Affichage des médias')}><button className="iconbtn" type="button" aria-label={t('Grid view','Vue grille')} aria-pressed={libraryView==='grid'} onClick={()=>setLibraryView('grid')}><Grid2X2 size={17}/></button><button className="iconbtn" type="button" aria-label={t('List view','Vue liste')} aria-pressed={libraryView==='list'} onClick={()=>setLibraryView('list')}><List size={17}/></button></div>
              </>}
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
                  {t('Browse media','Parcourir les médias')} <ArrowRight />
                </button>
              </div>
            )}
            {!!images.length ? (
              <div className="ml-cards">{images.map(card)}</div>
            ) : (
              <div className="ml-empty" data-creative-material={picker?undefined:"photo"} style={picker?undefined:categoryColor("media")}>
                {!picker&&<span className="creative-material-emblem" aria-hidden="true"><CategoryIcon kind="media" size={22}/></span>}
                <h3>
                  {query.trim()
                    ? t('No matching images in this view.','Aucune image correspondante.')
                    : tab === 'Saved' && !pref.saved.length
                      ? t('Bookmark images to find them here.','Ajoutez des images aux favoris pour les retrouver ici.')
                      : tab === 'Collections'
                        ? t('Select an image to add to a collection.','Sélectionnez une image à ajouter à une collection.')
                        : tab === 'My uploads'
                          ? t('Upload a JPEG, PNG, WebP or static SVG image.','Importez une image JPEG, PNG, WebP ou SVG statique.')
                          : t('No images match these filters.','Aucune image ne correspond à ces filtres.')}
                </h3>
                {onlineOffer}
                <button data-access="action.media.explore_all_images" className="sb" onClick={() => reset('On device')}>
                  {t('Explore all images','Parcourir toutes les images')}
                </button>
              </div>
            )}
            {split && (
              <>
                <div className="sx ml-bg-title">
                  <h2>{t('Backgrounds',tabLabels.Backgrounds)}</h2>
                  {gap}
                  <button data-access="action.media.browse_all" className="ml-link" onClick={() => reset('Backgrounds')}>
                    {t('Browse all','Tout parcourir')} <ArrowRight />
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
                  aria-label={t('Previous images','Images précédentes')}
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
                  aria-label={t('Next images','Images suivantes')}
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
          close={() => {if(!busy)launch(modal==='destination'?'zoom':null)}}
          onEscape={()=>{if(!busy)launch(modal==='destination'?'zoom':null)}}
          closeLabel={t('Close','Fermer')}
          width={modal === 'zoom' ? 1000 : modal === 'details' || modal==='intake' ? 520 : modal === 'packs' ? 640 : 485}
        >
          <div className="ml-dialog">
            {modal==='intake'&&<div className="ml-intake">
              <p>{t('Choose a file type to use its native import. Images and fonts belong to the workspace; video, audio and models are attached to projects.','Choisissez un type de fichier pour utiliser son import natif. Les images et polices appartiennent à l’espace ; les vidéos, sons et modèles sont rattachés aux projets.')}</p>
              <div role="group" aria-label={t('Asset types','Types de ressources')} className="ml-intake-routes">
                {importOptions.map(option=>{
                  const label=option.kind==='images'?t('Images','Images'):
                    option.kind==='fonts'?t('Fonts','Polices'):
                    option.kind==='models'?t('3D models','Modèles 3D'):
                    t('Start a video project','Créer un projet vidéo')
                  const description=option.kind==='images'?t('JPEG, PNG, WebP, SVG · image library','JPEG, PNG, WebP, SVG · médiathèque d’images'):
                    option.kind==='fonts'?t('TTF, OTF, WOFF, WOFF2 · font library, permission required','TTF, OTF, WOFF, WOFF2 · polices, autorisation requise'):
                    option.kind==='models'?t('Self-contained GLB/glTF · review before creating a scene','GLB/glTF autonome · aperçu avant création d’une scène'):
                    option.clips&&option.audio?t('In the video editor, choose Import media for clips and audio.','Dans l’éditeur vidéo, choisissez Importer des médias pour les clips et le son.'):
                    option.clips?t('In the video editor, choose Import media for clips.','Dans l’éditeur vidéo, choisissez Importer des médias pour les clips.'):
                    t('In the video editor, choose Import media for audio.','Dans l’éditeur vidéo, choisissez Importer des médias pour le son.')
                  const Icon=option.kind==='images'?ImageIcon:option.kind==='fonts'?Type:option.kind==='models'?Box:Film
                  return <button type="button" key={option.kind} aria-label={label} disabled={busy}
                    onClick={()=>chooseIntake(option.kind)} className="ml-intake-route">
                    <Icon size={20} aria-hidden/><span><strong>{label}</strong><small>{description}</small></span><ArrowRight size={16} aria-hidden/>
                  </button>
                })}
              </div>
              <footer><button className="sb" type="button" onClick={()=>launch(null)}>{t('Cancel','Annuler')}</button></footer>
            </div>}
            {modal==='destination'&&choice&&<MediaDestination rows={x?.mediaProjects??[]} fr={fr} busy={busy} cancel={()=>launch('zoom')} insert={target=>void use(choice,true,undefined,undefined,ruleFor(choice),target)}/>}
            {modal === 'details' && choice && (
              <form
                className="ml-details"
                onSubmit={(e) => {
                  e.preventDefault()
                  void saveDetails()
                }}
              >
                <div className="media-rights-source"><img alt="" src={choice.src}/><strong>{displayName(choice)}<small>{choice.format||choice.kind}</small></strong></div>
                {choice.provider&&<p>{choice.provider.source} · {choice.provider.author} · {choice.provider.licenseUrl}</p>}
                <div className="media-rights-fields">
                <label>
                  {fr ? 'Source ou auteur' : 'Source or creator'}
                  <input data-access="action.media.source_or_creator"
                    maxLength={200}
                    readOnly={!canWrite||choice.source !== 'My uploads'}
                    value={draft.origin || ''}
                    onChange={(e) => edit({ ...draft, origin: e.target.value })}
                  />
                </label>
                <label>{t('Credit','Crédit')}
                  <input value={draft.credit??''} maxLength={200} readOnly={!canWrite||choice.source!=='My uploads'} onChange={e=>edit({...draft,credit:e.target.value})}/>
                </label>
                </div>
                {choice.source==='My uploads'&&canWrite&&<label className="sx"><input type="checkbox" checked={publishCredit} onChange={e=>includeCredit(e.target.checked)}/>{t('Include credit in projects','Inclure le crédit dans les projets')}</label>}
                <label>
                  {fr ? 'Mots-clés' : 'Tags'}
                  <input readOnly={!localSource(choice)||!canWrite} data-access="action.media.tags"
                    maxLength={240}
                    value={draft.tags}
                    onChange={(e) => edit({ ...draft, tags: e.target.value })}
                    placeholder={fr ? 'Équipe, campagne, 2026' : 'Team, campaign, 2026'}
                  />
                </label>

                <label>
                  {choice.source==='My uploads'?t('Rights note','Note de droits'):t('Licence or rights note','Note de licence ou de droits')}
                  <input data-access="action.media.usage_rights"
                    maxLength={200}
                    readOnly={!canWrite||choice.source !== 'My uploads'}
                    value={draft.rights || ''}
                    onChange={(e) => edit({ ...draft, rights: e.target.value })}
                    placeholder={fr ? 'À vérifier' : 'Unverified'}
                  />
                </label>
                {onlineNote}
                <small>
                  {fr
                    ? 'Une note ne constitue pas une autorisation vérifiée. Vérifiez les droits avant publication. Les crédits inclus sont copiés dans les légendes.'
                    : 'A note is not verified permission. Verify rights before publishing. Included credits are copied into project captions.'}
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
                <footer>
                  <button type="button" className="sb" onClick={()=>launch('zoom')}>{t('Back to asset','Retour au média')}</button>
                  {localSource(choice)&&canWrite&&<button className="sb dark" type="submit" disabled={busy}>
                    {fr ? 'Enregistrer les détails' : 'Save details'}
                  </button>}
                </footer>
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
                  {t('Collection name','Nom de la collection')}
                  <input data-access="action.media.collection_name"
                    autoFocus
                    value={label}
                    maxLength={64}
                    onChange={(e) => rename(e.target.value)}
                  />
                </label>
                {choice && <small>{fr?'L’image « '+displayName(choice)+' » sera incluse.':'The selected image “'+choice.name+'” will be included.'}</small>}
                <button data-access="action.media.create_collection" type="submit" className="sb dark" disabled={!label.trim()}>
                  {t('Create collection','Créer une collection')}
                </button>
              </form>
            )}
            {modal === 'filter' && (
              <>
                <label>
                  {t('Subject','Sujet')}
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
                {fields.map(f=>{
                  const options=[...new Set(all.flatMap(f.values).filter(Boolean))].sort()
                  return options.length>0&&<label key={f.key}>{f.label}
                    <select value={facets[f.key]??''} onChange={e=>{setFacets({...facets,[f.key]:e.target.value});change(0)}}>
                      <option value="">{t('All','Tout')}</option>
                      {options.map(value=><option key={value} value={value}>{f.key==='evidence'?evidenceLabels[value as RightsEvidence]:value}</option>)}
                    </select>
                  </label>
                })}
                <small>{t('Rights notes and source terms are evidence only, not permission to publish.','Les notes et conditions renseignées ne valent pas autorisation de publier.')}</small>
                <div className="sx">
                  <button className="sb" onClick={() => reset(tab)}>
                    {t('Clear filters','Effacer les filtres')}
                  </button>
                  {gap}
                  <button data-access="action.media.show" className="sb dark" onClick={() => launch(null)}>
                    {fr?'Afficher '+matches.length+' résultats':'Show '+matches.length+' results'}
                  </button>
                </div>
              </>
            )}
            {modal === 'zoom' && choice && (
              <div className="asset-details">
                <img className="ml-zoom" alt={displayName(choice)} src={choice.src} onLoad={e=>measure({id:choice.id,text:e.currentTarget.naturalWidth+' × '+e.currentTarget.naturalHeight+' px'})}/>
                <section className="asset-metadata">
                  <header className="asset-metadata-heading">
                    <div>
                      <h3>{displayName(choice)}</h3>
                      <small>{choice.format||choice.kind}</small>
                    </div>
                    {localSource(choice)&&canWrite&&<button className="iconbtn" data-access="action.media.edit_details" disabled={busy}
                      aria-label={t('Edit details','Modifier les détails')} title={t('Edit details','Modifier les détails')} onClick={()=>editUsage(choice)}>
                      <Pencil size={16}/>
                    </button>}
                  </header>
                  <dl>
                    <dt>Dimensions</dt><dd>{dimensions?.id===choice.id?dimensions.text:'…'}</dd>
                    {!!choice.original&&<><dt>{t('File size','Taille')}</dt><dd>{choice.original.size.toLocaleString(fr?'fr':'en')} {t('bytes','octets')}</dd></>}
                    <dt>Source</dt><dd>{choice.origin||choice.source}</dd>
                    <dt>Licence</dt><dd>{choice.provider?.license||choice.rights||t('Unverified','À vérifier')}</dd>
                    <dt>{t('Rights evidence','Informations sur les droits')}</dt><dd>{evidenceLabels[rightsEvidence(choice)]}</dd>
                  </dl>
                  {(choice.tags&&choice.tags!==choice.credit||localSource(choice)&&canWrite)&&<div className="asset-tags">
                    <strong>{t('Tags','Mots-clés')}</strong>
                    <div className="asset-tag-list">
                      {choice.tags!==choice.credit&&choice.tags.split(',').map(s=>s.trim()).filter(Boolean).map((tag,i)=><span key={i}>{tag}</span>)}
                      {localSource(choice)&&canWrite&&<button className="sb small" data-access="action.media.tags" disabled={busy} onClick={()=>editUsage(choice)}>
                        <Tag size={14}/>{t('Edit tags','Modifier les mots-clés')}
                      </button>}
                    </div>
                  </div>}
                  {onlineNote}
                  {useActions}
                </section>
                <footer>
                  <button className="sb" onClick={()=>editUsage(choice)}>{t('View licence','Voir la licence')}</button>
                  {!picker&&choice.source==='My uploads'&&canWrite&&<>
                    <input ref={replaceInput} aria-label={t('Select replacement image','Choisir le remplacement')} hidden type="file" accept={acceptedImages} onChange={e=>{
                      const file=e.target.files?.[0]
                      e.target.value=''
                      if(file)void intake(async guard=>{
                        const info=await prepareImage(file)
                        guard()
                        stageMedia({kind:'replace',previous:choice,item:{...asAsset(info.src,photoName(file.name)),...info,origin:file.name.slice(0,200)}})
                      })
                    }}/>
                    <button className="sb" disabled={busy} onClick={()=>openFiles(replaceInput.current)}>{t('Replace file','Remplacer le fichier')}</button>
                  </>}
                  {!picker&&rights.can('projects.write')&&rights.can('projects.read')&&x?.placeImage&&<button className="sb dark" disabled={busy} onClick={()=>launch('destination')}>{t('Add to existing project','Ajouter à un projet existant')}</button>}
                </footer>
              </div>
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
                  {t('Done','Terminé')}
                </button>
              </>
            )}
            {modal === 'delete' && (
              <>
                <p>
                  {fr ? 'Retirer « '+choice?.name+' » de cette bibliothèque et de ses collections ? Les créations enregistrées conservent leur copie.'
                    : 'Remove “'+choice?.name+'” from this library and its collections? Saved designs retain the embedded image.'}
                </p>
                <div className="sx">
                  <button className="sb" onClick={() => launch(null)}>
                    {t('Cancel','Annuler')}
                  </button>
                  {gap}
                  <button className="sb dark" disabled={busy} onClick={remove}>
                    {t('Remove image','Supprimer l’image')}
                  </button>
                </div>
              </>
            )}
            {rights.enabled('packs') && modal === 'packs' && (
              <>
              <CreativePacks workspace={workspace} useStarter={x?.useStarter} privateWorkspace={ownerScope(workspace)} fr={fr} packs={portable} refresh={refreshPacks}
                browse={key=>{reset('On device');search(key)}}
                apply={!x?undefined:(recipe,name)=>{
                  if(!currentRights.current.requireAccess('packs'))return
                  show(null)
                  x.open({...createProject({...neutral,...recipe}),locale:fr?'fr':'en',name:name.slice(0,80)})
                }}/>
              {x && <PackPanel incoming={x.incomingPack}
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
              />}
              </>
            )}
            {error && <small role="alert">{error}</small>}
          </div>
        </Dialog>
      )}
    </section>
  )
}
