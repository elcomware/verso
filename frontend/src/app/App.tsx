import {BackupTimer} from '../features/workspace/BackupTimer'
import {OfflinePinTimer} from '../features/workspace/OfflinePinTimer'
import {readTrash} from '../features/projects/projectTrash'
import type {Placement} from '../features/media/MediaDestination'
import type {ImageSource} from '../ports/imageSource'
import {useOperation} from '../ui/useOperation'
import { blockedEditKey } from '../features/layers/access'
import { getMotionAccess, getSceneAccess } from '../features/animation/motionAccess'
import { PlanLocks } from '../features/plans/PlanLocks'
import { routeKey } from '../features/plans/catalogue'
import { blockedLayerKey } from '../features/creative/access'
import { TemplateColourProvider } from '../features/brand/TemplateColours'
import { pageColours } from '../features/brand/templatePalette'
import { profileKeys } from '../adapters/profileKeys.ts'
import { features } from './release'
import { hostView, readView } from './routes'
import { useDriveBackups } from '../features/drive/DriveBackups'
import { BrowserDrafts } from '../adapters/offline/BrowserDrafts'
import { addCredit, copyForSize } from '../features/projects/copyVariants'
import { PostCopy } from '../features/publishing/PostCopy'
import { needsMark, legacyMark, markNotice } from '../features/brand/legacyMarks'
import { editorialNotice, reflowEditorial } from '../features/catalog/EditorialData'
import { pageTemplateKind, pageTemplateTiming } from '../features/catalog/pageTemplate'
import { withoutMotif } from '../features/backgrounds/motifLayers'
import { BackgroundShelf } from '../features/backgrounds/BackgroundShelf'
import { BackgroundStudio, PhotoAdjustments, usePatternView } from '../features/backgrounds/BackgroundStudio'
import { RenderProgress, VideoJobStatus, useVideoJob } from '../features/video/VideoJob'
import { Estimate, VideoSummary } from '../features/video/VideoSummary'
import { VideoOutput, useVideoOutput } from '../features/video/VideoOutput'
import { MissingMedia } from '../features/video/MissingMedia'
import { useVideoCheck, VideoCheck } from '../features/video/VideoCheck'
import { RenderedVideo } from '../features/video/RenderedVideo'
import { BrandPanel, PackPanel } from '../features/brand/Kits'
import { ExportFontWarning } from '../features/typography/ExportFontWarning'
import { PaintField } from '../ui/PaintField'
import { brandLocked, contrast, neutral, withBrand, type Brand } from '../features/brand/brand'
import {policy,PolicyContext} from './Policy'
import { useAccess, PlanDialog } from '../features/plans/Billing'
import { stack,type Layer } from '../features/layers/layers'
import WindowControls from './WindowControls'
import { browserDrafts, desktop, desktopWindow, native, takeVideoReceipt } from '../adapters/platform'
import React, { useEffect, useRef, useState } from 'react'
import {
  Sun,
  Moon,
  PackageOpen,
  Trash2,
  ImagePlus,
  Check,
  FileDown,
  X,
  Copy,
  LoaderCircle,
} from 'lucide-react'
import {
  blankPage,
  createProject,
  formatInfo,
  accents,
  type Project,
  type Summary,
  type Page,
} from '../features/projects/model'
import { photo } from '../features/rendering/render'
import { Watermarks } from '../features/export/Watermarks'
import { deliver, jpeg } from '../features/export/export'
import { PosterOutput } from '../features/export/PosterOutput'
import { ExportFormats, hasFormat, runtime } from '../features/export/ExportFormats'
import { WebHint } from '../features/export/ExportQueue'
import { request, useProjects, type EditTarget } from '../features/projects/project'
import Planner, { useDueReminders } from '../features/planner/Planner'
import '../style.css'
import './shell.css'
import './adaptive.css'
import { Landing } from '../features/workspace/Landing'
import { Workspace } from '../features/workspace/Workspace'
import { LimitedWorkspace } from '../features/accounts/LimitedWorkspace'
import { afterWelcome } from '../features/accounts/welcomeRoute'
import { AccountWelcome, OpeningWorkspace } from '../features/accounts/AccountWelcome'
import { workspaceAccess } from '../features/accounts/workspaceAccess'
import { MediaPicker } from '../features/media/Media'
import { Stock } from '../features/media/Stock'
import { presetVersion } from '../features/publishing/placement'
import { RecoveryPrompt } from '../features/projects/RecoveryPrompt'
import { ResizeCopy } from '../features/canvas/ResizeCopy'
import { PlatformSettings, targetOf, type Target } from '../features/publishing/PlatformPicker'
import { LayoutScope } from '../features/editor/workspaceLayout'
import { ToolDrawer } from '../features/editor/ToolDrawer'
import { CanvasView } from '../features/canvas/CanvasView'
import { MotionView } from '../features/video/MotionView'
import { jpegSource } from '../features/catalog/catalog'
import { validLayerPhoto } from '../features/media/raster'
import type { View, Tool, EditorProps } from './types'
import { useAccountAudio } from '../features/teams/useAccountAudio'
import { localNamespace, projectSaveMessage } from '../adapters/platform'
import './titlebar.css'
import '../features/workspace/displayMode.css'
import '../features/editor/commandBar.css'
import './verso.css'
import '../features/editor/workflow.css'
import '../features/editor/studio.css'
import '../features/editor/properties.css'
import { Manuscript, Publication } from '../features/editor/ProjectFlow'
import { Spellcheck } from '../features/spelling/Spellcheck'

const PageLayouts = React.lazy(()=>import('../features/catalog/PageLayouts').then(m=>({default:m.PageLayouts})))
const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Could not complete that action.')
export function Verso() {
  const access = useAccess()
  const can = workspaceAccess(access.status)
  const [hash, setHash] = useState(location.hash)
  const [continued, proceed] = useState(false)
  const beforeLeaving = useRef<(() => Promise<void>) | null>(null)
  useEffect(() => {
    const route = async (event: HashChangeEvent) => {
      const next = location.hash
      if (beforeLeaving.current && (readView() === 'landing' || next.startsWith('#welcome'))) {
        try {
          await beforeLeaving.current()
        } catch {
          if (location.hash === next) {
            history.replaceState(null, '', new URL(event.oldURL).hash || '#home')
            window.alert('Could not save your work. Try again before leaving.')
          }
          return
        }
      }
      if (location.hash === next) setHash(next)
    }
    window.addEventListener('hashchange', route)
    return () => window.removeEventListener('hashchange', route)
  }, [])
  const opening=!!history.state?.versoOpening
  useEffect(()=>{
    if(opening&&access.loaded&&(access.status.signedIn||access.status.localProfile)){
      const {versoOpening,...rest}=history.state
      history.replaceState(rest,'')
    }
  },[opening,access.loaded,access.status.signedIn,access.status.localProfile])
  if(opening&&(!access.loaded||(!access.status.signedIn&&!access.status.localProfile))){
    return <OpeningWorkspace language={access.language} error={access.loaded?access.status.error||'Could not open the signed-in workspace.':undefined}/>
  }
  if (!access.loaded) return <div className="boot">Opening Verso…</div>
  const { accountEnabled, signedIn, localProfile, localGoogle, localWorkspaces, localOrganisation } = access.status
  const web = !native && !browserDrafts && !localGoogle
  const member = !!(signedIn || localProfile)
  const returning = hash === '#welcome' || hash.startsWith('#welcome/')
  const welcomeAvailable = (features.teams && (accountEnabled || (desktop && localWorkspaces))) ||
    (features.google && localGoogle)
  const firstVisit = !hash && !new URLSearchParams(location.search).has('start')
  // Public navigation must never initialise project loading, autosave or editor commands.
  if (web && (hash === '#landing' || hash.startsWith('#landing/') || (firstVisit && !member))) {
    return <PolicyContext.Provider value={policy('Free', access.status.matrix)}>
      <Landing section={hash.split('/')[1]} member={member} prices={access.status.publicPrices}
        preview={!!access.preview} />
    </PolicyContext.Provider>
  }
  if (!member && (returning || (!web && firstVisit && welcomeAvailable && !continued && !localOrganisation)))
    return <AccountWelcome access={access} web={web} guest={() => {
      if (returning) {
        const next = afterWelcome()
        history.replaceState(next.state, '', next.hash)
        setHash(next.hash)
      }
      proceed(true)
    }} />
  if (!can('projects.read') || !can('projects.write')) return <LimitedWorkspace access={access} />
  return <EditorStudio access={access} can={can} beforeLeaving={beforeLeaving} />
}

