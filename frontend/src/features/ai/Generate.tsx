import { usePolicy } from '../../app/Policy'
import {saveBlob,localNamespace} from '../../adapters/platform'
import { PreviewActions } from '../plans/PreviewActions'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, AudioLines, Check, ChevronRight, Clapperboard, Download, HardDrive, History, Image as ImageIcon, Layers, LoaderCircle, Mic, Plus, Component, Trash2, Workflow } from 'lucide-react'
import { builtins, engines, generate, labelFor, library, type Engine, type Creation, type OnInsert, type Kind } from './generation'
import { palettes, shapes, sounds, specification } from './localMaterials'
import { ProviderBrief } from './ProviderBrief'
import { providers, webId } from './providerChoices'
import { VoiceLibrary } from './VoiceLibrary'
import { VoicePacing, keepPace, naturalPace, savedPace } from './VoicePacing'
import {speechLanguage,type VoiceLanguage} from './voiceDefaults'
import { onlineId, geminiId,fishId,isRemoteVoice, onlineState, problemText, voiceState, type VoiceState } from './voices'
import { Site } from './Site'
import './generation.css'

import { PreviewFile } from '../creation/PreviewFile'
import {RecordingResult} from './RecordingResult'
const icons={image:ImageIcon,video:Clapperboard,audio:AudioLines,voice:Mic}
const kinds=Object.keys(icons) as Kind[]
export type Mode='generate'|'providers'|'history'
type Props={
  fr:boolean
  mode:Mode
  change:(m:Mode)=>void
  insert:OnInsert
  scope:'picker'|'home'|'motion'|'excerpt'|'narration'
  initial?:string
  initialKind?:Kind
  saveImage?:(item:Creation)=>Promise<void>
}
export function Generate(props: Props) {
  const rights=usePolicy(),{fr}=props
  if(rights.enabled('ai'))return <CreationStudio {...props} />
  // A restricted provider must never be contacted just to show its plan.
  if(props.scope==='motion')return null
  return <div className="sk-plan">
    <p role="status">{fr?'Générez des médias avec les outils de Verso ou votre propre fournisseur.':'Generate media with Verso tools or your own provider.'}</p>
    <PreviewActions access="ai" fr={fr}>
      <button type="button" className="sb dark" onClick={()=>rights.requireAccess('ai')}>{fr?'Générer':'Generate'}</button>
    </PreviewActions>
  </div>
}

