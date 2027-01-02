import { EditorSidePanel } from '../editor/EditorSidePanel'
import {StageIcon,type StageArt} from '../../ui/StageIcon'
import { ActionIcon, type ActionTone } from '../../ui/ActionIcon'
import {GraphicProperties,graphicTitle} from '../datagraphics/GraphicProperties'
import {useCanvasTouch} from './useCanvasTouch'
import {GuideLines,useGuideSettings} from './GuideSettings'
import './canvasPhone.css'
import './canvasStructure.css'
import '../editor/visualChrome.css'
import { InspectorFold, revealSetting } from '../editor/InspectorFold'
import {InlineScenePreview,ScenePreview} from '../animation/ScenePreview'
import {MotionPanel} from '../animation/MotionPanel'
import {GroupContext} from '../layers/GroupControls'
import {LimitFields,ColourField,TransformFields,FrameFields,BlendField,TimingFields,ShadowFields,SpacingFields,TypeFields,ValuePair} from './LayerFields'
import {canFinish,supports} from '../layers/properties'
import {layerGroup} from '../layers/layerGroupGeometry'
import {RotateCcw,Box,Frame,Move,Scan,Crosshair,SquareDashed,SunDim,Blend as Gradient,Strikethrough,Superscript,Subscript,Highlighter} from 'lucide-react'
import {normalise,settingResults, type PropertyJump,type Tab} from '../editor/settingIndex'
import {moveContainer} from '../layers/containers'
import {MultiArrange} from '../layers/MultiArrange'
import {StackOrder} from '../layers/StackOrder'
import {flowPatch} from '../layers/containerFlow'
import { useOutlineSections, useHints } from '../editor/OutlineBar'
import { lazy, Suspense } from 'react'
import { EditorOutputActions } from '../editor/EditorOutputActions'
import { compactPosterChrome } from '../editor/posterChrome'
import { boardFit,boardInfo } from './boardView'
import { useNarrowTools } from '../editor/useNarrowTools'
import { CanvasViewMenu } from './CanvasViewMenu'
import { Grid3x3, Ruler, Clapperboard, Palette } from 'lucide-react'
import { BoardRulers } from '../editor/Workflow'
import { Workflow, Ribbon, Group as RibbonGroup } from '../editor/Workflow'
import {PlacementContext,type Placement} from '../editor/placement'
import {initialPen,type Pen} from './brush'
import {Freehand,Brushes} from './Freehand'
import {ToolGallery,galleries,type Gallery} from '../editor/ToolGallery'
import { useModalFocus } from '../../ui/useModalFocus'
import { features } from '../../app/release'
import { pageForSize, sharedPatch } from '../projects/copyVariants'
import { CopyScope } from '../publishing/CopyScope'
import {usePolicy} from '../../app/Policy'
import { MissingFont } from '../typography/MissingFont'
import { TypeWarning, GlyphHelp } from '../typography/TypeWarning'
import {FrameFitNotice} from '../typography/FrameFitNotice'
import {PreviewMode} from './PreviewMode'
import {CanvasKeys} from './CanvasKeys'
import { outlineInk } from '../typography/textOutline'
import { FontPicker, useLocalFaces } from '../typography/FontPicker'
import { Num } from '../../ui/NumberField'
import { FormatPicker } from '../publishing/PlatformPicker'
import { PhotoAdjustments, PhotoPreviewSource, PhotoFilters } from './PhotoAdjustments'
import { PhotoControls, FeatherAction, PhotoSource, FocalPoint, CropEdges } from './PhotoControls'
import { contour, pigments } from '../layers/elements/elementPalette'
import { SelectionColours, ColourShortcut, activePaint, selectionColours } from './SelectionColours'
import { ShapeControls, BorderControls, FinishControls } from './ShapeControls'
import { emptyTextPrompt } from './Inline'
import { shapePatch } from '../layers/shape'

import { ProjectNotes, type ReviewClock } from '../review/ProjectNotes'
import { ProjectSync } from '../teams/ProjectSync'
import { Cloud, CloudOff } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEventHandler, type ReactNode } from 'react'
import {
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Boxes, Columns2, ChartNoAxesCombined,
  FolderClosed,
  ArrowRight,

  Blend,
  Bold,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  CircleHelp,
  CloudCheck,
  Copy,
  CopyPlus,
  Crop,
  Film,
  PanelsTopLeft,
  Ellipsis,
  Eye,
  EyeOff,
  GalleryHorizontalEnd,
  Globe2,
  Group,
  Image,
  Images,
  Italic,
  Layers3,
  LayoutGrid,
  LayoutTemplate,
  LibraryBig,
  LockKeyhole,
  LockKeyholeOpen,
  Maximize,
  MessageSquare,
  Minus,
  MoveHorizontal,
  MoveVertical,
  ChevronsLeft,
  ChevronsRight,
  Pencil,
  Plus,
  Redo2,
  RotateCw,
  ScanLine,
  Search,
  Settings2,
  Shapes,
  Square,
  SwatchBook,
  Trash2,
  Type,
  Underline,
  Undo2,
  X,
  type LucideIcon,
} from 'lucide-react'
import { type EditorProps } from '../../app/types'
import { BrandBrowser } from './BrandBrowser'
import { neutral,brandSwatches } from '../brand/brand'
import { PhotoShelf } from '../editor/PhotoShelf'
import { PageOrder } from './PageOrder'
import {StudioBoard} from './StudioBoard'
import { PageInspector, type PageView } from './PageInspector'
import { targetOf as guideTarget } from '../publishing/placement'
import { useCanvas } from './Canvas'
import { type Layer, update, revise } from '../layers/layers'
import { type Page, type Project, formatInfo, clonePage, blankPage } from '../projects/model'
import { paint } from '../rendering/render'
import { frameBuffer, interactionScale } from './frameBuffer'
import { glyph } from '../../ui/glyph'
import { Preview } from '../rendering/Preview'
import { browserDrafts, projectSaveMessage, subscribeToSync, syncForProject } from '../../adapters/platform'
import '../editor/editors.css'
import { GroupInspector, GroupBar } from '../layers/LayerPanel'
import { EmptyInspector } from '../layers/ContainerProperties'
import { ProjectOutline } from '../editor/ProjectOutline'
import {groupPath,withGroupPath} from '../projects/pageGroups'
import { Grip, plain, reorder, useEditorTarget } from '../editor/SidePanels'
import { InspectorTools, TypeFill, useSection } from '../editor/InspectorTools'
import { initials as initialRange, rangeKey } from './rangeKeys'
import '../editor/responsiveEditor.css'
import '../editor/precision.css'
import { EditorTheme } from '../workspace/EditorTheme'
import '../editor/editorBars.css'

import { PrototypeDock, type PrototypeMode } from '../mockup/PrototypeDock'
const PrototypeDialog = lazy(()=>import('../mockup/PrototypeDialog'))
const VectorSource = lazy(()=>import('../layers/elements/VectorSource'))
const LibraryPicker = lazy(() => import('../creative/LibraryPicker'))

