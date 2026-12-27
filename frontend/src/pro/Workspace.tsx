import { accountText } from '../accountMessages'
import { features } from '../features/release'
import { WritingGallery } from '../features/articles/WritingGallery'
import { creationModes, ModeLinks } from './CreationModes'
import type { Procedure } from './guidedProjects'
import { DisplayMode } from './DisplayMode'
import { PreferenceSync } from '../features/teams/PreferenceSync'
import { GoogleAccount } from '../features/google/GoogleAccount'
import { ConnectedAccounts } from '../features/planner/ConnectedAccounts'
import { OrganisationSwitcher } from '../features/teams/OrganisationSwitcher'
import type { Status } from '../features/plans/Billing'
import { SharedReviews } from '../features/teams/SharedReviews'
import {usePolicy} from '../Policy'
import './creation.css'
import { FilmStarters } from '../features/video/FilmStarters'
import { PlanList } from '../features/plans/PlanList'
import { benefits, frenchBenefits, type Plan } from '../features/plans/plans'
import { useState, useEffect, useRef, type ReactNode } from 'react'
import {
  FilePenLine,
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
  Bell,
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
  Menu,
  PanelLeft,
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
  blankPage,
  createProject,
} from '../model'
import type { KitData } from '../Kits'
import { request, type PreviewLookup } from '../project'
import { photo } from '../render'
import { native, desktop } from '../platform'
import { Art, gallery } from './Art'
import { Mark, Dialog } from './UI'
import { Preview } from '../Preview'
import { Agenda } from '../features/planner/Agenda'
import { Home, Templates } from './Home'
import { Guided, InfoGallery } from './Guided'
import { BrandView } from './BrandView'
import { Watermarks } from './Watermarks'
import { WorkspaceTrash, useTrash } from './WorkspaceTrash'
import { useWorkspaceLook, WorkspaceAppearance } from './WorkspaceAppearance'
import { Create } from './Create'
import FindTool from './FindTool'
import { Media } from './Media'
import type { View, Nav, EditorProps } from './types'
import './workspace.css'
import './homeResponsive.css'
export type WorkProps = {
  write?: () => void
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
  ['projects', 'Projects', FolderClosed],
  ['planner', 'Planner', CalendarDays],
  ['create', 'New design', Plus],
  ['media', 'Media library', Images],
  ['stock', 'Free images', Globe],
  ['brand', 'Brand kits', SwatchBook],
  ['packs', 'Pack store', ShoppingBag],
  ['trash', 'Trash', Trash2],
  ['settings', 'Settings', Settings2],
  ['help', 'Help & support', CircleHelp],
] as const
const shortcuts = [
  ['home', 'Home', House],
  ['projects', 'Projects', FolderClosed],
  ['create', 'New design', Plus],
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
  const { p, kits, go, workspace, open, windows, notify, start, currentPlan } = x
  const plans = features.plans && !x.accountStatus.googleOnly
  const canPlan = features.planner && rights.can('jobs.read')
  const canSwitch = features.teams && !!(x.accountStatus.signedIn || x.accountStatus.localWorkspaces)
  const canCreate = canSwitch && (x.accountStatus.localWorkspaces || x.accountStatus.workspace?.role === 'owner')
  const previewLabel = rights.fr ? 'Aperçu' : 'Preview'
  const planLabel = x.previewPlan ? currentPlan + ' · ' + previewLabel : currentPlan
  const visible = (key: string) =>
    (!['articles','books'].includes(key) || (features.articles && rights.can('projects.read'))) &&
    (key !== 'planner' || canPlan) && (key !== 'packs' || features.packs) && (key !== 'videos' || features.video)
  const view = visible(x.view) ? x.view : 'home'
  const look = useWorkspaceLook(workspace)
  const org = x.accountStatus.localOrganisation ?? x.accountStatus.workspace?.organisation
  const [choosing, choose] = useState<'' | 'list' | 'create'>('')
  const manage = () => { D(false); choose('list') }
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
  const teamName = org?.name || team.trim() || 'My studio',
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
        S('Search studio')
      }
      if (e.key === 'Escape') D(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  // Old template links and the New design command open the same gallery.
  const section = view === 'templates' ? 'create' : view
  const modes = creationModes.filter(([key]) => visible(key))
  const selectedMode = modes.find(([v]) => v === section)
  const creating = !!selectedMode
  const writingMode = section === 'articles' || section === 'books'
  const composing = builder?.mode === section
  const galleryOpen = section === 'create' || (section==='quick' && !composing)
  const startBuilder = (mode:'quick'|'info',kind?:Procedure) => {
    build({mode,kind})
    if (view!==mode) go(mode)
    document.querySelector('.ss-body')?.scrollTo(0,0)
  }
  const activeView = creating ? 'create' : view
  const title = activeView === 'trash' && rights.fr ? 'Corbeille' : navs.find(([v]) => v === activeView)?.[1]
  const visit = (v: View, tab = 'Workspace') => {
    D(false)
    S('')
    if (v === 'settings') settings((prev) => ({ name: tab, key: prev.key + 1 }))
    go(v)
  }
  const online = (q?: string, source?: string) => {
    D(false)
    S('')
    x.stockSearch(q, source)
  }
  function newBlank() {
    open({ ...createProject(), locale: org?.locale ?? 'en', pages: [blankPage(kits.data.brand ?? undefined)] })
  }
  function openGenerated(doc: Project) {
    open(org ? { ...doc, locale: org.locale } : doc)
  }
  function launchDiagram(n: number) {
    if (n === 0) return newBlank()
    setStarter({ id: n })
    visit('diagrams')
  }
  function show(id: string) {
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
      onClick={() => (v === 'stock' ? online() : visit(v))}
    >
      <I size={18} />
      {v === 'trash' && rights.fr ? 'Corbeille' : n}
    </button>
  )

  const favouriteProjects = projects.filter((v) => stars.includes(v.id))
  const sidebar = (
    <aside className="ss-side" aria-label="Studio navigation" id="studio-navigation">
      <button className="slogo" title="Home" onClick={() => visit('home')}>
        <Mark size={desktop ? 23 : 26} />
      </button>
      {drawer && (
        <button ref={closeMenu} type="button" className="ws-dismiss" aria-label="Close menu" onClick={() => D(false)}>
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
        <div className="slabel">Resources</div>
        {navs.slice(4, 8).map(navItem)}
        {canPlan && <button className="snav" onClick={() => {D(false); S('connections')}}>
          <Link2 size={18} />{rights.fr ? 'Comptes associés' : 'Connected accounts'}
        </button>}
        {!!favouriteProjects.length && (
          <>
            <div className="slabel">Favourites</div>
            {favouriteProjects.map((entry) => (
              <button key={entry.id} className="snav" onClick={() => show(entry.id)}>
                <Bookmark size={15} />
                <span>{entry.name}</span>
              </button>
            ))}
          </>
        )}
        <span className="spacer" />
        <div className="studio-utilities">{navs.slice(8).map(navItem)}</div>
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
        title="Toggle sidebar"
        aria-expanded={overlay ? drawer : !collapsed}
        aria-controls="studio-navigation"
        onClick={() => (overlay ? D(!drawer) : C(!collapsed))}
      >
        {overlay ? <Menu size={18} /> : <PanelLeft size={18} />}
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
        aria-label="Search studio Ctrl K"
        title="Find tools, projects and templates"
        onClick={() => S('Search studio')}
      >
        <Search size={16} />
        <span>{portable ? 'Find tools and designs' : 'Search studio'}</span>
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
      {!portable && canPlan && (
        <button className="iconbtn" aria-label="Open planner" onClick={() => visit('planner')}>
          <Bell size={19} />
        </button>
      )}
      {windows}
    </div>
  )
  const toggle = (id: string) => fav(stars.includes(id) ? stars.filter((v) => v !== id) : [...stars, id])
  const common = {
    ...x,
    defaultLocale: org?.locale,
    modes,
    projects,
    workspaceName: teamName,
    switchWorkspace: canSwitch ? manage : undefined,
    addWorkspace: canCreate ? () => choose('create') : undefined,
    newBlank,
    showSamples: prefs.samples,
    username: username.trim(),
    importFile: () => file.current?.click(),
  }
  const designHeader = (blank?:{label:string;open:()=>void}) => (
    <header className="new-head">
      <div className="new-title">
        <h1>{rights.fr?'Nouveau design':'New design'}</h1>
        <div className="sv-create-actions">
          {!writingMode && x.write && <button type="button" className="sb sv-write" title={rights.fr?'Rédiger':'Write'} onClick={x.write}>
            <FilePenLine/> {rights.fr?'Rédiger':'Write'}
          </button>}
          {blank && <button type="button" className="sb dark" onClick={blank.open}>
            <Plus/>{blank.label}
          </button>}
        </div>
      </div>
      <ModeLinks modes={modes} go={key=>{build(undefined);visit(key)}} section={section} fr={rights.fr}/>
    </header>
  )
  const blankVisual = view === 'videos' ? {
    label:rights.fr?'Vidéo vierge':'Blank video', open:() => x.newVideo({
      ...createProject(), locale: org?.locale ?? 'en', name: 'Untitled video', format: 'story', platform: 'Other',
      pages: [blankPage(kits.data.brand ?? undefined)],
    }),
  } : {label:rights.fr?'Design vierge':'Blank design', open:newBlank}
  return (
    <div style={look.style} data-custom-look={look.custom || undefined} className={'ss s-shell ' + (drawer ? 's-drawer ' : '') + (portable ? 'ws-compact' : collapsed ? 's-collapse' : '')}>
      {drawer && <button className="s-backdrop" aria-label="Close sidebar" onClick={() => D(false)} />}
      {sidebar}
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
          {view === 'home' && <Home {...common} />}
          {creating && !writingMode && designHeader(blankVisual)}
          {writingMode && <WritingGallery key={workspace+section} workspace={teamName} fr={rights.fr}
            header={designHeader} onMotion={features.video?x.newVideo:undefined}
            zone={org?.zone || prefs.zone} kind={section==='books'?'book':'article'} defaultLocale={org?.locale}/>}
          {galleryOpen && (rights.enabled('tool.templates')?
            <Templates key={section} {...common} carouselOnly={view==='quick'} builder={view==='quick'?()=>startBuilder('quick'):undefined}/>:
            view==='quick'?<button className="sb" onClick={()=>startBuilder('quick')}>Build from text</button>:
            <p>{plans ? 'Template gallery · ' + rights.unlock('tool.templates') : 'Template gallery unavailable'}</p>)}
          {view==='info' && !composing && <InfoGallery choose={kind=>startBuilder('info',kind)} />}
          {view === 'videos' && <FilmStarters open={x.newVideo} defaultLocale={org?.locale} />}
          {view === 'diagrams' && <Create newBlank={newBlank} go={go} open={openGenerated} starter={starter} />}
          {view === 'planner' && canPlan && (
            <Agenda lang={x.p.locale} allowAutomatic={rights.can('jobs.publish') && rights.enabled('publish.automatic','Ultimate') && rights.enabled('publish.schedule')} schedule={x.schedule} open={show} projects={projects} workspace={teamName} />
          )}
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
            <Projects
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
          {view === 'help' && (
            <>
              <h1>Help & support</h1>
              <h2 style={{ margin: '32px 0 12px' }}>Start with your content</h2>
              <p>
                Choose Write to draft a post. For a carousel, use Build from text and paste one idea per line, then check the pages before opening Design.
              </p>
              <div className="sx ws-help-actions">
                <button className="sb dark" onClick={() => startBuilder('quick')}>Create a carousel</button>
                <button className="sb" onClick={() => online()}>
                  <Globe />
                  Find free images
                </button>
              </div>
              {[
                'Search Sivora · Ctrl K',
                'Online photos · Choose Free images under Resources. Select your sources before you search.',
                'Offline photos and uploads · Open Media library, then On device.',
                plans ? 'Profile and plan · Use the profile at the bottom of the sidebar.' : 'Profile · Use the profile at the bottom of the sidebar.',
                canSwitch ? 'Organisations and clients · Choose Switch workspace above Home.' : 'Workspace name and storage · Select the workspace name above Home.',
                'New design · ' + modes.map(mode=>mode[rights.fr?3:1]).join(' · '),
                'Trash · In Projects, open the options for a saved design and choose Move to Trash. Choose Restore in Trash to return it to Projects on this device.',
                'Write · Draft copy and organise the pages before styling them.',
                'Design · Choose Templates to replace only the current page.',
                canPlan ? 'Publish · Export, prepare a post or schedule delivery. Review upcoming items in Planner.' : 'Publish · Choose an export format for your design.',
                'Editable graphics · Choose Insert for charts, process steps, quotes and figures.',
                'Feather an image · Select the photo, choose Feather and drag from transparent to solid.',
                ...(features.video ? ['Video captions · Open Video, choose Text, then Timed captions.'] : []),
                'Save project · Ctrl S',
                'Undo · Ctrl Z',
                'Redo · Ctrl Shift Z',
                'Edit text · Double-click the text on the canvas',
                'Export · Open a design and choose Export',
                'Online images · Review the source and credit before publishing',
                ...(canPlan ? ['Scheduling · Keep the app open for automatic posting'] : []),
              ].map((t) => (
                <div className="srow" key={t}>
                  {t}
                </div>
              ))}
            </>
          )}
        </div>
      </div>
      {portable && (
        <nav className="ws-dock" aria-label="Workspace shortcuts" inert={drawer}>
          {shortcuts.map(([id, label, Icon]) => visible(id) && (
            <button
              key={id}
              className={'ws-to-' + id}
              aria-current={activeView === id ? 'page' : undefined}
              aria-label={id === 'planner' ? 'Open planner' : label}
              onClick={() => {
                if (id === view) document.querySelector('.ss-body')?.scrollTo(0, 0)
                else visit(id)
              }}
            >
              <Icon aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>
      )}
      {canPlan && dialog === 'connections' && <ConnectedAccounts close={() => S('')} workspace={teamName} fr={rights.fr} />}
      {dialog && dialog !== 'connections' && (
        <FindTool
          close={() => S('')}
          go={visit}
          write={x.write}
          build={() => startBuilder('quick')}
          account={() => visit('settings', 'Account')}
          image={online}
          loadFile={() => file.current?.click()}
          diagram={launchDiagram}
          show={show}
          projects={projects}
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
  accountStatus,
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
  importFile: () => void
  stars: string[]
  toggle: (id: string) => void
  prefs: Preferences
  team: string
  settings: () => void
  trash: (id: string) => void
}) {
  const {fr, can} = usePolicy()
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
  const [dims, cache] = useStored<Record<string, string>>(workspace + '.formats', {})
  type Thumbnail = Pick<Project, 'format' | 'locale'> & { page: Project['pages'][number]; count: number }
  const [docs, D] = useState<Record<string, Thumbnail>>({}),
    [indexing, indexingSet] = useState(false)
  const root = folders.find((f) => f.id === folder),
    edit = folders.find((f) => f.id === target)
  const demo = tab === 'All projects' && prefs.samples
  const match = (name: string) => name.toLowerCase().includes(query.trim().toLowerCase())
  const visible = folders.filter(
    (f) =>
      match(f.name) &&
      (demo || !f.id.startsWith('example') || projects.some((p) => f.items.includes(p.id))),
  )
  const ordered = projects
    .filter(
      (p) =>
        match(p.name) &&
        (!root || root.items.includes(p.id)) &&
        (tab !== 'Favourites' || stars.includes(p.id)),
    )
    .sort((a, b) =>
      sort === sorts[2]
        ? a.name.localeCompare(b.name)
        : sort === sorts[3]
          ? b.name.localeCompare(a.name)
          : (Date.parse(b.updated) - Date.parse(a.updated)) * (sort === sorts[1] ? -1 : 1),
    )
  const key = (p: Summary) => p.id + '-' + p.revision
  const rows: Summary[] = [
    ...ordered.filter((p) => format === 'All formats' || (format === 'custom' ? dims[key(p)]?.startsWith('custom-') : dims[key(p)] === format)),
    ...(demo && (format === 'All formats' || format === 'portrait')
      ? samples
          .filter(([id, name]) => match(name) && (!root || root.items.includes(id)))
          .map(([id, name]) => ({ id, name, revision: 0, updated: '' }))
      : []),
  ]
  if (sort === sorts[2] || sort === sorts[3])
    rows.sort((a, b) => a.name.localeCompare(b.name) * (sort === sorts[2] ? 1 : -1))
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
  }
  const close = () => {
    M('')
    A('')
    N('')
    ask(false)
  }
  const openDoc = (v: Summary) => {
    if (!v.updated) start(v.id)
    else
      request<Project>('/' + v.id)
        .then(open)
        .catch((e) => notify(e.message))
  }
  const pending = ordered.filter((v) => !dims[key(v)])
  // Project summaries omit the canvas format. Index lazily and retain only the visible thumbnails.
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const items = current.filter((v) => v.updated)
    const index = { ...dims }
    async function load() {
      D({})
      indexingSet(format !== 'All formats' && pending.length > 0)
      for (const v of [
        ...items,
        ...(format !== 'All formats' ? pending.filter((v) => !items.includes(v)) : []),
      ]) {
        if (signal.aborted) return
        try {
          const saved = previewOf?.(v, workspace)
          const doc = saved ?? await request<Project>('/' + encodeURIComponent(v.id), { signal })
          if (signal.aborted || doc.id !== v.id) continue
          index[key(saved ? v : doc)] = doc.format
          if (items.includes(v)) {
            const cover = { page: doc.pages[0], count: doc.pages.length, format: doc.format, locale: doc.locale }
            D((old) => ({ ...old, [key(v)]: cover }))
          }
        } catch {
          if (!signal.aborted) notify('Could not preview ' + v.name)
        }
      }
      if (!signal.aborted) {
        indexingSet(false)
        if (Object.keys(index).length)
          cache(
            Object.fromEntries(
              projects
                .map(key)
                .filter((k) => index[k])
                .map((k) => [k, index[k]]),
            ),
          )
      }
    }
    void load()
    return () => controller.abort()
  }, [current.map(key).join(), format, projects.map(v => key(v) + v.updated).join(), query, tab, folder, previewOf, workspace])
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
        <h1>Projects</h1>
        <span className="spacer" />
        <button className="sb" onClick={() => M('New folder')}>
          <FolderPlus size={17} />
          New folder
        </button>
        <button className="sb dark" onClick={() => go('create')}>
          <Plus size={17} />
          New design
        </button>
      </div>
      <Tabs
        tabs={['All projects', 'My designs', ...(features.teams ? ['Shared with me'] : []), 'Favourites']}
        value={tab}
        select={(t) => reset(t)}
      />
      {features.teams && tab === 'Shared with me' && can('reviews.read') && accountStatus.signedIn && accountStatus.projectSync && accountStatus.email &&
        <SharedReviews email={accountStatus.email} fr={fr}/>}
      {tab === 'Shared with me' ? (
        <div className="ws-empty">
          <h2>Open a shared design</h2>
          <p>Import a Sivora backup (.ewstudio) or an editable JSON file as a new copy.</p>
          <button className="sb" onClick={importFile}>
            <Upload size={16} />
            Import design
          </button>
        </div>
      ) : (
        <>
          <div className="sx ws-controls">
            <label className="sx sfield">
              <Search size={17} />
              <input
                type="search"
                placeholder="Search folders and designs"
                value={query}
                onChange={(e) => {
                  Q(e.target.value)
                  P(0)
                }}
              />
            </label>
            <select
              aria-label="Filter by format"
              value={format}
              onChange={(e) => {
                B(e.target.value)
                P(0)
              }}
            >
              <option>All formats</option>
              <option value="custom">Custom sizes</option>
              {Object.entries(formats).map(([k, v]) => (
                <option key={k} value={k}>
                  {v[2]}
                </option>
              ))}
            </select>
            <select
              aria-label="Sort designs"
              value={sort}
              onChange={(e) => {
                S(e.target.value)
                P(0)
              }}
            >
              {sorts.map((s) => (
                <option key={s}>{s}</option>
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
          {!root && tab === 'All projects' && (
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
                  const total = projects.filter((v) => f.items.includes(v.id)).length,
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
                              ? total + ' design' + (total === 1 ? '' : 's')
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
            <h2>{root?.name || (tab === 'All projects' ? 'Recent designs' : tab)}</h2>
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
                <div key={v.id}>
                  <button className="ws-open" onClick={() => openDoc(v)}>
                    <div className="ws-thumbnail">
                      {!v.updated ? (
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
                        {!v.updated ? 'Example · ' + (n > 1 ? 'Carousel' : 'Post') : date(v.updated)}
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
                {indexing
                  ? 'Checking project formats…'
                  : query || format !== 'All formats'
                    ? 'No matching designs.'
                    : root
                      ? 'Choose a design’s options to move it into this folder.'
                      : tab === 'Favourites'
                        ? 'Choose a design’s options and select Add to favourites.'
                        : 'Open a template or import a design.'}
              </p>
              <button className="sb" onClick={importFile}>
                <Upload size={16} />
                Import design
              </button>
            </div>
          )}
          {rows.length > 0 && (
            <div className="sx ws-pages">
              <small>
                {num * 5 + 1}–{num * 5 + current.length} of {rows.length} designs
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
      {modal && (
        <Dialog title={modal} close={close}>
          {confirm && (edit || can('projects.delete')) ? (
            <div className="ws-modal">
              <p>
                {edit
                  ? 'Remove this folder? All designs will be kept.'
                  : fr ? 'Placer cette création dans la corbeille ? Vous pourrez la restaurer. Les publications planifiées restent inchangées.'
                    : 'Move this design to Trash? You can restore it later. Scheduled posts are unchanged.'}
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
                {targetProject.updated ? 'Open design' : 'Use this example'}
              </button>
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
                          projects.some((p) => f.items.includes(p.id)),
                      )
                      .map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                  </select>
                </>
              )}
              {targetProject.updated && can('projects.delete') && (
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
    : features.planner && features.packs && features.video
      ? (fr ? frenchBenefits : benefits)[x.currentPlan].features.join(' · ')
      : pages + (fr ? ' pages par création' : ' pages per design')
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
  const workspaceName = status.localOrganisation?.name || status.workspace?.organisation?.name || team.trim() || 'My studio'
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
        tabs={['Workspace', 'Account', 'Preferences', ...(publishing ? ['Publishing'] : [])]}
        labels={fr ? { Workspace: 'Espace de travail', Account: 'Compte', Preferences: 'Préférences', Publishing: 'Publication' } : undefined}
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
              'Designs and folders',
              <button className="sb" onClick={() => x.go('projects')}>
                <FolderClosed /> Projects
              </button>,
            )}
            {row(
              'Photos and backgrounds',
              <button className="sb" onClick={() => x.go('media')}>
                <Images /> Media library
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
                ? 'Projects sync only when you enable Sync project under the design title. Original media transfers are separate.'
                : native || localGoogle
                  ? features.drive && status.localProfile
                    ? 'Projects and media stay here unless you choose a Google Drive transfer.'
                    : 'Projects and media stay on this device.'
                  : 'Projects stay on this server. Your media library stays in this browser. Preferences stay here unless you sync them.'}{' '}
              Renaming your workspace keeps your designs in place and leaves your profile unchanged.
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
            'Show example projects and sidebar favourites',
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
            'Connect channels and schedule the current design',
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
                placeholder={modal === 'Edit profile' ? 'Your profile' : 'My studio'}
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