function CreationStudio({fr,mode,change,insert,scope,initial,initialKind,saveImage}:Props){
  const t=(en:string,frText:string)=>fr?frText:en
  const names={image:'Image',video:t('Video','Vidéo'),audio:'Audio',voice:t('Voice','Voix')}
  const [models,list]=useState<Engine[]>([])
  const [online,connect]=useState<Engine[]>([])
  const [catalogue,setCatalogue]=useState<VoiceState>()
  const [browsing,browse]=useState(false)
  const browseButton=useRef<HTMLButtonElement>(null)
  const leaveLibrary=()=>{browse(false);requestAnimationFrame(()=>browseButton.current?.focus({preventScroll:true}))}
  const [pace,setPace]=useState(()=>savedPace(fr?'fr':'en'))
  const [naturalAudition,setNaturalAudition]=useState(false)
  const paceLanguage=useRef<VoiceLanguage>(fr?'fr':'en')
  const script=useRef<HTMLTextAreaElement>(null)
  const [previousScript,remember]=useState<string>()
  const sceneText=initial?.trim().slice(0,1500)
  const [problem,report]=useState('')
  const [warning,warn]=useState('')
  const policy=usePolicy()
  const latestPolicy=useRef(policy);latestPolicy.current=policy
  const video = policy.enabled('video')
  const imageOnly = scope === 'picker' || !video
  const allowed=(k:Kind)=>(scope==='excerpt'||scope==='narration')?k==='voice':!imageOnly||k==='image'
  const [kind,type]=useState<Kind>(scope==='excerpt'?'voice':imageOnly?'image':initialKind??'image')
  const [choice,choose]=useState('')
  const [rows,show]=useState<Creation[]>([])
  const [picked,pick]=useState('')
  const [prompt,edit]=useState<Record<Kind,string>>({image:'',video:'',audio:'',voice:'',[initialKind??'image']:initial||''})
  const [source,parent]=useState('')
  const [count,number]=useState(1)
  const [palette,colour]=useState(0)
  const [shape,resize]=useState('1:1')
  const [sound,noise]=useState('Shore')
  const [confirmed,confirm]=useState(false)
  const [ready,review]=useState(false)
  const [busy,wait]=useState('')
  const [removing,remove]=useState('')
  const [notice,say]=useState('')
  const [reload,refresh]=useState(0)
  const controller=useRef<AbortController|null>(null)
  const view=useRef<HTMLDivElement>(null)
  const available=[...builtins(fr),...models,...online].filter(m=>m.kind===kind)
  const directory=providers(fr)
  const websites=directory.filter(p=>p.kinds.includes(kind))
  const website=websites.find(p=>webId(p, kind)===choice)
  const engine=available.find(v=>v.id===choice)??(!choice?available[0]:undefined)
  const builtin=engine?.id.startsWith('local.')
  const remote=!!engine&&isRemoteVoice(engine.id)
  const gemini=!!engine?.id.startsWith(geminiId)
  const fish=!!engine?.id.startsWith(fishId)
  const needsNatural=kind==='voice'&&engine?.expression===true&&pace.speed!==1
  const incompatiblePace=needsNatural&&!naturalAudition
  const shown=rows.filter(row=>(mode==='history'||(row.engine.kind===kind&&(!website||row.engine.id===choice)))&&allowed(row.engine.kind))
  const narration=scope==='narration'&&kind==='voice'
  // A new narration draft must never silently select an unrelated result from
  // the workspace history. Explicit generation, import or History selection
  // establishes the selected recording.
  const item=shown.find(c=>c.id===picked)??(narration&&mode==='generate'?undefined:shown[0])
  const narrationDraft=narration&&mode==='generate'&&!item&&!website&&!browsing
  // Only the local catalogue AND registered available engine establish an
  // installed offline voice. Configured and online engines retain their own
  // existing descriptions instead of claiming catalogue provenance.
  const voice=kind==='voice'&&engine&&!remote?catalogue?.voices.find(v=>v.id===engine.id):undefined
  const installedPack=voice&&catalogue?.packs.find(p=>p.id===voice.pack&&p.installed)
  const language=speechLanguage(voice?.language??engine?.language,fr?'fr':'en')
  useLayoutEffect(()=>{
    if(kind!=='voice'||paceLanguage.current===language)return
    paceLanguage.current=language
    const next=savedPace(language)
    setPace(previous=>({...previous,say:next.say}))
  },[kind,language])
  const storageError=t('Cannot store more results. Remove unused history or free device space.','Stockage insuffisant. Supprimez des résultats inutiles ou libérez de l’espace.')
  useEffect(()=>{
    let mounted=true
    library().then(results=>{if(mounted)show(results)}).catch(()=>{if(mounted)report(storageError)})
    return ()=>{mounted=false;controller.current?.abort()}
  },[])
  useEffect(()=>{
    let live=true
    engines().then(config=>{
      if(!live)return
      list(config.engines)
      warn(config.configurationError?t('Check the local engine configuration.','Vérifiez la configuration des moteurs locaux.'):'')
    }).catch(()=>{if(live)warn(t('Model service unavailable. Local Verso tools and saved history still work.','Service indisponible. Les outils Verso et l’historique restent accessibles.'))})
    return ()=>{live=false}
  },[reload])
  useEffect(()=>{
    if(kind!=='voice'||imageOnly)return
    let live=true
    voiceState().then(state=>{if(live)setCatalogue(state)}).catch(()=>{if(live)setCatalogue(undefined)})
    return ()=>{live=false}
  },[kind,imageOnly,reload])
  // The premium account is contacted only once Voice is open.
  useEffect(()=>{
    if(kind!=='voice'||imageOnly)return
    let live=true
    onlineState().then(account=>{
      if(live)connect(account.voices.map(v=>({id:onlineId+v.id,kind:'voice',provider:'ElevenLabs',model:v.name,format:'MP3',licence:account.licence??''})))
    }).catch(()=>{if(live)connect([])})
    return ()=>{live=false}
  },[reload,kind,imageOnly])
  useEffect(()=>{review(false);remove('');say('')},[item?.id,mode])
  useEffect(()=>{setNaturalAudition(false)},[engine?.id,kind,mode,pace])
  useEffect(()=>{confirm(false)},[engine?.id,prompt,kind,mode,pace,naturalAudition])
  const chooseKind=(next:Kind)=>{
    browse(false);choose('');type(next);parent('');pick('');report('');number(1)
  }
  function preview(c:Creation){
    pick(c.id)
    requestAnimationFrame(()=>{
      const box=view.current?.querySelector<HTMLElement>('.gen-result')
      if(box&&(view.current?.offsetWidth??0)<=740){
        box.scrollIntoView({block:'start'})
        box.focus({preventScroll:true})
      }
    })
  }
  function reuse(c:Creation){
    chooseKind(c.engine.kind)
    choose(c.engine.id)
    pick(c.id)
    parent(c.id)
    if(c.engine.id==='local.noise')noise(c.prompt)
    else if(c.engine.id.startsWith('local.')){
      const values=JSON.parse(c.prompt)
      colour(values.palette);resize(values.shape)
    }else{
      edit({...prompt,[c.engine.kind]:c.prompt})
      if(c.engine.kind==='voice')paceLanguage.current=speechLanguage(catalogue?.voices.find(v=>v.id===c.engine.id)?.language??c.engine.language,fr?'fr':'en')
      setPace(c.pacing??naturalPace)
    }
    change('generate')
    view.current?.scrollIntoView({block:'nearest'})
  }
  async function create(){
    if(!engine||busy||incompatiblePace||!builtin&&(!confirmed||!prompt[kind].trim()))return
    const job=new AbortController()
    controller.current=job
    report('');say('');confirm(false)
    setNaturalAudition(false)
    try{
      const total=kind==='image'&&builtin?count:1
      let first=''
      for(let n=0;n<total;n++){
        wait(t('Generating','Création')+' · '+(n+1)+' / '+total)
        const request=builtin?(kind==='audio'?sound:specification(palette,shape,Math.random()*100)):prompt[kind].trim()
        const result=await generate(engine,request,job.signal,source||undefined,!builtin&&kind==='voice'?(needsNatural&&naturalAudition?{...pace,speed:1}:pace):undefined)
        job.signal.throwIfAborted()
        const next=await library(result).catch(()=>{throw Error('storage')})
        if(!first)first=result.id
        show(next)
        pick(first)
      }
      requestAnimationFrame(()=>view.current?.querySelector('.gen-result')?.scrollIntoView({block:'nearest'}))
    }catch(error){
      const code=error instanceof Error?error.message:''
      if(job.signal.aborted)say(t('Stopped waiting. A local engine may finish a queued task independently.','Attente arrêtée. Un moteur local peut terminer une tâche en cours.'))
      else report(code==='storage'?storageError:code==='busy'?t('Another local job is running.','Une autre tâche est en cours.'):problemText(code,fr)?problemText(code,fr)!:code==='codec'?t('H.264 is unavailable at this size.','H.264 indisponible pour ce format.'):t('Generation failed. Check the engine, output format and available storage. Your settings are unchanged.','Échec de la création. Vérifiez le moteur, le format et le stockage. Vos réglages sont conservés.'))
    }finally{
      if(controller.current===job)controller.current=null
      wait('')
    }
  }
  async function act(action:()=>Promise<void>){
    if(busy)return
    report('');say('');wait(t('Saving…','Enregistrement…'))
    try{await action()}catch(e){
      report(e instanceof Error&&e.message?e.message:storageError)
    }finally{wait('')}
  }
  async function downloadResult(result:Creation){
    const namespace=localNamespace()
    const access=result.engine.kind==='video'?'video':'video.audio'
    const guard=()=>{if(namespace!==localNamespace()||!latestPolicy.current.can('assets.read')||!latestPolicy.current.enabled('ai')||!latestPolicy.current.enabled(access))throw Error(t('Access changed. Return to this workspace to save the file.','Accès modifié. Revenez dans cet espace pour enregistrer le fichier.'))}
    if(!ready)return
    const extensions:Record<string,string>={'audio/wav':'wav','audio/x-wav':'wav','audio/mpeg':'mp3','audio/ogg':'ogg','audio/mp4':'m4a','video/mp4':'mp4','video/webm':'webm'}
    const ext=extensions[result.file.type]
    if(!ext)throw Error(t('This file type cannot be saved from the studio.','Ce type de fichier ne peut pas être enregistré depuis le studio.'))
    const status=await saveBlob(result.file,'Verso-'+result.engine.kind+'.'+ext,guard)
    say(status==='cancelled'?t('Save cancelled.','Enregistrement annulé.'):status==='shared'?t('Share requested.','Partage demandé.'):t('Original file saved.','Fichier original enregistré.'))
  }
  async function saveImport(result:Creation){
    let saved=false
    await act(async()=>{
      const next=await library(result).catch(()=>{throw Error(storageError)})
      show(next)
      pick(result.id)
      saved=true
      requestAnimationFrame(()=>view.current?.querySelector('.gen-result')?.scrollIntoView({block:'nearest'}))
    })
    return saved
  }
  const target=scope==='excerpt'?t('Use excerpt','Utiliser l’extrait'):(scope==='motion'||scope==='narration')?t('Add to timeline','Ajouter au montage'):scope==='picker'?t('Use image','Utiliser l’image'):item?.engine.kind==='image'?t('Use in post','Créer un post'):t('Create video project','Créer un projet vidéo')
  const scriptEditor=<>
            <label>{kind==='voice'?t('Voice-over script','Texte de la voix off'):t('Describe what you want','Décrivez votre idée')}
              <textarea ref={script} placeholder={kind==='voice'?t('Write the words you want the voice to speak…','Écrivez les mots à prononcer…'):undefined} value={prompt[kind]} onChange={e=>edit({...prompt,[kind]:e.target.value})} disabled={!!busy} rows={narration?4:5} maxLength={1500}/>
            </label>
            {kind==='voice'&&<div className="vm-script">
              <small>{prompt.voice.length} / 1500</small>
              {narration&&sceneText&&(prompt.voice===sceneText&&previousScript!==undefined?
                <button type="button" disabled={!!busy} onClick={()=>{
                  edit({...prompt,voice:previousScript});remember(undefined);script.current?.focus()
                }}>{t('Restore script','Restaurer le texte')}</button>:
                <button type="button" disabled={!!busy||prompt.voice===sceneText} onClick={()=>{
                  remember(prompt.voice);edit({...prompt,voice:sceneText});script.current?.focus()
                }} >{t('Use scene text','Utiliser le texte de la scène')}</button>)}
            </div>}
  </>
  const options=(
    <div className="gen-options">
      <div className="gen-title"><strong>{t('AI providers','Fournisseurs IA')}</strong><button onClick={()=>change('generate')}><ArrowLeft/>{t('Back','Retour')}</button></div>
      <div className="gen-panel">
        <h3>{t('Your own provider account','Votre compte fournisseur')}</h3>
        <small>{t('Choose a tool, copy a prompt and generate on its website. Import your download here. Free allowances can change. Check your balance and any charges on the provider’s site.',
          'Choisissez un outil, copiez une consigne et créez sur son site. Importez ensuite le résultat ici. Les offres gratuites évoluent. Vérifiez votre solde et les frais chez le fournisseur.')}</small>
        <div className="gen-directory">
          {directory.filter(p=>p.kinds.some(allowed)).map(p=>
            <section className="gen-provider" key={p.id}>
              <strong>{p.name}</strong>
              <span>{p.allowance}</span>
              <small>{p.guidance}</small>
              <div className="gen-row">
                {p.kinds.filter(allowed).map(k=>{
                  const Icon=icons[k]
                  return <button key={k} aria-label={p.name+' · '+names[k]} onClick={()=>{
                    chooseKind(k)
                    choose(webId(p,k))
                    change('generate')
                    requestAnimationFrame(()=>view.current?.scrollIntoView({block:'nearest'}))
                  }}><Icon/>{names[k]}</button>
                })}
              </div>
            </section>
          )}
        </div>
      </div>
      <div className="gen-panel">
        <h3>{t('On this device','Sur cet appareil')}</h3>
        {models.filter(model=>allowed(model.kind)&&!isRemoteVoice(model.id)).map(model=><div className="gen-line" key={model.id}>
          <div><strong>{model.provider} · {model.model}</strong><small>{names[model.kind]} · {model.format} · {model.licence}</small></div>
          {(allowed(model.kind))&&<button onClick={()=>{chooseKind(model.kind);choose(model.id);change('generate')}}>{t('Select','Choisir')}<ChevronRight/></button>}
        </div>)}
        <small>{t('Voices install from Voice → Browse and download voices. To add another local AI, install ComfyUI or Piper on the private Verso host and configure STUDIO_LOCAL_ENGINES with a reviewed local workflow or voice. Restart Verso, then refresh. Models are downloaded separately.','Les voix s’installent depuis Voix → Parcourir et télécharger des voix. Pour une autre IA locale, installez ComfyUI ou Piper sur l’hôte privé et configurez STUDIO_LOCAL_ENGINES avec un flux local ou une voix vérifiés. Redémarrez Verso, puis actualisez. Les modèles sont installés séparément.')}</small>
        <button onClick={()=>refresh(reload+1)}>{t('Refresh engines','Actualiser les moteurs')}</button>
      </div>
    </div>
  )
  return <div className="gen" ref={view} data-kind={kind} data-generation-mode={mode} data-narration={narration} data-narration-draft={narrationDraft}>
    {warning&&<div className="gen-help" role="status">{warning}</div>}
    {mode==='providers'?options:mode==='generate'&&kind==='voice'&&browsing?<VoiceLibrary fr={fr} compact={scope==='narration'} close={leaveLibrary}
      changed={()=>refresh(n=>n+1)} choose={(voice,stay)=>{if(!stay)leaveLibrary();choose(voice);parent('');report('');say('')}}/>:<>
    <div className="gen-head">
      {mode==='generate'?<div className="gen-types">
        {scope!=='narration'&&kinds.filter(allowed).map(k=>{
          const Icon=icons[k]
          return <button key={k} disabled={!!busy} aria-pressed={kind===k} onClick={()=>chooseKind(k)}><Icon/>{names[k]}</button>
        })}
      </div>:<button data-access="ai" onClick={()=>change('generate')}><Component/>{t('Generate','Générer')}</button>}
      <div className="gen-tools">
        {mode!=='history'&&<button disabled={!!busy} onClick={()=>change('history')}><History/>{t('History','Historique')}</button>}
        <button data-access="ai" disabled={!!busy} onClick={()=>change('providers')}><Workflow/>{t('AI providers','Fournisseurs IA')}</button>
      </div>
    </div>
    {problem&&<div className="gen-error" role="alert">{problem}</div>}
    {notice&&!(scope==='home'&&mode==='generate')&&<div className="gen-help" role="status">{notice}</div>}
    <div className="gen-layout">
      {mode==='generate'?<div className="gen-controls">
        <label>{t('Provider & model','Fournisseur et modèle')}
          <select data-access="action.ai.provider_model" value={website?choice:engine?.id||''} disabled={!!busy} onChange={e=>{choose(e.target.value);parent('');report('');say('')}}>
            {!engine&&!website&&<option value="" disabled>{t('Select a provider','Choisir un fournisseur')}</option>}
            {available.some(v=>!isRemoteVoice(v.id))&&<optgroup label={t('On this device','Sur cet appareil')}>
              {available.filter(v=>!isRemoteVoice(v.id)).map(v=><option key={v.id} value={v.id}>{v.provider} · {v.model}{v.gender?' · '+(v.gender==='female'?t('Female','Féminine'):t('Male','Masculine')):''}</option>)}
            </optgroup>}
            {kind==='voice'&&models.some(v=>v.id.startsWith(geminiId))&&<optgroup label={t('Your Google Gemini account · online','Votre compte Google Gemini · en ligne')}>
              {models.filter(v=>v.id.startsWith(geminiId)).map(v=><option key={v.id} value={v.id}>{v.provider} · {v.model}{v.gender?' · '+(v.gender==='female'?t('Female','Féminine'):t('Male','Masculine')):''}</option>)}
            </optgroup>}
            {kind==='voice'&&models.some(v=>v.id.startsWith(fishId))&&<optgroup label={t('Your Fish Audio account · free audition','Votre compte Fish Audio · essai gratuit')}>
              {models.filter(v=>v.id.startsWith(fishId)).map(v=><option key={v.id} value={v.id}>{v.provider} · {v.model} · {v.language?.toUpperCase()}{v.gender?' · '+(v.gender==='female'?t('Female','Féminine'):t('Male','Masculin')):''}</option>)}
            </optgroup>}
            {kind==='voice'&&!!online.length&&<optgroup label={t('Your ElevenLabs account · online','Votre compte ElevenLabs · en ligne')}>
              {online.map(v=><option key={v.id} value={v.id}>{v.provider} · {v.model}{v.gender?' · '+(v.gender==='female'?t('Female','Féminine'):t('Male','Masculine')):''}</option>)}
            </optgroup>}
            <optgroup label={t('Your own account · website','Votre compte · site web')}>
              {websites.map(p=><option key={p.id} value={webId(p,kind)}>{p.name} · {t('website','site web')}</option>)}
            </optgroup>
          </select>
        </label>
        {kind==='voice'&&<button ref={browseButton} disabled={!!busy} onClick={()=>browse(true)}><Mic/>{t('Browse and download voices','Parcourir et télécharger des voix')}</button>}
        {website?<ProviderBrief key={choice+source} fr={fr} kind={kind} provider={website} busy={busy}
          text={prompt[kind]} edit={value=>edit({...prompt,[kind]:value})}
          source={source} save={saveImport}/>:engine?<>
          {voice&&installedPack?<section className="gen-selected-voice" aria-label={t('Installed offline voice','Voix hors ligne installée')}>
            <strong><Check/>{voice.name} · {voice.language}</strong>
            <small>{installedPack.family} · {engine.format} · {t('Installed for offline use','Installée pour usage hors ligne')}</small>
            <small>{t('Licence: ','Licence : ')}<Site fr={fr} url={installedPack.licenceUrl}>{installedPack.licence}</Site> · <Site fr={fr} url={installedPack.source}>{t('Model source','Source du modèle')}</Site></small>
            {installedPack.credit&&<small>{installedPack.credit}</small>}
          </section>:<small>{engine.format} · {engine.licence}</small>}
          {source&&<div className="gen-help">{t('The original stays in History. Adjust settings to create a new version.','L’original reste dans l’historique. Modifiez les réglages pour créer une version.')}</div>}
          {builtin?kind==='audio'?<label>{t('Ambience','Ambiance')}
            <select data-access="action.ai.ambience" disabled={!!busy} value={sound} onChange={e=>noise(e.target.value)}>
              {sounds.map((s,j)=><option value={s} key={s}>{fr?['Rivage','Pluie','Vent'][j]:s}</option>)}
            </select>
          </label>:<>
            <div className="gen-palettes">{t('Colour palette','Palette de couleurs')}
              {palettes.map((p,n)=><button disabled={!!busy} key={n} aria-pressed={palette===n} onClick={()=>colour(n)}>
                <span>{p.map(hex=><i key={hex} style={{background:hex}}/>)}</span>
                {fr?['Argile','Océan','Crépuscule'][n]:['Clay','Ocean','Dusk'][n]}
              </button>)}
            </div>
            <div className="gen-row"><label>{t('Aspect ratio','Proportions')}<select data-access="action.ai.aspect_ratio" disabled={!!busy} value={shape} onChange={e=>resize(e.target.value)}>{shapes.map(v=><option key={v}>{v}</option>)}</select></label>
            {kind==='image'&&<label>Variations<select data-access="action.ai.variations" disabled={!!busy} value={count} onChange={e=>number(+e.target.value)}>{[1,2,4].map(v=><option key={v}>{v}</option>)}</select></label>}</div>
          </>:<>
            {scriptEditor}
            {kind==='voice'&&<VoicePacing fr={fr} expression={engine.expression===true} directionMode={engine.directionMode} language={language} compact={narration} busy={!!busy} pace={pace} naturalAudition={naturalAudition} useNaturalAudition={()=>{setNaturalAudition(true);confirm(false)}} change={next=>{setPace(next);keepPace(next,language)}} text={prompt.voice} edit={voice=>edit({...prompt,voice})} area={script}/>}
          </>}
          <div className="gen-submit">
            {!builtin&&<label className="gen-check"><input type="checkbox" checked={confirmed} disabled={!!busy} onChange={e=>confirm(e.target.checked)}/>
              {fish?t('Send this text to Fish Audio for a free audition; testing and development only. Subject to fair-use limits and provider privacy terms. No paid model fallback.','Envoyer ce texte à Fish Audio pour un essai gratuit ; test et développement uniquement. Limites d’usage et conditions de confidentialité du fournisseur. Aucun modèle payant de secours.'):gemini?t('Send this text to Google Gemini. My quota or billing applies; free-tier text may be used to improve Google products. No sensitive, personal or confidential information.','Envoyer ce texte à Google Gemini. Mon quota ou ma facturation s’applique ; Google peut utiliser les textes gratuits pour améliorer ses produits. Aucune information sensible, personnelle ou confidentielle.'):remote?t('Send the text above to ElevenLabs. It uses credits from my account.','Envoyer ce texte à ElevenLabs. Cela utilise les crédits de mon compte.'):
                t('Send only the text above to this local engine. It may retain the prompt and generated files.','Envoyer uniquement ce texte au moteur local. Il peut conserver le texte et les fichiers créés.')}
            </label>}
          <div className="gen-line"><small>{fish?t('Online · free audition only','En ligne · essai gratuit uniquement'):gemini?t('Online · your Google quota','En ligne · votre quota Google'):remote?t('Online · billed by ElevenLabs','En ligne · facturé par ElevenLabs'):t('No provider fee · Local only','Sans frais de fournisseur · Local')}</small>
            {busy?<button className="gen-main" role="status" disabled>{busy}</button>:
              <button data-access="ai" className="gen-main" disabled={incompatiblePace||!builtin&&(!confirmed||!prompt[kind].trim())} onClick={create}><Component/>{t('Generate','Générer')}{builtin&&kind==='image'?' '+count:''}</button>}
          </div>
          {controller.current&&<button onClick={()=>controller.current?.abort()}>{t('Stop waiting','Arrêter l’attente')}</button>}
          </div>
        </>:<>
          <div className="gen-help">{kind==='voice'?t('Download an English or French voice, or choose an available optional online provider.','Téléchargez une voix française ou anglaise, ou choisissez un fournisseur en ligne disponible.'):t('Select a website above or open AI providers to set up a local model.','Choisissez un site ou ouvrez Fournisseurs IA pour configurer un modèle local.')}</div>
          {narration&&<>{scriptEditor}
            <small>{t('You can write your script now. Choose or download a voice to generate it.','Vous pouvez écrire votre texte maintenant. Choisissez ou téléchargez une voix pour le générer.')}</small>
            <button type="button" className="gen-main" disabled><Component/>{t('Generate','Générer')}</button>
          </>}
        </>}
      </div>:<div className="gen-controls">
        <div className="gen-title"><strong>{t('History','Historique')}</strong><small>{shown.length} / 40</small></div>
        {shown.map(c=><button key={c.id} disabled={!!busy} className="gen-history" aria-pressed={c.id===item?.id} onClick={()=>preview(c)}>
          <span className="gen-thumb"><PreviewFile item={c} compact/></span>
          <span>{labelFor(c,fr)}<small>{names[c.engine.kind]} · {new Date(c.created).toLocaleDateString(fr?'fr':'en')} · {(c.file.size/1048576).toFixed(2)} MB</small></span>
        </button>)}
      </div>}
      <div className="gen-panel gen-result" tabIndex={-1} role="region" aria-label={t('Selected result','Résultat sélectionné')}>
        <div className="gen-title"><h3>{t('Your results','Vos résultats')}</h3><span className="gen-status"><HardDrive/>{t('On device','Sur cet appareil')}</span></div>
        {notice&&scope==='home'&&mode==='generate'&&<div className="gen-result-notice" role="status"><Check size={13}/>{notice}</div>}
        {item?<>
          <div className="gen-preview">{scope==='home'&&['audio','voice'].includes(item.engine.kind)?<RecordingResult item={item} fr={fr}/>:<PreviewFile item={item}/>}</div>
          <div className="gen-line"><strong>{labelFor(item,fr)}</strong>
            {item.parent&&shown.some(c=>c.id===item.parent)&&<button data-access="action.ai.see_original" disabled={!!busy} onClick={()=>pick(item.parent!)}>{t('See original','Voir l’original')}</button>}
          </div>
          {mode==='generate'&&shown.length>1&&<div className="gen-group">
            {shown.slice(0,4).map((c,j)=><button key={c.id} aria-label={t('Result ','Résultat ')+(j+1)} disabled={!!busy} aria-pressed={c.id===item.id} className="gen-thumb" onClick={()=>pick(c.id)}><PreviewFile item={c} compact/></button>)}
          </div>}
          <small>{item.engine.provider} · {item.engine.format} · {(item.file.size/1048576).toFixed(2)} {fr?'Mo':'MB'}</small>
          <small>{item.credit||item.engine.licence}</small>
          <label className="gen-check"><input type="checkbox" checked={ready} disabled={!!busy} onChange={e=>review(e.target.checked)}/>{t('I checked the rights and required credits for this use.','J’ai vérifié les droits et mentions exigés pour cet usage.')}</label>
          <PreviewActions fr={fr} access={item.engine.kind==='image'?'ai':['ai',item.engine.kind==='video'?'video':'video.audio']}>
            <button className="gen-main" disabled={!ready||!!busy} onClick={()=>act(()=>insert(item,false))}><Plus/>{target}</button>
          </PreviewActions>
          <div className="gen-actions">
            {scope==='home'&&item.engine.kind!=='image'&&<button disabled={!ready||!!busy} onClick={()=>act(()=>downloadResult(item))}><Download/>{item.engine.kind==='video'?t('Save video file','Enregistrer la vidéo'):t('Save audio file','Enregistrer l’audio')}</button>}
            {item.engine.provider!=='Wikimedia Commons'&&<button data-access="action.ai.refine" disabled={!!busy} onClick={()=>reuse(item)}>{t('Refine','Ajuster')}</button>}
            {mode==='history'&&<button disabled={!!busy} onClick={()=>remove(item.id)}><Trash2/>{t('Remove','Retirer')}</button>}
            {item.engine.kind==='image'&&saveImage&&<button disabled={!ready||!!busy} onClick={()=>act(()=>saveImage(item))}>{t('Save to library','Ajouter à la bibliothèque')}</button>}
            {scope==='home'&&item.engine.kind==='image'&&<button data-access="action.ai.as_layer" disabled={!ready||!!busy} onClick={()=>act(()=>insert(item,true))}><Layers/>{t('As layer','En calque')}</button>}
          </div>
          {removing===item.id&&<div className="gen-help">
            {t('Delete this local result and its prompt? Saved projects are unaffected.','Supprimer ce résultat local et sa consigne ? Les projets restent intacts.')}
            <div className="gen-actions">
              <button onClick={()=>remove('')}>{t('Cancel','Annuler')}</button>
              <button disabled={!!busy} onClick={()=>act(async()=>{show(await library(item.id));remove('')})}><Check/>{t('Delete result','Supprimer')}</button>
            </div>
          </div>}
        </>:<div className="gen-empty">
          {busy?<LoaderCircle/>:(()=>{const Icon=icons[kind];return <Icon/>})()}
          <strong>{busy||t('Your preview will appear here','Votre aperçu apparaîtra ici')}</strong>
          {kind==='voice'&&!busy&&<small>{t('Write a script, choose delivery and select Generate to listen.','Écrivez un texte, choisissez le rythme puis générez pour écouter.')}</small>}
          <small>{t('Results and prompts stay in this workspace’s local history.','Résultats et consignes restent dans l’historique local de cet espace.')}</small>
        </div>}
      </div>
    </div>
    </>}
  </div>
}