export const limit = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
// Most tools inherit their shared action icon. Shapes and freehand drawing
// are creative building blocks here, not the diagram-format destination.
const toolTone:Partial<Record<string,ActionTone>>={Elements:'infographic',Shapes:'infographic',Draw:'infographic'}
export function Tool({
  title,
  icon: Icon,
  run,
  active,
  disabled,
  children,
  kind = '',
  hint,
  gallery,
  access,
  tone,
  stageArt,
}: {
  access?:string
  stageArt?:StageArt
  tone?:ActionTone
  title: string
  icon?: LucideIcon
  run: () => void
  active?: boolean
  disabled?: boolean
  children?: ReactNode
  kind?: string
  hint?: string
  gallery?:string
}) {
  return (
    <button
      type="button"
      title={title}
      data-hint={hint}
      data-access={access} data-gallery={gallery} aria-haspopup={gallery?'dialog':undefined}
      aria-expanded={gallery?!!active:undefined}
      aria-label={title}
      aria-pressed={gallery?undefined:active}
      disabled={disabled}
      className={'pe-btn ' + kind}
      onClick={run}
    >
      {stageArt?<StageIcon kind={stageArt}/>:Icon && (tone?<ActionIcon icon={Icon} tone={tone}/>:glyph(Icon))}
      {children}
    </button>
  )
}
export function Popup({
  title,
  children,
  close,
  onKeyDown,
}: {
  title: string
  children: ReactNode
  close: () => void
  onKeyDown?: KeyboardEventHandler<HTMLDialogElement>
}) {
  const ref = useModalFocus()
  return (
    <dialog
      ref={ref}
      className="pe-popup"
      onKeyDown={onKeyDown}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <div className="pe-row">
          <b>{title}</b>
          <span />
          <Tool title="Close" run={close} icon={X} />
        </div>
        {children}
      </div>
    </dialog>
  )
}
const railIds:Record<string,string>={Draw:'shape.line','Find free images':'assets.online','New page':'page.add','Copy this page':'page.copy','Used in this design':'tool.reuse','My elements':'tool.reuse',Templates:'tool.templates',Text:'tool.text','Text styles':'tool.styles',Shapes:'tool.shapes',Elements:'tool.graphics',Layouts:'tool.layouts',Graphics:'tool.charts','Creative library':'tool.library',Reuse:'tool.reuse',Media:'tool.media',Backgrounds:'control.background',Brand:'tool.brand','Free images':'assets.online',Clips:'video.clips',Audio:'video.audio',Effects:'motion.enabled',Split:'video.split'}
const railKey=(name:string)=>railIds[name]
export type RailAction = [label: string, icon: LucideIcon, run: () => void, title?: string, access?:string]
const commandFrench: Record<string,string> = {
  'Creative library':'Bibliothèque', Templates:'Modèles', Shapes:'Formes',Layouts:'Disposition',Elements:'Éléments',Graphics:'Graphiques',Reuse:'Réutiliser','Text styles':'Styles de texte', Text:'Texte', 'Free images':'Images libres',
  Draw:'Dessiner', Media:'Médias', Backgrounds:'Fonds', Brand:'Marque', Layers:'Calques', More:'Plus',
  Inspector:'Propriétés', Effects:'Effets', Split:'Scinder', Clips:'Clips', Audio:'Audio',
  'Help & shortcuts':'Aide et raccourcis', 'Import video':'Importer une vidéo', 'Import media':'Importer des médias', Resize:'Redimensionner',
  'New page':'Nouvelle page','Copy this page':'Dupliquer cette page','See all pages':'Afficher toutes les pages',
  'Find free images':'Images libres','Media library':'Médiathèque','Used in this design':'Dans cette création','My elements':'Mes éléments',
  Rulers:'Règles', Grid:'Grille', 'Safe area':'Zone de sécurité', 'Fit canvas':'Ajuster à la fenêtre', 'Focus canvas':'Plein écran',
}
const commandAliases:Record<string,string>={
  Audio:'music narration recording sound effects track son musique piste voix',
  Shapes:'rectangle ellipse square circle line carré cercle trait',
  Graphics:'chart graph diagram bar progress infographic graphique diagramme',
  Layouts:'group container grid column row groupe grille colonne ligne',
  Reuse:'saved parts ingredients éléments enregistrés',
  Resize:'channel social network format plateforme canal taille',
  'Copy this page':'duplicate slide dupliquer diapositive',
  'See all pages':'overview aperçu',
  'Creative library':'catalogue assets bibliothèque',
}
export function Rail({
  phone = false,
  items,
  active,
  help,
  fr,
  extra = [],
  searchResults,
  shortcuts,
}: {
  phone?: boolean
  items: RailAction[]
  active: string
  help: () => void
  fr: boolean
  extra?: RailAction[]
  searchResults?:(query:string)=>RailAction[]
  shortcuts?: ReactNode
}) {
  const [query, setQuery] = useState<string | null>(null)
  const label = fr ? 'Rechercher un outil' : 'Find a tool'
  const input = useRef<HTMLInputElement>(null)
  const {requireAccess}=usePolicy()
  const commands: RailAction[] = [...items, ...extra, ['Help & shortcuts', CircleHelp, help]]
  const caption = (name:string) => fr ? commandFrench[name] ?? name : name==='Creative library'?'Library':name
  const words = plain(query?.trim() ?? '').split(/\s+/)
  const results = query===null ? [] : commands.filter(([name,,,title]) => {
    const terms=plain([name,caption(name),title,commandAliases[name]].join(' '))
    return words.every(word=>terms.includes(word))
  })
  if(query?.trim()){
    if(searchResults)results.push(...searchResults(query))
    // A named command takes precedence over a synonym, e.g. Grid vs Layouts.
    const term=plain(query.trim())
    const exact=([name,,,title]:RailAction)=>Number([name,caption(name),title??''].some(v=>plain(v)===term))
    results.sort((a,b)=>exact(b)-exact(a))
  }
  useEffect(() => {
    const find = (e: KeyboardEvent) => {
      if (e.key === 'F1' && !e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey &&
          !e.defaultPrevented && !document.querySelector('dialog[open]')) {
        e.preventDefault()
        help()
        return
      }
      if (!(e.metaKey || e.ctrlKey) || e.key !== '/' || document.querySelector('dialog[open]')) return
      e.preventDefault()
      setQuery('')
    }
    window.addEventListener('keydown', find)
    return () => window.removeEventListener('keydown', find)
  }, [help])
  useLayoutEffect(() => { if (query === '') input.current?.focus() }, [query])
  const choose = (run: () => void) => {
    setQuery(null)
    run()
  }
  const video=items.some(([name])=>name==='Clips')
  const groups = video ? [
    [fr?'Sources':'Sources',['Templates','Media','Free images','Clips','Import media']],
    [fr?'Montage':'Edit',['Text','Audio','Effects','Split']],
    [fr?'Projet':'Project',['Brand','More']],
  ] as const : phone ? [
    // The phone ribbon is a fixed two-row touch grid, not the desktop strip.
    [fr?'Mise en page':'Layout',['Templates','Text','Text styles','Shapes','Elements','Layouts','Graphics']],
    [fr?'Illustrations':'Artwork',['Creative library','Reuse','Media','Backgrounds','Draw']],
    [fr?'Espace de travail':'Workspace',['Brand','Layers','Inspector','More']],
  ] as const : [
    [fr?'Création':'Design',['Text','Text styles','Elements','Media','Draw','Brand']],
    [fr?'Mise en page':'Layout',['Templates','Shapes','Layouts','Graphics']],
    [fr?'Espace de travail':'Workspace',['Creative library','Reuse','Backgrounds','Layers','Inspector','More']],
  ] as const
  return <>
    <nav className="pe-rail sv-tools" aria-label="Editor tools">
      <Ribbon fr={fr} name={fr?'Outils du projet':'Project tools'} end={<>
        <Tool title={label} kind="ss-command-find" icon={Search} run={() => setQuery('')}>
          <span>{fr?'Rechercher':'Find tool'}</span> <kbd>Ctrl /</kbd>
        </Tool>
        <Tool title="Help & shortcuts" hint={caption('Help & shortcuts')} icon={CircleHelp} run={help} />
      </>}>
        {groups.map(([label,names])=><RibbonGroup key={label} label={label}>
          {items.filter(([name])=>(names as readonly string[]).includes(name)).map(([name,Icon,fn,title,access])=>{
            const gallery=video?(name==='Import media'?'import-media':undefined):galleries[name as Gallery]?.[0]
            const split=gallery==='text'
            return <Tool key={name} access={access??railKey(name)} title={title??name} hint={fr?caption(name):undefined} active={active===name||undefined}
              kind={split?'sv-text-styles':''} gallery={gallery} tone={video?undefined:toolTone[name]} icon={Icon} run={fn}>
              {!split&&<>
                <span className="sv-long-name">{caption(name)}</span>
                <span className="sv-mini-name">{{'Free images':fr?'Images':'Images',Backgrounds:fr?'Fond':'Fill',Inspector:'Styles',Layers:fr?'Calques':'Layers',Media:fr?'Média':'Media',Layouts:fr?'Grilles':'Layouts',Graphics:fr?'Graph.':'Charts'}[name]??caption(name)}</span>
                {gallery&&<ChevronDown className="sv-menu-chevron" aria-hidden/>}
              </>}
            </Tool>
          })}
        </RibbonGroup>)}
        {shortcuts&&<div className="sv-shortcuts">{shortcuts}</div>}
      </Ribbon>
    </nav>
    {query !== null && <Popup title={label} close={() => setQuery(null)} onKeyDown={e => {
      if (e.key === 'Escape') {e.preventDefault(); e.stopPropagation(); setQuery(null); return}
      if (!['ArrowDown','ArrowUp'].includes(e.key)) return
      e.preventDefault()
      const options = [input.current, ...e.currentTarget.querySelectorAll<HTMLButtonElement>('.ss-commands button')]
      const at = options.indexOf(e.target as HTMLButtonElement)
      options[(at + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length]?.focus()
    }}>
      <input ref={input} className="ss-command-input" aria-label={label} type="search" value={query}
        placeholder={video?(fr?'Outil ou calque à animer':'Search tools and scene layers'):searchResults?(fr?'Outil ou réglage du calque':'Search tools and layer settings'):fr?'Nom de l’outil':'Search by tool name'} onChange={e => setQuery(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && results.length) {e.preventDefault(); const key=results[0][4]??railKey(results[0][0]); if(!key||requireAccess(key)) choose(results[0][2])}
        }}/>
      <div className="ss-commands">
        {results.map(([name, Icon, fn, title, access]) => <Tool key={name} access={access??railKey(name)} title={title ?? name} tone={video?undefined:toolTone[name]} icon={Icon} run={() => choose(fn)}>{fr ? caption(name) : (title ?? name)}</Tool>)}
        {!results.length && <p role="status">{fr ? 'Aucun outil trouvé' : 'No matching tools'}</p>}
      </div>
    </Popup>}
  </>
}
export function EditorHead({ x, layerId, preview, playhead, seekNote, pauseNotes, workspaceTools, mediaBusy, compactPoster }: ReviewClock & { layerId?:string; mediaBusy?:boolean; compactPoster?:boolean; workspaceTools?:ReactNode; x: EditorProps; preview: () => void }) {
  const rights = usePolicy()
  const { p, i, edit, canUndo, canRedo, undo, redo } = x
  const [prototype,mode] = useState<PrototypeMode>()
  const syncState = useSyncExternalStore(subscribeToSync, () => syncForProject(p.id))
  const pending = syncState === 'pending' || syncState === 'conflict'
  const syncNotice = syncState === 'conflict'
    ? (p.locale === 'fr' ? 'Deux versions à comparer' : 'Two versions to compare')
    : (p.locale === 'fr' ? 'Enregistré sur cet appareil · Synchronisation en attente' : 'Saved locally · Sync pending')
  const pg = p.pages[i] || p.pages[0]
  const [modal, set] = useState(''),
    [name, rename] = useState(p.name)
  const close = () => set('')
  const open = (label: string) => {
    rename(p.name)
    set(label)
  }
  const hints=useHints()
  const french=p.locale==='fr'
  const workspaceTitle = french ? 'Retour à l’espace de travail' : 'Return to workspace'
  const projectsTitle = french ? 'Mes projets' : 'My projects'
  const optionsTitle = french ? 'Options du projet' : 'Project options'
  const notesTitle = french ? 'Notes du projet' : 'Project notes'
  const openNotes = () => {
    pauseNotes?.()
    open('Project notes')
  }
  return (
    <>
      <div className="pe-head" {...hints.events}>
        {hints.tooltip}
        <button className="pe-product" aria-label={workspaceTitle} title={workspaceTitle} onClick={x.home}>
          <img alt="" src="/verso.svg" />
        </button>
        <Tool title={projectsTitle} icon={FolderClosed} run={() => x.openTool('Projects')} kind="pe-projects" />
        <ChevronRight aria-hidden className="sv-breadcrumb-arrow" />
        {pg.brand?.name && (
          <span className="pe-breadcrumb" title={french ? 'Marque du projet' : 'Project brand'}>
            {pg.brand.name}
            <ChevronRight />
          </span>
        )}
        <div className="pe-title">
          <b title={p.name}>{browserDrafts && (p.locale === 'fr' ? 'Hors ligne · ' : 'Offline · ')}{p.name}</b>
          <button className="pe-options" title={optionsTitle} aria-label={optionsTitle}
            aria-haspopup="dialog" onClick={() => open('Project options')}>
            <ChevronDown />
          </button>
        </div>
        <Tool
          title={french ? 'Enregistrer le projet' : 'Save project'}
          icon={pending ? CloudOff : CloudCheck}
          run={() =>
            void x
              .save()
              .then(() => x.notify(projectSaveMessage(p.id, p.locale === 'fr')))
              .catch((e) => x.notify(e.message))
          }
        />
        <i className="pe-sep" />
        <Tool title={french ? 'Annuler' : 'Undo'} icon={Undo2} run={undo} disabled={!canUndo} />
        <Tool title={french ? 'Rétablir' : 'Redo'} icon={Redo2} run={redo} disabled={!canRedo} />
        <span className="pe-drag" />
        {features.planner && x.dueCount > 0 && (
          <Tool title={french ? 'Ouvrir les rappels échus' : 'Open due reminders'} kind="pe-due" hint={x.dueCount+(french?" rappels":" due")} icon={CalendarClock} run={x.schedule}>
            <sup>{x.dueCount>99?'99+':x.dueCount}</sup>
          </Tool>
        )}
        {features.teams && x.signedIn && x.projectSync && (
          <Tool access="sync.projects" title={french ? 'Paramètres de synchronisation du projet' : 'Project sync settings'} icon={Cloud} run={() => open('Sync project')}/>
        )}
        <EditorTheme fr={french}/>
        <Tool title={notesTitle} kind="pe-notes-launch" icon={MessageSquare} run={openNotes} />
        <EditorOutputActions fr={french} busy={mediaBusy}
          preview={p.mockup?()=>mode('preview'):preview}
          exportDesign={p.mockup?()=>mode('export'):x.exportDesign}/>
        {x.windows}
      </div>
      {p.mockup ? <PrototypeDock fr={french} open={mode} end={workspaceTools}/> :
      <Workflow end={workspaceTools} defaultIcons={compactPoster} fr={p.locale==='fr'} stage={x.workflow ?? (x.inVideo?'video':'design')} visual video={features.video && !!x.motion}
        onChange={next=>{
          pauseNotes?.()
          if(next==='design') x.canvas()
          else if(next==='video') x.motion?.()
          else if(next==='write') x.write?.()
          else x.publish?.()
        }} />}
      {p.mockup && prototype && <Suspense fallback={<progress/>}>
        <PrototypeDialog x={x} layerId={layerId} mode={prototype} close={()=>mode(undefined)}/>
      </Suspense>}
      {modal && (
        <Popup title={modal === 'Project notes' ? notesTitle : modal} close={close}>
          {features.teams && modal === 'Sync project' && x.projectSync && rights.enabled('sync.projects') ? (
            <ProjectSync x={x} close={close} />
          ) : modal === 'Project notes' ? (
            <ProjectNotes key={p.id} x={x} playhead={playhead} seekNote={seekNote} close={close} />
          ) : (
            <>
              <form
                className="pe-row"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (name.trim()) {
                    edit({ name: name.trim() })
                    close()
                  }
                }}
              >
                <input
                  aria-label="Project name"
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                  maxLength={78}
                  required
                />
                <button type="submit">Rename</button>
              </form>
              {pending && <p role="status">{syncNotice}</p>}
              {features.teams && (x.signedIn || x.accountEmail) && x.accountSettings && (
                <button type="button" onClick={() => { close(); x.accountSettings?.() }}>
                  {french ? 'Paramètres du compte' : 'Account settings'}
                </button>
              )}
              {x.browserStorage && (
                <button type="button" onClick={() => { close(); x.browserStorage?.() }}>
                  {p.locale === 'fr' ? 'Brouillons hors ligne' : 'Offline drafts'}
                </button>
              )}
              {features.teams && x.projectSync && (
                <Tool access="sync.projects" title="Sync project" icon={Cloud} run={() => open('Sync project')}>
                  Sync project
                </Tool>
              )}
              {features.planner && rights.can('jobs.write') && <Tool access="menu.planner"
                title="Schedule post"
                icon={CalendarClock}
                run={() => {
                  close()
                  x.schedule()
                }}
              >
                Schedule post
              </Tool>}
              <button
                className="pe-small-header"
                onClick={() => {
                  close()
                  x.openTool('Projects')
                }}
              >
                My projects
              </button>
              <button type="button" onClick={openNotes}>
                {notesTitle}
              </button>
              <Tool access="action.canvas.edit_caption"
                title="Edit caption"
                icon={MessageSquare}
                run={() => {
                  close()
                  x.openTool('Caption')
                }}
              >
                Edit caption
              </Tool>
            </>
          )}
        </Popup>
      )}
    </>
  )
}
// Override only contextual roles: a crop disclosure is a photo property;
// a position/constraint disclosure belongs to layout. Shared ActionIcon
// still owns object treatment, active, disabled and high-contrast states.
const sectionTone:Partial<Record<string,ActionTone>>={
  'Text box':'article','Text outline':'article',
  Adjustments:'diagram','Colour filters':'diagram',Crop:'diagram',Framing:'diagram',Focus:'diagram',Edges:'diagram',
  Shape:'infographic',Border:'infographic',Finish:'infographic',
  Canvas:'carousel',Layout:'carousel',Position:'carousel',Dimensions:'carousel',Limits:'carousel',Spacing:'carousel','Stack order':'carousel',Guides:'carousel',
}
const sectionIcons: Record<string,LucideIcon> = {
  Background: PanelsTopLeft, Copy: Copy, Content: Pencil, Contenu: Pencil,
  Typography: Type, 'Text box': Frame, 'Text outline': Type, Letters:Highlighter, Source:Images, 'Colour filters':SwatchBook, Position: Move, Crop, Framing:Scan, Focus:Crosshair, Edges:SquareDashed, Fill: SwatchBook, Border:SquareDashed,Finish:Gradient,
  Dimensions:Frame, Limits:Scan, Spacing:Box, Shadow:SunDim, Visibility:Blend,
  'Stack order': Layers3, Animation: Film, Shape: Shapes,
}
// The replacement catalogue has its own independent group headings.
// It stays available when the layer's name and parent fields are folded.
function ElementBrowser({a}: {a:Engine}) {
  const {visible}=useSection('Content')
  if(!visible)return null
  return <Suspense fallback={<small>…</small>}>
    <VectorSource l={a.item!.l} change={a.patch} fr={a.fr}/>
  </Suspense>
}

