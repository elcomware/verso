import { ActionIcon } from '../../ui/ActionIcon'
import {PackActions} from '../video/PackActions'
import { usePolicy } from '../../app/Policy'
import { getMotionAccess, optionKey } from './motionAccess'
import { InspectorFold as Fold } from '../editor/InspectorFold'
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDown, ArrowUp, Clock3, Film, CornerUpLeft, Eraser, Hand, ListOrdered,
  Blend, MoveDiagonal, PenLine, RotateCcw, Sparkles, Spline, Timer, ZoomIn, type LucideIcon,
} from 'lucide-react'
import { Num } from '../../ui/NumberField'
import { ColourField, ValuePair } from '../canvas/LayerFields'
import type { Layer } from '../layers/layers'
import type { Page, Project } from '../projects/model'
import { validObjectMotion, type ObjectMotion } from './objectMotion'
import { timestamp } from './captions'
import { motionProblem, fittedMotion, extendedScene, startDrawing } from './fitMotion'
import { presenterConflict, timeline, motionKind } from './engine'
import { HandPicker } from './HandPicker'
import { ImportStrokes, MaskPad } from './MotionArt'
import './motionPanel.css'

type Props = {
  l: Layer
  workspaceKey?:string
  workspace?: 'animate' | 'doodle'
  fr: boolean
  patch: (value: Partial<Layer>) => void
  page: Page
  project: Project
  changePage?: (patch:Partial<Page>)=>void
}
type Edit = (change: Partial<ObjectMotion>) => void

const quickEffects = {
  doodle: [['draw_trace', PenLine], ['scribble_reveal', Spline], ['hand_place', Hand]],
  animate: [['fade', Blend], ['rise', ArrowUp], ['pop', Sparkles]],
} as const

function Choice<T extends string>({ access, label, value, options, choose }: {
  access: string
  label: string; value: T; options: Partial<Record<T, string>>; choose: (value: T) => void
}) {
  const rights=usePolicy()
  return <ValuePair label={label}>
    <select aria-label={label} value={value} onChange={e => {
      if(rights.requireAccess(optionKey(access,e.target.value)))choose(e.target.value as T)
    }}>
      {(Object.keys(options) as T[]).map(key => <option key={key} value={key} data-access={optionKey(access,key)}>{options[key]}</option>)}
    </select>
  </ValuePair>
}

function Toggle({ label, on, change, icon: Icon }: {
  label: string; on: boolean; change: (value: boolean) => void; icon: LucideIcon
}) {
  return <button type="button" className="om-switch" data-access={on?undefined:"motion.enabled"} aria-pressed={on}
    onClick={() => change(!on)}>
    <ActionIcon icon={Icon}/>{label}<i aria-hidden />
  </button>
}

function Field({ access, label, value, min = 0, max = 60000, step = 1, unit = 'ms', change }: {
  access:string; label: string; value: number; min?: number; max?: number; step?: number
  unit?: string; change: (n: number) => void
}) {
  const rights=usePolicy()
  function set(n:number) { if(rights.requireAccess(access))change(n) }
  if (unit === 'ms') return <div data-access={access}><small>{label}</small>
    <Num text={label} value={value/1000} min={min/1000} max={max/1000} step={.05} caption="s"
      change={seconds=>set(Math.round(seconds*1000))}/>
  </div>
  return <div data-access={access}><small>{label}</small>
    <Num text={label} value={value} min={min} max={max} step={step} caption={unit} change={set}/>
  </div>
}