function EditorStudio({ access, can, beforeLeaving }: {
  beforeLeaving: React.MutableRefObject<(() => Promise<void>) | null>
  access: ReturnType<typeof useAccess>
  can: ReturnType<typeof workspaceAccess>
}) {
  const [route, setView] = useState<View>(() => {
    const initial = readView()
    return initial === 'landing' ? 'home' : initial
  })
  const [pick, setPick] = useState<{
    choose?: (url: string) => void
    tab?: 'Saved'
    layer?: boolean
    online?: boolean
    query?: string
    source?: string
  } | null>(null)
  const pendingTool=useRef<{view:View;tool:'Caption'}|null>(null)
  function go(target: View, initialTool?:'Caption') {
    const key=routeKey(target)
    if(key&&!rights.requireAccess(key))return
    const v = allowedView(hostView(target))
    const changed=location.hash!=='#'+v
    // Hash navigation emits a later event; keep the deliberate new-project
    // caption intent through that event, but never through an unrelated route.
    pendingTool.current=changed&&initialTool?{view:v,tool:initialTool}:null
    if(changed)location.hash=v
    setView(v)
    if(initialTool){choose(initialTool);open(true)}
    else open(false)
    show('')
    setPick(null)
  }
  useEffect(() => {
    const f = () => {
      const next = readView()
      if (next === 'landing') return
      if ((next === 'canvas' || (native && next === 'home')) && location.hash !== '#' + next) {
        history.replaceState(history.state, '', '#' + next)
      }
      setView(next)
      const intent=pendingTool.current
      pendingTool.current=null
      if(intent?.view===next){choose(intent.tool);open(true)}
      else open(false)
      show('')
      setPick(null)
    }
    f()
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])

  const { kits, p, edit:applyEdit, cancelEdit, save, lastRevision, previewOf, renamed, status, ready, canUndo, canRedo, undo:undoProject, redo:redoProject, replace, openWithEdit } = useProjects()
  useEffect(() => {
    if (!ready) return
    beforeLeaving.current = save
    return () => { beforeLeaving.current = null }
  }, [ready, save, beforeLeaving])
  const [blocked,lock]=useState('')
  const [selected, select] = useState(0),
    [tool, choose] = useState<Tool>('Templates'),
    [drawer, open] = useState(false)
  const [wideEditor, setWideEditor] = useState(() => innerWidth > 1100)
  useEffect(() => {
    const wide = matchMedia('(min-width: 1101px)')
    const sync = () => setWideEditor(wide.matches)
    wide.addEventListener('change', sync)
    return () => wide.removeEventListener('change', sync)
  }, [])
  const [preferredNetwork, preferNetwork] = useState('')
  const [previewProfile, setPreviewProfile] = useState<string>()
  const [manualCopy, setManualCopy] = useState<import('../features/planner/socialSchedule').Piece[]>()
  const [modal, show] = useState(''),
    [mode, kind] = useState('png'),
    [busy, loading] = useState(''),
    [error, warn] = useState(''),
    [note, tell] = useState('')
  const editorTarget = useRef<import('../features/editor/SidePanels').EditorMemory | null>(null)
  const exportPanel = useRef<HTMLDialogElement>(null)
  React.useLayoutEffect(() => {
    const dialog = exportPanel.current
    if (modal !== 'export' || !dialog) return
    const previous = document.activeElement
    dialog.showModal()
    dialog.querySelector<HTMLButtonElement>('.chosen')?.focus()
    return () => {
      dialog.close()
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true })
    }
  }, [modal])
  const plan = (reason = '') => {
    if (!features.plans && (reason || !features.teams || !(access.status.accountEnabled || access.status.editableServer))) {
      if (reason) notify(p.locale === 'fr' ? 'Cette action est indisponible.' : 'This action is unavailable.')
      else go('settings')
      return
    }
    access.explain(reason)
    show('plan')
  }
  const accountLanguage = access.language === 'auto' ? p.locale : access.language
  const rights = policy(
    access.current,
    access.status.matrix,
    access.status.signedIn && access.status.sandbox && !/^(android|ios)$/i.test(access.status.device ?? '')
      ? access.status.annual
      : undefined,
    accountLanguage === 'fr',
    access.status.packs,
    access.status.signedIn,
    access.status.packIssues,
    can,lock,
  )
  useDriveBackups(features.drive && rights.enabled('sync.google') && ready && (!!access.status.localProfile ||
    (!!access.status.signedIn && access.status.workspace?.role === 'owner')))
  const routeRestriction=routeKey(route)
  useEffect(()=>{
    if(routeRestriction&&!rights.enabled(routeRestriction))lock(routeRestriction)
  },[routeRestriction,rights.plan,access.status.matrix])
  function allowedView(target:View):View {
    if(p.mockup && ['publish','write','motion'].includes(target))return 'canvas'
    if ((target === 'motion' || target === 'videos') && !rights.enabled('video')) return 'canvas'
    if ((target === 'articles' || target === 'books') && !rights.enabled(target)) return 'create'
    if (target === 'packs' && !features.packs) return 'home'
    if(routeKey(target)&&!rights.enabled(routeKey(target)))return target==='write'||target==='publish'?'canvas':'home'
    return target
  }
  const view = allowedView(route)
  const templateKind=pageTemplateKind(p,view==='motion',rights.enabled('video'))
  const dueCount = useDueReminders(features.planner && ready && can('jobs.read') && can('jobs.write') && !modal && ['canvas','write','publish','motion'].includes(view))
  const restricted = (format:string)=>!rights.exportable(format === 'verso' ? 'json' : format,p.pages.length)
  const workspace = localNamespace()
  const videoDialog = view === 'motion' || mode === 'mp4'
  const exportHeading = view === 'motion' ? p.locale === 'fr' ? 'Exporter la vidéo' : 'Export video' : 'Export design'
  const [mediaRevision, refreshMedia] = useState(0)
  const output = useVideoOutput(p)
  const videoJob = useVideoJob(workspace)
  const rendering = videoJob.job?.state === 'rendering' ? videoJob.job : undefined
  const mp4 = useVideoCheck(
    modal === 'export' && !rendering && mode === 'mp4' && features.video && !restricted('mp4') ? output.film : undefined, workspace, mediaRevision, output.scale, output.options,
  )
  const timer = useRef<number>(0)
  const i = Math.min(selected, p.pages.length - 1),
    pg = p.pages[i],
    lang = p.locale,
    copy = copyForSize(pg, p.format, lang),
    fmt = formatInfo(p.format)
  const followHistory=(restored:typeof p|undefined)=>{
    if(!restored||restored.id!==p.id||!p.pages.concat(restored.pages).some(page=>page.outlineGroups?.length))return
    const index=restored.pages.findIndex(page=>page.id===pg.id)
    if(index>=0)select(index)
  }
  const undo=()=>followHistory(undoProject())
  const redo=()=>followHistory(redoProject())
  const patternView = usePatternView(drawer && tool === 'Backgrounds', pg, p.format)
  const opened = useRef('')
  useEffect(() => {
    if (!ready || !['canvas','write','publish','motion'].includes(view)) return
    try {
      const scope = localNamespace()
      const key = (scope === profileKeys.device ? 'studio' : scope) + '.page.' + p.id
      if (opened.current !== p.id) {
        opened.current = p.id
        const last = localStorage.getItem(key)
        const index = p.pages.findIndex((v) => v.id === last)
        if (index >= 0 && index !== i) {
          select(index)
          return
        }
      }
      localStorage.setItem(key, pg.id)
    } catch {
      /* Preferences are optional in private browsing. */
    }
  }, [ready, view, p.id, pg.id, i, p.pages])
  const chosen = pg.brand ?? kits.data.brand ?? neutral
  const [collection, setCollection] = useState<typeof import('../features/catalog/editions')>()
  useEffect(() => {
    void import('../features/catalog/editions')
      .then(setCollection)
      .catch(() => notify('Photo library unavailable. Reopen Verso to retry.'))
  }, [])
  const notify = (s: string) => {
    tell(s)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => tell(''), 4200)
  }
  const audioSync=useAccountAudio(p.id,!!(features.teams && features.video && ready && access.status.signedIn &&
    access.status.projectSync && rights.enabled('sync.projects') && can('projects.sync') && can('assets.read') &&
    rights.enabled('video.audio') && ['canvas','write','motion','publish'].includes(view)),
    can('assets.write'),lang==='fr',notify)
  useEffect(() => {
    if (!ready || !['canvas','write','motion','publish'].includes(view) || !needsMark(pg)) return
    let active = true
    void legacyMark(pg).then((mark) => {
      if (active && !mark) notify(markNotice(lang))
    })
    return () => { active = false }
  }, [ready, view, p.id, pg.id, pg.logo, pg.light, !!pg.brand, lang])
  // Recheck insertions and changed library references, including paste and
  // keyboard duplication. A downgrade must not prevent moving or deleting
  // existing artwork, typing into it or backing up the original document.
  const edit:typeof applyEdit=(patch,...args)=>{
    for(const next of patch.pages??[]){
      const old=p.pages.find(v=>v.id===next.id)
      if(next.timing!==old?.timing){
        const prior=new Set(getSceneAccess(old?.timing))
        const key=getSceneAccess(next.timing).find(k=>!prior.has(k)&&!rights.enabled(k))
        if(key&&!rights.requireAccess(key))return
      }
      if(!next.layers||next.layers===old?.layers)continue
      for(const l of next.layers){
        const prev=old?.layers?.find(v=>v.id===l.id)
        if(prev===l)continue
        if(prev&&old){
          const field=prev.runs!==l.runs&&prev.field&&prev.field===l.field?prev.field:undefined
          const key=blockedEditKey(field?{...prev,en:old.en[field],fr:old.fr[field]}:prev,
            field?{...l,en:next.en[field],fr:next.fr[field]}:l,rights)
          if(key&&!rights.requireAccess(key))return
        }
        const changed=!prev||l.elementId!==prev.elementId||l.libraryItem!==prev.libraryItem||l.libraryPack!==prev.libraryPack
        const motion=!prev||l.entrance!==prev.entrance||(l.motion!==prev.motion&&JSON.stringify(l.motion)!==JSON.stringify(prev.motion))
        if(!changed&&!motion)continue
        const key=changed?blockedLayerKey([l],rights):getMotionAccess(l).find(k=>!rights.enabled(k))
        if(key&&!rights.requireAccess(key))return
      }
    }
    return applyEdit(patch,...args)
  }
  const change = (patch: Partial<Page>, record = true, group?: symbol) =>
    edit({ pages: p.pages.map((a, j) => (j === i ? { ...a, ...patch } : a)) }, record, group)
  const [target, setTarget] = useState<Target | null>(null)
  // The preview stays outside the saved project and undo stack. Always reflow
  // from the original so exploring several sizes cannot accumulate changes.
  const candidate = React.useMemo(() => {
    if (!drawer || tool !== 'Resize' || !target) return p
    return {
      ...p,
      ...target,
      pages: target.format === p.format ? p.pages : p.pages.map(
        (page) => reflowEditorial(page, p.format, target.format) ?? collection?.reflow(page, p.format, target.format) ?? page,
      ),
    }
  }, [drawer, tool, target, p, collection])
  const selectTool = (t: Tool) => {
    if(t==='Templates'&&!rights.enabled('tool.templates'))return plan('Template gallery · '+rights.unlock('tool.templates'))
    if (t === 'Resize'||t === 'Templates') tell('')
    if (t === 'Resize') {
      setTarget({ platform: targetOf(p), format: p.format })
    }
    choose(t)
    open(true)
  }
  const persistCopy = (doc:Project) => request<Summary>('/'+doc.id,{
    method:'PUT',body:JSON.stringify(doc),headers:{'Content-Type':'application/json'},
  })
  async function switchTo(doc: Project, next?: View, wizard=false, create?:()=>boolean, initialTool?:'Caption') {
    if(!doc.revision){
      const key=blockedLayerKey(doc.pages.flatMap(pg=>pg.layers??[]),rights)??doc.pages.flatMap(pg=>getSceneAccess(pg.timing)).find(k=>!rights.enabled(k))
      if(key&&!rights.requireAccess(key))return
    }
    const projectLimit=rights.projectLimit(doc)
    if(wizard && doc.pages.length>projectLimit)throw Error(rights.fr?'Trop de pages pour cette offre.':'This format exceeds the current page limit.')
    if(!doc.revision && doc.pages.length>projectLimit && rights.matrix) return plan('Page limit · '+projectLimit)
    try {
      await save()
      if(create){
        if(!create() || workspace!==localNamespace() || doc.revision)throw Error('Starter no longer available')
        const meta=await persistCopy(doc)
        if(workspace!==localNamespace())return
        doc={...doc,...meta}
      }
      // The same project can be reopened from Home without a document reload.
      // Restore its last page before the initial selection can replace it.
      opened.current = ''
      replace(doc)
      if(next)go(next,initialTool)
      else open(false)
      select(next === 'motion' && !doc.revision && doc.pages[0].edition === 'film' ? 1 : 0)
    } catch (e) {
      if(wizard)throw e
      notify(errMsg(e))
    }
  }
  function applyBrand(b: Brand, all: boolean, includeOverrides: boolean, coloursOnly=false) {
    if (!rights.can('projects.write')) return
    let protectedKit = false
    const pages = p.pages.map((v, j) => {
      if (all ? v.ownTheme && !includeOverrides : j !== i) return v
      if (brandLocked(v)) {
        protectedKit = true
        return v
      }
      const recoloured = pageColours(v, b)
      return { ...(coloursOnly ? recoloured : withBrand(recoloured, b)), ownTheme: all ? undefined : true }
    })
    if (new Blob([JSON.stringify({ ...p, pages })]).size > 16 * 1024 * 1024)
      return notify('Try a smaller logo or apply to just one page.')
    if (protectedKit) {
      const applied = pages.some((page, j) => page !== p.pages[j])
      if (applied) {
        edit({ pages })
        open(false)
      }
      return notify(p.locale === 'fr'
        ? 'Les pages avec des éléments de marque verrouillés gardent leur thème.'
        : 'Pages with locked brand elements keep their theme.')
    }
    edit({ pages })
    open(false)
    if(coloursOnly) {
      const count=pages.filter((v,index)=>v!==p.pages[index]).length
      return notify(rights.fr?'Pages recolorées · '+count+' / '+pages.length:'Colours applied · '+count+' / '+pages.length)
    }
    notify(
      all
        ? pages.some((page) => page.ownTheme)
          ? 'Page overrides preserved.'
          : 'Theme applied to all pages.'
        : 'This page now has its own theme.',
    )
  }
  function applyPage(next: Page) {
    if (!rights.enabled('tool.templates')) return plan('Template gallery · ' + rights.unlock('tool.templates'))
    const key = 'background.' + next.style
    if (next.style !== 12 && !rights.enabled(key)) return plan('Background · ' + rights.unlock(key))
    const timing=pageTemplateTiming(pg,next)
    if(timing===null){
      notify(rights.fr?'Choisissez une scène sans clip vidéo pour utiliser ce modèle.':'Choose a scene without a video clip to use this template.')
      return
    }
    const pages = p.pages.map((page,n) => n === i ? {
      ...next, id:pg.id, duration:pg.duration, timing,
    } : page)
    if (new Blob([JSON.stringify({ ...p, pages })]).size > 16 * 1024 * 1024) {
      notify('This template would exceed the project size limit. Choose a smaller page.')
      return
    }
    edit({pages})
    open(false)
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        modal === 'plan' ||
        !['canvas','write','motion','publish'].includes(view) ||
        document.querySelector('dialog[open]')
      )
        return
      if (e.key === 'Escape') {
        if (!busy) {
          show('')
          open(false)
        }
        return
      }
      if (!e.ctrlKey && !e.metaKey) return
      if (e.key.toLowerCase() === 's') {
        e.preventDefault()
        void save()
          .then(() => notify(projectSaveMessage(p.id, p.locale === 'fr')))
          .catch((e) => notify(errMsg(e)))
      } else if (
        e.key.toLowerCase() === 'z' &&
        !(
          e.target instanceof HTMLElement &&
          (e.target.isContentEditable || e.target.matches('input,textarea,select'))
        )
      ) {
        e.preventDefault()
        e.shiftKey ? redo() : undo()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  async function download() {
    if (busy || (mode === 'mp4' && (!mp4.ready || !output.valid))) return
    if (restricted(mode)) return plan('Choose a single image or editable project to export for free.')
    warn('')
    loading('Preparing…')
    const controller = mode === 'mp4' && mp4.check?.plan
      ? videoJob.start(p.id, p.name, output.filename, p.pages.length, mp4.check.plan.result) : null
    let encoded: Blob | undefined
    const cancelled = lang === 'fr' ? 'Export annulé. Votre création reste disponible.' : 'Export cancelled. Your design is still here.'
    function failed(reason: string) {
      if (controller && !controller.running()) return
      controller?.fail(reason)
      if (!controller || !videoJob.hidden.current) warn(reason)
    }
    try {
      const out = mode === 'verso'
        ? await (await import('../features/projects/portable')).downloadBackup(p)
        : await deliver(controller ? output.film : p, i, mode, loading, rights.plan, controller?.signal,
            controller ? {filename: output.filename, options: output.options, scale: output.scale, frame: controller.frame,
              encoded: blob => { encoded = blob }} : undefined)
      if (controller && !controller.running()) return
      if (out === 'cancelled') return failed(cancelled)
      let receipt
      if (desktop && controller && out === 'saved') {
        try {
          receipt = await takeVideoReceipt()
        } catch {
          return failed(lang === 'fr'
            ? 'Impossible de confirmer la vidéo. Vérifiez le dossier choisi.'
            : 'Could not confirm the saved video. Check the selected folder.')
        }
        if (!controller.running()) return
      }
      if (!controller || !videoJob.hidden.current) show('')
      if (controller && out === 'saved') controller.finish(desktop ? undefined : encoded, receipt)
      else {
        if (controller) videoJob.clear()
        notify(out === 'shared'
          ? lang === 'fr' ? 'Partage demandé' : 'Share requested'
          : lang === 'fr' ? 'Export prêt' : 'Export ready')
      }
    } catch (e) {
      if (controller?.running() && !controller.signal.aborted) refreshMedia(n => n + 1)
      failed(controller?.signal.aborted ? cancelled : errMsg(e))
    } finally {
      controller?.release()
      loading('')
    }
  }
  // Some templates use editable cover layers above the page background.
  // Hide those layers reversibly so a selected background is immediately visible.
  const coverOf = (page: Page) =>
    page.layers?.find(
      (l) =>
        ((l.id === 'photograph' && l.kind === 'image') || (l.id === 'paper' && l.kind === 'box')) &&
        !l.angle &&
        (l.x ?? 0) === 0 &&
        (l.y ?? 0) === 0 &&
        l.w === 1 &&
        l.h === 1,
    )
  const cover = coverOf(pg)
  function backdrop(page: Page, visible = false): Partial<Page> {
    const cleaned = withoutMotif(page)
    const prepared = { ...page, ...cleaned }
    const cover = coverOf(prepared)
    return cover
      ? {
          layers: prepared.layers?.map((l) =>
            l === cover || l.id === 'wash' ? { ...l, hidden: !visible, hiddenBy: undefined } : l,
          ),
        }
      : cleaned
  }
  const solidPaint = (page: Page, fill: string): Page => {
    const theme = page.brand ?? neutral
    const light = contrast(fill, theme.ink) >= contrast(fill, theme.paper)
    return {
      ...page,
      ...backdrop(page),
      fill,
      light,
      style: 12,
      picture: '',
      background: undefined,
      shade: 0,
    }
  }
  const applyBackgroundPhoto = (src: string) => change({...backdrop(pg),picture:src,background:undefined,shade:38})
  function colors() {
    return (
      <>
        <div className="switch">
          {[false, true].map((v) => (
            <button
              key={String(v)}
              className={pg.light === v ? 'on' : ''}
              onClick={() => change({ light: v, fill: undefined })}
            >
              {v ? <Sun /> : <Moon />}
              {v ? 'Light' : 'Dark'}
            </button>
          ))}
        </div>
        {pg.brand ? (
          <label className="kit-accent">
            Accent
            <input
              aria-label="Page accent"
              type="color"
              value={pg.brand.accent}
              onChange={(e) => change({ brand: { ...chosen, accent: e.target.value } })}
            />
            <button onClick={() => selectTool('Brand')}>Edit theme</button>
          </label>
        ) : (
          <div className="swatches">
            Accent{' '}
            {Object.entries(accents).map(([k, v]) => (
              <button
                key={k}
                title={k}
                aria-label={k}
                style={{ background: v }}
                onClick={() => change({ accent: k as Page['accent'] })}
              >
                {pg.accent === k && <Check />}
              </button>
            ))}
          </div>
        )}
      </>
    )
  }
  async function takeFile(file: File) {
    try {
      change({ ...backdrop(pg), picture: await photo(file), background: undefined })
    } catch (e) {
      notify(errMsg(e))
    }
  }

  function panel(which: Tool = tool) {
    switch (which) {
      case 'Brand':
        return (
          <BrandPanel
            hasOverrides={p.pages.some((page) => page.ownTheme)}
            key={pg.id}
            kits={kits}
            page={pg}
            format={p.format}
            locale={p.locale}
            notify={notify}
            apply={applyBrand}
          />
        )
      case 'Packs':
        if (!rights.enabled('packs')) return null
        return (
          <PackPanel
            kits={kits}
            notify={notify}
            apply={(background) => {
              if (
                new Blob([
                  JSON.stringify({
                    ...p,
                    pages: p.pages.map((v, j) => (i === j ? { ...v, picture: '', background } : v)),
                  }),
                ]).size >
                16 * 1024 * 1024
              )
                return notify('Choose a smaller background for this project.')
              change({ ...backdrop(pg), background, picture: '', shade: 30 })
              open(false)
            }}
          />
        )
      case 'Templates':
        return (
          <React.Suspense fallback={<small role="status">{rights.fr?'Chargement…':'Loading…'}</small>}>
            <PageLayouts key={pg.id} kind={templateKind} format={p.format} locale={p.locale} duration={pg.duration}
              plan={()=>plan()} blank={()=>applyPage(blankPage(kits.data.brand ?? neutral))} apply={applyPage} />
          </React.Suspense>
        )
      case 'Backgrounds': {
        const coverControls=cover&&(
              <div className="cover-switch">
                <span>
                  {cover.hidden
                    ? 'Template cover hidden'
                    : 'New backgrounds will hide the template cover.'}
                </span>
                <button onClick={() => change(backdrop(pg, !!cover.hidden))}>
                  {cover.hidden ? 'Restore cover' : 'Hide cover'}
                </button>
              </div>
            )
        const colourControls=<>
            <PaintField
              name="Page colour"
              value={pg.style === 12 && !pg.picture && !pg.background ? pg.fill : undefined}
              clear={() => change({fill:undefined, light:true})}
              palette={[chosen.ink, chosen.paper, chosen.accent]}
              change={(fill) => change(solidPaint(pg, fill))}
            />
            <button className="lineBtn" type="button" onClick={() =>
              change({...backdrop(pg), style:12, light:true, fill:undefined, picture:'', background:undefined, shade:0})
            }>
              {rights.fr ? 'Sans couleur · papier par défaut' : 'No colour · default paper'}
            </button>
            {p.pages.length > 1 && pg.fill && pg.style === 12 && !pg.picture && !pg.background && (
              <button
                className="lineBtn"
                onClick={() => {
                  edit({ pages: p.pages.map((v) => solidPaint(v, pg.fill!)) })
                  notify('Background applied to all pages. Undo to restore.')
                }}
              >
                <Copy />
                Apply colour to all {p.pages.length} pages
              </button>
            )}
        </>
        const studio=(query='',compact=false)=><BackgroundStudio
          key={pg.id} patternView={patternView} page={pg} locale={lang} format={p.format}
          change={change} prepare={()=>backdrop(pg)} colours={colors()} compact={compact} query={query}/>
        if(view==='canvas'&&wideEditor&&p.contentType==='poster'&&!p.mockup){
          return <BackgroundShelf key={pg.id} fr={rights.fr} colour={colourControls}
            patterns={query=>studio(query,true)} photos={collection?.photos} currentPhoto={pg.picture}
            choosePhoto={applyBackgroundPhoto} openPhoto={()=>selectTool('Photo')}
            openPacks={rights.enabled('packs')?()=>selectTool('Packs'):undefined}
            sourceNote={<>{coverControls}{pg.background&&<small>{rights.fr?'De votre bibliothèque':'From your library'} · {pg.background.name}</small>}</>}/>
        }
        return (
          <>
            {coverControls}{colourControls}
            <button className="lineBtn" onClick={() => selectTool('Photo')}>
              <ImagePlus />Photo backgrounds
            </button>
            {rights.enabled('packs') && <button title="Packs" className="lineBtn" onClick={() => selectTool('Packs')}>
              <PackageOpen />My background packs
            </button>}
            {pg.background && <small>From your library · {pg.background.name}</small>}
            {studio()}
          </>
        )
      }
      case 'Photo':
        return (
          <>
            <button
              className="lineBtn"
              onClick={() =>
                setPick({
                  online: true,
                  choose: (url) => {
                    creditedEdit({
                      pages: p.pages.map((page, index) =>
                        index === i
                          ? {
                              ...page,
                              ...backdrop(page),
                              picture: url,
                              background: undefined,
                              shade: 38,
                            }
                          : page,
                      ),
                    })
                    open(false)
                  },
                })
              }
            >
              <ImagePlus />
              Find free images
            </button>
            <label className="drop">
              <ImagePlus />
              Add a photo
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(e) => {
                  if (e.target.files?.[0]) void takeFile(e.target.files[0])
                  e.target.value = ''
                }}
              />
            </label>
            <small>
              Use a photo behind your layers. To replace an existing image, select it on the canvas.
            </small>
            <div className="gallery">
              {collection?.photos.map(([name, src]) => (
                <button
                  className="tile"
                  key={name}
                  onClick={()=>applyBackgroundPhoto(src)}
                >
                  <img src={src} alt="" />
                  <span>{name}</span>
                </button>
              ))}
            </div>
            {pg.picture && (
              <>
                <img className="photoPreview" src={pg.picture} alt="Page background" />
                <PhotoAdjustments page={pg} format={p.format} locale={lang} change={change} />
                {colors()}
                <button className="lineBtn" onClick={() => change({ picture: '' })}>
                  <Trash2 />
                  Remove photo
                </button>
              </>
            )}
          </>
        )
      case 'Resize':
        return target && (
          <PlatformSettings
            locale={lang}
            value={target}
            set={setTarget}
            duplicate={rights.can('projects.write')&&!p.videoProject&&!p.mockup?()=>show('resize-copy'):undefined}
            pages={p.pages.length}
            apply={() => {
              if (target.format !== p.format || p.platform !== target.platform)
                edit({ ...target, presetVersion, pages: candidate.pages })
              open(false)
            }}
          />
        )
      case 'Caption':
        return (
          <PostCopy
            key={pg.id + lang}
            page={pg}
            project={p}
            change={change}
            edit={edit}
            notify={notify}
          />
        )
    }
  }
  const openTool = (t: Tool | 'Projects') => {
    if (t === 'Projects') {
      void save()
        .then(() => go('projects'))
        .catch((e) => notify(errMsg(e)))
      return
    }
    selectTool(t)
  }
  const beginDestination=useOperation(workspace,route,rights.plan,rights.can('projects.read'),rights.can('projects.write'),rights.can('assets.read'),JSON.stringify(rights.matrix),JSON.stringify(rights.licences))
  const editTarget:EditTarget=async(doc,index,guard,change,mode='edit')=>{
    const active=beginDestination()
    if(!rights.can('projects.write')||!rights.can('projects.read')||!rights.can('assets.read'))throw Error()
    await save()
    active();guard()
    const base=await request<Project>('/'+encodeURIComponent(doc.id))
    active();guard()
    const page=base.pages[index]
    if(localNamespace()!==workspace||readTrash(workspace)?.includes(doc.id)!==false||
       base.id!==doc.id||base.revision!==doc.revision||base.videoProject||base.contentType==='video'||
       !page||page.id!==doc.pages[index]?.id||base.pages.length>rights.projectLimit(base))throw Error()
    const {pages,imageSources}=change(base)
    if(pages.some(pg=>stack(pg).length>64)||(imageSources?.length??0)>128||
       new Blob([JSON.stringify({...base,pages,imageSources})]).size>16*1024*1024)throw Error()
    if(mode==='copy'){
      // Use the same validated independent project/media copy as Duplicate
      // and Resize. No old review comments or approvals apply to this new
      // branded output. Persist only the new ID, never edit the source.
      const { independentCopy }=await import('../features/projects/independentCopy')
      const check=()=>{
        active();guard()
        if(localNamespace()!==workspace||readTrash(workspace)?.includes(base.id)!==false)throw Error()
      }
      check()
      const copy=await independentCopy({...base,pages,imageSources,reviewComments:undefined},
        rights,rights.fr?'Copie de marque':'Brand copy',check,async candidate=>{
          check()
          // Media staging can take time. Verify the preview's exact saved
          // source is still current before committing the independent copy.
          const current=await request<Project>('/'+encodeURIComponent(base.id))
          check()
          if(current.id!==base.id||current.revision!==base.revision||
            current.pages[index]?.id!==base.pages[index]?.id||current.videoProject||current.contentType==='video')throw Error()
          return persistCopy(candidate)
        })
      check()
      replace(copy)
      opened.current=copy.id
      window.dispatchEvent(new Event('studio:projectschange'))
    }else{
      openWithEdit(base,{pages,imageSources})
      opened.current=base.id
    }
    select(index)
    go('canvas')
    open(false)
  }
  async function placeImage({doc,index,layer,source,credit}:Placement,guard:()=>void){
    const denied=blockedLayerKey([layer],rights)
    if(denied&&!rights.requireAccess(denied))return
    await editTarget(doc,index,guard,base=>{
      const page=base.pages[index]
      const credited=credit?addCredit(page,text=>text.includes(credit)?text:[text,credit].filter(Boolean).join('\n\n')):page
      const pages=base.pages.map((old,n)=>n===index?{...credited,layers:[layer,...stack(page)]}:old)
      const imageSources=source?[...(base.imageSources??[]).filter(s=>s.working!==source.working),source]:base.imageSources
      return {pages,imageSources}
    })
  }
  const openPro = (doc: Project) =>
    void switchTo(doc, doc.videoProject || doc.contentType==='video' || ['film', 'running'].includes(doc.pages[0].edition || '') ? 'motion' : 'canvas')
  const windows = desktop ? (
    <WindowControls fr={accountLanguage === 'fr'} host={desktopWindow} save={save} busy={!!busy} warn={notify} />
  ) : null
  const media = (choose?: (url: string) => void, target?: 'Saved' | 'Layer') =>
    setPick({ choose, tab: target === 'Saved' ? target : undefined, layer: target === 'Layer' })
  const pickedPhoto = useRef<{ sourceImage?:ImageSource;url: string; credit: string; libraryPack?: Layer['libraryPack']; libraryItem?: string } | null>(null)
  const beginPhoto=useOperation(workspace,p.id,p.pages[selected]?.id,route,rights.plan,rights.can('assets.read'),rights.can('projects.write'))
  const useImage = async (source: string, credit = '', libraryPack?: Layer['libraryPack'], libraryItem?:string,sourceImage?:ImageSource) => {
    try {
      const guard=beginPhoto()
      const url = (pick?.layer || !pick?.choose) && validLayerPhoto(source) ? source : await jpegSource(source)
      if(sourceImage&&url!==source)sourceImage={...sourceImage,working:await (await import('../features/projects/dependencies')).workingHash(url)}
      guard()
      if (pick?.choose) {
        pickedPhoto.current = credit || libraryPack || libraryItem || sourceImage ? { sourceImage,url, credit, libraryPack, libraryItem } : null
        pick.choose(url)
      } else {
        const page = blankPage(kits.data.brand ?? neutral)
        page.layers = [
          { kind: 'image', id: 'photograph', w: 1, h: 1, x: 0, y: 0, photo: url, name: 'Photograph', libraryPack, libraryItem },
        ]
        page.en.caption = page.fr.caption = credit
        openPro({
          ...createProject(),
          locale: access.status.localOrganisation?.locale ?? access.status.workspace?.organisation?.locale ?? 'en',
          pages: [page], name: 'Photo post',...(sourceImage?{imageSources:[sourceImage]}:{}),
        })
      }
    } catch (e) {
      notify(errMsg(e))
    }
  }
  const beginImport=useOperation(workspace,p.id,route,rights.plan,JSON.stringify(rights.matrix),JSON.stringify(rights.licences))
  const importFile = async (file:File, result?:Extract<Awaited<ReturnType<typeof import('../features/projects/verso').readProject>>,{kind:'visual'}>, privateCopy=false, parentGuard?:()=>void) => {
    const active=beginImport()
    const guard=()=>{active();parentGuard?.();if(workspace!==localNamespace())throw Error("Workspace changed")}
    try {
      if(result){
        const backup=await (await import('../features/projects/portable')).prepareRestore(result)
        guard()
        const copy=backup.project
        if(privateCopy){copy.ownerRestricted=true;for(const page of copy.pages)page.edition='account-brand'}
        const key=blockedLayerKey(copy.pages.flatMap(pg=>pg.layers??[]),rights)??copy.pages.flatMap(pg=>getSceneAccess(pg.timing)).find(k=>!rights.enabled(k))
        if(key&&!rights.requireAccess(key))return
        if (rights.matrix && copy.pages.length > rights.projectLimit(copy)) return plan('Page limit · '+rights.projectLimit(copy))
        await (await import('../features/projects/portable')).checkPictures(copy)
        guard()
        await save()
        const persist = () => persistCopy(copy)
        if(workspace!==localNamespace())throw Error('Workspace changed')
        const meta = await backup.restore(persist,guard)
        guard()
        openPro({ ...copy, ...meta })
      } else await useImage(await photo(file, 'layer'))
    } catch (e) {
      if(parentGuard)throw e
      notify(errMsg(e))
    }
  }
  const creditedEdit: EditorProps['edit'] = (patch, remember, group) => {
    const selected = pickedPhoto.current
    if (selected && patch.pages) {
      const { credit, url, libraryPack, libraryItem } = selected
      patch = {
        ...patch,
        pages: patch.pages.map((page) => {
          if (
            page.picture !== url &&
            page.background?.src !== url &&
            !page.layers?.some((l) => l.photo === url)
          )
            return page
          pickedPhoto.current = null
          // Keep the source on image layers created through legacy URL-only
          // callbacks. Do not retag an unchanged photo elsewhere in a design.
          if ((libraryPack||libraryItem) && page.layers) {
            const prior = p.pages.find(pg => pg.id === page.id)
            page = { ...page, layers: page.layers.map(l => l.photo === url &&
              !prior?.layers?.some(old => old.id === l.id && old.photo === url)
              ? { ...l, libraryPack, libraryItem } : l) }
          }
          if (!credit) return page
          const add = (value: string) =>
            value.includes(credit) ? value : [value, credit].filter(Boolean).join('\n\n')
          return addCredit(page, add)
        }),
      }
    }
    if(selected?.sourceImage&&!pickedPhoto.current){
      const entry=selected.sourceImage
      patch={...patch,imageSources:[...(p.imageSources??[]).filter(s=>s.working!==entry.working),entry].slice(-128)}
    }
    edit(patch, remember, group)
  }
  const common: EditorProps = {
    workspaceKey: workspace,
    audioSync,
    target: editorTarget,
    lastRevision,
    reloadProject: doc => {
      replace(doc)
      select(0)
      open(false)
    },
    browserStorage: !native && workspace === profileKeys.device && !access.status.accountEnabled &&
      !access.status.configured && !access.status.matrix && !access.status.signedIn
      ? () => show('browser-drafts') : undefined,
    signedIn: access.status.signedIn,
    projectSync: access.status.projectSync && can('projects.sync'),
    accountEmail: access.status.localProfile?.email ?? access.status.email,
    organisationName: access.status.localOrganisation?.name ?? access.status.workspace?.organisation?.name,
    accountSettings: () => plan(),
    workflow: view==='motion'?'video':view==='write'||view==='publish'?view:'design',
    write: () => go('write'),
    publish: () => go('publish'),
    queueAvailable: features.planner && can('jobs.write'),
    exportAs: format => {
      if (rendering) {videoJob.minimize(false); show('export'); return}
      if (videoJob.job) videoJob.minimize(true)
      if(format==='share')return show('share')
      if (!hasFormat(format)) return
      if(restricted(format)) return plan(rights.matrix ? 'Available plans · '+rights.exportPlans(format,p.pages.length) : 'Choose a plan that includes this format.')
      if(p.contentType==='poster'&&p.pages.length===1&&view!=='motion'&&['png','jpg','webp','pdf'].includes(format)){
        kind(format)
        return show('poster')
      }
      kind(format)
      warn('')
      output.reset()
      show('export')
    },
    inVideo: view === 'motion',
    p: candidate,
    i,
    select,
    edit: creditedEdit,
    save,
    undo,
    redo,
    canUndo,
    canRedo,
    cancelEdit,
    home: () => {
      void save()
        .then(() => go('home'))
        .catch((e) => notify(errMsg(e)))
    },
    openTool,
    exportDesign: () => {
      if (rendering) {videoJob.minimize(false); show('export'); return}
      if (videoJob.job) videoJob.minimize(true)
      if(p.contentType==='poster'&&p.pages.length===1&&view!=='motion'){
        kind('png')
        return show('poster')
      }
      if (view === 'motion' && features.video && !restricted('mp4')) kind('mp4')
      else if (mode === 'mp4') kind('png')
      warn('')
      output.reset()
      show('export')
    },
    dueCount,
    schedule: () => { if (features.planner && can('jobs.write')) { preferNetwork(''); setPreviewProfile(undefined); setManualCopy(undefined); show('planner') } },
    scheduleFor: (network,styles,profile) => { if (features.planner && can('jobs.write')) { preferNetwork(network); setPreviewProfile(profile); setManualCopy(styles); show('planner') } },
    windows,
    notify,
    media,
    onlineImage: (choose, target) => setPick({ online: true, choose, layer: target === 'Layer' }),
    currentPlan: access.current,
    motion: () => go('motion'),
    canvas: () => go('canvas'),
  }
  const inlineTool = view === 'canvas' && wideEditor && drawer && !pick &&
    (tool === 'Backgrounds' || tool === 'Photo' || tool === 'Packs' || tool === 'Brand')
  if (!ready) return <div className="boot">Opening Verso…</div>
  const videoSettings = mode === 'mp4' && !restricted('mp4')
  const exportSummary = modal === 'export' && (
    <small>
      {fmt[0]} × {fmt[1]} px · {p.pages.length} {videoDialog ? (lang === 'fr' ? 'scène' : 'scene') : 'page'}{p.pages.length !== 1 && 's'}
      {videoDialog && ' · ' + runtime(p)} · {lang.toUpperCase()}
    </small>
  )
  const exportFormats = (
    <ExportFormats project={p} page={i} kind={mode} busy={!!busy} reflow={collection?.reflow}
      motion={view === 'motion'} restricted={restricted} explain={plan}
      select={next => { kind(next); warn('') }} />
  )

  return (
    <PolicyContext.Provider value={rights}>
      <BackupTimer workspace={workspace}/>
      <OfflinePinTimer workspace={workspace} status={access.status} ready={ready}/>
      <PlanLocks item={blocked} close={()=>lock('')} access={access} save={save}/>
      <LayoutScope.Provider value={workspace}><TemplateColourProvider key={workspace} workspace={workspace} kits={kits} notify={notify}>
      <Spellcheck key={'proof-' + workspace} workspace={workspace} locale={lang} fr={rights.fr} />
      {view === 'write' ? (
        <Manuscript key={p.id} x={common} plan={()=>plan()} openDoc={openPro} brand={kits.data.brand} />
      ) : view === 'publish' ? (
        <Publication key={p.id} x={common} />
      ) : view === 'canvas' ? (
        <CanvasView {...common} sheetOpen={drawer && !pick && !inlineTool} sizing={drawer && tool === 'Resize'}
          closeBrowser={() => open(false)}
          brandBrowser={inlineTool && tool==='Brand'}
          browser={inlineTool && (tool==='Brand'?panel():<section className="tool-sheet canvas-browser" aria-label={rights.fr?'Arrière-plans':'Backgrounds'}>
            <header>
              <button type="button" title={rights.fr?'Retour aux calques':'Back to layers'} onClick={()=>open(false)}>←</button>
              <h2>{rights.fr?'Arrière-plans':'Backgrounds'}</h2>
              <button type="button" aria-label={rights.fr?'Fermer':'Close tools'} onClick={()=>open(false)}>×</button>
            </header>
            {!(tool==='Backgrounds'&&p.contentType==='poster'&&!p.mockup)&&<nav aria-label={rights.fr?'Source':'Source'}>
              {(['Backgrounds','Photo','Packs'] as const).map((id,n)=>
                (id!=='Packs'||rights.enabled('packs'))&&<button type="button" key={id} aria-pressed={tool===id} onClick={()=>selectTool(id)}>
                  {(rights.fr?['Couleur et motifs','Photos','Packs']:['Colour & patterns','Photos','Packs'])[n]}
                </button>)}
            </nav>}
            <div className="tool-body">{panel()}</div>
            {note&&<div role="status" className="tool-feedback">{note}</div>}
          </section>)} />
      ) : view === 'motion' ? (
        <MotionView {...common} mediaRevision={mediaRevision} sheetOpen={drawer && !pick} />
      ) : (
        <Workspace
          key={workspace}
          {...common}
          media={media}
          workspace={workspace}
          renamed={renamed}
          previewOf={rights.can('projects.read') ? previewOf : undefined}
          kits={kits}
          account={() => plan()}
          go={go}
          importFile={importFile}
          open={openPro}
          openCaption={doc=>{void switchTo(doc,'canvas',false,undefined,'Caption')}}
          placeImage={placeImage}
          editTarget={editTarget}
          createStarter={(doc,available)=>switchTo(doc,doc.videoProject?'motion':'canvas',true,available)}
          openDraft={doc=>switchTo(doc,doc.videoProject?'motion':'canvas',true)}
          write={doc => { void switchTo(doc, 'write') }}
          newVideo={doc => { void switchTo({ ...doc, videoProject: true }, 'motion') }}
          view={view}
          accountLanguage={{value:access.language, change:access.changeLanguage}}
          accountStatus={access.status}
          refreshAccount={access.check}
          previewPlan={access.preview}
          stockSearch={(query, source) => setPick({ online: true, query, source })}
        />
      )}
      {drawer && !pick && !inlineTool && (
        <ToolDrawer
          tool={tool}
          scene={templateKind==='video'}
          close={() => open(false)}
          back={() => selectTool('Backgrounds')}
          page={i + 1}
          message={note}
        >
          {panel()}
        </ToolDrawer>
      )}
      {pick?.online ? (
        <Stock
          initialSource={pick.source}
          initialQuery={pick.query}
          onOffline={() => media(pick.choose, pick.layer ? 'Layer' : undefined)}
          onPick={(url, credit) => useImage(url, credit)}
          close={() => setPick(null)}
        />
      ) : pick ? (
        <MediaPicker
          tab={pick.tab}
          layer={pick.layer}
          workspace={workspace}
          choose={(url, credit, libraryPack, libraryItem, sourceImage) => {
            void useImage(url, credit, libraryPack, libraryItem, sourceImage)
            setPick(null)
          }}
          close={() => setPick(null)}
        />
      ) : null}
      {(browserDrafts || modal === 'browser-drafts') && (
        <BrowserDrafts project={p} replace={replace} save={save} status={status} opened={modal === 'browser-drafts'}
          close={() => show('')} />
      )}
      {modal === 'plan' && <PlanDialog save={save} access={access} close={() => show('')} />}
      {features.planner && modal === 'planner' && can('jobs.write') && (
        <Planner
          preferredNetwork={preferredNetwork || undefined}
          manualCopy={manualCopy}
          previewProfile={previewProfile}
          previewAuthor={common.organisationName || pg.brand?.name}
          previewAvatar={pg.brand?.logo}
          saveSource={async () => {
            await save()
            return { projectId: p.id, pageId: pg.id, revision: lastRevision() }
          }}
          allowAutomatic={can('jobs.publish')}
          close={() => {setPreviewProfile(undefined);setManualCopy(undefined);show('')}}
          name={p.name}
          editorialNote={editorialNotice(pg, p.locale)}
          caption={copy.caption}
          channelCaptions={pg.channelCaptions?.[lang]}
          locale={lang}
          alt={copy.alt}
          image={() => jpeg(p, i, rights.plan)}
        />
      )}
      {['canvas','write','motion'].includes(view)&&!modal&&<RecoveryPrompt key={workspace+p.id} source={p} open={openPro} persist={persistCopy}/>}
      {modal==='resize-copy'&&target&&<ResizeCopy p={candidate} source={p} close={()=>show('')} save={async(draft)=>{
        const guard=beginDestination()
        await save()
        guard()
        const {independentCopy}=await import('../features/projects/independentCopy')
        const [w,h]=formatInfo(draft.format)
        const doc=await independentCopy({...draft,presetVersion},rights,w+' × '+h,guard,persistCopy)
        guard()
        show('')
        open(false)
        openPro(doc)
      }}/>}
      {(modal==='poster'||modal==='share')&&<PosterOutput key={p.id} p={p} i={i} initial={modal==='share'?'share':mode}
        close={()=>show('')} notify={notify} advanced={()=>{warn('');show('export')}}/>}
      {modal === 'export' && (
        <dialog
          ref={exportPanel}
          className={'dialog export-design' + (mode === 'mp4' || rendering ? ' export-video' : '')}
          aria-labelledby={mp4.check?.missing ? 'video-source-title' : undefined}
          aria-label={rendering ? (lang === 'fr' ? 'Exportation de la vidéo' : 'Exporting video') : exportHeading}
          aria-busy={!!busy}
          onCancel={(e) => {
            e.preventDefault()
            e.stopPropagation()
            if (rendering) { videoJob.minimize(true); show('') }
            else if (!busy) show('')
          }}
          onClick={(e) => {
            if (busy || e.target !== e.currentTarget) return
            const box = e.currentTarget.getBoundingClientRect()
            if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
              show('')
          }}
        >
          {rendering ? <RenderProgress job={rendering} fr={lang === 'fr'} message={busy} cancel={videoJob.cancel}
            background={() => {videoJob.minimize(true); show('')}} /> :
            mp4.check?.missing ? <MissingMedia project={p} source={mp4.check.missing} workspace={workspace}
            formats={() => {warn(''); kind('png')}} back={() => show('')} restored={() => {warn(''); refreshMedia(n => n + 1)}} /> : <>
          <div className="section">
            <h2>{exportHeading}</h2>
            <button disabled={!!busy} title="Close export" onClick={() => show('')}>
              <X />
            </button>
          </div>
          {videoSettings ? <VideoSummary id={p.id} name={p.name}>{exportSummary}</VideoSummary> : exportSummary}
          <ExportFontWarning project={p} page={i} mode={mode} busy={!!busy} />
          {!videoSettings && exportFormats}
          {mode === 'mp4' && !restricted('mp4') && (
            <>
            <VideoOutput formats={exportFormats} encoder={mp4.check?.plan?.result.encoder} output={output} busy={!!busy} />
            <VideoCheck video={mp4} fr={lang === 'fr'} busy={!!busy} edit={scene => {
              if (scene) select(scene - 1)
              go('motion')
            }} />
            </>
          )}
          {mode !== 'verso' && (
            <Watermarks project={p} page={i} current disabled={!!busy} />
          )}
          {mode === 'webp' && <WebHint project={p} />}
          {native && !desktop && mode === 'mp4' && !restricted('mp4') &&
            <RenderedVideo key={p.id} fr={lang === 'fr'} busy={!!busy} loading={loading}
              done={message => {show('');notify(message)}} />}
          {mode === 'verso' && <small className="eq-hint">
            {lang === 'fr'
              ? 'Fichier .verso privé, 256 Mio maximum. Transférez uniquement les médias autorisés. Les polices et les packs privés restent exclus.'
              : 'Private .verso file, up to 256 MiB. Only transfer media you have permission to copy. Font files and private packs stay out.'}
          </small>}
          {error && <p role="alert">{error}</p>}
          {videoSettings ? (
            <footer className="vm-export-footer">
              <Estimate plan={mp4.check?.plan?.result} fr={lang === 'fr'} />
              <button disabled={!!busy} onClick={() => show('')}>{lang === 'fr' ? 'Annuler' : 'Cancel'}</button>
              <button className="vm-primary" disabled={!!busy || !mp4.ready || !output.valid} onClick={download}>
                <FileDown aria-hidden size={16} />{lang === 'fr' ? 'Enregistrer le MP4' : 'Save MP4'}
              </button>
            </footer>
          ) : (
            <button className="gold lineBtn" disabled={!!busy || mode === 'mp4'} onClick={download}>
            {busy ? <LoaderCircle /> : <FileDown />}
            {busy || (mode === 'verso' ? (lang === 'fr' ? 'Enregistrer la sauvegarde' : 'Save backup') : 'Save ' + mode.toUpperCase())}
          </button>
          )}
          </>}
        </dialog>
      )}
      {!modal && <VideoJobStatus session={videoJob} fr={lang === 'fr'} reopen={() => show('export')}/>}
      {note && (
        <div role="status" className="toast">
          {note}
        </div>
      )}
      </TemplateColourProvider></LayoutScope.Provider>
    </PolicyContext.Provider>
  )
}