function Section({
  initiallyOpen = false,
  title,
  caption,
  toggleLabel,
  summary,
  children,
  tone,
}: {
  title: string
  tone?:ActionTone
  caption?: string
  toggleLabel?: string
  initiallyOpen?: boolean
  summary?: string
  children: ReactNode
}) {
  const [manual, toggle] = useState(initiallyOpen)
  const {fr,locked,visible,expand,count,restore,jump,query}=useSection(title)
  const el=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    if(!visible||jump?.section!==title)return
    toggle(true)
    const raf=requestAnimationFrame(()=>{
      el.current?.scrollIntoView({block:'start'})
      if(jump.focus)el.current?.querySelector<HTMLButtonElement>('.pe-summary')?.focus({preventScroll:true})
    })
    return ()=>cancelAnimationFrame(raf)
  },[jump,visible,title])
  const Icon=sectionIcons[title]??Settings2
  useLayoutEffect(()=>{if(visible&&expand)toggle(true)},[visible,expand,query])
  const show=manual
  if(!visible)return null
  return (
    <div className="pe-section" data-setting={title} ref={el}>
      <div className="vf-summary">
      <button type="button" className="pe-summary" aria-label={toggleLabel} aria-expanded={show} onClick={() => toggle(!show)}>
        <ActionIcon icon={Icon} tone={tone??sectionTone[title]}/><b>{caption ?? title}</b>
        {summary&&!show&&<small title={summary}>{summary}</small>}
        {show ? <ChevronDown /> : <ChevronRight />}
      </button>
      {!!count && <button className="vf-reset" type="button" disabled={locked} title={(fr?'Réinitialiser · ':'Reset · ')+(caption??title)} aria-label={(fr?'Réinitialiser · ':'Reset · ')+(caption??title)}
        onClick={restore}>{count}<RotateCcw/></button>}
      </div>
      {show && <fieldset className="vf-fields" disabled={locked}>{children}</fieldset>}
    </div>
  )
}
// Motion is a set of peer disclosures. Keep the preview, reset action,
// timing and exit controls outside the effect settings.
function MotionSections({children}:{children:ReactNode}) {
  const {visible,locked,jump,query,fr,count,restore}=useSection('Animation')
  const root=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    if(!visible||(!query&&jump?.section!=='Animation'))return
    const term=normalise(query||jump?.query||'')
    const selector=/tip |jitter|frequen|pointe|vibration|hand adj|reglages de la main/.test(term)?'.om-hand-adjustments':
      /hand|main|marker|pen|stylus|chalk|craie|stylo|dessin|draw|feutre|skin/.test(term)?'.om-hand':
      /window|until|show from|entrance|visibil|entree/.test(term)?'.om-window':
      /timing|time|cue|duration|debut|minutage|duree/.test(term)?'.om-timing':''
    const panel=root.current!
    const match=selector ? panel.querySelector(selector) : term && Array.from(panel.querySelectorAll('.sv-fold>summary'))
      .find(s=>normalise(s.getAttribute('aria-label')||'').includes(term))?.parentElement
    const target=match||panel.querySelector('.om-settings')
    revealSetting(target)
    if(!query)target?.scrollIntoView({block:'nearest'})
  },[visible,jump,query])
  if(!visible)return null
  return <div ref={root} className="pe-section vf-motion-sections" data-setting="Animation">
    {!!count&&<div className="vf-summary"><button type="button" className="vf-reset" disabled={locked}
      onClick={restore}><RotateCcw/>{fr?'Réinitialiser l’animation':'Reset motion'} · {count}</button></div>}
    <fieldset disabled={locked}>{children}</fieldset>
  </div>
}
type Engine = ReturnType<typeof useCanvas>
const layerIcons = {
  element: Shapes,
  text: Type,
  brand: ScanLine,
  line: Minus,
  ellipse: Circle,
  box: Square,
  image: Image,
}
const typeNames = {
  element: 'Element',
  text: 'Text',
  brand: 'Logo',
  line: 'Line',
  ellipse: 'Ellipse',
  box: 'Rectangle',
  image: 'Image',
}
function TextTools({ a, more, compactActions=false }: { a: Engine; more: () => void; compactActions?:boolean }) {
  const it = a.item
  if (a.group || !it || it.l.kind !== 'text' || it.l.hidden || it.l.locked) return null
  if(compactActions&&!a.editing){
    const t=(en:string,french:string)=>a.fr?french:en
    return <div className="pe-text-tools pe-image-tools ss-mobile-text-actions" role="toolbar"
      aria-label={t('Text actions','Actions de texte')}>
      <Tool title="Edit on canvas" hint={a.fr?'Modifier le texte':undefined} icon={Pencil} run={()=>a.select(it.l.id,true)}>
        {t('Edit text','Modifier')}
      </Tool>
      <Tool access="layer.duplicate" title={t('Duplicate selected text','Dupliquer le texte')} icon={CopyPlus} run={a.duplicate}/>
      <Tool title={t('Delete selected text','Supprimer le texte')} icon={Trash2} run={a.remove}/>
      <Tool title="More typography settings" hint={a.fr?'Autres réglages du texte':undefined} icon={Ellipsis} run={more}/>
    </div>
  }
  const al = ['left', 'center', 'right'] as const
  const Align = [AlignLeft, AlignCenter, AlignRight][al.indexOf(it.align)]
  return (
    <div
      className={'pe-text-tools sv-text-command-bar' + (a.editing ? ' writing' : '')}
      aria-label="Format selected words"
      role="toolbar"
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) e.preventDefault()
      }}
    >
      <FontPicker compact label="Font family" value={a.words ? a.selectedStyle.typeface ?? it.face : it.face} onChange={face => a.words ? a.applyLetters({typeface:face}) : a.patch({face})} fr={a.fr} />
      <i className="pe-sep" />
      <Num
        caption={<></>}
        text="Font size"
        value={it.nominal}
        min={8}
        max={400}
        compact
        stepAccess={['action.canvas.decrease_size','action.canvas.increase_size']}
        stepLabels={['Decrease size','Increase size']}
        change={(size) => a.patch({ size })}
      />
      <i className="pe-sep" />
      <div className="sv-text-emphasis" role="group" aria-label={a.fr?'Emphase':'Text emphasis'}>
      {(['bold', 'italic', 'underline'] as const).map((k, n) => (
        <Tool
          key={k}
          title={k.charAt(0).toUpperCase() + k.slice(1)}
          icon={[Bold, Italic, Underline][n]} tone="article"
          active={a.words?(a.selectedStyle[k]??(k==='bold'&&it.bold)):a.active(k)}
          run={() => a.words?a.applyLetters({[k]:!(a.selectedStyle[k]??(k==='bold'&&it.bold))}):a.formatKey(k)}
        />
      ))}
      </div>
      <i className="pe-sep" />
      <div className="vf-extra-text">
        <Tool access="layer.strike" title={a.fr?'Barrer la sélection':'Strike selected text'} icon={Strikethrough} active={!!a.selectedStyle.strike}
          run={()=>a.applyLetters({strike:!a.selectedStyle.strike})}/>
        <Tool access="layer.subscript" title={a.fr?'Mettre en indice':'Set subscript'} icon={Subscript} active={a.selectedStyle.script==='sub'}
          run={()=>a.applyLetters({script:a.selectedStyle.script==='sub'?undefined:'sub'})}/>
        <Tool access="layer.superscript" title={a.fr?'Mettre en exposant':'Set superscript'} icon={Superscript} active={a.selectedStyle.script==='super'}
          run={()=>a.applyLetters({script:a.selectedStyle.script==='super'?undefined:'super'})}/>
        <Tool access="layer.highlight" title={a.fr?'Surligner la sélection':'Highlight selected text'} icon={Highlighter} active={!!a.selectedStyle.highlight}
          run={()=>a.applyLetters({highlight:a.selectedStyle.highlight?undefined:'#ffe495'})}/>
        <i className="pe-sep"/>
      </div>
      <label className="pe-format sv-text-align">
        <ActionIcon icon={Align} tone="carousel"/>
        <ChevronDown />
        <select data-access="layer.align"
          aria-label="Text alignment"
          value={it.align}
          onChange={(e) => a.patch({ align: e.target.value as Layer['align'] })}
        >
          {al.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <i className="pe-sep" />
      <label className="pe-color" title="Text colour" style={{ borderBottomColor: (a.words?a.selectedStyle.ink:a.ink.ink) ?? it.ink }}>
        A
        <input data-access="layer.ink"
          type="color"
          aria-label="Text colour"
          value={(a.words?a.selectedStyle.ink:a.ink.ink) ?? it.ink}
          onChange={(e) => a.words?a.applyLetters({ink:e.target.value}):a.apply({ ink: e.target.value })}
        />
      </label>
      <label
        className="pe-color pe-frame-colour"
        title="Text background colour"
        style={{ backgroundColor: it.l.textBackground }}
      >
        <ActionIcon icon={PanelsTopLeft} tone="post" size={16} />
        <input data-access="action.canvas.text_frame_fill"
          type="color"
          aria-label="Text frame fill"
          value={it.l.textBackground ?? '#ffffff'}
          onChange={(e) => a.patch({ textBackground: e.target.value })}
        />
      </label>
      <Tool title="More typography settings" icon={Ellipsis} run={more} />
      <i className="pe-sep" />
      {a.editing && <Tool title="Cancel edits" icon={X} run={a.cancel} />}
      <Tool
        title={a.editing ? 'Finish editing' : 'Edit on canvas'}
        icon={a.editing ? Check : Pencil}
        kind="sv-text-edit"
        run={() => (a.editing ? a.finish() : a.select(it.l.id, true))}
      />
    </div>
  )
}

function TextRange({a,text,edit}:{a:Engine;text:string;edit:(value:string)=>void}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const [count,set] = useState(1)
  const t = (en:string,fr:string)=>a.fr?fr:en
  function pick(initials:boolean) {
    const field=ref.current
    if(!field) return
    const [start,end] = initials ? initialRange(text,count) : [0,0]
    field.focus({preventScroll:true})
    field.setSelectionRange(start,end)
    a.selectWords(start,end)
  }
  return <>
    <textarea ref={ref} rows={3} aria-label={t('Selected text','Texte sélectionné')} value={text}
      placeholder={emptyTextPrompt(a.item?.l.field, a.fr)} maxLength={4000}
      onKeyDown={e=>rangeKey(e,key=>a.words?a.applyLetters({[key]:!a.selectedStyle[key]}):a.formatKey(key))}
      onSelect={e=>a.selectWords(e.currentTarget.selectionStart,e.currentTarget.selectionEnd)}
      onChange={e=>edit(e.target.value)} />
    {!!text.trim() && <>
    <div className="ss-initials">
      <button type="button" onClick={()=>pick(true)}>
        {t('Select first','Sélectionner')}{' '}{count===1?t('letter','la lettre'):t('letters','les lettres')}
      </button>
      <input data-access="action.canvas.initial_character_count" aria-label={t('Initial character count','Nombre de caractères')} type="number"
        value={count} min={1} max={100} onChange={e=>set(Math.max(1,Math.min(100,Math.floor(+e.target.value))))} />
      <button type="button" disabled={!a.words} onClick={()=>pick(false)}>{t('Reset','Annuler')}</button>
    </div>
    <small className="ss-range-tip" role="status">{a.words ?
      t('Style the selection in the toolbar or Appearance.','Modifiez la sélection dans la barre d’outils ou dans Aspect.') :
      t('Select letters to style them separately.','Sélectionnez des lettres à mettre en forme.')}</small>
    </>}
  </>
}
function AlignFields({a}:{a:Engine}) {
  const it=a.item!, {w,h}=a.scene
  const parent=layerGroup(a.scene,it.l,it.l.folderId)
  const [inside,setInside]=useState(false)
  const target=inside&&parent?parent:{x:0,y:0,w,h}
  const t=(en:string,fr:string)=>a.fr?fr:en
  const label=t('Align to','Aligner sur')
  return <>
    {parent&&<ValuePair label={label}><select aria-label={label} value={inside?'group':'page'} onChange={e=>setInside(e.target.value==='group')}>
      <option value="page">Page</option><option value="group">{t('Group','Groupe')} · {parent.layer.folderName}</option>
    </select></ValuePair>}
    <div className="pe-align">
      {[AlignStartVertical,AlignCenterVertical,AlignEndVertical,AlignStartHorizontal,AlignCenterHorizontal,AlignEndHorizontal].map((ic,n)=>
        <Tool key={n} title={['Align left','Centre horizontally','Align right','Align top','Centre vertically','Align bottom'][n]}
          hint={a.fr?['À gauche','Centrer horizontalement','À droite','En haut','Centrer verticalement','En bas'][n]:undefined} icon={ic} tone="carousel"
          run={()=>a.patch(n<3?{x:limit((target.x+(target.w-it.w)*n/2)/w,0,1)}:
            {y:limit((target.y+(target.h-it.h)*(n-3)/2)/h,0,1)})}/>)}
    </div>
  </>
}