// Only ask the renderer for geometry while this section is expanded. Bundled
// vector paths must not be decoded on every layer selection.
function StrokeSequence({ l, fr, edit }: { l: Layer; fr: boolean; edit: Edit }) {
  const d = l.motion!
  const t = (en: string, french: string) => fr ? french : en
  const [count, set] = useState(0)
  useEffect(() => {
    let active = true
    import('./strokePaths').then(({ countPaths }) => {
      if (active) set(countPaths(l))
    }).catch(() => { if (active) set(0) })
    return () => { active = false }
  }, [l.id, l.kind, l.elementId, d.paths, d.glyphPaths])
  if (!count) return null
  const indices = Array.from({ length: count }, (_, i) => i)
  const order = [...(d.strokeOrder ?? []).filter(i => i < count), ...indices.filter(i => !d.strokeOrder?.includes(i))]
  function move(i: number, delta: number) {
    const next = [...order]
    const j = i + delta
    next[i] = order[j]
    next[j] = order[i]
    edit({ strokeOrder: next })
  }
  return <div className="om-sequence">
    <div className="om-rows">
      {order.map((path, i) => {
        const name = t('Stroke ', 'Trait ') + (path + 1)
        const back = d.reversePaths?.includes(path) ?? false
        const reversed = back ? d.reversePaths!.filter(n => n !== path) : [...(d.reversePaths ?? []), path]
        const up = t('Move up', 'Monter') + ' · ' + name
        const down = t('Move down', 'Descendre') + ' · ' + name
        const reverse = t('Reverse', 'Inverser') + ' · ' + name
        return <div key={path}>
          <span>{name}</span>
          {count > 1 && <>
            <button type="button" data-access="motion.sequence" disabled={i === 0} aria-label={up} title={up} onClick={() => move(i,-1)}><ArrowUp/></button>
            <button type="button" data-access="motion.sequence" disabled={i === count - 1} aria-label={down} title={down} onClick={() => move(i,1)}><ArrowDown/></button>
          </>}
          <button type="button" data-access="motion.reverse" title={reverse} aria-label={reverse} aria-pressed={back}
            onClick={() => edit({reversePaths: reversed.length ? reversed : undefined})}>
            <CornerUpLeft/>
          </button>
        </div>
      })}
    </div>
    {(d.strokeOrder || d.reversePaths?.length) ? <button type="button" className="vf-adjust" data-access="motion.sequence"
      onClick={() => edit({ strokeOrder: undefined, reversePaths: undefined })}>
      <RotateCcw/>{t('Reset sequence', 'Réinitialiser l’ordre')}
    </button> : null}
  </div>
}

