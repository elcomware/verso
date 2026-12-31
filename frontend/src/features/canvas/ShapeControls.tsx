import { useRef, useState, type ReactNode } from 'react'
import { ArrowLeftRight, ChevronDown, Circle, Plus, Radius, RotateCw, Scan, Slash, Square, X } from 'lucide-react'
import { Num } from '../../ui/NumberField'
import { PaintField } from '../../ui/PaintField'
import { contrast, mix } from '../brand/brand'
import { canFinish, strokeStyles, textures as textureNames } from '../layers/properties'
import { fillPaint } from '../layers/selectionPaint'
import {
  equalSides, linePatch, markerScale, radiusOf, shapePatch, strokeColour, textureColour, toggleEdge,
} from '../layers/shape'
import type { Layer } from '../layers/layers'
import type { Item, Scene } from '../rendering/scene'
import './shapeControls.css'

type Props = {
  item: Item
  scene: Scene
  pixelHeight?: number
  patch: (change: Partial<Layer>, record?: boolean) => void
  fr: boolean
  palette: string[]
}

function Row({label, children}: {label: string; children: ReactNode}) {
  return <div className="pe-shape-value"><small>{label}</small>{children}</div>
}

function Choice({label, children, active, run}: {
  label: string; children: ReactNode; active: boolean; run: () => void
}) {
  return <button type="button" title={label} aria-label={label} aria-pressed={active} onClick={run}>
    {children}
  </button>
}

// Keep the palette and spectrum available without showing three full pickers
// at once for an object with a gradient, texture and stroke.
function Tone({name, value, palette, change}: {
  name: string; value: string; palette: string[]; change: (hex: string) => void
}) {
  const [open, show] = useState(false)
  return <>
    <Row label={name}>
      <button type="button" aria-expanded={open} aria-label={name + ' · ' + value.toUpperCase()}
        title={name} className="pe-shape-tone" onClick={() => show(!open)}>
        <i style={{ backgroundColor: value }}/>{value.toUpperCase()}<ChevronDown/>
      </button>
    </Row>
    {open && <PaintField name={name} value={value} palette={palette} change={change}/>}
  </>
}

function StrokeOptions({item: {l}, fr, patch}: Props) {
  const border = l.kind !== 'line'
  const width = l.strokeWidth || 2
  const name = fr ? (border ? 'Style du contour' : 'Style du trait') : (border ? 'Border style' : 'Line style')
  const clear = fr ? 'Aucun contour' : 'No border'
  return <Row label="Style">
    <div className="pe-shape-options" role="group" aria-label={name}>
      {border && <Choice label={clear} active={!l.strokeWidth} run={() => patch(shapePatch(l, {strokeWidth: 0}))}>
        <Slash/>
      </Choice>}
      {strokeStyles.map((style, i) => <Choice key={style}
        label={(fr ? ['Plein','Tirets','Pointillé'] : ['Solid','Dashed','Dotted'])[i]}
        active={(!border || !!l.strokeWidth) && (l.strokeStyle ?? 'solid') === style}
        run={() => patch({strokeStyle: style, ...(border ? {strokeWidth: width} : {})})}>
        <svg viewBox="0 0 24 14" aria-hidden="true">
          <path d="M2 7H22" stroke="currentColor" strokeWidth={i === 2 ? 2.6 : 2}
            strokeDasharray={['none','5 2.5','0 5'][i]} strokeLinecap={i === 2 ? 'round' : 'butt'}/>
        </svg>
      </Choice>)}
    </div>
  </Row>
}

