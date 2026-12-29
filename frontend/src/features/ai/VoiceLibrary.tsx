import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, Download, Pause, Play, Trash2 } from 'lucide-react'
import { Site } from './Site'
import { connectOnline, disconnectOnline, installVoice, onlineId, onlineState, problemText, removeVoice, sample, stopInstall, voiceState, type Online, type VoiceState } from './voices'

type Props={
  fr:boolean
  close:()=>void
  changed:()=>void
  choose:(engine:string)=>void
}
const languages={
  en:{tag:'en',name:['English','Anglais']},
  fr:{tag:'fr',name:['French','Français']},
}
export function VoiceLibrary({fr,close,changed,choose}:Props){
  const t=(en:string,french:string)=>fr?french:en
  const [state,load]=useState<VoiceState>()
  const [online,account]=useState<Online>()
  const [language,speak]=useState<'en'|'fr'>(fr?'fr':'en')
  const [playing,play]=useState('')
  const [problem,report]=useState('')
  const [key,type]=useState('')
  const [busy,wait]=useState(false)
  const [removing,remove]=useState('')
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
  const refresh=async()=>{
    try{load(await voiceState())}catch{report(failed)}
  }
  useEffect(()=>{
    let live=true
    void refresh()
    onlineState().then(next=>{if(live)account(next)}).catch(()=>{if(live)account({connected:false,voices:[]})})
    return ()=>{live=false;silence()}
  },[])
  useEffect(()=>{
    if(!running)return
    const timer=setInterval(()=>{
      voiceState().then(next=>{
        load(next)
        if(next.job?.state!=='running')changed()
      }).catch(()=>{})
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
  const speaker=(id:string,name:string)=><button className="gen-play" aria-label={(playing===id?t('Stop ','Arrêter '):t('Listen to ','Écouter '))+name} onClick={()=>void listen(id)}>
    {playing===id?<Pause/>:<Play/>}
  </button>
  const packs=(state?.packs??[]).map(pack=>({pack,list:state!.voices.filter(v=>v.pack===pack.id&&v.language.startsWith(language))})).filter(row=>row.list.length)
  return <div className="gen-options gen-voices">
    <div className="gen-title"><strong>{t('Voices','Voix')}</strong><button onClick={close}><ArrowLeft/>{t('Back','Retour')}</button></div>
    {problem&&<div className="gen-error" role="alert">{problem}</div>}
    <div className="gen-panel">
      <h3>{t('Download for offline use','À télécharger, puis hors ligne')}</h3>
      <small>{t('Listen first, then download the voices you like. They speak on this computer, with no account and no fee per recording.','Écoutez, puis téléchargez les voix qui vous plaisent. Elles parlent sur cet ordinateur, sans compte ni frais par enregistrement.')}</small>
      <div className="gen-types" role="group" aria-label={t('Language','Langue')}>
        {(['en','fr'] as const).map(code=><button key={code} aria-pressed={language===code} onClick={()=>speak(code)}>{languages[code].name[fr?1:0]}</button>)}
      </div>
      {state&&!state.supported&&<div className="gen-help" role="status">{t('Offline voices need Verso on a Windows, macOS or Linux computer.','Les voix hors ligne nécessitent Verso sur un ordinateur Windows, macOS ou Linux.')}</div>}
      {packs.map(({pack,list})=>{
        const job=state!.job?.pack===pack.id?state!.job:null
        return <section className="gen-provider" key={pack.id} aria-label={pack.family+' · '+list.map(v=>v.name).join(', ')}>
          {list.map(v=><div className="gen-voice" key={v.id}>
            {speaker(v.id,v.name)}
            <span><strong>{v.name}</strong><small>{v.language==='en-US'?t('American','Américain'):v.language==='en-GB'?t('British','Britannique'):t('France','France')} · {v.gender==='female'?t('Female','Féminine'):t('Male','Masculine')}</small></span>
            {pack.installed&&<button onClick={()=>choose(v.id)} aria-label={t('Use ','Utiliser ')+v.name}>{t('Use','Utiliser')}</button>}
          </div>)}
          <small>{pack.family} · {t('Licence: ','Licence : ')}<Site fr={fr} url={pack.licenceUrl}>{pack.licence}</Site> · <Site fr={fr} url={pack.source}>{t('Source','Source')}</Site></small>
          {pack.licence.startsWith('CC')&&<small>{t('Commercial use is allowed. Include this credit: ','Usage commercial autorisé. Mention à inclure : ')}{pack.credit}</small>}
          {job?.state==='running'?<>
            <progress max={job.total} value={job.done} aria-label={t('Download progress','Progression du téléchargement')}/>
            <div className="gen-line"><small role="status">{size(job.done)} / {size(job.total)}</small><button onClick={()=>act(async()=>{await stopInstall();await refresh()})}>{t('Stop download','Arrêter')}</button></div>
          </>:pack.installed?<div className="gen-line">
            <small><Check/> {t('On this computer','Sur cet ordinateur')}</small>
            {removing===pack.id?<div className="gen-actions">
              <button onClick={()=>remove('')}>{t('Cancel','Annuler')}</button>
              <button disabled={busy} onClick={()=>act(async()=>{await removeVoice(pack.id);remove('');await refresh();changed()})}>{t('Remove voices','Supprimer les voix')}</button>
            </div>:<button onClick={()=>remove(pack.id)}><Trash2/>{t('Remove','Retirer')}</button>}
          </div>:<>
            {job&&<div className="gen-help" role="alert">{job.state==='corrupt'?t('The downloaded file did not match the published one, so it was discarded. Try again.','Le fichier reçu ne correspond pas à l’original et a été supprimé. Réessayez.'):t('The download stopped. Try again to continue from where it was.','Le téléchargement s’est interrompu. Réessayez pour le reprendre.')}</div>}
            <button className="gen-main" disabled={busy||running||!state!.supported} onClick={()=>act(async()=>{await installVoice(pack.id);await refresh()})}>
              <Download/>{pack.id==='kokoro'?t('Download all Kokoro voices','Télécharger toutes les voix Kokoro'):list.length>1?t('Download both voices','Télécharger les deux voix'):t('Download ','Télécharger ')+list[0].name} · {size(pack.bytes)}
            </button>
          </>}
        </section>
      })}
      {state?.supported&&<small>{t('The first download also adds the speech engine, sherpa-onnx (Apache 2.0, with GPL-3.0 pronunciation code), as a separate program.','Le premier téléchargement ajoute aussi le moteur vocal sherpa-onnx (Apache 2.0, prononciation sous GPL-3.0), un programme distinct.')}</small>}
    </div>
    <div className="gen-panel">
      <h3>{t('Premium online voices · ElevenLabs','Voix premium en ligne · ElevenLabs')}</h3>
      <small>{t('Connect your own ElevenLabs account. It needs the internet, and each recording uses credits from your account. Free plan: personal use only, with credit to elevenlabs.io. Commercial work needs one of their paid plans.','Connectez votre compte ElevenLabs. Internet est nécessaire et chaque enregistrement utilise vos crédits. Offre gratuite : usage personnel, en citant elevenlabs.io. Un usage commercial exige une offre payante.')}</small>
      {online?.connected?<>
        {online.problem&&<div className="gen-help" role="alert">{problemText(online.problem,fr)??failed}</div>}
        {online.voices.map(v=><div className="gen-voice" key={v.id}>
          {speaker(onlineId+v.id,v.name)}
          <span><strong>{v.name}</strong><small>{v.description}</small></span>
          <button onClick={()=>choose(onlineId+v.id)} aria-label={t('Use ','Utiliser ')+v.name}>{t('Use','Utiliser')}</button>
        </div>)}
        <div className="gen-line"><small>{t('The voices speak English, French and other languages. They follow the language of your text.','Ces voix parlent français, anglais et d’autres langues, selon la langue du texte.')}</small>
          <button disabled={busy} onClick={()=>act(async()=>{silence();await disconnectOnline();account({connected:false,voices:[]});changed()})}>{t('Disconnect','Déconnecter')}</button></div>
      </>:<form onSubmit={event=>{event.preventDefault();void connect()}}>
        <label>{t('ElevenLabs API key','Clé API ElevenLabs')}
          <input type="password" autoComplete="off" spellCheck={false} value={key} maxLength={200} disabled={busy} onChange={e=>type(e.target.value)}/>
        </label>
        <small>{t('The key is kept in a private file on this computer and sent only to ElevenLabs. ','La clé reste dans un fichier privé sur cet ordinateur et n’est envoyée qu’à ElevenLabs. ')}<Site fr={fr} url="https://elevenlabs.io/app/settings/api-keys">{t('Get a key','Obtenir une clé')}</Site></small>
        <button className="gen-main" type="submit" disabled={busy||!key.trim()}>{busy?t('Checking…','Vérification…'):t('Connect','Connecter')}</button>
      </form>}
    </div>
  </div>
}