export function MotionPanel({ l, fr, page, project, patch, changePage, workspace, workspaceKey }: Props) {
  const t = (en: string, french: string) => fr ? french : en
  const rights=usePolicy()
  const d = l.motion
  const allow = (motion:ObjectMotion) => getMotionAccess({...l,motion}).every(key=>rights.requireAccess(key))
  const photo = l.kind === 'image' || l.kind === 'brand' || !!l.decoration || !!l.photoShade
  const mode = motionKind(l)
  const trace = mode === 'draw_trace'
  const hand = mode === 'hand_place' || mode === 'hand_slide_in'
  const scribble = mode === 'scribble_reveal'
  const custom = !!d?.glyphPaths?.length || !!d?.paths?.length
  const sequence = trace && (l.kind !== 'text' || custom)
  const styles = {
    ...(!photo || d?.paths?.length ? { draw_trace:t('Draw on', 'Tracé progressif') } : {}),
    scribble_reveal:t('Scribble reveal', 'Griffonnage'),
    hand_slide_in:t('Slide by hand', 'Glisser à la main'), hand_place:t('Place by hand', 'Poser à la main'),
    show:t('Show instantly','Afficher aussitôt'), fade:t('Fade in','Fondu'), rise:t('Rise','Montée'),
    slide:t('Slide in','Glissement'), pop:t('Pop','Surgissement'),
  }
  const directions = {
    bottom_right:t('Bottom right', 'En bas à droite'), bottom_left:t('Bottom left', 'En bas à gauche'),
    top:t('Top','Haut'), right:t('Right','Droite'), left:t('Left','Gauche'), bottom:t('Bottom','Bas'),
  }
  const cameras = {
    hold:t('Hold','Fixe'), pan_to_object:t('Pan to object','Suivre l’objet'),
    zoom_to_fit:t('Frame object','Cadrer l’objet'), zoom_out_scene:t('Show scene','Vue d’ensemble'),
  }
  const exits = {
    none:t('None','Aucune'), hand_erase:t('Erase by hand','Effacer à la main'),
    fade_out:t('Fade out','Fondu'), slide_out:t('Slide out','Glissement'), wipe_left:t('Wipe left','Balayage à gauche'),
  }
  const fills = { none:t('None','Aucun'), instant_pop:t('Instant','Immédiat'),
    fade_in:t('Fade in','Fondu'), hand_scribble:t('Scribble','Griffonnage') }
  const cueList = (project.locale === 'fr' ? project.captionsFr : project.captions)?.cues ?? []
  const start = d?.voiceoverAnchorId ? 'cue' : d?.afterPrevious ? 'after' : 'time'
  const startLabels = {time:t('At time','À la position'), after:t('After previous','Après le précédent'),
    ...(cueList.length || start === 'cue' ? {cue:t('Caption cue','Sous-titre')} : {})}
  const camera = d?.cameraAction ?? 'hold'
  const exit = d?.exitEffect ?? 'none'
  const fill = d?.fillMode ?? 'instant_pop'
  const canShowHand = trace || scribble || hand || exit === 'hand_erase'
  const presenter = canShowHand && d?.presenterEnabled
  const arrival = hand || presenter
  const departure = presenter || exit === 'slide_out'
  const edge = arrival ? d?.entryDirection : d?.exitDirection
  const sceneEnd = Math.round(page.duration * 1000)
  const clips = useMemo(() => d ? timeline(page,project) : undefined, [d,page,project])
  const clip=clips?.get(l.id)
  const conflict=clips&&presenterConflict(page,clips,l.id)
  const issue=clip&&motionProblem(page,l,clip,project)
  const fix=useMemo(()=>issue?fittedMotion(page,l,project):undefined,[issue,page,l,project])
  const extension=useMemo(()=>issue==='overrun'&&changePage?extendedScene(page,project,l.id):undefined,[issue,page,l.id,project,!!changePage])
  const [inspectSequence,showSequence]=useState(false)
  const [invalid, setInvalid] = useState(false)
  function edit(change: Partial<ObjectMotion>) {
    const motion = { ...d, ...change }
    for (const k of Object.keys(motion) as (keyof ObjectMotion)[]) {
      if (motion[k] === undefined) delete motion[k]
    }
    if (!validObjectMotion(motion, l.kind)) return setInvalid(true)
    // A downgrade must never prevent removing a paid effect.
    if(change.presenterEnabled!==false && change.exitEffect!=='none' && !allow(motion))return
    setInvalid(false)
    patch({ motion })
  }

  function newMotion(showHand: boolean) {
    const motion = startDrawing(l,page,showHand)
    if (workspace==='animate' && !showHand) motion.interactionType='fade'
    // Older entrances run relative to the layer window. Object motion uses
    // the scene clock, so carry the original timing across when converting.
    if (workspace && l.entrance) {
      const from=(l.window?.start??0)*sceneEnd
      const span=(l.window?.end??1)*sceneEnd-from
      const delay=Math.min(l.entranceDelay??0,Math.max(0,span-50))
      motion.startTime=Math.max(motion.startTime??0,Math.round(from+delay))
      motion.drawDuration=Math.max(50,Math.round(Math.min(l.entranceDuration??500,span-delay)))
    }
    return motion
  }

  function applyMotion(motion: ObjectMotion) {
    if(!validObjectMotion(motion, l.kind))return setInvalid(true)
    if(!allow(motion))return
    setInvalid(false)
    patch({ motion, entrance:undefined, entranceDelay:undefined, entranceDuration:undefined })
  }

  function startAnimation(showHand = workspace==='doodle') {
    const motion=newMotion(showHand)
    // The drawing default is optional. Keep ordinary layer animation
    // available when tracing, handwriting or their defaults are restricted.
    if(!showHand&&!getMotionAccess({...l,motion}).every(k=>rights.enabled(k))){
      motion.interactionType=(['fade','rise','slide','pop','show'] as const)
        .find(effect=>rights.enabled('motion.effect.'+effect))??'fade'
    }
    applyMotion(motion)
  }

  return <div className="vf-object-motion">
    {workspaceKey&&<PackActions workspace={workspaceKey} fr={fr} action={applyMotion}/>}
    {photo&&!custom&&scribble&&<small>{t('Reveal mask only · no editable strokes in this image.','Masque uniquement · cette image ne contient pas de traits modifiables.')}</small>}
    {workspace && <div className="om-presets"  role="group" aria-label={t('Quick effects','Effets rapides')}>
      {quickEffects[workspace].map(([effect, Icon]) => {
        const label=styles[effect]
        if(!label)return null
        const doodle=workspace==='doodle'
        const motion:ObjectMotion={...(d??newMotion(doodle)),interactionType:effect}
        if(doodle)motion.presenterEnabled=true
        else if(motion.exitEffect!=='hand_erase')delete motion.presenterEnabled
        const lock=getMotionAccess({...l,motion}).find(key=>!rights.enabled(key))
        return <button key={effect} type="button" data-access={lock??optionKey('motion.effect',effect)}
          aria-pressed={!!d && mode===effect && (!doodle || !!d.presenterEnabled)}
          onClick={()=>applyMotion(motion)}>
          <ActionIcon icon={Icon}/>{label}
        </button>
      })}
    </div>}
    <Fold title={t('Motion settings','Réglages de l’effet')} icon={Film} className="om-settings"
      summary={d ? styles[mode] : t('Off','Inactif')}>
      <Toggle label={t('Animate object', 'Animer cet objet')} icon={PenLine} on={!!d} change={on => {
        if (on) startAnimation()
        else patch({motion:undefined})
      }}/>
      {d && <Choice access="motion.effect" label={t('Effect','Effet')} options={styles} value={mode}
        choose={interactionType => {
          const present = interactionType === 'hand_slide_in' || interactionType === 'hand_place'
          // Hand placement uses its own pose. Keep the chosen drawing tool
          // available when the user switches back to a stroke effect.
          edit(present ? { interactionType, presenterEnabled:true } : {interactionType})
        }} />}
      {d && trace && l.kind === 'text' && !custom && <Choice access="motion.writing" label={t('Writing','Écriture')} value={d.writeMode ?? 'character_by_character'}
        options={{character_by_character:t('Letter by letter','Lettre par lettre'), word_by_word:t('Word by word','Mot par mot'),
          line_wipe:t('Line wipe','Balayage de ligne')}} choose={writeMode => edit({ writeMode })}/>}
    </Fold>
    {issue&&<div className="om-fix">
      <span role="status">{issue==='cue'?t('Choose an available caption cue.','Choisissez un sous-titre disponible.')
        :issue==='early'?t('The animation starts before the layer appears.','L’animation commence avant l’apparition du calque.')
        :t('The layer disappears before the animation finishes.','Le calque disparaît avant la fin de l’animation.')}</span>
      {fix||extension?<div>
        {fix&&<button type="button" data-access="motion.fit" onClick={()=>{if(allow(fix))patch({motion:fix})}}>{t('Fit animation','Adapter l’animation')}</button>}
        {extension&&<button type="button" data-access="motion.extend" onClick={()=>changePage?.(extension)}>{t('Extend scene','Prolonger la scène')} · {extension.duration} s</button>}
      </div>:issue!=='cue'&&<span>{t('Check the start time and layer visibility.','Vérifiez le début et la visibilité du calque.')}</span>}
    </div>}
    {canShowHand && <Fold icon={Hand} title={t('Drawing hand','Main de dessin')} className="om-hand"
      summary={!presenter?t('Off','Inactive'):d?.handSide==='left'?t('Left','Gauche'):t('Right','Droite')}>
      <HandPicker key={l.id} motion={d} fr={fr} edit={edit} start={() => startAnimation(true)}
        pose={hand ? 'touch' : trace || scribble ? 'write' : 'erase'}/>
    </Fold>}
    {presenter && d && <Fold className="om-hand-adjustments" icon={Hand} title={t('Hand adjustments','Réglages de la main')}>
      <div className="pe-pair">
        <Field access="motion.tip_x" label={t('Tip X','Pointe X')} unit="px" min={-500} max={500} value={d.toolTipX ?? 0}
          change={toolTipX => edit({toolTipX})}/>
        <Field access="motion.tip_y" label={t('Tip Y','Pointe Y')} unit="px" min={-500} max={500} value={d.toolTipY ?? 0}
          change={toolTipY => edit({toolTipY})}/>
        <Field access="motion.jitter" label={t('Jitter','Vibration')} unit="×" max={10} step={.1} value={d.handJitter ?? 0}
          change={handJitter => edit({handJitter})}/>
        <Field access="motion.frequency" label={t('Frequency','Fréquence')} unit="Hz" max={20} step={.5} value={d.jitterHz ?? 3}
          change={jitterHz => edit({jitterHz})}/>
      </div>
    </Fold>}
    {d && <>
      <Fold icon={Clock3} title={t('Timing','Minutage')} className="om-timing"
        summary={clip && ((clip.start/1000).toFixed(2)+' – '+(clip.filled/1000).toFixed(2)+' s')}>
        <Choice access="motion.start" label={t('Start','Début')} value={start} options={startLabels}
          choose={v => edit({ clipOffset:undefined, afterPrevious: v === 'after' ? true : undefined,
            voiceoverAnchorId: v === 'cue' ? 1 : undefined, startTime: undefined })}/>
        {start === 'cue' && <ValuePair label={t('Cue','Repère')}>
          <select data-access="motion.cue" aria-label={t('Caption cue','Sous-titre')} value={d.voiceoverAnchorId}
            onChange={e => edit({ voiceoverAnchorId: +e.target.value })}>
            {!cueList[(d.voiceoverAnchorId ?? 1)-1] && <option value={d.voiceoverAnchorId} disabled>{t('Missing cue','Repère absent')}</option>}
            {cueList.map((cue,i) => <option key={i} value={i+1}>
              {i+1} · {timestamp(cue.start).slice(3,8)} · {cue.text.slice(0,60)}
            </option>)}
          </select>
        </ValuePair>}
        <div className="pe-pair">
          {start === 'time' && <Field access="motion.start_time" label={t('Start time','Temps de début')} value={Math.max(0,clip?.start??0)} max={300000} step={50}
            change={startTime => edit({startTime:startTime+(d.clipOffset??0)})}/>}
          {mode !== 'show' && <Field access="motion.animation_duration" label={t('Animation duration','Durée de l’effet')} value={d.drawDuration ?? 1200} min={50} step={50}
            change={drawDuration => edit({drawDuration})}/>}
        </div>
        {clip && <div className="om-track">
          <div aria-hidden><i style={{left:Math.min(100, Math.max(0,100*clip.start/sceneEnd))+'%',
            width:Math.max(0,100*(Math.min(clip.filled,sceneEnd)-Math.max(clip.start,0))/sceneEnd)+'%'}}/></div>
          <output>{(clip.start/1000).toFixed(2)} – {(clip.filled/1000).toFixed(2)} s</output>
        </div>}
      </Fold>
      {conflict&&<p role="status" className="om-note">
        {t('Hand also in use on ','Main déjà utilisée sur ')}{conflict.name||conflict.id}.
        {t(' Adjust the start or turn off the hand.',' Décalez le départ ou masquez la main.')}
      </p>}
      <div className="om-groups">
        <Fold icon={Timer} title={t('Pacing','Rythme')} summary={d.easingCurve === 'easeInOutQuad' ? t('Smooth','Doux') : t('Linear','Linéaire')}>
          <Choice access="motion.easing" label={t('Easing','Courbe')} value={d.easingCurve ?? 'linear'}
            options={{linear:t('Linear','Linéaire'), easeInOutQuad:t('Ease in and out','Début et fin doux')}}
            choose={easingCurve => edit({easingCurve})}/>
          <div className="pe-pair">
            <Field access="motion.pause_after" label={t('Pause after','Pause finale')} value={d.pauseAfter ?? 0} step={50}
              change={pauseAfter => edit({pauseAfter})}/>
          </div>
          {!cueList.length && <p className="om-note">{t('Add captions in Video to start on a cue.','Ajoutez des sous-titres dans Vidéo pour synchroniser le départ.')}</p>}
        </Fold>
        {sequence && <Fold icon={PenLine} title={t('Stroke & fill','Trait et remplissage')} summary={fills[fill]}>
          <ColourField access="motion.stroke_colour" name={t('Stroke colour','Couleur du trait')} fr={fr} value={d.strokeColor ?? l.strokeInk ?? l.ink}
            change={strokeColor => edit({strokeColor})} clear={() => edit({strokeColor:undefined})}
            palette={page.brand ? [page.brand.ink,page.brand.paper,page.brand.accent] : []}/>
          <Choice access="motion.weight" label={t('Weight','Épaisseur')} value={d.strokeWidth === undefined ? 'auto' : 'custom'}
            options={{auto:'Auto',custom:t('Custom','Personnalisée')}} choose={v => edit({strokeWidth:v==='auto'?undefined:3})}/>
          <div className="pe-pair">
            {d.strokeWidth !== undefined && <Field access="motion.stroke_width" label={t('Stroke width','Épaisseur')} unit="px" min={.1} max={100} step={.5} value={d.strokeWidth}
              change={strokeWidth => edit({strokeWidth})}/>}
            <Field access="motion.pen_lift" label={t('Pen lift','Lever du stylet')} unit="px" max={500} value={d.penLiftThreshold ?? 4}
              change={penLiftThreshold => edit({penLiftThreshold})}/>
          </div>
          <Choice access="motion.cap" label={t('Caps','Extrémités')} value={d.lineCap ?? 'round'}
            options={{round:t('Round','Arrondies'),butt:t('Flat','Plates'),square:t('Square','Carrées')}}
            choose={lineCap => edit({lineCap})}/>
          <Choice access="motion.join" label={t('Joins','Jonctions')} value={d.lineJoin ?? 'round'}
            options={{round:t('Round','Arrondies'),bevel:t('Bevel','Biseautées'),miter:t('Miter','En pointe')}}
            choose={lineJoin => edit({lineJoin})}/>
          <Choice access="motion.pattern" label={t('Pattern','Motif')} value={d.dashArray ? d.dashArray[0] === 1 ? 'dots' : 'dash' : 'solid'}
            options={{solid:t('Use artwork','Selon le dessin'), dash:t('Dashed','Tirets'), dots:t('Dotted','Pointillés')}}
            choose={v => edit({dashArray:v === 'dots' ? [1,6] : v === 'dash' ? [12,8] : undefined})}/>
          <Choice access="motion.fill" label={t('Fill','Remplissage')} options={fills} value={fill} choose={fillMode => edit({ fillMode })}/>
          {fill !== 'none' && <div className="pe-pair">
            <Field access="motion.fill_delay" label={t('Fill delay','Délai')} step={50} value={d.fillDelay ?? 0} change={fillDelay => edit({fillDelay})}/>
            {fill !== 'instant_pop' && <Field access="motion.fill_duration" label={t('Fill duration','Durée du fond')} step={50} value={d.fillDuration ?? 400}
              change={fillDuration => edit({fillDuration})}/>}
          </div>}
        </Fold>}
        {(trace || scribble) && <Fold onToggle={e=>showSequence(e.currentTarget.open)} icon={ListOrdered} title={t('Stroke sequence','Ordre des traits')}
          summary={d.strokeOrder || d.reversePaths || d.paths || d.glyphPaths ? t('Custom','Personnalisé') : t('Auto','Auto')}>
          <ImportStrokes l={l} fr={fr} edit={edit}/>
          {sequence && inspectSequence && <StrokeSequence l={l} fr={fr} edit={edit}/>}
          {trace && <PathInput key={l.id} l={l} fr={fr} edit={edit} />}
        </Fold>}
        {(scribble || (sequence && fill === 'hand_scribble')) && <Fold icon={PenLine} title={t('Reveal mask','Masque de révélation')} summary={(d.revealBrushWidth ?? 50)+' px'}>
          <div className="pe-pair">
            <Field access="motion.brush_width" label={t('Brush width','Largeur du pinceau')} unit="px" min={1} max={1500} value={d.revealBrushWidth ?? 50}
              change={revealBrushWidth => edit({revealBrushWidth})}/>
          </div>
          <MaskPad l={l} fr={fr} edit={edit} project={project}/>
          <PathInput key={l.id+':'+d.revealMaskPath} l={l} fr={fr} edit={edit} mask />
        </Fold>}
        {(arrival || departure) && <Fold icon={MoveDiagonal}
          title={t('Direction','Direction')} summary={edge ? directions[edge] : t('Automatic','Automatique')}>
          {arrival && <Choice access="motion.from" label={t('Enter from','Arrivée')} value={d.entryDirection ?? 'auto'}
            options={{auto:t('Automatic','Automatique'),...directions}}
            choose={v => edit({entryDirection:v === 'auto' ? undefined : v})}/>}
          {departure && <Choice access="motion.to" label={t('Leave to','Départ')} value={d.exitDirection ?? 'auto'}
            options={{auto:t('Automatic','Automatique'),...directions}}
            choose={v => edit({exitDirection:v === 'auto' ? undefined : v})}/>}
        </Fold>}
        <Fold icon={ZoomIn} title={t('Camera','Caméra')} summary={cameras[camera]}>
          <Choice access="motion.camera" label={t('Camera','Caméra')} value={camera} options={cameras}
            choose={cameraAction => edit({cameraAction})}/>
          {camera !== 'hold' && <div className="pe-pair">
            <Field access="motion.transition" label={t('Transition','Transition')} step={50} value={d.cameraTransitionDuration ?? 500}
              change={cameraTransitionDuration => edit({cameraTransitionDuration})}/>
            {camera === 'zoom_to_fit' && <Field access="motion.padding" label={t('Padding','Marge')} unit="px" max={500} value={d.cameraPadding ?? 80}
              change={cameraPadding => edit({cameraPadding})}/>}
          </div>}
        </Fold>
        <Fold icon={MoveDiagonal} title={t('Anchor & scale','Ancrage et échelle')}
          summary={Math.round((d.scaleX ?? 1)*100)+'% × '+Math.round((d.scaleY ?? 1)*100)+'%'}>
          <div className="pe-pair">
            <Field access="motion.anchor_x" label={t('Anchor X','Ancrage X')} unit="%" max={100} value={(d.anchorX ?? .5)*100}
              change={v => edit({anchorX:v/100})}/>
            <Field access="motion.anchor_y" label={t('Anchor Y','Ancrage Y')} unit="%" max={100} value={(d.anchorY ?? .5)*100}
              change={v => edit({anchorY:v/100})}/>
            <Field access="motion.scale_x" label={t('Scale X','Échelle X')} unit="%" min={-800} max={800} value={(d.scaleX ?? 1)*100}
              change={v => edit({scaleX:(v || (d.scaleX && d.scaleX < 0 ? 1 : -1))/100})}/>
            <Field access="motion.scale_y" label={t('Scale Y','Échelle Y')} unit="%" min={-800} max={800} value={(d.scaleY ?? 1)*100}
              change={v => edit({scaleY:(v || (d.scaleY && d.scaleY < 0 ? 1 : -1))/100})}/>
          </div>
          <button type="button" className="vf-adjust" onClick={() => edit({
            anchorX:undefined,anchorY:undefined,scaleX:undefined,scaleY:undefined,
          })}><RotateCcw/>{t('Reset transform','Réinitialiser la transformation')}</button>
        </Fold>
        <Fold icon={Eraser} title={t('Exit','Sortie')} summary={exits[exit]}>
          <Choice access="motion.exit" label={t('Exit effect','Effet')} value={exit} options={exits} choose={exitEffect => edit(exitEffect === 'hand_erase' ? {exitEffect,presenterEnabled:true} : {exitEffect})}/>
          {exit !== 'none' && <>
            <Choice access="motion.when" label={t('When','Départ')} value={d.exitStart === undefined ? 'auto' : 'time'}
              options={{auto:t('After pause','Après la pause'), time:t('At time','À la position')}}
              choose={v => edit({exitStart:v === 'auto' ? undefined : Math.max(0, sceneEnd - (d.exitDuration ?? 400))})}/>
            <div className="pe-pair">
              {d.exitStart !== undefined && <Field access="motion.exit_start" label={t('Exit start','Début de sortie')} max={300000} step={50}
                value={Math.max(0,d.exitStart-(d.clipOffset??0))} change={exitStart => edit({exitStart:exitStart+(d.clipOffset??0)})}/>}
              <Field access="motion.exit_duration" label={t('Exit duration','Durée de sortie')} min={50} step={50}
                value={d.exitDuration ?? 400} change={exitDuration => edit({exitDuration})}/>
            </div>
          </>}
        </Fold>
      </div>
      {invalid && <p className="om-note" role="alert">{t('Check the values and stroke numbers.','Vérifiez les valeurs et les numéros des traits.')}</p>}
    </>}
  </div>
}

