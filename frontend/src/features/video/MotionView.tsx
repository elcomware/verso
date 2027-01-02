import {Equalizer} from './Equalizer'
import {validNoiseRange} from './audioCuts'
import { EditorSidePanel } from '../editor/EditorSidePanel'
import {AudioActions,ClipActions} from './ClipActions'
import {describeClip,verifyClipIdentity} from './clipIdentity'
import {mergeVideoSource} from '../animation/videoSource'
import './characters/characters.css'
import { BookOpen, PersonStanding, CircleDot } from 'lucide-react'
import { newWheel, wheelViews, withWheelRadius, type Wheel } from './wheel/model'
import { PhotoStory } from './guide/PhotoStory.tsx'
import { LessonMaker } from './guide/LessonMaker'
import { lessonGroup } from './guide/lessonPlan'
import { stageLabel } from './stage3d/characterDirection'
import {PackActions} from './PackActions'
import {ModelControls} from './models/ModelControls'
import {Mixer} from './Mixer'
import {VoiceStudio} from './VoiceStudio'
import {validRecordingStart} from './recordingSetup'
import { Filmstrip } from './Filmstrip'
import {ClipTrim} from './ClipTrim'
import {RollCut} from './RollCut'
import {videoTime as timer} from './videoTime'
import {SceneComposer,type NewScene} from './SceneComposer'
import { StudioModes, StageStart } from './StudioModes'
import { firstTab, firstSceneTab, initialMode, modeAccess, studioStarters } from './modePolicy'
import { inspectorTabs } from './inspectorTabs'
import { useVideoDevice, VideoDevice } from './performance/VideoDevice'
import type { VideoMode } from './performance/check'
import type { Stage } from './stage3d/validateStage'
import { maxVideoSeconds } from '../plans/plans'
import { stageMonitorScale, stagePlaybackBudget } from './stage3d/preview'
import { StageControls } from './stage3d/StageControls'
import { AudioCutTools } from './AudioCutTools'
import { TimelineHandles, type DragGuide } from './TimelineHandles'
import { ProjectUploads, type InputFile } from './ProjectUploads'
import { cutScenes, resizeClip, sourceSpans,slipLimit,slipTiming,rollChoices,rollCut } from './clipEdits'
import { FolderOpen, BetweenVerticalStart, Undo2, ArrowLeftRight } from 'lucide-react'
import { defaultClipFraming } from './footageTransform'
import { getMotionAccess, getSceneAccess, optionKey } from '../animation/motionAccess'
import { TimelineGrip } from './TimelineGrip'
import { builtinId } from './soundLibrary'
import { drawGroup } from '../animation/groupDrawing'
import { AudioIcon, kinds, ProjectTracks, TrackNames, TrackLanes } from './AudioTracks'
import { AudioLibrary } from './AudioLibrary'
import { cueRecording } from './cueRecording'
import { maxAudioBytes } from './audioMix'
import { audioIssues, extendVideo } from './timelineSafety'
import { motionIssues, fitAnimations, extendAnimations, startDrawing } from '../animation/fitMotion'
import Elements from '../layers/elements/ElementPicker'
import {flowPatch} from '../layers/containerFlow'
import { InspectorFold, revealSetting } from '../editor/InspectorFold'
import { useOutlineSections } from '../editor/OutlineBar'
import { useNarrowTools, useWorkspaceToolsRail } from '../editor/useNarrowTools'
import { Group as RibbonGroup, BoardRulers } from '../editor/Workflow'
import {RulerControls,useGuideSettings} from '../canvas/GuideSettings'
import {Ruler} from 'lucide-react'
import { Captions as CaptionIcon } from 'lucide-react'
import { Generate, type Mode } from '../ai/Generate'
import { credited } from '../media/recordingProject'
import type { Creation } from '../ai/generation'
import { isPreset } from '../animation/brandMotion'
import { BrandPresets } from '../brand/BrandPresets'
import { pageForSize, sharedPatch } from '../projects/copyVariants'
import {usePolicy} from '../../app/Policy'
import { VideoSlider } from './VideoSlider'
import { CaptionEditor } from '../publishing/CaptionEditor'
import { FormatPicker } from '../publishing/PlatformPicker'

