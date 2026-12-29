import { stageOptions, type Stage } from './validateStage'
import './stageControls.css'
const french={
  setting:['Atelier','Terrasse','Lanterne','Côte'],
  camera:['Plan large','Duo','Pip','Nori','Lanterne','Engrenages','Vue aérienne'],
  move:['Fixe','Avancer','Orbite','Travelling','Reculer'],
  palette:['Jour','Coucher de soleil','Crépuscule','Nuit'],
  light:['Éteint','Vacillant','Allumage','Allumé'],
  gear:['Bloqué','En rotation','Chute','Remontée','Au sol'],
  speaker:['Personne','Pip','Nori','Les deux'],
  action:['Repos','Marcher','Montrer','Tendre le bras','Réparer','Saluer','S’inquiéter','Célébrer','Regarder','Masquer'],
}
export function StageControls({stage,change,fr}:{stage:Stage;change:(next:Stage)=>void;fr:boolean}){
  const t=(en:string,frText:string)=>fr?frText:en
  const choice=(field:Exclude<keyof Stage,'seed'|'wind'|'talkFrom'|'talkUntil'|'speechCurve'>,label:string)=>{
    const key=field==='pip'||field==='nori'?'action':field
    return <label>{label}<select value={stage[field]??(field==='camera'?'pair':stageOptions[key][0])}
      onChange={e=>change({...stage,[field]:e.target.value})}>
      {stageOptions[key].map((value,i)=><option key={value} value={value}>{fr?french[key][i]:value[0].toUpperCase()+value.slice(1)}</option>)}
    </select></label>
  }
  const timing=(key:'talkFrom'|'talkUntil',label:string)=><label>{label}
    <input type="number" min={0} max={86400} step="0.1" value={stage[key]??''}
      placeholder={key==='talkFrom'?'0':t('Scene end','Fin de scène')} onChange={e=>{
        const next={...stage}
        if(!e.currentTarget.value)delete next[key]
        else {
          const n=Math.max(0,Math.min(86400,e.currentTarget.valueAsNumber))
          if(!Number.isFinite(n))return
          next[key]=key==='talkFrom'?Math.min(n,next.talkUntil??86400):Math.max(n,next.talkFrom??0)
        }
        change(next)
      }}/></label>
  return <div className="stage3d-controls">
    {choice('setting',t('Setting','Décor'))}{choice('palette',t('Time of day','Heure'))}
    {choice('camera',t('Camera','Caméra'))}{choice('move',t('Camera move','Déplacement'))}
    {stage.setting!=='coast'&&<>
      {choice('pip','Pip')}{choice('nori','Nori')}{choice('gear',t('Gear','Engrenage'))}
      {choice('speaker',t('Lip sync','Parole'))}
      {stage.speaker&&stage.speaker!=='none'&&<>{timing('talkFrom',t('Speech in (s)','Début (s)'))}{timing('talkUntil',t('Speech out (s)','Fin (s)'))}</>}
    </>}
    {choice('light',t('Beacon','Feu'))}
    <label>{t('Wind','Vent')} · {Math.round((stage.wind??.25)*100)}%
      <input type="range" min={0} max={1} step={.01} value={stage.wind??.25}
        onChange={e=>change({...stage,wind:e.target.valueAsNumber})}/></label>
  </div>
}
