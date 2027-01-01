import { useState, type RefObject } from 'react'
import { Plus, Timer, X } from 'lucide-react'
import type { Pacing } from '../media/recordingLibrary'
import { localNamespace } from '../../adapters/platform'

// Milliseconds. Zero keeps the voice's own timing.
export const naturalPace:Pacing={comma:0,sentence:0,line:0,speed:1,say:[]}
// The panel is the default for every narration in this workspace.
const place=()=>'studio-voice-pace-'+localNamespace()
export function savedPace():Pacing{
  try{
    const saved=JSON.parse(localStorage.getItem(place())??'')
    const ok=['comma','sentence','line','speed'].every(key=>typeof saved[key]==='number')&&Array.isArray(saved.say)
    return ok?saved:naturalPace
  }catch{return naturalPace}
}
export function keepPace(pace:Pacing){
  try{localStorage.setItem(place(),JSON.stringify(pace))}catch{/* Still used for this session. */}
}
const presets:{name:[string,string];pace:Omit<Pacing,'say'>}[]=[
  {name:['Natural','Naturel'],pace:naturalPace},
  {name:['Calm','Posé'],pace:{comma:250,sentence:700,line:1200,speed:1}},
  {name:['Teaching','Pédagogique'],pace:{comma:400,sentence:1100,line:2000,speed:0.9}},
]
type Props={
  fr:boolean
  compact?:boolean
  busy:boolean
  pace:Pacing
  change:(pace:Pacing)=>void
  text:string
  edit:(text:string)=>void
  area:RefObject<HTMLTextAreaElement|null>
}
export function VoicePacing({fr,compact=false,busy,pace,change,text,edit,area}:Props){
  const t=(en:string,french:string)=>fr?french:en
  const [word,name]=useState('')
  const [as,sound]=useState('')
  const same=(p:Omit<Pacing,'say'>)=>p.comma===pace.comma&&p.sentence===pace.sentence&&p.line===pace.line&&p.speed===pace.speed
  function add(){
    if(!word.trim()||!as.trim())return
    const others=pace.say.filter(s=>s.word.toLowerCase()!==word.trim().toLowerCase())
    if(others.length>=100)return
    change({...pace,say:[...others,{word:word.trim(),as:as.trim()}]})
    name('');sound('')
  }
  function insert(tag:string){
    const box=area.current
    const at=box?.selectionEnd??text.length
    const next=text.slice(0,at).replace(/[ \t]+$/,'')+(at?' ':'')+tag+' '+text.slice(at).replace(/^[ \t]+/,'')
    if(next.length>1500)return
    edit(next)
    const caret=next.length-text.slice(at).replace(/^[ \t]+/,'').length
    requestAnimationFrame(()=>{box?.focus();box?.setSelectionRange(caret,caret)})
  }
  const waits:{key:'comma'|'sentence'|'line';label:string}[]=[
    {key:'comma',label:t('After commas','Après une virgule')},
    {key:'sentence',label:t('After sentences','Après une phrase')},
    {key:'line',label:t('At new lines','À la ligne')},
  ]
  const controls=<div className="gen-pacing" role="group" aria-label={t('Pauses and pace','Pauses et rythme')}>
    <div className="gen-row"><span>{t('Add a pause here','Insérer une pause')}</span>
      {['0.5s','1s','2s'].map(length=><button key={length} type="button" disabled={busy} aria-label={t('Insert pause of ','Insérer une pause de ')+length} onClick={()=>insert('[pause '+length+']')}><Timer/>{fr?length.replace('.',','):length}</button>)}
    </div>

    <div className="gen-row"><span>{t('Pace','Rythme')}</span>
      {presets.map(p=><button key={p.name[0]} type="button" disabled={busy} aria-pressed={same(p.pace)} onClick={()=>change({...pace,...p.pace,say:pace.say})}>{p.name[fr?1:0]}</button>)}
    </div>
    <details>
      <summary>{t('Set each pause and the speed','Régler chaque pause et la vitesse')}</summary>
      <small>{t('These settings apply to the whole narration. To change one place, type it in the script: [pause 3s], [pause 800ms] or [pause 0.5 min], up to 2 minutes. [speed 80%] changes the speed from there until [speed normal].','Ces réglages valent pour toute la narration. Pour un seul endroit, écrivez dans le texte : [pause 3s], [pause 800ms] ou [pause 0,5 min], jusqu’à 2 minutes. [vitesse 80%] change la vitesse jusqu’à [vitesse normale].')}</small>
      <div className="gen-waits">
        {waits.map(w=><label key={w.key}>{w.label}
          <select disabled={busy} value={pace[w.key]} onChange={e=>change({...pace,[w.key]:+e.target.value})}>
            {[...new Set([0,100,200,250,300,400,500,700,900,1100,1200,1500,2000,3000,5000,10000,pace[w.key]])].sort((a,b)=>a-b).map(ms=>
              <option key={ms} value={ms}>{ms?(ms/1000).toLocaleString(fr?'fr':'en')+' s':t('Natural','Naturelle')}</option>)}
          </select>
        </label>)}
        <label>{t('Speed','Vitesse')}
          <select disabled={busy} value={pace.speed} onChange={e=>change({...pace,speed:+e.target.value})}>
            {[0.7,0.8,0.9,1,1.1,1.2].map(v=><option key={v} value={v}>{v===1?t('Normal','Normale'):Math.round(v*100)+(fr?' %':'%')}</option>)}
          </select>
        </label>
      </div>
    </details>
    <details>
      <summary>{t('Pronunciation','Prononciation')}{pace.say.length?' · '+pace.say.length:''}</summary>
      <small>{t('Write how a name or word sounds. It applies to every narration. For one place only, type [Nguyen = win] in the script.','Écrivez un nom ou un mot comme il se prononce. Cela vaut pour toutes les narrations. Pour un seul endroit, écrivez [Nguyen = ouine] dans le texte.')}</small>
      {pace.say.map(s=><div className="gen-line" key={s.word}><span>{s.word} → {s.as}</span>
        <button type="button" disabled={busy} aria-label={t('Remove ','Retirer ')+s.word} onClick={()=>change({...pace,say:pace.say.filter(v=>v!==s)})}><X/></button></div>)}
      <div className="gen-waits">
        <label>{t('Word','Mot')}<input type="text" maxLength={60} disabled={busy} value={word} onChange={e=>name(e.target.value)}/></label>
        <label>{t('Say it like','Se prononce')}<input type="text" maxLength={80} disabled={busy} value={as} onChange={e=>sound(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();add()}}}/></label>
      </div>
      <button type="button" className="gen-add" disabled={busy||!word.trim()||!as.trim()} onClick={add}><Plus/>{t('Add word','Ajouter')}</button>
    </details>
  </div>
  if(!compact)return controls
  return <details className="gen-pacing-advanced">
    <summary><span>{t('Pace, pauses & pronunciation','Rythme, pauses et prononciation')}</span><small>{Math.round(pace.speed*100)}%</small></summary>
    {controls}
  </details>
}