function PathInput({l,fr,mask=false,edit}: {l: Layer; fr: boolean; mask?: boolean; edit: Edit}) {
  const field = mask ? 'revealMaskPath' : l.kind === 'text' && (l.motion?.glyphPaths || !l.motion?.paths) ? 'glyphPaths' : 'paths'
  const d = l.motion!
  const paths = d[field]
  const current = Array.isArray(paths) ? paths.join('\n') : paths ?? ''
  const [draft, setDraft] = useState<string>()
  const value = draft ?? current
  const input = value.trim()
  const change: Partial<ObjectMotion> = mask ? {revealMaskPath: input || undefined} : {
    [field]: input ? input.split(/\n+/).map(line => line.trim()).filter(Boolean) : undefined,
    strokeOrder:undefined, reversePaths:undefined,
  }
  const ok = draft === undefined || validObjectMotion({...d, ...change}, l.kind)
  const t = (en: string, french: string) => fr ? french : en
  return <div className="om-paths">
    <label>{mask ? t('Reveal path','Tracé de révélation') : t('Custom strokes','Traits personnalisés')}
      <textarea data-access={mask?'motion.mask':'motion.strokes'} value={value} rows={3} maxLength={65536} aria-invalid={!ok}
        onChange={e => setDraft(e.target.value)} placeholder="M 100 500 L 900 500"/>
    </label>
    <p className="om-note" role={ok ? undefined : 'alert'}>
      {!ok ? t('Check the path commands and coordinates.','Vérifiez les commandes et les coordonnées.')
        : mask ? t('One SVG path on a 1000 × 1000 grid.','Un tracé SVG sur une grille de 1000 × 1000.')
        : t('One SVG path per line on a 1000 × 1000 grid.','Un tracé SVG par ligne sur une grille de 1000 × 1000.')}
    </p>
    <button type="button" className="vf-adjust" data-access={mask?'motion.mask':'motion.strokes'} disabled={!ok || current === value}
      onClick={() => { edit(change); setDraft(undefined) }}>
      {input ? t('Apply path data','Appliquer les tracés') : t('Use automatic path','Tracé automatique')}
    </button>
  </div>
}
