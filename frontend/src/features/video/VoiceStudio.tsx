import { useEffect, useRef, useState } from 'react'
import { Popup } from '../canvas/CanvasView'
import { Generate, type Mode } from '../ai/Generate'
import { usePolicy } from '../../app/Policy'
import { localNamespace } from '../../adapters/platform'
import { decodeTrack } from './motionAudio'
import { readMix, maxAudioSeconds, maxAudioBytes, mixRate } from './audioMix'
import { excerptAudio } from './audioCuts'
import './voiceStudio.css'
import {useStudioBounds} from './useStudioBounds'
import { microphoneChoices,microphoneConstraints,type RecordingMonitor } from './recordingSetup'
import {preferredMicrophone} from './inputPreference'
import type { Cue } from '../animation/captions'

type Props = {
  fr: boolean
  initial: string
  script: Cue[]
  startAt: number
  playhead?: number
  time: number
  seekCue: (at:number)=>number|undefined
  replace: boolean
  canMonitor:(at:number)=>boolean
  startMonitor:(at:number)=>RecordingMonitor|undefined
  close: () => void
  insert: (file: File, start?:number) => Promise<boolean>
}
type Source = 'record' | 'generate' | 'import'
type RecordingTake={number:number;file:File;start:number;duration:number}
const maxTakes=5
export function VoiceStudio({ fr, initial, script, startAt, playhead, time, seekCue, replace, canMonitor,startMonitor,close, insert }: Props) {
  const t = (en: string, french: string) => (fr ? french : en)
  const rights = usePolicy()
  const [source, select] = useState<Source>(rights.enabled('ai') ? 'generate' : 'record')
  const dock=useStudioBounds(source==='record',true)
  const [mode, change] = useState<Mode>('generate')
  const [generationStart,setGenerationStart]=useState(startAt)
  const [busy, wait] = useState(false)
  const [error, fail] = useState(false)
  const [scope] = useState(localNamespace)
  // Completed takes are private to this open studio; switching source tabs
  // releases live capture but does not destroy completed recordings.
  const [takes,setTakes]=useState<RecordingTake[]>([])
  const [selectedTake,selectTake]=useState<number>()
  const nextTake=useRef(1)
  function recorded(file:File,start:number,duration:number){
    const take={number:nextTake.current++,file,start,duration}
    setTakes(previous=>[...previous,take])
    selectTake(take.number)
  }
  function discardTake(number:number){
    setTakes(previous=>previous.filter(take=>take.number!==number))
    selectTake(selected=>selected===number?undefined:selected)
  }
  async function save(file: File, start?:number) {
    if (busy || scope !== localNamespace()) return
    wait(true)
    fail(false)
    try {
      if (await insert(file,start)) close()
      else fail(true)
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  return (
    <Popup
      title={t('Voice studio', 'Studio vocal')}
      close={() => {
        if (!busy) close()
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (busy && e.key === 'Escape') e.preventDefault()
      }}
    >
      <div ref={dock} className="vm-voice" data-source={source}>
        <div className="vm-sources">
          {(['generate', 'record', 'import'] as const).map((key, i) => (
            <button
              key={key}
              type="button"
              className="pe-btn"
              aria-pressed={source === key}
              disabled={busy}
              onClick={() => {
                if (key === 'generate' && !rights.requireAccess('ai')) return
                if (key === 'import' && !rights.requireAccess('audio.import')) return
                fail(false)
                select(key)
              }}
            >
              {fr ? ['Générer', 'Enregistrer', 'Importer'][i] : ['Generate', 'Record', 'Import'][i]}
            </button>
          ))}
        </div>
        {replace && (
          <p>
            {t(
              'Inserting a take replaces the selected voice track.',
              'L’insertion remplacera la piste vocale sélectionnée.',
            )}
          </p>
        )}
        {error && (
          <p role="alert">
            {t(
              'Unable to insert this take. Check the recording and try again.',
              'Insertion impossible. Vérifiez l’enregistrement et réessayez.',
            )}
          </p>
        )}
        {source === 'generate' && (
          <>
          <div className="vm-generation-position">
            {!replace&&playhead!==undefined&&rights.enabled('audio.start')?
              <label>{t('Insert at','Insérer à')}<select data-access="audio.start" aria-label={t('Insert at','Insérer à')} value={generationStart} disabled={busy}
                onChange={e=>{if(rights.requireAccess('audio.start'))setGenerationStart(Number(e.target.value))}}>
                <option value={0}>{t('Beginning','Début')} · {clock(0)}</option>
                {playhead!==0&&<option value={playhead}>{t('Playhead','Curseur')} · {clock(playhead)}</option>}
                {generationStart!==0&&generationStart!==playhead&&<option value={generationStart}>{t('Selected start','Début choisi')} · {clock(generationStart)}</option>}
              </select></label>:<span>{t('Insert at','Insérer à')} · {clock(replace?startAt:generationStart)}{replace&&<small> · {t('Original voice track start','Début de la piste vocale d’origine')}</small>}</span>}
          </div>
          <Generate
            fr={fr}
            scope="narration"
            initialKind="voice"
            initial={initial}
            mode={mode}
            change={change}
            insert={async (item) => {
              if (item.engine.kind !== 'voice' || !rights.requireAccess('ai')) return
              await save(item.file,replace?startAt:generationStart)
            }}
          />
          </>
        )}
        {source === 'import' && (
          <label>
            {t('Import a recording', 'Importer un enregistrement')}
            <input
              type="file"
              accept="audio/*"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file && rights.requireAccess('audio.import')) void save(file)
              }}
            />
          </label>
        )}
        {source === 'record' && <Recorder fr={fr} initial={initial} script={script} startAt={startAt} playhead={playhead} time={time} seekCue={seekCue} replace={replace} busy={busy} insert={save}
          takes={takes} selected={selectedTake} selectTake={selectTake} recorded={recorded} discardTake={discardTake} canMonitor={canMonitor} startMonitor={startMonitor} />}
      </div>
    </Popup>
  )
}

