import { Recovery, watchErrors } from "./diagnostics/Recovery"
import { features } from './features/release'
import { useDriveBackups } from './features/drive/DriveBackups'
import { BrowserDrafts } from './offline/BrowserDrafts'
import { addCredit, copyForSize } from './copyVariants'
import { PostCopy } from './pro/PostCopy'
import { needsMark, legacyMark, markNotice } from './legacyMarks'
import { editorialNotice, reflowEditorial } from './pro/EditorialData'
import { patterns } from './pro/PatternDesigns'
import { PageLayouts } from './pro/PageLayouts'
import { BackgroundStudio, PhotoAdjustments } from './pro/BackgroundStudio'
import { RenderedVideo } from './features/video/RenderedVideo'
import { BrandPanel, PackPanel } from './Kits'
import { ExportFontWarning } from './fonts/ExportFontWarning'
import { PaintField } from './pro/PaintField'
import { brandLocked, contrast, neutral, withBrand, type Brand } from './brand'
import {policy,PolicyContext} from './Policy'
import { useAccess, PlanDialog } from './features/plans/Billing'
import { stack } from './layers'
import WindowControls from './WindowControls'
import { browserDrafts, desktop, desktopWindow, native } from './platform'
import { createRoot } from 'react-dom/client'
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
  makePage,
  blankPage,
  createProject,
  importProject,
  templates,
  formatInfo,
  accents,
  type Project,
  type Summary,
  type Page,
  type Platform,
  type Format,
  type Locale,
} from './model'
import { photo } from './render'
import { Watermarks } from './pro/Watermarks'
import { deliver, jpeg } from './export'
import { ExportQueue, WebHint } from './ExportQueue'
import { request, useProjects } from './project'
import Planner, { useDueReminders } from './features/planner/Planner'
import './style.css'
import './pro/pro.css'
import './pro/adaptive.css'
import { Landing } from './pro/Landing'
import { Workspace } from './pro/Workspace'
import { LimitedWorkspace } from './pro/LimitedWorkspace'
import { AccountWelcome } from './pro/AccountWelcome'
import { workspaceAccess } from './workspaceAccess'
import { MediaPicker } from './pro/Media'
import { Stock } from './pro/Stock'
import { presetVersion } from './placement'
import { PlatformSettings, targetOf, type Target } from './pro/PlatformPicker'
import { ToolDrawer } from './pro/ToolDrawer'
import { CanvasView } from './pro/CanvasView'
import { MotionView } from './features/video/MotionView'
import { buildDesign, jpegSource } from './pro/catalog'
import type { View, Tool, EditorProps } from './pro/types'
import { localNamespace, projectSaveMessage } from './platform'
import './pro/titlebar.css'
import { installDisplayMode } from './pro/DisplayMode'
import './pro/displayMode.css'
import './editor/commandBar.css'
import './pro/verso.css'
import './editor/workflow.css'
import './editor/studio.css'
import './editor/properties.css'
import { Manuscript, Publication } from './editor/ProjectFlow'
import { Spellcheck } from './features/spelling/Spellcheck'

installDisplayMode()

if (desktop) document.documentElement.dataset.host = 'desktop'
const routes: View[] = [
  'landing',
  'home',
  'projects',
  'templates',
  'brand',
  'media',
  'planner',
  'settings',
  'trash',
  'help',
  'quick',
  'info',
  'packs',
  'canvas',
  'write',
  'publish',
  'motion',
  'create',
  'diagrams',
  'videos',
  'articles',
  'books',
]
// Installed apps open in the workspace, even when an old bookmark or
// the WebView's history points to the public website.
function hostView(view: View): View {
  if (!features.articles && (view === 'articles' || view === 'books')) return 'create'
  if (!features.video && (view === 'motion' || view === 'videos')) return 'canvas'
  if ((!features.packs && view === 'packs') || (!features.planner && view === 'planner')) return 'home'
  if (browserDrafts && view === 'landing') return 'canvas'
  return native && view === 'landing' ? 'home' : view
}
function readView(): View {
  const key = location.hash.slice(1)
  // Earlier bookmarks and native quick-start now land in the same canvas.
  if (key === 'advanced') return 'canvas'
  if (routes.includes(key as View)) return hostView(key as View)
  return new URLSearchParams(location.search).get('start') === 'post' ? 'canvas' : hostView('landing')
}

