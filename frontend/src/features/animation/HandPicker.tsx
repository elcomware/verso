import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, Hand, MoveDiagonal, PenLine } from 'lucide-react'
import { Num } from '../../ui/NumberField'
import { Options, ValuePair } from '../canvas/LayerFields'
import type { ObjectMotion } from './objectMotion'
import { drawHandSample, preloadHands } from './presenter'
import './handPicker.css'

type Pose = 'write' | 'touch' | 'erase'
type Tool = NonNullable<ObjectMotion['handAssetId']>
type Tone = NonNullable<ObjectMotion['skinTone']>
const tones = { light:'#ecc095', medium:'#b7784d', dark:'#663b2a' }
const tools: Tool[] = ['marker','pen','stylus','chalk','hand']

// The thumbnail and the board share one drawing routine. Ignore playhead
// updates and async image decodes that finish after another choice was made.
function Sample({ motion, pose }: { motion:ObjectMotion; pose:Pose }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { handSide, handSize, handAssetId, skinTone, shortCuff, strokeColor } = motion
  useEffect(() => {
    let current = true
    function paint() {
      const context = current && canvas.current?.getContext('2d')
      if (!context) return
      context.clearRect(0,0,context.canvas.width,context.canvas.height)
      drawHandSample(context, { handSide, handSize, handAssetId, skinTone, shortCuff, strokeColor }, pose)
    }
    void preloadHands().then(paint, paint)
    return () => { current = false }
  }, [handSide, handSize, handAssetId, skinTone, shortCuff, strokeColor, pose])
  return <canvas ref={canvas} width={180} height={120} aria-hidden/>
}

type Props = {
  fr:boolean
  motion?:ObjectMotion
  pose:Pose
  edit:(change:Partial<ObjectMotion>)=>void
  start:()=>void
  children?:ReactNode
}

export function HandPicker({fr,motion,pose,start,edit,children}:Props) {
  const t = (en:string,french:string) => fr ? french : en
  const [open, setOpen] = useState(false)
  const panel = useId()
  const root = useRef<HTMLDivElement>(null)
  const expanded = !!motion?.presenterEnabled && open
  useLayoutEffect(() => {
    // Especially on short screens, keep the controls which have just
    // opened in the visible portion of the Inspector.
    if (!expanded || !root.current) return
    root.current.querySelector<HTMLButtonElement>('.om-hand-choice')?.focus({ preventScroll:true })
    root.current.scrollIntoView({block:'nearest', inline:'nearest'})
  }, [expanded])
  const toggle = t('Show hand','Afficher la main')
  if (!motion) return <button type="button" className="vf-adjust" data-access="motion.hand" onClick={() => {
    setOpen(true)
    start()
  }}><PenLine aria-hidden/>{t('Draw by hand','Dessiner à la main')}</button>
  if (!motion.presenterEnabled) return <button type="button" className="om-switch" data-access="motion.hand" aria-pressed={false}
    onClick={() => { setOpen(true); edit({presenterEnabled:true}) }}>
    <Hand aria-hidden/>{toggle}<i aria-hidden/>
  </button>

  const names = {
    marker:t('Marker','Feutre'), chalk:t('Chalk','Craie'), stylus:t('Stylus','Stylet'),
    hand:t('Hand','Main'), pen:t('Pen','Stylo'),
  }
  const shades = { light:t('Light','Claire'), medium:t('Medium','Moyenne'), dark:t('Dark','Foncée') }
  const side = motion.handSide ?? 'right'
  const tone = motion.skinTone ?? 'medium'
  const tool = motion.handAssetId ?? 'marker'
  const size = motion.handSize ?? 100
  const action = pose === 'erase' ? t('Eraser','Gomme') : names[pose === 'touch' ? 'hand' : tool]
  const summary = [action, side === 'left' ? t('Left','Gauche') : t('Right','Droite'), size+'%'].join(' · ')
  const title = t('Choose hand','Choisir la main')
  const complexion = t('Skin tone','Carnation')
  const handSize = t('Hand size','Taille de la main')

  return <div className="om-hands" ref={root}>
    <div className="om-hand-head">
      <button type="button" className="om-hand-choice" data-access="motion.hand" aria-label={title} title={summary}
        aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
        <Sample motion={motion} pose={pose}/>
        <span>{title}<small>{summary}</small></span>
        <ChevronDown aria-hidden/>
      </button>
      <button type="button" className="om-switch" aria-label={toggle} title={toggle}
        aria-pressed={true} onClick={() => edit({presenterEnabled:false})}><i aria-hidden/></button>
    </div>
    <div id={panel} hidden={!open}>
      {open && <>
        {pose === 'write' && <div className="om-hand-tools" role="group" aria-label={t('Tool','Outil')}>
          {tools.map(id => <button type="button" key={id} data-access={'motion.tool.'+id} title={names[id]}
            aria-pressed={tool===id} onClick={() => edit({ handAssetId:id })}>
            <Sample motion={{...motion, handAssetId:id, handSize:100}} pose={id === 'hand' ? 'touch':'write'}/>
            {names[id]}
          </button>)}
        </div>}
        <ValuePair label={complexion}>
          <Options label={complexion}>
            {(Object.keys(tones) as Tone[]).map(id => <button type="button" key={id}
              aria-label={shades[id]} data-access={'motion.tone.'+id} title={shades[id]} aria-pressed={tone===id}
              onClick={() => edit({skinTone:id})}>
              <span className="om-tone" style={{background:tones[id],color:id==='light'?'#30211c':'white'}}>
                {tone === id && <Check aria-hidden/>}
              </span>
            </button>)}
          </Options>
        </ValuePair>
        <ValuePair label={t('Hand','Main')}>
          <Options label={t('Drawing hand','Main utilisée')}>
            <button type="button" aria-label={t('Left hand','Main gauche')} data-access="motion.side.left" aria-pressed={side==='left'}
              onClick={() => edit({handSide:'left'})}>{t('Left','Gauche')}</button>
            <button type="button" aria-label={t('Right hand','Main droite')} data-access="motion.side.right" aria-pressed={side==='right'}
              onClick={() => edit({handSide:'right'})}>{t('Right','Droite')}</button>
          </Options>
        </ValuePair>
        <ValuePair label={t('Sleeve','Manche')}>
          <Options label={t('Sleeve length','Longueur de manche')}>
            <button type="button" data-access="motion.sleeve.standard" aria-pressed={!motion.shortCuff} onClick={()=>edit({shortCuff:false})}>
              {t('Standard','Standard')}
            </button>
            <button type="button" data-access="motion.sleeve.short" aria-pressed={!!motion.shortCuff} onClick={()=>edit({shortCuff:true})}>
              {t('Short','Courte')}
            </button>
          </Options>
        </ValuePair>
        <div className="om-size" data-access="motion.size">
          <small>{handSize}</small>
          <Num text={handSize} value={size} caption={<MoveDiagonal aria-hidden/>} unit="%" min={60} max={140} step={5} change={handSize=>edit({handSize})}/>
        </div>
        {children}
      </>}
    </div>
  </div>
}
