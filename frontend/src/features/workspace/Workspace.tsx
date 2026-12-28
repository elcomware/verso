import { Board } from '../articles/Articles'
import { categoryNames, useDocuments, type LibraryItem, type LibraryCategory } from './projectLibrary'
import type { ArticleKind } from '../articles/articlePlan'
import { profileKeys } from '../../adapters/profileKeys.ts'
import { workspaceLabel } from './workspaceLabels'
import { WorkspaceHelp } from './WorkspaceHelp'
import { accountText } from '../accounts/accountMessages'
import { features } from '../../app/release'
import { WritingGallery } from '../articles/WritingGallery'
import { creationModes, ModeLinks, GalleryBar } from '../creation/CreationModes'
import { blankContent, blankFormats, type BlankFormat } from '../creation/blankContent'
import type { Procedure } from '../catalog/guidedProjects'
import { DisplayMode } from './DisplayMode'
import { PreferenceSync } from '../teams/PreferenceSync'
import { GoogleAccount } from '../google/GoogleAccount'
import { ConnectedAccounts } from '../planner/ConnectedAccounts'
import { OrganisationSwitcher } from '../teams/OrganisationSwitcher'
import type { Status } from '../plans/Billing'
import { SharedReviews } from '../teams/SharedReviews'
import {usePolicy} from '../../app/Policy'
import '../creation/creation.css'
import { FilmStarters } from '../video/FilmStarters'
import { PlanList } from '../plans/PlanList'
import { type Plan } from '../plans/plans'
import { lazy, Suspense, useState, useEffect, useRef, type ReactNode } from 'react'
import {
  BookOpen, Newspaper,
  FilePenLine,
  ListTree,
  Copy,
  ChevronDown,
  ChevronsUpDown,
  Building2,
  ChevronLeft,
  CreditCard,
  FolderPlus,
  Globe,
  LayoutGrid,
  List,
  Monitor,
  Pencil,
  Smartphone,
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
  ChevronsLeft, ChevronsRight,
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
  type Platform,
  type Format,
  type Locale,
  formats,
  id,
} from '../projects/model'
import type { KitData } from '../brand/Kits'
import { request, type PreviewLookup } from '../projects/project'
import { photo, releaseEditorImages } from '../rendering/render'
import { native, desktop, browserDrafts } from '../../adapters/platform'
import { Art, gallery } from '../catalog/Art'
import { Mark, Dialog } from '../../ui/UI'
import { Preview } from '../rendering/Preview'
import { Agenda } from '../planner/Agenda'
import { useSaved } from '../creation/savedTemplates'
import { GalleryContext, SourceSwitch } from '../creation/GalleryControls'
import { Home, Templates } from './Home'
import { copyDoc } from '../catalog/personalTemplate'
import { Guided, InfoGallery } from '../creation/Guided'
import { BrandView } from '../brand/BrandView'
import { Watermarks } from '../export/Watermarks'
import { WorkspaceTrash, useTrash } from './WorkspaceTrash'
import { useWorkspaceLook, WorkspaceAppearance } from './WorkspaceAppearance'
import { Create } from '../creation/Create'
import FindTool from '../editor/FindTool'
import { Media } from '../media/Media'
import type { View, Nav, EditorProps } from '../../app/types'
import './workspace.css'
import './homeResponsive.css'
import '../publishing/releaseDesk.css'
const GeneratedOptions=features.packs ? lazy(()=>import('../composition/Ideas')) : null
const DiagnosticSettings=lazy(()=>import('../diagnostics/DiagnosticSettings'))
const WritingSettings=lazy(()=>import('../spelling/WritingSettings'))
const ContentWizard=lazy(()=>import('../wizard/Wizard'))
export type WorkProps = {
  openDraft?: (p:Project)=>Promise<void>
  write: (p: Project) => void
  newVideo: (p: Project) => void
  view: View
  go: Nav
  p: Project
  kits: KitData
  workspace: string
  previewOf?: PreviewLookup
  open: (p: Project) => void
  start: (id: string, f?: Format, l?: Locale, platform?: Platform) => void
  windows: ReactNode
  currentPlan: Plan
  previewPlan?: (name: Plan) => void
  account: () => void
  schedule: () => void
  notify: (s: string) => void
  openTool: EditorProps['openTool']
  media: (cb?: (url: string) => void) => void
  importFile: (file: File) => void
  accountStatus: Status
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
    } catch {}
  }
  return [value, write] as const
}
export function Workspace(x: WorkProps) {
  const rights=usePolicy()
  const { kits, go, workspace, open, windows, notify, start, currentPlan } = x
  const plans = features.plans && !x.accountStatus.googleOnly
  const canPlan = features.planner && rights.can('jobs.read')
  const canSwitch = features.teams && !!(x.accountStatus.signedIn || x.accountStatus.localWorkspaces)
  const canCreate = canSwitch && (x.accountStatus.localWorkspaces || x.accountStatus.workspace?.role === 'owner')
  const previewLabel = rights.fr ? 'Aperçu' : 'Preview'
  const planLabel = x.previewPlan ? currentPlan + ' · ' + previewLabel : currentPlan
  const visible = (key: string) =>
    (!['articles','books'].includes(key) || (!browserDrafts && features.articles && rights.enabled(key) && rights.can('projects.read'))) &&
    (key !== 'planner' || canPlan) && (key !== 'packs' || rights.enabled('packs')) && (key !== 'videos' || rights.enabled('video'))
  const view = visible(x.view) ? x.view : 'home'
  const look = useWorkspaceLook(workspace)
  const org = x.accountStatus.localOrganisation ?? x.accountStatus.workspace?.organisation
  const [choosing, choose] = useState<'' | 'list' | 'create'>('')
  const manage = () => { D(false); choose('list') }
  const [wizard, showWizard]=useState(false)
  const [builder, build] = useState<{mode:'quick'|'info';kind?:Procedure}>()
  const [overlay, setOverlay] = useState(overlaySidebar.matches)
  const portable = overlay && !desktop
  const menuButton = useRef<HTMLButtonElement>(null)
  const closeMenu = useRef<HTMLButtonElement>(null)
  const [drawer, D] = useState(false),
    [collapsed, C] = useState(false),
    [dialog, S] = useState(''),
    [settingsTab, settings] = useState({ name: 'Workspace', key: 0 }),
    [starter, setStarter] = useState<{ id: number } | null>(null),
    [list, L] = useState<Summary[]>([])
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
  const identity = x.accountStatus.localOrganisation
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
    samples: true,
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
  const teamName = org?.name || team.trim() || (rights.fr?'Mon espace':'My workspace'),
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
  const projects = list.filter((e) => !trash.includes(e.id))
  const documents=useDocuments(workspace,view==='projects'||dialog==='Search Verso',stars)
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
    if (view !== 'diagrams') setStarter(null)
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
  const galleryOpen = section === 'create' || section === 'posters' || (section==='quick' && !composing)
  const [sourceMode,setSourceMode] = useState('')
  const [brief,describe] = useState('')
  const generatorKind = section==='info'?'infographic':section==='diagrams'?'diagram':
    section==='videos'?'video':section==='books'?'book':section==='articles'?'article':undefined
  const showSources = generatorKind && !composing && GeneratedOptions && rights.enabled('packs')
    && rights.enabled('tool.templates') && rights.enabled('tool.graphics')
  const generating = !!showSources && sourceMode===section
  const switchSource = (source:string) => {
    setSourceMode(source==='ideas'?section:'')
    describe('')
  }
  const startBuilder = (mode:'quick'|'info',kind?:Procedure) => {
    build({mode,kind})
    if (view!==mode) go(mode)
    document.querySelector('.ss-body')?.scrollTo(0,0)
  }
  const activeView = creating ? 'create' : view
  const navLabel = (label:string) => workspaceLabel(label,rights.fr)
  const title = navLabel(navs.find(([v]) => v === activeView)?.[1] || '')
  const visit = (v: View, tab = 'Workspace') => {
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
  function startBlank(kind: BlankFormat) {
    const locale = org?.locale ?? (rights.fr ? 'fr' : 'en')
    x.write(blankContent(kind, locale, rights.pages, kits.data.brand ?? undefined))
  }
  const newBlank = () => startBlank('diagrams')
  function openGenerated(doc: Project) {
    open(org ? { ...doc, locale: org.locale } : doc)
  }
  function launchDiagram(n: number) {
    if (n === 0) return newBlank()
    setStarter({ id: n })
    visit('diagrams')
  }
  function show(id: string) {
    if(id.startsWith('document:')){
      const doc=documents.items.find(item=>item.id===id)?.document
      if(doc){
        D(false)
        readDocument({id:doc.id,kind:doc.kind})
      }
      return
    }
    if (gallery.some((g) => g[0] === id)) start(id)
    else
      request<Project>('/' + id)
        .then(open)
        .catch((e) => notify(e.message))
  }
  const navItem = ([v, n, I]: (typeof navs)[number]) => visible(v) && (
    <button
      key={v}
      aria-current={v === activeView ? 'page' : undefined}
      className={'snav ' + (v === activeView ? 'on' : '')}
      onClick={() => visit(v)}
    >
      <I size={18} />
      {navLabel(n)}
    </button>
  )

  const favouriteProjects = [...projects,...documents.items].filter((v) => stars.includes(v.id))
  const sidebar = (
    <aside className="ss-side" aria-label={rights.fr?"Navigation de l’espace":"Workspace navigation"} id="studio-navigation">
      <button className="slogo" title={navLabel("Home")} onClick={() => visit('home')}>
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
          title={canSwitch ? (rights.fr ? 'Organisations et clients' : 'Organisations and clients') : 'Workspace settings'}
          aria-label={canSwitch ? (rights.fr ? 'Changer d’espace' : 'Switch workspace') : 'Workspace settings · ' + teamName}
          onClick={canSwitch ? manage : () => visit('settings')}
        >
          <b>{look.logo ? <img className="ws-mark" src={look.logo} alt="" /> : (look.wordmark || teamName)[0].toUpperCase()}</b>
          <span>
            <strong>{look.wordmark || teamName}</strong>
            <small>{look.wordmark ? teamName : canSwitch
              ? (rights.fr ? 'Changer d’espace' : 'Switch workspace') : 'Workspace'}</small>
          </span>
          {canSwitch ? <ChevronsUpDown size={16} /> : <Settings2 size={16} />}
        </button>
        {navs.slice(0, 3).map(navItem)}
        {navs.slice(3, 4).map(navItem)}
        <div className="slabel">{navLabel("Resources")}</div>
        {navs.slice(4, 7).map(navItem)}
        {canPlan && <button className="snav" onClick={() => {D(false); S('connections')}}>
          <Link2 size={18} />{rights.fr ? 'Comptes associés' : 'Connected accounts'}
        </button>}
        {!!favouriteProjects.length && (
          <>
            <div className="slabel">{navLabel("Favourites")}</div>
            {favouriteProjects.map((entry) => (
              <button key={entry.id} className="snav" onClick={() => show(entry.id)}>
                <Bookmark size={15} />
                <span>{entry.name}</span>
              </button>
            ))}
          </>
        )}
        <span className="spacer" />
        <div className="studio-utilities">{navs.slice(7).map(navItem)}</div>
      </div>
      <button
        className="sprofile"
        aria-label={plans ? 'Profile and plan' : rights.fr ? 'Profil' : 'Profile'}
        onClick={() => visit('settings', 'Account')}
      >
        <b>{picture}</b>
        <span>
          <strong>{profile}</strong>
          <small>{plans ? planLabel : rights.fr ? 'Compte' : 'Account'}</small>
        </span>
        <ChevronRight size={16} />
      </button>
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
        {(overlay ? drawer : !collapsed) ? <ChevronsLeft size={17} /> : <ChevronsRight size={17} />}
      </button>
      {portable ? (
        <Mark size={24} />
      ) : (
        <>
          <i />
          <button onClick={canSwitch ? manage : () => visit('home')} className="ws-crumb"
            title={canSwitch ? (rights.fr ? 'Changer d’espace' : 'Switch workspace') : teamName}>
            {teamName}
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
      {x.accountStatus.googleOnly && (
        <button className="show-plans" type="button" onClick={x.account} aria-label={rights.fr ? 'Ouvrir le compte' : 'Open account'}>
          {rights.fr ? 'Compte' : 'Account'}
        </button>
      )}
      {plans && <button className="show-plans" type="button" onClick={x.account}
        title={planLabel} aria-describedby="active-plan" aria-label={rights.fr ? 'Voir les offres' : 'View plans'}>
        {!portable && <Layers2 aria-hidden size={15} />}
        <span id="active-plan">{currentPlan}{x.previewPlan && <small>{previewLabel}</small>}</span>
      </button>}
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
    importFile: () => file.current?.click(),
  }
  const scheduleView = (home: boolean) => canPlan && (
    <Agenda articleRows={documents.read} lang={x.p.locale} home={home} showSamples={prefs.samples}
      allowAutomatic={rights.can('jobs.publish') && rights.enabled('publish.automatic','Ultimate') && rights.enabled('publish.schedule')}
      schedule={x.schedule} open={show} projects={projects} workspace={teamName} />
  )
  const designHeader = (blank?:{label:string;open:()=>void}) => (
    <header className="new-head">
      <div className="new-title">
        <h1>{rights.fr?'Nouveau contenu':'New content'}</h1>
        <div className="sv-create-actions">
          {rights.enabled('agent') && <button type="button" className="sb cw-entry" title={rights.fr?'Assistant de contenu':'Content wizard'}
            aria-label={rights.fr?'Assistant de contenu':'Content wizard'} onClick={()=>showWizard(true)}>
            <ListTree/><span>{rights.fr?'Assistant de contenu':'Content wizard'}</span>
          </button>}
          {blank && <button type="button" className="sb dark" onClick={blank.open}
            title={rights.fr?'Commencer avec une page vierge en mode Écrire':'Start with a blank page in Write'}>
            <FilePenLine/>{blank.label}
          </button>}
        </div>
      </div>
      <ModeLinks modes={modes} go={visit} section={section} fr={rights.fr}/>
    </header>
  )
  const blankKind = section === 'posters' || section === 'quick' || section === 'info' || section === 'diagrams' || section === 'videos'
    ? section : 'create'
  const blankVisual = {
    label: blankFormats[blankKind][rights.fr ? 1 : 0],
    open: () => startBlank(blankKind),
  }
  return (
    <div style={look.style} data-custom-look={look.custom || undefined} className={'ss s-shell ' + (drawer ? 's-drawer ' : '') + (portable ? 'ws-compact' : collapsed ? 's-collapse' : '')}>
      {drawer && <button className="s-backdrop" aria-label="Close sidebar" onClick={() => D(false)} />}
      {sidebar}
      {wizard&&rights.enabled('agent')&&<Suspense fallback={<Dialog title={rights.fr?'Ouverture…':'Opening…'} close={()=>showWizard(false)}><progress/></Dialog>}>
        <ContentWizard key={workspace} x={x} team={teamName} zone={org?.zone||prefs.zone} close={()=>showWizard(false)}/>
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
            accept=".json,.ewstudio,.jpg,.jpeg,.png,.webp"
            onChange={(e) => {
              if (e.target.files?.[0]) x.importFile(e.target.files[0])
              e.target.value = ''
            }}
          />
          {view === 'home' && <Home {...common}>{scheduleView(true)}</Home>}
          <GalleryContext.Provider value={{workspace,section,notify,ideas:!!showSources,switchSource}}>
          {creating && !writingMode && designHeader(blankVisual)}
          {writingMode && <WritingGallery key={workspace+section} workspace={teamName} fr={rights.fr}
            hideGallery={generating} header={designHeader} onMotion={rights.enabled('video')?x.newVideo:undefined}
            zone={org?.zone || prefs.zone} kind={section==='books'?'book':'article'} defaultLocale={org?.locale}/>}
          {generating&&GeneratedOptions&&<section className="sh-templates">
            <GalleryBar title={rights.fr?'Idées de création':'Design ideas'} search={{
              term:brief,set:describe,label:rights.fr?'Secteur ou style':'Industry or style'}}/>
            <div className="sh-results">
            <div className="sh-find" data-compact="true">
              <SourceSwitch value="ideas" ideas change={switchSource}/>
            </div>
            <Suspense fallback={<span role="status">{rights.fr?'Chargement…':'Loading…'}</span>}>
              <GeneratedOptions key={section} fixed={generatorKind} query={brief} reset={()=>describe('')}
                locale={org?.locale??(rights.fr?'fr':'en')} plan={x.account} open={section==='videos'?x.newVideo:x.open}/>
            </Suspense>
            </div>
          </section>}
          {galleryOpen && (rights.enabled('tool.templates')?
            <Templates key={section} {...common} posterOnly={view==='posters'} carouselOnly={view==='quick'}
              builder={view==='quick'?()=>startBuilder('quick'):undefined}/>:
            view==='quick'?<button className="sb" onClick={()=>startBuilder('quick')}>Build from text</button>:
            <p>{plans ? 'Template gallery · ' + rights.unlock('tool.templates') : 'Template gallery unavailable'}</p>)}
          {!generating && view==='info' && !composing && <InfoGallery open={openGenerated} plan={plans ? x.account : () => visit('settings','Account')} choose={kind=>startBuilder('info',kind)} />}
          {!generating && view === 'videos' && <FilmStarters open={x.newVideo} openDraft={x.openDraft} defaultLocale={org?.locale} />}
          {!generating && view === 'diagrams' && <Create newBlank={newBlank} go={go} open={openGenerated} starter={starter} />}
          </GalleryContext.Provider>
          {view === 'planner' && scheduleView(false)}
          {view === 'brand' && <BrandView {...x} openTool={() => x.openTool('Brand')} />}
          {view === 'media' && <Media {...x} />}
          {(composing || view==='packs') && (
            <Guided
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
            />
          )}
          {view === 'projects' && (
            <Projects key={workspace} documents={documents} onMotion={rights.enabled('video')?x.newVideo:undefined}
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
            <WorkspaceTrash items={list.filter(v => trash.includes(v.id))} available={trashAvailable}
              restore={id => moveToTrash(id, true)} projects={() => visit('projects')}
              language={prefs.language} zone={prefs.zone} />
          )}
          {view === 'settings' && (
            <Settings
              connections={() => S('connections')}
              manage={manage}
              key={settingsTab.key}
              initialTab={settingsTab.name}
              x={x}
              prefs={prefs}
              onPrefs={P}
              username={username}
              team={team}
              picture={picture}
              avatar={avatar}
              saveProfile={(name, pic) => {
                U(name)
                A(pic)
              }}
              saveTeam={W}
              look={look}
            />
          )}
          {view === 'help' && <WorkspaceHelp go={visit} schedule={canPlan} modes={modes}
            build={()=>startBuilder('quick')} images={()=>online()} fr={rights.fr}/>}
        </div>
      </div>
      {portable && (
        <nav className="ws-dock" aria-label="Workspace shortcuts" inert={drawer}>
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
              <Icon aria-hidden="true" />
              {navLabel(label)}
            </button>
          ))}
        </nav>
      )}
      {reading&&readingAllowed&&<Board fr={rights.fr} workspace={teamName} zone={org?.zone||prefs.zone}
        kind={reading.kind} onMotion={rights.enabled('video')?x.newVideo:undefined}
        initial={{row:reading.id}} close={()=>readDocument(undefined)}/>}
      {canPlan && dialog === 'connections' && <ConnectedAccounts close={() => S('')} workspace={teamName} fr={rights.fr} />}
      {dialog && dialog !== 'connections' && (
        <FindTool
          close={() => S('')}
          go={visit}
          wizard={() => showWizard(true)}
          write={() => startBlank('create')}
          build={() => startBuilder('quick')}
          account={() => visit('settings', 'Account')}
          image={online}
          loadFile={() => file.current?.click()}
          diagram={launchDiagram}
          show={show}
          projects={[...projects,...documents.items]}
          stars={stars}
          toggle={toggle}
        />
      )}
    </div>
  )
}

type Preferences = {
  layout: string
  sort: string
  zone: string
  language: string
  samples: boolean
  confirm: boolean
}
type Folder = { id: string; name: string; items: string[] }
const samples = [
  ['coast', 'Coastal Forms', 'Maison Ora'],
  ['sound', 'Sound in focus', 'Aural Studio'],
  ['field', 'Field Notes', 'Field Notes'],
  ['neroli', 'Botanical care', 'Maison Ora'],
  ['forma', 'The sling chair', 'Atelier Forma'],
]
const initialFolders = ['Maison Ora', 'Atelier Forma', 'Field Notes', 'Aural Studio'].map((name, i) => ({
  name,
  id: 'example' + i,
  items: samples.filter((s) => s[2] === name).map((s) => s[0]),
}))
const sorts = ['Last edited', 'Oldest first', 'Name A–Z', 'Name Z–A']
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
  documents, onMotion, accountStatus,
  previewOf,
  projects,
  workspace,
  go,
  open,
  start,
  importFile,
  stars,
  toggle,
  prefs,
  team,
  settings,
  trash,
  notify,
}: Pick<WorkProps, 'workspace' | 'previewOf' | 'go' | 'open' | 'start' | 'notify' | 'accountStatus'> & {
  projects: Summary[]
  documents: ReturnType<typeof useDocuments>
  importFile: () => void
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
  const [writing,write]=useState<{kind:ArticleKind;row?:string}>()
  const [chooseImport,showImport]=useState(false)
  const [requested,filter]=useState('all')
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
    if(!writableDocument||!documents.articles||!documents.books)showImport(false)
  },[requested,category,writingAllowed,writableDocument,documents.articles,documents.books])
  const library:LibraryItem[]=[
    ...projects.map(p=>({...p,contentType:p.contentType??'poster' as const})),
    ...documents.items,
  ]
  const { saved, toggle: bookmark } = useSaved(workspace, notify)
  const [folders, save] = useStored<Folder[]>(workspace + '.folders', initialFolders)
  const [tab, T] = useState('All projects'),
    [folder, F] = useState(''),
    [query, Q] = useState(''),
    [layout, L] = useState(prefs.layout),
    [sort, S] = useState(prefs.sort),
    [format, B] = useState('All formats'),
    [page, P] = useState(0)
  const [confirm, ask] = useState(false)
  const [modal, M] = useState(''),
    [name, N] = useState(''),
    [target, A] = useState('')
  type Thumbnail = Pick<Project, 'format' | 'locale'> & { page: Project['pages'][number]; count: number }
  const [docs, D] = useState<Record<string, Thumbnail>>({})
  const root = folders.find((f) => f.id === folder),
    edit = folders.find((f) => f.id === target)
  const demo = tab === 'All projects' && prefs.samples
  const match = (name: string) => name.toLowerCase().includes(query.trim().toLowerCase())
  const visible = folders.filter(f=>match(f.name)&&
    (demo||!f.id.startsWith('example')||library.some(p=>f.items.includes(p.id))))
  const key = (p: LibraryItem) => p.id + '-' + p.revision
  const rows = library.filter(v=>match(v.name) &&
    (!root || root.items.includes(v.id)) &&
    (tab!=='Favourites'||stars.includes(v.id)) &&
    (category==='all'||v.contentType===category) &&
    (format==='All formats'||(format==='custom'?v.format?.startsWith('custom-'):v.format===format)))
  if (demo && (format==='All formats'||format==='portrait')) {
    for(const [id,name] of samples) {
      const contentType=(gallery.find(g=>g[0]===id)?.[3]??1)>1?'carousel':'poster'
      if(match(name)&&(!root||root.items.includes(id))&&(category==='all'||category===contentType))
        rows.push({id,name,revision:0,updated:'',contentType,format:'portrait'})
    }
  }
  rows.sort((a,b)=>{
    if(sort===sorts[2]||sort===sorts[3])return a.name.localeCompare(b.name,fr?'fr':'en')*(sort===sorts[2]?1:-1)
    if(!a.updated||!b.updated)return Number(!!b.updated)-Number(!!a.updated)
    return (Date.parse(b.updated)-Date.parse(a.updated))*(sort===sorts[1]?-1:1)
  })
  const count = Math.ceil(rows.length / 5),
    num = Math.min(Math.max(0, count - 1), page)
  const current = rows.slice(num * 5, num * 5 + 5)
  const targetProject = rows.find((v) => v.id === target)
  const reset = (tab: string, folder = '') => {
    T(tab)
    F(folder)
    P(0)
    Q('')
    B('All formats')
    filter('all')
  }
  const close = () => {
    M('')
    A('')
    N('')
    ask(false)
  }
  const openDoc = (v: LibraryItem, duplicate = false) => {
    if(v.document){
      close()
      write({kind:v.document.kind,row:v.document.id})
      return
    }
    if (!v.updated) start(v.id)
    else
      request<Project>('/' + encodeURIComponent(v.id))
        .then(doc => open(duplicate ? copyDoc(doc) : doc))
        .catch((e) => notify(e.message))
  }
  // Category and dimensions come from the summary. Only the current page
  // needs thumbnails. Never download all projects to apply a list filter.
  const thumbnails=current.filter(v=>v.updated&&!v.document&&tab!=='Shared with me')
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
  function saveFolder() {
    if (!name.trim()) return
    if (edit) save(folders.map((f) => (f === edit ? { ...f, name: name.trim() } : f)))
    else {
      save([{ name: name.trim(), id: id(), items: [] }, ...folders])
      reset('All projects')
    }
    close()
  }
  const move = (dest: string) => {
    save(
      folders.map((f) => ({
        ...f,
        items: [...f.items.filter((i) => i !== target), ...(dest === f.id ? [target] : [])],
      })),
    )
    close()
    notify(dest ? 'Moved to ' + folders.find((f) => f.id === dest)?.name : 'Removed from folder')
  }
  const date = (v: string) =>
    new Date(v).toLocaleString(prefs.language, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: prefs.zone,
    })
  return (
    <div className="ws-project">
      <div className="sx">
        <h1>{fr ? 'Mes projets' : 'My projects'}</h1>
        <span className="spacer" />
        <button className="sb" title={t('Open a Verso backup or project JSON file','Ouvrir une sauvegarde ou un fichier de projet JSON')} onClick={importFile}>
          <Upload size={17} />{t('Import project','Importer un projet')}
        </button>
        {(documents.articles||documents.books)&&(can('articles.write')||can('jobs.write'))&&
          <button className="sb ws-document-import" onClick={()=>{
            if(!documentKind && documents.articles && documents.books)showImport(true)
            else write({kind:category==='book'||!documents.articles?'book':'article'})
          }}>
            <FilePenLine size={16}/>{t('Import document','Importer un document')}
          </button>}
        <button className="sb" onClick={() => M('New folder')}>
          <FolderPlus size={17} />
          {t('New folder','Nouveau dossier')}
        </button>
        <button className="sb dark" onClick={() => go('create')}>
          <Plus size={17} />
          {fr?'Nouveau contenu':'New content'}
        </button>
      </div>
      <Tabs
        tabs={['All projects', 'My content', ...(features.teams ? ['Shared with me'] : []), 'Favourites']}
        value={tab}
        labels={fr?{'All projects':'Tous les projets','My content':'Mon contenu','Shared with me':'Partagés avec moi',Favourites:'Favoris'}:undefined}
        select={(t) => reset(t)}
      />
      {features.teams && tab === 'Shared with me' && can('reviews.read') && accountStatus.signedIn && accountStatus.projectSync && accountStatus.email &&
        <SharedReviews email={accountStatus.email} fr={fr}/>}
      {tab === 'Shared with me' ? (
        <div className="ws-empty">
          <h2>{t('Open a shared project','Ouvrir un projet partagé')}</h2>
          <p>{t('Use Import project to open a Verso backup (.ewstudio) or a JSON file as a new copy.',
            'Utilisez Importer un projet pour ouvrir une copie d’une sauvegarde Verso (.ewstudio) ou d’un fichier JSON.')}</p>
        </div>
      ) : (
        <>
          <div className="sx ws-controls">
            <label className="sx sfield">
              <Search size={17} />
              <input
                type="search"
                aria-label={t('Search folders and projects','Rechercher des dossiers et projets')}
                placeholder={t('Search folders and projects','Rechercher des dossiers et projets')}
                value={query}
                onChange={(e) => {
                  Q(e.target.value)
                  P(0)
                }}
              />
            </label>
            <select data-filter="category" aria-label={t('Filter by category','Filtrer par catégorie')}
              value={category} onChange={e=>{
                const kind=e.target.value
                filter(kind)
                if(kind==='book'||kind==='article')B('All formats')
                P(0)
              }}>
              <option value="all">{t('All categories','Toutes les catégories')}</option>
              {categories.map(kind=><option key={kind} value={kind}>{categoryNames[kind][fr?1:0]}</option>)}
            </select>
            {!documentKind&&<select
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
            <div className="ws-switch">
              {['grid', 'list'].map((v, i) => (
                <button
                  key={v}
                  className="iconbtn"
                  aria-label={v + ' view'}
                  aria-pressed={v === layout}
                  onClick={() => L(v)}
                >
                  {i ? <List size={17} /> : <LayoutGrid size={17} />}
                </button>
              ))}
            </div>
          </div>
          {documents.state==='failed'&&<div role="alert" className="sx ws-library-error">
            {t('Could not load saved documents.','Impossible de charger les documents.')}
            <button className="sb" onClick={documents.refresh}>{t('Retry','Réessayer')}</button>
          </div>}
          {!root && category==='all' && tab === 'All projects' && (
            <>
              <div className="sx ws-sub">
                <h2>Folders</h2>
                <span className="spacer" />
                <small>
                  {visible.length} folder{visible.length === 1 ? '' : 's'}
                </small>
              </div>
              <div className="ws-folders">
                {visible.map((f) => {
                  const total = library.filter((v) => f.items.includes(v.id)).length,
                    examples = demo ? samples.filter((s) => f.items.includes(s[0])).length : 0
                  return (
                    <div key={f.id} className="sx">
                      <button className="sx" onClick={() => reset('All projects', f.id)}>
                        <i>
                          <FolderClosed size={25} />
                        </i>
                        <span>
                          <strong>{f.name}</strong>
                          <small>
                            {total || !examples
                              ? total + ' project' + (total === 1 ? '' : 's')
                              : examples + ' example' + (examples === 1 ? '' : 's')}
                          </small>
                        </span>
                      </button>
                      <button
                        className="iconbtn"
                        aria-label={'Manage ' + f.name}
                        onClick={() => {
                          A(f.id)
                          N(f.name)
                          M('Manage folder')
                        }}
                      >
                        <Ellipsis size={17} />
                      </button>
                    </div>
                  )
                })}
                {!visible.length && <small>No folders yet.</small>}
              </div>
            </>
          )}
          <div className="sx ws-sub">
            {root && (
              <button aria-label="Back to folders" className="iconbtn" onClick={() => reset(tab)}>
                <ChevronLeft />
              </button>
            )}
            <h2>{root?.name || (category!=='all'?categoryNames[category as LibraryCategory][fr?1:0]:
              tab==='All projects'?t('Recent projects','Projets récents'):tab==='My content'?t(tab,'Mon contenu'):t(tab,'Favoris'))}</h2>
            <span className="spacer" />
            <button type="button" className="sx ws-view-trash" onClick={() => go('trash')}
              aria-label={fr ? 'Voir la corbeille' : 'View Trash'}>
              <Trash2 size={16} />{fr ? 'Corbeille' : 'Trash'}
            </button>
            <button className="sx" onClick={settings}>
              <small>{team}</small>
              <ChevronDown size={14} />
            </button>
          </div>
          <div className={'ws-designs ws-' + layout}>
            {current.map((v) => {
              const d = docs[key(v)],
                n = d?.count || gallery.find((g) => g[0] === v.id)?.[3] || 1
              return (
                <div key={v.id} data-kind={v.contentType}>
                  <button className="ws-open" onClick={() => openDoc(v)}>
                    <div className="ws-thumbnail">
                      {v.document ? (
                        <div className="ws-document" aria-hidden="true">
                          {v.document.kind==='book'?<BookOpen/>:<Newspaper/>}
                          <span>{v.name}</span>
                          <em>{v.document.excerpt}</em>
                        </div>
                      ) : !v.updated ? (
                        <Art id={v.id} />
                      ) : d ? (
                        <Preview p={d.page} format={d.format} lang={d.locale} />
                      ) : (
                        <FolderClosed />
                      )}
                      {n > 1 && <i>{n} pages</i>}
                    </div>
                    <span>
                      <strong>{v.name}</strong>
                      <small>
                        {!v.updated ? t('Example','Exemple')+' · '+(n>1?t('Carousel','Carrousel'):t('Post','Publication')) :
                          (v.document?.locale ? v.document.locale.toUpperCase()+' · ':'')+date(v.updated)}
                      </small>
                    </span>
                  </button>
                  <button
                    className="iconbtn"
                    aria-label={'Options for ' + v.name}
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
              <p>
                {documents.state==='loading'
                  ? t('Loading projects…','Chargement des projets…')
                  : query || category!=='all' || format !== 'All formats'
                    ? t('No matching projects.','Aucun projet correspondant.')
                    : root
                      ? t('Choose a project’s options to move it into this folder.', 'Utilisez les options d’un projet pour le déplacer dans ce dossier.')
                      : tab === 'Favourites'
                        ? t('Choose a project’s options and select Add to favourites.', 'Dans les options du projet, sélectionnez Ajouter aux favoris.')
                        : t('Open a template or import a project.', 'Ouvrez un modèle ou importez un projet.')}
              </p>
              {documents.state!=='loading' && (query || category!=='all' || format !== 'All formats' ?
                <button className="sb" onClick={()=>reset(tab,folder)}>{fr?'Effacer les filtres':'Clear filters'}</button> :
                root || tab==='Favourites' ?
                <button className="sb" onClick={()=>reset('All projects')}>{fr?'Tous les projets':'Browse projects'}</button> :
                null)}
            </div>
          )}
          {rows.length > 0 && (
            <div className="sx ws-pages">
              <small>
                {num * 5 + 1}–{num * 5 + current.length} of {rows.length} projects
              </small>
              <span className="spacer" />
              <button
                className="sb"
                aria-label="Previous page"
                disabled={!num}
                onClick={() => P(num - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              {Array.from({ length: count }, (_, i) => i)
                .filter((i) => i === 0 || i === count - 1 || Math.abs(i - num) <= 1)
                .map((i) => (
                  <button key={i} aria-current={num === i ? 'page' : undefined} onClick={() => P(i)}>
                    {i + 1}
                  </button>
                ))}
              <button
                className="sb"
                aria-label="Next page"
                disabled={count <= num + 1}
                onClick={() => P(num + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </>
      )}
      {chooseImport&&writableDocument&&documents.articles&&documents.books&&<Dialog title={t('Import document','Importer un document')}
        closeLabel={t('Close','Fermer')} close={()=>showImport(false)} width={440}>
        <div className="ws-modal">
          <p>{t('What kind of draft did you export from Verso?', 'Quel type de brouillon avez-vous exporté depuis Verso ?')}</p>
          {(['article','book'] as const).map(kind=>(kind==='article'?documents.articles:documents.books)&&
            <button key={kind} className="sb" onClick={()=>{showImport(false);write({kind})}}>
              {kind==='article'?<Newspaper size={18}/>:<BookOpen size={18}/>}
              {kind==='article'?t('Import article','Importer un article'):t('Import book','Importer un livre')}
            </button>)}
        </div>
      </Dialog>}
      {writing&&writingAllowed&&<Board fr={fr} workspace={team} zone={prefs.zone} kind={writing.kind}
        onMotion={onMotion} initial={{row:writing.row}} close={()=>write(undefined)}/>}
      {modal && (
        <Dialog title={modal} close={close}>
          {confirm && (edit || can('projects.delete')) ? (
            <div className="ws-modal">
              <p>
                {edit
                  ? 'Remove this folder? All projects will be kept.'
                  : fr ? 'Placer cette création dans la corbeille ? Vous pourrez la restaurer. Les publications planifiées restent inchangées.'
                    : 'Move this project to Trash? You can restore it later. Scheduled posts are unchanged.'}
              </p>
              <button
                className="sb dark"
                onClick={() => {
                  if (edit) save(folders.filter((f) => f !== edit))
                  else trash(target)
                  close()
                }}
              >
                {edit ? 'Confirm removal' : fr ? 'Confirmer le déplacement' : 'Confirm move'}
              </button>
              <button className="sb" onClick={() => ask(false)}>
                {fr ? 'Annuler' : 'Cancel'}
              </button>
            </div>
          ) : targetProject ? (
            <div className="ws-modal">
              <button className="sb dark" onClick={() => openDoc(targetProject)}>
                {targetProject.updated ? 'Open project' : 'Use this example'}
              </button>
              {!targetProject.document && targetProject.updated && can('projects.write') && (
                <button className="sb" onClick={() => openDoc(targetProject, true)}>
                  <Copy size={16}/>{fr ? 'Dupliquer le projet' : 'Duplicate project'}
                </button>
              )}
              {!targetProject.document&&<button className="sb" onClick={() => {bookmark(target); close()}}>
                <Bookmark size={16} fill={saved.includes(target) ? 'currentColor' : 'none'} />
                {saved.includes(target) ? 'Remove from saved' : 'Save as template'}
              </button>}
              {targetProject.updated && (
                <button
                  className="sb"
                  onClick={() => {
                    toggle(target)
                    close()
                  }}
                >
                  <Bookmark size={16} />
                  {stars.includes(target) ? 'Remove from favourites' : 'Add to favourites'}
                </button>
              )}
              {folders.length > 0 && (
                <>
                  <label>Move to folder</label>
                  <select
                    aria-label="Move to folder"
                    value={folders.find((f) => f.items.includes(target))?.id || ''}
                    onChange={(e) => move(e.target.value)}
                  >
                    <option value="">No folder</option>
                    {folders
                      .filter(
                        (f) =>
                          prefs.samples ||
                          !f.id.startsWith('example') ||
                          library.some((p) => f.items.includes(p.id)),
                      )
                      .map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                  </select>
                </>
              )}
              {!targetProject.document && targetProject.updated && can('projects.delete') && (
                <button
                  className="sb"
                  onClick={() => {
                    if (prefs.confirm) ask(true)
                    else {
                      trash(target)
                      close()
                    }
                  }}
                >
                  <Trash2 size={16} />
                  {fr ? 'Placer dans la corbeille' : 'Move to Trash'}
                </button>
              )}
            </div>
          ) : (
            <form
              className="ws-modal"
              onSubmit={(e) => {
                e.preventDefault()
                saveFolder()
              }}
            >
              <input
                autoFocus
                value={name}
                maxLength={50}
                aria-label="Folder name"
                placeholder="Folder name"
                onChange={(e) => N(e.target.value)}
              />
              <button disabled={!name.trim()} className="sb dark">
                {edit ? 'Save changes' : 'Create folder'}
              </button>
              {edit && (
                <button type="button" className="sb" onClick={() => ask(true)}>
                  Remove folder
                </button>
              )}
            </form>
          )}
        </Dialog>
      )}
    </div>
  )
}

function Settings({
  connections,
  x,
  manage,
  initialTab = 'Workspace',
  prefs,
  onPrefs,
  username,
  team,
  picture,
  avatar,
  saveProfile,
  saveTeam,
  look,
}: {
  x: WorkProps
  connections: () => void
  manage: () => void
  initialTab?: string
  prefs: Preferences
  onPrefs: (p: Preferences) => void
  username: string
  team: string
  picture: ReactNode
  avatar: string
  saveProfile: (s: string, pic: string) => void
  saveTeam: (s: string) => void
  look: ReturnType<typeof useWorkspaceLook>
}) {
  const [tab, T] = useState(initialTab),
    [modal, M] = useState(''),
    [draft, N] = useState(''),
    [image, I] = useState(''),
    [busy, B] = useState(false)
  const currentRights=usePolicy()
  const status = x.accountStatus
  const { fr, rules, pages } = currentRights
  const localGoogle = features.google && status.localGoogle
  const plans = features.plans && !status.googleOnly
  const hosting = features.teams && !status.localGoogle
  const publishing = features.planner && currentRights.can('jobs.read')
  const profileLabel = plans
    ? fr ? 'Profil et abonnement' : 'Profile and plan'
    : fr ? 'Profil' : 'Profile'
  const access = fr
    ? (x.previewPlan ? 'Aperçu de ' : 'Offre ') + x.currentPlan
    : x.currentPlan + (x.previewPlan ? ' preview' : ' plan')
  const account = accountText(fr)
  const accountLabel = account(status.signedIn ? 'manage' : 'signIn')
  const hostedSettings = hosting && !status.googleOnly && (features.google || status.signedIn)
  const allowances = rules
    ? [
        pages + (fr ? ' pages par création' : ' pages per design'),
        ...(features.teams && status.projectSync ? [rules.projects + (fr ? ' projets synchronisés' : ' synced projects')] : []),
        ...(publishing ? [rules.queue + (fr ? ' envois en attente' : ' pending deliveries')] : []),
      ].join(' · ')
    : [pages + (fr ? ' pages par création' : ' pages per design'),
       currentRights.enabled('agent') && 'Verso Agent',
       ['png','jpg','webp','zip','pdf','mp4'].filter(kind=>currentRights.exportable(kind,1)).join(', ').toUpperCase(),
      ].filter(Boolean).join(' · ')
  useEffect(() => T(initialTab), [initialTab])
  const update = (change: Partial<Preferences>) => onPrefs({ ...prefs, ...change })
  const file = useRef<HTMLInputElement>(null)
  const edit = (profile: boolean) => {
    N(profile ? username : team)
    I(avatar)
    M(profile ? 'Edit profile' : 'Rename workspace')
  }
  const zones = Array.from(new Set([prefs.zone, 'UTC', ...(Intl.supportedValuesOf?.('timeZone') || [])]))
  const Device = desktop ? Monitor : native ? Smartphone : Globe
  const workspaceName = status.localOrganisation?.name || status.workspace?.organisation?.name || team.trim() || 'My workspace'
  const workspace = (
    <>
      <h2>Workspace name</h2>
      <div className="sx ws-identity">
        <i>{look.logo ? <img className="ws-mark" src={look.logo} alt="" /> : (look.wordmark || workspaceName)[0]}</i>
        <span>
          <strong>{workspaceName}</strong>
          <small>Projects, media and brand kits</small>
        </span>
        <div className="ws-identity-actions">
          {features.teams && (status.localWorkspaces || status.signedIn) && <button className="sb" onClick={manage}><Building2 size={16}/>{fr ? 'Organisations et clients' : 'Organisations & clients'}</button>}
          {!status.localOrganisation && !status.organisationId && <button className="sb" onClick={() => edit(false)}>
            <Pencil size={16} />
            Rename workspace
          </button>}
          <WorkspaceAppearance look={look} name={workspaceName} />
        </div>
      </div>
    </>
  )
  const region = (
    <div className="ws-region">
      <label>
        Project date language
        <select value={prefs.language} onChange={(e) => update({ language: e.target.value })}>
          {[
            ['en-GB', 'English'],
            ['fr-FR', 'Français'],
            ['de-DE', 'Deutsch'],
            ['es-ES', 'Español'],
            ['pt-PT', 'Português'],
            ['ar', 'العربية'],
          ].map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Project time zone
        <select value={prefs.zone} onChange={(e) => update({ zone: e.target.value })}>
          {zones.map((z) => (
            <option key={z}>{z}</option>
          ))}
        </select>
      </label>
    </div>
  )
  const row = (label: string, button: ReactNode) => (
    <div className="srow ws-setting-row">
      <span>{label}</span>
      {button}
    </div>
  )
  return (
    <div className="ws-settings">
      <h1>{fr ? 'Paramètres' : 'Settings'}</h1>
      <Tabs
        tabs={['Workspace', 'Account', 'Preferences', 'Writing', ...(publishing ? ['Publishing'] : [])]}
        labels={fr ? { Workspace: 'Espace de travail', Account: 'Compte', Preferences: 'Préférences', Writing: 'Rédaction', Publishing: 'Publication' } : undefined}
        value={tab}
        select={T}
      />
      {tab === 'Workspace' && (
        <div className="ws-account">
          <div className="ws-pane">
            {workspace}
            <hr />
            <h2>Workspace tools</h2>
            {row(
              fr ? 'Contenus et dossiers' : 'Content and folders',
              <button className="sb" onClick={() => x.go('projects')}>
                <FolderClosed /> {fr?'Mes projets':'My projects'}
              </button>,
            )}
            {row(
              'Photos and backgrounds',
              <button className="sb" onClick={() => x.go('media')}>
                <Images /> {workspaceLabel("Media library",fr)}
              </button>,
            )}
            {row(
              fr ? 'Couleurs, polices et logos' : 'Colours, fonts and logos',
              <button className="sb" onClick={() => x.go('brand')}>
                <SwatchBook /> {fr ? 'Kits de marque' : 'Brand kits'}
              </button>,
            )}
          </div>
          <aside>
            <h2>Storage and access</h2>
            <div className="sx ws-device">
              <Device size={20} />
              <span>
                <strong>
                  {desktop
                    ? navigator.userAgent.includes('Linux')
                      ? 'Linux desktop'
                      : 'Desktop app'
                    : native
                      ? 'Mobile app'
                      : 'Web browser'}
                </strong>
                <small>{status.localProfile?.email || (status.signedIn ? status.email || 'Signed in' : 'Local profile')}</small>
              </span>
            </div>
            <p>
              {features.teams && status.signedIn && status.projectSync
                ? 'Projects sync only when you enable Sync project under the project title. Original media transfers are separate.'
                : native || localGoogle
                  ? features.drive && status.localProfile
                    ? 'Projects and media stay here unless you choose a Google Drive transfer.'
                    : 'Projects and media stay on this device.'
                  : 'Projects stay on this server. Your media library stays in this browser. Preferences stay here unless you sync them.'}{' '}
              Renaming your workspace keeps your projects in place and leaves your profile unchanged.
            </p>
            <button className="sb" onClick={() => T('Account')}>
              <UserRound /> {profileLabel}
            </button>
          </aside>
        </div>
      )}
      {tab === 'Account' && (
        <>
          <div className="ws-account" style={plans ? undefined : { gridTemplateColumns: 'minmax(0, 1fr)' }}>
            <div>
              <h2>{fr ? 'Profil' : 'Profile'}</h2>
              <div className="sx ws-identity">
                <b>{picture}</b>
                <span>
                  <strong>{username.trim() || (fr ? 'Votre profil' : 'Your profile')}</strong>
                  <small>{status.localProfile?.email || status.email || (fr ? 'Profil local' : 'Local profile')}</small>
                </span>
                <button className="sb" onClick={() => edit(true)}>
                  <Pencil size={17} />
                  {fr ? 'Modifier le profil' : 'Edit profile'}
                </button>
              </div>
              <hr />
              {status.localWorkspaces && !status.localProfile && (
                <p className="ws-local-identity">
                  {fr
                    ? 'Votre nom et votre photo vous suivent dans vos espaces locaux. Vous pouvez travailler hors ligne, sans compte Google ni synchronisation.'
                    : 'Your name and photo follow you across your local workspaces. You can work offline without Google sign-in or sync.'}
                </p>
              )}
              {hostedSettings && <h2>{account('signInTitle')}</h2>}
              {hostedSettings && <p style={{ margin: '12px 0', lineHeight: 1.6 }}>
                {!status.accountEnabled
                  ? account('localOnly')
                  : !features.plans
                    ? account('separateProjects')
                    : status.signedIn
                      ? account(status.projectSync ? 'syncAcrossDevices' : 'restorePlan')
                      : account('guestPlan')}
              </p>}
              {hostedSettings && (status.accountEnabled || status.editableServer) && (
                <button className="sb" onClick={x.account}>
                  <UserRound /> {status.accountEnabled ? accountLabel : account('configure')}
                </button>
              )}
              {features.google && (localGoogle || (status.accountEnabled && (status.googleOnly || status.signedIn))) && (
                <GoogleAccount status={status} workspace={workspaceName} fr={fr} save={x.save} />
              )}
            </div>
            {plans && <aside style={{ minHeight: 0 }}>
              <h2>{access}</h2>
              <p>
                {x.previewPlan
                  ? (fr ? 'Essayez les offres sans achat pendant cette session. Vous pouvez revenir à votre offre à tout moment.' : 'Try each plan for this session, without a purchase. You can switch back at any time.')
                  : allowances}
              </p>
              <button className="sb" onClick={x.account}>
                <CreditCard /> {fr ? 'Détails de l’offre' : 'Plan details'}
              </button>
            </aside>}
          </div>
          {plans && <>
          <div className="sx ws-title">
            <h2>{fr ? 'Comparer les offres' : 'Compare plans'}</h2>
          </div>
          <PlanList current={x.currentPlan} preview={x.previewPlan} />
          </>}
        </>
      )}
      {tab === 'Writing' && (
        <Suspense fallback={<p role="status">{fr ? 'Chargement…' : 'Loading…'}</p>}>
          <WritingSettings key={x.workspace} workspace={x.workspace} fr={fr} />
        </Suspense>
      )}
      {tab === 'Preferences' && (
        <div className="ws-pane">
          <DisplayMode fr={fr} />
          <Watermarks project={x.p} />
          <h2>{fr ? 'Préférences du projet' : 'Project preferences'}</h2>
          {hosting && status.signedIn && currentRights.can('projects.read') && (
            <PreferenceSync workspace={x.workspace} prefs={prefs} username={username} fr={fr}
              apply={(next, name) => { onPrefs(next); saveProfile(name, avatar) }} />
          )}
          {region}
          {row(
            'Default layout',
            <select
              aria-label="Default layout"
              value={prefs.layout}
              onChange={(e) => update({ layout: e.target.value })}
            >
              <option value="grid">Grid</option>
              <option value="list">List</option>
            </select>,
          )}
          {row(
            'Sort projects by',
            <select
              aria-label="Default sort"
              value={prefs.sort}
              onChange={(e) => update({ sort: e.target.value })}
            >
              {sorts.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>,
          )}
          {row(
            'Show example projects and planner posts',
            <input
              aria-label="Show examples"
              type="checkbox"
              checked={prefs.samples}
              onChange={(e) => update({ samples: e.target.checked })}
            />,
          )}
          {row(
            'Ask before moving a project to trash',
            <input
              aria-label="Confirm trash"
              type="checkbox"
              checked={prefs.confirm}
              onChange={(e) => update({ confirm: e.target.checked })}
            />,
          )}
          {native && x.workspace===profileKeys.device && !status.signedIn &&
            <Suspense fallback={null}><DiagnosticSettings fr={fr} /></Suspense>}
        </div>
      )}
      {publishing && tab === 'Publishing' && (
        <div className="ws-pane">
          <h2>{fr ? 'Publication sur les réseaux' : 'Social publishing'}</h2>
          {currentRights.can('jobs.read') && row(
            fr ? 'Profils de cet espace' : 'Social profiles for this workspace',
            <button className="sb" onClick={connections}>{fr ? 'Comptes associés' : 'Connected accounts'}</button>,
          )}
          {currentRights.can('jobs.write') && row(
            'Connect accounts and schedule a post',
            <button className="sb" onClick={x.schedule}>
              Publishing options
            </button>,
          )}
          {currentRights.can('jobs.read') && row(
            'Review scheduled posts and reminders',
            <button className="sb" onClick={() => x.go('planner')}>
              Open planner
            </button>,
          )}
        </div>
      )}
      {modal && (
        <Dialog title={modal} close={() => M('')}>
          <form
            className="ws-modal"
            onSubmit={(e) => {
              e.preventDefault()
              if (modal === 'Edit profile') saveProfile(draft.trim(), image)
              else saveTeam(draft.trim())
              M('')
              x.notify('Saved on this device.')
            }}
          >
            {modal === 'Edit profile' && (
              <div className="sx ws-identity">
                <b>
                  {image ? (
                    <img className="ws-avatar" src={image} alt="Profile preview" />
                  ) : (
                    <UserRound />
                  )}
                </b>
                <input
                  type="file"
                  hidden
                  accept="image/png,image/jpeg,image/webp"
                  ref={file}
                  onChange={async (e) => {
                    const f = e.target.files?.[0]
                    e.target.value = ''
                    if (!f) return
                    B(true)
                    try {
                      I(await photo(f, false, 240))
                    } catch (e) {
                      x.notify(String(e))
                    } finally {
                      B(false)
                    }
                  }}
                />
                <button type="button" className="sb" onClick={() => file.current?.click()}>
                  Choose photo
                </button>
                {image && (
                  <button type="button" onClick={() => I('')}>
                    Remove
                  </button>
                )}
              </div>
            )}
            <label>
              {modal === 'Edit profile' ? 'Display name' : 'Workspace name'}
              <input
                autoFocus
                value={draft}
                placeholder={modal === 'Edit profile' ? 'Your profile' : 'My workspace'}
                maxLength={modal === 'Edit profile' ? 28 : 26}
                onChange={(e) => N(e.target.value)}
              />
            </label>
            <button disabled={busy} className="sb dark">
              Save changes
            </button>
          </form>
        </Dialog>
      )}
    </div>
  )
}
