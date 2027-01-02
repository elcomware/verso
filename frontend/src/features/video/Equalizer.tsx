import {useEffect,useState} from 'react'
import {AudioLines} from 'lucide-react'
import {InspectorFold} from '../editor/InspectorFold'
import {VideoSlider} from './VideoSlider'
import {defaultEq,eqResponse,type EqBand} from './parametricEq'
import {mixRate} from './audioMix'
import {usePolicy} from '../../app/Policy'
import './equalizer.css'

type Effect={bands?:readonly EqBand[];set:(bands?:readonly EqBand[])=>void}
type TrackEffect=Effect&{bake:()=>void}
type Props={fr:boolean;busy:boolean}&({apply:(bands:readonly EqBand[])=>void;track?:TrackEffect;master?:never}|{master:Effect;apply?:never;track?:never})
export function Equalizer({fr,busy,apply,track,master}:Props){
 const t=(en:string,french:string)=>fr?french:en
 const rights=usePolicy()
 const effect=master??track
 const [mode,setMode]=useState<'source'|'track'>(()=>master||track?.bands?'track':'source')
 const [bands,setBands]=useState(()=>(effect?.bands??defaultEq).map(b=>({...b})))
 // A saved project undo/redo updates the master draft without closing its fold.
 useEffect(()=>{if(master)setBands((master.bands??defaultEq).map(b=>({...b})))},[master?.bands])
 const [active,setActive]=useState(1)
 const band=bands[active]
 const update=(field:keyof EqBand,value:number)=>setBands(old=>old.map((b,i)=>i===active?{...b,[field]:value}:b))
 const labels=[t('Low','Grave'),t('Mid','Médium'),t('High','Aigu')]
 // Plot the actual cascade response, before the derived source peak-safety
 // attenuation; this is a calculated response, not a live spectrum meter.
 const values=Array.from({length:145},(_,i)=>eqResponse(bands,20*1000**(i/144),mixRate))
 const range=Math.max(12,Math.ceil(Math.max(...values.map(Math.abs))/6)*6)
 const y=(db:number)=>36-30*db/range
 const path=values.map((db,i)=>(i?'L':'M')+(4+Math.round(232*i/144*100)/100)+' '+y(db).toFixed(2)).join(' ')
 const controls=
  <fieldset disabled={busy||!rights.can('projects.write')}>
   <legend className="sr-only">{t('Three-band equalizer','Égaliseur à trois bandes')}</legend>
   {track&&<label className="pm-eq-mode">{t('Apply to','Appliquer à')}
     <select aria-label={t('Equalizer application','Application de l’égaliseur')} value={mode} onChange={e=>{
       const next=e.target.value==='track'?'track':'source';setMode(next)
       setBands((next==='track'?track.bands??defaultEq:defaultEq).map(b=>({...b})))
     }}>
       <option value="source">{t('New recording','Nouvel enregistrement')}</option>
       <option value="track">{t('Track effect','Effet de piste')}</option>
     </select>
   </label>}
   <svg viewBox="0 0 240 78" className="pm-eq-response" role="img" aria-label={master?t('Calculated master EQ response','Réponse EQ générale calculée'):mode==='track'?t('Calculated track EQ response','Réponse EQ de piste calculée'):t('Calculated EQ response before peak protection','Réponse EQ calculée avant protection des crêtes')}>
    <path d="M4 6H236 M4 36H236 M4 66H236 M81 6V66 M159 6V66" fill="none" stroke="currentColor" opacity=".22" strokeWidth=".6"/>
    <path d={path} fill="none" stroke="var(--sv-accent)" strokeWidth="1.8" strokeLinejoin="round"/>
    <g fill="currentColor" fontSize="8"><text x="5" y="75">20 Hz</text><text x="81.33" y="75" textAnchor="middle">200</text><text x="158.67" y="75" textAnchor="middle">2 kHz</text><text x="208" y="75">20 kHz</text><text x="5" y="12">+{range}</text><text x="5" y="63">−{range} dB</text></g>
   </svg>
   <div className="pm-eq-band" role="group" aria-label={t('Equalizer band','Bande d’égalisation')}>
    {labels.map((name,i)=><button key={i} type="button" aria-pressed={i===active} onClick={()=>setActive(i)}>{name}</button>)}
   </div>
   <VideoSlider fr={fr} access={mode==='track'?'audio.gain':'audio.replace'} label={t('Frequency','Fréquence')} n={band.hz} min={20} max={20000} step={1} unit=" Hz" numeric change={v=>update('hz',v)}/>
   <VideoSlider fr={fr} access={mode==='track'?'audio.gain':'audio.replace'} label={t('Gain','Gain')} n={band.db} min={-12} max={12} step={.5} unit=" dB" numeric change={v=>update('db',v)}/>
   <VideoSlider fr={fr} access={mode==='track'?'audio.gain':'audio.replace'} label={t('Width (Q)','Largeur (Q)')} n={band.q} min={.2} max={8} step={.1} numeric change={v=>update('q',v)}/>
   <div className="pm-eq-actions">
    <button type="button" onClick={()=>setBands(defaultEq.map(b=>({...b})))}>{t('Reset','Réinitialiser')}</button>
    {mode==='track'&&effect?
      <button type="button" className="pe-btn black" data-access="audio.gain"
       disabled={!effect.bands&&bands.every(b=>b.db===0)} onClick={()=>{if(rights.requireAccess('audio.gain'))effect.set(bands.map(b=>({...b})))}}>{master?t('Apply master EQ','Appliquer EQ général'):t('Apply track EQ','Appliquer EQ piste')}</button>:
      <button type="button" className="pe-btn black" data-access="audio.replace"
       disabled={bands.every(b=>b.db===0)} onClick={()=>{if(rights.requireAccess('audio.replace'))apply?.(bands.map(b=>({...b})))}}>{t('Apply EQ','Appliquer EQ')}</button>}
   </div>
   {master?<small>{t('Reversible effect on the whole mix, before the master fader and limiter. Reset then apply to bypass.','Effet réversible sur tout le mixage, avant le volume général et le limiteur. Réinitialisez puis appliquez pour désactiver.')}</small>:mode==='track'&&track?<><small>{t('A reversible playback and export effect. Original recording is unchanged. Reset then apply to bypass.','Effet réversible de lecture et d’export. L’original est intact. Réinitialisez puis appliquez pour désactiver.')}</small>
    {track.bands&&<button type="button" data-access="audio.replace" onClick={()=>{if(rights.requireAccess('audio.replace'))track.bake()}}>{t('Render active EQ to recording','Appliquer EQ actif à un enregistrement')}</button>}
   </>:<small>{t('Applies to a new recording, with peak protection. The original is kept.','Crée un enregistrement avec protection des crêtes. L’original est conservé.')}</small>}
  </fieldset>
 if(master)return <div className="pm-custom-eq pm-master-eq" role="region" aria-label={t('Master equalizer','Égaliseur général')}>
  <div className="pm-master-eq-heading"><b>{t('Master EQ','EQ général')}</b>{master.bands?.some(b=>b.db!==0)&&<small aria-label={t('Master EQ active','EQ général actif')}>{t('Active','Actif')}</small>}</div>
  {controls}
 </div>
 return <InspectorFold title={t('Custom equalizer','Égaliseur personnalisé')} icon={AudioLines} className="pm-custom-eq"
  summary={track?.bands?t('Track EQ active','EQ piste actif'):bands.some(b=>b.db!==0)?t('3 bands','3 bandes'):undefined}>
  {controls}
 </InspectorFold>
}