const previews = templates.map((_, i) => makePage(i))
const types = [
  ['png', 'PNG', 'Current page'],
  ['jpg', 'JPEG', 'Current page'],
  ['webp', 'WebP', 'Current page'],
  ['pdf', 'PDF document', 'All pages'],
  ['zip', 'PNG + JPEG carousel', 'ZIP · images, copy and manifest'],
  ...(features.video ? [['mp4', 'MP4 motion', 'All pages · optional audio']] : []),
  ['json', 'Editable project', 'JSON · all pages'],
  ['ewstudio', 'Portable backup', 'Design + original clips and audio'],
]
const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Could not complete that action.')
function Verso() {
  const access = useAccess()
  const can = workspaceAccess(access.status)
  const [welcome, showWelcome] = useState(!location.hash && !new URLSearchParams(location.search).has('start'))
  // Mount project tools (including autosave and keyboard commands) only after
  // the account has been identified and the server has granted editor access.
  if (!access.loaded) return <div className="boot">Opening Verso…</div>
  const { accountEnabled, signedIn, localProfile, localGoogle, localWorkspaces, localOrganisation } = access.status
  // An unconfigured desktop still has a local profile. Web landing pages,
  // explicit editor links and a restored client continue to open directly.
  const welcomeAvailable = (features.teams && (accountEnabled || (desktop && localWorkspaces))) ||
    (features.google && localGoogle)
  if (welcome && welcomeAvailable && !signedIn && !localProfile && !localOrganisation)
    return <AccountWelcome access={access} guest={() => showWelcome(false)} />
  if (!can('projects.read') || !can('projects.write')) return <LimitedWorkspace access={access} />
  return <EditorStudio access={access} can={can} />
}

