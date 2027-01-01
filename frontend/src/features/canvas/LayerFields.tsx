import {useState,type ReactNode} from 'react'
import { AlignCenter,ChevronDown,AlignLeft,AlignRight,Bold,Italic,Underline,FlipHorizontal2,FlipVertical2,Link2,Unlink2,RotateCcw,RectangleHorizontal,PanelTop,PanelBottom,PanelLeft,PanelRight,Columns2,Square,UnfoldHorizontal,Scan,Sparkles } from 'lucide-react'
import {ActionIcon} from '../../ui/ActionIcon'
import {Num} from '../../ui/NumberField'
import {PaintField} from '../../ui/PaintField'
import {blends,entrances,strokeStyles,supports,shadowValues,shadeInk,type Padding} from '../layers/properties'
import type {Layer} from '../layers/layers'
import type {useCanvas} from './Canvas'
import './layerFields.css'

type Props={a:ReturnType<typeof useCanvas>}
function tools({a}:Props) {
  const l=a.item!.l
  const t=(en:string,fr:string)=>a.fr?fr:en
  return {l,t,set:a.patch}
}
export function Options({label,children}:{label:string;children:ReactNode}) {
  return <div className="vf-options" role="group" aria-label={label}>{children}</div>
}
function Option({label,active,run,children,access}:{access?:string;label:string;active?:boolean;run:()=>void;children:ReactNode}) {
  return <button type="button" data-access={access} title={label} aria-label={label} aria-pressed={active} onClick={run}>{children}</button>
}
export function ValuePair({label,children}:{label:string;children:ReactNode}) {
  return <div className="vf-value"><small>{label}</small>{children}</div>
}
export function TransformFields({a}:Props) {
  const {t,l,set}=tools({a})
  const ratio=t('Lock proportions','Garder les proportions')
  return <div className="vf-transforms">
    <Options label={t('Transform','Transformer')}>
      {supports(l,'ratio')&&<Option access="layer.lockRatio" label={ratio} active={!!l.lockRatio} run={()=>set({lockRatio:!l.lockRatio})}>
        <ActionIcon icon={l.lockRatio?Link2:Unlink2} tone="carousel"/>{t('Ratio','Ratio')}</Option>}
      {supports(l,'mirror')&&<>
        <Option access="layer.mirrorX" label={t('Flip horizontally','Miroir horizontal')} active={!!l.mirrorX} run={()=>set({mirrorX:!l.mirrorX})}><ActionIcon icon={FlipHorizontal2} tone="carousel"/></Option>
        <Option access="layer.mirrorY" label={t('Flip vertically','Miroir vertical')} active={!!l.mirrorY} run={()=>set({mirrorY:!l.mirrorY})}><ActionIcon icon={FlipVertical2} tone="carousel"/></Option>
      </>}
      {[-90,90].map(d=><Option access="layer.angle" key={d} label={t('Rotate ','Tourner de ')+d+'°'} run={()=>{
        const next=(l.angle??0)+d
        set({angle:next>180?next-360:next< -180?next+360:next})
      }}><span style={{transform:d>0?'scaleX(-1)':undefined}}><ActionIcon icon={RotateCcw} tone="carousel"/></span>{d}°</Option>)}
    </Options>
  </div>
}
export function TypeFields({a}:Props) {
  const {t,set}=tools({a})
  const {align,bold}=a.item!
  const style=a.words?a.selectedStyle:a.ink
  return <div className="vf-type">
    <Options label={t('Emphasis','Style du texte')}>
      {(['bold','italic','underline'] as const).map((k,i)=>{
        const Icon=[Bold,Italic,Underline][i],active=style[k]??(k==='bold'&&bold)
        return <Option access={'layer.'+k} key={k} label={[t('Bold text','Texte en gras'),t('Italic text','Texte en italique'),t('Underline text','Texte souligné')][i]}
          active={active} run={()=>a.words?a.applyLetters({[k]:!active}):a.apply({[k]:!active})}><ActionIcon icon={Icon} tone="article"/></Option>
      })}
    </Options>
    <Options label={t('Paragraph alignment','Alignement du paragraphe')}>
      {(['left','center','right'] as const).map((v,i)=>{
        const Icon=[AlignLeft,AlignCenter,AlignRight][i]
        return <Option access="layer.align" key={v} label={[t('Align text left','Texte à gauche'),t('Centre text','Centrer le texte'),t('Align text right','Texte à droite')][i]}
          active={align===v} run={()=>set({align:v})}><ActionIcon icon={Icon} tone="article"/></Option>
      })}
    </Options>
  </div>
}
export function SpacingFields({a,width}:Props&{width:number}) {
  const {t,l,set}=tools({a})
  const p=l.padding??{top:0,right:0,bottom:0,left:0}
  const [link,choose]=useState(()=>p.top!==p.bottom||p.left!==p.right?2:p.top!==p.left?1:0)
  const labels={top:t('Top','Haut'),bottom:t('Bottom','Bas'),left:t('Left','Gauche'),right:t('Right','Droite')}
  const opposite={top:'bottom',bottom:'top',left:'right',right:'left'}
  function apply(edge:keyof Padding,v:number) {
    const value=Math.min(.4,Math.max(0,v/width))
    const padding=link===0?{top:value,bottom:value,left:value,right:value}:link===1?
      {...p,[edge]:value,[opposite[edge]]:value}:{...p,[edge]:value}
    set({padding:Object.values(padding).some(n=>n)?padding:undefined})
  }
  return <>
    <ValuePair label={t('Link sides','Lier les côtés')}>
      <Options label={t('Link padding','Lier les marges')}>
        {[Square,Columns2,Scan].map((Icon,i)=><Option access="layer.padding" key={i} label={[t('All sides','Tous les côtés'),t('Opposite sides','Côtés opposés'),t('Independent sides','Côtés indépendants')][i]} run={()=>choose(i)} active={i===link}><ActionIcon icon={Icon} tone="carousel"/></Option>)}
      </Options>
    </ValuePair>
    <div className="vf-padding">
      {(['top','right','bottom','left'] as const).map(edge=>{
        const label=t('Padding ','Marge interne ')+labels[edge].toLowerCase()
        return <label data-access="layer.padding" className={'vf-'+edge} key={edge}>{labels[edge]}
          <input type="number" title={label} aria-label={label} min={0} max={Math.floor(width*.4)} step={1}
            key={Math.round(p[edge]*width)} defaultValue={Math.round(p[edge]*width)}
            onBlur={e=>{if(e.target.value!=='')apply(edge,+e.target.value);e.target.value=String(Math.round(p[edge]*width))}}
            onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){e.currentTarget.value='';e.currentTarget.blur()}}}/>
        </label>
      })}
      <span>Aa</span>
    </div>
  </>
}
const sideBits=[15,1,2,4,8]
export function FrameFields({a}:Props) {
  const {t,l,set}=tools({a})
  const current=l.frameEdges??15
  const line=t('Border width','Épaisseur de bordure')
  const radius=t('Frame corners','Coins du cadre')
  return <>
    <div className="pe-pair">
      <div data-access="layer.frameWidth"><small>{t('Width','Largeur')}</small>
        <Num text={line} value={l.frameWidth??0} min={0} max={50} step={.5} caption={<UnfoldHorizontal/>} unit="%" change={frameWidth=>set({frameWidth})}/>
      </div>
      {!l.mask&&<div data-access="layer.frameRadius"><small>{t('Corners','Coins')}</small>
        <Num text={radius} value={l.frameRadius??0} min={0} max={50} caption={<RectangleHorizontal/>} unit="%" change={frameRadius=>set({frameRadius})}/>
      </div>}
    </div>
    <ValuePair label={t('Style','Style')}>
      <Options label={t('Border pattern','Style de bordure')}>
        {strokeStyles.map((v,i)=><Option access="layer.frameStyle" key={v} label={[t('Solid border','Bordure continue'),t('Dashed border','Bordure en tirets'),t('Dotted border','Bordure pointillée')][i]}
          active={(l.frameStyle??'solid')===v&&!!l.frameWidth} run={()=>set({frameStyle:v,frameWidth:l.frameWidth||1.5})}><i style={{borderTopStyle:v}}/></Option>)}
      </Options>
    </ValuePair>
    {!l.mask&&<ValuePair label={t('Edges','Côtés')}>
      <Options label={t('Frame edges','Bords du cadre')}>
        {[Square,PanelTop,PanelRight,PanelBottom,PanelLeft].map((Icon,i)=>{
          const bit=sideBits[i]
          const next=!i?15:current===15?bit:(current^bit)||15
          return <Option access="layer.frameEdges" key={i} label={[t('All edges','Tous les bords'),t('Top edge','Bord haut'),t('Right edge','Bord droit'),t('Bottom edge','Bord bas'),t('Left edge','Bord gauche')][i]}
            active={current===15?!i:!!(current&bit)} run={()=>set({frameEdges:next,frameWidth:l.frameWidth||1.5})}><ActionIcon icon={Icon} tone="infographic"/></Option>
        })}
      </Options>
    </ValuePair>}
    <ColourField access="layer.frameInk" fr={a.fr} name={t('Border colour','Couleur de bordure')} value={l.frameInk??shadeInk}
      change={frameInk=>set({frameInk,frameWidth:l.frameWidth||1.5})} clear={()=>set({frameWidth:undefined,frameInk:undefined})}/>
  </>
}
export function ShadowFields({a}:Props) {
  const {t,l,set}=tools({a})
  const current=shadowValues(l)
  function custom(patch:Partial<Layer>={}) {
    set({shadow:'custom',shadowBlur:current.blur,shadowOpacity:current.opacity,shadowX:current.x,shadowY:current.y,...patch})
  }
  const label=t('Shadow style','Style d’ombre')
  return <>
    <ValuePair label={t('Style','Style')}>
      <select data-access="layer.shadow" aria-label={label} value={l.shadow??''} onChange={e=>{
        const style=e.target.value as Layer['shadow']|''
        if(style==='custom')custom()
        else set({shadow:style||undefined})
      }}>
        <option value="">{t('None','Aucune')}</option>
        <option value="small">{t('Small','Petite')}</option>
        <option value="medium">{t('Medium','Moyenne')}</option>
        <option value="large">{t('Large','Grande')}</option>
        <option value="custom">{t('Custom shadow','Ombre personnalisée')}</option>
      </select>
    </ValuePair>
    <button className="vf-adjust" type="button" data-access="layer.shadow"
      title={t('Apply a centred coloured shadow','Appliquer une ombre colorée centrée')}
      onClick={()=>custom({shadowX:0,shadowY:0,shadowBlur:24,shadowOpacity:.55,shadowInk:'#FFF1C8'})}>
      <ActionIcon icon={Sparkles} tone="infographic"/>{t('Glow preset','Préréglage de halo')}
    </button>
    {l.shadow==='custom'&&<>
      <div className="pe-pair">
        <div data-access="layer.shadowX"><Num text={t('Shadow X','Ombre X')} caption="X" value={current.x} min={-150} max={150} change={shadowX=>custom({shadowX})}/></div>
        <div data-access="layer.shadowY"><Num text={t('Shadow Y','Ombre Y')} caption="Y" value={current.y} min={-150} max={150} change={shadowY=>custom({shadowY})}/></div>
        <div data-access="layer.shadowBlur"><Num text={t('Shadow blur','Flou')} caption={t('Blur','Flou')} value={current.blur} min={0} max={100} change={shadowBlur=>custom({shadowBlur})}/></div>
        <div data-access="layer.shadowOpacity"><Num text={t('Shadow opacity','Opacité de l’ombre')} caption="%" value={current.opacity*100} min={0} max={100} change={v=>custom({shadowOpacity:v/100})}/></div>
      </div>
      <ColourField access="layer.shadowInk" fr={a.fr} name={t('Shadow colour','Couleur de l’ombre')} value={l.shadowInk??shadeInk} change={shadowInk=>custom({shadowInk})}/>
    </>}
  </>
}
export function BlendField({a}:Props) {
  const {t,l,set}=tools({a})
  const label=t('Blend mode','Fusion')
  return <ValuePair label={label}><select data-access="layer.blendMode" value={l.blendMode??''} aria-label={label} onChange={e=>set({blendMode:(e.target.value||undefined) as Layer['blendMode']})}>
    <option value="">Normal</option>
    {blends.map((v,i)=><option key={v} value={v}>{a.fr?['Produit','Écran','Incrustation','Obscurcir','Éclaircir','Lumière douce','Différence'][i]:
      ['Multiply','Screen','Overlay','Darken','Lighten','Soft light','Difference'][i]}</option>)}
  </select></ValuePair>
}
export function TimingFields({a,duration}:Props&{duration:number}) {
  const {t,l,set}=tools({a})
  const label=t('Entrance','Entrée')
  const start=l.window?.start??0,end=l.window?.end??1
  const delay=Math.min(60000,Math.max(0,Math.round(duration*1000*(end-start))-50))
  return <>
    {!l.motion&&<>
    <ValuePair label={label}><select aria-label={label} value={l.entrance??''} onChange={e=>set({entrance:(e.target.value||undefined) as Layer['entrance']})}>
      <option value="">{t('None','Aucune')}</option>
      {entrances.map((v,i)=><option data-access={'motion.entrance.'+v} value={v} key={v}>{a.fr?['Fondu','Montée','Glissement','Zoom'][i]:['Fade','Rise','Slide','Pop'][i]}</option>)}
    </select></ValuePair>
    {l.entrance&&<div className="pe-pair">
      <div data-access="motion.delay"><small>{t('Delay','Délai')}</small><Num text={t('Entrance delay','Délai d’entrée')} min={0} max={delay/1000} value={Math.min(l.entranceDelay??0,delay)/1000} step={.05} caption="s" change={v=>set({entranceDelay:Math.round(v*1000)})}/></div>
      <div data-access="motion.length"><small>{t('Length','Durée')}</small><Num text={t('Entrance length','Durée d’entrée')} min={.05} max={10} value={(l.entranceDuration??500)/1000} step={.05} caption="s" change={v=>set({entranceDuration:Math.round(v*1000)})}/></div>
    </div>}
    </>}
    <div className="pe-pair">
      <div data-access="motion.visible"><small>{t('Show from','Début')}</small><Num text={t('Show from','Début du calque')} min={0} max={end*duration} step={.1} value={start*duration} caption="s" change={v=>set({window:{start:v/duration,end}})}/></div>
      <div data-access="motion.until"><small>{t('Until','Fin')}</small><Num text={t('Show until','Fin du calque')} min={start*duration} max={duration} step={.1} value={end*duration} caption="s" change={v=>set({window:{start,end:v/duration}})}/></div>
    </div>
    {l.window&&<button type="button" className="vf-adjust" onClick={()=>set({window:undefined})}><RotateCcw/>{t('Show for whole scene','Afficher toute la scène')}</button>}
  </>
}

