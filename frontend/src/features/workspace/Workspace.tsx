import {guestCopyOptions,copyGuestPoster,switchProfile} from '../accounts/LocalProfiles'
import { sorts, type Preferences } from './workspacePreferences'
import { WorkspaceSettings } from './WorkspaceSettings'
import {newMockup, type MockupKind} from '../mockup/model'
import { MockupGallery } from '../mockup/MockupGallery'
import { createMockupExample, type MockupExampleKind } from '../mockup/examples'
import type {Placement} from '../media/MediaDestination'
import type { PackDiscoveryTarget } from '../media/discoveryIndex'
import {PackHub,type PackTab} from '../packs/PackHub'
import type {Installed} from '../../ports/creative'
import {FileReview,type FileStep} from './FileReview'
import { ProjectFileMenu } from './ProjectFileMenu'
import {useOperation} from '../../ui/useOperation'
import { ownerScope } from '../../adapters/ownerScope.ts'
import {InstalledStarters} from '../media/InstalledStarters'
import {incomingFile} from '../../adapters/files'
import {projectExtension,packExtension,unpack,InvalidVersoFile} from '../../ports/nativeFiles'
import type {Intent,readProject} from '../projects/verso'
import type {Article} from '../articles/articlePlan'
import { PlanOverview } from '../accounts/PlanOverview'
import { AccountMenu } from '../accounts/AccountMenu'
import { routeKey } from '../plans/catalogue'
import { BrandChoice } from '../brand/TemplateColours'
import { Board } from '../articles/Articles'
import { categoryNames, useDocuments, type LibraryItem, type LibraryCategory } from './projectLibrary'
import { DocumentImport } from './DocumentImport'
import type { ArticleKind } from '../articles/articlePlan'
import {isProfileSpace} from '../accounts/deviceProfiles'
import { profileKeys } from '../../adapters/profileKeys.ts'
import { useNavigationDrawer } from './useNavigationDrawer'
import { workspaceLabel } from './workspaceLabels'
import { WorkspaceHelp } from './WorkspaceHelp'
import { features } from '../../app/release'
import { WritingGallery } from '../articles/WritingGallery'
import { FormatChooser } from '../creation/FormatChooser'
import {creativeModeFor, modeAccess, videoWorkspace} from '../video/modePolicy'
import { creationModes, ModeLinks, GalleryBar } from '../creation/CreationModes'
import { CategoryIcon } from '../../ui/CategoryIcon'
import { blankContent, blankFormats, type BlankFormat } from '../creation/blankContent'
import type { Procedure } from '../catalog/guidedProjects'
import { ChannelCenter } from '../planner/ChannelCenter'
import { OrganisationSwitcher } from '../teams/OrganisationSwitcher'
import type { Status } from '../plans/Billing'
import { SharedReviews } from '../teams/SharedReviews'
import {usePolicy} from '../../app/Policy'
import '../creation/creation.css'
import { type Plan } from '../plans/plans'
import { lazy, Suspense, useState, useEffect, useRef, type ReactNode } from 'react'
import {
  BookOpen, Newspaper,
  FilePenLine,
  ListTree,
  ChevronDown,
  ChevronsUpDown,
  ChevronLeft,
  FolderPlus,
  LayoutGrid,
  List,
  UserRound,
  Layers2,
  Bookmark,
  CalendarDays,
  ChevronRight,
  CircleHelp,
  Ellipsis,
  FolderClosed,
  House,
  Images,
  ShoppingBag,
  ChevronsLeft, ChevronsRight, Menu,
  Plus,
  Search,
  Link2,
  Settings2,
  SwatchBook,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  type Project,
  type Summary,
  formats,
  id,
} from '../projects/model'
import type { KitData } from '../brand/Kits'
import { request, type PreviewLookup } from '../projects/project'
import { releaseEditorImages } from '../rendering/render'
import { native, desktop, browserDrafts } from '../../adapters/platform'
import { Mark, Dialog } from '../../ui/UI'
import { Preview } from '../rendering/Preview'
import { Agenda } from '../planner/Agenda'
import { useSaved } from '../creation/savedTemplates'
import { GalleryContext, SourceSwitch } from '../creation/GalleryControls'
import { Home, WorkspaceLinks } from './Home'
import { PersonalTemplatePreview } from '../catalog/PersonalTemplatePreview'
import { Guided } from '../creation/Guided'
import { BrandView } from '../brand/BrandView'
import { WorkspaceTrash, useTrash } from './WorkspaceTrash'
import { useWorkspaceLook } from './WorkspaceAppearance'
import FindTool from '../editor/FindTool'
import { Media } from '../media/Media'
import type { View, Nav, EditorProps } from '../../app/types'
import './workspace.css'
import '../../ui/folio/folio.css'
import './folioHome.css'
import './projectShelf.css'
import {DeviceHistory} from './DeviceHistory'
import {RecentActions} from './RecentActions'
import {RecentCover} from './ProjectCover'
import { ProjectTextSearch, normalized } from './ProjectTextSearch'
import { matchesMetadata, compareSavedDates } from './projectDiscovery'
import { ProjectMove } from './ProjectMove'
import { StarterBar, type StarterFilter } from './StarterBar'
import { useNarrowTools } from '../editor/useNarrowTools'
import { ProjectDate } from './ProjectDate'
import { MobileProjects, useMobileClock, rememberProjects, resumeProjects, clearProjectReturn } from './MobileProjects'
import {FolderEditor} from './FolderEditor'
import { foldersOf, storeFolders, canPlaceFolder, removeFolder, folderLabel, type Folder } from './workspaceFolders'
import './settings.css'
import './settingsNavigation.css'
import './homeResponsive.css'
import '../publishing/releaseDesk.css'
const OfficialGallery = lazy(() => import('../creative/OfficialGallery'))
const CreativeGallery = lazy(() => import('../creative/CreativeGallery'))
const GeneratedOptions=features.packs ? lazy(()=>import('../composition/Ideas')) : null
const ContentWizard=lazy(()=>import('../wizard/Wizard'))
export type WorkProps = {
  createStarter: (p:Project,available:()=>boolean)=>Promise<void>
  openDraft?: (p:Project)=>Promise<void>
  write: (p: Project) => void
  newVideo: (p: Project) => void
  view: View
  go: Nav
  p: Project
  kits: KitData
  workspace: string
  previewOf?: PreviewLookup
  renamed:(row:Summary)=>void
  open: (p: Project) => void
  openCaption?: (p: Project) => void
  windows: ReactNode
  currentPlan: Plan
  previewPlan?: (name: Plan) => void
  account: () => void
  schedule: () => void
  notify: (s: string) => void
  openTool: EditorProps['openTool']
  media: (cb?: (url: string) => void) => void
  importFile: (file: File,result?:Extract<Awaited<ReturnType<typeof readProject>>,{kind:'visual'}>,privateCopy?:boolean,guard?:()=>void) => void
  editTarget?:import('../projects/project').EditTarget
  placeImage?:(placement:Placement,guard:()=>void)=>Promise<void>
  mediaProjects?:Summary[]
  incomingPack?:File
  useStarter?:(file:File,privateCopy:boolean)=>void
  accountLanguage?: {value:string; change:(value:string)=>void}
  accountStatus: Status
  refreshAccount: () => Promise<boolean>
  save: () => Promise<void>
  stockSearch: (query?: string, source?: string) => void
}
const navs = [
  ['home', 'Home', House],
  ['projects', 'My projects', FolderClosed],
  ['planner', 'Planner', CalendarDays],
  ['create', 'New content', Plus],
  ['media', 'Media library', Images],
  ['brand', 'Brand kits', SwatchBook],
  ['packs', 'Pack store', ShoppingBag],
  ['trash', 'Trash', Trash2],
  ['settings', 'Settings', Settings2],
  ['help', 'Help & support', CircleHelp],
] as const
const shortcuts = [
  ['home', 'Home', House],
  ['projects', 'My projects', FolderClosed],
  ['create', 'New content', Plus],
  ['packs', 'Pack store', ShoppingBag],
  ['planner', 'Planner', CalendarDays],
  ['media', 'Media', Images],
  ['brand', 'Brand kits', SwatchBook],
  ['settings', 'Settings', Settings2],
] as const
const overlaySidebar = window.matchMedia(
  '(max-width: 950px), (max-width: 1180px) and (pointer: coarse)',
)
function useStored<T>(key: string, def: T) {
  const [value, set] = useState<T>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null') ?? def
    } catch {
      return def
    }
  })
  function write(v: T) {
    set(v)
    try {
      localStorage.setItem(key, JSON.stringify(v))
      return true
    } catch {return false}
  }
  return [value, write] as const
}
export function Workspace(x: WorkProps) {
  const signOut=useRef<()=>void>(null)
  const rights=usePolicy()
  const { kits, go, workspace, open, windows, notify, currentPlan } = x
  const plans = features.plans && !x.accountStatus.googleOnly
  const canPlan = features.planner && rights.can('jobs.read')
  const canSwitch = features.teams && !!(x.accountStatus.signedIn || x.accountStatus.localWorkspaces)&&!x.accountStatus.localOrganisation?.guest
  const canCreate = canSwitch && (x.accountStatus.localWorkspaces || x.accountStatus.workspace?.role === 'owner')
  const previewLabel = rights.fr ? 'Aperçu' : 'Preview'
  const planLabel = x.previewPlan ? currentPlan + ' · ' + previewLabel : currentPlan
  const visible = (key: string) =>
    (!['articles','books'].includes(key) || (!browserDrafts && features.articles && rights.can('projects.read'))) &&
    (key !== 'planner' && key !== 'channels' || canPlan) && (key !== 'packs' || features.packs) && (key !== 'videos' || features.video)
  // Keep the originating surface mounted while quick help is open.
  const [centre, setCentre] = useState(false)
  const returnView = useRef<View>('home')
  useEffect(() => {
    if (x.view !== 'help') {
      returnView.current = x.view
      setCentre(false)
    }
  }, [x.view])
  const help = x.view === 'help'
  const surface = help && !centre ? returnView.current : x.view
  const view = visible(surface) ? surface : 'home'
  const look = useWorkspaceLook(workspace)
  const org = x.accountStatus.localOrganisation ?? x.accountStatus.workspace?.organisation
  const [choosing, choose] = useState<'' | 'list' | 'create'>('')
  const manage = () => D(false,()=>choose('list'))
  const [assetTarget, revealAsset] = useState<{workspace: string; id: string}>()
  const [packTarget,revealPack]=useState<{workspace:string;target:PackDiscoveryTarget}>()
  useEffect(()=>{if(view!=='packs')revealPack(undefined)},[view,workspace])
  const [wizard, showWizard]=useState<boolean|'guided'>(false)
  const [builder, build] = useState<{mode:'quick'|'info';kind?:Procedure}>()
  const [overlay, setOverlay] = useState(overlaySidebar.matches)
  const portable = overlay && !desktop
  const menuButton = useRef<HTMLButtonElement>(null)
  const closeMenu = useRef<HTMLButtonElement>(null)
  const {drawer,change:D} = useNavigationDrawer(overlay)
  const [collapsed, C] = useState(false),
    [dialog, S] = useState<'' | 'Search Verso' | 'plan-summary' | 'devices'>(''),
    [settingsTab, settings] = useState(()=>({
      name:view==='settings'&&history.state?.versoSettings==='Account'?'Account':'',key:0,
    })),
    [list, L] = useState<Summary[]>([])
  useEffect(()=>{
    if(history.state?.versoSettings==='Account'){
      const {versoSettings,...other}=history.state
      history.replaceState(other,'')
    }
  },[])
  // Keep frequent switches between the editor and its project list warm.
  // Once the user settles on a schedule, full-size canvas decodes are idle.
  useEffect(() => {
    if ((view !== 'home' && view !== 'planner') || wizard || dialog) return
    const timer = setTimeout(releaseEditorImages, 2500)
    return () => clearTimeout(timer)
  }, [view, wizard, dialog])
  // A local profile names the person using this installation. Only this
  // display name and portrait follow them across their own client stores.
  // Signed-in, linked Google and guest identities stay separate.
  const identity = x.accountStatus.localOrganisation && !x.accountStatus.localOrganisation.guest && !isProfileSpace(workspace)
    ? workspace.replace(/\.organisation\.[0-9a-f]{32}$/, '')
    : workspace
  const { trash, change: moveToTrash, available: trashAvailable } = useTrash(workspace, notify)
  const [stars, fav] = useStored<string[]>(workspace + '.stars', []),
    [username, U] = useStored(identity + '.profile', ''),
    [team, W] = useStored(workspace + '.team', '')
  const [avatar, A] = useStored(identity + '.avatar', '')
  const defaults: Preferences = {
    layout: 'grid',
    sort: 'Last edited',
    zone: org?.zone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    language: org?.locale === 'fr' ? 'fr-FR' : 'en-GB',
    samples: false,
    confirm: true,
  }
  // A client can change its language and zone after creation. Only keep
  // intentional date-display overrides when saving unrelated preferences.
  const [stored, savePreferences] = useStored<Partial<Preferences>>(workspace + '.preferences', {})
  const prefs: Preferences = { ...defaults, ...stored }
  const P = (next: Preferences) => {
    const values: Partial<Preferences> = { ...next }
    if (x.accountStatus.localOrganisation) {
      if (next.language === defaults.language) delete values.language
      if (next.zone === defaults.zone) delete values.zone
    }
    savePreferences(values)
  }
  const teamName = x.accountStatus.localOrganisation?.guest?(rights.fr?'Espace invité':'Guest workspace'):org?.name || team.trim() || (rights.fr?'Mon espace':'My workspace'),
    profile = username.trim() || (x.accountStatus.localWorkspaces && !x.accountStatus.localProfile
      ? (rights.fr ? 'Profil local' : 'Local profile')
      : (rights.fr ? 'Votre profil' : 'Your profile'))
  const initials = username
    .trim()
    .split(/ +/)
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  const picture = avatar ? (
    <img className="ws-avatar" src={avatar} alt="" />
  ) : (
    initials || <UserRound size={18} />
  )
  const file = useRef<HTMLInputElement>(null)
  const intent=useRef<Intent>('copy')
  const [draft,setDraft]=useState<Article>()
  const [officialDraft,setOfficialDraft]=useState<{scope:string;doc:Article}>()
  useEffect(()=>setOfficialDraft(undefined),[workspace])
  const [panelFile,panel]=useState<{view:'brand'|'media';file:File}>()
  useEffect(()=>{if(panelFile&&panelFile.view!==view)panel(undefined)},[view])
  const privateWorkspace=ownerScope(workspace)
  const beginFile=useOperation(workspace,x.p.id,view,rights.plan,rights.can('projects.write'),rights.can('assets.read'),rights.can('assets.write'),rights.enabled('packs'),rights.can('articles.write'),rights.can('jobs.write'),privateWorkspace)
  const [packTab,selectPackTab]=useState<PackTab>('discover')
  const [libraryVersion,refreshLibrary]=useState(0)
  const packFile=useRef<HTMLInputElement>(null)
  const updateTarget=useRef<Installed|undefined>(undefined)
  function pickPack(target?:Installed){
    if(!rights.requireAccess('packs')||!rights.can('assets.write'))return
    updateTarget.current=target
    pickerCheck.current=beginFile()
    packFile.current?.click()
  }
  const pickerCheck=useRef<()=>void>(()=>{})
  const [fileStep,reviewFile]=useState<FileStep>()
  useEffect(()=>reviewFile(undefined),[workspace,view,rights.plan])
  function fileProblem(error:unknown){
    if((error as Error)?.name==='AbortError')return
    const invalid=rights.fr?'Vérifiez le type et le contenu du fichier.':'Check the file type and contents.'
    reviewFile({kind:'error',message:error instanceof InvalidVersoFile?(rights.fr?'Fichier Verso invalide ou endommagé. Aucun fichier ajouté.':'Invalid or damaged Verso file. No files were added.'):error instanceof Error&&error.message?error.message:invalid})
  }
  function pickFile(copy:boolean){
    if(desktop&&!copy)return void incoming(true)
    pickerCheck.current=beginFile()
    intent.current=copy?'copy':'open'
    file.current?.click()
  }
  function dropFiles(files:FileList){
    if(!files.length)return
    if(files.length>1){
      beginFile()
      fileProblem(Error(rights.fr?'Ouvrez un seul fichier à la fois.':'Open one file at a time.'))
      return
    }
    void receive(files[0],'open')
  }
  function duplicate(input:File,name:string,existing?:Summary){
    reviewFile({kind:'duplicate',name,existing,copy:()=>receive(input,'copy')})
  }
  async function receive(input:File,action:Intent,privateCopy=false,guard=beginFile(),expected?:Installed){

    try{
      guard()
      reviewFile(undefined)
      const name=input.name.toLowerCase()
      if(name.endsWith(packExtension)){
        if(!rights.requireAccess('packs'))return
        const contents=await unpack(input,'pack')
        guard()
        if(contents.info.visibility==='private-elcomware-only'&&!privateWorkspace)
          throw Error(rights.fr?'Espace privé requis':'Private workspace required')
        const catalogs=contents.info.catalogs
        const wrongVersion=rights.fr?'Sélectionnez une version plus récente du même pack.':'Choose a newer version of the same pack.'
        if(Array.isArray(catalogs)&&catalogs.length===1&&['brand.json','backgrounds.json'].includes(catalogs[0])){
          if(expected)throw Error(wrongVersion)
          const destination=catalogs[0]==='brand.json'?'brand':'media'
          if(!visible(destination))throw Error('Unavailable / Indisponible')
          panel({view:destination,file:input})
          go(destination)
          return
        }
        const {restoreContents}=await import('../media/versopack')
        const packs=await restoreContents(contents,privateWorkspace)
        guard()
        if(!rights.can('assets.write'))throw Error(rights.fr?'Importation non autorisée.':'No permission to install assets.')
        if(expected&&(packs.length!==1||packs[0].manifest.id!==expected.manifest.id||packs[0].manifest.version<=expected.manifest.version))
          throw Error(wrongVersion)
        reviewFile({kind:'pack',file:input,packs,
          install:async()=>{
            try{
              guard()
              const {creativeLibrary}=await import('../../adapters/creativeLibrary')
              guard()
              await creativeLibrary(workspace,guard).install(packs,expected?.manifest)
              guard()
              reviewFile(undefined)
              notify(rights.fr?'Pack installé':'Pack installed')
              selectPackTab('installed')
              refreshLibrary(v=>v+1)
              go('packs')
            }catch(e){fileProblem(e)}
          }})
        return
      }
      if(!name.endsWith(projectExtension)){
        if(!/\.(png|jpe?g|webp)$/i.test(name)&&!input.type.startsWith('image/'))
          throw Error(rights.fr?'Choisissez un projet .verso, un pack .versopack ou une image.':'Choose a .verso project, .versopack collection or an image.')
        return await x.importFile(input,undefined,false,guard)
      }
      const {readProject, privateDesign}=await import('../projects/verso')
      const result=await readProject(input,action)
      guard()
      if(result.kind==='writing'){
        if(!visible(result.article.kind==='book'?'books':'articles')||!rights.can('articles.write')&&!rights.can('jobs.write'))throw Error('Writing unavailable / Écriture indisponible')
        if(action==='open'&&documents.items.some(v=>v.document?.id===result.article.id))return duplicate(input,result.article.title)
        setDraft(result.article)
      }else{
        privateCopy ||= privateDesign(result.project)
        if(privateCopy && !privateWorkspace) throw Error(rights.fr?'Ouvrez ce projet dans son espace privé.':'Open this project in its private workspace.')
        if(action==='open'){
          const current=await request<Summary[]>('',{cache:'no-store'})
          guard()
          const existing=current.find(p=>p.id===result.project.id)
          if(existing)return duplicate(input,existing.name,existing)
        }
        await x.importFile(input,result,privateCopy,guard)
      }
    }catch(e){fileProblem(e)}
  }
  const receiveLatest=useRef(receive)
  receiveLatest.current=receive
  async function incoming(pick:boolean){
    // Returning from the mobile picker also probes the inbox. An empty
    // response must leave the picker and any pack confirmation intact.
    const guard = beginFile(pick ? 'replace' : 'observe')
    try{
      const f=await incomingFile(pick, guard)
      guard()
      if(f)await receiveLatest.current(f,'open',false,pick ? guard : beginFile())
    }catch(e){
      try { guard() } catch { return }
      fileProblem(e)
    }
  }
  useEffect(()=>{
    if(!native)return
    let active=true,off:(()=>void)|undefined
    void import('@wailsio/runtime').then(({Events})=>{
      if(!active)return
      off=Events.On('verso:incoming',()=>void incoming(false))
      void incoming(false)
    })
    const resume=()=>{if(!document.hidden)void incoming(false)}
    window.addEventListener('verso-incoming',resume)
    if(!desktop)document.addEventListener('visibilitychange',resume)
    return ()=>{active=false;off?.();window.removeEventListener('verso-incoming',resume);document.removeEventListener('visibilitychange',resume)}
  },[workspace])
  const [past,historyOf]=useState<LibraryItem>()
  const [initialFolder,enterFolder]=useState('')
  useEffect(()=>{historyOf(undefined);enterFolder('')},[view,workspace])
  const projects = list.filter((e) => !trash.includes(e.id))
  const documents=useDocuments(workspace,view==='home'||view==='projects'||dialog==='Search Verso',stars)
  const [reading,readDocument]=useState<{id:string;kind:ArticleKind}>()
  const readingAllowed=reading?.kind==='book'?documents.books:documents.articles
  useEffect(()=>{
    if(!readingAllowed)readDocument(undefined)
  },[readingAllowed])
  useEffect(() => {
    function resize() {
      D(false)
      setOverlay(overlaySidebar.matches)
    }
    overlaySidebar.addEventListener('change', resize)
    resize()
    return () => overlaySidebar.removeEventListener('change', resize)
  }, [])
  useEffect(() => {
    if (!drawer) return
    closeMenu.current?.focus({ preventScroll: true })
    const previous = menuButton.current
    return () => previous?.focus({ preventScroll: true })
  }, [drawer])
  useEffect(() => {
    if (!features.teams || !x.accountStatus.signedIn || !rights.can('projects.sync')) return
    let live = true
    let checking = false
    const reconnect = async () => {
      if (checking || document.hidden || !navigator.onLine || document.querySelector('dialog[open]')) return
      checking = true
      try {
        const rows = await request<Summary[]>('')
        if (live) L(rows ?? [])
      } catch { /* Local changes and pending status survive an outage. */ }
      finally { checking = false }
    }
    const interval = window.setInterval(reconnect, 90000)
    window.addEventListener('online', reconnect)
    return () => { live = false; window.clearInterval(interval); window.removeEventListener('online', reconnect) }
  }, [workspace, x.accountStatus.signedIn, x.accountStatus.projectSync])
  useEffect(() => {
    let live = true
    const load = () => request<Summary[]>('')
      .then((rows) => {
        if (live) L(rows ?? [])
      })
      .catch((e) => { if (live) notify(e.message) })
    void load()
    window.addEventListener('studio:projectschange', load)
    return () => {
      live = false
      window.removeEventListener('studio:projectschange', load)
    }
  }, [view, workspace])
  useEffect(() => {
    D(false)
    S('')
    showWizard(false)
    build(current=>current?.mode===view?current:undefined)
    document.querySelector('.ss-body')?.scrollTo(0, 0)
  }, [view])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        D(false)
        S('Search Verso')
      }
      if (e.key === 'Escape') D(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  // Old template links and the New content command open the same gallery.
  const section = view === 'templates' ? 'create' : view
  const modes = creationModes.filter(([key]) => visible(key))
  const selectedMode = modes.find(([v]) => v === section)
  const creating = !!selectedMode
  const writingMode = section === 'articles' || section === 'books'
  const composing = builder?.mode === section
  const galleryOpen = creating && !composing
  const mockupMode = section === 'mockup'
  const [chooser,showChooser] = useState(false)
  const [preset,setPreset] = useState<string>()
  useEffect(()=>{showChooser(false)},[workspace,view])
  const [sourceMode,setSourceMode] = useState('')
  const [brief,describe] = useState('')
  const generatorKind = section==='quick'?'carousel':section==='posters'?'poster':section==='info'?'infographic':section==='diagrams'?'diagram':
    section==='videos'?'video':section==='books'?'book':section==='articles'?'article':undefined
  const showSources = galleryOpen && !mockupMode && GeneratedOptions && rights.enabled('packs')
    && rights.enabled('tool.templates') && rights.enabled('tool.graphics')
  // Posters have a rich real official catalogue. Open that same source from
  // Home, the category tab and a direct route, not the old two-page layout
  // collection. Keep reusable page templates a distinct explicit choice.
  const posterSources=section==='posters'
  const generating = !!showSources && sourceMode===section
  const official = sourceMode==='official:'+section||
    (posterSources&&sourceMode!=='visual:'+section&&!generating)
  const switchSource = (source:string) => {
    setSourceMode(source==='ideas'?section:posterSources?'visual:'+section:'')
    describe('')
  }
  const startBuilder = (mode:'quick'|'info',kind?:Procedure) => {
    build({mode,kind})
    if (view!==mode) go(mode)
    document.querySelector('.ss-body')?.scrollTo(0,0)
  }
  const activeView = creating ? 'create' : view
  const navLabel = (label:string) => workspaceLabel(label,rights.fr)
  const title = view==='channels'?(rights.fr?'Comptes associés':'Connected accounts'):navLabel(navs.find(([v]) => v === activeView)?.[1] || '')
  const visit = (v: View, tab = '') => {
    setPreset(undefined)
    if(view==='home'&&v==='create'){
      D(false)
      S('')
      showChooser(true)
      return
    }
    D(false)
    S('')
    // The gallery and its builder share a route, so a search result can
    // reopen the gallery even when there is no hash change.
    setSourceMode('')
    describe('')
    if (v === 'quick' || v === 'info') build(undefined)
    if (v === 'settings') settings((prev) => ({ name: tab, key: prev.key + 1 }))
    go(v)
  }
  const online = (q?: string, source?: string) => {
    D(false)
    S('')
    x.stockSearch(q, source)
  }
  function startBlank(kind: BlankFormat, size?:Pick<Project,'format'|'name'>) {
    const locale = org?.locale ?? (rights.fr ? 'fr' : 'en')
    const doc = blankContent(kind, locale, rights.pages, kits.data.brand ?? undefined)
    if (kind === 'create') return x.write(doc)
    if (kind === 'videos') {
      const creativeMode = official ? creativeModeFor(preset) : undefined
      if (!rights.requireAccess(modeAccess[videoWorkspace(creativeMode)])) return
      return x.newVideo(creativeMode ? { ...doc, creativeMode } : doc)
    }
    x.open(size?{...doc,...size,platform:'Other'}:doc)
  }
  const newBlank = () => startBlank('diagrams')
  function openGenerated(doc: Project) {
    open(org ? { ...doc, locale: org.locale } : doc)
  }
  function show(id: string, kind?:ArticleKind) {
    if (kind && id.startsWith('document:')) {
      readDocument({id:id.slice('document:'.length),kind})
      return
    }
    if(id.startsWith('document:')){
      const doc=documents.items.find(item=>item.id===id)?.document
      if(doc){
        D(false)
        readDocument({id:doc.id,kind:doc.kind})
      }
      return
    }
    request<Project>('/' + encodeURIComponent(id))
      .then(open)
      .catch((e) => notify(e.message))
  }
  const navItem = ([v, n]: (typeof navs)[number]) => visible(v) && (
    <button
      key={v} data-access={routeKey(v)} title={collapsed && !overlay ? navLabel(n) : undefined}
      aria-current={v === activeView ? 'page' : undefined}
      className={'snav ' + (v === activeView ? 'on' : '')}
      onClick={() => D(false,()=>visit(v))}
    >
      <CategoryIcon kind={v==='create'?'new-content':v}/>
      {navLabel(n)}
    </button>
  )

  const favouriteProjects = [...projects,...documents.items].filter((v) => stars.includes(v.id))
  const sidebar = (
    <aside className="ss-side" aria-label={rights.fr?"Navigation de l’espace":"Workspace navigation"} id="studio-navigation">
      <button className="slogo" title={navLabel("Home")} onClick={() => D(false,()=>visit('home'))}>
        <Mark size={desktop ? 23 : 26} />
      </button>
      {drawer && (
        <button ref={closeMenu} type="button" className="ws-dismiss" aria-label={rights.fr?"Fermer le menu":"Close menu"} onClick={() => D(false)}>
          <X />
        </button>
      )}
      <div className="studio-menu">
        <button
          className="steam"
          title={canSwitch ? teamName+' · '+(rights.fr ? 'Changer d’espace' : 'Switch workspace') : teamName}
          aria-label={canSwitch ? (rights.fr ? 'Changer d’espace' : 'Switch workspace') : teamName}
          aria-description={canSwitch?teamName:undefined}
          disabled={!canSwitch} onClick={manage}
        >
          <b data-workspace-initial={!look.logo}>{look.logo ? <img className="ws-mark" src={look.logo} alt="" /> : (look.wordmark || teamName)[0].toUpperCase()}</b>
          <span>
            <strong>{look.wordmark || teamName}</strong>
            <small>{look.wordmark ? teamName : canSwitch
              ? (rights.fr ? 'Changer d’espace' : 'Switch workspace') : 'Workspace'}</small>
          </span>
          {canSwitch && <ChevronsUpDown size={16} />}
        </button>
        {navs.slice(0,2).map(navItem)}
        {navItem(navs[3])}
        {navItem(navs[2])}
        <div className="slabel">{view==='home'?(rights.fr?'Bibliothèque':'Library'):navLabel("Resources")}</div>
        {navs.slice(4, 7).map(navItem)}
        {canPlan && <button data-access="publish.profiles" title={rights.fr ? 'Comptes associés' : 'Connected accounts'} className={'snav'+(view==='channels'?' on':'')} aria-current={view==='channels'?'page':undefined} onClick={() => D(false,()=>visit('channels'))}>
          <CategoryIcon kind="channels"/>{rights.fr ? 'Comptes associés' : 'Connected accounts'}
        </button>}
        {!!favouriteProjects.length && (
          <>
            <div className="slabel">{navLabel("Favourites")}</div>
            {favouriteProjects.map((entry) => (
              <button key={workspace+':'+entry.id+':'+entry.revision} title={entry.name} aria-label={entry.name} className="snav favourite-project" onClick={() => D(false,()=>show(entry.id))}>
                <span className="favourite-cover" aria-hidden="true">
                  <RecentCover item={{...entry,contentType:entry.contentType??'poster'}} workspace={workspace} previewOf={x.previewOf} compact scale={.08}/>
                </span>
                <span>{entry.name}</span>
              </button>
            ))}
          </>
        )}
        <span className="spacer" />
        <div className="studio-utilities">{navs.slice(7).filter(([id])=>overlay||view==='home'||view==='settings'||id!=='settings').map(navItem)}</div>
      </div>
    </aside>
  )
  const header = (
    <div className="ss-header">
      <button
        ref={menuButton}
        className="iconbtn"
        title={rights.fr?"Afficher ou masquer le volet":"Toggle sidebar"}
        aria-label={(overlay ? drawer : !collapsed) ? (rights.fr ? 'Réduire la navigation' : 'Collapse navigation') : (rights.fr ? 'Afficher la navigation' : 'Expand navigation')}
        aria-expanded={overlay ? drawer : !collapsed}
        aria-controls="studio-navigation"
        onClick={() => (overlay ? D(!drawer) : C(!collapsed))}
      >
        {portable ? <Menu size={21}/> : (overlay ? drawer : !collapsed) ? <ChevronsLeft size={17} /> : <ChevronsRight size={17} />}
      </button>
      {portable ? (
        canSwitch && view==='home' ? <button type="button" className="ws-current-client mobile-client" onClick={manage}
          aria-label={rights.fr?'Changer d’espace':'Switch workspace'} title={teamName}>
          <Mark size={29}/><ChevronDown size={14}/>
        </button> : <Mark size={24} />
      ) : (
        <>
          <i />
          <button onClick={canSwitch ? manage : () => visit('home')} className="ws-crumb ws-current-client"
            title={canSwitch ? (rights.fr ? 'Changer d’espace' : 'Switch workspace') : teamName}>
            <strong>{teamName}</strong>
          </button>
          <ChevronRight size={14} />
          <b>{selectedMode ? selectedMode[rights.fr?3:1] : title}</b>
        </>
      )}
      <span className="spacer ws-drag" />
      <button
        className="ssearch"
        aria-label={navLabel("Search Verso")+" Ctrl K"}
        title={rights.fr?"Rechercher des outils, projets et modèles":"Find tools, projects and templates"}
        onClick={() => S('Search Verso')}
      >
        <Search size={16} />
        <span>{portable ? (rights.fr?'Rechercher':'Find tools and projects') : navLabel('Search Verso')}</span>
        <small>{navigator.platform.startsWith('Mac') ? '⌘ K' : 'Ctrl K'}</small>
      </button>
      {!portable && <span className="spacer ws-drag" />}
      {plans && <button className="show-plans" type="button" onClick={x.account}
        title={planLabel} aria-describedby="active-plan" aria-label={rights.fr ? 'Voir les offres' : 'View plans'}>
        <Layers2 aria-hidden size={portable?18:15} />
        <span id="active-plan">{currentPlan}{x.previewPlan && <small>{previewLabel}</small>}</span>
      </button>}
      <AccountMenu requestExit={signOut} plannerRestricted={features.planner && !canPlan} fr={rights.fr} appearance={()=>visit('settings','Preferences')}
        language={x.accountLanguage} devices={()=>S('devices')}
        plans={plans?()=>S('plan-summary'):undefined} help={()=>visit('help')} keep={!username.trim()&&x.accountStatus.localWorkspaces&&!x.accountStatus.localOrganisation&&!x.accountStatus.localProfile&&!x.accountStatus.signedIn?name=>{
        localStorage.setItem(identity+'.profile',JSON.stringify(name))
        U(name)
      }:undefined} transfer={x.accountStatus.localOrganisation?.guest?{load:guestCopyOptions,copy:copyGuestPoster,enter:switchProfile}:undefined} profile={profile} picture={picture} status={x.accountStatus}
        save={x.save} manage={x.accountStatus.googleOnly ? x.account : undefined} settings={() => visit('settings', 'Account')} />
      {windows}
    </div>
  )
  const toggle = (id: string) => fav(stars.includes(id) ? stars.filter((v) => v !== id) : [...stars, id])
  const common = {
    ...x,
    defaultLocale: org?.locale,
    projects,
    workspaceName: teamName,
    switchWorkspace: canSwitch ? manage : undefined,
    addWorkspace: canCreate ? () => choose('create') : undefined,
    newBlank,
    username: username.trim(),
    importFile: () => pickFile(true),
    openFile:()=>reviewFile({kind:'picker'}),
  }
  const scheduleView = (home: boolean) => canPlan && (
    <Agenda articleRows={documents.read} lang={rights.fr?'fr':'en'} home={home} showSamples={false}
      allowAutomatic={rights.can('jobs.publish') && rights.enabled('publish.automatic','Ultimate') && rights.enabled('publish.schedule')}
      schedule={x.schedule} open={show} projects={projects} workspace={teamName} />
  )
  const mockupLocale=org?.locale??(rights.fr?'fr':'en')
  const beginMockupCopy=useOperation(workspace,rights.plan,rights.matrix,rights.licences,mockupLocale,rights.can('projects.write'),rights.can('assets.read'))
  async function copyMockup(kind:MockupExampleKind){
    if(!rights.can('projects.write')||!rights.can('assets.read')||
      !['create.mockup','tool.templates','tool.graphics'].every(key=>rights.requireAccess(key)))return
    const guard=beginMockupCopy()
    try{
      const doc=createMockupExample(kind,mockupLocale)
      if(doc.pages.length>rights.projectLimit(doc)){
        notify(rights.fr?'Deux pages sont nécessaires pour cet exemple.':'Two pages are needed for this example.')
        return
      }
      const available=()=>{
        guard()
        return rights.can('projects.write')&&rights.can('assets.read')&&
          ['create.mockup','tool.templates','tool.graphics'].every(key=>rights.enabled(key))&&doc.pages.length<=rights.projectLimit(doc)
      }
      await x.createStarter(doc,available)
    }catch(error){
      if((error as Error).name!=='AbortError')notify(rights.fr?'Vérifiez les droits et le stockage.':'Check access and available storage.')
    }
  }
  const startMockup = (kind:MockupKind) => {
    if(!rights.requireAccess('create.mockup')||!rights.can('projects.write'))return
    const locale=org?.locale??(rights.fr?'fr':'en')
    showChooser(false)
    x.open(newMockup(blankContent('posters',locale,rights.pages,kits.data.brand??undefined),kind))
  }
  const designHeader = (blank?:{label:string;open:()=>void}) => (
    <header className="new-head">
      <div className="new-title">
        <h1>{rights.fr?'Nouveau contenu':'New content'}</h1>
        <div className="sv-create-actions">
          {features.agent && <button type="button" data-access="wizard" className="sb cw-entry"  title={rights.fr?'Assistant de contenu':'Content wizard'}
            aria-label={rights.fr?'Assistant de contenu':'Content wizard'} onClick={()=>rights.requireAccess('wizard')&&showWizard(true)}>
            <ListTree/><span>{rights.fr?'Assistant de contenu':'Content wizard'}</span>
          </button>}
          {blank && <button type="button" className="sb dark" onClick={blank.open}
            title={section==='videos' ? (rights.fr?'Ouvrir dans Vidéo':'Open in Video')
              : blankKind==='create' ? (rights.fr?'Ouvrir dans Écrire':'Open in Write')
              : (rights.fr?'Ouvrir le canevas vierge':'Open a blank canvas in Design')}>
            <FilePenLine/>{blank.label}
          </button>}
        </div>
      </div>
      <ModeLinks modes={modes} go={visit} section={section} fr={rights.fr}/>
      {!mockupMode&&<div className="sv-library-switch" data-poster-sources={posterSources||undefined} role="group" aria-label={rights.fr?'Bibliothèque':'Library'}>
        <button type="button" aria-pressed={!official&&(!posterSources||!generating)} onClick={()=>switchSource('visual')}>
          {posterSources?(rights.fr?'Modèles de page':'Page templates'):(rights.fr?'Modèles':'Templates')}
        </button>
        <button type="button" aria-pressed={official} onClick={()=>setSourceMode('official:'+section)}>{rights.fr?'Projets officiels':'Official projects'}</button>
        {posterSources&&showSources&&<button type="button" aria-pressed={generating} onClick={()=>switchSource('ideas')}>
          {rights.fr?'Idées de création':'Design ideas'}</button>}
      </div>}
    </header>
  )
  const blankKind = section === 'posters' || section === 'quick' || section === 'info' || section === 'diagrams' || section === 'videos'
    ? section : 'create'
  const openBuilder = section === 'quick' || section === 'info' ? () => startBuilder(section) : undefined
  const installedGallery = galleryOpen && official && rights.enabled('packs') &&
    <InstalledStarters workspace={workspace} privateWorkspace={privateWorkspace}
      fr={rights.fr} kind={generatorKind} useStarter={(f,restricted)=>receive(f,'starter',restricted)}/>
  const blankVisual = {
    label: blankFormats[blankKind][rights.fr ? 1 : 0],
    open: () => startBlank(blankKind),
  }
  const guided=(composing||view==='packs')&&<Guided
              newBlank={newBlank}
              mode={view as 'quick' | 'info' | 'packs'}
              initialKind={builder?.kind}
              back={()=>build(undefined)}
              onMode={key=>key==='packs'?go(key):startBuilder(key)}
              open={openGenerated}
              currentPlan={currentPlan}
              plan={plans ? x.account : () => visit('settings', 'Account')}
              media={x.media}
              previewPlan={!!x.previewPlan}
              templates={() => go('create')}
              workspace={workspace}
              brand={kits.data.brand}
              packTarget={packTarget?.workspace===workspace?packTarget.target:undefined}
              clearPackTarget={()=>revealPack(undefined)}
            />
  return (
    <div lang={rights.fr?'fr':'en'} onDragOver={e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()}}
      onDrop={e=>{
        const files=e.dataTransfer.files
        if(!files.length)return
        const nativeFile=Array.from(files).some(f=>[projectExtension,packExtension].some(ext=>f.name.toLowerCase().endsWith(ext)))
        const handled=e.defaultPrevented
        e.preventDefault()
        if(nativeFile || (!handled && view==='home'))dropFiles(files)
      }}
      style={look.style} data-custom-look={look.custom || undefined} className={'ss s-shell ' + (view==='home'||view==='settings'||view==='help'||view==='projects'||view==='trash'||view==='packs'||view==='media'||view==='brand'||view==='planner'||view==='channels'||galleryOpen?'folio ':'') + (drawer ? 's-drawer ' : '') + (portable ? 'ws-compact' : collapsed ? 's-collapse' : '')}>
      {drawer && <button className="s-backdrop" aria-label={rights.fr?"Fermer la navigation":"Close sidebar"} onClick={() => D(false)} />}
      {sidebar}
      {view==='home'&&chooser&&<FormatChooser
        featured={{workspace,createStarter:x.createStarter,notify}}
        caption={x.openCaption&&modes.some(([id])=>id==='posters')?()=>{
          if(!rights.requireAccess('create.poster')||!rights.requireAccess('action.canvas.edit_caption')||!rights.can('projects.write'))return
          showChooser(false)
          const locale=org?.locale??(rights.fr?'fr':'en')
          x.openCaption!({...blankContent('create',locale,rights.pages,kits.data.brand??undefined),
            name:locale==='fr'?'Légende sans titre':'Untitled caption'})
        }:undefined}
        mockup={modes.some(([id])=>id==='mockup')?startMockup:undefined}
        custom={choice=>{showChooser(false); startBlank('posters',choice)}}
        wizard={features.agent?()=>{showChooser(false);showWizard('guided')}:undefined} modes={modes} close={()=>showChooser(false)} choose={(route,format)=>{
        showChooser(false)
        if(route==='create'){setSourceMode('official:create');go('create');return}
        visit(route)
        if(format||route==='posters'){
          setPreset(format)
          setSourceMode('official:'+route)
        }
      }}/>}
      {wizard&&rights.enabled('wizard')&&<Suspense fallback={<Dialog title={rights.fr?'Ouverture…':'Opening…'} close={()=>showWizard(false)}><progress/></Dialog>}>
        <ContentWizard key={workspace} guided={wizard==='guided'?modes:undefined} x={x} team={teamName} zone={org?.zone||prefs.zone} close={()=>showWizard(false)}/>
      </Suspense>}
      <div className="ws-stage" inert={drawer} style={{ minWidth: 0 }}>
        {header}
        {canSwitch && choosing && <OrganisationSwitcher status={x.accountStatus} save={x.save} fr={rights.fr}
          create={choosing === 'create'} close={() => choose('')}
          brand={() => { choose(''); visit('brand') }} />}
        <div className={'ss-body ss-' + view + (galleryOpen ? ' ss-templates' : '') + (creating ? ' ss-creating' : '')}>
          <input
            type="file"
            hidden
            ref={file}
            accept={[projectExtension,packExtension,'.jpg','.jpeg','.png','.webp'].join(',')}
            onChange={(e) => {
              if (e.target.files?.[0]) void receive(e.target.files[0],intent.current,false,pickerCheck.current)
              e.target.value = ''
            }}
          />
          <input ref={packFile} hidden type="file" accept={packExtension} onChange={e=>{
            const f=e.target.files?.[0]
            e.target.value=''
            if(!f)return
            if(!f.name.toLowerCase().endsWith(packExtension))return fileProblem(Error(rights.fr?'Sélectionnez un fichier .versopack.':'Select a .versopack file.'))
            void receive(f,'open',false,pickerCheck.current,updateTarget.current)
          }}/>
          {fileStep?.kind==='pack'?<FileReview step={fileStep} fr={rights.fr} workspace={teamName} close={()=>{beginFile();reviewFile(undefined)}}/>:fileStep&&<FileReview step={fileStep} fr={rights.fr} workspace={teamName} recent={projects.slice(0,3)}
            scope={workspace} previewOf={x.previewOf} pick={pickFile} show={show} drop={dropFiles} close={()=>{beginFile();reviewFile(undefined)}}/>}
          {past&&rights.can('revisions.read')&&<DeviceHistory key={workspace+past.id} workspace={workspace} item={past} close={()=>historyOf(undefined)} save={x.save} notify={notify}/>}
          {view === 'home' && <Home historyOf={historyOf} locate={folder=>{enterFolder(folder);visit('projects')}} {...common} remove={trashAvailable?moveToTrash:undefined} go={visit} key={workspace} zone={org?.zone||prefs.zone}
            recent={[...projects.map(p=>({...p,contentType:p.contentType??'poster' as const})),...documents.items].sort((a,b)=>compareSavedDates(a.updated,b.updated,false)).slice(0,4)}
            show={show} stars={stars} toggle={toggle} openDocument={doc=>setOfficialDraft({scope:workspace,doc})} browse={()=>{visit('posters');setSourceMode('official:posters')}}>{canPlan ? scheduleView(true) : <WorkspaceLinks go={visit} />}</Home>}
          <GalleryContext.Provider value={{workspace,section,notify,ideas:!!showSources&&!official&&!posterSources,switchSource}}>
          {creating && !writingMode && designHeader(mockupMode?undefined:blankVisual)}
          {galleryOpen&&mockupMode&&<MockupGallery fr={rights.fr} open={startMockup} copy={copyMockup}/>}
          {writingMode && <WritingGallery key={workspace+section} workspace={teamName} fr={rights.fr}
            hideGallery={official||generating} header={designHeader} onMotion={rights.enabled('video')?x.newVideo:undefined}
            zone={org?.zone || prefs.zone} kind={section==='books'?'book':'article'} defaultLocale={org?.locale}/>}
          {generating&&GeneratedOptions&&<section className="sh-templates">
            <GalleryBar title={rights.fr?'Idées de création':'Design ideas'} search={{
              term:brief,set:describe,label:rights.fr?'Sujet, format ou style':'Topic, format or style'}}/>
            <div className="sh-results">
            <div className="sh-find" data-compact="true">
              <div className="tc-row" style={{width:'100%'}}><SourceSwitch value="ideas" ideas={!posterSources} change={switchSource}/><BrandChoice/></div>
            </div>
            <Suspense fallback={<span role="status">{rights.fr?'Chargement…':'Loading…'}</span>}>
              <GeneratedOptions key={section} fixed={generatorKind} query={brief} reset={()=>describe('')}
                locale={org?.locale??(rights.fr?'fr':'en')} plan={x.account} open={section==='videos'?x.newVideo:x.open}/>
            </Suspense>
            </div>
          </section>}
          {galleryOpen && !mockupMode && official && <Suspense fallback={<progress/>}>
            {section!=='posters'&&section!=='create'&&installedGallery}
            <OfficialGallery compare={plans?x.account:undefined} initialFormat={section==='videos'?preset:undefined}
              onFormatChange={section==='videos'?setPreset:undefined} key={workspace+section} kind={generatorKind} writing={visible('articles')}
              workspace={teamName} zone={org?.zone||prefs.zone} video={x.newVideo}
              open={x.createStarter}/>
            {(section==='posters'||section==='create')&&installedGallery}
          </Suspense>}
          {galleryOpen && !mockupMode && !generating && !official && !writingMode &&
            <Suspense fallback={<span role="status">{rights.fr?'Chargement…':'Loading…'}</span>}>
              <CreativeGallery blank={writingMode?undefined:blankVisual.open} key={section} kind={generatorKind ?? 'all'} open={x.open}
                openDraft={x.openDraft} video={x.newVideo} plan={x.account} builder={openBuilder}/>
            </Suspense>}
          </GalleryContext.Provider>
          {view === 'planner' && scheduleView(false)}
          {view==='channels'&&canPlan&&<ChannelCenter key={workspace} workspace={teamName} fr={rights.fr} planner={()=>visit('planner')}/>}
          {view === 'brand' && <BrandView {...x} rows={rights.can('projects.read')?projects:[]} teamName={teamName} incoming={panelFile?.view==='brand'?panelFile.file:undefined} openTool={() => x.openTool('Brand')} />}
          {view === 'media' && <Media {...x} openPackCatalogue={target=>{
            if(!rights.can('assets.read')||!rights.can('projects.read')||!rights.enabled('packs'))return
            revealPack({workspace,target});selectPackTab('discover');visit('packs')
          }} reveal={assetTarget} revealed={() => revealAsset(undefined)} mediaProjects={rights.can('projects.read')?projects:[]} incomingPack={panelFile?.view==='media'?panelFile.file:undefined} useStarter={(f,restricted)=>receive(f,'starter',restricted)} />}
          {view==='packs'?<PackHub key={workspace+':'+libraryVersion} workspace={workspace} privateWorkspace={privateWorkspace}
            tab={packTab} select={tab=>{beginFile();selectPackTab(tab)}} pick={pickPack}
            useStarter={(f,restricted)=>receive(f,'starter',restricted)}>{guided}</PackHub>:guided}
          {view === 'projects' && (
            <Projects key={workspace} collection={({source,kind,term,clear})=><GalleryContext.Provider value={{workspace,section:'create',notify,ideas:false,switchSource}}>
              <Suspense fallback={<progress/>}>
                {rights.enabled('packs')&&(source==='all'||source==='installed')&&
                  <InstalledStarters workspace={workspace} privateWorkspace={privateWorkspace}
                    kind={kind} sharedQuery={term} showEmpty={source==='installed'}
                    fr={rights.fr} useStarter={(f,restricted)=>receive(f,'starter',restricted)}/>}
                {(source==='all'||source==='builtin')&&
                  <OfficialGallery key={kind} kind={kind} sharedSearch={{term,clear}}
                    compare={plans?x.account:undefined} collection writing={visible('articles')} workspace={teamName}
                    zone={org?.zone||prefs.zone} video={x.newVideo} open={x.createStarter}/>}
              </Suspense>
            </GalleryContext.Provider>} initialFolder={initialFolder} historyOf={historyOf} documents={documents} onMotion={rights.enabled('video')?x.newVideo:undefined}
              {...common}
              stars={stars}
              toggle={toggle}
              prefs={prefs}
              team={teamName}
              settings={() => visit('settings')}
              trash={moveToTrash}
            />
          )}
          {view === 'trash' && (
            <WorkspaceTrash previewOf={x.previewOf} workspace={workspace} active={x.p.id} save={x.save} removed={id=>L(rows=>rows.filter(row=>row.id!==id))} items={list.filter(v => trash.includes(v.id))} available={trashAvailable}
              restore={(id, destination) => moveToTrash(id, true, destination)} projects={() => visit('projects')}
              language={prefs.language} zone={prefs.zone} />
          )}
          {view === 'settings' && (
            <WorkspaceSettings devices={()=>S('devices')} signOut={()=>signOut.current?.()}
              connections={() => visit('channels')}
              manage={manage}
              key={settingsTab.key}
              initialTab={settingsTab.name}
              device={{projects,stars,actions:{
                projects:()=>visit('projects'), media:()=>visit('media'), install:()=>pickPack(),
                packs:()=>{selectPackTab('installed');visit('packs')},
              }}}
              x={x}
              prefs={prefs}
              onPrefs={P}
              username={username}
              team={team}
              picture={picture}
              avatar={avatar}
              saveProfile={(name, pic) => {
                const updated=U(name)
                return A(pic)&&updated
              }}
              saveTeam={W}
              look={look}
            />
          )}
          {help && <WorkspaceHelp key={String(centre)} centre={centre} expand={()=>setCentre(true)}
            close={()=>go(returnView.current)} go={go} schedule={canPlan} modes={modes}
            diagnostics={native && workspace===profileKeys.device && !x.accountStatus.signedIn}
            openFile={()=>{go(returnView.current); common.openFile()}}
            build={()=>{build({mode:'quick'});go('quick')}} fr={rights.fr}/>}
        </div>
      </div>
      {portable && (
        <nav className="ws-dock" aria-label={rights.fr?'Raccourcis de l’espace':'Workspace shortcuts'} inert={drawer}>
          {shortcuts.map(([id, label, Icon]) => visible(id) && (
            <button
              key={id}
              className={'ws-to-' + id}
              aria-current={activeView === id ? 'page' : undefined}
              aria-label={id === 'planner' ? (rights.fr?'Ouvrir le planning':'Open planner') : navLabel(label)}
              onClick={() => {
                if (id === view) document.querySelector('.ss-body')?.scrollTo(0, 0)
                else visit(id)
              }}
            >
              {id==='create'?<Icon aria-hidden="true"/>:<CategoryIcon kind={id}/>}
              {id==='projects'?(rights.fr?'Projets':'Projects'):id==='create'?(rights.fr?'Créer':'Create'):id==='packs'?'Packs':navLabel(label)}
            </button>
          ))}
        </nav>
      )}
      {officialDraft?.scope===workspace&&rights.can('projects.read')&&rights.can('articles.write')&&<Board fr={rights.fr} workspace={teamName} zone={org?.zone||prefs.zone} kind={officialDraft.doc.kind} locale={officialDraft.doc.locale}
        initial={{official:officialDraft.doc}} close={()=>setOfficialDraft(undefined)}/>}
      {draft&&<Board fr={rights.fr} workspace={teamName} zone={org?.zone||prefs.zone} kind={draft.kind}
        initial={{pack:draft}} close={()=>setDraft(undefined)}/>}
      {reading&&readingAllowed&&<Board fr={rights.fr} workspace={teamName} zone={org?.zone||prefs.zone}
        kind={reading.kind} onMotion={rights.enabled('video')?x.newVideo:undefined}
        initial={{row:reading.id}} close={()=>readDocument(undefined)}/>}
      {(dialog === 'plan-summary' || dialog === 'devices') && (
        <PlanOverview status={x.accountStatus} refresh={x.refreshAccount} workspace={teamName} preview={!!x.previewPlan}
          devices={dialog === 'devices'} close={()=>S('')}
          toggle={()=>S(dialog === 'devices' ? 'plan-summary' : 'devices')}
          compare={()=>{S('');x.account()}}
          manage={()=>{S('');visit('settings','Account')}} />
      )}
      {dialog === 'Search Verso' && (
        <FindTool
          previewOf={x.previewOf}
          packs={kits.data.packs}
          workspace={workspace}
          asset={id => {revealAsset({workspace, id}); visit('media')}}
          close={() => S('')}
          go={visit}
          wizard={() => rights.requireAccess('wizard')&&showWizard(true)}
          write={() => startBlank('create')}
          build={() => startBuilder('quick')}
          account={() => visit('settings', 'Account')}
          image={online}
          loadFile={common.importFile}
          diagram={newBlank}
          show={show}
          projects={[...projects,...documents.items]}
          stars={stars}
          toggle={toggle}
        />
      )}
    </div>
  )
}