function EditorStudio({ access, can }: {
  access: ReturnType<typeof useAccess>
  can: ReturnType<typeof workspaceAccess>
}) {
  const [route, setView] = useState<View>(readView)
  const [pick, setPick] = useState<{
    choose?: (url: string) => void
    tab?: 'Saved'
    online?: boolean
    query?: string
    source?: string
  } | null>(null)
  function go(target: View) {
    const v = allowedView(hostView(target))
    if (location.hash !== '#' + v) location.hash = v
    setView(v)
    open(false)
    show('')
    setPick(null)
  }
  useEffect(() => {
    const f = () => {
      const next = readView()
      if ((next === 'canvas' || (native && next === 'home')) && location.hash !== '#' + next) {
        history.replaceState(history.state, '', '#' + next)
      }
      setView(next)
      open(false)
      show('')
      setPick(null)
    }
    f()
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])

  const { kits, p, edit, cancelEdit, save, lastRevision, previewOf, status, ready, canUndo, canRedo, undo, redo, replace } = useProjects()
  useDriveBackups(features.drive && ready && (!!access.status.localProfile ||
    (!!access.status.signedIn && access.status.workspace?.role === 'owner')))
  const [selected, select] = useState(0),
    [tool, choose] = useState<Tool>('Templates'),
    [drawer, open] = useState(false)
  const [preferredNetwork, preferNetwork] = useState('')
  const [previewProfile, setPreviewProfile] = useState<string>()
  const [manualCopy, setManualCopy] = useState<import('./features/planner/socialSchedule').Piece[]>()
  const [modal, show] = useState(''),
    [mode, kind] = useState('png'),
    [busy, loading] = useState(''),
    [error, warn] = useState(''),
    [note, tell] = useState('')
  const videoExport = useRef<AbortController | null>(null)
  const editorTarget = useRef<import('./editor/SidePanels').EditorMemory | null>(null)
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
    can,
  )
  function allowedView(target:View):View {
    if ((target === 'motion' || target === 'videos') && !rights.enabled('video')) return 'canvas'
    if ((target === 'articles' || target === 'books') && !rights.enabled(target)) return 'create'
    if (target === 'packs' && !rights.enabled('packs')) return 'home'
    return target
  }
  const view = allowedView(route)
  const dueCount = useDueReminders(features.planner && ready && can('jobs.read') && can('jobs.write') && !modal && ['canvas','write','publish','motion'].includes(view))
  const restricted = (format:string)=>!rights.exportable(format === 'ewstudio' ? 'json' : format,p.pages.length)
  const timer = useRef<number>(0)
  const i = Math.min(selected, p.pages.length - 1),
    pg = p.pages[i],
    lang = p.locale,
    copy = copyForSize(pg, p.format, lang),
    fmt = formatInfo(p.format)
  const opened = useRef('')
  useEffect(() => {
    if (!ready || !['canvas','write','publish','motion'].includes(view)) return
    try {
      const scope = localNamespace()
      const key = (scope === 'social-studio.device' ? 'studio' : scope) + '.page.' + p.id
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
  const [collection, setCollection] = useState<typeof import('./editions')>()
  useEffect(() => {
    void import('./editions')
      .then(setCollection)
      .catch(() => notify('Photo library unavailable. Reopen Verso to retry.'))
  }, [])
  const starters = React.useMemo(
    () => [
      ...(collection?.editions ?? []).map((t) => ({
        ...t,
        page: kits.data.brand ? withBrand(t.page, kits.data.brand) : t.page,
      })),
      ...previews.map((page, i) => ({
        name: templates[i].name,
        category: 'Graphics',
        page: withBrand(page, chosen),
      })),
    ],
    [collection, kits.data.brand, chosen],
  )
  const notify = (s: string) => {
    tell(s)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => tell(''), 4200)
  }
  useEffect(() => {
    if (!ready || !['canvas','write','motion','publish'].includes(view) || !needsMark(pg)) return
    let active = true
    void legacyMark(pg).then((mark) => {
      if (active && !mark) notify(markNotice(lang))
    })
    return () => { active = false }
  }, [ready, view, p.id, pg.id, pg.logo, pg.light, !!pg.brand, lang])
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
    if (t === 'Resize') {
      tell('')
      setTarget({ platform: targetOf(p), format: p.format })
    }
    choose(t)
    open(true)
  }
  async function switchTo(doc: Project, next?: View, wizard=false) {
    if(wizard && doc.pages.length>rights.pages)throw Error(rights.fr?'Trop de pages pour cette offre.':'This format exceeds the current page limit.')
    if(!doc.revision && doc.pages.length>rights.pages && rights.matrix) return plan('Page limit · '+rights.pages)
    try {
      await save()
      // The same project can be reopened from Home without a document reload.
      // Restore its last page before the initial selection can replace it.
      opened.current = ''
      replace(doc)
      if (next) go(next)
      select(next === 'motion' && !doc.revision && doc.pages[0].edition === 'film' ? 1 : 0)
      open(false)
    } catch (e) {
      if(wizard)throw e
      notify(errMsg(e))
    }
  }
  function applyBrand(b: Brand, all: boolean, includeOverrides: boolean) {
    let protectedKit = false
    const pages = p.pages.map((v, j) => {
      if (all ? v.ownTheme && !includeOverrides : j !== i) return v
      if (brandLocked(v)) {
        protectedKit = true
        return v
      }
      return { ...withBrand(v, b), ownTheme: all ? undefined : true }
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
    const pages = p.pages.map((page,n) => n === i ? {
      ...next, id:pg.id, duration:pg.duration, timing:pg.timing,
    } : page)
    if (new Blob([JSON.stringify({ ...p, pages })]).size > 16 * 1024 * 1024) {
      notify('This template would exceed the project size limit. Choose a smaller page.')
      return
    }
    edit({pages})
    open(false)
  }
  function loadTemplate(idx: number) {
    applyPage(idx < 0 ? blankPage(kits.data.brand ?? neutral)
      : (collection?.reflow(starters[idx].page, 'portrait', p.format) ?? starters[idx].page))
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
          .then(() => notify(projectSaveMessage(p.id)))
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
    if (restricted(mode)) return plan('Choose a single image or editable project to export for free.')
    warn('')
    loading('Preparing…')
    const controller = mode === 'mp4' && desktop ? new AbortController() : null
    videoExport.current = controller
    try {
      const out = mode === 'ewstudio'
        ? await (await import('./portable')).downloadBackup(p)
        : await deliver(p, i, mode, loading, rights.plan, controller?.signal)
      if (out !== 'cancelled') {
        show('')
        notify(out === 'shared'
          ? lang === 'fr' ? 'Partage demandé' : 'Share requested'
          : lang === 'fr' ? 'Export prêt' : 'Export ready')
      } else {
        warn(lang === 'fr' ? 'Export annulé. Votre création reste disponible.' : 'Export cancelled. Your design is still here.')
      }
    } catch (e) {
      warn(controller?.signal.aborted
        ? lang === 'fr' ? 'Export annulé. Votre création reste disponible.' : 'Export cancelled. Your design is still here.'
        : errMsg(e))
    } finally {
      videoExport.current = null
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
    const cover = coverOf(page)
    return cover
      ? {
          layers: page.layers?.map((l) =>
            l === cover || l.id === 'wash' ? { ...l, hidden: !visible, hiddenBy: undefined } : l,
          ),
        }
      : {}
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
          <PageLayouts page={i + 1} format={p.format} locale={lang} starters={starters}
            useLayout={loadTemplate} apply={applyPage} />
        )
      case 'Backgrounds':
        return (
          <>
            {cover && (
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
            )}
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
            <button className="lineBtn" onClick={() => selectTool('Photo')}>
              <ImagePlus />
              Photo backgrounds
            </button>
            {rights.enabled('packs') && <button title="Packs" className="lineBtn" onClick={() => selectTool('Packs')}>
              <PackageOpen />
              My background packs
            </button>}
            {pg.background && <small>From your library · {pg.background.name}</small>}
            <BackgroundStudio
              key={pg.id}
              page={pg}
              locale={lang}
              format={p.format}
              change={change}
              prepare={() => backdrop(pg)}
              colours={colors()}
            />
          </>
        )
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
                  onClick={() =>
                    change({ ...backdrop(pg), picture: src, background: undefined, shade: 38 })
                  }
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
  const openPro = (doc: Project) =>
    void switchTo(doc, doc.videoProject || ['film', 'running'].includes(doc.pages[0].edition || '') ? 'motion' : 'canvas')
  const startDesign = (id: string, format?: Format, locale?: Locale, platform?: Platform) => {
    if (!rights.enabled('tool.templates')) return plan('Template gallery · ' + rights.unlock('tool.templates'))
    const pattern = patterns.find(brief => brief.id === id)
    if (pattern && !rights.enabled('background.' + pattern.style))
      return plan('Background · ' + rights.unlock('background.' + pattern.style))
    void buildDesign(id, format, locale ?? access.status.localOrganisation?.locale ?? access.status.workspace?.organisation?.locale)
      .then(doc => openPro({ ...doc, platform }))
      .catch((e) => notify(errMsg(e)))
  }
  const windows = desktop ? (
    <WindowControls fr={accountLanguage === 'fr'} host={desktopWindow} save={save} busy={!!busy} warn={notify} />
  ) : null
  const workspace = localNamespace()
  const media = (choose?: (url: string) => void, tab?: 'Saved') => setPick({ choose, tab })
  const stockCredit = useRef<{ url: string; credit: string } | null>(null)
  const useImage = async (source: string, credit = '') => {
    try {
      const url = await jpegSource(source)
      if (pick?.choose) {
        stockCredit.current = credit ? { url, credit } : null
        pick.choose(url)
      } else {
        const page = blankPage(kits.data.brand ?? neutral)
        page.layers = [
          { kind: 'image', id: 'photograph', w: 1, h: 1, x: 0, y: 0, photo: url, name: 'Photograph' },
        ]
        page.en.caption = page.fr.caption = credit
        openPro({
          ...createProject(),
          locale: access.status.localOrganisation?.locale ?? access.status.workspace?.organisation?.locale ?? 'en',
          pages: [page], name: 'Photo post',
        })
      }
    } catch (e) {
      notify(errMsg(e))
    }
  }
  const importFile = async (file: File) => {
    try {
      const archive = file.name.toLowerCase().endsWith('.ewstudio')
      if (archive || file.name.toLowerCase().endsWith('.json')) {
        if (!archive && file.size > 16 * 1024 * 1024) throw Error('Choose a project under 16 MB.')
        const backup = archive ? await (await import('./portable')).openBackup(file) : undefined
        const copy = backup?.project ?? importProject(await file.text())
        if (rights.matrix && copy.pages.length > rights.pages) return plan('Page limit · '+rights.pages)
        // Decode each distinct embedded image before saving or leaving the current design.
        const sources = new Set(
          copy.pages.flatMap((page) => [
            page.picture,
            page.brand?.logo,
            page.background?.src,
            ...stack(page).map((layer) => layer.photo),
          ]),
        )
        for (const src of sources) {
          if (!src) continue
          if (typeof src !== 'string' || !/^data:image\/(?:png|jpeg|webp);base64,/.test(src))
            throw Error('This project contains unsupported media.')
          const image = new Image()
          image.src = src
          try {
            await image.decode()
          } catch {
            throw Error('The project contains a damaged image.')
          }
        }
        await save()
        const persist = () => request<Summary>('/' + copy.id, {
          method: 'PUT',
          body: JSON.stringify(copy),
          headers: { 'Content-Type': 'application/json' },
        })
        const meta = backup ? await backup.restore(persist) : await persist()
        openPro({ ...copy, ...meta })
      } else await useImage(await photo(file))
    } catch (e) {
      notify(errMsg(e))
    }
  }
  const creditedEdit: EditorProps['edit'] = (patch, remember, group) => {
    const selected = stockCredit.current
    if (selected && patch.pages) {
      const { credit, url } = selected
      patch = {
        ...patch,
        pages: patch.pages.map((page) => {
          if (
            page.picture !== url &&
            page.background?.src !== url &&
            !page.layers?.some((l) => l.photo === url)
          )
            return page
          stockCredit.current = null
          const add = (value: string) =>
            value.includes(credit) ? value : [value, credit].filter(Boolean).join('\n\n')
          return addCredit(page, add)
        }),
      }
    }
    edit(patch, remember, group)
  }
  const common: EditorProps = {
    workspaceKey: workspace,
    target: editorTarget,
    lastRevision,
    reloadProject: doc => {
      replace(doc)
      select(0)
      open(false)
    },
    browserStorage: !native && workspace === 'social-studio.device' && !access.status.accountEnabled &&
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
      if(!types.some(([t])=>t===format)) return
      if(restricted(format)) return plan(rights.matrix ? 'Available plans · '+rights.exportPlans(format,p.pages.length) : 'Choose a plan that includes this format.')
      kind(format)
      warn('')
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
      warn('')
      show('export')
    },
    dueCount,
    schedule: () => { if (features.planner && can('jobs.write')) { preferNetwork(''); setPreviewProfile(undefined); setManualCopy(undefined); show('planner') } },
    scheduleFor: (network,styles,profile) => { if (features.planner && can('jobs.write')) { preferNetwork(network); setPreviewProfile(profile); setManualCopy(styles); show('planner') } },
    windows,
    notify,
    media,
    onlineImage: (choose) => setPick({ online: true, choose }),
    currentPlan: access.current,
    motion: () => go('motion'),
    canvas: () => go('canvas'),
  }
  if (!ready) return <div className="boot">Opening Verso…</div>
  return (
    <PolicyContext.Provider value={rights}>
      <Spellcheck key={'proof-' + workspace} workspace={workspace} locale={lang} fr={rights.fr} />
      {view === 'landing' ? (
        <Landing account={() => plan()} go={go} windows={windows} start={startDesign} />
      ) : view === 'write' ? (
        <Manuscript key={p.id} x={common} plan={()=>plan()} openDoc={openPro} brand={kits.data.brand} />
      ) : view === 'publish' ? (
        <Publication key={p.id} x={common} />
      ) : view === 'canvas' ? (
        <CanvasView {...common} sheetOpen={drawer && !pick} sizing={drawer && tool === 'Resize'} />
      ) : view === 'motion' ? (
        <MotionView {...common} sheetOpen={drawer && !pick} />
      ) : (
        <Workspace
          key={workspace}
          {...common}
          media={media}
          workspace={workspace}
          previewOf={rights.can('projects.read') ? previewOf : undefined}
          kits={kits}
          account={() => plan()}
          go={go}
          importFile={importFile}
          open={openPro}
          openDraft={doc=>switchTo(doc,doc.videoProject?'motion':'canvas',true)}
          write={doc => { void switchTo(doc, 'write') }}
          newVideo={doc => { void switchTo({ ...doc, videoProject: true }, 'motion') }}
          view={view}
          start={startDesign}
          accountStatus={access.status}
          previewPlan={access.preview}
          stockSearch={(query, source) => setPick({ online: true, query, source })}
        />
      )}
      {drawer && !pick && (
        <ToolDrawer
          tool={tool}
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
          onOffline={() => media(pick.choose)}
          onPick={useImage}
          close={() => setPick(null)}
        />
      ) : pick ? (
        <MediaPicker
          tab={pick.tab}
          workspace={workspace}
          choose={(url, credit) => {
            void useImage(url, credit)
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
          allowAutomatic={can('jobs.publish') && (rights.enabled('publish.now','Ultimate') || rights.enabled('publish.automatic','Ultimate'))}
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
      {modal === 'export' && (
        <dialog
          ref={exportPanel}
          className="dialog export-design"
          aria-label="Export design"
          aria-busy={!!busy}
          onCancel={(e) => {
            e.preventDefault()
            e.stopPropagation()
            if (!busy) show('')
          }}
          onClick={(e) => {
            if (busy || e.target !== e.currentTarget) return
            const box = e.currentTarget.getBoundingClientRect()
            if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
              show('')
          }}
        >
          <div className="section">
            <h2>Export design</h2>
            <button disabled={!!busy} title="Close export" onClick={() => show('')}>
              <X />
            </button>
          </div>
          <small>
            {fmt[0]} × {fmt[1]} px · {p.pages.length} {p.pages.length === 1 ? 'page' : 'pages'} ·{' '}
            {lang.toUpperCase()}
          </small>
          <ExportFontWarning project={p} page={i} mode={mode} busy={!!busy} />
          <div className="types" role="group" aria-label="Export format">
            {types.filter(([t]) => features.plans || !restricted(t)).map(([t, title, detail]) => (
              <button
                disabled={!!busy}
                key={t}
                aria-pressed={t === mode}
                className={t === mode ? 'chosen' : ''}
                onClick={() => {
                  if (restricted(t))
                    return plan(
                      rights.matrix ? 'Available plans · '+rights.exportPlans(t,p.pages.length)+'. Editable backups remain available.' : t === 'mp4'
                        ? 'Motion export requires Max or Ultimate. You can export still images for free.'
                        : 'Mini or higher exports longer carousels. Single images and editable backups remain available.',
                    )
                  kind(t)
                  warn('')
                }}
              >
                {t === 'ewstudio' && lang === 'fr' ? 'Sauvegarde portable' : title}
                <small>
                  {restricted(t) ? rights.matrix ? rights.exportPlans(t,p.pages.length)+' · ' : (t === 'mp4' ? 'Max · ' : 'Mini · ') : ''}
                  {t === 'ewstudio' && lang === 'fr' ? 'Visuel, vidéos et audio' : detail}
                </small>
              </button>
            ))}
            <ExportQueue project={p} page={i} kind={mode} busy={!!busy} reflow={collection?.reflow} />
          </div>
          {mode !== 'json' && mode !== 'ewstudio' && (
            <Watermarks project={p} page={i} current disabled={!!busy} />
          )}
          {mode === 'webp' && <WebHint project={p} />}
          {native && !desktop && mode === 'mp4' && !restricted('mp4') &&
            <RenderedVideo key={p.id} fr={lang === 'fr'} busy={!!busy} loading={loading}
              done={message => {show('');notify(message)}} />}
          {mode === 'ewstudio' && <small className="eq-hint">
            {lang === 'fr'
              ? 'Fichier .ewstudio privé, 256 Mio maximum. Transférez uniquement les médias autorisés. Les polices et les packs privés restent exclus.'
              : 'Private .ewstudio file, up to 256 MiB. Only transfer media you have permission to copy. Font files and private packs stay out.'}
          </small>}
          {error && <p role="alert">{error}</p>}
          {busy && videoExport.current && (
            <button className="lineBtn" type="button" onClick={() => videoExport.current?.abort()}>
              {lang === 'fr' ? 'Annuler l’export vidéo' : 'Cancel video export'}
            </button>
          )}
          <button className="gold lineBtn" disabled={!!busy} onClick={download}>
            {busy ? <LoaderCircle /> : <FileDown />}
            {busy || (mode === 'ewstudio' ? (lang === 'fr' ? 'Enregistrer la sauvegarde' : 'Save backup') : 'Save ' + mode.toUpperCase())}
          </button>
        </dialog>
      )}
      {note && (
        <div role="status" className="toast">
          {note}
        </div>
      )}
    </PolicyContext.Provider>
  )
}
watchErrors()
createRoot(document.querySelector('#root')!).render(<Recovery><Verso /></Recovery>)