// Keep palette, recent colours, hex entry and spectrum in one expandable row.
export function ColourField(props:Parameters<typeof PaintField>[0]&{fr:boolean;access?:string}) {
  const [open,show]=useState(false)
  const {name,value,fr}=props
  return <div className="vf-colour">
    <button type="button" className="vf-tone" data-access={props.access} aria-expanded={open} onClick={()=>show(!open)}>
      <span>{name}</span><b><i style={{backgroundColor:value}} className={value?'':'vf-empty'}/>{value?.toUpperCase()??(fr?'Aucune':'None')}<ChevronDown/></b>
    </button>
    {open&&<PaintField {...props}/>}
  </div>
}

export function LimitFields({a,pw,ph,width,height}:Props&{pw:number;ph:number;width:number;height:number}) {
  const {t,l,set}=tools({a})
  return <>
    <div className="pe-pair vf-limits">
      {(['minW','maxW','minH','maxH'] as const).map((name,i)=>{
        const v=l.limits?.[name]
        const page=i<2?pw:ph
        const size=i<2?width:height
        const min=i%2?Math.min(page,Math.ceil(size)):Math.ceil(page*(i<2 ? .01 : .001))
        const max=i%2?page:Math.max(min,Math.min(page,Math.floor(size)))
        const label=[t('Min width','Largeur min.'),t('Max width','Largeur max.'),t('Min height','Hauteur min.'),t('Max height','Hauteur max.')][i]
        const current=v===undefined?'':String(Math.round(page*v))
        return <label data-access="layer.limits" key={name}>{label}
          <input key={current} aria-label={label} type="number" min={min} max={max} defaultValue={current}
            placeholder={i%2?t('No limit','Aucune'):t('Auto','Auto')}
            onKeyDown={e=>{
              if(e.key==='Enter')e.currentTarget.blur()
              if(e.key==='Escape'){e.currentTarget.value=current;e.currentTarget.blur()}
            }}
            onBlur={e=>{
              if(e.target.value===current)return
              const limits={...l.limits}
              if(!e.target.value)delete limits[name]
              else {
                const n=Math.min(max,Math.max(min,Math.round(Number(e.target.value))))
                limits[name]=n/page
                if((limits.minW??0)>(limits.maxW??1)||(limits.minH??0)>(limits.maxH??1)){
                  e.target.value=current
                  return
                }
                e.target.value=String(n)
              }
              set({limits:Object.keys(limits).length?limits:undefined})
            }}/>
        </label>
      })}
    </div>
    <small>{t('Limits apply when resizing this layer or its group. Clear a field to remove its limit.','Les limites s’appliquent au redimensionnement du calque ou du groupe. Effacez une valeur pour la supprimer.')}</small>
    {l.limits&&<button className="vf-adjust" type="button" data-access="layer.limits" onClick={()=>set({limits:undefined})}><RotateCcw/>{t('Clear limits','Effacer les limites')}</button>}
  </>
}
