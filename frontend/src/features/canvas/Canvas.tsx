import {layoutDiagram,type DiagramDirection} from '../datagraphics/diagramLayout'
import type {Guides} from './GuideSettings'
import {snapPosition} from './snapPosition'
import {nextSelection,shiftSelection} from '../layers/selectionGeometry'
import { usePolicy } from '../../app/Policy'
import { requireLayers } from '../creative/access'
import { FontPicker, useLocalFaces } from '../typography/FontPicker'
import React, { useEffect, useState, useRef, useLayoutEffect } from 'react'
import {
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  LockKeyhole,
  LockKeyholeOpen,
  Shapes,
  Square,
  Circle,
  Copy,
  Trash2,
  Type,
  ImagePlus,
  Eye,
  EyeOff,
  ArrowDown,
  ArrowUp,
  Minus,
  Check,
  X,
  Pencil,
  Settings2,
  Scan,
  RotateCw,
} from 'lucide-react'
import { type Page, type Locale, type Format, id, formatInfo, accents } from '../projects/model'
import { compose, type Item } from '../rendering/scene'
import { dragPreview } from './dragPreview'
import { photo, fonts, load } from '../rendering/render'
import {
  grips, cursorFor, dragSize, sizeFromGrip, panCrop, type Grip, cropSides,
  dragTrim, resetCrop, photoPoint, nudgeFeather,
} from './geometry'
import { FeatherGuide, PhotoBar } from './PhotoControls'
import { CropSourcePreview } from './CropSourcePreview'
import {containerPaths} from '../layers/containers'
import { inFolder, maxDepth, pathOf, withPath } from '../layers/folderTree'
import { groupInsert, moveFolder } from '../layers/layerFolders'
import { fitIntoGroup, layerGroup, scaleGroup, arrangeGroup, flowGroup, type LayerGroup, type GroupLayout } from '../layers/layerGroupGeometry'
import { pigments, recolour } from '../layers/elements/elementPalette'
import { fillPaint, replaceGroupPaint, type Swatch } from '../layers/selectionPaint'
import { useLayerActions } from '../layers/layerActions'
import { revise, update, stack, mark, inkAt, letterCase, type Layer, type Emphasis } from '../layers/layers'
import { emptyTextPrompt, Inline, type RangePair } from './Inline'
import { LetterTools } from '../typography/LetterTools'
import type { LetterCase } from '../typography/richStyle'
import { guideInset } from '../publishing/placement'
import type { Platform } from '../projects/model'
import './canvas.css'

const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n))
const icons = { element: Shapes, text: Type, line: Minus, box: Square, ellipse: Circle, brand: Scan, image: ImagePlus }
const labels = {
  text: 'Text',
  box: 'Rectangle',
  ellipse: 'Ellipse',
  line: 'Line',
  image: 'Image',
  brand: 'Brand',
  element: 'Element',
}
type Args = {
  p: Page
  lang: Locale
  format: Format
  platform: Platform
  change: (patch: Partial<Page>, record?: boolean, group?: symbol) => void
  cancelEdit: (group: symbol) => void
  closePanel: (inserted?:boolean) => void
  notify: (message: string) => void
  inactive: boolean
  board?: React.RefObject<HTMLCanvasElement | null>
  overlays?:Guides
  isolateCropPreview?:boolean
  onPreviewStart?: () => void
}
type Grab = {
  x: number
  y: number
  start: Item
  group?: LayerGroup
  multiple?:Item[]
  initial: ReturnType<typeof compose>
  resize?: Grip
  pivot?: { x: number; y: number; start: number }
  pointer: number
  dragged: boolean
  scale: number
  editOnRelease: boolean
  fade?: { dx: number; dy: number; endpoint?: string }
}
type MarkKey = 'bold' | 'italic' | 'underline'
// Re-grabbing a selected layer should not replace two already-empty ranges.
const emptyRange: RangePair = [0, 0]