function Recorder({
  fr,
  initial,
  script,
  startAt,
  playhead,
  time,
  seekCue,
  replace,
  busy,
  insert,
  takes,selected,selectTake,recorded,discardTake,canMonitor,startMonitor,
}: {
  fr: boolean
  initial: string
  script: Cue[]
  startAt: number
  playhead?: number
  time: number
  seekCue: (at:number)=>number|undefined
  replace: boolean
  busy: boolean
  insert: (file: File, start?:number) => Promise<void>
  takes:RecordingTake[]
  selected?:number
  selectTake:(number?:number)=>void
  recorded:(file:File,start:number,duration:number)=>void
  discardTake:(number:number)=>void
  canMonitor:(at:number)=>boolean
  startMonitor:(at:number)=>RecordingMonitor|undefined
}) {
  const t = (en: string, french: string) => (fr ? french : en)
  const [phase, set] = useState<'idle' | 'asking' | 'countdown' | 'recording' | 'preparing' | 'failed'>('idle')
  const rights=usePolicy()
  const [input,setInput]=useState(preferredMicrophone)
  const [inputs,setInputs]=useState<ReturnType<typeof microphoneChoices>>([])
  const [position,setPosition]=useState(startAt)
  const [monitor,setMonitor]=useState(false)
  const [monitorState,setMonitorState]=useState<'off'|'active'|'unavailable'>('off')
  const monitorAvailable=canMonitor(position)
  const latestMonitor=useRef(startMonitor)
  latestMonitor.current=startMonitor
  const take=takes.find(item=>item.number===selected)
  const remainingBytes=maxAudioBytes-takes.reduce((total,item)=>total+item.file.size,0)
  // A stereo 48 kHz WAV consumes at most four bytes per frame. Bound the
  // capture before allocating PCM; do not silently evict earlier takes.
  const captureLimit=Math.min(maxAudioSeconds-1,Math.floor((remainingBytes-44)/(mixRate*4)))
  const canRecord=takes.length<maxTakes&&captureLimit>=1
  const [limitError,setLimitError]=useState(false)
  useEffect(()=>{
    const media=navigator.mediaDevices
    if(!media?.enumerateDevices)return
    let live=true
    async function refresh(){
      try {
        const choices=microphoneChoices(await media.enumerateDevices())
        if(live){
          setInputs(choices)
          // Show the truthful default again if the selected device disappears.
          setInput(current=>choices.some(choice=>choice.id===current)?current:'')
        }
      } catch { /* The default can still be requested deliberately. */ }
    }
    void refresh()
    media.addEventListener('devicechange',refresh)
    return ()=>{live=false;media.removeEventListener('devicechange',refresh)}
  },[])
  const [check,setCheck]=useState<{input:string;status:'asking'|'listening'|'failed'}>()
  const checkMeter=useRef<HTMLMeterElement>(null)
  const checkCancel=useRef<()=>void>(()=>{})
  const checkStatus=check?.input===input?check.status:undefined
  // Changing the selected device (including disconnect) and leaving this
  // tab release every outstanding test stream, even if permission resolves late.
  useEffect(()=>()=>checkCancel.current(),[input])
  function stopCheck(){
    checkCancel.current()
    setCheck(undefined)
  }
  async function checkMicrophone(){
    stopCheck()
    setCheck({input,status:'asking'})
    let active=true
    let stream:MediaStream|undefined
    let context:AudioContext|undefined
    let timer=0
    function release(){
      clearInterval(timer)
      stream?.getTracks().forEach(track=>track.stop())
      if(context&&context.state!=='closed')void context.close()
      context=undefined
    }
    checkCancel.current=()=>{active=false;release()}
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw Error()
      stream=await navigator.mediaDevices.getUserMedia(microphoneConstraints(input))
      if(!active){release();return}
      context=new AudioContext()
      const analyser=context.createAnalyser()
      context.createMediaStreamSource(stream).connect(analyser)
      // Never connect the microphone to the speakers or MediaRecorder.
      if(context.state==='suspended')await context.resume()
      if(!active){release();return}
      const data=new Uint8Array(analyser.fftSize)
      setCheck({input,status:'listening'})
      timer=window.setInterval(()=>{
        analyser.getByteTimeDomainData(data)
        let peak=0
        for(const sample of data)peak=Math.max(peak,Math.abs(sample-128)/128)
        if(checkMeter.current)checkMeter.current.value=peak
      },80)
    }catch{
      release()
      if(active)setCheck({input,status:'failed'})
    }
  }
  const [countdown, setCountdown] = useState(true)
  const [remaining, count] = useState(3)
  const player = useRef<HTMLAudioElement>(null)
  const elapsed = useRef<HTMLOutputElement>(null)
  const meter = useRef<HTMLMeterElement>(null)
  const stop = useRef<() => void>(() => {})
  const cancel = useRef<() => void>(() => {})
  useEffect(() => () => cancel.current(), [])
  useEffect(() => {
    if (!take || !player.current) return
    const audio=player.current
    const src = URL.createObjectURL(take.file)
    audio.src = src
    return () => {
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      URL.revokeObjectURL(src)
    }
  }, [take])
  async function begin() {
    // A check is independent of a recording. Release it before opening the
    // actual capture, so only one microphone stream is live.
    if(!canRecord)return
    stopCheck()
    setLimitError(false)
    setMonitorState('off')
    const recordingStart=position
    const requestedMonitor=monitor&&monitorAvailable
    set('asking')
    let active = true
    let stream: MediaStream | undefined
    let recorder: MediaRecorder | undefined
    let context: AudioContext | undefined
    let filmMonitor:RecordingMonitor|undefined
    let timer = 0
    function release() {
      clearInterval(timer)
      stream?.getTracks().forEach((track) => track.stop())
      try{filmMonitor?.stop()}catch{/* Still release the recorder and mic. */}
      filmMonitor=undefined
      if (context && context.state !== 'closed') void context.close()
      context = undefined
    }
    cancel.current = () => {
      active = false
      if (recorder?.state === 'recording') recorder.stop()
      release()
    }
    function error() {
      if (!active) return
      cancel.current()
      set('failed')
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw Error()
      stream = await navigator.mediaDevices.getUserMedia(microphoneConstraints(input))
      if (!active) {
        release()
        return
      }
      const parts: Blob[] = []
      const capture = new MediaRecorder(stream)
      recorder = capture
      capture.onerror = error
      capture.ondataavailable = (e) => {
        if (active && e.data.size) parts.push(e.data)
      }
      capture.onstop = async () => {
        release()
        if (!active) return
        set('preparing')
        try {
          const file = new File(parts, 'Voice', { type: capture.mimeType })
          const buffer = await decodeTrack(file)
          if (!active) return
          const sound = { file, buffer, ...readMix({ gain: 1, muted: false }, buffer.duration) }
          const wav = excerptAudio(sound, 0, buffer.duration, fr)
          if(wav.size>remainingBytes){
            setLimitError(true)
            set('failed')
            return
          }
          recorded(new File([wav], fr ? 'Voix.wav' : 'Voice.wav', { type: wav.type }),recordingStart,buffer.duration)
          set('idle')
        } catch {
          error()
        }
      }
      context = new AudioContext()
      const analyser = context.createAnalyser()
      context.createMediaStreamSource(stream).connect(analyser)
      const data = new Uint8Array(analyser.fftSize)
      stop.current = () => {
        if (capture.state === 'recording') capture.stop()
        release()
        if (active) set('preparing')
      }
      function startCapture() {
        if (!active) return
        clearInterval(timer)
        const start = performance.now()
        capture.start(1000)
        // Only an actual active capture may hear the film. The countdown,
        // permission request and microphone check remain completely silent.
        if(requestedMonitor){
          try{filmMonitor=latestMonitor.current(recordingStart)}catch{/* Recording may continue without playback. */}
          setMonitorState(filmMonitor?.active()?'active':'unavailable')
        }
        set('recording')
        timer = window.setInterval(() => {
        if(requestedMonitor)setMonitorState(filmMonitor?.active()?'active':'unavailable')
        const seconds = (performance.now() - start) / 1000
        if (elapsed.current) elapsed.current.value = seconds.toFixed(1) + ' s'
        analyser.getByteTimeDomainData(data)
        let peak = 0
        for (const sample of data) peak = Math.max(peak, Math.abs(sample - 128) / 128)
        if (meter.current) meter.current.value = peak
        if (seconds >= captureLimit) stop.current()
        }, 80)
      }
      if (countdown) {
        let left = 3
        count(left)
        set('countdown')
        timer = window.setInterval(() => {
          if (!active) return
          left--
          if (left > 0) count(left)
          else {
            try { startCapture() } catch { error() }
          }
        }, 1000)
      } else startCapture()
    } catch {
      error()
    }
  }
  return (
    <div className="vm-take">
      <h3>{t('Record a voice-over', 'Enregistrer une voix off')}</h3>
      <section className="vm-record-script" data-live={!!take||phase!=='idle'&&phase!=='failed'} aria-label={t('Recording script','Scénario d’enregistrement')}>
        <h4>{t('Script','Scénario')}</h4>
        {script.length ? <ol>{script.map((cue, i) => {
          const selected=time*1000>=cue.start&&time*1000<cue.end
          return <li key={i}><button type="button" aria-pressed={selected}
            disabled={busy||!!take||phase!=='idle'&&phase!=='failed'}
            onClick={()=>{
              const at=seekCue(cue.start/1000)
              if(at!==undefined&&!replace&&rights.enabled('audio.start'))setPosition(at)
            }}><small>{clock(cue.start / 1000)}</small><span>{cue.text}</span></button></li>
        })}</ol>:<p>{initial.trim() || t('No script has been added to this scene.','Aucun scénario ajouté à cette scène.')}</p>}
      </section>
      {phase === 'failed' && (
        <p role="alert">
          {t(
            limitError?'Recording exceeds the remaining session size. Discard a take or insert an existing one.':'Recording unavailable. Check microphone permission or import an audio file.',
            limitError?'La prise dépasse l’espace restant. Supprimez une prise ou insérez-en une existante.':'Enregistrement indisponible. Vérifiez l’accès au microphone ou importez un fichier audio.',
          )}
        </p>
      )}
      {take ? (
        <>
          <p className="vm-take-selection">{t('Take','Prise')} {take.number} · {take.duration.toFixed(1)} s · {t('Start','Début')} {clock(take.start)}</p>
          <audio key={take.number} controls ref={player} aria-label={t('Review take', 'Écouter la prise')} />
          <div>
            <button className="pe-btn" disabled={busy} onClick={() => discardTake(take.number)}>
              {t('Discard take', 'Supprimer la prise')}
            </button>
            <button className="pe-btn" disabled={busy||!canRecord} onClick={()=>{
              setPosition(take.start);selectTake(undefined);set('idle');setLimitError(false)
            }}>{t('Record another take','Enregistrer une autre prise')}</button>
            <button className="pe-btn black" disabled={busy} onClick={() => insert(take.file,replace?undefined:take.start)}>
              {t('Insert recording', 'Insérer la prise')}
            </button>
          </div>
        </>
      ) : phase === 'recording' ? (
        <>
          <output ref={elapsed}>0.0 s</output>
          <meter ref={meter} aria-label={t('Input level', 'Niveau d’entrée')} min={0} max={1} />
          {monitorState!=='off'&&<small className="vm-monitor-status" role="status">{monitorState==='active'?
            t('Film audio monitor active. Microphone is not played.','Écoute du film active. Le microphone n’est pas diffusé.'):
            t('Film audio monitor unavailable. Recording continues.','Écoute du film indisponible. L’enregistrement continue.')}</small>}
          <button className="pe-btn black" onClick={() => stop.current()}>
            {t('Stop recording', 'Arrêter l’enregistrement')}
          </button>
        </>
      ) : phase === 'countdown' ? (
        <>
          <output role="status" aria-label={t('Countdown','Compte à rebours')}>{remaining}</output>
          <button className="pe-btn" onClick={() => {cancel.current(); set('idle')}}>{t('Cancel countdown','Annuler le compte à rebours')}</button>
        </>
      ) : phase === 'asking' || phase === 'preparing' ? (
        <p role="status">
          {phase === 'asking'
            ? t('Waiting for permission…', 'Autorisation en attente…')
            : t('Preparing preview…', 'Préparation de l’aperçu…')}
        </p>
      ) : (
        <>
          <dl className="vm-record-setup">
            <div><dt>{t('Input','Entrée')}</dt><dd><select aria-label={t('Input','Entrée')} value={input}
              onChange={event=>{stopCheck();setInput(event.target.value)}}>
              <option value="">{t('System microphone','Microphone système')}</option>
              {inputs.map((device,i)=><option key={device.id} value={device.id}>{device.label||t('Microphone','Microphone')+' '+(i+1)}</option>)}
            </select></dd></div>
            <div><dt>{t('Start at','Commencer à')}</dt><dd>{!replace&&playhead!==undefined&&rights.enabled('audio.start')?
              <select data-access="audio.start" aria-label={t('Start at','Commencer à')} value={position}
                onChange={event=>{if(rights.requireAccess('audio.start'))setPosition(Number(event.target.value))}}>
                <option value={0}>{t('Beginning','Début')} · {clock(0)}</option>
                {playhead!==0&&<option value={playhead}>{t('Playhead','Curseur')} · {clock(playhead)}</option>}
                {position!==0&&position!==playhead&&<option value={position}>{t('Selected start','Début choisi')} · {clock(position)}</option>}
              </select>:<><span>{clock(position)}</span>{replace&&<small>{t('Original voice track start','Début de la piste vocale d’origine')}</small>}</>}</dd></div>
          </dl>
          <section className="vm-input-check" aria-label={t('Microphone check','Test du microphone')}>
            <div><strong>{t('Input level','Niveau d’entrée')}</strong>
              <button type="button" className="pe-btn" onClick={checkStatus==='asking'||checkStatus==='listening'?stopCheck:checkMicrophone}>
                {checkStatus==='asking'||checkStatus==='listening'?t('Stop check','Arrêter le test'):t('Check microphone','Tester le micro')}
              </button>
            </div>
            {checkStatus==='listening'?<><meter ref={checkMeter} aria-label={t('Input check level','Niveau du test micro')} min={0} max={1} />
              <small>{t('Listening only. No audio is saved or played.','Écoute uniquement. Aucun son enregistré ni diffusé.')}</small></>:
              checkStatus==='asking'?<small role="status">{t('Waiting for microphone permission…','Autorisation du microphone en attente…')}</small>:
              checkStatus==='failed'?<small role="alert">{t('Microphone check unavailable. Check permission or choose another input.','Test indisponible. Vérifiez l’autorisation ou changez d’entrée.')}</small>:
              <small>{t('Microphone off. Check the level before recording.','Microphone désactivé. Testez le niveau avant d’enregistrer.')}</small>}
          </section>
          <section className="vm-record-monitor">
            <label title={monitorAvailable?t('Headphones avoid speaker bleed. Preview mix excludes this voice and never plays the microphone.','Le casque évite la reprise du son. L’aperçu exclut cette voix et le microphone.'):t('No audible audio at this start; check mute, solo and tracks.','Aucun son audible ici : vérifiez sourdine, solo et pistes.')}>
              <input type="checkbox" checked={monitor&&monitorAvailable} disabled={!monitorAvailable||busy}
              onChange={event=>setMonitor(event.target.checked)} aria-description={t('Use headphones; no microphone playback.','Utilisez un casque ; le microphone n’est pas diffusé.')}/>{t('Monitor film audio (headphones)','Écouter le film (casque)')}</label>
            {monitor&&monitorAvailable&&<small>{t('Headphones on. No microphone playback.','Casque conseillé. Micro non diffusé.')}</small>}
            {!monitorAvailable&&<small>{t('No other audible audio here.','Aucun autre son audible ici.')}</small>}
          </section>
          <label className="vm-record-countdown"><input type="checkbox" checked={countdown} onChange={event=>setCountdown(event.target.checked)}/>{t('3-second countdown','Compte à rebours de 3 secondes')}</label>
          <button className="pe-btn black" title={t("Review the take before inserting it","Écoutez la prise avant de l’insérer")} disabled={!canRecord||busy} onClick={begin}>
            {t('Start recording', 'Démarrer l’enregistrement')}
          </button>
        </>
      )}
      {(phase==='idle'||phase==='failed')&&<details className="vm-session-takes" open={takes.length>0}>
        <summary>{t('Previous takes','Prises précédentes')} · {takes.length}</summary>
        <small>{t('Only kept in this studio session. Closing discards unused takes.','Conservées uniquement dans ce studio ouvert. La fermeture supprime les prises inutilisées.')}</small>
        {!takes.length?<small>{t('No recorded takes yet.','Aucune prise enregistrée.')}</small>:
          <ol>{takes.map(item=><li key={item.number}><button type="button" disabled={busy} aria-pressed={selected===item.number}
            aria-label={t('Review take ','Écouter la prise ')+item.number} onClick={()=>{
              stopCheck();selectTake(item.number);set('idle');setLimitError(false)
            }}><strong>{t('Take','Prise')} {item.number}</strong><small>{item.duration.toFixed(1)} s · {t('Start','Début')} {clock(item.start)}</small></button></li>)}</ol>}
      </details>}
      {!canRecord&&<small role="status">{t('Session limit reached. Discard a take or insert the one you want.','Limite de session atteinte. Supprimez une prise ou insérez celle souhaitée.')}</small>}
    </div>
  )
}

function clock(seconds: number) {
  const ms = Math.max(0,Math.floor(seconds*1000))
  return `${String(Math.floor(ms/60000)).padStart(2,'0')}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}.${String(Math.floor(ms%1000/10)).padStart(2,'0')}`
}
