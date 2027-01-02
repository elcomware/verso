import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import { Plus, Minus, Timer, X, Gauge, Search, CircleHelp } from 'lucide-react'
import type { Pacing,Engine } from '../media/recordingLibrary'
import { localNamespace } from '../../adapters/platform'
import {directSpeech,directExpression,type Direction,type ExpressionCue} from './speechDirection'
import {directionOptions,type DirectionOption} from './voices'
import {loadSpeller} from '../spelling/dictionary'
import {naturalPace,parseVoiceDefaults,paceForLanguage,mergeVoiceDefaults,replacePronunciation,type VoiceLanguage} from './voiceDefaults'
export {naturalPace} from './voiceDefaults'

// Timing is shared as before; pronunciation defaults are isolated by the
// selected voice's language within the active workspace.
const place=()=>'studio-voice-pace-'+localNamespace()
export function savedPace(language:VoiceLanguage='en'):Pacing{
  try{return paceForLanguage(parseVoiceDefaults(localStorage.getItem(place())),language)}
  catch{return paceForLanguage(parseVoiceDefaults(null),language)}
}
export function keepPace(pace:Pacing,language:VoiceLanguage='en'){
  try{
    const key=place(),state=parseVoiceDefaults(localStorage.getItem(key))
    localStorage.setItem(key,JSON.stringify(mergeVoiceDefaults(state,language,pace)))
  }catch{/* Still used for this session. */}
}
const presets:{name:[string,string];pace:Omit<Pacing,'say'>}[]=[
  {name:['Natural','Naturel'],pace:naturalPace},
  {name:['Calm','Posé'],pace:{comma:250,sentence:700,line:1200,speed:1}},
  {name:['Teaching','Pédagogique'],pace:{comma:400,sentence:1100,line:2000,speed:0.9}},
]
type Props={
  fr:boolean
  language?:'en'|'fr'
  compact?:boolean
  expression?:boolean
  directionMode?:Engine['directionMode']
  naturalAudition?:boolean
  useNaturalAudition?:()=>void
  busy:boolean
  pace:Pacing
  change:(pace:Pacing)=>void
  text:string
  edit:(text:string)=>void
  area:RefObject<HTMLTextAreaElement|null>
}
function SpeechHint({label,children}:{label:string;children:string}){
  const [open,show]=useState(false),id=useId()
  return <span className="gen-speech-tip" onMouseLeave={()=>show(false)}>
    <button type="button" aria-label={label} aria-expanded={open} aria-controls={open?id:undefined}
      title={children} onClick={()=>show(!open)} onBlur={()=>show(false)}><CircleHelp size={15}/></button>
    {open&&<small id={id} role="tooltip">{children}</small>}
  </span>
}
export function VoicePacing({fr,language=fr?'fr':'en',compact=false,expression=false,directionMode='chatterbox',naturalAudition=false,useNaturalAudition,busy,pace,change,text,edit,area}:Props){
  const t=(en:string,french:string)=>fr?french:en
  const [word,name]=useState('')
  const [as,sound]=useState('')
  const [customPause,setCustomPause]=useState(3)
  const [message,setMessage]=useState('')
  const [catalogue,setCatalogue]=useState<DirectionOption[]>([])
  const [group,setGroup]=useState<DirectionOption['group']>('reaction')
  const [tag,setTag]=useState('')
  useEffect(()=>{
    if(!expression)return
    let live=true
    directionOptions().then(v=>{if(live)setCatalogue(v)}).catch(()=>{if(live)setCatalogue([])})
    return ()=>{live=false}
  },[expression])
  useEffect(()=>{setTag('')},[group,directionMode])

  const [section,setSection]=useState<'direction'|'timing'|'words'>()
  const toggle=(next:typeof section)=>setSection(old=>old===next?undefined:next)
  const [lookup,setLookup]=useState<{word:string;lang:'en'|'fr';found:boolean;choices:string[]}|null>()
  const lookupSequence=useRef(0)
  useEffect(()=>{name('');sound('');setLookup(undefined);lookupSequence.current++},[language])
  function rename(value:string){name(value);setLookup(undefined);lookupSequence.current++}
  async function checkWord(){
    const input=word.trim(),seq=++lookupSequence.current
    if(!input)return
    setLookup(null)
    try{
      const speller=await loadSpeller(language)
      if(seq!==lookupSequence.current)return
      setLookup({word:input,lang:language,found:speller.has(input),choices:speller.suggest(input).slice(0,4)})
    }catch{if(seq===lookupSequence.current)setLookup(undefined)}
  }

  const same=(p:Omit<Pacing,'say'>)=>p.comma===pace.comma&&p.sentence===pace.sentence&&p.line===pace.line&&p.speed===pace.speed
  const normalizedWord=word.trim().normalize('NFKC').toLocaleLowerCase(language)
  const canAdd=!!word.trim()&&!!as.trim()&&(pace.say.length<100||pace.say.some(s=>s.word.normalize('NFKC').toLocaleLowerCase(language)===normalizedWord))
  function add(){
    if(!canAdd)return
    const next=replacePronunciation(pace.say,{word,as},language)
    change({...pace,say:next})
    rename('');sound('')
  }
  function applyDirection(action:Direction,seconds?:number){
    const box=area.current
    const result=directSpeech(text,box?.selectionStart??text.length,box?.selectionEnd??text.length,action,seconds)
    if(!result){setMessage(t('Select a phrase or check the script length and pause value.','Sélectionnez une phrase ou vérifiez la longueur du texte et la durée de pause.'));return}
    setMessage('');edit(result.text)
    requestAnimationFrame(()=>{box?.focus();box?.setSelectionRange(result.caret,result.caret)})
  }
  function insertExpression(cue:ExpressionCue){
    const box=area.current
    const result=directExpression(text,box?.selectionStart??text.length,cue)
    if(!result){setMessage(t('The script is too long.','Le texte est trop long.'));return}
    edit(result.text);setMessage('')
    requestAnimationFrame(()=>{box?.focus();box?.setSelectionRange(result.caret,result.caret)})
  }
  const expressiveCues:{cue:ExpressionCue;label:string}[]=directionMode==='qwen'?[{cue:'warmly',label:t('Warm','Chaleureux')},{cue:'sarcastic',label:t('Sarcasm','Sarcasme')},{cue:'whispering',label:t('Whisper','Chuchoter')},{cue:'slowly',label:t('Slow','Lent')},{cue:'narration',label:t('Narration','Narration')}]:[
    {cue:'sarcastic',label:t('Sarcasm','Sarcasme')},{cue:'chuckle',label:t('Chuckle','Petit rire')},
    {cue:'laugh',label:t('Laugh','Rire')},{cue:'whispering',label:t('Whisper','Chuchoter')},
    {cue:'narration',label:t('Narration','Narration')}
  ]
  const groups:{id:DirectionOption['group'];label:string}[]=[
    {id:'reaction',label:t('Vocal reactions','Réactions vocales')},{id:'projection',label:t('Volume & projection','Volume et projection')},
    {id:'emotion',label:t('Emotion & mood','Émotion et humeur')},{id:'delivery',label:t('Tone & delivery','Ton et interprétation')},
    {id:'pacing',label:t('Pacing & rhythm','Rythme et pauses')}
  ]
  const supported=(option:DirectionOption)=>option.supported.includes(directionMode)||option.supported.includes('all')
  const listed=catalogue.filter(v=>v.group===group)
  const expressionControls=expression?<div className="gen-pacing gen-expression" role="group" aria-label={t('Voice expression','Expression vocale')}>
    <div className="gen-row"><span className="gen-speech-label">{t('Expression','Expression')}<SpeechHint label={t('About expression','À propos de l’expression')}>{t('Insert a cue before the selected words. Narration returns to normal delivery. This expressive voice uses natural speed.','Insérez une indication avant les mots sélectionnés. Narration reprend le ton normal. Cette voix expressive utilise la vitesse naturelle.')}</SpeechHint></span>
      {expressiveCues.map(({cue,label})=><button key={cue} disabled={busy} type="button" onClick={()=>insertExpression(cue)}>{label}</button>)}
    </div>
    <details className="gen-pacing-advanced gen-directions">
      <summary><span>{t('All speech directions','Toutes les indications vocales')}</span><small>{t('5 families','5 familles')}</small></summary>
      {catalogue.length?<div className="gen-direction-fields">
        <label>{t('Category','Catégorie')}<select aria-label={t('Direction category','Catégorie d’indication')} value={group} onChange={e=>setGroup(e.target.value as DirectionOption['group'])}>{groups.map(g=><option key={g.id} value={g.id}>{g.label}</option>)}</select></label>
        <label>{t('Direction','Indication')}<select aria-label={t('Speech direction','Indication vocale')} value={tag} onChange={e=>setTag(e.target.value)}>
          <option value="" disabled>{t('Choose a direction','Choisir une indication')}</option>
          {listed.map(v=><option key={v.tag} value={v.tag} disabled={!supported(v)}>{v.tag}{supported(v)?'':t(' · unavailable',' · indisponible')}</option>)}
        </select></label>
        <button type="button" disabled={busy||!listed.some(v=>v.tag===tag&&supported(v))} onClick={()=>insertExpression(tag)}>{t('Insert direction','Insérer l’indication')}</button>
        <small>{t('Grey cues are not supported by this voice. English cue names work with French text. Audition model-dependent acting. Exact pauses are timed by Verso.','Les indications grisées ne sont pas prises en charge. Les noms anglais fonctionnent avec le texte français. Écoutez l’interprétation du modèle. Verso mesure les pauses exactes.')}</small>
      </div>:<small>{t('Direction catalogue unavailable.','Catalogue indisponible.')}</small>}
    </details>
    {pace.speed!==1&&<div className="gen-row"><small>{naturalAudition?t('Natural speed for this audition; saved preference unchanged.','Vitesse naturelle pour cet essai ; préférence enregistrée inchangée.'):t('This voice requires natural numeric speed. Your saved preference stays unchanged.','Cette voix exige une vitesse numérique naturelle. Votre préférence enregistrée reste inchangée.')}</small><button type="button" aria-pressed={naturalAudition} disabled={busy||naturalAudition} onClick={()=>useNaturalAudition?.()}>{t('Use 100% for this audition','Utiliser 100 % pour cet essai')}</button></div>}
    {message&&<small role="status">{message}</small>}
  </div>:null
  const waits:{key:'comma'|'sentence'|'line';label:string}[]=[
    {key:'comma',label:t('After commas','Après une virgule')},
    {key:'sentence',label:t('After sentences','Après une phrase')},
    {key:'line',label:t('At new lines','À la ligne')},
  ]
  const controls=<div className="gen-pacing" role="group" aria-label={t('Pauses and pace','Pauses et rythme')}>
    <div className="gen-row"><span className="gen-speech-label">{t('Add a pause here','Insérer une pause')}<SpeechHint label={t('About pauses','À propos des pauses')}>{t('Insert silence at the cursor or after the selected words.','Insérez un silence au curseur ou après la sélection.')}</SpeechHint></span>
      {['0.5s','1s','2s'].map(length=><button key={length} type="button" disabled={busy} aria-label={t('Insert pause of ','Insérer une pause de ')+length} onClick={()=>applyDirection('pause',Number(length.slice(0,-1)))}><Timer/>{fr?length.replace('.',','):length}</button>)}
    </div>

    <div className="gen-row"><span className="gen-speech-label">{t('Pace','Rythme')}<SpeechHint label={t('About pace','À propos du rythme')}>{t('Presets set the global speed and natural gaps for the whole recording.','Les préréglages définissent la vitesse et les pauses de tout l’enregistrement.')}</SpeechHint></span>
      {presets.map(p=><button key={p.name[0]} type="button" disabled={busy||(expression&&p.pace.speed!==1)} aria-pressed={same(p.pace)} onClick={()=>change({...pace,...p.pace,say:pace.say})}>{p.name[fr?1:0]}</button>)}
    </div>
    <section className="gen-speech-section">
      <div className="gen-section-heading"><button type="button" className="gen-section-toggle" aria-expanded={section==='direction'} onClick={()=>toggle('direction')}>{t('Direct a phrase','Diriger une phrase')}{section==='direction'?<Minus/>:<Plus/>}</button>
        <SpeechHint label={t('About phrase direction','À propos de la phrase')}>{t('Select a phrase or place the cursor. Speed markers and punctuation guide the voice; intonation depends on the selected model.','Sélectionnez une phrase ou placez le curseur. La vitesse et la ponctuation guident la voix ; l’intonation dépend du modèle.')}</SpeechHint></div>
      {section==='direction'&&<div className="gen-section-body">
      <div className="gen-row gen-direction">
        <button type="button" disabled={busy||expression} onClick={()=>applyDirection('slow')}><Gauge/>{t('Slow selected phrase','Ralentir la phrase')}</button>
        <button type="button" disabled={busy||expression} onClick={()=>applyDirection('normal')}>{t('Normal pace here','Rythme normal ici')}</button>
      </div>
      <div className="gen-row gen-direction">
        <label>{t('Custom pause (s)','Pause personnalisée (s)')}<input type="number" min=".1" max="120" step=".1" value={customPause} onChange={e=>setCustomPause(e.currentTarget.valueAsNumber)} disabled={busy}/></label>
        <button type="button" disabled={busy||!Number.isFinite(customPause)||customPause<=0||customPause>120} onClick={()=>applyDirection('pause',customPause)}><Timer/>{t('Insert pause','Insérer une pause')}</button>
      </div>
      <div className="gen-row gen-direction" role="group" aria-label={t('Phrase punctuation','Ponctuation de la phrase')}>
        <button type="button" disabled={busy} onClick={()=>applyDirection('statement')}>{t('Statement .','Affirmation .')}</button>
        <button type="button" disabled={busy} onClick={()=>applyDirection('question')}>{t('Question ?','Question ?')}</button>
        <button type="button" disabled={busy} onClick={()=>applyDirection('exclaim')}>{t('Exclamation !','Exclamation !')}</button>
      </div>
      {message&&<small role="status">{message}</small>}
      </div>}
    </section>
    <section className="gen-speech-section">
      <div className="gen-section-heading"><button type="button" className="gen-section-toggle" aria-expanded={section==='timing'} onClick={()=>toggle('timing')}>{t('Set each pause and the speed','Régler chaque pause et la vitesse')}{section==='timing'?<Minus/>:<Plus/>}</button>
        <SpeechHint label={t('About timing','À propos des pauses et de la vitesse')}>{t('Applies to the whole recording. For a specific section use Direct a phrase.','S’applique à tout l’enregistrement. Pour une section précise, utilisez Diriger une phrase.')}</SpeechHint></div>
      {section==='timing'&&<div className="gen-section-body">
      <div className="gen-waits">
        {waits.map(w=><label key={w.key}>{w.label}
          <select disabled={busy} value={pace[w.key]} onChange={e=>change({...pace,[w.key]:+e.target.value})}>
            {[...new Set([0,100,200,250,300,400,500,700,900,1100,1200,1500,2000,3000,5000,10000,pace[w.key]])].sort((a,b)=>a-b).map(ms=>
              <option key={ms} value={ms}>{ms?(ms/1000).toLocaleString(fr?'fr':'en')+' s':t('Natural','Naturelle')}</option>)}
          </select>
        </label>)}
        <label>{t('Speed','Vitesse')}
          <select disabled={busy||expression} value={pace.speed} onChange={e=>change({...pace,speed:+e.target.value})}>
            {[0.7,0.8,0.9,1,1.1,1.2].map(v=><option key={v} value={v}>{v===1?t('Normal','Normale'):Math.round(v*100)+(fr?' %':'%')}</option>)}
          </select>
        </label>
      </div></div>}
    </section>
    <section className="gen-speech-section">
      <div className="gen-section-heading"><button type="button" className="gen-section-toggle" aria-expanded={section==='words'} onClick={()=>toggle('words')}>{t('Pronunciation','Prononciation')}{pace.say.length?' · '+pace.say.length:''}{section==='words'?<Minus/>:<Plus/>}</button>
        <SpeechHint label={t('About pronunciation','À propos de la prononciation')}>{t('Write how a word sounds. Rules are saved separately for English and French in this workspace; the dictionary checks spelling, not pronunciation.','Écrivez le mot comme il se prononce. Les règles sont distinctes pour le français et l’anglais dans cet espace ; le dictionnaire vérifie l’orthographe, pas la prononciation.')}</SpeechHint></div>
      {section==='words'&&<div className="gen-section-body">
      <small>{language==='fr'?t('French pronunciation rules','Règles de prononciation françaises'):t('English pronunciation rules','Règles de prononciation anglaises')}</small>
      {pace.say.map(s=><div className="gen-line" key={s.word}><span>{s.word} → {s.as}</span>
        <button type="button" disabled={busy} aria-label={t('Remove ','Retirer ')+s.word} onClick={()=>change({...pace,say:pace.say.filter(v=>v!==s)})}><X/></button></div>)}
      <div className="gen-waits">
        <label>{t('Word','Mot')}<input type="text" maxLength={60} disabled={busy} value={word} onChange={e=>rename(e.target.value)}/></label>
        <label>{t('Say it like','Se prononce')}<input type="text" maxLength={80} disabled={busy} value={as} onChange={e=>sound(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();add()}}}/></label>
      </div>
      <div className="gen-row gen-dictionary">
        <button type="button" disabled={busy} onClick={()=>{const box=area.current;if(box){const chosen=text.slice(box.selectionStart,box.selectionEnd).trim();if(chosen)rename(chosen.slice(0,60))}}}>{t('Use selected word','Utiliser le mot sélectionné')}</button>
        <button type="button" disabled={busy||!word.trim()||lookup===null} onClick={()=>void checkWord()}><Search/>{t('Check dictionary','Consulter le dictionnaire')}</button>
      </div>
      {lookup===null&&<small role="status">{t('Checking the on-device dictionary…','Consultation du dictionnaire local…')}</small>}
      {lookup&&lookup.word===word.trim()&&lookup.lang===language&&<div className="gen-dictionary-result" role="status">
        <small>{(language==='fr'?'FR':'EN')+' · '}{lookup.found?t('Word found in dictionary.','Mot présent dans le dictionnaire.'):t('Not found; names and specialist terms can still be used.','Mot absent ; les noms et termes spécialisés restent utilisables.')}</small>
        {!lookup.found&&lookup.choices.length>0&&<small>{t('Spelling suggestions (not pronunciations): ','Suggestions orthographiques (pas phonétiques) : ')}{lookup.choices.join(' · ')}</small>}
      </div>}
      <button type="button" className="gen-add" disabled={busy||!canAdd} onClick={add}><Plus/>{t('Add word','Ajouter')}</button>
    </div>}
    </section>
  </div>
  if(!compact)return <>{expressionControls}{controls}</>
  return <>{expressionControls}<details className="gen-pacing-advanced">
    <summary><span>{t('Pace, pauses & pronunciation','Rythme, pauses et prononciation')}</span><small>{Math.round(pace.speed*100)}%</small></summary>
    {controls}
  </details></>
}