import { useLocalFaces } from '../typography/FontPicker'
import { useEffect, useLayoutEffect,useMemo, useRef, useState, lazy, Suspense } from 'react'
import {
  ArrowLeft,
  AudioLines,
  Clock3,
  Crop,
  Gauge,
  Timer,
  ChevronLeft,
  ChevronRight,
  Minimize,
  Clapperboard,
  CopyPlus,
  DiamondPlus,
  Film,
  Fullscreen,
  Images,
  Globe2,
  Ellipsis,
  Maximize,
  Mic,
  Minus,
  MousePointer2,
  Music2,
  LayoutTemplate,
  Pause,
  Play,
  Plus,
  Repeat2,
  RotateCcw,
  ScanLine,
  Scissors,
  Search,
  SkipBack,
  SkipForward,
  Component,
  Spline,
  SwatchBook,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react'
import type { EditorProps } from '../../app/types'
import { useCanvas } from '../canvas/Canvas'
import { targetOf } from '../publishing/placement'
import { ProjectOutline } from '../editor/ProjectOutline'
import {groupPath,withGroupPath} from '../projects/pageGroups'
import { Grip, plain, reorder, useEditorTarget } from '../editor/SidePanels'
import { Inspector, EditorHead, Popup, Rail, Tool, limit, type RailAction } from '../canvas/CanvasView'
import { clonePage, blankPage, id, formatInfo, type Page } from '../projects/model'
import { timeline as animationTimeline } from '../animation/engine'
import { content, fields, stack, update } from '../layers/layers'
import { photo } from '../rendering/render'
import {
  defaults,
  clipKey,
  MissingClip,
  renderer,
  retrieve,
  localVideo,
  saveClip,
  type Motion,
} from './motion'
import { available, cutLayers, frameClock, frameRates, splitTiming, tenths, trim } from '../animation/timing'
import './motion.css'
import { useClipPreview } from './useClipPreview'
import { releaseVideo } from './clipPreview'
import { useMotionAudio } from './useMotionAudio'
import { audioKind, slotLabel, slots, type Slot, type AudioKind } from './audioMix'
import './motionAudio.css'
import '../editor/responsiveEditor.css'
import './motionCuts.css'
import './timelineEdit.css'
import { SampleClips, matchingClips } from './SampleClips'
import { ObjectTimeline } from './ObjectTimeline'
import { MotionText, sceneTitle } from './MotionText'
import { Preview } from '../rendering/Preview'
import './motionStudio.css'
import './audioTracks.css'

const builtIns = ['hero', 'veil', 'arch', 'petal', 'audio', 'run']
const pic = (g: Page) => stack(g).find((l) => l.kind === 'image')?.photo || g.picture || g.background?.src
function describe(g: Page, n: number, fr: boolean) {
  const film = fr ? ['Côte', 'Soie', 'Terrasse'] : ['Coast', 'Silk', 'Terrace']
  const name = g.timing?.stage ? stageLabel(g.timing.stage, fr)
    : g.edition === 'film' ? film[n] : g.background?.name
  return String(n + 1).padStart(2, '0') + ' • ' + (name || (fr ? 'Scène' : 'Scene'))
}

export function MotionView(x: EditorProps & { sheetOpen?: boolean; mediaRevision?: number }) {
  return usePolicy().enabled('video') ? <VideoStudio key={x.p.id} {...x} /> : null
}

const CharacterLibrary=lazy(()=>import('./characters/CharacterLibrary'))
const tabAccess=(name:string):string|undefined=>({
  Audio:'video.audio', Text:'video.text', Motion:'motion.scene',
  Cast:'video.cast2d', Stage:'video.stage', Animate:'motion.enabled', Colour:'video.colour',
} as Record<string,string>)[name]

function VideoStudio(x: EditorProps & { sheetOpen?: boolean; mediaRevision?: number }) {
  const rights=usePolicy()
  const relinkRights=useRef(rights)
  relinkRights.current=rights
  const [generation,setGeneration]=useState<Mode>('generate')
  const { p, notify, select } = x
  const packWorkspace=rights.enabled('packs')?x.workspaceKey:undefined
  const edit:EditorProps['edit']=(change,remember,group)=>{
    if(change.pages&&change.pages.reduce((sum,v)=>sum+v.duration,0)>maxVideoSeconds+.0001){
      notify(p.locale==='fr'?'Durée maximale de 20 minutes.':'A film can be up to 20 minutes long.')
      return
    }
    x.edit(change.pages&&(change.pages.length>20||change.pages.some(g=>g.timing?.model))?{...change,videoProject:true}:change,remember,group)
  }
  const track = p.locale === 'fr' ? p.captionsFr : p.captions
  const [w, h] = formatInfo(p.format),
    i = limit(x.i, 0, p.pages.length - 1),
    pg = p.pages[i]
  const spatialGuides=useGuideSettings(false,w,h,'video.overlays')
  const [mode,setMode]=useState<VideoMode>(()=>{
    const suggested=initialMode(pg,p.creativeMode)
    return rights.enabled(modeAccess[suggested]) ? suggested : 'edit'
  })
  const [playing, play] = useState(false),
    [safe, guide] = useState(true),
    [full, expand] = useState<boolean | 'preview'>(false),
    [repeat, loop] = useState(false),
    [tab, setTab] = useState<string>(()=>firstSceneTab(mode,pg.timing?.stage?.setting==='illustrated',rights.enabled('video.cast2d'))),
    [panelOpen, showOptions] = useState(false),
    [search, query] = useState(''),
    [bin, switchBin] = useState('Project'),
    [dialog, show] = useState(''),
    [zoom, Z] = useState(1),
    [scale, setScale] = useState(1)
  const cinema = full === 'preview'
  const root = useRef<HTMLDivElement>(null)
  // The timeline spans the editor, but playback belongs under the actual
  // monitor, including independently folded or resized side rails. Center
  // the group only when there is room for both adjacent command groups.
  useLayoutEffect(()=>{
    const host=root.current
    const monitor=host?.querySelector<HTMLElement>('.pm-monitor')
    const controls=host?.querySelector<HTMLElement>('.pm-controls')
    const transport=controls?.querySelector<HTMLElement>('.pm-transport')
    if(!host||!monitor||!controls||!transport)return
    const left=controls.firstElementChild as HTMLElement
    const right=transport.nextElementSibling as HTMLElement
    const measure=()=>{
      const bar=controls.getBoundingClientRect(),frame=monitor.getBoundingClientRect()
      const width=transport.getBoundingClientRect().width
      const center=frame.left+frame.width/2-bar.left
      const available=innerWidth>=1120&&innerHeight>=540&&!full&&width>0&&
        center-width/2>=left.getBoundingClientRect().width+18&&
        center+width/2<=bar.width-right.getBoundingClientRect().width-18
      controls.toggleAttribute('data-center-transport',available)
      controls.style.setProperty('--transport-center',center+'px')
    }
    const observer=new ResizeObserver(measure)
    for(const el of [host,monitor,controls,transport,left,right,...host.querySelectorAll('.pm-bin,.pm-options')])observer.observe(el)
    measure()
    return()=>{observer.disconnect();controls.removeAttribute('data-center-transport');controls.style.removeProperty('--transport-center')}
  },[full])
  const [previewCaptions, showPreviewCaptions] = useState<boolean>()
  const captionsOn = previewCaptions ?? track?.burn ?? false
  const [fullscreen, setFullscreen] = useState(false)
  useEffect(() => {
    const change = () => setFullscreen(document.fullscreenElement === root.current)
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement === root.current) await document.exitFullscreen()
      else await root.current?.requestFullscreen()
    } catch {
      notify(fr ? 'Le plein écran est indisponible sur cet appareil.' : 'Fullscreen is unavailable on this device.')
    }
  }
  function exitPlayback() {
    play(false)
    if (document.fullscreenElement === root.current) void document.exitFullscreen().catch(() => {})
    soundtrack.mutePreview(false)
    expand(false)
    requestAnimationFrame(() => screen.current?.closest('.pm-root')?.querySelector<HTMLElement>('.pe-preview-play')?.focus())
  }
  const options = useRef<HTMLDivElement>(null)
  // Opening an existing 2D cast should reveal the actual character controls,
  // including on a fresh load. Subsequent folding remains user controlled.
  useLayoutEffect(()=>{if(tab==='Cast'&&mode==='animate')revealSetting(options.current?.querySelector('details.pm-stage-controls')??null)},[tab,mode])
  function trimClip() {
    play(false)
    show('Trim clip')
  }
  function open(label: string, group?: string) {
    const key=tabAccess(label)
    if(key&&!rights.requireAccess(key))return
    play(false)
    showTimelineTools(false)
    setTab(label)
    if (window.matchMedia('(max-width:810px), (max-width:1100px) and (max-height:530px)').matches) {
      expand(false)
      showOptions(true)
    }
    // Only direct editing shortcuts expand a particular group. Regular
    // tab navigation leaves all property headers available independently.
    if (group) requestAnimationFrame(() => {
      const fold = options.current?.querySelector('details.'+group)
      if (!fold) return
      revealSetting(fold)
      // Cast is a primary inspector, not a small property within another tab.
      // Tall folds scrolled behind the sticky tabs hid actor identity.
      if(label==='Cast'&&group==='pm-stage-controls')options.current!.scrollTop=0
      else fold.scrollIntoView({block:'nearest'})
      if (group === 'pm-edit-text') sceneText.current?.focus()
    })
  }
  useEffect(() => {
    if (dialog || x.sheetOpen) play(false)
  }, [dialog, x.sheetOpen])
  const [cutTool, editCut] = useState('Cut')
  const [layerSearch, searchLayer] = useState('')
  const scenePage = useMemo(() => pageForSize(pg,p.format), [pg,p.format])
  function changeArtwork(next:Partial<Page>, record=true, group?:symbol) {
    play(false)
    const patch=sharedPatch(pg,p.format,flowPatch(scenePage,next,p.format,p.locale))
    edit({pages:p.pages.map((g,n)=>n===i?{...g,...patch}:g)},record,group)
  }
  const artwork=useCanvas({p:scenePage,lang:p.locale,format:p.format,platform:targetOf(p),
    change:changeArtwork, cancelEdit:x.cancelEdit||x.undo, closePanel:()=>showOptions(false),
    notify, inactive:true})
  useEditorTarget(x,scenePage,artwork)
  const windowID=artwork.group?'':artwork.selection
  const sceneText = useRef<HTMLTextAreaElement>(null)
  function chooseTarget(id:string) {
    play(false)
    if(id) artwork.selectMember(id)
    else artwork.reset()
  }
  function editHeading() {
    if(!rights.requireAccess('video.text'))return
    const layers=stack(scenePage).filter(l=>l.kind==='text'&&!l.hidden)
    const title=(tab==='Animate'?layers.find(l=>l.id===windowID):undefined)??layers.find(l=>l.field==='title' && content(scenePage,l,p.locale).trim()) ??
      layers.find(l=>content(scenePage,l,p.locale).trim()) ?? layers.find(l=>l.field==='title') ?? layers[0]
    if(title) chooseTarget(title.id)
    open('Text','pm-edit-text')
  }
  const [timelineTools, showTimelineTools] = useState(false)
  const timeline = useRef<HTMLDivElement>(null)
  // Scroll when the active clip changes rather than fighting a manual pan.
  useEffect(() => {
    if (innerWidth <= 1100)
      timeline.current?.querySelector('.pm-clip[aria-pressed="true"]')?.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
      })
  }, [i, zoom, full])
  const m = retrieve(p.id, pg) || defaults
  const rollingNext=p.pages[i+1]
  const canRoll=useMemo(()=>!!rollingNext&&!Object.values(p.narrationScript??{}).some(lines=>lines?.some(line=>line.trim()))&&rollChoices(pg,rollingNext).length>0,[pg,rollingNext,p.narrationScript])
  // An untouched page contains the four shared writing fields even before
  // anyone types. Never treat hidden layers or another language as disposable.
  const emptyScene = pg.style === 12 && pg.logo === 'none' && !pg.picture && !m.model && !m.source && !m.stage && !m.lesson && !m.wheel &&
    !pg.en.caption && !pg.fr.caption && !pg.en.alt && !pg.fr.alt &&
    !pg.layers?.length && !pg.containers?.length && !pg.background && !pg.artwork && !pg.fill &&
    !pg.copyOverrides && fields.every(key => !pg.en[key] && !pg.fr[key])
  const useEmptyScene = emptyScene && !m.keys.length && (m.effect === defaults.effect || m.effect === 'None') &&
    !m.overlay && m.speed === 1 && m.start === 0
  const [missing, setMissing] = useState('')
  const [localRevision, reloaded] = useState(0)
  const revision = localRevision + (x.mediaRevision ?? 0)
  useEffect(() => {
    const changed = (event: Event) => {
      if ((event as CustomEvent).detail?.id !== p.id) return
      play(false)
      setMissing('')
      reloaded(n => n + 1)
    }
    window.addEventListener('studio:drive-replaced', changed)
    return () => window.removeEventListener('studio:drive-replaced', changed)
  }, [p.id])
  const linkInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    // Keep preview and MP4 on the same settings across devices.
    if (p.pages.some((g) => !g.timing))
      edit(
        { pages: p.pages.map((g) => (g.timing ? g : { ...g, timing: retrieve(p.id, g) ?? defaults })) },
        false,
      )
  }, [p.id])
  const preview = useClipPreview(p.id, m, pg.duration, revision)
  const soundtrack = useMotionAudio(p.id, notify, p.pages, revision, x.audioSync, p.masterGain??1, p.musicDuckDb??0, !!p.masterLimiter)
  const { sound, tracks, slot, selectSlot, busy, mix, choose, failure, anyFailure, clipFailure } = soundtrack
  useEffect(()=>{play(false)},[p.masterLimiter])
  const fr = p.locale === 'fr'
  const audioSelected=tab==="Audio"&&!!(sound||failure)
  const narrow = useNarrowTools(true)
  const [wideBin,setWideBin]=useState(()=>window.matchMedia('(min-width:1120px)').matches)
  const wideTools=useWorkspaceToolsRail()
  const [wideMedia,setWideMedia]=useState(false)
  useEffect(()=>{
    const screen=window.matchMedia('(min-width:1120px)')
    const change=()=>setWideBin(screen.matches)
    screen.addEventListener('change',change)
    change()
    return ()=>screen.removeEventListener('change',change)
  },[])
  const sections = useOutlineSections(wideBin||narrow==='phone'||narrow==='landscape','pages')
  const mediaControls=!wideBin||wideMedia||bin!=='Project'||dialog==='Project media'
  const slotName = (key:Slot)=>slotLabel(key,fr)
  const kind=audioKind(slot)
  const voice=kind==='voice'
  const [deleting,confirmRemove]=useState<Slot>()
  const [atCursor,fromCursor]=useState(false)
  const audioAllowed=(key:Slot,replace=false)=>rights.requireAccess(replace?'audio.replace':'audio.add')&&
    rights.requireAccess('audio.'+audioKind(key))
  const muted = sound?.muted ?? false,
    gain = sound?.gain ?? 0.7
  const crop = m.crop || defaultClipFraming
  const timedLayers = stack(pg).filter(
    (l) => !l.hidden && !l.locked && !(l.kind === 'brand' && pg.logo === 'none'),
  )
  const layer = timedLayers.find((l) => l.id === windowID) ?? (m.source ? undefined : timedLayers[0])
  const overlay = layer
    ? { start: (layer.window?.start ?? 0) * pg.duration, end: (layer.window?.end ?? 1) * pg.duration }
    : m.overlay || { start: 0, end: pg.duration }
  function visibility(value?: { start: number; end: number }) {
    play(false)
    if (layer) {
      const window = value && { start: value.start / pg.duration, end: value.end / pg.duration }
      updateScene(update(pg, layer, { window }))
    } else if (m.source) patch({ overlay: value })
  }
  const clock = useRef<(() => number) | undefined>(undefined)
  // Physical WebViews can lack container units. Observe the real monitor
  // bounds so the preview fits after rotating or collapsing the timeline.
  const screen = useRef<HTMLDivElement>(null)
  const [previewWidth, setPreviewWidth] = useState(0)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setPreviewWidth(Math.min(width * 0.94, (height * w) / h))
    })
    observer.observe(screen.current!)
    return () => observer.disconnect()
  }, [w, h])
  const canvas = useRef<HTMLCanvasElement>(null),
    fileInput = useRef<HTMLInputElement>(null),
    audioInput = useRef<HTMLInputElement>(null)
  function pickClip() {
    if(!rights.requireAccess('video.import'))return
    play(false)
    fileInput.current?.click()
  }
  const faces = useLocalFaces()
  const engine = useMemo(() => renderer(), [p.id, revision, faces])
  useEffect(() => () => engine.dispose(), [engine])
  const timelineClock = useMemo(() => frameClock(p.pages), [p.pages])
  const { duration, cuts } = timelineClock
  const timingReview=useMemo(()=>motionIssues(p),[p])
  const cutsAudio=useMemo(()=>audioIssues(Object.fromEntries(slots.flatMap(key=>{
    const track=tracks[key]
    return track?[[key,{...track,duration:track.buffer.duration}]]:[]
  })),duration),[tracks,duration])
  const loss=cutsAudio.find(issue=>issue.slot===slot)
  const activeTracks=slots.filter(key=>tracks[key]||soundtrack.problems[key])
  const availableSlot=(category?:AudioKind)=>slots.find(key=>!activeTracks.includes(key)&&(!category||audioKind(key)===category))
  const requested=useRef<number|undefined>(undefined)
  const draw=rights.can('assets.read')&&rights.can('projects.write')?()=>{
    if(!rights.requireAccess('video.draw')||!rights.requireAccess('tool.graphics'))return
    play(false)
    show('Illustrations')
  }:undefined
  const drawLabel=fr?'Dessiner une illustration':'Draw an illustration'
  const starts = cuts.map((cut) => cut.start)
  const { fps, count } = cuts[i]
  const device = useVideoDevice(mode,fps)
  useEffect(()=>{if(device.blocked) play(false)},[device.blocked])
  const unavailable=fr?'Aperçu indisponible. Vérifiez les capacités de cet appareil.':'Preview unavailable. Check this device’s capabilities.'
  const addLabel=fr?'Ajouter un élément':'Add element'
  const addElement=rights.can('assets.read')&&rights.can('projects.write')?()=>{
    if(!rights.requireAccess('video.animation')||!rights.requireAccess('tool.graphics'))return
    play(false)
    show('Animated elements')
  }:undefined
  const [time, T] = useState(starts[i])
  const startAt=atCursor&&time<duration?time:0
  const offset = limit(time - starts[i], 0, pg.duration)
  const pageOrder=p.pages.map(g=>g.id).join('/')
  const previousOrder=useRef({project:p.id,order:pageOrder,scene:pg.id,offset,start:starts[i]})
  useLayoutEffect(()=>{
    const before=previousOrder.current
    if(before.project===p.id&&before.order!==pageOrder&&before.scene===pg.id&&before.start!==starts[i]){
      const next=limit(before.offset,0,pg.duration)
      play(false)
      T(starts[i]+next)
      previousOrder.current={project:p.id,order:pageOrder,scene:pg.id,offset:next,start:starts[i]}
    }else previousOrder.current={project:p.id,order:pageOrder,scene:pg.id,offset,start:starts[i]}
  },[p.id,pageOrder,pg.id,pg.duration,starts[i],offset])
  // Show the finished drawing on insertion. Play replays from its start until
  // the user deliberately moves the playhead.
  const drawingPreview=useRef<{scene:string;at:number}|undefined>(undefined)
  const current = useRef(time)
  const selected = useRef(i)
  selected.current = i
  current.current = time
  function seek(to: number, manual = true) {
    drawingPreview.current=undefined
    const t = limit(to, 0, duration)
    if (manual) play(false)
    const n = starts.filter((s) => s <= t).length - 1
    if (n !== selected.current) {
      selected.current = Math.max(n, 0)
      select(selected.current)
    }
    current.current = t
    T(t)
  }
  const exactFrame = (n: number) => seek(timelineClock.nearest(n))
  const step = (by: number) => {
    if(rights.requireAccess('video.step'))seek(timelineClock.timeAt(timelineClock.indexAt(time) + by))
  }
  function commitSceneOrder(pages:Page[],index:number){
    if(!rights.can('projects.write')||!rights.requireAccess('video.reorder'))return
    play(false)
    edit({pages})
    select(index)
    T(pages.slice(0,index).reduce((t,page)=>t+page.duration,0)+offset)
  }
  function reorderScene(from:number,to:number) {
    if (to<0 || to>=p.pages.length || from===to) return
    const {pages,index}=reorder(p.pages,i,from,to)
    commitSceneOrder(pages,index)
  }
  function move(by:number) { reorderScene(i,i+by) }
  const latest = useRef(p)
  latest.current = p
  function captureCover() {
    play(false)
    queue.current = queue.current.then(async () => {
      try {
        const picture = await engine.poster(p, pg, Math.min((count - 1) / fps, offset), m)
        if (latest.current !== p) return notify('The cut changed. Choose a frame again.')
        updateScene({ picture })
        notify('Cover saved for this clip.')
      } catch (e) {
        notify(e instanceof Error ? e.message : 'Unable to set the cover.')
      }
    })
  }
  function updateScene(next: Partial<Page>, group?: symbol) {
    edit({ pages: p.pages.map((g, n) => (n === i ? { ...g, ...next } : g)) }, true, group)
  }
  function patch(d: Partial<Motion>) {
    const active=getSceneAccess(m)
    if(getSceneAccess({...m,...d}).some(key=>!active.includes(key)&&!rights.requireAccess(key)))return
    if ('clipGain' in d) play(false)
    updateScene({ timing: { ...m, ...d } })
  }
  function cut(value: Parameters<typeof trim>[2]) {
    play(false)
    try {
      const next = trim(m, pg.duration, value)
      updateScene(next)
      T(starts[i] + (value.start !== undefined ? 0 : Math.min(offset, next.duration)))
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Check this video trim.')
    }
  }
  useEffect(() => {
    if (!playing) {
      soundtrack.silence()
      clock.current = undefined
      return
    }
    let frame = 0
    let origin = performance.now() - current.current * 1000
    function animate(now: number) {
      // Use audio time when available, otherwise elapsed time. Only draw
      // distinct project frames, even on a high refresh rate screen.
      const t = clock.current?.() ?? (now - origin) / 1000
      if (t >= duration) {
        if (!repeat) {
          seek(duration)
          return
        }
        clock.current = soundtrack.start(0)
        origin = now
        seek(0, false)
      } else {
        const at = timelineClock.timeAt(timelineClock.indexAt(t))
        // The first animation timestamp can precede the Play click. Don't
        // step back across a scene boundary and remount its inspector.
        if (at > current.current) seek(at, false)
      }
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [playing, repeat, duration, sound?.buffer, timelineClock])
  useEffect(() => {
    if (time < starts[i] || time > starts[i] + pg.duration) T(starts[i])
  }, [pg.id, duration])
  const queue = useRef(Promise.resolve())
  const stageBudget = useMemo(stagePlaybackBudget, [p.id, p.format])
  // Keep independent histories so an expensive 3D scene cannot soften the
  // following title or diagram. The audio clock and exporter never use these.
  const flatBudget = useMemo(()=>stagePlaybackBudget(3), [p.id, p.format, mode])
  const previousStage = m.dissolve && offset<m.dissolve ? p.pages[i-1]?.timing?.stage : undefined
  const stageVisible = !!m.model || [m.stage,previousStage].some(s=>s&&(s.castStyle==='body'||s.setting!=='illustrated'))
  const stagePlaying = stageVisible && playing
  const frameSize = Math.max(h,w*9/16)
  const monitorScale = stageVisible
    ? stageMonitorScale(w,h,previewWidth*(full ? 1 : scale),window.devicePixelRatio || 1)
    : flatBudget.scale(frameSize, Math.min(1,(playing&&device.light ? 540 : 900)/frameSize),playing)
  useEffect(() => {
    if(device.blocked) return
    let live = true
    queue.current = queue.current
      .then(async () => {
        if (!live || !canvas.current) return
        try {
          const stageScale = Math.min(stageBudget.scale(h,monitorScale,stagePlaying),
            stagePlaying && device.stageLight ? 270/h : 1)
          const start = playing ? performance.now() : 0
          // Playback visibility is not the project's caption-burn preference.
          const film = cinema && track && captionsOn !== track.burn
            ? { ...p, [p.locale === 'fr' ? 'captionsFr' : 'captions']: { ...track, burn: captionsOn } }
            : p
          await engine.draw(canvas.current, film, pg, offset, m, monitorScale, preview.video, stageScale, stagePlaying && device.cpuPreview)
          if (stagePlaying) stageBudget.sample(start,performance.now(),fps,Math.round(h*stageScale))
          else if (playing) flatBudget.sample(start,performance.now(),fps,Math.round(frameSize*monitorScale))
          if (live) setMissing('')
        } catch (error) {
          if (!(error instanceof MissingClip) || !live) throw error
          play(false)
          setMissing(pg.id)
          await engine.draw(
            canvas.current,
            p,
            pg,
            offset,
            { ...m, source: undefined, dissolve: undefined },
            Math.min(1, 900 / h),
          )
        }
      })
      .catch((err) => {
        if (live) {
          play(false)
          notify(err.message)
        }
      })
    return () => {
      live = false
    }
  }, [pg, p.locale, p.format, track, cinema, captionsOn, starts[i], offset, m, engine, preview.video, stageBudget, flatBudget, playing, stagePlaying, monitorScale, device.blocked, device.light, device.stageLight, device.cpuPreview, fps])
  function toggle(from?: number, reviewed=false) {
    if(device.blocked)return notify(unavailable)
    if (playing) {
      exactFrame(clock.current?.() ?? current.current)
      return
    }
    if (missing === pg.id) {
      editCut('Cut')
      open('Video','pm-clip-actions')
      return notify('Relink this video to play it on this device.')
    }
    if (clipFailure) {
      open('Audio','pm-clip-audio')
      return notify(clipFailure)
    }
    if(soundtrack.masterLimiter&&soundtrack.limiterStatus==='unavailable')return notify(p.locale==='fr'?'Limiteur indisponible pour l’aperçu sur cet appareil.':'Master limiter preview is unavailable on this device.')
    if (busy) return notify('Please wait for the audio track to load.')
    if (!reviewed && (timingReview.length||cutsAudio.length)){
      requested.current=from
      show('Timing')
      return
    }
    if(from===undefined&&drawingPreview.current?.scene===pg.id)from=drawingPreview.current.at
    if (from !== undefined) seek(from)
    else if (time >= duration) seek(0)
    showOptions(false)
    clock.current = soundtrack.start(current.current)
    play(true)
  }
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (cinema && e.key === 'Escape' && !dialog && !x.sheetOpen && !document.querySelector('dialog[open]')) {
        e.preventDefault()
        exitPlayback()
        return
      }
      if (
        dialog ||
        x.sheetOpen ||
        !(e.target instanceof HTMLElement) ||
        e.target.closest('input,button,textarea,select,dialog,summary')
      )
        return
      if (e.key === ' ') {
        e.preventDefault()
        toggle()
      } else if (e.key === 'Escape') {
        expand(false)
        showOptions(false)
      } else if (e.key === ',' || e.key === '.') {
        e.preventDefault()
        step(e.key === ',' ? -1 : 1)
      }
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  })
  function sceneLimit() {
    notify((p.locale === 'fr' ? 'Limite de scènes · ' : 'Scene limit · ') + rights.videoScenes)
  }
  function insert(g: Page, option: Motion = defaults, at=i+1) {
    if (p.pages.length >= rights.videoScenes) return sceneLimit()
    if(duration+g.duration>maxVideoSeconds+.0001)return notify(fr?'Durée maximale de 20 minutes.':'A film can be up to 20 minutes long.')
    const pages = p.pages.slice()
    pages.splice(at, 0, withGroupPath({ ...g, timing: option },groupPath(p.pages[Math.max(0,at-1)])))
    edit({ pages })
    play(false)
    select(at)
    T(starts[at]??duration)
  }
  function chooseMode(next:VideoMode){
    if(!rights.requireAccess(modeAccess[next]))return
    show('')
    switchBin('Project')
    setMode(next)
    editCut('Cut')
    const nextTab=firstSceneTab(next,illustrated,rights.enabled('video.cast2d'))
    open(nextTab,next==='3d'||nextTab==='Cast'?'pm-stage-controls':undefined)
  }
  const illustrated=m.stage?.setting==='illustrated'
  useEffect(()=>{if(tab==='Cast'&&(!illustrated||!rights.enabled('video.cast2d')))setTab(firstTab(mode))},[tab,mode,illustrated,rights])
  const stageKey=illustrated?'video.cast2d':'video.stage'
  const charactersLabel=fr?'Personnages':'Characters'
  function openCharacters(){
    if(!rights.requireAccess(stageKey)||!rights.requireAccess('video.characters'))return
    play(false)
    show('Characters')
  }
  const photoLabel=fr?'Film photo':'Photo movie'
  const lessonLabel=fr?'Leçon animée':'Animated lesson'
  const editLessonLabel=fr?'Modifier la leçon':'Edit lesson'
  const castLabel=fr?'Personnage 2D':'2D character'
  const guideSpace={
    room:rights.videoScenes-p.pages.length+Number(useEmptyScene),
    seconds:maxVideoSeconds-duration+(useEmptyScene?pg.duration:0),
  }
  function startGuide(name:'Lesson'|'Edit lesson'|'Photo movie'){
    if(!rights.requireAccess(name==='Photo movie'?'video.photo_story':'video.lesson'))return
    if(name==='Edit lesson'&&(!m.lesson||!rights.requireAccess('video.lesson.'+m.lesson.topic)))return
    if(device.blocked)return notify(unavailable)
    play(false)
    showOptions(false)
    show(name)
  }
  function applyGuide(items:Page[]){
    if(!items.length)return false
    const lesson=!!items[0].timing?.lesson
    const updating=dialog==='Edit lesson'
    if(!rights.requireAccess(lesson?'video.lesson':'video.photo_story'))return false
    if(!updating&&!rights.requireAccess('video.new'))return false
    if(lesson&&!rights.requireAccess('video.text'))return false
    if(!updating&&items.length>1&&!rights.requireAccess('video.join'))return false
    if(items.some(g=>[...getSceneAccess(g.timing),...(g.layers??[]).flatMap(getMotionAccess)].some(k=>!rights.requireAccess(k))))return false
    if(!updating&&items.length>guideSpace.room){sceneLimit();return false}
    if(!updating&&items.reduce((sum,g)=>sum+g.duration,0)>guideSpace.seconds+.0001){
      notify(fr?'Durée maximale de 20 minutes.':'A film can be up to 20 minutes long.')
      return false
    }
    const at=useEmptyScene?i:i+1
    const pages=p.pages.slice()
    if(updating){
      for(const g of items){
        const n=pages.findIndex(old=>old.id===g.id)
        if(n<0)return false
        pages[n]=g
      }
    }else{
      pages.splice(at,Number(useEmptyScene),...items.map((g,j)=>({
        ...g,id:!j&&useEmptyScene?pg.id:g.id,timing:{...g.timing!,fps}
      })))
    }
    edit({pages,videoProject:true})
    if(!updating){
      select(at)
      T(starts[i]+(useEmptyScene?0:pg.duration))
    }
    play(false)
    show('')
    showOptions(false)
    setMode(lesson?'animate':'edit')
    setTab('Video')
    switchBin('Project')
    editCut('Cut')
    return true
  }
  function character(){
    if(!rights.requireAccess('video.cast2d'))return
    setMode('animate')
    if(illustrated)open('Cast','pm-stage-controls')
    else addStage({...studioStarters.presenter,setting:'illustrated'})
  }
  const lessonAction=<button type="button" data-access="video.lesson" onClick={()=>startGuide('Lesson')}><BookOpen/>{lessonLabel}</button>
  const wheel=m.wheel
  const wheelLabel=fr?'Roue mathématique':'Maths wheel'
  function wheelSettings(){
    editCut('Cut')
    open('Video','pm-wheel')
  }
  function addWheel(){
    if(!rights.requireAccess('video.lesson'))return
    if(useEmptyScene)patch({wheel:newWheel()})
    else {
      if(!rights.requireAccess('video.new'))return
      insert(blankPage(pg.brand),{...defaults,fps,wheel:newWheel()})
    }
    wheelSettings()
  }
  function editWheel(change:Partial<Wheel>){
    if(!wheel||!rights.requireAccess('video.lesson'))return
    play(false)
    patch({wheel:{...wheel,...change}})
  }
  function applyRadius(){
    if(!wheel||!rights.requireAccess('video.lesson'))return
    play(false)
    edit({pages:withWheelRadius(p.pages,wheel.radius)})
  }
  const hasRadius=wheel&&['ride','unroll','ratio','area','scatter','proof'].includes(wheel.view)
  const wheelControls=<InspectorFold icon={CircleDot} className="pm-wheel" title={wheelLabel}
    summary={hasRadius?wheel.radius+' cm':''}>
    {wheel?<>{rights.enabled('video.lesson')&&<>
      <label className="pm-choice">
        {fr?'Schéma':'Diagram'}
        <select value={wheel.view} onChange={e=>{
          const view=e.target.value as Wheel['view']
          editWheel(newWheel(view,wheel.radius))
        }}>
          {Object.entries(wheelViews).map(([id,label])=>
            <option value={id} key={id}>{label[Number(fr)]}</option>)}
        </select>
      </label>
      {hasRadius&&<VideoSlider fr={fr} access="video.lesson" label={fr?'Rayon':'Radius'} n={wheel.radius} min={10} max={50}
        unit=" cm" change={radius=>editWheel({radius})}/>}
      {['ride','turn','gears','spin','orbit','unroll'].includes(wheel.view)&&
        <VideoSlider fr={fr} access="video.lesson" label={fr?'Tours':'Turns'} n={wheel.turns} min={0} max={6}
          step={.125} change={turns=>editWheel({turns})}/>}
      {wheel.view==='area'&&<label className="pm-choice">
        {fr?'Épaisseur':'Ring thickness'}
        <select value={wheel.turns===0?'thin':'grow'} onChange={e=>editWheel({turns:e.target.value==='thin'?0:1})}>
          <option value="grow">{fr?'Ajouter 1 cm':'Add 1 cm'}</option>
          <option value="thin">{fr?'Tendre vers zéro':'Approach zero'}</option>
        </select>
      </label>}
      <label className="pm-choice">
        {fr?'Couleur principale':'Accent colour'}
        <input type="color" value={wheel.accent??'#FFBB52'} onChange={e=>editWheel({accent:e.currentTarget.value})}/>
      </label>
      {wheel.view==='scatter'&&
        <button type="button" data-access="video.lesson" onClick={()=>editWheel({seed:((wheel.seed??1)+1)>>>0})}>
          {fr?'Mélanger les mesures':'Shuffle measurements'}
        </button>}
      {hasRadius&&p.pages.some(g=>g.timing?.wheel&&g.timing.wheel.radius!==wheel.radius)&&
        <button type="button" data-access="video.lesson" onClick={applyRadius}>
          {fr?'Appliquer ce rayon à toutes les roues':'Use this radius for all wheels'}
        </button>}
      <small>{fr
        ?'Dans le texte, utilisez {{r}} pour le rayon, {{d}} pour le diamètre, {{C}} pour la circonférence ou {{s}} pour la distance en cm.'
        :'In text, use {{r}} for radius, {{d}} for diameter, {{C}} for circumference or {{s}} for distance in cm.'}</small>
      <small>{fr?'Vérifiez la narration après toute modification.':'Check narration after changing the diagram.'}</small>
    </>}
      <button type="button" onClick={()=>{play(false);patch({wheel:undefined})}}>
        {fr?'Retirer la roue':'Remove wheel'}
      </button>
    </>:<button type="button" data-access="video.lesson" onClick={addWheel}>
      <Plus size={16}/>{useEmptyScene?(fr?'Ajouter une roue':'Add wheel'):(fr?'Insérer une scène avec une roue':'Insert wheel scene')}
    </button>}
  </InspectorFold>
  const photoAction=<button type="button" data-access="video.photo_story" onClick={()=>startGuide('Photo movie')}><Images/>{photoLabel}</button>
  const castAction=<button type="button" data-access="video.cast2d" onClick={character}><PersonStanding/>{castLabel}</button>
  function addStage(stage:Stage){
    const drawing=stage.setting==='illustrated'
    if(!rights.requireAccess(drawing?'video.cast2d':'video.stage'))return
    if(device.blocked)return notify(unavailable)
    play(false)
    if(useEmptyScene)patch({effect:'None',stage})
    else {
      if(!rights.requireAccess('video.new'))return
      insert(blankPage(pg.brand),{...defaults,fps,effect:'None',stage})
    }
    open(drawing?'Cast':'Stage','pm-stage-controls')
  }
  const removeStage=<button className="vm-remove" onClick={()=>{play(false);patch({stage:undefined})}}>
    {illustrated?(fr?'Retirer les personnages':'Remove characters'):(fr?'Retirer la scène 3D':'Remove 3D stage')}</button>
  function composeScene({at,title,duration:seconds,mode:next}:NewScene){
    if(!rights.requireAccess('video.new')||!rights.requireAccess(modeAccess[next]))return
    if(next==='animate'&&!rights.requireAccess('video.cast2d'))return
    if(at<0||at>p.pages.length||seconds<1||seconds>15||duration+seconds>maxVideoSeconds+.0001)return
    const scene=blankPage(pg.brand)
    scene.duration=seconds
    scene[p.locale].title=title
    const timing:Motion={...defaults,fps}
    if(next==='3d'||next==='animate'){
      timing.effect='None'
      timing.stage=next==='3d'?{...studioStarters.presenter}:{...studioStarters.presenter,setting:'illustrated'}
    }
    insert(scene,timing,at)
    chooseMode(next)
  }
  const newSceneLabel = fr ? 'Nouvelle scène' : 'New scene'
  function newScene() {
    if(!rights.requireAccess('video.new'))return
    if (p.pages.length >= rights.videoScenes) return sceneLimit()
    show('')
    showOptions(false)
    setTab(firstTab(mode))
    switchBin('Project')
    insert(blankPage(pg.brand), { ...defaults, fps })
  }
  function placeMedia(g: Page, option: Motion, credit = '') {
    // Import into the empty scene itself instead of leaving a five-second
    // blank lead-in. Keep its ID, writing metadata, brand and frame rate.
    if (!useEmptyScene) return insert(credited(g, credit), option)
    const timing = option.source ? { ...m, source: option.source, effect: option.effect } : m
    const page = credited({ ...pg, picture: g.picture, shade: 0, timing,
      duration: option.source ? g.duration : pg.duration }, credit)
    edit({pages:p.pages.map((scene,n) => n === i ? page : scene)})
    seek(starts[i])
  }
  function split() {
    if(!rights.requireAccess('video.split'))return
    if (p.pages.length >= rights.videoScenes) return notify('Scene limit reached.')
    const span = m.source ? Math.round(offset * 10) / 10 : Math.round(offset)
    if (span < 1 || span > pg.duration - 1 + 1e-6)
      return notify('Move the playhead at least one second inside the clip.')
    const pages = p.pages.slice()
    const [left, right] = splitTiming(m, span, pg.duration)
    const fraction = span / pg.duration
    pages.splice(
      i, 1,
      { ...pg, ...left, layers: cutLayers(pg.layers, 0, fraction) },
      { ...clonePage(pg), ...right, layers: cutLayers(pg.layers, fraction, 1, Math.round(span*1000)) },
    )
    edit({ pages })
    select(i + 1)
    play(false)
    T(starts[i] + span)
  }
  function remove() {
    if (p.pages.length < 2) {
      if(!useEmptyScene){
        play(false)
        edit({pages:[{...blankPage(pg.brand),id:pg.id,timing:{...defaults,fps}}]})
        T(0)
      }
      return
    }
    play(false)
    edit({ pages: p.pages.filter((g) => g.id !== pg.id) })
    select(Math.min(i, p.pages.length - 2))
    T(i < p.pages.length - 1 ? starts[i] : starts[i - 1])
  }
  async function generated(c:Creation){
    if(c.engine.kind==='audio'||c.engine.kind==='voice'){
      if(!rights.requireAccess('video.audio'))return
      const target=availableSlot(c.engine.kind==='voice'?'voice':'soundtrack')
      if(!target)throw Error(fr?'Les quatre pistes de ce type sont utilisées.':'All four tracks of this type are in use.')
      if(!audioAllowed(target))return
      if(!await choose(c.file,target))throw Error(fr?'Ce son est indisponible.':'Cannot add this track.')
      if(c.credit)edit({pages:p.pages.map((g,n)=>n===i?credited(g,c.credit):g)})
      open('Audio','pm-audio-source')
    }else{
      if(!useEmptyScene && p.pages.length>=rights.videoScenes)throw Error(fr?'Limite de scènes atteinte.':'Scene limit reached.')
      await source(c.file,false,c)
    }
    switchBin('Project')
    show('')
    query('')
  }
  const [importing,loadFiles]=useState(false)
  const newAudioInput=useRef<HTMLInputElement>(null)
  const cueInput=useRef<HTMLInputElement>(null)
  const cueJob=useRef<AbortController|undefined>(undefined)
  useEffect(()=>()=>cueJob.current?.abort(),[p.id,slot,track,duration])
  const cueTarget=useRef({busy,sound,failure,rights,choose})
  cueTarget.current={busy,sound,failure,rights,choose}
  function canRecordCues(){
    const dest=cueTarget.current
    return !dest.busy&&!dest.sound&&!dest.failure&&voice&&
      (['video.audio','video.captions','audio.import','audio.add','audio.voice'] as const)
        .every(key=>dest.rights.requireAccess(key))
  }
  async function importCues(files:File[]){
    if(!files.length||!track?.cues.length||importing||!canRecordCues())return
    const count=track.cues.length
    if(files.length!==count)return notify(fr?`Choisissez exactement ${count} fichiers audio.`:`Choose exactly ${count} audio files.`)
    if(files.reduce((sum,f)=>sum+f.size,0)>maxAudioBytes)
      return notify(fr?'Choisissez 220 Mo maximum.':'Choose up to 220 MB of audio.')
    files.sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}))
    if(new Set(files.map(f=>f.name)).size!==count)
      return notify(fr?'Utilisez des noms de fichier distincts.':'Give each take a different filename.')
    play(false)
    const job=cueJob.current=new AbortController()
    loadFiles(true)
    let take=0
    try{
      const file=await cueRecording(track.cues,duration,async i=>files[take=i],job.signal)
      if(job.signal.aborted||!canRecordCues())return
      await cueTarget.current.choose(file,slot,0)
    }catch{
      if(!job.signal.aborted)notify(fr?
        `Vérifiez le format et la durée de la prise ${take+1} pour ce sous-titre.`:
        `Check take ${take+1}. Use a playable file that fits its caption.`)
    }finally{
      if(cueJob.current===job){cueJob.current=undefined;loadFiles(false)}
    }
  }
  function uploadAudio(){
    if(!rights.requireAccess('video.audio')||!rights.requireAccess('audio.import')||!rights.requireAccess('audio.add'))return
    play(false)
    newAudioInput.current?.click()
  }
  function uploads(){
    if(!rights.requireAccess('video.uploads'))return
    play(false)
    show('Uploads')
  }
  async function importFiles(items:InputFile[],creation?:Creation){
    if(!items.length||importing||busy)return
    play(false)
    const recordings=items.filter(item=>item.file.type.startsWith('audio/'))
    const visuals=items.filter(item=>!item.file.type.startsWith('audio/'))
    if(!creation&&visuals.length&&!rights.requireAccess('video.import'))return
    if(visuals.length>1&&!rights.requireAccess('video.join'))return
    if(recordings.length&&(!rights.requireAccess('video.audio')||!rights.requireAccess('audio.import')))return
    const preferred=tab==='Audio'?kind:'soundtrack'
    const targets=slots.filter(key=>!activeTracks.includes(key)&&rights.enabled('audio.'+audioKind(key)))
      .sort((a,b)=>Number(audioKind(b)===preferred)-Number(audioKind(a)===preferred))
    if(recordings.length>targets.length)return notify(fr?'Pistes disponibles : '+targets.length:'Available audio tracks: '+targets.length)
    if(recordings.some((_,n)=>!audioAllowed(targets[n])))return
    const room=rights.videoScenes-p.pages.length+Number(useEmptyScene)
    if(visuals.length>room)return sceneLimit()
    const stored:string[]=[],prepared:Page[]=[]
    const projectKey=clipKey(p.id,'')
    let inserted=false
    loadFiles(true)
    try {
      for(const {file,asset} of visuals){
        const page={...blankPage(pg.brand),shade:0}
        if(!file.type.startsWith('video/')){
          prepared.push({...page,picture:await photo(file),timing:{...defaults,fps}})
          continue
        }
        if(file.size>200e6)throw Error(fr?'Choisissez une vidéo de 200 Mo maximum.':'Use a video up to 200 MB.')
        const el=await localVideo(file,p.locale)
        try {
          const spans=sourceSpans(el.duration)
          if(prepared.length+spans.length>room)return sceneLimit()
          const cv=document.createElement('canvas')
          const ratio=Math.min(1,1280/Math.max(el.videoWidth,el.videoHeight))
          cv.width=Math.max(1,Math.round(ratio*el.videoWidth))
          cv.height=Math.max(1,Math.round(ratio*el.videoHeight))
          cv.getContext('2d')!.drawImage(el,0,0,cv.width,cv.height)
          page.picture=cv.toDataURL('image/jpeg',.84)
          cv.width=0
          let src=await describeClip(file,asset??id(),el.duration)
          if(asset)for(const cut of p.pages){
            const prior=retrieve(p.id,cut)?.source
            if(prior?.asset===asset)src=mergeVideoSource(prior,src)
          }
          if(!asset){
            const key=projectKey+src.asset
            await saveClip(key,file,true)
            stored.push(key)
          }
          for(const {start,duration} of spans)
            prepared.push({...clonePage(page),duration,timing:{...defaults,fps,effect:'None',source:src,start}})
        } finally {releaseVideo(el)}
      }
      if(latest.current.pages!==p.pages||clipKey(latest.current.id,'')!==projectKey)
        throw Error(fr?'Le montage a changé. Réessayez.':'The timeline changed. Please import again.')
      if(prepared.length){
        const at=useEmptyScene?i:i+1
        const pages=p.pages.slice()
        if(useEmptyScene){
          const first=prepared[0]
          prepared[0]={...pg,picture:first.picture,shade:0,
            duration:first.timing?.source?first.duration:pg.duration,
            timing:first.timing?.source?{...m,...first.timing}:m}
        }
        pages.splice(at,Number(useEmptyScene),...prepared.map(g=>credited(g,creation?.credit??'')))
        if(pages.reduce((sum,g)=>sum+g.duration,0)>maxVideoSeconds+.0001)
          throw Error(fr?'Durée maximale de 20 minutes.':'A film can be up to 20 minutes long.')
        edit({pages})
        inserted=true
        select(at)
        T(starts[i]+(useEmptyScene?0:pg.duration))
        editCut('Cut')
        setTab('Video')
        showOptions(false)
      }
      show('')
      for(const [n,{file}] of recordings.entries()){
        if(!await choose(file,targets[n],tab==='Audio'&&atCursor?startAt:0))break
        open('Audio','pm-audio-source')
      }
    } catch(error) {
      if(creation)throw error
      notify(error instanceof Error?error.message:'Cannot import media.')
    } finally {
      if(!inserted)await Promise.allSettled(stored.map(key=>saveClip(key,null)))
      loadFiles(false)
    }
  }
  async function source(file:File,relink=false,creation?:Creation){
    if(!relink)return importFiles([{file}],creation)
    if(!m.source||!rights.can('projects.write')||!rights.requireAccess('video.relink'))return
    const requested=m.source,key=clipKey(p.id,requested.asset)
    play(false)
    try{
      if(file.size>200e6)throw Error(fr?'Choisissez une vidéo de 200 Mo maximum.':'Use a video up to 200 MB.')
      const el=await localVideo(file,p.locale)
      try{
        if(Math.abs(m.source.seconds-el.duration)>.05||m.source.seconds>el.duration+1e-6)
          throw Error('Choose the original clip. The duration differs from the saved source.')
        let expected=requested
        for(const cut of p.pages){
          const prior=retrieve(p.id,cut)?.source
          if(prior?.asset===expected.asset)expected=mergeVideoSource(expected,prior)
        }
        const exact=await verifyClipIdentity(file,expected,p.locale)
        if(!exact&&!window.confirm(fr?
          'La durée correspond, mais aucune empreinte originale n’est enregistrée. Utiliser ce fichier pour toutes les coupes ?':
          'Duration matches, but no original checksum was saved. Use this file for every cut?'))return
        const check=()=>{
          if(!relinkRights.current.can('projects.write')||!relinkRights.current.enabled('video.relink')||latest.current.id!==p.id||clipKey(p.id,expected.asset)!==key||
            !latest.current.pages.some(c=>c.id===pg.id&&retrieve(p.id,c)?.source?.asset===expected.asset))throw Error('The selected source changed.')
        }
        check()
        await saveClip(key,file,false,check)
        check()
        reloaded(n=>n+1)
        setMissing('')
        notify('Video relinked for all cuts from this source.')
      }finally{releaseVideo(el)}
    }catch(error){notify(error instanceof Error?error.message:'Cannot relink video.')}
  }
  const titles = useMemo(
    () => new Map(p.pages.map((g) => [g.id, sceneTitle(pageForSize(g, p.format), p.locale)])),
    [p.pages, p.locale, p.format],
  )
  const title = (g: Page) => titles.get(g.id) || g[p.locale].alt || (g.timing?.stage?stageLabel(g.timing.stage,fr):'')
  const match = (label: string) => label.toLowerCase().includes(search.trim().toLowerCase())
  const stockMedia = builtIns.filter(match)
  const samples = matchingClips(fr, match)
  const mediaTabs: Record<string,string> = fr ? {Project:'Projet', Stock:'Banque', Saved:'Favoris', Samples:'Exemples', Generate:'Générer'} : {}
  function showSamples() {
    if(!rights.requireAccess('video.samples'))return
    play(false)
    expand(false)
    showOptions(false)
    query('')
    switchBin('Samples')
    show('Project media')
  }
  function editTrack(key:Slot) {
    if(!rights.requireAccess('audio.'+audioKind(key)))return
    show('')
    selectSlot(key)
    open('Audio',tracks[key]?'pm-audio-level':'pm-audio-source')
  }
  function addTrack(category?:AudioKind) {
    if(!rights.requireAccess('audio.add'))return
    // Keep Add audio useful when the owner only allows some track types.
    const target=category?availableSlot(category):slots.find(k=>!activeTracks.includes(k)&&
      rights.enabled('audio.'+audioKind(k)))??availableSlot()
    if(target&&!audioAllowed(target))return
    if(!target || busy)return
    show('')
    selectSlot(target)
    fromCursor(audioKind(target)==='effects'&&time<duration)
    open('Audio','pm-audio-source')
    requestAnimationFrame(()=>{if(options.current)options.current.scrollTop=0})
  }
  function audio() {
    show('')
    if(!busy&&!activeTracks.length)return addTrack()
    open('Audio')
  }
  async function chooseAudio(file:File,target:Slot,requestedStart?:number) {
    if(busy||!audioAllowed(target,!!tracks[target]))return false
    play(false)
    if(!tracks[target]&&requestedStart!==undefined&&(!validRecordingStart(requestedStart,duration)||
      requestedStart>0&&!rights.requireAccess('audio.start')))return false
    const start=tracks[target]?Math.min(tracks[target]!.start,Math.max(0,duration-.1)):requestedStart??startAt
    const added=await choose(file,target,start)
    if(added)open('Audio','pm-audio-source')
    return added
  }
  async function removeAudio(target:Slot){
    if(busy||!rights.requireAccess('audio.remove'))return
    play(false)
    const removed=await choose(undefined,target)
    confirmRemove(undefined)
    if(!removed)return
    const next=activeTracks.find(key=>key!==target)
    selectSlot(slot!==target&&sound?slot:next??'soundtrack')
    fromCursor(false)
    if(!next)open('Audio','pm-audio-source')
  }
  const trackControls={
    fr, active:activeTracks, selected:slot, tracks, edit:editTrack, add:()=>addTrack(),
    busy, full:activeTracks.length===slots.length,
  }
  const [mixing,setMixing]=useState(false)
  function openMixer(){
    show('')
    setMixing(true)
    // On a roomy editor, the selected real audio track belongs in the
    // inspector alongside its mixer strip. On a phone, keep the mixer open
    // until the person explicitly chooses a channel to edit.
    if (!window.matchMedia('(max-width:810px), (max-width:1100px) and (max-height:530px)').matches) {
      const target = tracks.voice && rights.enabled('audio.voice') ? 'voice'
        : tracks[slot] && rights.enabled('audio.'+audioKind(slot)) ? slot
        : activeTracks.find(k=>tracks[k]&&rights.enabled('audio.'+audioKind(k)))
      if(target)editTrack(target)
    }
  }
  function closeMixer(){
    soundtrack.setSolo(undefined)
    setMixing(false)
  }
  useEffect(()=>{if(dialog==='Project media')closeMixer()},[dialog])
  const narrationLabel = fr ? 'Voix off' : 'Voiceover'
  const animateLabel = fr ? 'Animer les calques' : 'Animate layers'
  const editNarration = () => {
    if(!rights.requireAccess('audio.voice'))return
    show('')
    selectSlot('voice')
    fromCursor(false)
    open('Audio','pm-audio-source')
  }
  const animateLayers = () => { show(''); open('Animate') }
  const design = () => { play(false); x.canvas() }
  const audioStatus = busy
    ? x.audioSync?.progress || (fr ? 'Chargement…' : 'Loading track…')
    : failure
      ? fr ? 'Vérifiez le stockage audio' : 'Check audio storage'
      : sound
        ? muted || gain === 0
          ? fr ? 'Piste muette' : slotName(slot) + ' muted'
          : loss ? loss.loss.toFixed(2)+(fr?' s coupées à la fin':' s cut from the end')
          : !sound.approved
            ? fr ? 'Autorisation requise' : 'Permission required'
            : sound.start >= duration
              ? fr ? 'Hors du montage' : 'Outside timeline'
              : fr ? 'Incluse dans le MP4' : 'Included in MP4'
        : voice ? (fr ? 'Importer un enregistrement' : 'Import a recording') :
          (fr ? 'Choisir un son' : 'Choose audio')
  const longer=useMemo(()=>cutsAudio.length?extendVideo(p,Math.max(...cutsAudio.map(t=>t.end)),rights.videoScenes):null,
    [p,cutsAudio,rights.videoScenes])
  const extendTrack=longer&&<button data-access="action.video.extend_video" type="button" onClick={()=>{play(false);show('');edit({pages:longer.pages})}}>
    {fr?'Prolonger la vidéo':'Extend video'} · {timer(longer.pages.reduce((v,g)=>v+g.duration,0))}
    {longer.pages.length>p.pages.length?' · +'+(longer.pages.length-p.pages.length)+(fr?' scènes vides':' blank scenes'):''}
  </button>
  function reviewTiming(){
    const fit=timingReview.length?fitAnimations(p):p
    const extended=timingReview.length?extendAnimations(p):p
    const apply=(project:typeof p)=>{show('');edit({pages:project.pages})}
    return <Popup title={fr?'Vérifier la durée':'Check timing'} close={()=>show('')}>
      <div className="pm-timing-review">
        {timingReview.length>0&&<>
          <b>{fr?'Animations incomplètes':'Unfinished animations'}</b>
          {timingReview.slice(0,5).map(t=><button type="button" key={t.pageId+t.layerId}
            onClick={()=>{show('');seek(starts[t.scene-1]);open('Animate','pm-animation-tracks')}}>
            {fr?'Scène ':'Scene '}{t.scene} · {t.name} · {t.reason==='cue'?(fr?'Repère absent':'Missing cue'):
              (fr?'Vérifier la durée':'Review timing')}</button>)}
          {timingReview.length>5&&<small>+{timingReview.length-5}</small>}
          {fit!==p&&<button type="button" data-access="motion.fit" onClick={()=>apply(fit)}>{fr?'Ajuster les animations':'Fit animation'}</button>}
          {extended!==p&&<button type="button" data-access="motion.extend" onClick={()=>apply(extended)}>{fr?'Prolonger la scène':'Extend scene'}</button>}
        </>}
        {cutsAudio.map(c=><button type="button" key={c.slot} onClick={()=>{show('');selectSlot(c.slot);open('Audio','pm-track-timing')}}>
          {slotName(c.slot)} · {c.loss.toFixed(2)}{fr?' s coupées · Modifier':' s cut from the end · Edit'}</button>)}
        {extendTrack}
        <button type="button" onClick={()=>{show('');toggle(requested.current,true)}}>
          {fr?'Garder la coupe et lire':'Keep cut and play'}</button>
      </div>
    </Popup>
  }
  const mixTiming = sound && [
    ['start', fr ? 'Départ' : 'Start at', Math.max(sound.start, tenths(duration - 0.1))],
    ['trimStart', fr ? 'Couper au début' : 'Trim from start', tenths(sound.buffer.duration - sound.trimEnd - 0.1)],
    ['trimEnd', fr ? 'Couper à la fin' : 'Trim from end', tenths(sound.buffer.duration - sound.trimStart - 0.1)],
    ['fadeIn', fr ? 'Fondu entrant' : 'Fade in', Math.max(sound.fadeIn, tenths(duration))],
    ['fadeOut', fr ? 'Fondu sortant' : 'Fade out', Math.max(sound.fadeOut, tenths(duration))],
  ] as const

  const trackMix = sound && (
                <InspectorFold icon={muted?VolumeX:Volume2} className="pm-audio-level"
                  title={mixing?(fr?'Mixage de la piste':'Track mix'):(fr?'Volume et lecture':'Volume & playback')}
                  summary={muted ? (fr?'Muet':'Muted') : Math.round(gain*100)+'%'}>
                  <VideoSlider fr={fr} access="audio.gain" numeric={mixing}
                    label={mixing?'Gain':'Volume'}
                    min={0}
                    max={100}
                    n={Math.round(gain * 100)}
                    change={(v) => mix({ gain: v / 100 })}
                    unit="%"
                  />
                  {mixing&&<>
                    <VideoSlider fr={fr} access="audio.gain" numeric label={fr?'Balance':'Pan'}
                      n={Math.round((sound.pan??0)*100)} min={-100} max={100}
                      change={v=>mix({pan:v/100})}/>
                    {mixTiming?.filter(([key])=>key==='fadeIn'||key==='fadeOut').map(([key,label,max])=>(
                      <VideoSlider key={key} fr={fr} numeric access={'audio.'+key.toLowerCase()} label={label}
                        n={sound[key]} min={0} max={Math.max(0,max)} step={0.1} unit=" s"
                        change={value=>{play(false);mix({[key]:value})}}/>
                    ))}
                  </>}
                  <button data-access="audio.mute" onClick={() => mix({ muted: !muted })}>
                    {muted
                      ? fr ? 'Réactiver le son' : 'Unmute track'
                      : fr ? 'Couper le son à l’aperçu et à l’export' : 'Mute for preview & export'}
                  </button>
                </InspectorFold>
  )

  const clipSound = m.source && (
    <InspectorFold icon={Volume2} title={fr?'Son du clip':'Clip audio'} className="pm-clip-audio"
      summary={m.clipGain ? Math.round(m.clipGain*100)+'%' : fr?'Muet':'Muted'}>
      <div className="pm-source-sound">
        <button
          type="button"
          data-access="audio.clip" aria-pressed={!!m.clipGain}
          onClick={() => patch({ clipGain: m.clipGain ? 0 : 1 })}
        >
          {m.clipGain ? <Volume2 /> : <VolumeX />}
          {m.clipGain ? (fr?'Couper le son du clip':'Mute clip sound') : (fr?'Activer le son du clip':'Include clip sound')}
        </button>
        {m.clipGain ? (
          <VideoSlider fr={fr} access="audio.volume"
            label={fr ? 'Volume du clip' : 'Clip volume'}
            min={0}
            max={100}
            n={Math.round(m.clipGain * 100)}
            change={(v) => patch({ clipGain: v / 100 })}
            unit="%"
          />
        ) : (
          <small>Include only recordings you have permission to use.</small>
        )}
        {clipFailure && <small role="alert">{clipFailure}</small>}
      </div>
    </InspectorFold>
  )
  const newImageScene = (url: string) => {
    switchBin('Project')
    query('')
    placeMedia({ ...blankPage(pg.brand), picture: url, shade: 0 }, defaults)
  }
  const browseImages = (online: boolean) => {
    if (!useEmptyScene && p.pages.length >= rights.videoScenes) return sceneLimit()
    play(false)
    if (online) x.onlineImage(newImageScene)
    else x.media(newImageScene)
  }
  useEffect(()=>{
    if(narrow==='full' && dialog==='Clip tools') show('')
  },[narrow,dialog])
  const templates=()=>{play(false);show('');x.openTool('Templates')}
  const tabs=inspectorTabs(mode,fr)
  const importMediaLabel=fr?'Importer des médias':'Import media'
  const openMediaImport=()=>{play(false);show('Import media')}
  const focusLabel=mode==='doodle'?(fr?'Dessiner':'Draw'):mode==='animate'?(fr?'Animer':'Animate'):'Motion'
  const actions: RailAction[] = [
    ...(narrow==='full'?[['Templates',LayoutTemplate,templates] as RailAction]:[]),
    ['Media', Images, () => browseImages(false), 'Media library'],
    ['Free images', Globe2, () => browseImages(true), 'Find free images'],
    [
      'Clips',
      Film,
      () => {
        play(false)
        expand(false)
        showOptions(false)
        show('Project media')
      },
      'Browse project media',
    ],
    ...(wideTools?[['Import media',Upload,openMediaImport,importMediaLabel] as RailAction]:[]),
    ['Text', Type, editHeading, undefined, 'video.text'],
    ['Audio', AudioLines, audio, undefined, 'video.audio'],
    ['Effects', Spline, () => open('Motion'), undefined, 'motion.scene'],
    ...(!wideTools?[[audioSelected?(fr?'Scinder la piste':'Split audio'):'Split', Scissors, splitSelected, undefined, audioSelected?'audio.split':'video.split'] as RailAction]:[]),
    [
      'Brand',
      SwatchBook,
      () => {
        play(false)
        x.openTool('Brand')
      },
    ],
    ...(narrow==='full' ? [] : [['More', Ellipsis, () => {
      play(false)
      show('Clip tools')
    }] as RailAction]),
  ]
  const rows = useRef<HTMLDivElement>(null)
  const [rowWidth, measure] = useState(0)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => measure(entry.contentRect.width))
    observer.observe(rows.current!)
    return () => observer.disconnect()
  }, [])
  const tick =
    [1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((v) => v * rowWidth >= duration * 58) ?? duration
  // Follow the playhead during playback while leaving paused timelines free to pan.
  useEffect(() => {
    const el = timeline.current
    if (!playing || !el) return
    const visible=el.clientWidth-(el.querySelector('.pm-names')?.clientWidth??0)
    if(rowWidth<=visible)return
    const left = (rowWidth * time) / duration
    if (left < el.scrollLeft || left > el.scrollLeft + visible - 40) el.scrollLeft = left - 24
  }, [time, playing, rowWidth, duration])
  const [dragGuide,guideDrag]=useState<DragGuide>()
  const [marks,mark]=useState<number[]>()
  // Capture the scene identity at entry. Seeking the second mark can change
  // the preview scene, but must never silently change the cut target.
  const [markScene,setMarkScene]=useState<string>()
  const range=marks?.length===2?[Math.min(...marks),Math.max(...marks)]:undefined
  const selectionKey=audioSelected?slot:'video'
  useEffect(()=>{mark(undefined);guideDrag(undefined)},[selectionKey,p.pages,sound?.file])
  function selectPoint(at:number){
    if(!marks)return
    const point=limit(Math.round(at*100)/100,0,duration)
    mark(marks.length===1?[marks[0],point]:[point])
  }
  const cutKey=audioSelected?'audio.cut':'video.cut'
  const targetIndex=p.pages.findIndex(g=>g.id===markScene)
  const targetScene=p.pages[targetIndex]
  const targetStart=cuts[targetIndex]?.start??0
  const insideSelected=!!range&&!!targetScene&&range[0]>=targetStart&&range[1]<=targetStart+targetScene.duration+1e-8
  const validSelection=audioSelected||insideSelected
  const outsideMessage=fr?'Les deux points doivent rester dans le clip sélectionné.':'Both marks must stay inside the selected clip.'

  function selectRange(){
    if(!rights.requireAccess(cutKey))return
    play(false)
    showOptions(false)
    setMarkScene(audioSelected?undefined:pg.id)
    mark([])
  }
  async function removeRange(){
    if(!range||!rights.requireAccess(cutKey))return
    play(false)
    const [a,b]=range
    if(audioSelected){
      if(await soundtrack.cutRange(a,b,fr)){mark(undefined);seek(a)}
      return
    }
    try{
      if(!rights.requireAccess('video.delete')||!rights.requireAccess('video.split'))return
      if(!insideSelected||!targetScene){notify(outsideMessage);return}
      // Reuse the existing exact source/layer cut engine on this single
      // scene. The other Page objects are retained without changes; later
      // picture clips shift earlier to close the gap, but audio/caption
      // project-time coordinates remain independent.
      const pieces=cutScenes([targetScene],a-targetStart,b-targetStart,id,fr)
      const pages=[...p.pages.slice(0,targetIndex),...pieces,...p.pages.slice(targetIndex+1)]
      if(pages.length>rights.videoScenes)return sceneLimit()
      const clock=frameClock(pages)
      const at=Math.min(a,clock.duration)
      edit({pages})
      select(Math.max(0,clock.cuts.filter(c=>c.start<=at).length-1))
      T(at)
      mark(undefined)
    }catch(error){if(error instanceof Error)notify(error.message)}
  }
  function deleteSelected(){
    if(audioSelected){
      if(!busy&&rights.requireAccess('audio.remove')){play(false);confirmRemove(slot)}
    }else if(rights.requireAccess('video.delete'))remove()
  }
  function splitSelected(){
    if(!audioSelected)return split()
    play(false)
    void soundtrack.splitAt(time,fr)
  }
  function undoAudio(){
    play(false)
    void soundtrack.undoAudio(fr)
  }
  function redoAudio(){
    play(false)
    void soundtrack.redoAudio(fr)
  }
  useEffect(()=>{
    function keys(e:KeyboardEvent){
      if (cinema) return
      const el=e.target
      if(e.defaultPrevented||dialog||x.sheetOpen||deleting||busy||importing||!(el instanceof HTMLElement)||
          el.isContentEditable||el.closest('input,select,textarea,dialog,[role=textbox]')||document.querySelector('dialog[open]'))return
      if((e.metaKey||e.ctrlKey)&&audioSelected&&['z','y'].includes(e.key.toLowerCase())){
        e.preventDefault();e.stopImmediatePropagation()
        const redo=e.shiftKey||e.key.toLowerCase()==='y'
        if(redo?soundtrack.canRedoAudio:soundtrack.canUndoAudio)redo?redoAudio():undoAudio()
        return
      }
      if(!el.closest('.pm-timeline')||e.metaKey||e.ctrlKey||e.altKey)return
      if(e.key==='Escape'&&marks)mark(undefined)
      else if(e.key==='Delete'||e.key==='Backspace'){
        if(range)void removeRange()
        else if(!marks)deleteSelected()
      }else if(e.key==='Enter'&&range&&el.closest('.pm-ruler'))void removeRange()
      else if(e.key.toLowerCase()==='i'&&rights.requireAccess(cutKey)){setMarkScene(audioSelected?undefined:pg.id);mark([time])}
      else if(e.key.toLowerCase()==='o'&&marks?.length)mark([marks[0],time])
      else return
      e.preventDefault();e.stopImmediatePropagation()
    }
    window.addEventListener('keydown',keys,true)
    return ()=>window.removeEventListener('keydown',keys,true)
  })
  const videoHandles=!audioSelected&&!marks&&!playing&&!useEmptyScene&&
    <TimelineHandles from={0} to={pg.duration} duration={pg.duration} fr={fr} stop={()=>play(false)} guide={guideDrag}
      calculate={(edge,delta,commit)=>{
        if(edge==='move')return
        const next=resizeClip(pg,edge,delta)
        if(commit&&next.duration!==pg.duration&&rights.requireAccess('video.length')&&
          (!m.source||rights.requireAccess('video.trim'))){
          edit({pages:p.pages.map(g=>g.id===pg.id?next:g)})
          T(starts[i]+Math.min(offset,next.duration))
        }
        const from=starts[i]+(edge==='start'?pg.duration-next.duration:0)
        return {from,to:from+next.duration,label:next.duration.toFixed(1)+' s'}
      }}/>
  const audioEnd=sound?sound.start+sound.buffer.duration-sound.trimEnd-sound.trimStart:0
  const audioHandles=audioSelected&&sound&&!busy&&!playing&&!marks&&
    <TimelineHandles from={sound.start} to={audioEnd} duration={duration} fr={fr} movable
      stop={()=>play(false)} guide={guideDrag}
      calculate={(edge,delta,commit)=>{
        const d=Math.round(delta*100)/100
        let from=sound.start,to=audioEnd
        if(edge==='move'){
          from=limit(from+d,0,Math.max(0,duration-.1))
          to=audioEnd+from-sound.start
          if(commit)void soundtrack.moveTo(from,fr)
        }else{
          if(edge==='start')from=limit(from+d,Math.max(0,from-sound.trimStart),Math.min(to-.05,duration-.05))
          else to=limit(to+d,from+.05,to+sound.trimEnd)
          if(commit)void soundtrack.trimRange(from,to,fr)
        }
        return {from,to,label:edge==='move'?timer(from):(to-from).toFixed(2)+' s'}
      }}/>
  const keyNow = m.keys.findIndex((k) => Math.abs(k.time - offset) < 0.05)
  function keyFrame() {
    if (keyNow < 0 && m.keys.length >= 128) return notify('Remove a keyframe before adding another.')
    patch({
      keys:
        keyNow >= 0
          ? m.keys.filter((_, j) => j !== keyNow)
          : [...m.keys, { time: offset, scale: m.scale }].sort((a, b) => a.time - b.time),
    })
  }
  const soundTools=(compact:boolean)=><>
    <Tool access="video.audio" title={fr?'Mixeur':'Mixer'} icon={AudioLines} stageArt={compact?'mixer':undefined} active={mixing}
      run={()=>{if(mixing)closeMixer();else openMixer()}}>{fr?'Mixeur':'Mixer'}</Tool>
    <Tool access="audio.voice" title={narrationLabel} icon={Mic} stageArt={compact?'voice':undefined} active={tab==='Audio' && voice}
      run={editNarration}>{compact?(fr?'Voix':'Voice'):narrationLabel}</Tool>
    <Tool access="video.captions" title={fr?'Modifier les sous-titres':'Edit captions'} icon={CaptionIcon} stageArt={compact?'caption':undefined}
      run={()=>{play(false);show('Timed captions')}}>{compact?(fr?'Sous-titres':'Captions'):(fr?'Sous-titres':'Captions')}</Tool>
  </>
  const videoTools=wideTools&&<>
    <StudioModes fr={fr} mode={mode} select={chooseMode} device={device} rail/>
    <div className="sv-aids vm-sound-tools" data-context-rail="true" role="group" aria-label={fr?'Son et sous-titres':'Sound and captions'}>
      {soundTools(true)}
    </div>
  </>
  return (
    <div
      ref={root}
      data-video-mode={mode}
      data-video-rail={wideTools||undefined}
      data-playback={cinema || undefined}
      data-layout={x.sheetOpen ? 'sheet' : 'motion'}
      className={'pe-root pm-root sv-workspace sv-visual ' + (full ? 'pm-full' : '') + (panelOpen ? ' pm-sheet-open' : '')}
    >
      {cinema && <header className="vm-playback-title">
        <Film aria-hidden size={18}/>
        <strong>{p.name}</strong>
        <button className="pe-btn outline" autoFocus onClick={exitPlayback}>
          <ArrowLeft/>{fr ? 'Retour à l’éditeur' : 'Back to editor'}
        </button>
      </header>}
      <EditorHead mediaBusy={busy||importing} workspaceTools={videoTools}
        playhead={time}
        seekNote={seek}
        pauseNotes={() => play(false)}
        x={{
          ...x,
          ...(audioSelected?{undo:undoAudio,canUndo:!busy&&soundtrack.canUndoAudio,redo:redoAudio,canRedo:!busy&&soundtrack.canRedoAudio}:{}),
          sourcesChanged: () => {play(false);setMissing('');reloaded(n=>n+1)},
          canvas: design,
          exportDesign: () => {
            play(false)
            if (busy || anyFailure) {
              notify(anyFailure || 'Please wait while the soundtrack loads.')
              return
            }
            x.exportDesign()
          },
        }}
        preview={() => {
          if (full) {
            play(false)
            expand(false)
            return
          }
          if (missing === pg.id) {
            editCut('Cut')
            open('Video','pm-clip-actions')
            return
          }
          if(!rights.requireAccess('video.focus'))return
          if (device.blocked || clipFailure || anyFailure) return notify(clipFailure || anyFailure || unavailable)
          expand('preview')
          showOptions(false)
          if (!playing) toggle()
        }}
      />
      <input
        aria-label={fr?'Relier la vidéo originale':'Relink original video'} data-access="video.relink"
        ref={linkInput}
        hidden
        type="file"
        accept="video/mp4,video/webm"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file && file.type.startsWith('video/')) void source(file, true)
        }}
      />
      <input
        aria-label={fr?'Importer un clip':'Import clip'} data-access="video.import"
        ref={fileInput}
        hidden
        type="file"
        multiple accept="video/mp4,video/webm,image/png,image/jpeg,image/webp,audio/*"
        onChange={e=>{
          void importFiles(Array.from(e.target.files??[],file=>({file})))
          e.target.value=''
        }}
      />
      <input ref={newAudioInput} type="file" hidden multiple accept="audio/*" data-access="audio.import"
        aria-label={fr?'Fichiers audio':'Add audio files'} onChange={e=>{
          void importFiles(Array.from(e.target.files??[],file=>({file})))
          e.target.value=''
        }}/>
      <input
        aria-label={fr?'Importer un fichier audio':'Import audio file'} data-access="audio.import"
        ref={audioInput}
        hidden
        type="file"
        accept="audio/*"
        onChange={(e) => {
          if (e.target.files?.[0]) void chooseAudio(e.target.files[0],slot)
          e.target.value = ''
        }}
      />

        <Rail
          fr={fr}
          searchResults={query=>{
            const words=plain(query.trim()).split(/\s+/)
            const results:RailAction[]=[]
            for(const [index,l] of stack(scenePage).entries()){
              if(l.hidden || l.locked || (l.kind==='brand' && scenePage.logo==='none'))continue
              const text=l.kind==='text'?content(scenePage,l,p.locale).trim():''
              if(l.kind==='text'&&!text&&!l.motion)continue
              const name=l.name||text.slice(0,40)||l.kind
              const terms=plain([name,l.folderName,text,l.kind].join(' '))
              if(!words.every(word=>terms.includes(word)))continue
              results.push([(fr?'Animer':'Animate')+' · '+(index+1)+' · '+name,Spline,()=>{
                chooseTarget(l.id)
                animateLayers()
                const clip=animationTimeline(scenePage,p).get(l.id)
                if(clip)seek(starts[i]+limit(clip.start/1000,0,(count-1)/fps))
              }, undefined, 'motion.enabled'])
            }
            return results
          }}
          extra={[
            ...(narrow==='full'?[]:[['Templates',LayoutTemplate,templates] as RailAction]),
            ...(wideTools?[[audioSelected?(fr?'Scinder la piste':'Split audio'):'Split',Scissors,splitSelected,undefined,audioSelected?'audio.split':'video.split'] as RailAction]:[]),
            [fr?'Montage vidéo':'Edit video',Clapperboard,()=>chooseMode('edit'),undefined,modeAccess.edit],
            [fr?'Dessin':'Doodle',Spline,()=>chooseMode('doodle'),undefined,modeAccess.doodle],
            [fr?'Animation 2D':'2D animation',Component,()=>chooseMode('animate'),undefined,modeAccess.animate],
            [fr?'Studio 3D':'3D studio',Component,()=>chooseMode('3d'),undefined,modeAccess['3d']],
            [newSceneLabel, Plus, newScene, undefined, 'video.new'],
            [lessonLabel,BookOpen,()=>startGuide('Lesson'),undefined,'video.lesson'],
            [photoLabel,Images,()=>startGuide('Photo movie'),undefined,'video.photo_story'],
            [castLabel,PersonStanding,character,undefined,'video.cast2d'],
            [animateLabel, Spline, animateLayers, undefined, 'motion.enabled'],
            [narrationLabel, Mic, editNarration, undefined, 'audio.voice'],
            [fr?'Sous-titres':'Captions', CaptionIcon, () => {
              if (!rights.requireAccess('video.captions')) return
              play(false); show('Timed captions')
            }, undefined, 'video.captions'],
            ['Import video', Upload, pickClip, undefined, 'video.import'],
            ['Upload audio', AudioLines, uploadAudio, undefined, 'audio.import'],
            ['Project uploads', FolderOpen, uploads, undefined, 'video.uploads'],
            ['Safe area', ScanLine, () => guide(!safe), undefined, 'video.safe'],
            ['Resize', ScanLine, () => { play(false); x.openTool('Resize') }, 'Change platform and size'],
          ]}
          shortcuts={<RibbonGroup label={mode==='edit'?(fr?'Séquences':'Footage'):mode==='3d'?'3D':focusLabel}>
            {mode==='edit'?<>
            {!wideTools&&<Tool title={fr?'Ajouter une vidéo':'Import footage'} icon={Upload} access="video.import" run={pickClip}>{fr?'Importer':'Import clip'}</Tool>}
            <Tool title={fr?'Parcourir les exemples':'Browse sample clips'} icon={Clapperboard} access="video.samples" run={showSamples}>{fr?'Exemples':'Samples'}</Tool>
            <Tool title={animateLabel} icon={Spline} active={tab==='Animate'} access="motion.enabled" run={animateLayers}>{fr?'Animer':'Animate'}</Tool>
            </>:mode==='3d'?<>
              <Tool title={fr?'Scène 3D':'3D stage'} icon={Component} access="video.stage" run={()=>open('Stage','pm-stage-controls')}>{fr?'Scène 3D':'3D stage'}</Tool>
              {!wideTools&&<Tool title={newSceneLabel} icon={Plus} access="video.new" run={newScene}>{newSceneLabel}</Tool>}
            </>:mode==='doodle'?<>
              {draw&&<Tool title={drawLabel} icon={Spline} access="video.draw" run={draw}>{fr?'Dessiner':'Draw'}</Tool>}
              <Tool title={fr?'Main de dessin':'Drawing hand'} icon={MousePointer2} access="video.doodle" run={()=>open('Animate','om-hand')}>{fr?'Main':'Hand'}</Tool>
            </>:<>
              {addElement&&<Tool title={addLabel} icon={Component} access="tool.graphics" run={addElement}>{addLabel}</Tool>}
              <Tool title={fr?'Images clés':'Keyframes'} icon={DiamondPlus} access="motion.scene" run={()=>open('Motion','vm-keys')}>{fr?'Images clés':'Keyframes'}</Tool>
            </>}
            {!wideTools&&soundTools(false)}
          </RibbonGroup>}
          items={actions}
          active={dialog==='Import media'?'Import media':tab === 'Motion' ? 'Effects' : tab === 'Audio' && voice ? '' : tab}
          help={() => show('Help & shortcuts')}
        />
      <div className="pe-work">
        <EditorSidePanel side="outline" inlineDock={wideBin&&!mixing} className={'pm-bin' + (dialog === 'Project media'||mixing ? ' pm-library-open' : '')}
          data-scenes-first={wideBin&&!mediaControls&&!mixing}>
          {mixing?<Mixer audio={soundtrack} time={time} duration={duration} playing={playing} fr={fr}
            toggle={()=>toggle()} close={closeMixer} add={()=>{closeMixer();audio()}}
            selected={tab==='Audio'?slot:undefined} select={editTrack}
            masterGain={p.masterGain??1} changeMaster={value=>{setTab('Video');edit({masterGain:value,videoProject:true})}}
            changeLimiter={value=>{play(false);setTab('Video');edit({masterLimiter:value||undefined,videoProject:true})}}
            clipGain={m.source?(m.clipGain??0):undefined} changeClip={value=>{setTab('Video');patch({clipGain:value})}}/>:<>
          {wideBin&&<div data-panel-heading="true" className="pe-row pm-source-heading pm-bin-nav" role="group" aria-label={fr?'Panneaux de gauche':'Left editor panels'}>
            {(['pages','layers','media'] as const).map(panel=>{
              const label=panel==='pages'?(fr?'Scènes':'Scenes'):panel==='layers'?(fr?'Calques':'Layers'):(fr?'Médias':'Media')
              return <button type="button" className="pe-btn" key={panel}
                aria-label={fr?label+' · panneau':label+' panel'}
                aria-pressed={panel==='media'?mediaControls:!mediaControls&&sections[panel].expanded}
                onClick={()=>{
                  play(false)
                  if(panel==='media')setWideMedia(true)
                  else {
                    show('')
                    switchBin('Project')
                    setWideMedia(false)
                    sections[panel].onExpand(true)
                  }
                }}>{label}</button>
            })}
          </div>}
          {mediaControls&&<>
          <div className="pe-row pm-source-heading">
            {dialog === 'Project media' && (
              <Tool title={fr?'Fermer les médias du projet':'Close project media'} icon={ChevronRight} run={() => show('')}>
                {fr?'Terminé':'Done'}
              </Tool>
            )}
            {dialog !== 'Project media' && <b>{fr?'Médias':'Media'}</b>}
            <span />
            {rights.enabled('ai') && <Tool access="ai" title={fr?'Ouvrir le générateur de médias':'Generate'} icon={Component} active={bin==='Generate'} run={()=>{
              play(false)
              setGeneration('generate')
              switchBin('Generate')
            }}/>}
            <Tool title={fr?'Voir les fichiers':'View uploads'} icon={FolderOpen} access="video.uploads" run={uploads}/>
            <Tool title={fr?'Importer':'Import'} icon={Upload} kind="black" access="video.import" run={pickClip}>
              <span>{fr?'Importer':'Import'}</span>
            </Tool>
          </div>
          <div className="pm-tabs">
            {(bin==='Generate'?['Project','Stock','Generate']:['Project', 'Stock', 'Saved', 'Samples']).map((n) => (
              <Tool
                access={n==='Samples'?'video.samples':n==='Stock'?'assets.online':undefined}
                title={mediaTabs[n] ?? n}
                active={bin === n}
                key={n}
                run={() => {
                  if (n === 'Stock' || n === 'Saved') show('')
                  if (n === 'Stock') return browseImages(true)
                  if (n === 'Saved') {
                    play(false)
                    return x.media(newImageScene, 'Saved')
                  }
                  play(false)
                  switchBin(n)
                  query('')
                }}
              >
                {mediaTabs[n] ?? n}
              </Tool>
            ))}
          </div></>}
          {bin==='Generate'?<Generate fr={fr} mode={generation} change={setGeneration} insert={generated} scope="motion" initialKind="video"/>:<>
          {bin==='Project'?<>
            <ProjectOutline a={artwork} x={x} page={scenePage} change={changeArtwork}
              search={layerSearch} query={searchLayer} done={()=>{show('');open(tab==='Animate'?'Animate':'Object')}}
              sections={sections} compactHeaders={wideBin&&!mediaControls} select={n=>{ seek(starts[n]); show('') }} move={reorderScene} commitOrder={commitSceneOrder}
              end={<button type="button" aria-label={newSceneLabel} title={newSceneLabel}
                disabled={p.pages.length>=rights.videoScenes} data-access="video.new" onClick={newScene}><Plus/></button>}/>
          </>:<>
          <label className="pe-row">
            <Search />
            <input type="search" value={search} aria-label={fr ? 'Rechercher des exemples' : 'Search samples'}
              placeholder={fr ? 'Vidéos et images' : 'Search clips and images'} onChange={e=>query(e.target.value)} />
          </label>
          <SampleClips fr={fr} samples={samples} insert={async (file) => {
            if (!useEmptyScene && p.pages.length >= rights.videoScenes) return sceneLimit()
            await source(file)
            switchBin('Project')
            query('')
            show('')
          }} />
          {!!stockMedia.length && <b>Images</b>}
          <div className="pm-assets">
            {!samples.length && !stockMedia.length && (
              <button className="pm-empty" onClick={() => query('')}>No matches · Clear search</button>
            )}
            {stockMedia.map((name) => (
                  <button
                    key={name} data-access={'photo.studio-'+name}
                    onClick={() =>
                      void fetch('/studio/' + name + '.jpg')
                        .then((r) => r.blob())
                        .then((b) => {
                          show('')
                          return source(new File([b], name + '.jpg', { type: 'image/jpeg' }))
                        })
                        .catch(() => notify('Cannot load image.'))
                    }
                  >
                    <div style={{ backgroundImage: 'url(/studio/' + name + '.jpg)' }} />
                    <span>
                      <Plus />
                      {name}
                    </span>
                  </button>
                ))}
          </div></>}
          {!wideTools&&<button data-access={activeTracks.length?'video.audio':'audio.add'} className="pm-audio" onClick={audio}>
            <AudioLines />
            <span>{activeTracks.length?(fr?'Pistes audio':'Audio tracks')+' · '+activeTracks.length:(fr?'Ajouter un son':'Add audio')}
              <small>{activeTracks.length?kinds.filter(type=>activeTracks.some(k=>audioKind(k)===type)).map(slotName).join(' · '):audioStatus}</small>
            </span>
            {activeTracks.length?<ChevronLeft/>:<Plus/>}
          </button>}
          </>}
          </>}
        </EditorSidePanel>
        <Grip side="outline" standardWidth={245} fr={fr}/>
        <div className="pm-monitor">
          {!wideTools&&<StudioModes fr={fr} mode={mode} select={chooseMode} device={device}/>}
          <div className="pe-tools">
            <FormatPicker
              p={p}
              choose={() => {
                play(false)
                x.openTool('Resize')
              }}
            />
            <span />
            {mode==='edit'?(!wideTools&&<button type="button" className="pm-import-mobile" data-access="video.import" onClick={pickClip}>
              <Upload />
              {fr?'Importer':'Import video'}
            </button>):<button type="button" className="pm-import-mobile" data-access={modeAccess[mode]} onClick={()=>chooseMode(mode)}>
              {mode==='3d'?(fr?'Scène 3D':'3D stage'):focusLabel}
            </button>}
            {wideTools&&mode!=='edit'&&<div className="vm-device-area"><VideoDevice device={device} fr={fr}/></div>}
            <Tool access="video.safe" title={fr?'Zone sûre':'Safe area'} active={safe} run={() => guide(!safe)} icon={ScanLine}>
              {fr?'Zone sûre':'Safe area'}
            </Tool>
            <Tool title={fr?'Réglages des règles':'Ruler settings'} icon={Ruler} kind="pm-ruler-settings-button"
              active={spatialGuides.rulers} run={()=>{play(false);show('Ruler settings')}}/>
            <i className="pe-sep" />
            <select
              data-access="video.monitor" aria-label={fr?'Taille de l’aperçu':'Preview size'}
              className="pm-fit"
              value={scale}
              onChange={(e) => setScale(+e.target.value)}
            >
              <option value="1">{fr?'Ajuster':'Fit'}</option>
              <option value="0.75">75%</option>
              <option value="0.5">50%</option>
            </select>
            <Tool
              access={full?undefined:'video.focus'} title={full ? (fr?'Quitter le mode focus':'Exit focus') : (fr?'Agrandir l’aperçu':'Focus preview')}
              run={() => {
                showOptions(false)
                expand(!full)
              }}
              icon={full ? Minimize : Maximize}
            />
          </div>
          {missing === pg.id && (
            <button className="pe-btn outline" data-access="video.relink" onClick={() => linkInput.current?.click()}>
              {fr?'Vidéo originale manquante · Relier la vidéo':'Original video missing · Relink video'}
            </button>
          )}
          <div className="pm-screen" ref={screen} onClick={() => panelOpen && showOptions(false)}>
            <div style={{ aspectRatio: w / h, width: previewWidth * (full ? 1 : scale) }}>
              <canvas ref={canvas} data-project={p.id} aria-label={fr?'Aperçu vidéo':'Video preview'} />
              {safe && !cinema && <div />}
            </div>
              {device.blocked&&<section className="pm-start-scene" role="status">{unavailable}</section>}
              {!device.blocked && useEmptyScene && !playing && !full && !panelOpen && !track?.cues.length &&
                <section className="pm-start-scene lm-start" onClick={event=>event.stopPropagation()}>
                  <b>{fr ? 'Créer une scène' : 'Start a scene'}</b>
                  {mode==='3d'?<>
                    <button type="button" data-access="video.stage" onClick={()=>addStage({...studioStarters.presenter})}><Component/>{fr?'Ajouter une présentatrice':'Add a presenter'}</button>
                    <button type="button" data-access="video.stage" onClick={()=>open('Stage')}><Plus/>{fr?'Choisir une scène':'Choose a scene'}</button>
                  </>:<>
                  {mode==='edit'&&<>{lessonAction}{photoAction}</>}
                  {mode==='animate'&&<>{lessonAction}{castAction}</>}
                  {mode==='animate' ? addElement&&<button type="button" data-access="tool.graphics" onClick={addElement}><Component/>{addLabel}</button>
                    :draw&&<button type="button" data-access="video.draw" onClick={draw}><Spline/>{drawLabel}</button>}
                  <button type="button" data-access="video.text" onClick={editHeading}><Type/>{fr?'Écrire un titre':'Write a title'}</button>
                  {mode==='edit'&&<button type="button" data-access="video.import" onClick={pickClip}><Upload/>{fr?'Importer une photo ou vidéo':'Import photo or video'}</button>}
                  <button type="button" onClick={design}><Component/>{fr?'Outils de création':'Open design tools'}</button></>}
                </section>}
          </div>
          {spatialGuides.rulers&&!cinema&&<BoardRulers w={w} h={h} screenWidth={previewWidth*(full?1:scale)}
            unit={spatialGuides.rulerUnit} major={spatialGuides.rulerMajor} ppi={spatialGuides.rulerPpi}
            fr={fr} viewportSelector=".pm-screen" paperSelector="canvas[data-project]"
            onSettings={()=>{play(false);show('Ruler settings')}}/>}
        </div>

        <Grip side="inspector" standardWidth={282} fr={fr}/>
        <EditorSidePanel side="inspector" className="pm-options" ref={options} key={tab} role="region" aria-label={fr?'Propriétés vidéo':'Video inspector'}>
          {mixing&&audioSelected?<><div data-panel-heading="true" className="sv-property-caption"><AudioIcon slot={slot}/>{slotName(slot)}</div>
            <div className="pe-row vm-mixer-inspect-close"><span/><button type="button" className="pm-options-close" onClick={()=>showOptions(false)}>{fr?'Terminé':'Done'}</button></div></>:<>
          <div data-panel-heading="true" className="sv-property-caption"><Film/>{m.source&&tab==='Video'?(fr?'Clip vidéo':'Video clip'):(fr?'Inspecteur vidéo':'Video inspector')}<span>{w} × {h} px</span></div>
          <div className="pe-row pm-context-row">
            {pic(pg) && <img src={pic(pg)} alt="" />}
            <div className="pm-context-line">
              <b title={title(pg) || describe(pg, i, fr)}>{title(pg) || describe(pg, i, fr)}</b>
              <small>
                {illustrated?'2D':m.model||m.stage?'3D':m.source ? (fr?'Vidéo':'Footage') : (fr?'Page animée':'Motion graphic')} · {pg.duration.toFixed(1)} s
              </small>
            </div>
            <span />
            <button type="button" className="pm-options-close" onClick={() => showOptions(false)}>
              {fr?'Terminé':'Done'}
            </button>
            {artwork.item && <Tool title={fr?'Inspecter le calque':'Inspect layer'} icon={MousePointer2}
              active={tab==='Object'} run={()=>open('Object')}/>}
          </div>
          </>}
          <div data-panel-heading="true" className="pm-tabs">
            {tabs.map(({key, title, label}) => (
              <Tool access={tabAccess(key)} title={title} key={key} kind={'pm-inspector-tab pm-tab-'+key.toLowerCase()} active={tab === key || ((tab==='Animate'||(mode==='animate'&&tab==='Cast')) && key==='Motion')} run={() => open(key==='Motion'&&mode!=='edit'?'Animate':key)}>
                {label}
              </Tool>
            ))}
          </div>
          {(wheel||m.lesson||illustrated||(!useEmptyScene&&(tab==='Video'||tab==='Animate')))&&
            <div className="lm-actions">
              {wheel?<button type="button" data-access="video.lesson" onClick={wheelSettings}>
                <CircleDot/>{fr?'Modifier la roue':'Edit maths wheel'}
              </button>:m.lesson?<button data-access={'video.lesson.'+m.lesson.topic} onClick={()=>startGuide('Edit lesson')}><BookOpen/>{editLessonLabel}</button>:lessonAction}
              {illustrated||mode==='animate'?<button type="button" data-access="video.cast2d" onClick={character}>{castLabel}</button>:photoAction}
            </div>}
          {(tab==='Motion'||tab==='Animate'||(mode==='animate'&&tab==='Cast'&&illustrated)) && <div className="pm-segments pm-motion-mode">
            {mode==='animate'&&illustrated&&rights.enabled('video.cast2d')&&<Tool access="video.cast2d" title={fr?'Réglages du personnage':'Character settings'} kind="pm-inspector-segment pm-tab-character" active={tab==='Cast'}
              run={()=>open('Cast','pm-stage-controls')}>{fr?'Personnage':'Character'}</Tool>}
            <Tool access="motion.scene" title={fr?'Animation de scène':'Scene motion'} kind="pm-inspector-segment pm-tab-motion" active={tab==='Motion'}
              run={()=>open('Motion')}>{fr?'Scène':'Scene'}</Tool>
            <Tool access="motion.enabled" title={fr?'Animation de calque':'Layer animation'} kind="pm-inspector-segment pm-tab-video" active={tab==='Animate'}
              run={()=>open('Animate')}>{fr?'Calques':'Layers'}</Tool>
          </div>}
          {tab==='Stage'||(tab==='Cast'&&illustrated)? <div className="pe-section pm-folds vm-stage">
            {tab==='Stage'&&rights.enabled('video.stage')&&<ModelControls time={offset} duration={pg.duration} key={pg.id + ':' + revision} workspace={packWorkspace} fr={fr} project={p.id} model={m.model}
              change={model=>{if(latest.current===p&&rights.requireAccess('video.stage')){play(false);patch({model})}}}/>}
            {p.narrationScript&&<details><summary>{fr?'Texte de narration · sans audio':'Narration script · no audio'}</summary>
          {(['en','fr'] as const).map(lang=>p.narrationScript?.[lang]?.map((line,n)=>
            <label key={lang+n}>{lang.toUpperCase()} · {n+1}
              <textarea value={line} onChange={e=>{
                const lines=[...p.narrationScript![lang]!]
                if(new TextEncoder().encode(e.target.value).length>10000)return
                lines[n]=e.target.value
                edit({narrationScript:{...p.narrationScript,[lang]:lines}})
              }}/>
            </label>))}
        </details>}
        <PackActions workspace={packWorkspace} fr={fr} stage={addStage} transition={dissolve=>patch({dissolve})}/>
            {m.stage?<InspectorFold icon={Component} className="pm-stage-controls" title={illustrated?castLabel:fr?'Scène 3D':'3D stage'}
                summary={illustrated?'':m.stage.setting}>
              {rights.enabled(stageKey)&&m.stage.setting!=='coast'&&
                <button type="button" className="ch-library pe-btn outline" data-access="video.characters" onClick={openCharacters}>
                  {charactersLabel}
                </button>}
              {rights.enabled(stageKey)&&<StageControls fr={fr} stage={m.stage} duration={pg.duration}
                audio={{tracks,start:starts[i],projectDuration:duration,notify,playing,audition:soundtrack.auditionSpeech,
                  allow:()=>rights.requireAccess('video.audio')&&rights.requireAccess('audio.voice')&&rights.requireAccess(stageKey)}}
                change={stage=>{if(rights.requireAccess(stageKey)){play(false);patch({stage})}}}/>}
              {removeStage}
            </InspectorFold>:device.blocked?<p className="vm-notice">{unavailable}</p>:
              <StageStart fr={fr} blank={useEmptyScene} insert={addStage}/>}
          </div> : tab==='Animate' ? <ObjectTimeline workspaceKey={packWorkspace} key={pg.id} page={scenePage} project={p} selected={windowID}
            mode={mode==='doodle'||mode==='animate'?mode:undefined} addElement={addElement}
            draw={mode==='animate'?undefined:draw} folderId={artwork.group?.layer.folderId}
            choose={chooseTarget} change={changeArtwork} time={offset*1000}
            editHeading={editHeading} design={design} playing={playing}
            preview={ms=>toggle(starts[i]+limit(ms/1000,0,(count-1)/fps))}
            seek={ms=>seek(starts[i]+limit(ms/1000,0,(count-1)/fps))} />
          : tab==='Object' ? <>
            {artwork.item && !artwork.group && !artwork.item.l.locked && !artwork.item.l.hidden &&
              <>
              <button className="pe-btn" data-access="motion.enabled" onClick={()=>open('Animate')}>
                <Spline/>{fr?'Animer le calque':'Animate layer'}
              </button>
              <button data-access="action.video.set_visibility_window" className="pe-btn" onClick={()=>{editCut('Layers');open('Video','pm-visibility')}}>
                <Film/>{fr?'Régler la visibilité':'Set visibility window'}
              </button></>}
            <Inspector a={artwork} x={x} change={changeArtwork} hide={()=>open('Video')} />
          </> : tab === 'Text' ? (
            <div className="pe-section pm-text pm-folds">
              <InspectorFold icon={CaptionIcon} title={fr?'Langue et sous-titres':'Language & captions'}
                summary={fr?'Français':'English'}>
                <div className="cc-language">
                  <select data-access="video.language" aria-label={fr ? 'Langue de la vidéo' : 'Video language'} value={p.locale} onChange={e=>edit({locale:e.target.value as 'en'|'fr'})}>
                    <option value="en">English</option>
                    <option value="fr">Français</option>
                  </select>
                  <button data-access="video.captions" aria-label={fr ? 'Sous-titres synchronisés' : 'Timed captions'}  className="cc-entry" onClick={() => {play(false);show('Timed captions')}}>
                    <strong>CC</strong> {fr ? 'Sous-titres synchronisés' : 'Timed captions'} <span>{track?.cues.length || ''}</span>
                  </button>
                </div>
              </InspectorFold>
              <MotionText key={pg.id+p.locale} selected={windowID} select={chooseTarget} text={sceneText}
                insert={next=>artwork.insertLayers([next],fr?'Titre':'Title')} master={pg} format={p.format} page={scenePage} locale={p.locale}
                apply={(next,group) => updateScene(sharedPatch(pg,p.format,flowPatch(scenePage,next,p.format,p.locale)),group)} />
            </div>
          ) : tab === 'Motion' ? (
            <div className="pe-section pm-folds">
              <InspectorFold icon={Spline} title={fr?'Animation de marque':'Brand motion'}
                summary={fr ? {Still:'Fixe','Title fade':'Fondu','Line reveal':'Par ligne',Slide:'Glissement','Focus shift':'Mise au point',None:'Aucun',Fade:'Fondu',Rise:'Montée',Zoom:'Zoom'}[m.effect] : m.effect}>
                <BrandPresets
                  fr={p.locale === 'fr'}
                  timing={m}
                  title={
                    stack(pg).some((l) => l.field === 'title' && !l.hidden && l.opacity !== 0) &&
                    !!pageForSize(pg, p.format)[p.locale].title.trim()
                  }
                  change={(effect) => patch({ effect })}
                />
                <Tool
                  title={p.locale === 'fr' ? 'Réinitialiser l’animation' : 'Reset animation'}
                  icon={RotateCcw}
                  run={() =>
                    patch({
                      effect: defaults.effect,
                      phase: defaults.phase,
                      seconds: defaults.seconds,
                      ease: defaults.ease,
                      scale: defaults.scale,
                      keys: [],
                    })
                  }
                >{fr?'Réinitialiser l’animation':'Reset animation'}</Tool>
              </InspectorFold>
              {m.effect !== 'Still' && <>
                <InspectorFold icon={Timer} title={fr?'Durée de l’effet':'Effect timing'} summary={m.seconds+' s'}>
                  <div className="pm-segments">
                    {(['In', 'Out', 'Loop'] as const).map((n, i) => {
                      const label = p.locale === 'fr' ? ['Entrée', 'Sortie', 'Boucle'][i] : n
                      return (
                        <Tool
                          access={optionKey('motion.phase',n)} title={label}
                          key={n}
                          active={m.phase === n}
                          run={() => patch({ phase: n })}
                        >
                          {label}
                        </Tool>
                      )
                    })}
                  </div>
                  <VideoSlider fr={fr} access="motion.seconds"
                    label={p.locale === 'fr' ? 'Durée' : 'Duration'}
                    min={0.1}
                    max={Math.min(3, pg.duration)}
                    step={0.1}
                    n={m.seconds}
                    change={(seconds) => patch({ seconds })}
                    unit=" s"
                  />
                  {!isPreset(m.effect) && (
                    <VideoSlider fr={fr} access="motion.scale"
                      label={p.locale === 'fr' ? 'Échelle' : 'Scale'}
                      min={100}
                      max={130}
                      n={m.scale}
                      change={(scale) =>
                        patch({
                          scale,
                          ...(keyNow >= 0
                            ? { keys: m.keys.map((k, j) => (j === keyNow ? { ...k, scale } : k)) }
                            : {}),
                        })
                      }
                      unit="%"
                    />
                  )}
                </InspectorFold>
                <InspectorFold icon={Gauge} title={fr?'Courbe de progression':'Easing curve'}
                  summary={fr ? {Linear:'Linéaire','Ease in':'Accélération','Ease out':'Décélération','Ease in-out':'Accélération et freinage'}[m.ease] : m.ease}>
                  <div className="pe-row">
                    <svg viewBox="0 0 110 66" className="pm-curve">
                      <path d="M6 58 104 8M6 32H104M55 8V58" stroke="#505256" strokeDasharray="3 3" />
                      <path
                        d={
                          'M6 58' +
                          {
                            Linear: 'L104 8',
                            'Ease in': 'Q90 58 104 8',
                            'Ease out': 'Q20 8 104 8',
                            'Ease in-out': 'C47 58 63 8 104 8',
                          }[m.ease]
                        }
                        stroke="#166956"
                        fill="none"
                      />
                      <circle cx="6" cy="58" r="3" fill="#166956" />
                      <circle cx="104" cy="8" r="3" fill="#166956" />
                    </svg>
                    <select
                      aria-label={p.locale === 'fr' ? 'Progression' : 'Easing'}
                      value={m.ease}
                      onChange={(e) => patch({ ease: e.target.value as Motion['ease'] })}
                    >
                      {['Linear', 'Ease in', 'Ease out', 'Ease in-out'].map((k, i) => (
                        <option data-access={optionKey('motion.curve',k)} key={k} value={k}>
                          {p.locale === 'fr'
                            ? ['Linéaire', 'Accélération', 'Décélération', 'Accélération et freinage'][i]
                            : k}
                        </option>
                      ))}
                    </select>
                  </div>
                </InspectorFold>
              </>}
              {!isPreset(m.effect) && (
                <InspectorFold className="vm-keys" icon={DiamondPlus} title={fr?'Images clés':'Keyframes'} summary={m.keys.length}>
                  <div className="pe-row">
                    <Tool
                      title={fr ? 'Image clé précédente' : 'Previous keyframe'}
                      run={() =>
                        seek(starts[i] + (m.keys.filter((k) => k.time < offset - 0.05).at(-1)?.time || 0))
                      }
                      icon={ChevronLeft}
                    />
                    <Tool
                      access="motion.keyframe" title={keyNow >= 0 ? (fr?'Supprimer l’image clé':'Remove keyframe') : (fr?'Ajouter une image clé':'Add keyframe')}
                      active={keyNow >= 0}
                      run={keyFrame}
                      icon={DiamondPlus}
                    />
                    <Tool
                      title={fr ? 'Image clé suivante' : 'Next keyframe'}
                      run={() =>
                        seek(starts[i] + (m.keys.find((k) => k.time > offset + 0.05)?.time ?? pg.duration))
                      }
                      icon={ChevronRight}
                    />
                  </div>
                </InspectorFold>
              )}
            </div>
          ) : tab === 'Colour' ? (
            <div className="pe-section pm-folds">
              <InspectorFold icon={SwatchBook} className="pm-adjust-colour" title={fr?'Réglages des couleurs':'Colour adjustments'}>
                {(['brightness', 'contrast', 'saturation'] as const).map((k) => (
                  <VideoSlider fr={fr} access={"video."+k}
                    key={k}
                    label={fr ? { brightness:'Luminosité', contrast:'Contraste', saturation:'Saturation' }[k] : k[0].toUpperCase() + k.slice(1)}
                    min={0}
                    max={200}
                    n={m[k]}
                    change={(v) => patch({ [k]: v })}
                    unit="%"
                  />
                ))}
                <button onClick={() => patch({ brightness: 100, contrast: 100, saturation: 100 })}>
                  {fr ? 'Réinitialiser les couleurs' : 'Reset colours'}
                </button>
              </InspectorFold>
            </div>
          ) : tab === 'Audio' ? (
            <div className="pe-section pm-cuts pm-mixer pm-folds">
              <ProjectTracks {...trackControls} remove={key=>{play(false);confirmRemove(key)}}/>
              {sound&&<AudioCutTools timelineCommands={wideTools} editor={soundtrack} time={time} duration={duration} stop={()=>play(false)} fr={fr}/>}
              {!sound&&!failure&&!busy&&<div className="pm-audio-types" role="group" aria-label={fr?'Type de son':'Audio type'}>
                {kinds.map(key=><button key={key} type="button" data-access={'audio.'+key} aria-pressed={kind===key} data-kind={key}
                  disabled={!availableSlot(key)} onClick={()=>addTrack(key)}>
                  <AudioIcon slot={key}/>{slotName(key)}
                </button>)}
              </div>}
              {sound && <div className="pm-track-name">
                <b>{slotName(slot)} · {timer(sound.buffer.duration)}</b>
                <small role="status">{audioStatus}</small>
              </div>}
              {failure && <small role="alert">{failure}</small>}
              {mixing&&trackMix}
              <InspectorFold className="pm-audio-source" icon={voice?Mic:kind==='effects'?AudioLines:Music2}
                title={fr?'Source audio':'Audio source'} summary={sound? sound.file.name:slotName(slot)}
                onToggle={e=>{
                  if(!e.currentTarget.open)e.currentTarget.querySelectorAll('audio').forEach(player=>player.pause())
                }}>
                {!sound&&time>0&&time<duration&&<label className="pm-at-cursor">
                  <input type="checkbox" data-access="audio.start" checked={atCursor} onChange={e=>fromCursor(e.target.checked)}/>
                  {fr?'Démarrer au curseur':'Start at playhead'} · {timer(time)}
                </label>}
                {voice&&<button type="button" data-access="audio.voice" disabled={busy||!!failure}
                  onClick={()=>{if(audioAllowed(slot,!!sound)){play(false);show('Voice studio')}}}>
                  <Mic/>{fr?'Studio vocal':'Voice studio'}</button>}
                <AudioLibrary key={slot} slot={slot} busy={busy} sound={sound} choose={chooseAudio}
                  pick={()=>audioInput.current?.click()} stop={()=>play(false)} playing={playing} fr={fr}/>
                {voice&&!sound&&!failure&&!!track?.cues.length&&<>
                  <input hidden type="file" multiple accept="audio/*" data-cue-recordings="" ref={cueInput}
                    onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value='';void importCues(files)}}/>
                  <button type="button" data-access="audio.import" disabled={busy||importing}
                    onClick={()=>{if(canRecordCues())cueInput.current?.click()}}>
                    {fr?'Caler les prises sur les sous-titres':'Match recordings to captions'}
                  </button>
                  <small>{fr?`Choisissez ${track.cues.length} fichiers numérotés. Chaque prise doit tenir dans son sous-titre.`:
                    `Choose ${track.cues.length} numbered files. Each take must fit its caption. Timing starts at the beginning of the film.`}</small>
                </>}
                {sound && (builtinId(sound.file)?<small>{fr?'Enregistrement inclus dans Verso':'Recording included with Verso'}</small>:
                  <label className="pm-permission">
                    <input
                      type="checkbox"
                      checked={sound.approved}
                      onChange={(e) => mix({ approved: e.target.checked })}
                    />
                    {fr
                      ? 'Je possède cet enregistrement ou je suis autorisé à l’utiliser.'
                      : 'I own this recording or have permission to use it.'}
                  </label>)}
              </InspectorFold>
              {sound && <>
              {!mixing&&trackMix}
              {sound&&<InspectorFold className="pm-audio-processing" icon={AudioLines} title={fr?'Traitement audio':'Audio processing'}>
                <label className="pm-permission" title={fr?'Inverse la polarité du signal dans le mixage sans modifier le fichier.':'Reverses the waveform polarity in the mix without modifying the file.'}>
                  <input type="checkbox" data-access="audio.gain" aria-label={fr?'Inverser la polarité de la piste':'Invert track polarity'} checked={!!sound.polarityInverted}
                    disabled={busy||!!failure||!rights.can('projects.write')} onChange={e=>{play(false);void soundtrack.setPolarity(e.target.checked,fr)}}/>
                  {fr?'Inverser la polarité de la piste':'Invert track polarity'}
                </label>
                <small>{fr?'Effet du mixage, réversible ; deux signaux identiques de polarités opposées peuvent s’annuler.':'Reversible mix effect; identical signals with opposite polarity can cancel.'}</small>
                <label className="pm-permission" title={fr?'Atténue les pistes Musique pendant les passages audibles des voix off. Détection RMS échantillonnée, pas de reconnaissance vocale.':'Attenuates Music tracks during audible voiceover passages. Sampled RMS detector, not speech recognition.'}>
                  <input type="checkbox" data-access="audio.gain" aria-label={fr?'Baisser la musique pendant la voix off':'Lower music during voiceover'} checked={(p.musicDuckDb??0)>0}
                    disabled={busy||!rights.can('projects.write')} onChange={e=>{if(rights.requireAccess('audio.gain')){play(false);edit({musicDuckDb:e.target.checked?12:0,videoProject:true})}}}/>
                  {fr?'Baisser la musique pendant la voix off':'Lower music during voiceover'}
                </label>
                {(p.musicDuckDb??0)>0&&<VideoSlider fr={fr} access="audio.gain" label={fr?'Atténuation musique':'Music reduction'} n={p.musicDuckDb??12} min={1} max={24}
                  step={1} unit=" dB" numeric change={value=>{play(false);edit({musicDuckDb:value,videoProject:true})}}/>}
                <small>{fr?'Mixage réversible · attaque 60 ms, relâchement 240 ms.':'Reversible mix · 60 ms attack, 240 ms release.'}</small>
                <small>{fr?'Les traitements ci-dessous créent une nouvelle version audio et conservent l’original dans Mes sons.':'Treatments below create a new audio version and retain the original in My audio.'}</small>
                <button type="button" data-access="audio.replace" title={fr?'Cible RMS −20 dBFS, crête −1 dBFS, amplification limitée à +12 dB':'RMS target −20 dBFS; peak ceiling −1 dBFS; maximum +12 dB boost'}
                  disabled={busy} onClick={()=>{play(false);void soundtrack.processTrack('normalize-rms',fr)}}>{fr?'Normaliser RMS':'Normalize recording'}</button>
                <button type="button" data-access="audio.replace" title={fr?'Atténue le grondement grave, pas le bruit général':'Reduces low-frequency rumble, not general background noise'}
                  disabled={busy} onClick={()=>{play(false);void soundtrack.processTrack('high-pass-80',fr)}}>{fr?'Coupe-bas · 80 Hz':'Low cut · 80 Hz'}</button>
                <button type="button" data-access="audio.replace"
                  title={fr?'Égalisation fixe en cloche : 3 kHz, −3 dB, Q 0,9. Crée un fichier dérivé ; aucune réduction de bruit automatique.':'Fixed bell EQ: 3 kHz, −3 dB, Q 0.9. Creates a derived file; no automatic noise reduction.'}
                  disabled={busy} onClick={()=>{play(false);void soundtrack.processTrack('eq-presence-cut',fr)}}>{fr?'Égalisation · 3 kHz −3 dB':'EQ · 3 kHz −3 dB'}</button>

                <button type="button" data-access="audio.replace"
                  title={fr?'Compresseur stéréo lié : seuil −18 dBFS, ratio 3:1, attaque 10 ms, relâchement 150 ms. Sans gain de compensation ; crée un fichier dérivé.':'Stereo-linked compressor: −18 dBFS threshold, 3:1 ratio, 10 ms attack, 150 ms release. No makeup gain; creates a derived file.'}
                  disabled={busy} onClick={()=>{play(false);void soundtrack.processTrack('compress-recording',fr)}}>{fr?'Compression · 3:1':'Compress recording · 3:1'}</button>
                <button type="button" data-access="audio.replace"
                  title={fr?'Expansion stéréo liée : sous −36 dBFS, ratio 2:1, réduction maximale 18 dB, ouverture 5 ms, fermeture 150 ms. Atténue les passages faibles ; ne supprime pas le bruit pendant la parole.':'Stereo-linked downward expander: below −36 dBFS, ratio 2:1, maximum reduction 18 dB, opening 5 ms, closing 150 ms. Attenuates quiet passages; does not remove noise during speech.'}
                  disabled={busy} onClick={()=>{play(false);void soundtrack.processTrack('expand-quiet',fr)}}>{fr?'Atténuer les bruits faibles · 2:1':'Reduce quiet noise · 2:1'}</button>
                <button type="button" data-access="audio.replace"
                  title={fr?'Marquez 0,25 à 5 s de bruit seul. Réduction spectrale de 18 dB maximum ; crée un fichier dérivé.':'Mark 0.25–5 s of noise only. Spectral reduction up to 18 dB; creates an undoable derived file.'}
                  disabled={busy} onClick={()=>{if(range&&validNoiseRange(sound,range)){play(false);void soundtrack.processTrack('reduce-profile-noise',fr,range)}else selectRange()}}>{range&&validNoiseRange(sound,range)?(fr?'Réduire le bruit échantillonné':'Reduce sampled noise'):(fr?'Marquer le bruit seul':'Mark noise-only range')}</button>
                {soundtrack.processing&&<><small role="status">{fr?'Traitement de l’enregistrement…':'Processing recording…'}</small>
                  <button type="button" onClick={soundtrack.cancelProcessing}>{fr?'Annuler le traitement':'Cancel processing'}</button></>}
              </InspectorFold>}
              <Equalizer key={slot+':'+sound.file.name} fr={fr} busy={busy||!!failure}
                apply={bands=>{play(false);void soundtrack.processTrack('parametric-eq',fr,undefined,bands)}}/>
                <InspectorFold icon={Timer} className="pm-track-timing" title={fr?'Durée de la piste':'Track timing'}
                  summary={loss?audioStatus:timer(sound.buffer.duration-sound.trimStart-sound.trimEnd)}>
                  {loss&&<div className="pm-cut-note" role="status">
                    <b>{Math.max(0,sound.buffer.duration-sound.trimStart-sound.trimEnd-loss.loss).toFixed(2)}
                      {fr?' s audibles':' s audible'}</b>
                    {extendTrack}
                    {sound.start<duration&&<button data-access="audio.trimend" type="button" onClick={()=>{
                      play(false);mix({trimEnd:sound.buffer.duration-sound.trimStart-(duration-sound.start)})
                    }}>{fr?'Raccourcir à la durée de la vidéo':voice?'Trim voice to video':kind==='effects'?'Trim effect to video':'Trim music to video'}</button>}
                  </div>}
                  {mixTiming?.filter(([key])=>!mixing||(key!=='fadeIn'&&key!=='fadeOut')).map(([key, label, max]) => (
                    <VideoSlider fr={fr} access={"audio."+key.toLowerCase()} key={key} label={label} n={sound[key]} min={0} max={Math.max(0, max)}
                      step={0.1} unit=" s" change={(value) => {
                        play(false)
                        mix({ [key]: value })
                      }}
                    />
                  ))}
                </InspectorFold>
              </>}
              {clipSound}
            </div>
          ) : (
            <div className="pe-section pm-cuts pm-folds">
              <div className="pm-step">
                <Tool access="video.step" title={fr ? 'Image précédente' : 'Previous frame'} icon={ChevronLeft} disabled={time <= 0} run={() => step(-1)} />
                <code>
                  {timer(offset)} · {Math.min(count, Math.floor(offset * fps + 1e-8) + 1)}f
                </code>
                <Tool
                  access="video.step" title={fr ? 'Image suivante' : 'Next frame'}
                  icon={ChevronRight}
                  disabled={time >= duration}
                  run={() => step(1)}
                />
              </div>
              {(m.source || timedLayers.length > 0) && (
                <div className="pm-segments">
                  {m.source&&<Tool kind="pm-trim-action" title={fr?'Ouvrir le rognage du clip':'Open clip trimmer'}
                    access="video.trim" run={trimClip} icon={Scissors}>{fr?'Rogner':'Trim'}</Tool>}
                  {(m.source ? ['Crop', 'Cut', 'Layers'] : ['Cut', 'Layers']).map((part) => (
                    <Tool
                      key={part}
                      access={part==='Crop'?'video.crop':undefined}
                      title={fr ? (part==='Layers'?'Calques vidéo':part==='Cut'?'Couper la vidéo':'Recadrer la vidéo') : part === 'Layers' ? 'Video layers' : part + ' video'}
                      active={cutTool === part}
                      run={() => {
                        editCut(part)
                        if(part==='Crop')open('Video','pm-frame-clip')
                      }}
                    >
                      {fr ? (part==='Layers'?'Calques':part==='Cut'?'Couper':'Recadrer') : part}
                    </Tool>
                  ))}
                </div>
              )}
              {m.source && cutTool === 'Crop' ? (
                <InspectorFold icon={Crop} className="pm-frame-clip" title={fr?'Cadrage':'Framing'} summary={Math.round(crop.zoom*100)+'%'}>
                  <VideoSlider fr={fr} access="video.zoom"
                    label="Zoom"
                    min={100}
                    max={300}
                    n={Math.round(crop.zoom * 100)}
                    unit="%"
                    change={(v) => patch({ crop: { ...crop, zoom: v / 100 } })}
                  />
                  {(['x', 'y'] as const).map((axis) => (
                    <VideoSlider fr={fr} access={"video."+axis}
                      key={axis}
                      label={axis === 'x' ? 'Horizontal' : 'Vertical'}
                      min={0}
                      max={100}
                      n={Math.round(crop[axis] * 100)}
                      unit="%"
                      change={(v) => patch({ crop: { ...crop, [axis]: v / 100 } })}
                    />
                  ))}
                  <VideoSlider fr={fr} access="video.crop"
                    label="Rotation"
                    min={-180} max={180} n={Math.round(crop.rotation??0)} unit="°"
                    change={rotation=>patch({crop:{...crop,rotation}})}
                  />
                  <label className="pm-choice" data-access="video.crop">
                    {fr?'Ajustement':'Fit'}
                    <select aria-label={fr?'Ajustement du clip':'Clip fit'} value={crop.fit??'fill'} onChange={e=>{
                      if(rights.requireAccess('video.crop'))patch({crop:{...crop,fit:e.target.value as 'fill'|'contain'}})
                    }}>
                      <option value="fill">{fr?'Remplir':'Fill'}</option>
                      <option value="contain">{fr?'Ajuster':'Fit entire clip'}</option>
                    </select>
                  </label>
                  {!!crop.rotation&&crop.fit!=='contain'&&<small>{fr?'Le recadrage suit les axes de la vidéo tournée.':'Crop alignment follows the rotated footage axes.'}</small>}
                  <div className="pm-action-pair">
                    <button data-access="video.crop" onClick={() => patch({ crop: undefined })}>{fr?'Réinitialiser le cadrage':'Reset crop'}</button>
                    <button data-access="video.cover" onClick={captureCover}>{fr?'Définir la couverture':'Set cover'}</button>
                  </div>
                </InspectorFold>
              ) : (m.source || layer) && cutTool === 'Layers' ? (
                <>
                  <label className="pm-choice">
                    {p.locale === 'fr' ? 'Visibilité des calques' : 'Artwork visibility'}
                    <select value={layer?.id ?? ''} onChange={(e) => chooseTarget(e.target.value)}>
                      {m.source && <option value="">{p.locale === 'fr' ? 'Tous les calques' : 'All layers'}</option>}
                      {timedLayers.map((l, n) => (
                        <option value={l.id} key={l.id}>
                          {n + 1} · {l.name || (l.kind === 'text' && content(pageForSize(pg,p.format), l, p.locale).slice(0, 32)) || l.kind}
                        </option>
                      ))}
                    </select>
                  </label>
                  {layer && <button className="pe-btn" data-access="motion.enabled" onClick={()=>{chooseTarget(layer.id);open('Animate')}}>
                    <Spline/>{fr?'Animer le calque':'Animate layer'}
                  </button>}
                  <InspectorFold icon={Clock3} className="pm-visibility"
                    title={fr?'Plage de visibilité':'Visibility window'}
                    summary={overlay.start.toFixed(1)+' – '+overlay.end.toFixed(1)+' s'}>
                    <VideoSlider fr={fr} access="motion.visible"
                      label={p.locale === 'fr' ? 'Début' : 'Show at'}
                      min={0}
                      max={overlay.end}
                      step={0.1}
                      n={Number(overlay.start.toFixed(2))}
                      unit=" s"
                      change={(start) => {
                        visibility({ ...overlay, start })
                        T(starts[i] + start)
                      }}
                    />
                    <VideoSlider fr={fr} access="motion.until"
                      label={p.locale === 'fr' ? 'Fin' : 'Hide at'}
                      min={overlay.start}
                      max={pg.duration}
                      step={0.1}
                      n={Number(overlay.end.toFixed(2))}
                      unit=" s"
                      change={(end) => {
                        visibility({ ...overlay, end })
                        T(starts[i] + end)
                      }}
                    />
                    <small>
                      {overlay.start === overlay.end
                        ? p.locale === 'fr'
                          ? 'Sélection masquée pendant toute la scène.'
                          : 'Selection hidden for this scene.'
                        : layer
                          ? p.locale === 'fr'
                            ? 'La durée du calque s’adapte à celle de la scène.'
                            : 'Layer timing scales with the scene.'
                          : p.locale === 'fr'
                            ? 'Cette plage limite la visibilité de tous les calques.'
                            : 'This range limits visibility for all layers on the clip.'}
                    </small>
                    {layer && m.overlay && (
                      <small>
                        {p.locale === 'fr' ? 'Tous les calques' : 'All layers'} · {timer(m.overlay.start)} – {timer(m.overlay.end)}
                      </small>
                    )}
                    <button onClick={() => visibility()}>
                      {layer
                        ? p.locale === 'fr' ? 'Réinitialiser la durée du calque' : 'Reset layer timing'
                        : p.locale === 'fr' ? 'Afficher sur tout le clip' : 'Show for whole clip'}
                    </button>
                  </InspectorFold>
                  <Tool access="video.text" title={fr ? 'Modifier le texte' : 'Edit text'} icon={Type} run={editHeading}>
                    {fr ? 'Modifier le texte' : 'Edit text'}
                  </Tool>
                </>
              ) : (
                <>
                  {wheel&&wheelControls}
                  <InspectorFold icon={Timer} className="pm-timing-clip" title={fr?'Durée du clip':'Clip timing'}
                    summary={pg.duration.toFixed(1)+' s'}>
                    {m.source && (
                      <>
                        <small>
                          Source {timer(m.start)} – {timer(m.start + pg.duration * m.speed)} {fr?'sur':'of'}{' '}
                          {timer(m.source.seconds)}
                        </small>
                        {slipLimit(m,pg.duration)>1e-6&&<Tool title={fr?'Décaler la source':'Slip source'} access="video.trim" icon={ArrowLeftRight}
                          disabled={missing===pg.id||!rights.can('projects.write')} run={()=>{if(rights.requireAccess('video.trim')){play(false);show('Slip source')}}}>{fr?'Décaler la source':'Slip source'}</Tool>}
                        {canRoll&&<Tool title={fr?'Déplacer la coupe suivante':'Roll cut with next clip'} access="video.trim" icon={ArrowLeftRight}
                          disabled={missing===pg.id||!rights.can('projects.write')||busy||importing} run={()=>{if(rights.requireAccess('video.trim')&&rights.requireAccess('video.length')){play(false);show('Roll cut')}}}>{fr?'Déplacer la coupe suivante':'Roll cut with next clip'}</Tool>}
                        <VideoSlider fr={fr} access="video.trim"
                          label={fr ? 'Point de départ' : 'Trim start'}
                          min={0}
                          max={tenths(m.source.seconds - m.speed)}
                          n={Number(m.start.toFixed(3))}
                          step={0.1}
                          unit=" s"
                          change={(start) => cut({ start })}
                        />
                      </>
                    )}
                    <VideoSlider fr={fr} access="video.length"
                      label={fr ? 'Durée du clip' : 'Clip length'}
                      n={pg.duration}
                      min={1}
                      max={available(m)}
                      step={m.source ? 0.1 : 1}
                      change={(duration) => cut({ duration })}
                      unit=" s"
                    />
                    {m.source && (
                      <VideoSlider fr={fr} access="video.speed"
                        label={fr ? 'Vitesse' : 'Speed'}
                        min={0.25}
                        max={Math.min(3, Math.floor((m.source.seconds - m.start + 1e-6) * 4) / 4)}
                        step={0.25}
                        n={m.speed}
                        change={(speed) => cut({ speed })}
                        unit="×"
                      />
                    )}
                    {i > 0 && (
                      <VideoSlider fr={fr} access="video.dissolve"
                        label={fr ? 'Fondu enchaîné' : 'Dissolve'}
                        min={0}
                        max={1}
                        step={0.1}
                        unit=" s"
                        n={m.dissolve ?? 0}
                        change={(dissolve) => {
                          play(false)
                          patch({ dissolve })
                          T(starts[i] + dissolve / 2)
                        }}
                      />
                    )}
                  </InspectorFold>
                  <InspectorFold icon={Film} title={fr?'Cadence et aperçu':'Frame rate & preview'}
                    summary={fps+(fr?' i/s':' fps')}>
                    <label className="pm-choice">
                      {p.locale === 'fr' ? 'Cadence de la scène' : 'Scene frame rate'}
                      <select
                        value={fps}
                        onChange={(e) => {
                          const rate = frameRates.find((n) => n === Number(e.target.value))
                          if (!rate) return
                          play(false)
                          patch({ fps: rate })
                        }}
                      >
                        {frameRates.map((rate) => <option data-access={'video.fps.'+rate} key={rate} value={rate}>{rate} {fr?'i/s':'fps'}</option>)}
                      </select>
                    </label>
                    {m.source && (
                      <label className="pm-choice">
                        {p.locale === 'fr' ? 'Qualité de l’aperçu' : 'Preview quality'}
                        <select
                          aria-label={p.locale === 'fr' ? 'Qualité de l’aperçu' : 'Preview quality'}
                          value={preview.enabled ? 'auto' : 'original'}
                          onChange={(e) => preview.enable(e.target.value === 'auto')}
                          title={
                            p.locale === 'fr'
                              ? 'Export depuis la vidéo originale'
                              : 'Exports use the original video'
                          }
                        >
                          <option data-access="video.quality.auto" value="auto">
                            Auto ·{' '}
                            {preview.video
                              ? preview.video.videoWidth + ' × ' + preview.video.videoHeight
                              : preview.preparing
                                ? p.locale === 'fr' ? 'Préparation…' : 'Preparing…'
                                : 'Original'}
                          </option>
                          <option data-access="video.quality.original" value="original">
                            {p.locale === 'fr' ? 'Vidéo originale' : 'Original video'}
                          </option>
                        </select>
                      </label>
                    )}
                  </InspectorFold>
                  {!wheel&&wheelControls}
                  {m.stage && !illustrated && (rights.enabled('video.stage')?
                    <button data-access="video.stage" onClick={()=>chooseMode('3d')}>{fr?'Ouvrir le studio 3D':'Open 3D studio'}</button>:removeStage)}
                  {<label className="pm-permission">
                    <input type="checkbox" data-access="video.roll" checked={!!m.roll} onChange={e=>patch({roll:e.target.checked})}/>
                    {fr?'Générique déroulant':'Roll credits'}
                  </label>}
                  <InspectorFold icon={Scissors} className="pm-clip-actions" title={fr?'Actions du clip':'Clip actions'}>
                    <div className="pm-action-pair">
                      <Tool access="video.reorder" title={fr ? 'Avancer le clip' : 'Move clip earlier'} disabled={!i} icon={ChevronLeft} run={() => move(-1)}>
                        {fr ? 'Avancer' : 'Earlier'}
                      </Tool>
                      <Tool access="video.reorder" title={fr ? 'Reculer le clip' : 'Move clip later'} disabled={i + 1 === p.pages.length} run={() => move(1)}>
                        {fr ? 'Reculer' : 'Later'} <ChevronRight />
                      </Tool>
                    </div>
                    {!wideTools?<><Tool title={fr ? 'Scinder à la tête de lecture' : 'Split at playhead'} icon={Scissors} access="video.split" run={split}>
                      {fr ? 'Scinder à la tête de lecture' : 'Split at playhead'}
                    </Tool>
                    <div className="pm-action-pair">
                      <button data-access="video.cut" onClick={selectRange}><Scissors/>{fr?'Couper un extrait':'Cut a section'}</button>
                      <button data-access="video.join" onClick={uploads}><Film/>{fr?'Joindre les clips':'Join clips'}</button>
                    </div></>:<button data-access="video.join" onClick={uploads}><Film/>{fr?'Joindre les clips':'Join clips'}</button>}
                    {m.source && <button data-access="video.relink" onClick={() => linkInput.current?.click()}>{fr?'Relier la vidéo':'Relink video'}</button>}
                  </InspectorFold>
                  {clipSound}
                  <Tool access="video.text" title={fr ? 'Modifier le texte' : 'Edit text'} icon={Type} run={editHeading}>
                    {fr ? 'Modifier le texte' : 'Edit text'}
                  </Tool>
                </>
              )}
            </div>
          )}
        </EditorSidePanel>
      </div>
      {cinema && <div className="vm-playback">
        <Tool title={playing ? 'Pause' : fr ? 'Lire' : 'Play'} icon={playing ? Pause : Play} run={() => toggle()} />
        <time>{timer(time)}</time>
        <input type="range" aria-label={fr ? 'Position de lecture' : 'Playback position'}
          style={{ '--vm-progress': (duration ? time / duration * 100 : 0) + '%' } as import('react').CSSProperties}
          min={0} max={duration} step="any" value={time} onChange={e => seek(e.target.valueAsNumber)} />
        <time>{timer(duration)}</time>
        <Tool title={fr ? 'Afficher les sous-titres dans l’aperçu' : 'Show captions in preview'}
          icon={CaptionIcon} active={captionsOn && !!track?.cues.length} disabled={!track?.cues.length}
          run={() => showPreviewCaptions(!captionsOn)} />
        <Tool title={fr ? 'Couper le son de l’aperçu' : 'Mute preview audio'}
          icon={soundtrack.previewMuted ? VolumeX : Volume2} active={soundtrack.previewMuted}
          run={() => soundtrack.mutePreview(!soundtrack.previewMuted)} />
        <Tool title={fullscreen ? (fr ? 'Quitter le plein écran' : 'Exit fullscreen') : (fr ? 'Plein écran' : 'Enter fullscreen')}
          icon={fullscreen ? Minimize : Maximize} disabled={!document.fullscreenEnabled && !fullscreen}
          run={() => void toggleFullscreen()} />
      </div>}
      <div className="pm-timeline">
        {!full&&<TimelineGrip fr={fr} tracks={activeTracks.length} captions={!!track?.cues.length&&rights.enabled('video.captions')} aspect={w/h} audioDock={audioSelected&&!marks}/>}
        <div className={'pm-controls' + (timelineTools ? ' pm-adjusting' : '')}>
          <div className="pe-row">
            {marks?<div className="pm-mark-controls">
              <span role="status">{range?timer(range[0])+' – '+timer(range[1]):marks.length?(fr?'Choisir la fin':'Pick end point'):(fr?'Choisir le début':'Pick start point')}</span>
              {!range&&<button type="button" onClick={()=>selectPoint(time)}>{fr?'Curseur':'Use playhead'}</button>}
              {range&&<span className="pm-cut-target">{audioSelected?(fr?'Piste sélectionnée':'Selected audio only'):(fr?'Clip sélectionné uniquement':'Selected clip only')}</span>}
              {range&&!validSelection&&<small role="alert" title={outsideMessage}>{outsideMessage}</small>}
              {range&&<button type="button" title={audioSelected?(fr?'Coupe uniquement la piste sélectionnée':'Cuts only the selected audio track'):(fr?'Coupe le clip sélectionné, referme le vide ; sons et sous-titres gardent leurs positions':'Cuts the selected clip and closes the picture gap; independent audio and captions retain their timecodes')} data-access={cutKey} disabled={busy||range[0]===range[1]||!validSelection} onClick={()=>void removeRange()}><Scissors/>{fr?'Couper':'Cut out'}</button>}
              <button type="button" onClick={()=>mark(undefined)}>{fr?'Annuler':'Cancel'}</button>
            </div>:<>
              <Tool title={audioSelected?(fr?'Scinder la piste':'Split audio here'):(fr?'Scinder le clip':'Split clip')} kind="pm-split-clip"
                icon={Scissors} access={audioSelected?'audio.split':'video.split'} run={splitSelected}
                disabled={audioSelected?busy||!sound:p.pages.length>=rights.videoScenes}><span>{fr?'Scinder':'Split'}</span></Tool>
              <Tool title={fr?'Sélectionner une plage':'Select range'} kind="pm-select-range" icon={BetweenVerticalStart} access={cutKey}
                run={selectRange} disabled={audioSelected&&!sound}><span>{fr?'Plage':'Range'}</span></Tool>
              {audioSelected?(!wideTools&&<Tool title={fr?'Annuler le montage audio':'Undo track edit'} icon={Undo2} run={undoAudio} disabled={busy||!soundtrack.canUndoAudio}/>):
                <Tool access="video.duplicate" title={fr?'Dupliquer le clip':'Duplicate clip'} kind="pm-copy" icon={CopyPlus} run={() => insert(clonePage(pg), m)}/>}
              <Tool access={audioSelected?'audio.remove':'video.delete'} title={audioSelected?(fr?'Supprimer la piste sélectionnée':'Delete selected track'):(fr?'Supprimer le clip':'Delete clip')} icon={Trash2}
                run={deleteSelected} disabled={audioSelected?busy:useEmptyScene&&p.pages.length===1}><span>{fr?'Retirer':'Delete'}</span></Tool>
              {!wideTools&&!audioSelected&&m.source&&<Tool title={fr?'Rogner le clip':'Trim clip'} icon={Scissors} access="video.trim"
                run={trimClip}><span>{fr?'Rogner':'Trim'}</span></Tool>}
              {wideTools&&<i className="pe-sep" aria-hidden="true"/>}
              <Tool title={fr?'Ajouter une scène':'Add scene'} icon={Clapperboard} access="video.new" run={()=>{play(false);show('Compose scene')}} disabled={p.pages.length>=rights.videoScenes}>
                <span>{fr?'Ajouter une scène':'Add scene'}</span>
              </Tool>
              {!wideTools&&<><Tool title={newSceneLabel} kind="pm-new-scene" icon={Plus} access="video.new" run={newScene} disabled={p.pages.length>=rights.videoScenes}>
                <span>{newSceneLabel}</span>
              </Tool>
              <i className="pe-sep"/>
              <Tool title={fr?'Importer un clip':'Import clip'} kind="pm-import-clip" icon={Film} access="video.import" run={pickClip} disabled={importing}>
                <span>{fr?'Importer une vidéo':'Upload video'}</span>
              </Tool>
              <Tool title={fr?'Importer des sons':'Upload audio'} kind="pm-upload-sound" icon={AudioLines} access="audio.import" run={uploadAudio} disabled={busy||importing}>
                <span>{fr?'Importer un son':'Upload audio'}</span>
              </Tool>
              <Tool title={fr?'Fichiers du projet':'Project uploads'} kind="pm-file-list" icon={FolderOpen} access="video.uploads" run={uploads}>
                <span>{fr?'Fichiers':'Uploads'}</span>
              </Tool></>}
            </>}
          </div>
          <div className="pe-row pm-transport">
            <code className="pm-elapsed" aria-label={fr?'Temps écoulé':'Elapsed time'}>{timer(time)}</code>
            <Tool title={fr?'Clip précédent':'Previous clip'} icon={SkipBack} run={() => seek(starts[Math.max(i - 1, 0)])} />
            <Tool
              title={playing?'Pause':busy?(fr?'Chargement du son…':'Loading audio…'):(fr?'Lire':'Play')}
              disabled={!playing&&busy}
              icon={playing ? Pause : Play}
              kind="black"
              run={()=>toggle()}
            />
            <Tool title={fr?'Clip suivant':'Next clip'} icon={SkipForward} run={() => seek(starts[i + 1] ?? duration)} />
            <code className="pm-total" aria-label={fr?'Durée totale':'Total duration'} title={fr?'Durée totale':'Total duration'}>{timer(duration)}</code>
          </div>
          <div className="pe-row">
            <Tool access="video.repeat" title={fr?'Lecture en boucle':'Repeat'} icon={Repeat2} active={repeat} run={() => loop(!repeat)} />
            <Tool access="video.timeline" title={fr?'Zoom arrière':'Zoom out'} icon={Minus} run={() => Z(Math.max(1, zoom - 0.25))} />
            <input
              type="range"
              data-access="video.timeline" aria-label={fr?'Zoom de la chronologie':'Timeline zoom'}
              value={zoom}
              min={1}
              step={0.25}
              max={5}
              onChange={(e) => Z(+e.target.value)}
            />
            <Tool access="video.timeline" title={fr?'Zoom avant':'Zoom in'} icon={Plus} run={() => Z(Math.min(5, zoom + 0.25))} />
            <Tool
              access="video.timeline" title={fr?'Ajuster la chronologie':'Fit timeline'}
              icon={Fullscreen}
              run={() => {
                Z(1)
                timeline.current?.scrollTo(0, 0)
              }}
            />
          </div>
          <Tool
            title={fr?'Commandes de la chronologie':'Timeline controls'}
            kind="pm-adjust"
            icon={Ellipsis}
            active={timelineTools}
            run={() => showTimelineTools(!timelineTools)}
          />
        </div>
        <div className="pm-tracks" data-caption-track={!!track?.cues.length&&rights.enabled('video.captions')}>
          <div className="pm-scroll" ref={timeline}>
            <TrackNames {...trackControls} show={audioSelected}
              editCaptions={track?.cues.length && rights.enabled('video.captions') ? ()=>{play(false);show('Timed captions')} : undefined}
              mute={key=>mix({muted:!tracks[key]?.muted},key)}/>
            <div
              className="pm-rows"
              ref={rows}
              style={{ '--timeline-zoom':zoom, '--scene-count': p.pages.length } as React.CSSProperties}
            >
              <div
                className="pm-ruler"
                style={{ backgroundSize: ((tick / duration) * 100) / 5 + '% 5px' }}
                tabIndex={0}
                role="slider"
                aria-label={fr?'Tête de lecture':'Timeline playhead'}
                aria-valuemin={0}
                aria-valuemax={timelineClock.frames}
                aria-valuenow={timelineClock.indexAt(time)}
                aria-valuetext={timer(time) + ' of ' + timer(duration)}
                onKeyDown={(e) => {
                  const deltas: Record<string, number> = {
                    ArrowLeft: -1,
                    ArrowDown: -1,
                    ArrowRight: 1,
                    ArrowUp: 1,

                  }
                  if (e.key === 'Home') seek(0)
                  else if (e.key === 'End') seek(duration)
                  else if (e.key === 'PageDown' || e.key === 'PageUp') exactFrame(time + (e.key === 'PageUp' ? 1 : -1))
                  else if (Object.hasOwn(deltas, e.key)) step(deltas[e.key])
                  else return
                  e.preventDefault()
                }}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  const r = e.currentTarget.getBoundingClientRect()
                  const at=((e.clientX-r.x)/r.width)*duration
                  selectPoint(at)
                  exactFrame(at)
                }}
                onPointerMove={(e) => {
                  if (e.buttons === 1) {
                    const r = e.currentTarget.getBoundingClientRect()
                    exactFrame(((e.clientX - r.x) / r.width) * duration)
                  }
                }}
              >
                {Array.from({ length: Math.floor(duration / tick) + 1 }, (_, j) => (
                  <small style={{ left: ((j * tick) / duration) * 100 + '%' }} key={j}>
                    {timer(j * tick).split('.')[0]}
                  </small>
                ))}
              </div>
              {!!track?.cues.length&&rights.enabled('video.captions')&&<div className="pm-caption-lane" aria-label={fr?'Piste de sous-titres':'Caption track'}>
                {track.cues.filter(c=>c.start<duration*1000).map((cue,i)=><button
                  key={cue.start} type="button" title={cue.text} aria-label={(fr?'Aller au sous-titre ':'Seek to caption ')+(i+1)+': '+cue.text}
                  style={{left:(100*cue.start/1000/duration)+'%',width:100*(Math.min(cue.end/1000,duration)-cue.start/1000)/duration+'%'}}
                  aria-pressed={time*1000>=cue.start&&time*1000<cue.end}
                  onClick={()=>{selectPoint(cue.start/1000);exactFrame(cue.start/1000)}}>
                  {cue.text}
                </button>)}
              </div>}
              <div className="pm-line">
                {p.pages.map((g, n) => (
                  <button
                    className="pm-clip"
                    title={describe(g,n,fr)+' · '+(title(g)||'')+' · '+(fr?'Double-cliquer pour modifier le titre':'Double-click to edit title')}
                    onDoubleClick={editHeading}
                    key={g.id}
                    aria-pressed={n === i&&!audioSelected}
                    style={{
                      width: (100 * g.duration) / duration + '%',
                    }}
                    onClick={(e) => {
                      const r = e.currentTarget.getBoundingClientRect()
                      const cut = cuts[n]
                      const local = e.detail ? Math.round((e.clientX - r.x) / r.width * g.duration * cut.fps) : 0
                      const at=timelineClock.timeAt(cut.first+limit(local,0,cut.count-1))
                      if(!marks&&tab==='Audio')setTab('Video')
                      selectPoint(at)
                      seek(at)
                    }}
                  >
                    {n===i&&videoHandles}
                    <Preview p={g} format={p.format} lang={p.locale} scale={0.08} video={p} lazy defer />
                    {g.timing?.source && <Filmstrip project={p.id} timing={g.timing} duration={g.duration}
                      revision={revision} locale={p.locale} />}
                    {g.timing?.clipGain ? <Volume2 /> : null}
                    <span className="pm-scene-info">
                      <b className="pm-scene-title">{title(g)||(fr?'Sans titre':'No title')}</b>
                      <small>{String(n+1).padStart(2,'0')} · {g.duration} s</small>
                    </span>
                  </button>
                ))}
              </div>
              <TrackLanes {...trackControls} show={audioSelected} duration={duration} handles={audioHandles}
                point={(key,at)=>{
                  if(!marks&&(!audioSelected||slot!==key))editTrack(key)
                  if(at!==undefined){selectPoint(at);exactFrame(at)}
                }}/>
              {(dragGuide||marks?.length)?<div className="pm-mark-guide" style={{
                left:100*Math.max(0,dragGuide?.from??range?.[0]??marks![0])/duration+'%',
                width:100*Math.max(0,dragGuide?Math.min(dragGuide.to,duration)-Math.max(0,dragGuide.from):range?range[1]-range[0]:0)/duration+'%'
              }}>{dragGuide&&<strong>{dragGuide.label}</strong>}</div>:null}
              <div className="pm-head" style={{ left: (time / duration) * 100 + '%' }} />
            </div>
          </div>
        </div>
      </div>
      {!full&&audioSelected&&!marks&&<AudioActions fr={fr} busy={busy||importing} hasSource={!!sound}
        canUndo={soundtrack.canUndoAudio} canRedo={soundtrack.canRedoAudio}
        split={splitSelected} range={selectRange} mixer={openMixer} undo={undoAudio} redo={redoAudio} remove={deleteSelected}/>}
      {!full&&!audioSelected&&!marks&&<ClipActions fr={fr} footage={!!m.source}
        busy={busy||importing} atLimit={p.pages.length>=rights.videoScenes}
        lastBlank={useEmptyScene&&p.pages.length===1} split={splitSelected}
        copy={()=>insert(clonePage(pg),m)} remove={deleteSelected} audio={audio}
        inspect={part=>{
          editCut(part==='crop'?'Crop':'Cut')
          open('Video',part==='crop'?'pm-frame-clip':part==='speed'?'pm-timing-clip':'pm-clip-audio')
        }}/>}
      {deleting&&<Popup title={fr?'Retirer la piste ?':'Remove track?'} close={()=>confirmRemove(undefined)}>
        <div className="pm-remove-audio">
          <b>{slotName(deleting)} · {tracks[deleting]?.file.name}</b>
          <p>{fr?'Retirer cette piste du projet ? Les autres pistes et les sons de la bibliothèque seront conservés.':
            'Remove this track from the project? Other tracks and library recordings will stay available.'}</p>
          <div>
            <button type="button" disabled={busy} onClick={()=>confirmRemove(undefined)}>{fr?'Annuler':'Cancel'}</button>
            <button type="button" data-access="audio.remove" disabled={busy} onClick={()=>void removeAudio(deleting)}>
              <Trash2/>{fr?'Retirer la piste':'Remove track'}
            </button>
          </div>
        </div>
      </Popup>}
      {dialog==='Ruler settings'?<Popup title={fr?'Réglages des règles':'Ruler settings'} close={()=>show('')}>
        <div className="pm-ruler-settings">
          <label className="page-check"><input type="checkbox" checked={spatialGuides.rulers}
            onChange={e=>spatialGuides.update({rulers:e.target.checked})}/>{fr?'Afficher les règles':'Show rulers'}</label>
          <RulerControls guides={spatialGuides} fr={fr} resize={()=>{show('');x.openTool('Resize')}}/>
          <small>{fr?'Les règles de l’image sont distinctes de la règle temporelle.':'The picture ruler is separate from the timeline clock.'}</small>
        </div>
      </Popup>:dialog==='Import media'?<Popup key="import-media" title={importMediaLabel} close={()=>show('')}>
        <div className="pm-import-menu">
          <button type="button" data-access="video.import" disabled={importing||busy}
            onClick={()=>{show('');pickClip()}}><Film/>{fr?'Importer un clip':'Import clip'}</button>
          <button type="button" data-access="audio.import" disabled={importing||busy}
            onClick={()=>{show('');uploadAudio()}}><AudioLines/>{fr?'Importer un son':'Upload audio'}</button>
          <button type="button" data-access="video.uploads" onClick={uploads}>
            <FolderOpen/>{fr?'Fichiers du projet':'Project uploads'}
          </button>
        </div>
      </Popup>:dialog==='Uploads'?<Popup title={fr?'Fichiers du projet':'Project uploads'} close={()=>show('')}>
        {p.narrationScript&&<details><summary>{fr?'Texte de narration · sans audio':'Narration script · no audio'}</summary>
          {(['en','fr'] as const).map(lang=>p.narrationScript?.[lang]?.map((line,n)=>
            <label key={lang+n}>{lang.toUpperCase()} · {n+1}
              <textarea value={line} onChange={e=>{
                const lines=[...p.narrationScript![lang]!]
                if(new TextEncoder().encode(e.target.value).length>10000)return
                lines[n]=e.target.value
                edit({narrationScript:{...p.narrationScript,[lang]:lines}})
              }}/>
            </label>))}
        </details>}
        <PackActions workspace={packWorkspace} fr={fr} sound={file=>void importFiles([{file}])}/>
        <ProjectUploads project={p} tracks={tracks} fr={fr} busy={busy||importing} pickVideo={pickClip} pickAudio={uploadAudio}
          canReadAudio={rights.enabled('audio.library')} use={items=>void importFiles(items)}
          select={value=>{show('');if(typeof value==='number'){setTab('Video');seek(starts[value])}else editTrack(value)}}/>
      </Popup>:dialog==='Characters'&&m.stage?<Popup title={charactersLabel} close={()=>show('')}>
        <Suspense fallback={<p>{fr?'Chargement…':'Loading…'}</p>}>
          <CharacterLibrary fr={fr} stage={m.stage} characters={p.characters} notify={notify}
            apply={(stage,characters)=>{
              if(!rights.requireAccess(stageKey)||!rights.requireAccess('video.characters'))return false
              edit({characters,pages:p.pages.map((g,n)=>n===i?{...g,timing:{...m,stage}}:g)})
              show('')
              return true
            }}/>
        </Suspense>
      </Popup>:dialog==='Photo movie'?<Popup title={photoLabel} close={()=>show('')}>
        <PhotoStory p={p} brand={pg.brand} {...guideSpace} insert={applyGuide} notify={notify}/>
      </Popup>:dialog==='Lesson'||dialog==='Edit lesson'?<Popup title={dialog==='Lesson'?lessonLabel:editLessonLabel} close={()=>show('')}>
        <LessonMaker p={p} current={pg} {...guideSpace} originals={dialog==='Edit lesson'?lessonGroup(p,i):[]} apply={applyGuide}/>
      </Popup>:dialog==='Timing'?reviewTiming():((dialog==='Illustrations'&&draw)||(dialog==='Animated elements'&&addElement))?(
        <Popup title={dialog==='Illustrations'?drawLabel:addLabel} close={()=>show('')}>
          <div className="pm-draw-gallery">
            <Elements drawable={dialog==='Illustrations'} page={scenePage} format={p.format} fr={fr} disabled={false}
              insert={(layers,label)=>{
                const hand=dialog==='Illustrations'
                if(!rights.requireAccess(hand?'video.draw':'video.animation')||!rights.requireAccess('tool.graphics'))return
                const group='drawing-preview'
                const parts=layers.map(l=>({...l,folderId:group}))
                const sequence=hand&&layers.length>1?drawGroup({...scenePage,layers:parts},group,p.locale):undefined
                if(hand&&layers.length>1&&!sequence)return notify(fr?'Prolongez la scène pour dessiner ce groupe.':'Extend the scene to draw this group.')
                const items=layers.map((l,j)=>({...l,motion:hand?(sequence?.[j].motion??startDrawing(l,scenePage)):
                  {...startDrawing(l,scenePage,false),interactionType:'rise' as const}}))
                if(hand&&layers.length>1&&!rights.requireAccess('motion.group'))return
                if(!items.every(l=>getMotionAccess(l).every(key=>rights.requireAccess(key))))return
                if(!artwork.insertLayers(items,label))return
                const last=items.at(-1)!.motion
                const complete=((last.startTime??0)+(last.drawDuration??1200)+350)/1000
                show('')
                open('Animate')
                seek(starts[i]+Math.min(complete,(count-1)/fps))
                drawingPreview.current={scene:pg.id,at:starts[i]+(items[0].motion.startTime??0)/1000}
              }}/>
          </div>
        </Popup>
      ):dialog==='Voice studio'&&voice?<VoiceStudio fr={fr} key={slot} initial={title(pg)} replace={!!sound}
        script={rights.enabled('video.captions')?(track?.cues??[]):[]} startAt={tracks[slot]?Math.min(tracks[slot]!.start,Math.max(0,duration-.1)):startAt}
        playhead={time>0&&time<duration?time:undefined} time={time}
        seekCue={at=>{
          const target=timelineClock.nearest(at)
          if(!validRecordingStart(target,duration)||!rights.requireAccess('video.timeline'))return
          seek(target)
          return target
        }}
        canMonitor={at=>soundtrack.canMonitorRecording(at,slot)} startMonitor={at=>soundtrack.monitorRecording(at,slot)}
        close={()=>show('')} insert={(file,start)=>chooseAudio(file,slot,start)}/>:dialog==='Roll cut'&&rollingNext&&m.source&&rollingNext.timing?.source?<RollCut key={pg.id+':'+rollingNext.id+':'+revision} project={p.id} left={pg} right={rollingNext} boundary={starts[i]+pg.duration} fr={fr}
        close={()=>show('')} canApply={()=>canRoll&&latest.current===p&&rights.can('projects.write')&&rights.enabled('video.trim')&&rights.enabled('video.length')&&!busy&&!importing}
        apply={delta=>{
          if(!canRoll||latest.current!==p||!rights.can('projects.write')||!rights.requireAccess('video.trim')||!rights.requireAccess('video.length'))return
          try{const pair=rollCut(pg,rollingNext,delta);const pages=p.pages.slice();pages.splice(i,2,...pair);play(false);edit({pages});show('')}
          catch{notify(fr?'La coupe dépasse les sources originales.':'The cut exceeds the original sources.')}
        }}/>: (dialog==='Trim clip'||dialog==='Slip source')&&m.source?<ClipTrim key={pg.id+':'+dialog} project={p.id} m={m} fr={fr} duration={pg.duration}
        mode={dialog==='Slip source'?'slip':'trim'} remaining={maxVideoSeconds-duration+pg.duration} close={()=>show('')} apply={(start,duration)=>{
          if(!rights.requireAccess('video.trim')||!rights.can('projects.write'))return
          if(dialog==='Slip source'){
            try{
              const next=slipTiming(m,pg.duration,start)
              if(next!==m){play(false);updateScene({timing:next})}
              // Deliberately preserve the actual timeline playhead. Slipping
              // source video/audio does not move this scene or other tracks.
              show('')
            }catch{notify(fr?'Le décalage dépasse la source originale.':'Slip would exceed the original source.')}
            return
          }
          if(!rights.requireAccess('video.length'))return
          cut({start,duration});show('')
        }}/>:dialog==='Compose scene'?<SceneComposer fr={fr} initial={mode} current={i} fps={fps}
        project={p} revision={revision} names={p.pages.map((g,n)=>g[p.locale].title.trim()||title(g)||describe(g,n,fr))} remaining={maxVideoSeconds-duration}
        close={()=>show('')} insert={composeScene}/>:dialog === 'Timed captions' && rights.enabled('video.captions') ? (
        <CaptionEditor project={p} total={duration} width={w} height={h} track={track} initialTime={time} language={p.locale}
          close={() => show('')} save={captions => { if(!rights.requireAccess('video.captions'))return; edit(p.locale==='fr'?{ captionsFr:captions }:{ captions }); show('') }} />
      ) : (
        dialog &&
        dialog !== 'Project media' && (
          <Popup title={dialog} close={() => show('')}>
            {dialog === 'Help & shortcuts' ? (
              <>
                <b>{fr?'Première animation':'Your first animation'}</b>
                <p>{fr?'Créez une scène. Choisissez Dessiner une illustration et recherchez « lune ». Choisissez le dessin, puis lancez la lecture.':'Choose New scene, then Draw an illustration. Search for “moon”, choose the drawing and press Play.'}</p>
                <p>{fr?'Sélectionnez un calque et choisissez Animer pour régler la main et la durée. Pour plusieurs calques, choisissez le groupe entier.':'Select a layer and choose Animate to change the hand or timing. Select a group to draw its parts in sequence.'}</p>
                <p>{fr?'Choisissez Ajouter un son pour la musique, les voix off ou les effets sonores. Sélectionnez une piste pour la modifier ou utilisez sa corbeille pour la retirer. Une sauvegarde portable inclut les originaux.':'Choose Add audio for music, voiceover or sound effects. Select a waveform to edit that track. Use the bin beside its name to remove it. A portable backup keeps the original recordings.'}</p>
                <details>
                  <summary>{fr?'Raccourcis de montage':'Editing shortcuts'}</summary>
                  <p>{fr?'Double-cliquez sur une scène pour modifier son titre. Espace lance ou arrête la lecture. Sur la règle, utilisez les flèches pour passer d’une image à l’autre, ou Page haut et Page bas pour avancer par seconde.':'Double-click a scene to edit its title. Space plays or pauses. On the ruler, arrow keys move by one frame and Page Up or Page Down by one second. Use the diamond to set a zoom keyframe.'}</p>
                </details>
              </>
            ) : (
              <>
                <button type="button" data-access="video.uploads" onClick={uploads}><FolderOpen/>{fr?'Fichiers du projet':'Project uploads'}</button>
                <button type="button" data-access="audio.import" onClick={uploadAudio}><AudioLines/>{fr?'Importer un son':'Upload audio'}</button>
                <button type="button" data-access="video.new" onClick={newScene}><Plus/>{newSceneLabel}</button>
                <button type="button" onClick={templates}><LayoutTemplate/>{fr?'Modèles':'Templates'}</button>
                <button type="button" data-access="motion.enabled" onClick={animateLayers}><Spline/>{animateLabel}</button>
                <button type="button" data-access="audio.voice" onClick={editNarration}><Mic/>{narrationLabel}</button>
                <button type="button" data-access="video.samples" onClick={showSamples}>
                  <Clapperboard /> {fr ? 'Exemples vidéo' : 'Sample clips'}
                </button>
                <button data-access="video.colour" onClick={()=>{show('');open('Colour','pm-adjust-colour')}}>{fr?'Ajuster la couleur':'Adjust colour'}</button>
                <button data-access="video.captions" onClick={()=>{play(false);show('Timed captions')}}>
                  {fr?'Modifier les sous-titres':'Edit captions'}
                </button>
                {narrow!=='landscape' && <button onClick={()=>show('Help & shortcuts')}>
                  {fr?'Aide et raccourcis':'Help & shortcuts'}
                </button>}
              </>
            )}
          </Popup>
        )
      )}
    </div>
  )
}