function Tabs({
  labels,
  tabs,
  value,
  select,
}: {
  labels?: Record<string, string>
  tabs: string[]
  value: string
  select: (tab: string) => void
}) {
  return (
    <div className="s-tabs">
      {tabs.map((tab) => (
        <button key={tab} aria-pressed={value === tab} className={value === tab ? 'sel' : ''} onClick={() => select(tab)}>
          {labels?.[tab] ?? tab}
        </button>
      ))}
    </div>
  )
}
function Projects({
  save:flush,renamed,historyOf,initialFolder,collection,
  documents, onMotion, accountStatus, openDraft, account,
  previewOf,
  projects,
  workspace,
  go,
  open,
  importFile, openFile,
  stars,
  toggle,
  prefs,
  team,
  settings,
  trash,
  notify,
}: Pick<WorkProps, 'workspace' | 'save' | 'renamed' | 'previewOf' | 'go' | 'open' | 'notify' | 'accountStatus' | 'openDraft' | 'account'> & {
  projects: Summary[]
  collection:(value:StarterFilter)=>ReactNode
  initialFolder:string
  historyOf:(item:LibraryItem)=>void
  documents: ReturnType<typeof useDocuments>
  importFile: () => void
  openFile: () => void
  stars: string[]
  toggle: (id: string) => void
  prefs: Preferences
  team: string
  onMotion?: WorkProps['newVideo']
  settings: () => void
  trash: (id: string) => void
}) {
  const {fr, can, enabled} = usePolicy()
  const t=(en:string,french:string)=>fr?french:en
  const [writing,write]=useState<{kind:ArticleKind;row?:string;pack?:Article}>()
  const [chooseImport,showImport]=useState(false)
  const [filesOpen,showFiles]=useState(false)
  const phone=useNarrowTools()==='phone'
  const now=useMobileClock(phone)
  const [returning]=useState(()=>!initialFolder?resumeProjects(workspace):undefined)
  const [selecting,toggleSelection]=useState(false)
  const [requested,filter]=useState(returning?.category??'all')
  const categories=(Object.keys(categoryNames) as LibraryCategory[]).filter(kind=>
    kind==='article'?documents.articles:kind==='book'?documents.books:
    kind!=='video'||enabled('video')||projects.some(p=>p.contentType===kind))
  const category=categories.some(kind=>kind===requested)?requested:'all'
  const documentKind=category==='article'||category==='book'
  const writableDocument=can('articles.write')||can('jobs.write')
  const writingAllowed=writing?.kind==='book'?documents.books:documents.articles
  useEffect(()=>{
    if(requested!==category)filter('all')
    if(!writingAllowed)write(undefined)
    if(!writableDocument||(!documents.articles&&!documents.books))showImport(false)
  },[requested,category,writingAllowed,writableDocument,documents.articles,documents.books])
  const library:LibraryItem[]=[
    ...projects.map(p=>({...p,contentType:p.contentType??'poster' as const})),
    ...documents.items,
  ]
  const { saved, toggle: bookmark } = useSaved(workspace, notify)
  const [folders, setFolders] = useState<Folder[]>(()=>{
    try {return foldersOf(workspace)} catch {return []}
  })
  useEffect(()=>{
    const reload=()=>{try {setFolders(foldersOf(workspace))}catch{}}
    window.addEventListener('studio:folderschange',reload)
    return ()=>window.removeEventListener('studio:folderschange',reload)
  },[workspace])
  const [problem, report]=useState('')
  const [selection, select]=useState<string[]>([])
  const [moving, choose]=useState<string[]>([])
  const parentScroll=useRef(0)
  const shelf=useRef<HTMLDivElement>(null)
  function save(next:Folder[]){
    try {
      if(!storeFolders(workspace,folders,next)){
        report(t('Folders changed. Reload before trying again.', 'Les dossiers ont changé. Rechargez avant de réessayer.'))
        return false
      }
      setFolders(next)
      return true
    } catch {
      report(t('Cannot save folders on this device.', 'Enregistrement des dossiers impossible sur cet appareil.'))
      return false
    }
  }
  const [tab, T] = useState(returning?.tab??'All projects'),
    [folder, F] = useState(returning?.folder??initialFolder),
    [query, Q] = useState(returning?.query??''),
    [layout, L] = useState(returning?.layout??prefs.layout),
    [sort, S] = useState(returning?.sort??prefs.sort),
    [format, B] = useState(returning?.format??'All formats'),
    [page, P] = useState(returning?.page??0)
  const foldersOnly=phone&&tab==='Folders'
  useEffect(()=>{if(!phone&&tab==='Folders')T('All projects')},[phone,tab])
  useEffect(()=>{clearProjectReturn()},[workspace])
  const [confirm, ask] = useState(false)
  const [modal, M] = useState(''),
    [target, A] = useState('')
  type Thumbnail = Pick<Project, 'format' | 'locale'> & { page: Project['pages'][number]; count: number }
  const [docs, D] = useState<Record<string, Thumbnail>>({})
  const starters=tab==='Starters'||tab==='My templates'
  const [source,chooseSource]=useState('all')
  const shelfSource=source==='installed'&&!enabled('packs')?'all':source
  const personal=tab!=='Starters'||shelfSource==='mine'||(shelfSource==='all'&&saved.length>0)
  const root = folders.find((f) => f.id === folder),
    edit = folders.find((f) => f.id === target)
  const needle = normalized(query)
  // Hide obsolete example folders unless they contain a user's saved work.
  const personalFolders = folders.filter(f=>!/^example[0-3]$/.test(f.id) || library.some(p=>f.items.includes(p.id)))
  const folderOf=new Map<string,string>()
  for(const f of personalFolders){
    const path=folderLabel(personalFolders,f.id)
    for(const id of f.items)if(!folderOf.has(id))folderOf.set(id,path)
  }
  const visible = personalFolders.filter(f=>(f.parent??'')===(root?.id??'')&&matchesMetadata(needle,[f.name,folderLabel(personalFolders,f.id)]))
  const key = (p: LibraryItem) => p.id + '-' + p.revision
  const candidates = library.filter(v=>
    (!root || root.items.includes(v.id)) &&
    (tab!=='Favourites'||stars.includes(v.id)) &&
    (!starters||(!v.document && saved.includes(v.id))) &&
    (category==='all'||v.contentType===category) &&
    (format==='All formats'||(format==='custom'?v.format?.startsWith('custom-'):v.format===format)))
  const searchContent = personal && needle && candidates.length>0 && tab!=='Shared with me' && can('projects.read')
  const rows = candidates.filter(v=>matchesMetadata(needle,[v.name,v.author,folderOf.get(v.id),v.contentType,
    ...categoryNames[v.contentType],v.document?.locale]))
  const searchRecovery=!!searchContent&&!rows.length&&!foldersOnly&&documents.state!=='loading'
  rows.sort((a,b)=>{
    if(sort===sorts[2]||sort===sorts[3])return a.name.localeCompare(b.name,fr?'fr':'en')*(sort===sorts[2]?1:-1)
    return compareSavedDates(a.updated,b.updated,sort===sorts[1])
  })
  const pageSize = 8
  const count = Math.ceil(rows.length / pageSize),
    num = Math.min(Math.max(0, count - 1), page)
  const current = rows.slice(num * pageSize, num * pageSize + pageSize)
  const restored=useRef(false)
  useEffect(()=>{
    if(!returning || restored.current || !current.length || documents.state==='loading')return
    const frame=requestAnimationFrame(()=>{
      shelf.current?.closest('.ss-body')?.scrollTo(0,returning.scroll)
      restored.current=true
    })
    return ()=>cancelAnimationFrame(frame)
  },[returning,current.length,documents.state])
  useEffect(()=>{select([]);anchor.current=''},[category,format,query,tab,folder,workspace])
  const chosen=rows.filter(v=>selection.includes(v.id)).map(v=>v.id)
  const targetProject = rows.find((v) => v.id === target)
  const anchor=useRef<string>('')
  function pick(v:LibraryItem,range=false){
    const from=rows.findIndex(r=>r.id===anchor.current)
    const to=rows.indexOf(v)
    if(range && from>=0 && to>=0){
      const ids=rows.slice(Math.min(from,to),Math.max(from,to)+1).map(row=>row.id)
      select([...new Set([...chosen,...ids])])
    } else {
      anchor.current=v.id
      select(chosen.includes(v.id)?chosen.filter(key=>key!==v.id):[...chosen,v.id])
    }
  }
  function turn(next:number){
    P(next)
    shelf.current?.querySelector('.ws-designs')?.scrollIntoView({block:'start'})
  }
  const reset = (tab: string, folder = '') => {
    toggleSelection(false)
    select([])
    chooseSource('all')
    T(tab)
    F(folder)
    P(0)
    Q('')
    B('All formats')
    filter('all')
  }
  const close = () => {
    M('')
    report('')
    choose([])
    A('')
    ask(false)
  }
  const [template,inspect]=useState<Project>()
  const previewTemplate=(v:LibraryItem)=>request<Project>('/'+encodeURIComponent(v.id))
    .then(doc=>inspect(doc)).catch(e=>notify(e.message))
  const openDoc = (v: LibraryItem) => {
    if(v.document){
      close()
      write({kind:v.document.kind,row:v.document.id})
      return
    }
    request<Project>('/' + encodeURIComponent(v.id))
      .then(doc=>{
        if(phone)rememberProjects({workspace,tab,folder,query,category,format,sort,layout,page,
          scroll:shelf.current?.closest('.ss-body')?.scrollTop??0})
        open(doc)
      })
      .catch((e) => notify(e.message))
  }
  // Category and dimensions come from the summary. Only the current page
  // needs thumbnails. Never download all projects to apply a list filter.
  const thumbnails=current.filter(v=>!foldersOnly&&!v.document&&tab!=='Shared with me')
  useEffect(() => {
    const controller = new AbortController()
    const {signal}=controller
    async function load() {
      D({})
      for(const v of thumbnails) {
        if(signal.aborted)return
        try {
          const doc=previewOf?.(v as Summary,workspace)??await request<Project>('/'+encodeURIComponent(v.id),{signal})
          if(signal.aborted||doc.id!==v.id)continue
          const cover={page:doc.pages[0],count:doc.pages.length,format:doc.format,locale:doc.locale}
          D(old=>({...old,[key(v)]:cover}))
        } catch {
          if(!signal.aborted)notify(t('Could not preview ','Aperçu impossible pour ')+v.name)
        }
      }
    }
    void load()
    return ()=>controller.abort()
  },[thumbnails.map(key).join(),previewOf,workspace])
  function saveFolder(label:string,colour:string,parent:string) {
    if(!enabled('tool.folders')||!canPlaceFolder(folders,edit?.id??'',parent))return
    const next=edit ? folders.map(f=>f===edit?{...f,name:label,parent:parent||undefined}:f) : [{name:label,colour,id:id(),items:[],parent:parent||undefined},...folders]
    if(!save(next))return
    if(!edit){reset(phone&&!parent?'Folders':'All projects',parent);L('grid')}
    close()
  }
  function startMove(ids:string[]){
    if(!enabled('tool.folders'))return
    choose(ids)
    M('')
    A('')
  }
  function move(destination:string){
    if(!moving.length || moving.some(id=>!rows.some(v=>v.id===id)) ||
      (destination && !personalFolders.some(f=>f.id===destination)))return
    if(!save(folders.map(f=>({...f,items:[
      ...f.items.filter(i=>!moving.includes(i)),...(destination===f.id?moving:[])
    ]}))))return
    select([])
    toggleSelection(false)
    close()
    notify(t('Moved to ','Déplacé vers ')+(folders.find(f=>f.id===destination)?.name??t('My projects','Mes projets')))
  }
  const starterFilter:StarterFilter={
    term:query,kind:category==='all'?undefined:category,source:shelfSource,clear:()=>reset('Starters'),
  }
  const date = (v: string) =>
    new Date(v).toLocaleString(prefs.language, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: prefs.zone,
    })
  const title=root?.name??t('My projects','Mes projets')
  const views=['All projects','Favourites',...(enabled('tool.templates')?['Starters']:[]),
    'My content','My templates',...(features.teams?['Shared with me']:[])]
  const labels:Record<string,string>=fr?{
    'All projects':'Tous les projets','My content':'Mon contenu','My templates':'Mes modèles',
    Starters:'Modèles prêts à utiliser','Shared with me':'Partagés avec moi',Favourites:'Favoris',Folders:'Dossiers',
  }:{}
  const header=<>
        <button data-access="tool.folders" className="sb" onClick={() => M('New folder')}>
          <FolderPlus size={17} />
          {t('New folder','Nouveau dossier')}
        </button>
        <button className="sb dark" onClick={() => go('create')}>
          <Plus size={17} />
          {fr?'Nouveau contenu':'New content'}
        </button>
  </>
  const filterFields=<>
            <label className="sx sfield">
              <Search size={17} />
              <input
                type="search"
                aria-label={t('Search folders and projects','Rechercher des dossiers et projets')}
                placeholder={t('Title, author, folder or type','Titre, auteur, dossier ou type')}
                title={t('Search saved project details. Search project text separately.','Recherchez les informations des projets. Le texte des projets se recherche séparément.')}
                value={query}
                onChange={(e) => {
                  Q(e.target.value)
                  P(0)
                }}
              />
            </label>
            <select data-access="action.workspace.filter_by_category" data-filter="category" aria-label={t('Filter by category','Filtrer par catégorie')}
              value={category} onChange={e=>{
                const kind=e.target.value
                filter(kind)
                if(kind==='book'||kind==='article')B('All formats')
                P(0)
              }}>
              <option value="all">{t('All categories','Toutes les catégories')}</option>
              {categories.map(kind=><option key={kind} value={kind}>{categoryNames[kind][fr?1:0]}</option>)}
            </select>
            {!documentKind&&<select data-access="action.workspace.filter_by_format"
              aria-label={t('Filter by format','Filtrer par format')}
              value={format}
              onChange={(e) => {
                B(e.target.value)
                P(0)
              }}
            >
              <option value="All formats">{t('All formats','Tous les formats')}</option>
              <option value="custom">{t('Custom sizes','Sur mesure')}</option>
              {Object.entries(formats).map(([k, v]) => (
                <option key={k} value={k}>
                  {v[2]}
                </option>
              ))}
            </select>}
  </>
  const sortSelect=(
            <select
              aria-label={t('Sort projects','Trier les projets')}
              value={sort}
              onChange={(e) => {
                S(e.target.value)
                P(0)
              }}
            >
              {sorts.map((s,i) => (
                <option key={s} value={s}>{fr?['Récents','Anciens','Nom A–Z','Nom Z–A'][i]:s}</option>
              ))}
            </select>
  )
  const shelfLinks=<>
            <button type="button" className="sx ws-view-trash" onClick={() => go('trash')}
              aria-label={fr ? 'Voir la corbeille' : 'View Trash'}>
              <Trash2 size={16} />{fr ? 'Corbeille' : 'Trash'}
            </button>
            <button className="sx" onClick={settings}>
              <small>{team}</small>
              <ChevronDown size={14} />
            </button>
  </>
  return (
    <div className="ws-project" ref={shelf} data-mobile={phone||undefined} data-favourites={tab==='Favourites'||undefined} data-folder={!!root||undefined}>
      {phone?<MobileProjects {...{title,tab,views,labels,layout}} header={header} filters={filterFields}
        sort={sortSelect} change={name=>reset(name)} filtered={!!needle||category!=='all'||format!=='All formats'}
        clear={()=>reset(tab,folder)} swap={()=>L(layout==='grid'?'list':'grid')}
        selecting={selecting||!!chosen.length}
        select={()=>{toggleSelection(!selecting&&!chosen.length);select([])}} open={()=>showFiles(true)} filesOpen={filesOpen}/>:
      <>
        <div className="sx">
          <h1>{title}</h1>
          <span className="spacer"/>
          <button type="button" className="sb ws-file-menu-trigger" aria-haspopup="dialog" aria-expanded={filesOpen}
            onClick={()=>showFiles(true)}><Upload size={16}/>{t('Import / Open','Importer / Ouvrir')}<ChevronDown size={14}/></button>
          {header}
        </div>
        <Tabs tabs={views} value={tab} labels={labels} select={name=>reset(name)}/>
      </>}
      {tab==='Starters'&&<section className="starter-collection">
        <StarterBar {...starterFilter} categories={categories}
          search={v=>{Q(v);P(0)}} category={v=>{filter(v);P(0)}}
          choose={v=>{chooseSource(v);P(0);select([])}}/>
        <div className="sx"><p>{t('Using a starter creates a new project. The original stays in this collection.','Un modèle crée une copie. L’original reste dans la collection.')}</p>
        <span className="spacer"/><button className="sb" onClick={openFile}><Upload size={16}/>{t('Import starter','Importer un modèle')}</button></div>
        {collection(starterFilter)}
      </section>}
      {features.teams && tab === 'Shared with me' && can('reviews.read') && accountStatus.signedIn && accountStatus.projectSync && accountStatus.email &&
        <SharedReviews email={accountStatus.email} fr={fr}/>}
      {!personal?null:tab === 'Shared with me' ? (
        <div className="ws-empty">
          <h2>{t('Open a shared project','Ouvrir un projet partagé')}</h2>
          <p>{t('Choose Import / Open, then Import project, to open a .verso file as a new copy.',
            'Choisissez Importer / Ouvrir, puis Importer un projet, pour ouvrir un fichier .verso comme nouvelle copie.')}</p>
        </div>
      ) : (
        <>
          {root&&<nav className="sx ws-folder-breadcrumb" aria-label={t('Folder path','Chemin du dossier')}>
            <button aria-label={t('Back to folders','Retour aux dossiers')} className="sx" onClick={()=>{
              reset(phone&&!root.parent?'Folders':tab,root.parent??'')
              requestAnimationFrame(()=>shelf.current?.closest('.ss-body')?.scrollTo(0,parentScroll.current))
            }}><ChevronLeft size={16}/>{root.parent?folderLabel(folders,root.parent):t('My projects','Mes projets')}</button>
            <span aria-current="location">{root.name}</span>
            <button className="iconbtn" aria-label={t('Manage current folder','Gérer le dossier actuel')} onClick={()=>{A(root.id);M('Manage folder')}}><Ellipsis size={17}/></button>
          </nav>}
          {!phone&&tab!=='Starters'&&<div className="sx ws-controls">
            {filterFields}
            {sortSelect}
            <div className="ws-switch">
              {['grid', 'list'].map((v, i) => (
                <button
                  key={v}
                  className="iconbtn"
                  aria-label={fr?(i?'Vue en liste':'Vue en grille'):v+' view'}
                  aria-pressed={v === layout}
                  onClick={() => L(v)}
                >
                  {i ? <List size={17} /> : <LayoutGrid size={17} />}
                </button>
              ))}
            </div>
          </div>}
          {documents.state==='failed'&&<div role="alert" className="sx ws-library-error">
            {t('Could not load saved documents.','Impossible de charger les documents.')}
            <button className="sb" onClick={documents.refresh}>{t('Retry','Réessayer')}</button>
          </div>}
          {(foldersOnly||(root&&category==='all'&&tab==='All projects'&&visible.length>0)||(!phone && !root && category==='all' && tab === 'All projects' && (!query.trim()||visible.length>0) && (layout==='grid'||!!query.trim()))) && (
            <>
              <div className="sx ws-sub">
                <h2>{root?t('Subfolders','Sous-dossiers'):t('Folders','Dossiers')}</h2>
                <span className="spacer" />
                {foldersOnly&&<button className="sb" data-access="tool.folders" onClick={()=>M('New folder')}>
                  <FolderPlus size={16}/>{t('New folder','Nouveau dossier')}
                </button>}
                <small>
                  {visible.length} {t('folder','dossier')}{visible.length === 1 ? '' : 's'}
                </small>
              </div>
              <div className="ws-folders">
                {visible.map((f) => {
                  const total = library.filter((v) => f.items.includes(v.id)).length
                  const children = personalFolders.filter(child=>child.parent===f.id).length
                  return (
                    <div key={f.id} className="sx">
                      <button className="sx" onClick={() => {
                        const body=shelf.current?.closest('.ss-body')
                        parentScroll.current=body?.scrollTop??0
                        body?.scrollTo(0,0)
                        reset('All projects', f.id)
                      }}>
                        <i>
                          <FolderClosed size={25} style={{color:f.colour}} />
                        </i>
                        <span>
                          <strong>{f.name}</strong>
                          <small>
                            {total + t(' project',' projet') + (total === 1 ? '' : 's')}{children>0&&(' · '+children+t(' folder',' dossier')+(children===1?'':'s'))}
                          </small>
                        </span>
                      </button>
                      <button
                        className="iconbtn"
                        aria-label={t('Manage ','Gérer ') + f.name}
                        onClick={() => {
                          A(f.id)
                          M('Manage folder')
                        }}
                      >
                        <Ellipsis size={17} />
                      </button>
                    </div>
                  )
                })}
                {!visible.length && <small>{t('No folders yet.', 'Aucun dossier.')}</small>}
              </div>
            </>
          )}
          {!foldersOnly&&<>
          {(!phone||root)&&<div className="sx ws-sub">
            <h2>{root?t('Projects in this folder','Projets dans ce dossier'):(tab==='Starters'?t('My templates','Mes modèles'):query.trim()?t('Matching projects','Projets correspondants'):category!=='all'?categoryNames[category as LibraryCategory][fr?1:0]:
              tab==='All projects'?t('Recent projects','Projets récents'):tab==='My content'?t(tab,'Mon contenu'):
                starters?t('My templates','Mes modèles'):t(tab,'Favoris'))}</h2>
            <span className="spacer" />
            {!phone&&shelfLinks}
          </div>}
          {(chosen.length>0||phone&&selecting) && <div className="sx shelf-actions">
            <strong>{chosen.length} {t('selected','sélection(s)')}</strong>
            <button className="sb" disabled={!chosen.length} data-access="tool.folders" onClick={()=>startMove(chosen)}>{t('Move','Déplacer')}</button>
            <button className="sb" onClick={()=>{select([]);toggleSelection(false)}}>{t('Clear selection','Désélectionner')}</button>
          </div>}
          {layout==='list' && rows.length>0 && <div className="shelf-labels"><span>{t('Name','Nom')}</span><span>{t('Folder','Dossier')}</span><span>{t('Last edited','Modifié le')}</span><span>{t('Author','Auteur')}</span></div>}
          <div className={'ws-designs ws-' + layout}>
            {current.map((v) => {
              const d = docs[key(v)],
                n = d?.count || 1,
                asTemplate = starters
              return (
                <div key={v.id} data-kind={v.contentType}>
                  {(!phone||selecting||!!chosen.length)&&<input type="checkbox" className="shelf-select" aria-label={t('Select ','Sélectionner ')+v.name}
                    checked={chosen.includes(v.id)} onChange={()=>pick(v)}/>}
                  <button className="ws-open" onClick={event=>{
                    if(event.ctrlKey || event.metaKey || event.shiftKey || phone&&(selecting||!!chosen.length))pick(v,event.shiftKey)
                    else if(asTemplate)void previewTemplate(v)
                    else openDoc(v)
                  }}
                    title={asTemplate ? t('Preview template','Aperçu du modèle') : undefined}>
                    <div className="ws-thumbnail">
                      {v.document?.cover ? (
                        <img src={v.document.cover} alt="" style={{objectPosition:'center top'}} onLoad={e=>{e.currentTarget.dataset.rendered='true'}}/>
                      ) : v.document ? (
                        <div className="ws-document" aria-hidden="true">
                          {v.document.kind==='book'?<BookOpen/>:<Newspaper/>}
                          <span>{v.name}</span>
                          <em>{v.document.excerpt}</em>
                        </div>
                      ) : d ? (
                        <Preview p={d.page} format={d.format} lang={d.locale} scale={.52} browse />
                      ) : (
                        <FolderClosed />
                      )}
                      {n > 1 && <i>{n} pages</i>}
                    </div>
                    <span>
                      <strong>{v.name}</strong>
                      <small className="shelf-date">
                        {asTemplate ? t('Preview template','Aperçu du modèle') :
                          phone || layout==='grid' ? <ProjectDate now={now} kind={v.contentType} stamp={v.updated} fr={fr} zone={prefs.zone}/> :
                          (v.document?.locale ? v.document.locale.toUpperCase()+' · ':'') + (v.updated ? date(v.updated) : '')}
                      </small>
                      {layout==='list'&&<small className="shelf-type">{categoryNames[v.contentType][Number(fr)]}</small>}
                    </span>
                    {layout==='list'&&<>
                      <span className="shelf-meta">{folderLabel(personalFolders,personalFolders.find(f=>f.items.includes(v.id))?.id??'')||'—'}</span>
                      <span className="shelf-meta">{v.updated?date(v.updated):'—'}</span>
                      <span className="shelf-meta shelf-author">{v.author||<span aria-label={t('Not recorded','Non renseigné')}>—</span>}</span>
                    </>}
                  </button>
                  <button
                    className="iconbtn"
                    aria-label={t('Options for ','Options pour ') + v.name}
                    onClick={() => {
                      A(v.id)
                      M(v.name)
                    }}
                  >
                    <Ellipsis size={18} />
                  </button>
                </div>
              )
            })}
          </div>
          {!rows.length && (
            <div className="ws-empty">
              {query.trim()&&<Search size={26}/>}
              <p>
                {documents.state==='loading'
                  ? t('Loading projects…','Chargement des projets…')
                  : searchContent ? t('No matching project details.', 'Aucune information de projet correspondante.')
                  : query || category!=='all' || format !== 'All formats'
                    ? t('No matching projects.','Aucun projet correspondant.')
                    : root
                      ? t('Choose a project’s options to move it into this folder.', 'Utilisez les options d’un projet pour le déplacer dans ce dossier.')
                      : starters
                        ? t('Choose Save as template in a project’s options.', 'Sélectionnez Enregistrer comme modèle dans les options du projet.')
                      : tab === 'Favourites'
                        ? t('Choose a project’s options and select Add to favourites.', 'Dans les options du projet, sélectionnez Ajouter aux favoris.')
                        : t('Open a template or import a project.', 'Ouvrez un modèle ou importez un projet.')}
              </p>
              {searchRecovery?<ProjectTextSearch key={JSON.stringify([workspace,needle,candidates.map(key)])} query={needle}
                workspace={workspace} previewOf={previewOf} fr={fr} items={candidates}
                open={v=>starters?void previewTemplate(v):openDoc(v)} onClear={()=>reset(tab,folder)}/>:
              documents.state!=='loading' && (query || category!=='all' || format !== 'All formats' ?
                <button className="sb" onClick={()=>reset(tab,folder)}>{fr?'Effacer les filtres':'Clear filters'}</button> :
                root || tab==='Favourites' || tab==='My templates' ?
                <button data-access="action.workspace.browse_projects" className="sb" onClick={()=>reset('All projects')}>{fr?'Tous les projets':'Browse projects'}</button> :
                null)}
            </div>
          )}
          {rows.length > 0 && (
            <div className="sx ws-pages">
              <small>
                {count>1&&<>{num * pageSize + 1}–{num * pageSize + current.length} {t('of','sur')} </>}{rows.length} {rows.length===1?t('project','projet'):t('projects','projets')}
              </small>
              {tab==='Favourites'&&<small className="favourites-sidebar-note"><Bookmark size={14} aria-hidden="true"/>{t('Favourites also appear in your sidebar.','Les favoris apparaissent aussi dans la barre latérale.')}</small>}
              <span className="spacer" />
              {count>1&&<>
              <button
                className="sb"
                aria-label={t('Previous page','Page précédente')}
                disabled={!num}
                onClick={() => turn(num - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              {Array.from({ length: count }, (_, i) => i)
                .filter((i) => i === 0 || i === count - 1 || Math.abs(i - num) <= 1)
                .map((i) => (
                  <button key={i} aria-current={num === i ? 'page' : undefined} onClick={() => turn(i)}>
                    {i + 1}
                  </button>
                ))}
              <button
                className="sb"
                aria-label={t("Next page","Page suivante")}
                disabled={count <= num + 1}
                onClick={() => turn(num + 1)}
              >
                <ChevronRight size={16} />
              </button>
              </>}
            </div>
          )}
          </>}
        </>
      )}
      {phone&&<div className="mobile-project-footer">{shelfLinks}</div>}
      {searchContent && !searchRecovery && (
        <ProjectTextSearch key={JSON.stringify([workspace,needle,candidates.map(key)])} query={needle}
          workspace={workspace} previewOf={previewOf} fr={fr} items={candidates}
          open={v=>starters?void previewTemplate(v):openDoc(v)}/>
      )}
      {template&&<PersonalTemplatePreview doc={template} close={()=>inspect(undefined)} plan={account}
        open={openDraft??(async copy=>open(copy))}/>}
      {filesOpen&&<ProjectFileMenu fr={fr} close={()=>showFiles(false)} openFile={openFile} importProject={importFile}
        importDocument={writableDocument&&(documents.articles||documents.books)?()=>showImport(true):undefined}/>}
      {chooseImport&&writableDocument&&(documents.articles||documents.books)&&
        <DocumentImport fr={fr} zone={prefs.zone} articles={documents.articles} books={documents.books}
          initial={category==='book'||!documents.articles?'book':'article'}
          close={()=>showImport(false)} open={(kind,pack)=>{showImport(false);write({kind,pack})}}/>}
      {writing&&writingAllowed&&<Board fr={fr} workspace={team} zone={prefs.zone} kind={writing.kind}
        onMotion={onMotion} initial={{row:writing.row,pack:writing.pack}} close={()=>write(undefined)}/>}
      {modal&&targetProject&&!confirm&&<RecentActions key={targetProject.id} item={targetProject} workspace={workspace} save={flush} renamed={renamed}
        starred={stars.includes(target)} bookmark={bookmark} notify={notify} show={(id,kind)=>{
          if(kind && id.startsWith('document:'))write({kind,row:id.slice('document:'.length)})
          else if(targetProject.id===id)openDoc(targetProject)
          else void request<Project>('/'+encodeURIComponent(id)).then(open).catch(e=>notify(e.message))
        }}
        historyOf={historyOf} locate={dest=>reset('All projects',dest)} toggle={toggle} done={close}
        shelf={{saved:saved.includes(target),move:()=>startMove([target])}}
        remove={id=>{
          if(prefs.confirm)ask(true)
          else {trash(id);close()}
        }}
        cover={<RecentCover item={targetProject} workspace={workspace} previewOf={previewOf}/>}/>}
      {moving.length>0 && <ProjectMove workspace={workspace} previewOf={previewOf} folders={personalFolders}
        items={rows.filter(v=>moving.includes(v.id))} problem={problem}
        save={newFolder=>save([newFolder,...folders])} move={move} close={close}/>}
      {modal && (!targetProject||confirm) && (
        <Dialog title={targetProject ? modal : edit ? confirm ? t('Remove folder','Supprimer le dossier') : t('Edit folder','Modifier le dossier') : t('New folder','Nouveau dossier')} close={close} width={490}>
          {problem && <p role="alert">{problem}</p>}
          {confirm && (edit || can('projects.delete')) ? (
            <div className="ws-modal">
              {edit&&<strong className="sx folder-location"><FolderClosed size={21} style={{color:edit.colour}}/>{edit.name}</strong>}
              <p>
                {edit
                  ? t('Remove this folder? No projects will be deleted.', 'Supprimer ce dossier ? Aucun projet ne sera supprimé.')
                  : fr ? 'Placer cette création dans la corbeille ? Vous pourrez la restaurer. Les publications planifiées restent inchangées.'
                    : 'Move this project to Trash? You can restore it later. Scheduled posts are unchanged.'}
              </p>
              {edit&&<>
                <p>{t('Direct projects','Projets directs')}: {library.filter(v=>edit.items.includes(v.id)).length} · {t('Destination: My projects','Destination : Mes projets')}</p>
                <p>{t('Direct subfolders','Sous-dossiers directs')}: {folders.filter(f=>f.parent===edit.id).length} · {t('Destination:','Destination :')} {folderLabel(folders,edit.parent??'')||t('My projects','Mes projets')}</p>
                {folders.some(f=>f.parent===edit.id)&&<p>{t('Subfolders and their projects are retained in the parent location.','Les sous-dossiers et leurs projets sont conservés dans le dossier parent.')}</p>}
              </>}
              <footer className="sx">
              <button className="sb" onClick={() => ask(false)}>{t('Cancel','Annuler')}</button>
              <button
                className={edit?'sb dark folder-danger':'sb dark'}
                onClick={() => {
                  if (edit) {
                    if(!enabled('tool.folders')||!save(removeFolder(folders,edit.id)))return
                    if(root?.id===edit.id)reset(phone&&!edit.parent?'Folders':'All projects',edit.parent??'')
                  }
                  else trash(target)
                  close()
                }}
              >
                {edit ? t('Confirm removal','Confirmer la suppression') : fr ? 'Confirmer le déplacement' : 'Confirm move'}
              </button>
              </footer>
            </div>
          ) : (
            <FolderEditor fr={fr} folders={folders} edit={edit} parent={root?.id} save={saveFolder} close={close} remove={()=>ask(true)}/>
          )}
        </Dialog>
      )}
    </div>
  )
}
