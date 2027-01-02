import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, Download, Pause, Play, Trash2 } from 'lucide-react'
import { Dialog } from '../../ui/UI'
import { voiceCatalogue, voiceDisplayName, type VoiceLanguage } from './voiceCatalogue'
import { Site } from './Site'
import {GeminiVoiceConnection} from './GeminiVoiceConnection'
import { connectOnline, disconnectOnline, installVoice, onlineId, onlineState, problemText, removeVoice, sample, stopInstall, voiceState, type Online, type VoiceState } from './voices'

type Props={
  fr:boolean
  compact?:boolean
  close:()=>void
  changed:()=>void
  // Selects a voice; the library stays open unless it was the person's last step.
  choose?:(engine:string,stay?:boolean)=>void
}
const languages={
  all:{tag:'all',name:['All languages','Toutes les langues']},
  en:{tag:'en',name:['English','Anglais']},
  fr:{tag:'fr',name:['French','Français']},
}
export function VoiceLibrary({fr,compact=false,close,changed,choose}:Props){
  const t=(en:string,french:string)=>fr?french:en
  const [state,load]=useState<VoiceState>()
  const [online,account]=useState<Online>()
  const [language,speak]=useState<VoiceLanguage>('all')
  const [query,search]=useState('')
  const searchField=useRef<HTMLInputElement>(null)
  const [premium,showPremium]=useState(false)
  const [playing,play]=useState('')
  const [problem,report]=useState('')
  const [key,type]=useState('')
  const [busy,wait]=useState(false)
  const [removing,remove]=useState('')
  const [review,inspect]=useState('')
  const voice=state?.voices.find(item=>item.id===review)
  const model=voice&&state?.packs.find(item=>item.id===voice.pack)
  const [selected,select]=useState('')
  const [ready,announce]=useState('')
  const pending=useRef('')
  const player=useRef<HTMLAudioElement|null>(null)
  const wanted=useRef('')
  const failed=t('Voices are unavailable. Try again.','Voix indisponibles. Réessayez.')
  const running=state?.job?.state==='running'
  const size=(bytes:number)=>Math.max(1,Math.round(bytes/1e6))+' '+t('MB','Mo')

  const silence=()=>{
    wanted.current=''
    if(player.current){player.current.pause();URL.revokeObjectURL(player.current.src);player.current=null}
    play('')
  }
  const request=useRef(0)
  const refresh=async(checkInstall=false)=>{
    const generation=++request.current
    try{
      const next=await voiceState()
      if(request.current!==generation)return
      load(next)
      if(!checkInstall||next.job?.state==='running')return
      // Small or resumed downloads can finish before the first progress poll.
      // Register only the pack the server reports as installed.
      changed()
      const selectedVoice=next.voices.find(v=>v.id===pending.current)
      if(selectedVoice&&next.packs.some(p=>p.id===selectedVoice.pack&&p.installed)){
        announce(selectedVoice.name)
        choose?.(selectedVoice.id,true)
      }
    }catch{if(request.current===generation)report(failed)}
  }
  useEffect(()=>{
    let live=true
    void refresh()
    if(choose)onlineState().then(next=>{if(live)account(next)}).catch(()=>{if(live)account({connected:false,voices:[]})})
    return ()=>{live=false;request.current++;silence()}
  },[])
  useEffect(()=>{
    if(!running)return
    let polling=false
    const timer=setInterval(()=>{
      if(polling)return
      polling=true
      void refresh(true).finally(()=>{polling=false})
    },1000)
    return ()=>clearInterval(timer)
  },[running])

  async function listen(id:string){
    const stop=playing===id
    silence()
    if(stop)return
    report('');play(id);wanted.current=id
    try{
      const file=await sample(id)
      if(wanted.current!==id)return
      const audio=new Audio(URL.createObjectURL(file))
      player.current=audio
      audio.onended=silence
      await audio.play()
    }catch{
      if(wanted.current!==id)return
      silence()
      report(id.startsWith(onlineId)?t('The sample could not be played. Online samples need an internet connection.','Impossible de lire l’extrait. Les extraits en ligne nécessitent internet.'):t('The sample could not be played.','Impossible de lire l’extrait.'))
    }
  }
  async function act(action:()=>Promise<void>){
    if(busy)return
    wait(true);report('')
    try{await action()}catch(error){
      report(problemText(error instanceof Error?error.message:'',fr)??failed)
    }finally{wait(false)}
  }
  const connect=()=>act(async()=>{
    await connectOnline(key.trim())
    type('')
    account(await onlineState())
    changed()
  })
  const speaker=(id:string,name:string)=><button aria-label={(playing===id?t('Stop ','Arrêter '):t('Preview ','Écouter '))+name} onClick={()=>void listen(id)}>
    {playing===id?<><Pause/>{t('Stop','Arrêter')}</>:<><Play/>{t('Preview','Écouter')}</>}
  </button>
  const mark=(id:string)=>{pending.current=id;select(id);announce('')}
  const fetchVoice=(id:string,pack:string)=>act(async()=>{mark(id);await installVoice(pack);await refresh(true)})
  useEffect(()=>{if(compact)searchField.current?.focus({preventScroll:true})},[compact])
  const closeReview=()=>{silence();inspect('')}
  const packs=voiceCatalogue(state,language,query)
  const matches=packs.reduce((total,row)=>total+row.list.length,0)
  return <div className="gen-options gen-voices" data-compact={compact} aria-label={compact?t('Voice library','Bibliothèque de voix'):undefined}>
    {voice&&model&&<Dialog title={t('Download voice','Télécharger la voix')} width={compact?540:510} close={closeReview}>
      <div className="gen-panel voice-download" data-compact={compact}>
        <div className="voice-model-card">
          {compact&&speaker(voice.id,voiceDisplayName(state!,voice,model))}
          <h3>{voice.name} · {voice.language}</h3>
        </div>
        <div>{model.family} · <Site fr={fr} url={model.source}>{t('Model source','Source du modèle')}</Site></div>
        <div>{t('Licence: ','Licence : ')}<Site fr={fr} url={model.licenceUrl}>{model.licence}</Site></div>
        <div className="gen-help">
          {t('Check the licence and required credit for your intended use.','Vérifiez la licence et les crédits requis pour cet usage.')}
          {model.credit&&<p>{model.credit}</p>}
        </div>
        <strong>{t('Download size: ','Taille : ')}{size(model.bytes)}</strong>
        <small>{t('Stored in your local voice library. The first download also installs the speech engine.','Stockage dans votre bibliothèque de voix locale. Le premier téléchargement installe également le moteur vocal.')}</small>
        <div className="gen-actions">
          <button type="button" onClick={closeReview}>{t('Cancel','Annuler')}</button>
          <button type="button" className="sb dark" disabled={busy||running||!state?.supported||model.installed}
            onClick={()=>{closeReview();void fetchVoice(voice.id,model.id)}}><Download/>{t('Download voice','Télécharger la voix')}</button>
        </div>
      </div>
    </Dialog>}
    <div className="gen-title voice-library-title"><strong>{compact?t('Voice library','Bibliothèque de voix'):t('Voice library','Bibliothèque de voix')}</strong><button onClick={close}><ArrowLeft/>{t('Back','Retour')}</button></div>
    {problem&&<div className="gen-error" role="alert">{problem}</div>}
    {ready&&<div className="gen-help" role="status">{ready} {choose?t('is ready and selected.','est prête et sélectionnée.'):t('is ready.','est prête.')}
      <div className="gen-actions"><button onClick={close}>{choose?t('Write your script','Écrire le texte'):t('Done','Terminé')}</button></div></div>}
    <div className="gen-panel gen-offline-voices">
      {!compact&&<h3>{t('Download for offline use','À télécharger, puis hors ligne')}</h3>}
      <small>{compact?t('Preview, then download a voice for offline narration. No account or fee per recording.','Écoutez, puis téléchargez une voix pour la narration hors ligne. Aucun compte ni frais par enregistrement.'):t('Listen, choose and download. Offline voices run on this computer without an account or recording fees.','Écoutez, choisissez et téléchargez. Les voix hors ligne fonctionnent sur cet appareil sans compte ni frais d’enregistrement.')}</small>
      <div className="gen-voice-filters"><div className="gen-types" role="group" aria-label={t('Language','Langue')}>
        {(['all','en','fr'] as const).map(code=><button key={code} aria-pressed={language===code} onClick={()=>speak(code)}>{languages[code].name[fr?1:0]}</button>)}
      </div>
      <label className="gen-voice-filter">
        <span>{t('Search voices','Rechercher des voix')}</span>
        <input ref={searchField} type="search" aria-label={t('Search voices','Rechercher des voix')} value={query} onChange={e=>search(e.target.value)} maxLength={100}
          placeholder={t('Name, language or engine','Nom, langue ou moteur')}/>
        {state&&<small role="status">{matches} / {state.voices.length} {t('offline voices','voix hors ligne')}</small>}
      </label></div>
      {state&&!matches&&<small>{t('No offline voices match your search.','Aucune voix hors ligne ne correspond à votre recherche.')}</small>}
      {state&&!state.supported&&<div className="gen-help" role="status">{t('Offline voices need Verso on a Windows, macOS or Linux computer.','Les voix hors ligne nécessitent Verso sur un ordinateur Windows, macOS ou Linux.')}</div>}
      <div className="gen-voice-list" tabIndex={compact?0:undefined} aria-label={compact?t('Available offline voices','Voix hors ligne disponibles'):undefined}>
      {packs.map(({pack,list,all,running:activeDownload})=>{
        const job=state!.job?.pack===pack.id?state!.job:null
        return <section className="gen-provider" data-voice-count={list.length} data-installed={pack.installed||undefined} data-multi-voice={list.length>1||undefined} key={pack.id} aria-label={pack.family+' · '+(list.length?list.map(v=>v.name).join(', '):t('Download in progress','Téléchargement en cours'))}>
          {activeDownload&&job?<>{!list.length&&<small>{pack.family} · {t('Download continues outside the current filter.','Le téléchargement continue hors du filtre actuel.')}</small>}
            <progress max={job.total} value={job.done} aria-label={t('Download progress','Progression du téléchargement')}/>
            <div className="gen-line"><small role="status">{size(job.done)} / {size(job.total)}</small><button onClick={()=>act(async()=>{await stopInstall();await refresh()})}>{t('Stop download','Arrêter le téléchargement')}</button></div>
          </>:pack.installed?<div className="gen-line">
            <small><Check/> {t('On this computer','Sur cet ordinateur')}</small>
            {removing===pack.id?<div className="gen-actions">
              <button onClick={()=>remove('')}>{t('Cancel','Annuler')}</button>
              <button disabled={busy} onClick={()=>act(async()=>{await removeVoice(pack.id);remove('');if(all.some(v=>v.id===selected))mark('');await refresh();changed()})}>{t('Remove voices','Supprimer les voix')}</button>
            </div>:<button onClick={()=>remove(pack.id)}><Trash2/>{t('Remove','Retirer')}</button>}
          </div>:<>
            {job&&<div className="gen-help" role="alert">{job.state==='corrupt'?t('The downloaded file did not match the published one, so it was discarded. Try again.','Le fichier reçu ne correspond pas à l’original et a été supprimé. Réessayez.'):t('The download stopped. Try again to continue from where it was.','Le téléchargement s’est interrompu. Réessayez pour le reprendre.')}</div>}
            <small>{all.length>1?t('One download includes '+all.length+' voices: ','Un téléchargement inclut '+all.length+' voix : '):t('Download size: ','Taille : ')}{size(pack.bytes)}</small>
          </>}
          {list.map(v=>{const name=voiceDisplayName(state!,v,pack);return <div className="gen-voice" key={v.id}>
            <span><strong>{name}</strong><small>{v.language==='en-US'?t('American','Américain'):v.language==='en-GB'?t('British','Britannique'):t('France','France')} · {v.gender==='female'?t('Female','Féminine'):t('Male','Masculin')}</small></span>
            <div className="gen-row">
              {speaker(v.id,name)}
              {choose&&<button aria-pressed={selected===v.id} aria-label={(selected===v.id?t('Selected: ','Choisie : '):t('Select ','Choisir '))+name}
                onClick={()=>pack.installed?choose(v.id):mark(selected===v.id?'':v.id)}>{selected===v.id?<><Check/>{t('Selected','Choisie')}</>:t('Select','Choisir')}</button>}
              {!pack.installed&&<button disabled={busy||running||!state!.supported} aria-label={t('Download ','Télécharger ')+name} onClick={()=>{silence();inspect(v.id)}}><Download/>{t('Download','Télécharger')}</button>}
            </div>
          </div>})}
          <small>{pack.family} · {t('Licence: ','Licence : ')}<Site fr={fr} url={pack.licenceUrl}>{pack.licence}</Site> · <Site fr={fr} url={pack.source}>{t('Source','Source')}</Site></small>
          {pack.licence.startsWith('CC')&&<small>{t('Commercial use is allowed. Include this credit: ','Usage commercial autorisé. Mention à inclure : ')}{pack.credit}</small>}
        </section>
      })}
      </div>{state?.supported&&<small>{t('The first download also adds the speech engine, sherpa-onnx (Apache 2.0, with GPL-3.0 pronunciation code), as a separate program.','Le premier téléchargement ajoute aussi le moteur vocal sherpa-onnx (Apache 2.0, prononciation sous GPL-3.0), un programme distinct.')}</small>}
    </div>
    {choose&&<GeminiVoiceConnection fr={fr} changed={changed} choose={choose}/>}
    {choose&&<GeminiVoiceConnection fr={fr} changed={changed} choose={choose} provider='fish'/>}
    {choose&&<div className="gen-panel gen-online-panel">
      {<button type="button" className="gen-premium-toggle" aria-expanded={premium} onClick={()=>showPremium(!premium)}>
        {t('Premium online voices · ElevenLabs','Voix premium en ligne · ElevenLabs')}
        <span>{premium?t('Hide','Masquer'):t('Show','Afficher')}</span>
      </button>}
      {premium&&<>
      <small>{t('Connect your own ElevenLabs account. It needs the internet, and each recording uses credits from your account. Free plan: personal use only, with credit to elevenlabs.io. Commercial work needs one of their paid plans.','Connectez votre compte ElevenLabs. Internet est nécessaire et chaque enregistrement utilise vos crédits. Offre gratuite : usage personnel, en citant elevenlabs.io. Un usage commercial exige une offre payante.')}</small>
      {online?.connected?<>
        {online.problem&&<div className="gen-help" role="alert">{problemText(online.problem,fr)??failed}</div>}
        {online.voices.map(v=><div className="gen-voice" key={v.id}>
          <span><strong>{v.name}</strong><small>{v.description}</small></span>
          <div className="gen-row">
            {speaker(onlineId+v.id,v.name)}
            <button onClick={()=>choose(onlineId+v.id)} aria-label={t('Select ','Choisir ')+v.name}>{t('Select','Choisir')}</button>
          </div>
        </div>)}
        <div className="gen-line"><small>{t('The voices speak English, French and other languages. They follow the language of your text.','Ces voix parlent français, anglais et d’autres langues, selon la langue du texte.')}</small>
          <button disabled={busy} onClick={()=>act(async()=>{silence();await disconnectOnline();account({connected:false,voices:[]});changed()})}>{t('Disconnect','Déconnecter')}</button></div>
      </>:<form onSubmit={event=>{event.preventDefault();void connect()}}>
        <label>{t('ElevenLabs API key','Clé API ElevenLabs')}
          <input type="password" autoComplete="off" spellCheck={false} value={key} maxLength={200} disabled={busy} onChange={e=>type(e.target.value)}/>
        </label>
        <small>{t('The key is kept in a private file on this computer and sent only to ElevenLabs. ','La clé reste dans un fichier privé sur cet ordinateur et n’est envoyée qu’à ElevenLabs. ')}<Site fr={fr} url="https://elevenlabs.io/app/settings/api-keys">{t('Get a key','Obtenir une clé')}</Site></small>
        <button className="gen-main" type="submit" disabled={busy||!key.trim()}>{busy?t('Checking…','Vérification…'):t('Connect','Connecter')}</button>
      </form>}</>}
    </div>}
    {compact&&<footer className="gen-voice-footer"><button onClick={close}>{t('Done','Terminé')}</button></footer>}
  </div>
}
