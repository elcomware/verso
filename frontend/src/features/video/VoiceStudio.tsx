import { useEffect, useRef, useState } from 'react'
import { Popup } from '../canvas/CanvasView'
import { Generate, type Mode } from '../ai/Generate'
import { usePolicy } from '../../app/Policy'
import { localNamespace } from '../../adapters/platform'
import { decodeTrack } from './motionAudio'
import { readMix, maxAudioSeconds } from './audioMix'
import { excerptAudio } from './audioCuts'
import './voiceStudio.css'
import {useStudioBounds} from './useStudioBounds'
import { microphoneChoices,microphoneConstraints } from './recordingSetup'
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
  close: () => void
  insert: (file: File, start?:number) => Promise<boolean>
}
type Source = 'record' | 'generate' | 'import'
export function VoiceStudio({ fr, initial, script, startAt, playhead, time, seekCue, replace, close, insert }: Props) {
  const t = (en: string, french: string) => (fr ? french : en)
  const rights = usePolicy()
  const [source, select] = useState<Source>(rights.enabled('ai') ? 'generate' : 'record')
  const dock=useStudioBounds(source==='record',true)
  const [mode, change] = useState<Mode>('generate')
  const [busy, wait] = useState(false)
  const [error, fail] = useState(false)
  const [scope] = useState(localNamespace)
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
          <Generate
            fr={fr}
            scope="narration"
            initialKind="voice"
            initial={initial}
            mode={mode}
            change={change}
            insert={async (item) => {
              if (item.engine.kind !== 'voice' || !rights.requireAccess('ai')) return
              await save(item.file)
            }}
          />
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
        {source === 'record' && <Recorder fr={fr} initial={initial} script={script} startAt={startAt} playhead={playhead} time={time} seekCue={seekCue} replace={replace} busy={busy} insert={save} />}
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
}) {
  const t = (en: string, french: string) => (fr ? french : en)
  const [phase, set] = useState<'idle' | 'asking' | 'countdown' | 'recording' | 'preparing' | 'failed'>('idle')
  const rights=usePolicy()
  const [input,setInput]=useState('')
  const [inputs,setInputs]=useState<ReturnType<typeof microphoneChoices>>([])
  const [position,setPosition]=useState(startAt)
  const takeStart=useRef(startAt)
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
  const [take, review] = useState<File>()
  const player = useRef<HTMLAudioElement>(null)
  const elapsed = useRef<HTMLOutputElement>(null)
  const meter = useRef<HTMLMeterElement>(null)
  const stop = useRef<() => void>(() => {})
  const cancel = useRef<() => void>(() => {})
  useEffect(() => () => cancel.current(), [])
  useEffect(() => {
    if (!take || !player.current) return
    const src = URL.createObjectURL(take)
    player.current.src = src
    return () => URL.revokeObjectURL(src)
  }, [take])
  async function begin() {
    // A check is independent of a recording. Release it before opening the
    // actual capture, so only one microphone stream is live.
    stopCheck()
    takeStart.current=position
    set('asking')
    let active = true
    let stream: MediaStream | undefined
    let recorder: MediaRecorder | undefined
    let context: AudioContext | undefined
    let timer = 0
    function release() {
      clearInterval(timer)
      stream?.getTracks().forEach((track) => track.stop())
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
          review(new File([wav], fr ? 'Voix.wav' : 'Voice.wav', { type: wav.type }))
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
        set('recording')
        timer = window.setInterval(() => {
        const seconds = (performance.now() - start) / 1000
        if (elapsed.current) elapsed.current.value = seconds.toFixed(1) + ' s'
        analyser.getByteTimeDomainData(data)
        let peak = 0
        for (const sample of data) peak = Math.max(peak, Math.abs(sample - 128) / 128)
        if (meter.current) meter.current.value = peak
        if (seconds >= maxAudioSeconds - 1) stop.current()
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
            'Recording unavailable. Check microphone permission or import an audio file.',
            'Enregistrement indisponible. Vérifiez l’accès au microphone ou importez un fichier audio.',
          )}
        </p>
      )}
      {take ? (
        <>
          <audio controls ref={player} aria-label={t('Review take', 'Écouter la prise')} />
          <div>
            <button className="pe-btn" disabled={busy} onClick={() => review(undefined)}>
              {t('Discard take', 'Supprimer la prise')}
            </button>
            <button className="pe-btn black" disabled={busy} onClick={() => insert(take,replace?undefined:takeStart.current)}>
              {t('Insert recording', 'Insérer la prise')}
            </button>
          </div>
        </>
      ) : phase === 'recording' ? (
        <>
          <output ref={elapsed}>0.0 s</output>
          <meter ref={meter} aria-label={t('Input level', 'Niveau d’entrée')} min={0} max={1} />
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
                <option value={playhead}>{t('Playhead','Curseur')} · {clock(playhead)}</option>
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
          <label className="vm-record-countdown"><input type="checkbox" checked={countdown} onChange={event=>setCountdown(event.target.checked)}/>{t('3-second countdown','Compte à rebours de 3 secondes')}</label>
          <p>
            {t(
              'Review your take before adding it to the timeline.',
              'Écoutez votre prise avant de l’ajouter au montage.',
            )}
          </p>
          <button className="pe-btn black" onClick={begin}>
            {t('Start recording', 'Démarrer l’enregistrement')}
          </button>
        </>
      )}
    </div>
  )
}

function clock(seconds: number) {
  const ms = Math.max(0,Math.floor(seconds*1000))
  return `${String(Math.floor(ms/60000)).padStart(2,'0')}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}.${String(Math.floor(ms%1000/10)).padStart(2,'0')}`
}