function LineControls(props: Props) {
  const { item, scene, pixelHeight = scene.h, patch, fr } = props
  const { l } = item
  const pen=l.pen
  if(pen){
    const short=Math.min(item.w,item.h)
    return <Row label={fr?'Épaisseur':'Thickness'}>
      <Num text={fr?'Épaisseur du trait':'Stroke width'} caption={<span/>} unit="px" step={.5}
        value={pen.width*short} min={Math.min(.5,short)} max={short}
        change={px=>patch({pen:{...pen,width:Math.min(1,px/short)}})}/>
    </Row>
  }
  const span = pixelHeight / markerScale(l)
  const name = fr ? 'Épaisseur du trait' : 'Line thickness'
  return <>
    <Row label={fr ? 'Épaisseur' : 'Thickness'}>
      <Num text={name} caption={<span/>} unit="px" step={.5} value={item.h * span / scene.h}
        min={span * .001} max={span} change={px => patch(linePatch(item, scene.h, {}, px * scene.h / pixelHeight))}/>
    </Row>
    <StrokeOptions {...props}/>
    {(['lineStart','lineEnd'] as const).map((field, index) => {
      const label = fr ? ['Début','Fin'][index] : ['Start','End'][index]
      return <Row key={field} label={label}>
        <div role="group" aria-label={label} className="pe-shape-options">
          {(['flat','round','dot','arrow'] as const).map((cap, i) => {
            const title = fr ? ['Plat','Arrondi','Point','Flèche'][i] : ['Flat','Round','Dot','Arrow'][i]
            return <Choice key={cap} label={label+' · '+title} active={(l[field] ?? 'flat') === cap}
              run={() => patch(linePatch(item, scene.h, {[field]: cap}))}>
              <svg viewBox="0 0 24 14" aria-hidden="true" fill="currentColor" style={{transform: index ? '' : 'scaleX(-1)'}}>
                <path d={cap === 'arrow' ? 'M2 7H14' : 'M2 7H18'} stroke="currentColor" strokeWidth={i < 2 ? 4 : 2}/>
                {cap === 'round' && <circle cx={18} cy={7} r={2}/>}
                {cap === 'dot' && <circle cx={18} cy={7} r={4}/>}
                {cap === 'arrow' && <path d="M13 2L22 7L13 12Z"/>}
              </svg>
            </Choice>
          })}
        </div>
      </Row>
    })}
  </>
}

export function ShapeControls(props: Props) {
  const {item, scene, patch, fr} = props
  const {l} = item
  const radius = radiusOf(l)
  const equal = Math.abs(item.w - item.h) < .001
  const radiusLabel = fr ? 'Rayon des coins' : 'Corner radius'
  const drag = useRef(false)
  const stop = () => { drag.current = false }
  if (l.kind === 'line') return <LineControls {...props}/>
  return <>
    <div className="pe-shape-options" role="group" aria-label={fr ? 'Préréglages' : 'Shape presets'}>
      <Choice label={fr ? 'Carré' : 'Square'} active={equal && radius === 0}
        run={() => patch(equalSides(item, scene.w, scene.h, 0))}>
        <Square/>{fr ? 'Carré' : 'Square'}
      </Choice>
      <Choice label={fr ? 'Cercle' : 'Circle'} active={equal && radius === 50}
        run={() => patch(equalSides(item, scene.w, scene.h, 50))}>
        <Circle/>{fr ? 'Cercle' : 'Circle'}
      </Choice>
    </div>
    <Row label={radiusLabel}>
      <Num text={radiusLabel} caption={<Radius/>} min={0} max={50} unit="%" value={radius}
        change={cornerRadius => patch({cornerRadius})} />
      <input data-access="action.canvas.round_corners" type="range" aria-label={fr ? 'Arrondir les coins' : 'Round corners'} min={0} max={50} step={1}
        aria-valuetext={radius+'%'} value={radius} onPointerDown={stop}
        onPointerUp={stop} onPointerCancel={stop} onBlur={stop}
        onChange={e => {
          patch({cornerRadius: Number(e.target.value)}, !drag.current)
          drag.current = e.target.matches(':active')
        }}/>
    </Row>
  </>
}

