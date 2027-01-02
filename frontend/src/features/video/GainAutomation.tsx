import {useEffect,useState} from 'react'
import {AudioLines,Plus,RotateCcw,Trash2} from 'lucide-react'
import {InspectorFold} from '../editor/InspectorFold'
import {VideoSlider} from './VideoSlider'
import {Num} from '../../ui/NumberField'
import {automationLevel,maxGainPoints,trackSegment,validGainCurve,type GainPoint,type PanPoint} from './audioMix'
import type {Soundtrack} from './motionAudio'
import './gainAutomation.css'

type Common={fr:boolean;sound:Soundtrack;time:number;duration:number;busy:boolean;canWrite:boolean}
type Props=Common&{apply:(points?:readonly GainPoint[])=>Promise<boolean>;parameter?:'pan'|'volume'}
export function PanAutomation({sound,apply,...props}:Common&{apply:(points?:readonly PanPoint[])=>Promise<boolean>}){
 return <GainAutomation {...props} sound={{...sound,gainCurve:sound.panCurve?.map(p=>({at:p.at,gain:(p.pan+1)/2}))}} parameter="pan" apply={points=>apply(points?.map(p=>({at:p.at,pan:Math.round((2*p.gain-1)*1e12)/1e12})))}/>
}
export function GainAutomation({fr,sound,time,duration,busy,canWrite,apply,parameter='volume'}:Props){
 const t=(en:string,french:string)=>fr?french:en
 const panning=parameter==='pan',baseline=panning?((sound.pan??0)+1)/2:1
 const title=panning?t('Balance curve','Courbe de balance'):t('Volume curve','Courbe de volume')
 const display=(gain:number)=>Math.round((panning?2*gain-1:gain)*100)
 const saved=JSON.stringify(sound.gainCurve??[])
 const [draft,setDraft]=useState<GainPoint[]>(()=>sound.gainCurve?.map(p=>({...p}))??[])
 const [active,select]=useState(0)
 useEffect(()=>{const next=sound.gainCurve?.map(p=>({...p}))??[];setDraft(next);select(i=>Math.min(i,Math.max(0,next.length-1)))},[saved,sound.file])
 const length=sound.buffer.duration,segment=trackSegment(sound,duration)
 const position=segment&&time>=segment.at&&time<=segment.end?Math.min(length,Math.max(0,Math.round((segment.source+time-segment.at)*1000)/1000)):undefined
 const point=draft[active],changed=JSON.stringify(draft)!==saved
 const x=(at:number)=>4+232*at/length,y=(gain:number)=>62-56*gain
 const path=draft.length?[`M4 ${y(draft[0].gain)}`,...draft.map(p=>`L${x(p.at)} ${y(p.gain)}`),`L236 ${y(draft.at(-1)!.gain)}`].join(' '):`M4 ${y(baseline)}H236`
 const disabled=busy||!canWrite
 function add(){
   if(position===undefined||draft.length>=maxGainPoints||disabled)return
   const existing=draft.findIndex(p=>Math.abs(p.at-position)<.0005)
   if(existing!==-1){select(existing);return}
   const gain=segment&&draft.length?automationLevel({...segment,gainCurve:draft},time):baseline
   const next=[...draft,{at:position,gain:Math.round(gain*1000)/1000}].sort((a,b)=>a.at-b.at)
   setDraft(next);select(next.findIndex(p=>p.at===position))
 }
 function update(gain:number){
   if(!point)return
   setDraft(prev=>prev.map((p,i)=>i===active?{...p,gain:panning?(gain/100+1)/2:gain/100}:p))
 }
 function updateTime(at:number){
   if(!point)return
   const next=draft.map((p,i)=>i===active?{...p,at}:p)
   if(validGainCurve(next,length))setDraft(next)
 }
 function remove(){
   const next=draft.filter((_,i)=>i!==active);setDraft(next);select(Math.max(0,Math.min(active,next.length-1)))
 }
 return <InspectorFold title={title} icon={AudioLines} className={panning?'pm-pan-curve':'pm-volume-curve'}
  summary={sound.gainCurve?.length?t(sound.gainCurve.length+' points',sound.gainCurve.length+' points'):t('Off','Inactive')}>
   <fieldset disabled={disabled}>
    <legend className="sr-only">{panning?t('Track balance automation','Automation de la balance de piste'):t('Track volume automation','Automation du volume de piste')}</legend>
    <svg className="pm-volume-response" viewBox="0 0 240 74" role="img" aria-label={panning?t('Source-time balance curve','Courbe de balance du fichier source'):t('Source-time volume curve','Courbe de volume du fichier source')}>
     <path d="M4 6H236 M4 34H236 M4 62H236" stroke="currentColor" strokeWidth=".6" opacity=".2" fill="none"/>
     <path d={path} stroke="var(--sv-accent)" strokeWidth="1.8" fill="none" strokeLinejoin="round"/>
     {position!==undefined&&<line x1={x(position)} x2={x(position)} y1="6" y2="62" stroke="currentColor" strokeDasharray="2 2" opacity=".5"/>}
     {draft.map((p,i)=><circle key={i} cx={x(p.at)} cy={y(p.gain)} r={i===active?3:2} fill={i===active?'var(--sv-accent)':'var(--sv-panel)'} stroke="var(--sv-accent)" strokeWidth="1.2"/>)}
     <g fontSize="8" fill="currentColor"><text x="4" y="72">0 s</text><text x="236" y="72" textAnchor="end">{length.toFixed(1)} s</text></g>
    </svg>
    <div className="pm-volume-actions">
     <button type="button" data-access="audio.gain" disabled={position===undefined||draft.length>=maxGainPoints} onClick={add} title={t('Add a point at the current playhead, following the original recording','Ajouter un point au curseur, lié à l’enregistrement original')}><Plus size={14}/>{t('Add at playhead','Ajouter au curseur')}</button>
     <button type="button" data-access="audio.gain" disabled={!draft.length} onClick={()=>{setDraft([]);select(0)}} aria-label={panning?t('Reset balance curve','Réinitialiser la balance'):t('Reset volume curve','Réinitialiser la courbe')} title={t('Reset curve','Réinitialiser')}><RotateCcw size={14}/></button>
    </div>
    {point&&<>
     <label className="pm-volume-point"><span>{t('Source point','Point source')}</span><select aria-label={t('Source point','Point source')} value={active} onChange={e=>select(+e.target.value)}>
       {draft.map((p,i)=><option key={i} value={i}>{p.at.toFixed(3)} s · {display(p.gain)}%</option>)}
     </select><button type="button" data-access="audio.gain" onClick={remove} aria-label={t('Remove volume point','Supprimer le point')} title={t('Remove point','Supprimer')}><Trash2 size={14}/></button></label>
     <div className="pm-volume-time"><span>{t('Time in source','Temps source')}</span><Num text={panning?t('Balance point time','Temps du point de balance'):t('Volume point time','Temps du point')} compact value={point.at}
       min={active?draft[active-1].at+.001:0} max={active+1<draft.length?draft[active+1].at-.001:length} step={.01} unit=" s" caption={<></>} change={updateTime} stepAccess={['audio.gain','audio.gain']}/></div>
     <VideoSlider fr={fr} numeric access="audio.gain"  label={panning?t('Point balance','Balance du point'):t('Point level','Niveau du point')} n={display(point.gain)} min={panning?-100:0} max={100} unit="%" change={update}/>
    </>}
    <div className="pm-volume-save"><small>{panning?t('−100 left · 0 centre · +100 right. Follows the recording.','−100 gauche · 0 centre · +100 droite. Suit l’enregistrement.'):t('Follows the recording when moved or trimmed.','Suit l’enregistrement après déplacement ou rognage.')}</small>
     <button type="button" className="pe-btn black" data-access="audio.gain" disabled={!changed||draft.length>0&&!validGainCurve(draft,length)}
      onClick={()=>void apply(draft.length?draft:undefined)}>{t('Apply','Appliquer')}</button>
    </div>
   </fieldset>
 </InspectorFold>
}