export function Inspector({
  a,
  x,
  change,
  hide,
  jump,
  view,
  replacePhoto,
  playOnPage,
  stopOnPage,
  phone=false,
}: {
  phone?:boolean
  replacePhoto?:()=>void
  playOnPage?:()=>void
  stopOnPage?:()=>void
  view?: PageView
  jump?: PropertyJump
  a: Engine
  x: EditorProps
  change: (d: Partial<Page>) => void
  hide: () => void
}) {
  const rights = usePolicy()
  const it = a.item,
    { w, h } = a.scene,
    [pw, ph] = formatInfo(x.p.format)
  const master = x.p.pages[x.i] || x.p.pages[0]
  const pg = pageForSize(master, x.p.format)
  if(a.multiple)return <MultiArrange a={a} page={pg} hide={hide} change={change}/>
  if (a.activeFolder&&!a.group) return <EmptyInspector key={a.activeFolder} a={a} page={pg} hide={hide}/>
  if (a.group) return <GroupInspector project={x.p} page={pg} format={x.p.format} change={change} key={a.group.layer.folderId}
    a={a} hide={hide} jump={jump?.layer===a.activeFolder?jump:undefined} />
  if (!it) return <PageInspector x={x} pg={pg} change={change} hide={hide}
    Section={Section} view={view} safe={a.guides} toggleSafe={a.toggleGuides}/>
  const posterText=!phone&&x.p.contentType==='poster'&&it.l.kind==='text'
  const l = it.l,
    Icon = layerIcons[l.kind]
  const t=(en:string,fr:string)=>a.fr?fr:en
  const shapeProps={item:it,scene:a.scene,patch:a.patch,fr:a.fr,pixelHeight:ph,
    palette:pg.brand?[pg.brand.ink,pg.brand.paper,pg.brand.accent]:[]}
  const opacity = (l.opacity ?? 1) * 100
  const left = (it.x / w) * pw,
    top = (it.y / h) * ph,
    width = (it.w / w) * pw,
    height = (it.h / h) * ph
  const field = (
    n: string,
    v: number,
    max: number,
    change: (v: number) => void,
    min = 0,
    caption?: ReactNode,
    unit = '',
  ) => <Num text={n} value={v} change={change} min={min} max={max} caption={caption} unit={unit} />
  const ink = (a.words ? a.selectedStyle.ink : a.ink.ink) || it.ink
  const layerTone:ActionTone=l.visual?'infographic':l.kind==='text'||l.kind==='brand'?'article':l.kind==='image'?'diagram':'infographic'
  return (
    <EditorSidePanel side="inspector" className="pe-inspect vf-inspect" role="region" aria-label={a.fr?'Inspecteur':'Inspector'}>
      <InspectorTools posterText={posterText} phoneText={phone&&l.kind==='text'} jump={jump} key={JSON.stringify([pg.id,l.id,x.p.locale,x.p.format])} layer={l} fr={a.fr}
        reset={patch=>change(update(pg,l,shapePatch(l,patch)))}
        heading={<>
          {posterText&&<strong className="vf-inspector-title">{t('Inspector','Inspecteur')}</strong>}
          <ActionIcon icon={Icon} tone={layerTone}/>
          <b>{l.visual?graphicTitle(l.visual,a.fr):a.fr?({text:'Texte',element:'Élément',line:'Ligne',image:'Image',box:'Rectangle',ellipse:'Ellipse',brand:'Logo'} as Record<string,string>)[l.kind]??typeNames[l.kind]:typeNames[l.kind]}</b>
        </>}
        group={l.folderId&&<Tool title={(a.fr?'Sélectionner le groupe':'Select group')+' · '+l.folderName}
          icon={Group} run={()=>a.selectGroup(l.id,l.folderId!)}/>}
        actions={<>
          <Tool title={l.locked?'Unlock':'Lock'} hint={a.fr?(l.locked?'Déverrouiller':'Verrouiller'):undefined}
            icon={l.locked?LockKeyhole:LockKeyholeOpen} run={()=>a.patch({locked:!l.locked})}/>
          {phone?<button type="button" title="Close inspector" className="canvas-done" onClick={hide}>{t('Done','Terminé')}</button>:
            <Tool title="Close inspector" hint={a.fr?'Fermer les propriétés':undefined} icon={X} run={hide}/>}
        </>}
        colours={<SelectionColours a={a} phone={phone}/>}>
        <Section title="Content" tone={layerTone} initiallyOpen={posterText||!!l.visual} caption={l.kind==='element'?t('Layer details','Détails du calque'):t('Content','Contenu')}
          toggleLabel={l.kind==='element'?undefined:t('Toggle Content','Afficher le contenu')}
          summary={l.kind==='element'?l.name:undefined}>
          {l.visual&&<GraphicProperties layer={l} page={pg} fr={a.fr} patch={a.patch} select={a.selectMember} arrange={a.arrangeDiagram}/>}
          <ValuePair label={t('Name','Nom')}>
            <input data-access="layer.name" aria-label={t('Layer name','Nom du calque')} type="text" maxLength={60} placeholder={typeNames[l.kind]}
              value={l.name??''} onChange={e=>a.patch({name:e.target.value||undefined})}/>
          </ValuePair>
          {l.kind==='image'&&<PhotoSource a={a} replace={()=>x.media(photo=>a.patch({photo}),'Layer')}
            online={()=>x.onlineImage(photo=>a.patch({photo}),'Layer')}/>}
          {l.kind==='brand'&&<button data-access="action.canvas.brand_settings" className="pe-btn outline" onClick={()=>x.openTool('Brand')}><SwatchBook/>{t('Brand settings','Réglages de marque')}</button>}
          {l.kind==='text'&&<>
            <GlyphHelp item={it} change={a.patch} />
            <FrameFitNotice key={pg.id+l.id+x.p.locale} item={it} scene={a.scene} page={pg} format={x.p.format} lang={x.p.locale} change={a.patch}/>
            {l.field && <CopyScope page={master} format={x.p.format} lang={x.p.locale} field={l.field} change={change} />}
            <TextRange key={pg.id+l.id+x.p.locale} a={a} text={it.raw}
              edit={value => change(revise(pg, l, x.p.locale,value))}/>
            <button type="button" className="vf-adjust" disabled={l.hidden} onClick={()=>a.editing?a.finish():a.select(l.id,true)}>
              <ActionIcon icon={Pencil} tone="article"/>{a.editing?t('Finish on canvas','Terminer sur le canevas'):t('Edit text on canvas','Modifier sur le canevas')}
            </button>
          </>}
          {l.folderId&&<button data-access="action.canvas.parent" type="button" className="vf-adjust" onClick={()=>a.selectGroup(l.id,l.folderId!)}>
            <ActionIcon icon={Group} tone="carousel"/>{t('Parent','Parent')} · {l.folderName}</button>}
        </Section>
        {l.kind==='element'&&<ElementBrowser a={a}/>}
        {l.kind === 'text' && <>
          <Section title="Typography" initiallyOpen={phone||posterText} caption={t('Typography','Typographie')}>
            <FontPicker label="Typeface" value={a.words ? a.selectedStyle.typeface ?? it.face : it.face} onChange={face => a.words ? a.applyLetters({typeface:face}) : a.patch({face})} fr={a.fr} />
            <div className="vf-quick-type">
              <div className="pe-row">
                <small>{a.fr ? 'Corps' : 'Font size'}</small><span/>
                {field('Layer type size', it.nominal,400,size=>a.patch({size}),8,'Aa','px')}
              </div>
              <TypeFields a={a}/>
            </div>
            <div className="pe-pair">
              <div>
                <small>{t('Line height','Interligne')}</small>
                {field(
                  'Line height',
                  it.leading * 100,
                  250,
                  (v) => a.patch({ leading: v / 100 }),
                  80,
                  <MoveVertical />,
                  '%',
                )}
              </div>
              <div>
                <small>{t('Tracking','Approche')}</small>
                <Num
                  text="Tracking"
                  min={-24}
                  max={24}
                  step={0.1}
                  value={it.tracking}
                  change={(tracking) => a.patch({ tracking })}
                  caption={<MoveHorizontal />}
                  unit="px"
                />
              </div>
            </div>
          </Section>
          <TypeFill style={<fieldset disabled={l.locked} className="vf-fields"><BlendField a={a}/></fieldset>}>
            <SelectionColours a={a} fill hideLabel/>
            <fieldset disabled={l.locked} className="vf-fields">
              <div className="pe-row">
                <small>{t('Opacity','Opacité')}</small><span/>
                {field(t('Opacity','Opacité'),opacity,100,v=>a.patch({opacity:v/100}),0,<Blend/>,'%')}
                <Tool title={l.hidden?'Show layer':'Hide layer'} icon={l.hidden?EyeOff:Eye}
                  hint={a.fr?(l.hidden?'Afficher le calque':'Masquer le calque'):undefined}
                  run={()=>a.patch({hidden:!l.hidden})}/>
              </div>
            </fieldset>
          </TypeFill>
          <Section title="Text box" caption={t('Text box','Zone de texte')}>
            <div className="pe-row">
              <small>{t('Width','Largeur')}</small>
              <span />
              <Tool access="action.canvas.auto_width" title={t('Fit text','Ajuster au texte')} hint={t('Fit to the content as the text changes','Ajuster au contenu à mesure que le texte change')} active={l.w === undefined && l.x !== undefined} run={a.autoWidth}>
                {t('Fit text','Ajuster')}
              </Tool>
              <Tool access="action.canvas.fixed_width" title={t('Fixed width','Largeur fixe')} active={l.w !== undefined} run={() => a.patch({ w: it.w / w })}>
                {t('Fixed','Fixe')}
              </Tool>
            </div>
          </Section>
          <Section title="Letters" caption={t('Letter styling','Style des caractères')}>
            {a.letters}
          </Section>
        </>}
        <Section title="Stack order" caption={a.fr?'Ordre des calques':'Layer order'}>
          <StackOrder a={a}/>
        </Section>
        <Section title="Position" initiallyOpen={posterText}>
          <AlignFields a={a}/>
          <div className="pe-pair">
            {field('X',left,Math.max(0,pw-width),v=>a.patch({x:v/pw}))}
            {field('Y',top,Math.max(0,ph-height),v=>a.patch({y:v/ph}))}
            {field('Rotation',l.angle??0,180,angle=>a.patch({angle}),-180,<RotateCw/>,'°')}
            {field('Opacity',opacity,100,v=>a.patch({opacity:v/100}),0,<Blend/>,'%')}
          </div>
          <TransformFields a={a}/>
        </Section>
        <Section title="Dimensions" initiallyOpen={posterText} caption={t('Dimensions','Dimensions')}>
          <div className="pe-pair">
            <div><small>{t('Width','Largeur')}</small>
              {field('Width',width,pw-left,v=>a.resize(v),Math.ceil(pw*.01),'W','px')}</div>
            <div><small>{t('Height','Hauteur')}</small>
              {field('Height',height,ph-top,v=>a.resize(undefined,v),Math.ceil(ph*.001),'H','px')}</div>
          </div>
        </Section>
        <Section title="Limits" caption={t('Resize limits','Limites de taille')}>
          <LimitFields a={a} pw={pw} ph={ph} width={width} height={height}/>
        </Section>
        {l.kind==='text'&&<Section title="Spacing" initiallyOpen={phone} caption={t('Padding','Marges internes')}>
          <SpacingFields a={a} width={width}/>
        </Section>}
        {supports(l,'stroke')&&<Section title="Shape" initiallyOpen={!!l.pen} caption={l.pen?t('Stroke','Tracé'):l.kind==='line'?t('Line','Trait'):t('Shape','Forme')}>
          <ShapeControls {...shapeProps}/>
        </Section>}
        {l.kind==='text'&&<>
        <Section title="Shadow" initiallyOpen={phone||posterText} caption={t('Shadow','Ombre')}>
          <ShadowFields a={a}/>
        </Section>
        </>}
        {l.kind==='text'&&
          <Section title="Text outline" caption={t('Outline','Contour du texte')}>
            <div data-access="layer.textOutlineWidth" className="pe-row">
              <small>{t('Width','Épaisseur')}</small><span/>
              <Num text={t('Glyph outline width','Épaisseur du contour du texte')} min={0} max={30} step={.5}
                caption={<MoveHorizontal/>} unit="%" value={l.textOutlineWidth??0}
                change={textOutlineWidth=>a.patch({textOutlineWidth})}/>
            </div>
            <ColourField fr={a.fr} access="layer.textOutlineInk"
              name={t('Glyph outline colour','Couleur du contour du texte')} value={outlineInk(l)}
              change={textOutlineInk=>a.patch({textOutlineInk})}
              palette={shapeProps.palette}/>
          </Section>
        }
        {l.kind === 'image' ? <>
          {!x.inVideo&&<>
            <Section title="Source" caption={t('Source','Source')} initiallyOpen>
              <PhotoPreviewSource a={a} replace={replacePhoto??(()=>x.media(photo=>a.patch({photo}),'Layer'))} hide={hide}/>
            </Section>
            <Section title="Adjustments" caption={t('Adjustments','Réglages')} initiallyOpen>
              <PhotoAdjustments a={a}/>
            </Section>
            <Section title="Colour filters" caption={t('Colour filters','Filtres de couleur')}>
              <PhotoFilters a={a}/>
            </Section>
          </>}
          <Section title="Crop" caption={t('Photo shape & fit','Forme et cadrage')}>
            {x.inVideo ? <button data-access="action.canvas.crop_on_canvas" className="pe-btn" onClick={x.canvas}>{a.fr?'Recadrer dans Canvas':'Crop on Canvas'}</button> : <PhotoControls a={a} hide={hide} />}
          </Section>
          <Section title="Framing" caption={t('Framing','Cadrage précis')}>
            {field(
              'Zoom',
              (l.zoom || 1) * 100,
              400,
              (v) => a.patch({ zoom: v / 100 }),
              100,
              undefined,
              '%',
            )}
            {field('Horizontal', (l.cropX ?? 0.5) * 100, 100, (v) => a.patch({ cropX: v / 100 }))}
            {field('Vertical', (l.cropY ?? 0.5) * 100, 100, (v) => a.patch({ cropY: v / 100 }))}
          </Section>
          {!x.inVideo&&<>
            <Section title="Focus" caption={t('Focal point','Point focal')}>
              <FocalPoint a={a}/>
            </Section>
            <Section title="Edges" caption={t('Crop by edge','Recadrer par bord')}>
              <CropEdges a={a}/>
            </Section>
          </>}
        </> : (
          l.kind !== 'brand' && !l.outlineOnly && (
            <Section title="Fill" caption={a.fr ? 'Remplissage' : 'Fill'}>
              {!l.outlineOnly && <ColourField fr={a.fr}
                name={pigments[l.elementId!]?t('Outline','Contour'):t('Layer colour','Couleur du calque')}
                value={ink}
                change={(ink) => l.kind !== 'text' ? a.patch({ ink }) : a.words ? a.applyLetters({ink}) : a.apply({ ink })}
                palette={pg.brand ? [pg.brand.ink, pg.brand.paper, pg.brand.accent] : []}
              />}
              {l.kind==='element'&&pigments[l.elementId!]&&
                <button type="button" className="pe-btn vf-adjust"
                  disabled={l.locked||(!l.elementPalette&&l.ink===contour)}
                  onClick={()=>a.patch({elementPalette:undefined,ink:contour})}>
                  {t('Restore illustration colours','Rétablir les couleurs de l’illustration')}
                </button>}
              {l.kind === 'element' && (
                <ColourField fr={a.fr}
                  name={a.fr ? 'Fond de l’élément' : 'Element background'}
                  value={l.elementPaper}
                  change={elementPaper => a.patch({ elementPaper })}
                  clear={() => a.patch({ elementPaper: undefined })}
                  palette={pg.brand ? [pg.brand.ink, pg.brand.paper, pg.brand.accent] : []}
                />
              )}
              {l.kind === 'text' && (
                <ColourField fr={a.fr}
                  name={t('Text background','Fond du texte')}
                  value={l.textBackground}
                  change={(textBackground) => a.patch({ textBackground })}
                  clear={() => a.patch({ textBackground: undefined })}
                />
              )}
            </Section>
          )
        )}
        {supports(l,'paper')&&<Section title="Fill" caption={t('Background','Fond')}>
          <ColourField fr={a.fr} name={t('Frame background','Fond du cadre')} value={l.framePaper} change={framePaper=>a.patch({framePaper})}
            clear={()=>a.patch({framePaper:undefined})} palette={shapeProps.palette}/>
        </Section>}
        {supports(l,'shape')&&<Section title="Border" caption={t('Border','Contour')}>
          <BorderControls {...shapeProps}/>
        </Section>}
        {supports(l,'frame')&&<Section title="Border" caption={t('Border & corners','Bordure et coins')}>
          <FrameFields a={a}/>
        </Section>}
        {canFinish(l)&&!l.outlineOnly&&<Section title="Finish" caption={t('Gradient & texture','Dégradé et motif')}>
          <FinishControls {...shapeProps}/>
        </Section>}
        {l.kind!=='text'&&<>
        <Section title="Shadow" initiallyOpen={phone||posterText} caption={t('Shadow','Ombre')}>
          <ShadowFields a={a}/>
        </Section>
        </>}
        <Section title="Visibility" caption={t('Blending & visibility','Fusion et visibilité')}>
          <BlendField a={a}/>
          <div className="pe-row">
            <small>{t('Opacity','Opacité')} {Math.round(opacity)}%</small>
            <input data-access="layer.opacity" aria-label={t('Layer opacity','Opacité du calque')} type="range" min={0} max={100} value={opacity} onChange={e=>a.patch({opacity:+e.target.value/100})}/>
            <Tool title={l.hidden?'Show layer':'Hide layer'} icon={l.hidden?EyeOff:Eye} run={()=>a.patch({hidden:!l.hidden})}/>
          </div>
        </Section>
        {rights.enabled('video') && <MotionSections>
          {l.motion&&<ScenePreview fr={a.fr} project={x.p} page={pg} selected={l.id} playOnPage={playOnPage} stopOnPage={stopOnPage}/>}
          <MotionPanel changePage={change} l={l} fr={a.fr} page={pg} project={x.p} patch={a.patch}/>
          <InspectorFold icon={CalendarClock} title={t('Visibility window','Plage de visibilité')} className="om-window"
            summary={((l.window?.start??0)*pg.duration).toFixed(1)+' – '+((l.window?.end??1)*pg.duration).toFixed(1)+' s'}>
          <TimingFields a={a} duration={pg.duration}/>
          {pg.timing?.source ? (
            <div className="pe-num">
              Clip duration <b>{pg.duration.toFixed(1)} s</b>
            </div>
          ) : (
            field(
              'Duration',
              pg.duration,
              15,
              (n) => change({ duration: Math.round(n) }),
              1,
              undefined,
              's',
            )
          )}
          </InspectorFold>
        </MotionSections>}
      </InspectorTools>
      <div className="pe-edit-foot">
        <Tool access="layer.duplicate" title="Duplicate object" icon={Copy} run={a.duplicate}>
          Duplicate
        </Tool>
        <i className="pe-sep" />
        <Tool title="Delete object" icon={Trash2} run={a.remove} disabled={l.locked}>
          Delete
        </Tool>
      </div>
    </EditorSidePanel>
  )
}
export function CanvasView(x: EditorProps & { sheetOpen?: boolean; sizing?: boolean; brandBrowser?: boolean; browser?: ReactNode; closeBrowser?: () => void }) {
  const rights=usePolicy()
  const { p, edit, select, openTool, notify } = x,
    i = limit(x.i, 0, p.pages.length - 1),
    master = p.pages[i]
  const pg = useMemo(() => pageForSize(master, p.format), [master, p.format])
  const [pw, ph] = formatInfo(p.format),
    ratio = pw / ph
  const [docked, dock] = useState(innerWidth <= 1100)
  const [library, browseLibrary] = useState(false)
  const [panel, setPanel] = useState(innerWidth > 1100 ? 'Layers' : ''),
    [inspect, setInspect] = useState(innerWidth > 1100)
  const pendingDrop=useRef<Placement|undefined>(undefined)
  useLayoutEffect(()=>{pendingDrop.current=undefined},[p.id,pg.id,rights.plan,x.workspaceKey])
  const [drawing,draw]=useState(false)
  const [pen,setPen]=useState<Pen>(initialPen)
  useEffect(()=>draw(false),[p.id,i,docked,x.sheetOpen])
  useEffect(()=>{if(!rights.can('projects.write')||!rights.enabled('shape.line'))draw(false)},[rights])
  const [gallery,showGallery]=useState<Gallery>()
  const [saved,showSaved]=useState(false)
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 1101px)')
    const sync = () => {
      dock(!wide.matches)
      showGallery(undefined)
      setPanel(wide.matches ? 'Layers' : '')
      setInspect(wide.matches)
    }
    wide.addEventListener('change', sync)
    return () => wide.removeEventListener('change', sync)
  }, [])
  const [modal, show] = useState(''),
    [zoom, Z] = useState(1),
    [collapsed, collapse] = useState(() => !docked && p.pages.length === 1 && p.contentType !== 'carousel'),
    [focus, F] = useState(false)
  useEffect(() => {
    if (p.pages.length > 1) collapse(false)
  }, [p.pages.length])
  const [search, query] = useState('')
  const [spacePan,setSpacePan]=useState(false)
  const panHeld=useRef(false)
  const panDrag=useRef<{id:number;x:number;y:number;left:number;top:number}|undefined>(undefined)
  const narrow = useNarrowTools()
  const phone=narrow==='phone'
  const compactPoster=compactPosterChrome(p.contentType,!!p.mockup,!docked)
  const structured=!docked&&(p.contentType==='poster'||p.contentType==='carousel')
  const addLayer=p.locale==='fr'?'Ajouter un calque':'Add layer'
  const done=p.locale==='fr'?'Terminé':'Done'
  const sections = useOutlineSections(narrow==='phone','layers')
  const footerHints = useHints()
  const barHints = useHints()
  const { onExpand: expand } = sections.layers
  const closeTitle = p.locale === 'fr' ? 'Fermer le panneau' : 'Collapse panel'
  const [fit, resize] = useState(450)
  const faces = useLocalFaces()
  const cv = useRef<HTMLCanvasElement>(null),
    stage = useRef<HTMLDivElement>(null)
  const change = (d: Partial<Page>, remember = true, group?: symbol) =>
    edit({ pages: p.pages.map((g, n) => (i === n ? { ...g, ...sharedPatch(master, p.format, flowPatch(pg,d,p.format,p.locale)) } : g)) }, remember, group)
  const [frames] = useState(frameBuffer)
  const [rulersInitially]=useState(()=>p.contentType==='carousel'||p.contentType==='poster'||(!docked&&!p.mockup))
  // On phones optional rulers cost a meaningful part of the artwork width.
  // An explicit saved ruler preference still wins over the responsive default.
  const guides=useGuideSettings(!phone&&rulersInitially,pw,ph)
  const {grid:gridLines,rulers}=guides
  const [rulerSettingsRequest,requestRulerSettings]=useState(0)
  const showGrid=(grid:boolean)=>guides.update({grid})
  const showRulers=(rulers:boolean)=>guides.update({rulers})
  const a = useCanvas({
    overlays:guides,
    isolateCropPreview:true,
    board:cv,
    onPreviewStart:frames.clear,
    p: pg,
    lang: p.locale,
    format: p.format,
    platform: guideTarget(p),
    change,
    cancelEdit: x.cancelEdit || x.undo,
    closePanel: inserted => {
      if(inserted)return finishInsert()
      if (innerWidth <= 1100) {
        setPanel('')
        setInspect(false)
      }
    },
    notify,
    inactive: false,
  })
  const { item, scene } = a
  const [pagePreview,setPagePreview]=useState<{project:Project;page:Page;layer:string;board:HTMLElement}>()
  const canPreviewOnPage=structured&&!x.sizing&&!a.editing&&!a.cropping&&!drawing&&!a.multiple&&
    !!item?.l.motion&&!item.l.hidden&&rights.enabled('video')&&rights.enabled('motion.enabled')
  const livePreview=pagePreview&&canPreviewOnPage&&pagePreview.project===p&&pagePreview.page===pg&&
    pagePreview.layer===item?.l.id?pagePreview:undefined
  useEffect(()=>{if(pagePreview&&!livePreview)setPagePreview(undefined)},[pagePreview,livePreview])
  const playOnPage=canPreviewOnPage?()=>{
    const board=a.frame.current
    if(!livePreview&&board&&item&&rights.requireAccess('motion.enabled'))
      setPagePreview({project:p,page:pg,layer:item.l.id,board})
  }:undefined
  useEffect(()=>draw(false),[a.selection])
  function insertLayers(added:Layer[], label:string, target?:Layer) {
    if (!a.insertLayers(added,label,target)) return false
    finishInsert()
    return true
  }
  function reuseLayers(layers: Layer[], selection: string, folder?: string, containers?:Page['containers']) {
    const destination={layers,containers:containers??pg.containers}
    if(a.activeFolder){
      const patch=moveContainer({...pg,...destination},{layer:selection,folder},a.activeFolder)
      if(!patch){
        notify(a.fr?'Vérifiez le verrouillage et la profondeur des groupes.':'Check group locks and nesting depth.')
        return
      }
      change(patch)
    }else change(destination)
    if (folder) a.selectGroup(selection, folder)
    else a.selectMember(selection)
    finishInsert()
  }
  function finishInsert() {
    showGallery(undefined)
    query('')
    expand(true)
    setPanel(docked ? '' : 'Layers')
    setInspect(!docked)
  }
  useEditorTarget(x, pg, a)
  const requestedPage=useRef<string|undefined>(undefined)
  function inspectPage(n:number){
    if(n===i){
      a.reset()
      details()
    }else{
      requestedPage.current=p.pages[n].id
      select(n)
    }
  }
  useEffect(()=>{
    if(requestedPage.current===pg.id){
      a.reset()
      details()
    }
    requestedPage.current=undefined
  },[pg.id])
  useEffect(() => {
    const mounted = cv.current
    return () => {
      frames.clear()
      if (mounted) mounted.width = 0
    }
  }, [frames])
  const liveScale = a.editing ? interactionScale(pw, ph, scene.w * a.scale, window.devicePixelRatio) : 1
  useEffect(() => frames.submit(
    c => paint(c, pg, p.format, p.locale, liveScale, 0, a.editing ? a.selection : '', false, undefined, a.preparedScene),
    () => a.preview.current ? null : cv.current,
    () => notify('Could not render this page.'),
  ), [frames, docked, liveScale, pg, p.format, p.locale, a.preparedScene, a.editing, a.editing ? a.selection : '', faces, a.restoreFrame])
  useLayoutEffect(() => {
    const ob = new ResizeObserver(([r]) =>
      resize(boardFit(r.contentRect,ratio,structured&&!focus,
        window.matchMedia('(min-width:1101px) and (max-width:1439px) and (min-height:740px) and (max-height:835px)').matches)),
    )
    ob.observe(stage.current!)
    return () => ob.disconnect()
  }, [ratio, docked, structured, focus])
  const close = () => show('')
  const movePage = (from: number, to: number) => {
    if (from === to || to < 0 || to >= p.pages.length) return
    if(!rights.requireAccess('page.order'))return
    const {pages,index}=reorder(p.pages,i,from,to)
    edit({ pages })
    select(index)
  }
  const append = (copy = false, afterId = master.id) => {
    if(!rights.can('projects.write')||!rights.requireAccess(copy?'page.copy':'page.add'))return
    const after=p.pages.findIndex(g=>g.id===afterId)
    if(after<0)return
    const source=p.pages[after]
    if (p.pages.length >= rights.pages)
      return notify(
        !features.plans || rights.matrix ? 'Page limit · '+rights.pages : x.currentPlan !== 'Free'
          ? 'Each design supports up to 20 pages.'
          : 'Free designs support five pages.',
      )
    const pages = p.pages.slice()
    pages.splice(after + 1, 0, copy ? clonePage(source) : withGroupPath(blankPage(source.brand),groupPath(source)))
    edit({ pages })
    select(after + 1)
  }
  const pageDelete = () => {
    if (p.pages.length < 2) return
    edit({ pages: p.pages.filter((_, n) => n !== i) })
    select(Math.min(i, p.pages.length - 2))
    close()
  }
  const [replacement,targetImage]=useState<{page:string;layer:string}>()
  const replacing=!!replacement&&replacement.page===pg.id&&replacement.layer===item?.l.id&&
    item.l.kind==='image'&&!item.l.locked&&!item.l.hidden
  useEffect(()=>{
    if(!replacement)return
    if(gallery!=='Media'||!replacing){
      targetImage(undefined)
      if(gallery==='Media')showGallery(undefined)
    }
  },[gallery,replacing,replacement])
  function openGallery(name:Gallery,mine=false,replace=false) {
    const key=railKey(name)
    if(name!==gallery&&key&&!rights.requireAccess(key))return
    draw(false)
    if (x.browser) x.closeBrowser?.()
    if (!docked) setPanel('Layers')
    else if(name==='Media'){setPanel('');setInspect(false)}
    targetImage(replace&&item?{page:pg.id,layer:item.l.id}:undefined)
    showSaved(mine)
    showGallery(old=>old===name&&!replace?undefined:name)
  }
  const menu = (which: string) => {
    showGallery(undefined)
    draw(false)
    if (x.browser) x.closeBrowser?.()
    setPanel(panel === which && !drawing && !gallery && !x.browser ? '' : which)
    if (innerWidth <= 1100) setInspect(false)
  }
  const [jump,jumpTo]=useState<PropertyJump>()
  useEffect(()=>jumpTo(undefined),[pg.id,a.selection,a.activeFolder])
  const goTo=(tab:Tab,section:string,query?:string,layer=a.activeFolder??a.selection,focus=false)=>{
    a.showPaint(undefined)
    if(!item&&layer)a.selectMember(layer)
    details()
    jumpTo({layer,tab,section,query,focus})
  }
  const details = () => {
    draw(false)
    showGallery(undefined)
    F(false)
    setInspect(true)
    if (innerWidth <= 1100) setPanel('')
  }
  const inspectText = (id: string) => {
    close()
    a.selectMember(id)
    details()
    jumpTo({layer:id,tab:'Content',section:'Content'})
  }
  // Search can take a blank page directly to its headline controls without
  // selecting an empty text slot just because the page opened.
  const searchItem=item??(!pg.layers?.length&&pg.style===12&&!pg[p.locale].title
    ?scene.items.find(({l})=>l.field==='title'&&!l.hidden&&!l.locked):undefined)
  const active = drawing?'Draw':x.browser?(x.brandBrowser?'Brand':'Backgrounds'):gallery??panel
  useEffect(()=>{
    if((narrow==='full' && modal==='More tools') || (!compactPoster && modal==='Design shortcuts')) show('')
  },[narrow,modal,compactPoster])
  const reusable=rights.can('projects.read')&&rights.can('projects.write')
  const pickMedia=()=>{showGallery(undefined);x.media(url=>replacing?a.patch({photo:url}):a.add('image',url),'Layer')}
  const pickFree=()=>{showGallery(undefined);x.onlineImage(url=>replacing?a.patch({photo:url}):a.add('image',url),'Layer')}
  const drop=(name:Gallery,icon:LucideIcon):RailAction=>[name,icon,()=>openGallery(name)]
  const insertText=()=>{
    if(!rights.can('projects.write')||!rights.requireAccess('tool.text'))return
    a.addText()
    expand(true)
    query('')
    if(innerWidth>1100)setPanel('Layers')
  }
  const clearSpacePan=()=>{
    panHeld.current=false
    const drag=panDrag.current,el=stage.current
    panDrag.current=undefined
    if(drag&&el?.hasPointerCapture(drag.id))el.releasePointerCapture(drag.id)
    setSpacePan(false)
  }
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      const target=e.target as HTMLElement|null
      if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||a.editing||a.cropping||livePreview||x.sheetOpen||
         modal||document.querySelector('dialog[open], [role=listbox]')||
         target?.closest('input,textarea,select,[contenteditable=true]'))return
      const value=e.key.toLowerCase()
      if(e.code==='Space'||value===' '){
        if(drawing||gallery||x.browser||(target?.closest('button,a[href],summary,[role=button]')&&!target.closest('.pe-board')))return
        e.preventDefault()
        if(!panHeld.current){panHeld.current=true;setSpacePan(true)}
        return
      }
      if(e.repeat)return
      if(value==='v'&&!e.shiftKey){
        draw(false);showGallery(undefined);if(x.browser)x.closeBrowser?.();a.reset()
      }else if(value==='t'&&!e.shiftKey&&!drawing&&!gallery&&!x.browser)insertText()
      else if(value==='r'&&e.shiftKey&&!drawing&&!gallery&&!x.browser)showRulers(!rulers)
      else if(value==='f'&&!e.shiftKey&&!drawing&&!gallery&&!x.browser)F(v=>!v)
      else return
      e.preventDefault()
    }
    const up=(e:KeyboardEvent)=>{if((e.code==='Space'||e.key===' ')&&panHeld.current){e.preventDefault();clearSpacePan()}}
    window.addEventListener('keydown',key)
    window.addEventListener('keyup',up)
    window.addEventListener('blur',clearSpacePan)
    return ()=>{
      window.removeEventListener('keydown',key)
      window.removeEventListener('keyup',up)
      window.removeEventListener('blur',clearSpacePan)
    }
  })
  useEffect(()=>()=>{panHeld.current=false;panDrag.current=undefined},[])
  const rail: RailAction[] = [
    ['Templates', LayoutTemplate, () => openTool('Templates')],
    [
      'Text',
      Type,
      insertText,
    ],
    drop('Text styles',ChevronDown),
    drop('Shapes',Shapes),
    drop('Elements',Boxes),drop('Layouts',Columns2),drop('Graphics',ChartNoAxesCombined),
    ...(rights.can('assets.read') ? [['Creative library', LibraryBig, () => {draw(false);showGallery(undefined);browseLibrary(true)}] as RailAction] : []),
    ...(reusable?[drop('Reuse',Copy)]:[]),
    drop('Media',Images),
    ['Backgrounds', PanelsTopLeft, () => openTool('Backgrounds')],
    ['Draw',Pencil,()=>{
      if(!drawing&&(!rights.can('projects.write')||!rights.requireAccess('shape.line')))return
      if(x.browser)x.closeBrowser?.()
      showGallery(undefined)
      setPanel(docked?'':'Layers')
      if(docked)setInspect(false)
      draw(!drawing)
    }],
    ['Brand', SwatchBook, () => openTool('Brand')],
    ['Layers', Layers3, () => menu('Layers')],
    ...(docked ? [['Inspector', Settings2, details, 'Open inspector'] as RailAction] : []),
    ...(narrow==='full' ? [] : [['More', Ellipsis, () => show('More tools')] as RailAction]),
  ]
  const split = !!(docked && !focus && (panel || inspect))
  // Temporarily fit the artwork while a panel is open. Restore the chosen zoom on close.
  const width = fit * (split || x.sheetOpen ? 1 : zoom)
  const boardCaption=structured&&!focus&&zoom<=1
    ? boardInfo(i,pg[p.locale].title.trim()||scene.items.find(it=>it.l.kind==='text'&&!it.l.hidden&&it.raw.trim())?.raw||'',pw,ph)
    : undefined
  const touch=phone&&!a.editing&&!a.cropping&&!drawing&&!x.sheetOpen&&!gallery&&!modal
  useCanvasTouch(stage,{enabled:touch,page:pg.id,zoom,setZoom:Z,split,inspect:id=>{
    if(id&&inspect&&item?.l.id===id&&item.l.kind==='text'&&!item.l.locked){
      setInspect(false)
      setPanel('')
      a.select(id,true,true)
      return
    }
    if(id)a.selectMember(id)
    else a.reset()
    details()
  }})
  useEffect(() => {
    if (!split) return
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]') ||
          (event.target as HTMLElement)?.matches('input,textarea,select,[contenteditable]')) return
      event.preventDefault()
      showGallery(undefined)
      setInspect(false)
      setPanel('')
    }
    window.addEventListener('keydown', dismiss, true)
    return () => window.removeEventListener('keydown', dismiss, true)
  }, [split])
  // Existing artwork owns its page theme. A subsequently saved default must
  // never masquerade as an applied brand or invent palette entries by kit name.
  const brand = pg.brand ?? neutral
  const swatches = brandSwatches(brand)
  const grid = () =>
    p.pages.map((g, n) => (
      <button
        key={g.id}
        className="pe-tile"
        draggable
        onDragStart={(e) => e.dataTransfer.setData('application/x-social-page', String(n))}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          const v = e.dataTransfer.getData('application/x-social-page')
          if (v !== '') movePage(Number(v), n)
        }}
        title={'Page ' + (n + 1)}
        aria-label={'Page ' + (n + 1)}
        aria-pressed={i === n}
        onClick={() => {
          inspectPage(n)
        }}
      >
        <Preview p={g} format={p.format} lang={p.locale} scale={docked ? 0.1 : 0.12}
          lazy={p.pages.length > 12} defer={n === i && a.editing} still />
        <small>{n + 1}</small>
      </button>
    ))
  // Keep the selection bar outside the artwork so zooming or moving a layer never hides a command.
  useEffect(()=>{if(a.multiple)details()},[a.multiple])
  const selectionTools = a.multiple?<Tool title={a.fr?'Disposition de la sélection':'Arrange selection'} icon={Group}
    run={details}>{a.multi.length} {a.fr?'calques':'layers'}</Tool>:(
    <>
      <TextTools a={a} compactActions={phone&&!split&&!a.editing} more={() => docked?show('Text settings'):goTo('Type','Typography')} />
      {docked && a.group && <GroupBar a={a} details={details} />}
      {!a.group && item?.l.kind === 'image' && !a.cropping && !item.l.hidden && !item.l.locked && (
        <div
          className="pe-text-tools pe-image-tools"
          role="toolbar"
          aria-label="Image actions"
        >
          <Tool access="action.canvas.crop_on_canvas" title="Crop on canvas" icon={Crop} run={a.beginCrop}>
            Crop
          </Tool>
          <FeatherAction a={a} />
          {!docked&&<>
            <Tool access="layer.photo" title={a.fr?'Source de l’image':'Image source'} icon={Images} run={()=>goTo('Content','Content')}/>
            <Tool access="action.canvas.photo_shape_and_fit" title={a.fr?'Forme et cadrage':'Photo shape and fit'} icon={Frame} run={()=>goTo('Photo','Crop')}/>
            <Tool access="action.canvas.shadow_settings" title={a.fr?'Ombre':'Shadow settings'} icon={SunDim} run={()=>goTo('Appearance','Shadow')}/>
          </>}
          <Tool access="layer.duplicate" title="Duplicate selected image" icon={CopyPlus} run={a.duplicate}>
            Duplicate
          </Tool>
          <Tool title="Delete selected image" icon={Trash2} run={a.remove} />
        </div>
      )}
      {item && !a.group && !['text', 'image'].includes(item.l.kind) && !item.l.hidden && (
        <div className="pe-text-tools pe-image-tools" role="toolbar" aria-label="Object actions">
          <Tool title="Object settings" hint={a.fr?'Propriétés de l’objet':undefined} icon={Settings2}
            run={()=>supports(item.l,'stroke') ? goTo('Appearance','Shape') : goTo('Content','Content')}>
            {a.fr && item.l.kind === 'element' ? 'Élément' : typeNames[item.l.kind]}
          </Tool>
          <ColourShortcut a={a} details={details}/>
          {!docked&&<>
            {item.l.kind==='element'&&<Tool access="action.canvas.vector_source" title={a.fr?'Source du vecteur':'Vector source'} icon={Shapes} run={()=>goTo('Content','Content')}/>}
            {item.l.kind!=='line'&&<Tool access="action.canvas.border_settings" title={a.fr?'Contour':'Border settings'} icon={SquareDashed} run={()=>goTo('Appearance','Border')}/>}
            {item.l.kind==='line'&&<Tool access="action.canvas.line_settings" title={a.fr?'Style du trait':'Line settings'} icon={Minus} run={()=>goTo('Appearance','Shape')}/>}
            {canFinish(item.l)&&!item.l.outlineOnly&&<Tool access="action.canvas.gradient_and_texture" title={a.fr?'Dégradé et motif':'Gradient and texture'} icon={Gradient} run={()=>goTo('Appearance','Finish')}/>}
            <Tool access="action.canvas.shadow_settings" title={a.fr?'Ombre':'Shadow settings'} icon={SunDim} run={()=>goTo('Appearance','Shadow')}/>
          </>}
          <Tool access="layer.duplicate" title="Duplicate selected object" icon={CopyPlus} run={a.duplicate}>
            Duplicate
          </Tool>
          <Tool title="Delete selected object" icon={Trash2} run={a.remove} disabled={item.l.locked} />
        </div>
      )}
    </>
  )
  // A selected group has a representative layer. Its shortcuts must use the
  // group's bounds, palette and timing, never just that layer's controls.
  const editable = !a.multiple && narrow==='full' && item && !a.cropping && !a.layerTools.lockedFolder &&
    (a.group ? !a.group.locked && a.group.items.some(it=>!it.l.hidden) : !item.l.locked && !item.l.hidden)
  const paints = editable ? selectionColours(a) : []
  const paintOpen = inspect && !focus && !!activePaint(a,paints)
  const t = (en:string,fr:string) => a.fr ? fr : en
  const runShortcut=(run:()=>void)=>{if(modal==='Design shortcuts')close();run()}
  const secondaryTools=<>
    {reusable&&<Tool access="action.canvas.reuse_design_parts" title={t('Reuse design parts','Réutiliser des éléments')} icon={Copy} stageArt="reuse"
      gallery="reuse" active={gallery==='Reuse'} run={()=>runShortcut(()=>{F(false);openGallery('Reuse')})}>{t('Reuse','Réutiliser')}</Tool>}
    {editable&&<>
      <Tool title={a.group?t('Position group','Position du groupe'):t('Position layer','Position du calque')}
        icon={Move} stageArt="position" run={()=>runShortcut(()=>goTo('Layout','Position'))}>Position</Tool>
      <Tool access="action.canvas.arrange" title={a.group?t('Arrange group','Ordre du groupe'):t('Arrange layers','Ordre des calques')}
        icon={Layers3} stageArt="arrange" run={()=>runShortcut(()=>goTo('Layout','Stack order'))}>{t('Arrange','Ordre')}</Tool>
      {!!paints.length&&<Tool access="action.canvas.colours" title={a.group?t('Group colours','Couleurs du groupe'):t('Layer colours','Couleurs du calque')}
        icon={Palette} stageArt="colours" active={paintOpen} run={()=>runShortcut(()=>{
          details()
          a.showPaint(paintOpen?undefined:paints[0])
        })}>{t('Colours','Couleurs')}</Tool>}
      {features.video&&<Tool access="motion.enabled" title={a.group?t('Animate group','Animer le groupe'):t('Animate layer','Animer le calque')}
        icon={Clapperboard} stageArt="animate" run={()=>runShortcut(()=>goTo('Motion','Animation'))}>{t('Animate','Animer')}</Tool>}
    </>}
  </>
  const workspaceTools = narrow==='full' && <div className="sv-aids" role="group" aria-label={t('Design shortcuts','Raccourcis de création')}>
    <Tool title={t('Toggle inspector','Afficher les propriétés')} icon={Settings2} stageArt="inspector" active={inspect&&!focus}
      run={()=>{if(focus||!inspect)details();else{showGallery(undefined);setInspect(false)}}}>{t('Inspector','Propriétés')}</Tool>
    {compactPoster ? (reusable||editable)&&<Tool title={t('More design shortcuts','Autres raccourcis de création')} icon={Ellipsis}
      gallery="design-shortcuts" active={modal==='Design shortcuts'} run={()=>{showGallery(undefined);show('Design shortcuts')}}/>
      : secondaryTools}
  </div>
  const browsingBackground = !!x.browser
  useLayoutEffect(()=>{
    if (!browsingBackground) return
    draw(false)
    setPanel('Layers')
    showGallery(undefined)
    const onKey=(event:KeyboardEvent)=>{
      if(event.key!=='Escape'||event.defaultPrevented||document.querySelector('dialog[open]:not(.brand-browser),[role=listbox]'))return
      event.preventDefault()
      event.stopPropagation()
      x.closeBrowser?.()
      document.querySelector<HTMLButtonElement>(x.brandBrowser
        ?'.sv-tools [title="Brand"]':'.pe-inspect [data-access="action.canvas.colour_and_pattern"]')?.focus()
    }
    window.addEventListener('keydown',onKey,true)
    return ()=>window.removeEventListener('keydown',onKey,true)
  },[browsingBackground,x.brandBrowser])
  const brushes=<Brushes fr={a.fr} pen={pen} set={setPen} close={()=>draw(false)}/>
  const embedded=x.brandBrowser
    ? <BrandBrowser key={pg.id} a={a} brand={brand} applied={!!pg.brand} swatches={swatches}
        collectionName={pg.collectionName} saveCollection={collectionName=>{if(rights.can('projects.write'))change({collectionName})}} close={()=>x.closeBrowser?.()} editPhoto={()=>{
      x.closeBrowser?.()
      goTo('Photo','Colour filters',undefined,a.selection,true)
    }}>{x.browser}</BrandBrowser>
    : x.browser
  const browser = embedded || (drawing?brushes:gallery&&<PlacementContext.Provider value={action=>{pendingDrop.current=action}}><ToolGallery key={gallery} name={gallery} project={p} page={pg} group={a.group} saved={saved}
        basic={gallery==='Shapes'?a.shapes:gallery==='Media'&&!replacing?a.upload:null}
        addText={a.addText}
        photos={gallery==='Media'&&<PhotoShelf project={p} pageId={pg.id} selection={a.selection}
          workspace={x.workspaceKey} replacing={replacing} place={layer=>{
            if(replacing){
              a.patch({photo:layer.photo,libraryItem:layer.libraryItem})
              showGallery(undefined)
            }else insertLayers([layer],layer.name!)
          }}/>}
        close={()=>showGallery(undefined)} media={fn=>x.media(fn,'Layer')} free={pickFree} browse={pickMedia}
        insert={insertLayers} reuse={reuseLayers}
        target={a.group?.layer.folderName??pg.containers?.find(c=>c.id===a.activeFolder)?.name}
        clearTarget={a.reset} create={flow=>{if(a.layerTools.newGroup(a.activeFolder,flow))finishInsert()}}/></PlacementContext.Provider>)
  const thumbnails = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (docked)
      thumbnails.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({
        inline: 'nearest',
        block: 'nearest',
      })
  }, [docked, i, collapsed, focus])
  return (
    <div
      className={'pe-root sv-workspace sv-visual' + (focus ? ' pe-focus' : '') + (a.editing ? ' pe-writing' : '')}
      data-layout={x.sheetOpen ? 'sheet' : split ? 'split' : 'canvas'}
    >
      <EditorHead x={x} layerId={item?.l.id} preview={() => show('Preview')} workspaceTools={workspaceTools} compactPoster={compactPoster}/>
        <Rail phone={phone} items={rail} fr={a.fr} active={active}
          searchResults={searchItem&&!a.activeFolder?query=>settingResults(searchItem.l,rights.enabled('video'),a.fr,query)
            .map(({name,tab,section})=>[`${a.fr?'Propriétés':'Inspector'} · ${name}`,Settings2,()=>goTo(tab,section,query,searchItem.l.id)]):undefined}
          shortcuts={<RibbonGroup label="Pages">
            <Tool access="page.add" title={a.fr?'Nouvelle page':'New page'} icon={Plus} run={()=>append()}>{a.fr?'Nouvelle':'New page'}</Tool>
            <Tool access="page.copy" title={a.fr?'Dupliquer cette page':'Copy this page'} icon={CopyPlus} run={()=>append(true)}>{a.fr?'Dupliquer':'Duplicate'}</Tool>
            <Tool title={a.fr?'Afficher toutes les pages':'See all pages'} icon={LayoutGrid} run={()=>show('Pages')}>{a.fr?'Planche':'Studio board'}</Tool>
          </RibbonGroup>}
          extra={[
            ['New page',Plus,()=>append()],['Copy this page',CopyPlus,()=>append(true)],['See all pages',LayoutGrid,()=>show('Pages')],
            ['Find free images',Globe2,pickFree],['Media library',Images,pickMedia],
            ...(reusable?[['Used in this design',Boxes,()=>openGallery('Reuse')] as RailAction]:[]),
            ...(reusable&&rights.can('assets.read')?[['My elements',Copy,()=>openGallery('Reuse',true)] as RailAction]:[]),
            ['Resize', Maximize, () => openTool('Resize'), 'Change platform and size'],
            ['Safe area', ScanLine, a.toggleGuides],
            ['Rulers', Ruler, ()=>showRulers(!rulers)],
            ['Grid', Grid3x3, ()=>showGrid(!gridLines)],
            ['Fit canvas', Maximize, () => Z(1)],
            ['Focus canvas', Eye, () => F(!focus)],
            ...(!docked ? [['Inspector', Settings2, details] as RailAction] : []),
          ]} help={() => show('Help & shortcuts')} />
      {library && rights.can('assets.read') && <Suspense fallback={<small role="status">{a.fr?'Chargement…':'Loading…'}</small>}>
        <LibraryPicker key={pg.id} page={pg} format={p.format} group={a.group} insert={insertLayers}
          close={()=>browseLibrary(false)}/>
      </Suspense>}
      <div className="pe-work">
        {panel && (
          <EditorSidePanel side="outline" inlineDock={!!structured&&!browser} className="pe-layers" data-canvas-structure={structured||undefined}>
            {!docked && browser ? browser : <>
                <ProjectOutline a={a} x={x} page={pg} select={inspectPage} move={movePage} sections={sections}
                  change={change} search={search} query={query} done={()=>{if(docked&&!phone)setPanel('')}}
                  canvasStructure={structured?{add:()=>append(),
                    // A full carousel page list replaces the duplicate thumbnail strip.
                    // Keep its explicit Expand control and all page actions available.
                    onPages:p.contentType==='carousel'?()=>collapse(true):undefined}:undefined}
                  end={<button type="button" title={closeTitle} aria-label={phone?done:closeTitle} className={phone?'canvas-done':undefined}
                    onClick={()=>setPanel('')}>{phone?done:docked?<X/>:<ChevronsRight/>}</button>}>
                  {pg.picture && (
                    <button data-access="action.canvas.cover_photo"
                      className="pe-cover"
                      onClick={() => {
                        a.reset()
                        details()
                      }}
                    >
                      <img src={pg.picture} alt="" />
                      Cover photo
                      <span />
                      <LockKeyhole />
                    </button>
                  )}
                </ProjectOutline>
            <div className="ss-outline-foot" {...footerHints.events}>
              {footerHints.tooltip}
              {phone&&<button type="button" className="canvas-add" onClick={()=>{setPanel('');show(addLayer)}}><Plus/>{addLayer}</button>}
              <span className="ss-quick-palette-label" title={a.fr?'Palette de la page':'Page palette'}>
                {a.fr?'Palette':'Palette'}
              </span>
              <div className="ss-brand-dots" role="group" aria-label={a.fr?'Couleurs de marque':'Brand colours'}>
                {swatches.map((c) => (
                  <button
                    key={c} type="button" aria-label={(a.fr?'Appliquer ':'Apply ') + c}
                    style={{ background: c }}
                    title={(a.fr?'Appliquer ':'Apply ') + c}
                    onClick={() => {
                      if (inspect && a.paintTarget && activePaint(a)) return a.changePaint(a.paintTarget,c)
                      if (a.group && !a.group.locked)
                        return notify(a.fr?'Choisissez la couleur à remplacer dans le groupe.':'Choose a colour to replace in the group first.')
                      if (!item || a.group || item.l.locked || item.l.kind==='image' || item.l.kind==='brand')
                        return notify(a.fr?'Sélectionnez un texte, une forme ou une icône déverrouillés.':'Select unlocked text, a shape or an icon.')
                      if (item.l.outlineOnly) a.patch({strokeInk:c})
                      else if (a.words) a.applyLetters({ink:c})
                      else a.apply({ink:c})
                    }}
                  />
                ))}
              </div>
              <label className="pe-lang">
                <span aria-hidden="true">{p.locale.toUpperCase()}</span><ChevronDown/>
                <select aria-label="Language" value={p.locale}
                  title={a.fr?'Langue de la création':'Design language'}
                  onChange={(e) => edit({ locale: e.target.value as 'fr' | 'en' })}>
                  <option value="en">English</option>
                  <option value="fr">Français</option>
                </select>
              </label>
            </div>
            </>}
          </EditorSidePanel>
        )}
        {panel && <Grip side="outline" standardWidth={249} fr={a.fr}/>}
        <div className="pe-centre">
          <div className="pe-tools ss-canvas-bar" {...barHints.events}>
            {barHints.tooltip}
            {!panel && <Tool title="Show layers" icon={ChevronsLeft} run={() => menu('Layers')} />}
            <FormatPicker p={p} choose={() => openTool('Resize')} />
            {!docked ? <div className="ss-context">
              {selectionTools}
              {a.activeFolder&&<GroupContext key={a.activeFolder} a={a} details={details} inspectorOpen={inspect&&!focus}
                page={pg} format={p.format} change={change}/>}
              {!item&&searchItem
                ? <Tool title={t('Edit on canvas','Modifier sur la page')} icon={Pencil}
                    run={()=>a.select(searchItem.l.id,true)}>{t('Edit on canvas','Modifier sur la page')}</Tool>
                : !a.activeFolder && (!item || item.l.hidden || item.l.locked || a.cropping) &&
                <small>{a.cropping ? (a.fr?'Recadrage':'Cropping') : item?.l.locked ? (a.fr?'Calque verrouillé':'Layer locked') :
                  item?.l.hidden ? (a.fr?'Calque masqué':'Layer hidden') : (a.fr?'Sélectionnez un calque':'Select a layer to edit')}</small>}
            </div> : <span/>}
            <CanvasViewMenu fr={a.fr} zoom={zoom} setZoom={Z} fit={fit} width={width} pageWidth={pw}
              guides={guides} pageHeight={ph} focus={focus}
              toggleRulers={()=>showRulers(!rulers)} toggleGrid={()=>showGrid(!gridLines)}
              toggleSafe={a.toggleGuides} toggleFocus={()=>F(!focus)} resize={()=>openTool('Resize')} rulerSettingsRequest={rulerSettingsRequest}/>
            {phone?<button type="button" className="canvas-add" onClick={()=>show(addLayer)}><Plus/>{t('Add','Ajouter')}</button>:
              docked&&!inspect && <Tool title="Inspector" icon={Settings2} run={details} />}
          </div>
          <div className="pe-stage" data-viewport-touch={touch||undefined} data-space-pan={spacePan||undefined} ref={stage}
            onPointerDownCapture={e=>{
              if(!panHeld.current||e.button!==0||e.pointerType==='touch')return
              const el=e.currentTarget
              e.preventDefault();e.stopPropagation()
              panDrag.current={id:e.pointerId,x:e.clientX,y:e.clientY,left:el.scrollLeft,top:el.scrollTop}
              el.setPointerCapture(e.pointerId)
            }}
            onPointerMoveCapture={e=>{
              const drag=panDrag.current
              if(!drag||drag.id!==e.pointerId)return
              e.preventDefault();e.stopPropagation()
              e.currentTarget.scrollLeft=drag.left+drag.x-e.clientX
              e.currentTarget.scrollTop=drag.top+drag.y-e.clientY
            }}
            onPointerUpCapture={e=>{
              if(panDrag.current?.id!==e.pointerId)return
              e.preventDefault();e.stopPropagation()
              panDrag.current=undefined
              if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId)
            }}
            onPointerCancelCapture={e=>{if(panDrag.current?.id===e.pointerId)clearSpacePan()}}
            onLostPointerCapture={()=>{panDrag.current=undefined}}
            onPointerDown={e=>{
              if(e.button!==0||drawing||a.editing||a.cropping||livePreview||e.pointerType==='touch')return
              if(e.target===e.currentTarget||(e.target as Element).classList.contains('layer-surface')){
                a.reset()
                if(!docked)setInspect(true)
              }
            }}>
            <div className="pe-board" style={{ width, height: width / ratio }}
              onDragOver={e=>{if(pendingDrop.current){e.preventDefault();e.dataTransfer.dropEffect='copy'}}}
              onDrop={e=>{
                const insert=pendingDrop.current
                pendingDrop.current=undefined
                if(!insert||e.dataTransfer.getData('application/x-verso-placement')!=='1')return
                e.preventDefault()
                e.stopPropagation()
                if(!rights.can('projects.write')||!gallery)return
                const r=e.currentTarget.getBoundingClientRect()
                insert({x:(e.clientX-r.x)/r.width,y:(e.clientY-r.y)/r.height})
              }}>
              {boardCaption&&<div className="canvas-board-caption" aria-hidden="true">
                <span>{boardCaption.name}</span><span>{boardCaption.size}</span>
              </div>}
              {drawing&&<Freehand key={pg.id} pen={pen} w={pw} h={ph} fr={a.fr} exit={()=>draw(false)}
                commit={layer=>{
                  if(!rights.requireAccess('shape.line')||!rights.can('projects.write'))return
                  if(insertLayers([layer],layer.name!))draw(false)
                }}/>}
              {gridLines&&<div className="sv-grid" aria-hidden/>}
              <GuideLines guides={guides}/>
              <div className="artboard" ref={a.frame}>
                <canvas ref={cv} />
                {!x.sizing && !livePreview && a.overlay}
              </div>
            </div>
          </div>
          {rulers && <BoardRulers w={pw} h={ph} screenWidth={width} unit={guides.rulerUnit} major={guides.rulerMajor} ppi={guides.rulerPpi} fr={a.fr} onSettings={()=>requestRulerSettings(n=>n+1)}/>}
          {docked && selectionTools}
          {livePreview&&<InlineScenePreview fr={a.fr} page={livePreview.page} project={livePreview.project}
            selected={livePreview.layer} board={livePreview.board} close={()=>setPagePreview(undefined)}/>}
          <MissingFont x={x} key={p.id}><TypeWarning scene={scene} inspect={inspectText} /></MissingFont>
          <div className={'pe-pages ' + (collapsed ? 'mini' : '')}>
            <button onClick={() => show('Pages')}>
              <GalleryHorizontalEnd />
              <b>Pages</b>
              <small>
                {i + 1} / {p.pages.length}
              </small>
            </button>
            {!collapsed && (
              <div className="pe-thumbs" ref={thumbnails}>
                {grid()}
                <button data-access="action.canvas.add_page" className="pe-tile empty" title="Add page" onClick={() => append()}>
                  <Plus />
                </button>
              </div>
            )}
            {collapsed && !docked && <div className="page-magnification">
              <Tool title={t('Reduce page zoom','Réduire le zoom')} icon={Minus}
                disabled={zoom<=.25} run={()=>Z(Math.max(.25,zoom-.15))}/>
              <input type="range" min={.25} max={4} step={.05} value={zoom}
                aria-label={t('Page magnification','Grossissement de la page')}
                aria-valuetext={Math.round(width/pw*100)+'%'}
                onChange={e=>Z(e.currentTarget.valueAsNumber)}/>
              <Tool title={t('Increase page zoom','Agrandir la page')} icon={Plus}
                disabled={zoom>=4} run={()=>Z(Math.min(4,zoom+.15))}/>
              <output>{Math.round(width/pw*100)}%</output>
              <Tool title={t('Fit page','Ajuster la page')} icon={Scan} run={()=>Z(1)}/>
            </div>}
            <div className="pe-row">
              <Tool access="page.copy" title="Duplicate page" icon={CopyPlus} run={() => append(true)} />
              <Tool
                title="Delete current page"
                icon={Trash2}
                disabled={p.pages.length < 2}
                run={() => show('Delete page ' + (i + 1) + '?')}
              />
              {p.contentType==='carousel'&&<Tool access="page.order"
                title={a.fr?'Réorganiser les pages':'Reorder pages'} icon={GalleryHorizontalEnd}
                run={()=>rights.requireAccess('page.order')&&show('Reorder pages')}/>}
              <Tool access="action.canvas.page_overview" title="Page overview" icon={LayoutGrid} run={() => show('Pages')} />
              <Tool
                title={collapsed ? 'Expand pages' : 'Collapse pages'}
                icon={collapsed ? ChevronUp : ChevronDown}
                run={() => collapse(!collapsed)}
              />
            </div>
          </div>
        </div>
        {inspect && <Grip side="inspector" standardWidth={290} fr={a.fr}/>}
        {inspect && <Inspector phone={phone} jump={jump} a={a} x={x} change={change} hide={() => setInspect(false)}
          replacePhoto={()=>openGallery('Media',false,true)}
          view={guides} playOnPage={playOnPage} stopOnPage={()=>setPagePreview(undefined)}/>}
      </div>
      {docked && browser}
      {modal==='Preview'?<PreviewMode p={p} initial={i} inspect={inspectText} change={change} close={close}
        schedule={features.planner&&rights.can('jobs.write')?x.schedule:undefined}/>:
       modal==='Help & shortcuts'?<CanvasKeys fr={a.fr} close={close}/>:
       modal==='Reorder pages' ? <PageOrder x={x} close={close}/> :
       modal==='Pages'?<StudioBoard key={p.id} project={p} active={master.id} scope={x.workspaceKey}
         close={close} addPage={rights.can('projects.write')?id=>append(false,id):undefined} openPage={id=>{
           const index=p.pages.findIndex(page=>page.id===id)
           if(index<0)return
           close()
           if(index!==i)inspectPage(index)
         }} reorder={rights.can('projects.write')&&rights.enabled('page.order')?()=>show('Reorder pages'):undefined}/> : modal && (
        <Popup title={modal==='Design shortcuts'?t('Design shortcuts','Raccourcis de création'):modal} close={close}>
          {modal==='Design shortcuts'&&secondaryTools}
          {modal.startsWith('Delete page ') && (
            <>
              <p>This removes the page and its layers. You can undo this change.</p>
              <div className="pe-row">
                <Tool title="Cancel" run={close}>
                  Cancel
                </Tool>
                <span />
                <Tool title="Delete page" kind="black" icon={Trash2} run={pageDelete}>
                  Delete page
                </Tool>
              </div>
            </>
          )}
          {modal === 'Text settings' && a.inspector}
          {modal===addLayer&&<div className="canvas-chooser">
            {rail.filter(([name])=>['Text','Shapes','Elements','Layouts','Graphics','Media','Draw','Creative library','Reuse'].includes(name))
              .map(([name,Icon,run])=><button type="button" key={name} data-access={railKey(name)}
                onClick={()=>{
                  const key=railKey(name)
                  if(key&&!rights.requireAccess(key))return
                  close()
                  setPanel('')
                  setInspect(false)
                  run()
                }}><Icon size={20}/>{a.fr?commandFrench[name]:name}</button>)}
          </div>}
          {modal === 'More tools' && (
            <>
              {rail.filter(([key])=>key==='Text styles'||(narrow==='phone'&&['Graphics','Reuse','Backgrounds'].includes(key))).map(([key,Icon,run])=>
                <button key={key} onClick={()=>{close();run()}}><Icon size={16}/>{a.fr?commandFrench[key]:key}</button>)}
              {narrow==='phone' && <>
                <button onClick={()=>{close();openTool('Templates')}}>{a.fr?'Modèles':'Templates'}</button>
                {rights.can('assets.read')&&<button data-access="tool.library" onClick={()=>{close();browseLibrary(true)}}>{a.fr?'Bibliothèque créative':'Creative library'}</button>}
                <button data-access="tool.brand" onClick={()=>{close();openTool('Brand')}}>{a.fr?'Marque':'Brand'}</button>
              </>}
              <button data-access="action.canvas.rulers" aria-pressed={rulers} onClick={()=>{close();showRulers(!rulers)}}>{a.fr?'Règles':'Rulers'}</button>
              <button data-access="action.canvas.grid" aria-pressed={gridLines} onClick={()=>{close();showGrid(!gridLines)}}>{a.fr?'Grille':'Grid'}</button>
              <button onClick={()=>show('Help & shortcuts')}>{a.fr?'Aide et raccourcis':'Help & shortcuts'}</button>
            </>
          )}
        </Popup>
      )}
    </div>
  )
}