export function useCanvas({ p, lang, platform, format, change, cancelEdit, closePanel, notify, inactive, board, onPreviewStart, overlays, isolateCropPreview }: Args) {
  const rights=usePolicy()
  const [fontRevision, refresh] = useState(0)
  const localFaces = useLocalFaces()
  const [companions,include]=useState<string[]>([])
  const [selection, pick] = useState(''),
    [selectedFolder, targetFolder] = useState<string>(),
    [single, isolate] = useState(false),
    [typing, type] = useState(false),
    [range, setRange] = useState<RangePair>(emptyRange)
  const [scale, fit] = useState(0.5),
    [localSafe, toggle] = useState(false)
  const guides=overlays?.safe??localSafe
  // Like the grip frame, snap marks are transient pointer feedback. Crossing
  // either axis must not render the entire inspector, outline and page strip.
  const vertical = useRef<HTMLDivElement>(null), horizontal = useRef<HTMLDivElement>(null)
  function guide(x?:number,y?:number) {
    if(vertical.current&&x!==undefined)vertical.current.style.left=x*100+'%'
    if(horizontal.current&&y!==undefined)horizontal.current.style.top=y*100+'%'
    vertical.current?.toggleAttribute('hidden',x===undefined)
    horizontal.current?.toggleAttribute('hidden',y===undefined)
  }
  const [paintTarget, showPaint] = useState<Swatch>()
  const [sheet, setSheet] = useState(false)
  const [fieldRange, setFieldRange] = useState<RangePair>(emptyRange)
  const [crop, setCrop] = useState<symbol>()
  const [featherMode, feather] = useState(false)
  const [cropPageContext, showCropPageContext] = useState(false)
  const original = useRef<HTMLImageElement | null>(null)
  const [cropSource,setCropSource]=useState<{url:string;image:HTMLImageElement}>()
  const frame = useRef<HTMLDivElement>(null),
    drag = useRef<Grab | null>(null)
  const preview = useRef<ReturnType<typeof dragPreview> | null>(null)
  const [restoreFrame, restore] = useState(0)
  function finishPreview(commit:boolean) {
    if (!preview.current) return
    const layers = preview.current.close()
    preview.current = null
    if (commit && layers) change({ layers })
    else restore(n=>n+1)
    drag.current = null
    guide()
  }
  useLayoutEffect(() => {
    const cancel = () => finishPreview(false)
    window.addEventListener('blur',cancel)
    return () => {
      window.removeEventListener('blur',cancel)
      if (preview.current) {
        preview.current.close()
        preview.current = null
        drag.current = null
        guide()
      }
    }
  },[p,format,lang,inactive])
  useEffect(() => {
    void fonts.then(() => refresh((n) => n + 1)).catch(() => {})
  }, [])
  // Selection, rulers and panel state do not affect glyph metrics. A font
  // becoming available does, even if the document itself never changed.
  const scene = React.useMemo(() => compose(p, format, lang), [p, format, lang, localFaces, fontRevision]),
    { w, h } = scene
  const item = scene.items.find((it) => it.l.id === selection),
    l = item?.l
  const z = scene.items.findIndex((it) => it.l.id === selection)
  const [pixelWidth, pixelHeight] = formatInfo(format)
  const selected = !!item && !inactive
  const editing = !!(selected && typing && l?.kind === 'text' && !l.locked && !l.hidden)
  const cropping = !!(selected && crop && l?.kind === 'image' && !l.locked && !l.hidden)
  const feathering = cropping && featherMode
  // Isolate only the live Design preview, never the editable page or its
  // composed layout. Keep the actual page background and selected photo.
  // If a photo already has no other artwork, the extra toggle is unnecessary.
  const cropContextAvailable=!!(isolateCropPreview&&cropping&&!feathering&&scene.items.some(it=>
    it!==item&&!it.l.hidden&&it.l.opacity!==0&&(it.l.kind!=='text'||!!it.raw)&&
    (it.l.kind!=='brand'||p.logo!=='none')))
  const cropScene=React.useMemo(()=>
    cropContextAvailable&&!cropPageContext&&item?{...scene,items:[item]}:undefined,
    [cropContextAvailable,cropPageContext,item,scene])
  const group = !single && !editing && !cropping ? layerGroup(scene, l, selectedFolder) : undefined
  const emptyPath=selectedFolder&&!group&&!item?containerPaths(p).get(selectedFolder):undefined
  const activeFolder=group?.layer.folderId??emptyPath?.at(-1)?.id
  const multi=overlays&&item&&companions.length&&!activeFolder&&!editing&&!cropping?
    scene.items.filter(it=>it===item||companions.includes(it.l.id)):[]
  const multiple=multi.length>1
  const inFlow=multiple&&multi.some(it=>p.containers?.some(c=>c.id===it.l.folderId&&c.layout))
  const multiIds=multiple?new Set(multi.map(it=>it.l.id)):undefined
  const handles = multiple?undefined:group ?? item
  const angle = group ? 0 : l?.angle ?? 0
  const fr = lang === 'fr'
  const session = React.useMemo(() => Symbol(), [selection, editing, p.id, format, lang])
  const cancel = () => {
    cancelEdit(session)
    type(false)
  }
  const beginCrop = () => beginPhoto(false)
  const beginFeather = () => beginPhoto(true)
  function beginPhoto(fade: boolean) {
    if (!l?.photo || l.locked || l.hidden || cropping) return
    type(false)
    closePanel()
    isolate(true)
    feather(fade)
    showCropPageContext(false)
    setCrop(Symbol())
  }
  function stopCrop(cancel = false) {
    drag.current = null
    if (cancel && crop) cancelEdit(crop)
    setCrop(undefined)
  }
  useEffect(() => {
    original.current = null
    setCropSource(undefined)
    if (!cropping || !l?.photo) return
    let mounted = true
    void load(l.photo)
      .then((image) => {
        if (mounted) {original.current = image; setCropSource({url:l.photo!,image})}
      })
      .catch(() => {
        if (mounted) {
          setCrop(undefined)
          notify('Could not load this photo for cropping.')
        }
      })
    return () => {
      mounted = false
    }
  }, [cropping, l?.photo])
  // Solo inserts keep a real outline parent. On the artboard open the
  // member's controls directly unless that parent was explicitly chosen.
  function solo(value: string) {
    const layer = scene.items.find(it => it.l.id === value)?.l
    return !!layer?.folderId && !layer.ancestors?.length &&
      !scene.items.some(it => it.l.id !== value && inFolder(it.l, layer.folderId!))
  }
  const select = (value = '', edit = false, member = false, folder?: string) => {
    showPaint(undefined)
    include([])
    targetFolder(folder)
    isolate(member || edit || (!folder && solo(value)))
    setCrop(undefined)
    pick(value)
    type(edit)
    setRange(emptyRange)
    setFieldRange(emptyRange)
    setSheet(false)
  }
  const selectGroup = (value: string, key: string) => select(value, false, false, key)
  const selectMember = (value: string) => select(value, false, true)
  function selectMany(ids:string[]){
    select(ids[0],false,true)
    include(ids.slice(1))
  }
  function extend(id:string,range=false){
    if(!overlays||editing||cropping)return
    const candidates=scene.items.filter(it=>!it.l.hidden&&!(it.l.kind==='brand'&&p.logo==='none')).map(it=>it.l.id)
    if(!candidates.includes(id))return
    const ids=item&&!activeFolder?[selection,...companions].filter(key=>candidates.includes(key)):[]
    selectMany(nextSelection(ids,id,candidates,range))
  }
  const reset = () => select()
  useEffect(() => {
    reset()
    drag.current = null
  }, [p.id, lang, format, inactive])
  useLayoutEffect(() => {
    if (!frame.current) return
    const observer = new ResizeObserver(([r]) => fit(r.contentRect.width / w))
    observer.observe(frame.current)

    return () => observer.disconnect()
  }, [w, inactive])
  function translate(it: Item, value: Pick<Layer, 'x' | 'y'>, record = true) {
    const moved = moveFolder(p, scene, it, value, single, group)
    if (moved.layers === stack(p)) return false
    change(moved, record, editing ? session : undefined)
    return true
  }
  function placeGroup(x?: number, y?: number) {
    if (!group || !item) return
    translate(item, {
      x: x === undefined ? undefined : (item.x - group.x) / w + x / pixelWidth,
      y: y === undefined ? undefined : (item.y - group.y) / h + y / pixelHeight,
    })
  }
  function layoutGroup(layout: GroupLayout, gap: number, padding: number, columns = 2, align = 0.5) {
    if (!group) return false
    const layers = arrangeGroup(scene, group, layout, gap * w / pixelWidth, padding * w / pixelWidth, columns, align)
    if (layers) change({ layers })
    return !!layers
  }
  function arrangeDiagram(direction:DiagramDirection,gap:number) {
    if(inactive||editing||cropping||group||!item||!rights.can('projects.write')||!rights.requireAccess('create.diagram'))return 'protected' as const
    const result=layoutDiagram(scene,item.l.id,direction,gap*w/pixelWidth)
    if(!result.ok)return result.reason
    const layers=stack(p)
    const changed=layers.filter(l=>result.positions.has(l.id))
    if(!requireLayers(changed,rights))return 'protected' as const
    const next=layers.map(l=>result.positions.has(l.id)?{...l,...result.positions.get(l.id)!}:l)
    if(next.some((v,i)=>v.x!==layers[i].x||v.y!==layers[i].y))change({layers:next})
    return 'applied' as const
  }
  function insertPageLogo(){
    if(inactive||editing||cropping||group||!p.brand?.logo||!rights.can('projects.write')||!rights.can('assets.read'))return false
    const layers=stack(p),active=layers.find(l=>l.kind==='brand'&&!l.hidden)
    if(active&&p.logo!=='none'){selectMember(active.id);return true}
    // A hidden/locked logo remains under its existing layer authority.
    if(layers.some(l=>l.kind==='brand'&&(l.locked||l.hidden||l.folderId)))return false
    if(active){change({logo:'full'});selectMember(active.id);return true}
    if(layers.length>=64||activeFolder)return false
    const layer:Layer={id:id(),kind:'brand',name:fr?'Logo de marque':'Brand logo',x:.065,y:.048,w:.22}
    if(!requireLayers([layer],rights))return false
    change({logo:'full',layers:[...layers,layer]})
    selectMember(layer.id)
    return true
  }
  // Explicit reflow uses the same solver and transaction as structural edits.
  // A text edit remains a normal edit; users opt in to reflow afterwards.
  function reflowGroup(){
    const node=p.containers?.find(c=>c.id===activeFolder)
    if(inactive||editing||cropping||!group||group.locked||!node?.layout||
      !rights.can('projects.write')||!rights.requireAccess('layer.group')||!requireLayers(group.items.map(it=>it.l),rights))return
    const layers=flowGroup(scene,group,node.layout,group,node)
    if(layers)change({layers})
  }
  function changePaint(target:Swatch, hex?:string, step?:symbol, opacity?:number) {
    if (!item || !l || l.locked) return
    if (group) {
      if (!hex || group.locked) return
      const layers=replaceGroupPaint(stack(p),group.items,target,hex)
      if(layers) change({layers},true,step)
      return
    }
    if (target.targets.length!==1 || target.targets[0].id!==l.id) return
    const alpha=opacity===undefined?{}:{opacity}
    const {field,pigment}=target.targets[0]
    if(field==='elementPalette'){
      if(pigment&&pigments[l.elementId!]?.includes(pigment))
        change(update(p,l,{...alpha,elementPalette:recolour(l.elementPalette,pigment,hex)}),true,step)
      return
    }
    if (field==='ink' && l.kind==='text' && hex) {
      const next = mark(l,lang,item.raw.length,words?from:0,words?to:0,{ink:hex})
      if ((next.runs?.[lang]?.length??0)>256)
        return notify(fr?'Limite de mise en forme atteinte.':'This text has reached its formatting limit.')
      change(update(p,l,{...next,...alpha}),true,editing?session:step)
      return
    }
    const patch=field==='ink' && hex ? fillPaint(item,hex) : {[field]:hex}
    change(update(p,l,{...patch,...alpha}),true,editing?session:step)
  }
  function patch(value: Partial<Layer>, record = true) {
    if (!l || !item) return
    // A different source cannot inherit the former image's pack or item rights.
    // A genuine picker result can supply new metadata; creditedEdit also
    // attaches the authenticated metadata from the new full picker.
    if('photo' in value&&value.photo!==l.photo)value={libraryPack:undefined,libraryItem:undefined,...value}
    if ((value.x !== undefined || value.y !== undefined) &&
        Object.keys(value).every((key) => key === 'x' || key === 'y')) {
      translate(item, value, record)
      return
    }
    if (l.kind === 'text' && l.w === undefined && l.x !== undefined) {
      // Auto-width anchors follow alignment. Numeric X and fixed-width
      // conversion continue to refer to the displayed frame's left edge.
      const anchor = item.align === 'left' ? 0 : item.align === 'right' ? 1 : 0.5
      if (value.w !== undefined && value.x === undefined) value = { ...value, x: item.x / w }
      else if (value.w === undefined && value.x !== undefined)
        value = { ...value, x: clamp(value.x + (anchor * item.w) / w) }
      else if (value.align && value.align !== item.align)
        value = { ...value, x: value.align === 'left' ? 0 : value.align === 'center' ? 0.5 : 1 }
    }
    change(update(p, l, value), record, editing ? session : cropping ? crop : undefined)
  }
  function autoWidth() {
    if (!item || !l || l.locked || l.kind !== 'text') return
    const fraction = item.align === 'left' ? 0 : item.align === 'right' ? 1 : 0.5
    change(
      update(p, l, { x: clamp((item.x + item.w * fraction) / w), w: undefined }),
      true,
      editing ? session : undefined,
    )
  }
  function resize(width?: number, height?: number) {
    if (!item || l?.locked) return
    if (group) {
      const ratio = width !== undefined ? width * w / pixelWidth / group.w
        : height !== undefined ? height * h / pixelHeight / group.h : 1
      const layers = scaleGroup(scene, group, grips[4], group.w * (ratio - 1), group.h * (ratio - 1))
      if (layers) change({ layers })
      return
    }
    const dw = width === undefined ? 0 : (width * w) / pixelWidth - item.w
    const dh = height === undefined ? 0 : (height * h) / pixelHeight - item.h
    const grip = width === undefined ? grips[5] : height === undefined ? grips[3] : grips[4]
    patch(sizeFromGrip(item, grip, dw, dh, w, h))
  }
  const ink = l ? inkAt(l, lang, editing ? range[0] : -1) : {}
  const apply = (props: Emphasis) => {
    if (!l || l.locked || !item) return
    const a = editing ? range : [0, 0]
    const next = mark(l, lang, item.raw.length, a[0], a[1], props)
    if ((next.runs?.[lang]?.length ?? 0) > 256)
      return notify('This text has reached its formatting limit.')
    patch(next)
  }
  const [from, to] = editing ? range : fieldRange
  const words = from < to && !!item && to <= item.raw.length
  function applyLetters(props: Emphasis) {
    if (!item?.raw || !l || l.locked) return
    const next = mark(l, lang, item.raw.length, words ? from : 0, words ? to : item.raw.length, props)
    if ((next.runs?.[lang]?.length ?? 0) > 256)
      return notify('This text has reached its formatting limit.')
    patch(next)
  }
  function convert(mode: LetterCase) {
    if (!l || l.locked || !item?.raw) return
    const result = letterCase(p, l, lang, words ? from : 0, words ? to : 0, mode)
    if (!result) return notify('Shorten this text before changing case.')
    if (words) (editing ? setRange : setFieldRange)([from, result.end])
    change(result.patch, true, editing ? session : undefined)
  }
  const letters = item && l?.kind === 'text' && !!item.raw && (
    <LetterTools style={inkAt(l, lang, words ? from : 0)} ink={item.ink} selection={words}
      apply={applyLetters} convert={convert} fr={lang === 'fr'} />
  )
  function active(key: MarkKey) {
    return ink[key] ?? (key === 'bold' && !!item?.bold)
  }
  const formatKey = (key: MarkKey) => apply({ [key]: !active(key) })
  const remaining = 64 - stack(p).length
  function insertLayers(added: Layer[], label: string, target?: Layer): boolean {
    if (!requireLayers(added,rights))return false
    if (!added.length || added.length > remaining) {
      notify(fr ? 'La page peut contenir 64 calques au maximum.' : 'A page can contain up to 64 layers.')
      return false
    }
    const parent = target ? layerGroup(scene, target, target.folderId) : group
    if (parent?.locked || (target && !parent)) {
      notify(fr ? 'Déverrouillez le groupe avant cet ajout.' : 'Unlock the group before inserting.')
      return false
    }
    // A single shape is a direct child. Compositions keep one wrapper and
    // their nested roles. Explicit containers grow to fit the new children.
    let inserted: Layer[]
    try {
      inserted = !target && added.length===1 && !added[0].folderId && !added[0].libraryPack
        ? added : groupInsert(added, label, target)
      if (!target && activeFolder && p.containers?.some(c=>c.id===activeFolder)) {
        const path=containerPaths(p).get(activeFolder)!
        inserted=inserted.map(l=>withPath(l,[...path,...pathOf(l)]))
        if(inserted.some(l=>pathOf(l).length>maxDepth))throw Error()
      } else if (parent && !target) {
        const prefix = pathOf(parent.layer)
        if (inserted.some(l => pathOf(l).length + prefix.length > maxDepth)) throw Error()
        const fitted = fitIntoGroup(compose({ ...p, layers: inserted }, format, lang), parent)
        if (!fitted || fitted.length !== inserted.length) {
          notify(fr ? 'Agrandissez le groupe pour cet ajout.' : 'Enlarge the selected group before inserting.')
          return false
        }
        inserted = fitted.map(l => withPath(l, [...prefix, ...pathOf(l)]))
      }
    } catch {
      notify(fr ? 'Limite de huit niveaux de groupes.' : 'You can nest groups up to eight levels deep.')
      return false
    }
    change({ layers: [...stack(p), ...inserted] })
    const last = inserted.at(-1)!
    if (inserted.length === 1) select(last.id, last.kind === 'text', true)
    else selectGroup(last.id, pathOf(last)[parent ? pathOf(parent.layer).length : emptyPath?.length??0].id)
    return true
  }
  function add(kind: Layer['kind'], src?: string) {
    if (stack(p).length >= 64) return notify('This page already has 64 layers.')
    const libraryItem=kind==='box'||kind==='ellipse'||kind==='line'?'shape.'+kind:undefined
    if(libraryItem&&!rights.requireAccess(libraryItem))return
    const text = kind === 'text'
    const layer: Layer = {
      id: id(),
      kind,
      name: labels[kind],libraryItem,
      x: text ? 0.09 : 0.33,
      y: text ? 0.68 : 0.36,
      // Free text starts fitted to its measured glyphs. Authored templates
      // and presets still retain their explicit fixed-width frames.
      w: text ? undefined : 0.34,
      h: kind === 'line' ? 0.005 : kind === 'ellipse' ? Math.min(0.31, (0.34 * w) / h) : 0.2,
      ...(text ? { en: 'Your text here', fr: 'Votre texte ici', size: 52, bold: true } : {}),
      ...(src ? { photo: src } : {}),
    }
    if (insertLayers([layer], labels[kind])) closePanel(true)
  }
  async function insert(file: File) {
    try {
      add('image', await photo(file, 'layer'))
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Cannot read image.')
    }
  }
  const layerTools = useLayerActions({
    p,
    scene,
    selection,
    select,
    change,
    notify,
    disabled: inactive || editing || cropping,
    single,
    selectedFolder: activeFolder,
    multi:multiIds,selectMany:overlays?selectMany:undefined,
    fr,
  })
  const { duplicate, remove, reorder } = layerTools
  function position(it: Pick<Item, 'w' | 'h'>, x: number, y: number, sticky = false) {
    const sx = sticky && Math.abs(x + it.w / 2 - w / 2) < 8 / scale,
      sy = sticky && Math.abs(y + it.h / 2 - h / 2) < 8 / scale
    guide(sx ? .5 : undefined,sy ? .5 : undefined)
    return {
      x: clamp(sx ? 0.5 - it.w / (2 * w) : x / w, 0, 1 - it.w / w),
      y: clamp(sy ? 0.5 - it.h / (2 * h) : y / h, 0, 1 - it.h / h),
    }
  }
  function grab(e: React.PointerEvent<HTMLElement>, it: Item, resize?: Grip) {
    e.stopPropagation()
    if (!e.isPrimary || e.button !== 0 || preview.current) return
    if(overlays&&!resize&&(e.ctrlKey||e.metaKey)){
      e.preventDefault()
      extend(it.l.id,e.shiftKey)
      return
    }
    const movingSet=multiple&&multiIds?.has(it.l.id)
    if(it.l.locked||(movingSet&&(inFlow||multi.some(it=>it.l.locked||it.l.hidden))))return
    const target = group && inFolder(it.l, group.layer.folderId!) ? group.layer.folderId : undefined
    const member = !!movingSet || (single && selection === it.l.id) || (!target && solo(it.l.id))
    const startGroup = member ? undefined : layerGroup(scene, it.l, target)
    if (!movingSet&&(it.l.id !== selection || (!typing && !cropping))) select(it.l.id, false, member, target)
    if (startGroup?.locked) return
    if (typing && selection === it.l.id && !resize) return
    if (resize) type(false)
    e.currentTarget.setPointerCapture(e.pointerId)
    const bounds = feathering && selection === it.l.id ? e.currentTarget.getBoundingClientRect() : null
    drag.current = {
      multiple:movingSet?multi:undefined,
      fade: bounds ? {
        dx: (e.clientX - bounds.left - bounds.width / 2) / scale,
        dy: (e.clientY - bounds.top - bounds.height / 2) / scale,
        endpoint: (e.target as HTMLElement).dataset.endpoint,
      } : undefined,
      x: e.clientX,
      y: e.clientY,
      start: it,
      initial: scene,
      group: startGroup,
      resize,
      pointer: e.pointerId,
      dragged: false,
      scale,
      editOnRelease: (selection === it.l.id ||
        (!selection && it.l.field === 'title' && !it.raw && !p.layers?.length && p.style === 12)) &&
        !resize && !cropping &&
        (e.pointerType === 'touch' || (!startGroup && it.l.kind === 'text' && !it.raw)),
    }
  }
  function startRotation(e: React.PointerEvent<HTMLButtonElement>, it: Item) {
    e.stopPropagation()
    if (!e.isPrimary || e.button !== 0 || drag.current || preview.current) return
    const frame = e.currentTarget.parentElement!.getBoundingClientRect()
    const x = frame.left + frame.width / 2, y = frame.top + frame.height / 2
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = {
      pivot: { x, y, start: Math.atan2(e.clientY - y, e.clientX - x) },
      x: e.clientX, y: e.clientY, start: it, initial: scene, scale,
      pointer: e.pointerId, dragged: false, editOnRelease: false,
    }
  }
  function move(e: React.PointerEvent) {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    const dx = (e.clientX - d.x) / d.scale,
      dy = (e.clientY - d.y) / d.scale
    if (!d.dragged && Math.abs(dx) + Math.abs(dy) < 3 / d.scale) return
    const it = d.start
    if (cropping) {
      if (d.fade) {
        const f = it.l.feather
        const { endpoint } = d.fade
        const from = photoPoint(it, d.fade.dx, d.fade.dy)
        const to = photoPoint(it, d.fade.dx + dx, d.fade.dy + dy)
        const start = endpoint === 'end' && f ? f : endpoint === 'start' ? to : from
        const end = endpoint === 'start' && f ? { x: f.toX, y: f.toY } : to
        if (start.x === end.x && start.y === end.y) return
        patch({ feather: {
          x: start.x, y: start.y, toX: end.x, toY: end.y, strength: f?.strength ?? 1,
        } })
      } else if (d.resize) patch(dragTrim(it, d.resize, dx, dy, w, h))
      else if (original.current) patch(panCrop(it, original.current, dx, dy))
    } else {
      // Derive every frame from the gesture start. A slow decode can never
      // change the endpoint or make the next movement compound the last.
      let layers: Layer[] | undefined
      if (d.pivot) {
        const { x, y, start } = d.pivot
        if (Math.hypot(e.clientX - x, e.clientY - y) < 2) return
        const delta = Math.atan2(e.clientY - y, e.clientX - x) - start
        const step = e.shiftKey ? 15 : 1
        const degrees = Math.round(((it.l.angle ?? 0) + delta * 180 / Math.PI) / step) * step
        layers = update(p, it.l, { angle: ((degrees + 900) % 360) - 180 }).layers
      } else if (d.resize) {
        layers = d.group ? scaleGroup(d.initial,d.group,d.resize,dx,dy)
          : update(p,it.l,dragSize(it,d.resize,dx,dy,w,h,e.shiftKey)).layers
      } else if(d.multiple){
        layers=shiftSelection(d.initial,d.multiple,dx,dy)
      } else {
        const box = d.group ?? it
        let target=position(box,box.x+dx,box.y+dy,!overlays&&!e.altKey)
        if(overlays?.snap&&!e.altKey){
          const others=d.initial.items.filter(({l})=>!l.hidden&&l.id!==it.l.id&&
            !(d.group&&inFolder(l,d.group.layer.folderId!)))
          const {x,y}=snapPosition({x:box.x+dx,y:box.y+dy,w:box.w,h:box.h},others,w,h,d.scale,overlays)
          target=position(box,x.position,y.position)
          guide(x.marker,y.marker)
        }
        layers = moveFolder(p,d.initial,it,{
          x:target.x+(it.x-box.x)/w, y:target.y+(it.y-box.y)/h,
        },!d.group,d.group).layers
      }
      if (!layers || (!d.dragged && layers===stack(p))) return
      if (board?.current) {
        // Drop the queued full-size render and its spare backing store
        // before allocating a gesture buffer. Release or cancel repaints it.
        if (!preview.current) onPreviewStart?.()
        preview.current ??= dragPreview(e.currentTarget as HTMLDivElement,board.current,p,format,lang,
          d.initial,it.l.id,d.group?.layer.folderId,d.scale,
          ()=>notify(fr?'Aperçu indisponible':'Could not preview this movement.'), !!d.resize || !!d.pivot,!!d.multiple)
        preview.current.update(layers)
      } else change({layers}, !d.dragged)
    }
    d.dragged = true
  }
  function release(e: React.PointerEvent) {
    const d = drag.current
    if (d && d.pointer !== e.pointerId) return
    if (preview.current) {
      finishPreview(e.type === 'pointerup')
      return
    }
    if (e.type === 'pointerup' && d?.fade && !d.dragged && !d.fade.endpoint) {
      const { x, y } = photoPoint(d.start, d.fade.dx, d.fade.dy)
      const t = d.start.l.trim
      const left = t?.left ?? 0, right = 1 - (t?.right ?? 0)
      const toX = x < (left + right) / 2 ? right : left
      patch({ feather: { x, y, toX, toY: y, strength: d.start.l.feather?.strength ?? 1 } })
    }
    if (e.type === 'pointerup' && d?.editOnRelease && !d.dragged) {
      if (d.start.l.kind === 'image') beginCrop()
      else if (d.start.l.kind === 'text') select(d.start.l.id, true)
      else if (d.group) selectMember(d.start.l.id)
    }
    drag.current = null
    guide()
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        document.querySelector('dialog[open]') ||
        inactive ||
        e.defaultPrevented ||
        e.altKey ||
        !item ||
        !l
      )
        return
      const el = e.target as HTMLElement
      if (preview.current) {
        if (e.key==='Escape') {
          e.preventDefault()
          finishPreview(false)
        }
        return
      }
      if (cropping && e.key === 'Escape') {
        e.preventDefault()
        stopCrop(true)
        return
      }
      if (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return
      if (e.key === 'Escape') {
        if (editing) cancel()
        else if (single && l.folderId) selectGroup(l.id, l.folderId)
        else if (group?.layer.ancestors?.length) selectGroup(l.id, group.layer.ancestors.at(-1)!.id)
        else reset()
        return
      }
      // Leave Enter on disclosure controls and links to their native action.
      // A text layer can remain selected while focus moves to the outline.
      if (e.key === 'Enter' && el.closest?.('summary, button, a[href], [role="button"]')) return
      if (l.locked || editing || group?.locked) return
      const step = e.shiftKey ? 10 : 1
      if (cropping) {
        if (e.key === 'Enter') stopCrop()
        else if (e.key.startsWith('Arrow') && original.current) {
          const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
          const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
          const deltaX = (step * dx * w) / pixelWidth
          const deltaY = (step * dy * h) / pixelHeight
          if (feathering) patch({ feather: nudgeFeather(item, deltaX, deltaY) })
          else patch(panCrop(item, original.current, deltaX, deltaY))
        } else return
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        remove()
      } else if (e.key === 'Enter' && l.kind === 'text') select(l.id, true)
      else if (e.key.startsWith('Arrow')) {
        const x = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
        const y = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
        if(multiple){
          if(!inFlow&&!multi.some(it=>it.l.locked||it.l.hidden))
            change({layers:shiftSelection(scene,multi,step*x*w/pixelWidth,step*y*h/pixelHeight)})
        }else translate(item, {
          x: item.x / w + (step * x) / pixelWidth,
          y: item.y / h + (step * y) / pixelHeight,
        })
      } else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const overlay = (
    <>
      <div
        className="layer-surface"
        style={{ width: w, height: h, transform: 'scale(' + scale + ')' }}
        onPointerDown={()=>{if(!cropping)reset()}}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={e=>{if(preview.current)release(e)}}
      >
        {isolateCropPreview&&cropping&&!feathering&&!cropPageContext&&item&&cropSource&&
          cropSource.url===item.l.photo&&<CropSourcePreview item={item} source={cropSource.image}
            pageWidth={w} pageHeight={h} scale={scale}/>}
        {scene.items.map((it) => {
          const obj = it.l,
            active = obj.id === selection
          if (
            (cropContextAvailable&&!active) ||
            obj.hidden ||
            (obj.kind === 'brand' && p.logo === 'none') ||
            (!it.raw && obj.kind === 'text' && !active)
          )
            return null
          const prompt = active && !editing && !group && !obj.locked && obj.kind === 'text' && !it.raw
            ? emptyTextPrompt(obj.field, fr) : undefined
          const edit = () => {
            if (obj.locked) return
            if (obj.kind === 'image' && active) beginCrop()
            else select(obj.id, obj.kind === 'text', true)
          }
          return (
            <div
              key={obj.id}
              data-layer={obj.id}
              data-text-prompt={prompt && it.h * scale >= 18 && it.w * scale >= 130 ? prompt : undefined}
              title={prompt}
              aria-description={prompt}
              tabIndex={obj.locked ? -1 : 0}
              role="group"
              aria-label={obj.name ?? labels[obj.kind]}
              className={
                'hit ' +
                (active ? 'picked ' : '') +
                (multiIds?.has(obj.id)?'multi-picked ':'') +
                (active && cropping ? (feathering ? 'feather-frame ' : 'crop-frame ') : '') +
                (group && inFolder(obj, group.layer.folderId!) ? 'folder-peer ' : '') +
                (obj.locked ? 'frozen' : '')
              }
              style={{
                left: it.x,
                top: it.y,
                width: it.w,
                height: it.h,
                transform: 'rotate(' + (obj.angle ?? 0) + 'deg)',
                zIndex: active && (editing || cropping || prompt) ? 100 : undefined,
                fontSize: prompt && scale ? 14 / scale : undefined,
              }}
              onPointerDown={(e) => grab(e, it)}
              onDoubleClick={(e) => {
                if (e.target === e.currentTarget) edit()
              }}
              onKeyDown={(e) => {
                if (e.target === e.currentTarget && e.key === 'Enter') {
                  e.preventDefault()
                  edit()
                }
              }}
              onFocus={(e) => {
                if (e.target === e.currentTarget && !active && !multiIds?.has(obj.id)) select(obj.id)
              }}
            >
              {active && feathering && <FeatherGuide item={it} scale={scale} />}
              {active && editing && (
                <Inline
                  item={it}
                  lang={lang}
                  range={range}
                  setRange={setRange}
                  cancel={cancel}
                  finish={() => type(false)}
                  format={formatKey}
                  write={(v) => change(revise(p, obj, lang, v), true, session)}
                />
              )}
            </div>
          )
        })}
        {item && handles && l && !editing && !feathering && (group || (!l.locked && !l.hidden)) && (
          <div
            className={'grip-frame' + (group ? ' group-frame' : '')}
            data-group={group?.layer.folderId}
            style={{
              left: handles.x,
              top: handles.y,
              width: handles.w,
              height: handles.h,
              transform: 'rotate(' + angle + 'deg)',
              outlineWidth: group ? 1.5 / scale : undefined,
            }}
          >
            {!group && !cropping && (
              <button
                type="button"
                className="rotate-layer"
                title={fr ? 'Faire pivoter le calque' : 'Rotate layer'}
                style={{
                  top: -Math.max(0, 17 / scale - handles.h / 2) - 28 / scale,
                  transform: 'translate(-50%, -50%) scale(' + 1 / scale + ')',
                }}
                onPointerDown={e => startRotation(e, item)}
                onClick={e => {
                  // Keyboard and assistive activation; pointer dragging already committed on release.
                  if (!e.detail) patch({ angle: ((angle + 195) % 360) - 180 })
                }}
                onKeyDown={e => {
                  const direction = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1
                    : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : 0
                  if (!direction && e.key !== 'Home') return
                  e.preventDefault()
                  patch({ angle: direction ? ((angle + 540 + direction * (e.shiftKey ? 15 : 1)) % 360) - 180 : 0 })
                }}
              >
                <RotateCw size={14} aria-hidden />
              </button>
            )}
            {!group?.locked && (cropping ? Object.values(cropSides) : grips).map((grip) => {
              const [direction, sx, sy, label] = grip
              // Keep targets reachable on thin lines and through editor zoom.
              const ox = Math.max(0, 17 / scale - handles.w / 2)
              const oy = Math.max(0, 17 / scale - handles.h / 2)
              const gripName = cropping ? 'Crop ' + label
                : group ? (fr ? 'Redimensionner le groupe ' + direction : 'Resize group ' + label)
                : 'Resize ' + label
              return (
                <button
                  key={direction}
                  type="button"
                  title={direction === 'se' && !cropping && !group ? 'Resize layer' : gripName}
                  aria-label={gripName}
                  aria-description={!cropping&&!group&&l.kind==='text'&&sy===0
                    ?(fr?'Ajuster la largeur du texte. Maj-glisser pour redimensionner les caractères.':'Change text box width. Shift-drag to scale the type.')
                    :undefined}
                  data-grip={direction}
                  className={'anchor resize-anchor' + (cropping ? ' trim-anchor' : '')}
                  style={{
                    left: (handles.w * (1 + sx)) / 2 + sx * ox,
                    top: (handles.h * (1 + sy)) / 2 + sy * oy,
                    transform: 'translate(-50%, -50%) scale(' + 1 / scale + ')',
                    cursor: cursorFor(grip, angle),
                  }}
                  onPointerDown={(e) => grab(e, item, grip)}
                  onKeyDown={(e) => {
                    if (!e.key.startsWith('Arrow')) return
                    e.preventDefault()
                    const step = e.shiftKey ? 10 : 1
                    const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
                    const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
                    if (group) {
                      const layers = scaleGroup(scene, group, grip, step * dx * w / pixelWidth, step * dy * h / pixelHeight)
                      if (layers) change({ layers })
                      return
                    }
                    patch(
                      (cropping ? dragTrim : dragSize)(
                        item,
                        grip,
                        (step * dx * w) / pixelWidth,
                        (step * dy * h) / pixelHeight,
                        w,
                        h,
                      ),
                    )
                  }}
                />
              )
            })}
          </div>
        )}
        {guides && <div className="safe-guide" style={{inset:guideInset(platform,format)}} />}
        <div ref={vertical} hidden className="snap vertical" />
        <div ref={horizontal} hidden className="snap horizontal" />
      </div>
      {cropping && item && l && (
        <PhotoBar
          fr={fr}
          pixelWidth={pixelWidth}
          host={frame.current?.closest('.pe-centre')}
          item={item}
          feathering={feathering}
          pageContext={cropContextAvailable?cropPageContext:undefined}
          togglePageContext={()=>showCropPageContext(v=>!v)}
          patch={patch}
          reset={() => patch(feathering ? { feather: undefined } : resetCrop(item, w, h))}
          finish={stopCrop}
        />
      )}
    </>
  )
  const localImage=useRef<HTMLInputElement>(null)
  const shapes = (
    <div className="object-panel">
      <small className="pe-layer-capacity" role="status">
        <b>{fr?'Formes':'Shapes'}</b>{64 - remaining} / 64 {fr ? 'calques' : 'layers'}
      </small>
      <div className="add-grid">
        {(['box', 'ellipse', 'line'] as const).map((k) => {
          const Icon = icons[k]
          return (
            <button key={k} data-access={'shape.'+k} disabled={!remaining || group?.locked} title={'Add ' + labels[k].toLowerCase()} onClick={() => add(k)}>
              <Icon />
              {fr&&k==='line'?'Ligne':labels[k]}
            </button>
          )
        })}
      </div>
    </div>
  )
  const upload = (
    <div className="object-panel">
      <button type="button" className="ss-place-image" disabled={!remaining || group?.locked} onClick={()=>localImage.current?.click()}>
        <ImagePlus />{fr?'Importer une image':'Upload image'}
      </button>
        <input
          ref={localImage} hidden
          disabled={!remaining || group?.locked}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void insert(f)
            e.target.value = ''
          }}
        />
    </div>
  )
  const layerList = (
    <div className="layer-list">
      <small>
        Top to bottom · {scene.items.filter((it) => it.l.kind !== 'brand' || p.logo !== 'none').length}{' '}
        layers
      </small>
      {scene.items
        .slice()
        .reverse()
        .map(({ l: obj, raw }) => {
          if (obj.kind === 'brand' && p.logo === 'none') return null
          const Icon = icons[obj.kind]
          const name = obj.name ?? labels[obj.kind]
          return (
            <div key={obj.id} className={'layer-row ' + (obj.id === selection ? 'is-selected' : '')}>
              <button
                className="pick"
                title={'Select ' + name}
                onClick={() => {
                  select(obj.id)
                  closePanel()
                }}
              >
                <Icon />
                <span>{obj.kind === 'text' ? raw || name : name}</span>
              </button>
              <button
                title={(obj.locked ? 'Unlock ' : 'Lock ') + name}
                onClick={() => {
                  change(update(p, obj, { locked: !obj.locked }))
                  type(false)
                }}
              >
                {obj.locked ? <LockKeyhole /> : <LockKeyholeOpen />}
              </button>
              <button
                title={(obj.hidden ? 'Show ' : 'Hide ') + name}
                onClick={() => {
                  change(update(p, obj, { hidden: !obj.hidden }))
                  type(false)
                }}
              >
                {obj.hidden ? <EyeOff /> : <Eye />}
              </button>
            </div>
          )
        })}
    </div>
  )
  function num(
    label: string,
    value: number,
    min: number,
    max: number,
    fn: (n: number) => void,
    step = 1,
  ) {
    return (
      <label className="num" key={label}>
        <span>{label}</span>
        <Numeric name={label} n={value} min={min} max={max} step={step} onChange={fn} />
      </label>
    )
  }
  const colour =
    item && l && l.kind !== 'brand' && l.kind !== 'image' ? (
      <label className="color" title="Colour">
        <input data-access="layer.ink"
          aria-label="Layer colour"
          type="color"
          value={ink.ink ?? item.ink}
          onChange={(e) => apply({ ink: e.target.value })}
        />
      </label>
    ) : null
  const alignment =
    item && l?.kind === 'text'
      ? (['left', 'center', 'right'] as const).map((dir, i) => {
          const Icon = [AlignLeft, AlignCenter, AlignRight][i]
          return (
            <button
              onMouseDown={(e) => e.preventDefault()}
              key={dir}
              title={'Align ' + dir}
              aria-pressed={item.align === dir}
              onClick={() => patch({ align: dir })}
            >
              <Icon />
            </button>
          )
        })
      : null
  const emphasis = (
    <>
      {' '}
      {(['bold', 'italic', 'underline'] as const).map((key, i) => {
        const Icon = [Bold, Italic, Underline][i]
        return (
          <button
            key={key}
            aria-pressed={active(key)}
            title={key[0].toUpperCase() + key.slice(1)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => formatKey(key)}
          >
            <Icon />
          </button>
        )
      })}
    </>
  )
  const inlineTools =
    editing && item && w * scale >= 260 && h * scale >= 146 ? (
      <div
        className="inline-tools"
        role="toolbar"
        aria-label="Format selected words"
        style={{
          left: Math.min(Math.max(6, item.x * scale), w * scale - 282),
          top:
            item.y * scale >= 58
              ? item.y * scale - 52
              : Math.min((item.y + item.h) * scale + 8, h * scale - 48),
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {emphasis}
        {colour}
        <button title="Cancel edits" aria-label="Cancel edits" onClick={cancel}>
          <X />
        </button>
        <button title="Finish editing" onClick={() => type(false)}>
          <Check /> Done
        </button>
      </div>
    ) : null
  const fontSize = item ? num('Font size', item.nominal, 8, 400, (n) => patch({ size: n })) : null
  const bar =
    selected && l && item ? (
      <div className="context-bar" role="toolbar" aria-label="Selection tools">
        {l.locked || l.hidden ? (
          <button onClick={() => patch({ hidden: false, locked: false })}>
            <LockKeyhole />
            Unlock and show
          </button>
        ) : (
          <>
            {l.kind === 'text' && (
              <>
                {!inlineTools && editing && (
                  <button title="Cancel edits" aria-label="Cancel edits" onClick={cancel}>
                    <X />
                  </button>
                )}
                {!inlineTools && (
                  <button
                    title={editing ? 'Finish editing' : 'Edit on canvas'}
                    onClick={() => {
                      type(!editing)
                      setRange(emptyRange)
                    }}
                  >
                    {editing ? <Check /> : <Pencil />}
                  </button>
                )}
                <FontPicker compact label="Font family" value={item.face} onChange={face => patch({ face })} />
                {fontSize}
                {!inlineTools && emphasis}
              </>
            )}
            {!inlineTools && colour}
            {alignment}
            {l.kind !== 'text' && (
              <>
                <button data-access="action.canvas.lower_layer" title="Lower layer" disabled={!z} onClick={() => reorder(-1)}>
                  <ArrowDown />
                </button>
                <button data-access="action.canvas.raise_layer"
                  title="Raise layer"
                  disabled={z === scene.items.length - 1}
                  onClick={() => reorder(1)}
                >
                  <ArrowUp />
                </button>
              </>
            )}
            <button title="Duplicate object" onClick={duplicate}>
              <Copy />
            </button>
            <button title="Remove object" onClick={remove}>
              <Trash2 />
            </button>
          </>
        )}
        <button className="settings-button" title="Object settings" onClick={() => setSheet(!sheet)}>
          <Settings2 />
        </button>
        <button title="Deselect" onClick={reset}>
          {editing ? 'Deselect' : 'Done'}
        </button>
      </div>
    ) : null
  const inspector =
    selected && l && item ? (
      <div className="inspector">
        <div className="section">
          <h2>{l.name ?? labels[l.kind]}</h2>
          <button
            title={l.locked ? 'Unlock selected object' : 'Lock selected object'}
            onClick={() => {
              patch({ locked: !l.locked })
              type(false)
            }}
          >
            {l.locked ? <LockKeyhole /> : <LockKeyholeOpen />}
          </button>
        </div>
        {l.hidden && (
          <button className="lineBtn" onClick={() => patch({ hidden: false })}>
            <Eye />
            Show layer
          </button>
        )}
        <fieldset disabled={l.locked}>
          {l.kind === 'image' && (
            <>
              <label className="lineBtn">
                <ImagePlus /> Replace image
                <input
                  aria-label="Replace image"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (!file) return
                    try {
                      patch({ photo: await photo(file, 'layer') })
                    } catch (e) {
                      notify(e instanceof Error ? e.message : 'Cannot open image')
                    }
                  }}
                />
              </label>
              <div className="eyebrow">Image crop</div>
              <div className="pair">
                {num('Horizontal %', (l.cropX ?? 0.5) * 100, 0, 100, (n) => patch({ cropX: n / 100 }))}
                {num('Vertical %', (l.cropY ?? 0.5) * 100, 0, 100, (n) => patch({ cropY: n / 100 }))}
              </div>
              <label className="range">
                Zoom · {Math.round((l.zoom ?? 1) * 100)}%
                <input data-access="action.canvas.image_zoom"
                  aria-label="Image zoom"
                  type="range"
                  min={100}
                  max={400}
                  value={Math.round((l.zoom ?? 1) * 100)}
                  onChange={(e) => patch({ zoom: Number(e.target.value) / 100 })}
                />
              </label>
              <button data-access="action.canvas.centre_and_fit_image" className="reset-layer" onClick={() => patch(resetCrop(item, w, h))}>
                Centre and fit image
              </button>
            </>
          )}
          {l.kind === 'text' && (
            <>
              <textarea
                aria-label="Selected text"
                rows={3}
                value={item.raw}
                onFocus={() => {
                  type(false)
                  setRange(emptyRange)
                }}
                maxLength={4000}
                onSelect={(e) => setFieldRange([e.currentTarget.selectionStart, e.currentTarget.selectionEnd])}
                onChange={(e) => change(revise(p, l, lang, e.target.value))}
              />
              {letters}
              <div className="eyebrow">Typography</div>
              <div className="pair">
                {num('Line height', item.leading, 0.8, 2.5, (n) => patch({ leading: n }), 0.05)}
                {num('Tracking', item.tracking, -24, 24, (n) => patch({ tracking: n }), 0.5)}
              </div>
            </>
          )}
          {colour && (
            <div className="ink-row">
              <code>{(ink.ink ?? item.ink).toUpperCase()}</code>
              {(p.brand
                ? [...new Set([p.brand.accent, p.brand.paper, p.brand.ink, '#FFFFFF', '#111722'])]
                : [...Object.values(accents), '#FFFFFF', '#111722']
              ).map((col) => (
                <button
                  key={col}
                  title={'Apply ' + col}
                  style={{ background: col }}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => apply({ ink: col })}
                />
              ))}
            </div>
          )}
          <div className="eyebrow">
            Position & size <span>px</span>
          </div>
          <div className="pair">
            {num('X', (item.x / w) * pixelWidth, 0, pixelWidth, (n) =>
              patch({ x: n / pixelWidth }),
            )}
            {num('Y', (item.y / h) * pixelHeight, 0, pixelHeight, (n) =>
              patch({ y: n / pixelHeight }),
            )}
            {num('Width', (item.w / w) * pixelWidth, Math.ceil(0.01 * pixelWidth), pixelWidth, (n) =>
              resize(n),
            )}
            {num(
              'Height',
              (item.h / h) * pixelHeight,
              Math.ceil(0.001 * pixelHeight),
              pixelHeight,
              (n) => resize(undefined, n),
            )}
            {num('Rotation °', l.angle ?? 0, -180, 180, (n) => patch({ angle: n }))}
            {num('Opacity %', (l.opacity ?? 1) * 100, 0, 100, (n) => patch({ opacity: n / 100 }))}
          </div>
          {l.kind === 'text' && (
            <div className="layer-order">
              <button data-access="action.canvas.move_down" title="Move down" disabled={!z} onClick={() => reorder(-1)}>
                <ArrowDown /> Lower
              </button>
              <button data-access="action.canvas.move_up" title="Move up" disabled={z === scene.items.length - 1} onClick={() => reorder(1)}>
                <ArrowUp /> Raise
              </button>
            </div>
          )}
          {l.field && !p.edition && (
            <button
              className="reset-layer"
              onClick={() => patch({ x: undefined, y: undefined, w: undefined, angle: 0 })}
            >
              Reset position
            </button>
          )}
        </fieldset>
      </div>
    ) : null
  return {
    preview,
    paintTarget,
    showPaint,
    changePaint,
    pageBrand:p.brand,
    preparedScene: cropScene ?? (fontRevision ? scene : undefined),
    restoreFrame,
    selection,
    fr,
    group,
    activeFolder,
    selectMember,
    multi,multiple,inFlow,extend:overlays?extend:undefined,
    selectGroup,
    insertLayers,
    layoutGroup,
    reflowGroup,
    arrangeDiagram,
    insertPageLogo,
    placeGroup,
    pixelHeight,
    item,
    scene,
    pixelWidth,
    cropping,
    beginCrop,
    feathering,
    beginFeather,
    resize,
    autoWidth,
    layerTools,
    letters,
    words,
    applyLetters,
    selectedStyle: item && l ? inkAt(l,lang,words ? from : 0) : {},
    selectWords: (start:number,end:number) => {
      if (editing) type(false)
      setFieldRange([start,end])
    },
    ink,
    patch,
    apply,
    formatKey,
    active,
    add,
    remove,
    reorder,
    duplicate,
    z,
    cancel,
    finish: () => type(false),
    reset,
    editing,
    bar,
    layerList,
    shapes,upload,
    overlay,
    inlineTools,
    inspector,
    frame,
    scale,
    guides,
    select,
    insert,
    toggleGuides: () => overlays?overlays.update({safe:!guides}):toggle(!guides),
    addText: () => add('text'),
    floating:
      sheet && inspector ? (
        <div className="floating-settings">
          {inspector}
          <button className="gold" onClick={() => setSheet(false)}>
            Done
          </button>
        </div>
      ) : null,
  }
}

function Numeric({
  n,
  min,
  max,
  step,
  name,
  onChange,
}: {
  n: number
  min: number
  max: number
  step: number
  name: string
  onChange: (v: number) => void
}) {
  const output = String(step === 1 ? Math.round(n) : Number(n.toFixed(2)))
  const [text, set] = useState(output)
  useEffect(() => set(output), [output])
  const commit = () => {
    if (!text || !Number.isFinite(Number(text))) return set(output)
    const value = clamp(Number(text), min, max)
    if (value !== Number(output)) onChange(value)
    set(output)
  }
  return (
    <input
      type="number"
      aria-label={name}
      min={min}
      max={max}
      step={step}
      value={text}
      onChange={(e) => set(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === 'Escape') {
          // Committing returns focus to the text. Never insert the same Enter there.
          e.preventDefault()
          e.stopPropagation()
        }
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') set(output)
      }}
    />
  )
}