export function BorderControls(props: Props) {
  const { item: { l, ink }, patch, fr, palette } = props
  const stroke = l.strokeWidth ?? 0
  const strokeLabel = fr ? 'Épaisseur du contour' : 'Border thickness'
  const edgeLabel = fr ? 'Côtés' : 'Edges'
  const edges = fr ? ['Tous les côtés','Haut','Droite','Bas','Gauche'] :
    ['All edges','Top edge','Right edge','Bottom edge','Left edge']
  return <>
    <Row label={fr ? 'Épaisseur' : 'Thickness'}>
      <Num text={strokeLabel} caption={<Square/>} min={0} max={50} step={.1} unit="%" value={stroke}
        change={strokeWidth => patch(shapePatch(l, {strokeWidth}))} />
    </Row>
    {!l.decoration && <StrokeOptions {...props}/>}
    {stroke > 0 && !l.decoration && <Row label={edgeLabel}>
      <div className="pe-shape-options" role="group" aria-label={edgeLabel}>
        {edges.map((name, i) => {
          const all = (l.strokeEdges ?? 15) === 15
          const bit = i ? 1 << (i - 1) : 0
          return <Choice key={name} label={name} active={i ? !all && !!((l.strokeEdges ?? 0) & bit) : all}
            run={() => patch({strokeEdges: i ? toggleEdge(l.strokeEdges, bit) : undefined})}>
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true">
              <rect x={3} y={3} width={14} height={14} opacity={i ? .4 : 1} strokeWidth={i ? 1 : 2}/>
              {i > 0 && <path d="M2 3H18" strokeWidth={2.5} transform={'rotate(' + (i - 1) * 90 + ' 10 10)'}/>}
            </svg>
          </Choice>
        })}
      </div>
    </Row>}
    {stroke > 0 && <Tone name={fr ? 'Couleur du contour' : 'Border colour'}
      value={strokeColour(l, ink)} palette={palette} change={strokeInk => patch({strokeInk})}/>}
    <button data-access="action.canvas.outline_only" type="button" className="pe-btn outline pe-shape-outline" aria-pressed={!!l.outlineOnly}
      onClick={() => patch(shapePatch(l, {outlineOnly: !l.outlineOnly}))}>
      <Scan/>{fr ? 'Contour seul' : 'Outline only'}
    </button>
  </>
}

const textures = [undefined,...textureNames] as const
export function FinishControls({item, patch, fr, palette}: Props) {
  const {l, ink} = item
  if (l.outlineOnly || !canFinish(l)) return null
  const gradient = l.gradientInk
  const angle = l.gradientAngle ?? 0
  const remove = fr ? 'Supprimer le dégradé' : 'Remove gradient'
  const reverse = fr ? 'Inverser le dégradé' : 'Reverse gradient'
  const strength = fr ? 'Opacité du motif' : 'Texture opacity'
  const names = fr ? ['Aucun','Points','Grille','Lignes','Diagonale','Croisé'] :
    ['None','Dots','Grid','Lines','Diagonal','Cross']
  const title = fr ? 'Motif' : 'Texture'
  const next = () => palette.find(hex => contrast(ink, hex) >= 2.5) ??
    mix(ink, contrast(ink, '#FFFFFF') >= 3 ? '#FFFFFF' : '#111722', .64)
  return <>
    {!gradient ? <button data-access="action.canvas.add_gradient" type="button" className="pe-btn pe-shape-add" onClick={() => patch({gradientInk: next()})}>
      <Plus/>{fr ? 'Ajouter un dégradé' : 'Add gradient'}
    </button> : <>
      <div className="pe-gradient-preview">
        <i aria-hidden="true" style={{background: 'linear-gradient('+(angle + 90)+'deg,'+ink+','+gradient+')'}}/>
        <button type="button" title={reverse} aria-label={reverse}
          onClick={() => patch({...fillPaint(item, gradient), gradientInk: ink})}><ArrowLeftRight/></button>
        <button type="button" title={remove} aria-label={remove}
          onClick={() => patch({gradientInk: undefined, gradientAngle: undefined})}><X/></button>
      </div>
      <Tone name={fr ? 'Couleur finale' : 'End colour'} value={gradient}
        change={gradientInk => patch({gradientInk})} palette={palette}/>
      <Row label="Angle">
        <Num text={fr ? 'Angle du dégradé' : 'Gradient angle'} caption={<RotateCw/>}
          min={-180} max={180} value={angle} unit="°" change={gradientAngle => patch({gradientAngle})}/>
      </Row>
    </>}
    <div className="pe-shape-textures" role="group" aria-label={title}>
      {textures.map((texture, i) => <Choice key={names[i]} label={title+' · '+names[i]} active={l.texture === texture}
        run={() => patch(texture ? {texture} : {texture: undefined, textureOpacity: undefined, textureInk: undefined})}>
        <i aria-hidden="true" className={texture ?? 'clear'}>{!texture && <Slash/>}</i>
        <span>{texture === 'diagonal' ? (fr ? 'Biais' : 'Slant') : names[i]}</span>
      </Choice>)}
    </div>
    {l.texture && <>
      <Tone name={fr ? 'Couleur du motif' : 'Texture colour'} value={textureColour(l, ink)}
        palette={palette} change={textureInk => patch({textureInk})}/>
      <Row label={strength}>
        <Num text={strength} caption={<span/>} unit="%" min={0} max={100} value={(l.textureOpacity ?? .35) * 100}
          change={percent => patch({textureOpacity: percent / 100})}/>
      </Row>
    </>}
  </>
}
