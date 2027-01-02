import { AudioLines, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { peakBar, peakDb } from './previewMonitor'
import { gainReadout, panReadout } from './mixerReadout.ts'
import { slotLabel, slots, trackSegment, audibleLevel, balance, panAt, audioKind, type Slot } from './audioMix'
import type { Soundtrack } from './motionAudio'
import type { useMotionAudio } from './useMotionAudio'
import { Wave } from './AudioTracks'
import { usePolicy } from '../../app/Policy'
import {Equalizer} from './Equalizer'
import type {EqBand} from './parametricEq'
import './mixer.css'

type Props = {
  audio: ReturnType<typeof useMotionAudio>
  time: number
  duration: number
  playing: boolean
  fr: boolean
  toggle: () => void
  close: () => void
  add: () => void
  selected?: Slot
  select: (key: Slot) => void
  masterGain:number
  changeMaster:(value:number)=>void
  changeLimiter:(value:boolean)=>void
  changeLimiterMode:(mode?:'true-peak')=>void
  changeMasterEq:(bands?:readonly EqBand[])=>void
  clipGain?:number
  changeClip:(value:number)=>void
}

// Measure a short source window at the current film clock, including trim,
// gain and fades. Do not scan or copy the complete track on playback ticks.
function peak(track: Soundtrack, time: number, duration: number) {
  const cut = trackSegment(track, duration)
  if (!cut || time < cut.at || time >= cut.end) return 0
  const buffer = track.buffer
  const first = Math.floor((time - cut.at + cut.source) * buffer.sampleRate)
  let result = 0
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const samples = buffer.getChannelData(ch)
    let value = 0
    for (let i = first; i < Math.min(samples.length, first + 1024); i++)
      value = Math.max(value, Math.abs(samples[i]))
    result = Math.max(result, value * (buffer.numberOfChannels === 1 ? 1 : balance(panAt(cut,time), ch)))
  }
  return result * track.gain * audibleLevel(cut, time)
}

function PreviewLevels({audio,playing,fr,masterGain,changeMaster,changeLimiter,changeLimiterMode,clipGain,changeClip}:Pick<Props,'audio'|'playing'|'fr'|'masterGain'|'changeMaster'|'changeLimiter'|'changeLimiterMode'|'clipGain'|'changeClip'>) {
  const [peaks, sample]=useState<ReturnType<Props['audio']['readPreviewPeaks']>>({})
  const read=audio.readPreviewPeaks
  const rights=usePolicy()
  const analysis=useRef<AbortController|undefined>(undefined)
  const [checking,setChecking]=useState(false)
  const [report,setReport]=useState('')
  const [reportedGain,setReportedGain]=useState<number|undefined>()
  // A completed check is feedback about the gain it produced, not a
  // permanent description of the currently edited mix. Undo or a subsequent
  // gain change must not keep (or later resurrect) that result.
  useEffect(()=>{
    if(reportedGain!==undefined&&reportedGain!==masterGain){setReport('');setReportedGain(undefined)}
  },[reportedGain,masterGain])
  useEffect(()=>()=>analysis.current?.abort(),[])
  useEffect(()=>{setReport('');setReportedGain(undefined)},[audio.musicDuckDb,audio.masterLimiter,audio.masterLimiterMode,audio.masterEq,audio.tracks,audio.analysisPages,audio.analysisBuffers])
  const t=(en:string,french:string)=>fr?french:en
  useEffect(()=>{
    if(!playing){sample({});return}
    // The analyser returns a bounded window from the already playing graph.
    // Meter sampling has its own rate, separate from film frame rendering.
    const measure=()=>sample(read())
    measure()
    const interval=setInterval(measure,80)
    return ()=>clearInterval(interval)
  },[playing,read])
  async function fit(){
    if(checking||playing||audio.busy||!rights.requireAccess('audio.gain')||!rights.can('projects.write'))return
    const controller=new AbortController();analysis.current=controller;setChecking(true);setReport('');setReportedGain(undefined)
    try{
      const result=await audio.fitHeadroom(controller.signal,fr)
      controller.signal.throwIfAborted()
      setReportedGain(result.gain)
      const loudness=result.loudness===undefined?t('Loudness unavailable','Sonie indisponible'):
        result.loudness.toFixed(1)+' LUFS'
      const peak=result.peak*result.gain
      const output=peak>0?(20*Math.log10(peak)).toFixed(1)+' dBFS':t('Silent','Silence')
      const tp=result.truePeak*result.gain
      const details=' · '+loudness+' · '+output+(tp>0?' · '+(20*Math.log10(tp)).toFixed(1)+' dBTP':'')
      if(result.gain<result.old){changeMaster(result.gain);setReport(t('Master reduced to ','Volume général réduit à ')+Math.round(result.gain*100)+'%'+details)}
      else setReport(t('Checked mix had headroom.','Marge vérifiée pour ce mixage.')+details)
    }catch(error){if(!controller.signal.aborted)setReport(error instanceof Error?error.message:t('Could not check the mix.','Vérification impossible.'))}
    finally{if(!controller.signal.aborted)setChecking(false);if(analysis.current===controller)analysis.current=undefined}
  }
  return <div className="vm-monitor" aria-label={t('Preview output peaks','Crêtes de sortie de l’aperçu')}>
    <strong>{t('Preview peaks · read-only','Crêtes · lecture seule')}</strong>
    <div className="vm-monitor-buses">
      {(['clip','master'] as const).map(bus=>{
        const peak=playing?peaks[bus]:0
        const db=peak===undefined?undefined:peakDb(peak)
        const text=db===undefined?'—':db===-Infinity?'−∞':(db>0?'+':'')+db
        const name=bus==='clip'?t('Clip audio','Son des clips'):t('Master output','Sortie générale')
        const over=peak!==undefined&&peak>=1
        const risk=t('Clipping risk · lower gain','Risque de saturation · réduire le gain')
        return <div key={bus} className="vm-monitor-bus" data-over={over}>
          <span>{name}</span>
          <meter aria-label={bus==='clip'?t('Clip peak','Crête des clips'):t('Master peak','Crête générale')}
            min={0} max={1} value={peakBar(peak??0)}
            aria-valuetext={db===undefined?t('Unavailable','Indisponible'):text+' dBFS'+(over?' · '+risk:'')}/>
          <output title={over?risk:undefined}>{text} {db===undefined?'':'dBFS'}{over?' !':''}</output>
        </div>
      })}
    </div>
    <div className="vm-output-gain">
      <label><span>{t('Master gain','Volume général')}</span><input type="range" aria-label={t('Master gain','Volume général')} data-access="audio.gain" min={0} max={100}
        value={Math.round(masterGain*100)} aria-valuetext={gainReadout(masterGain,fr)} disabled={audio.busy}
        onChange={e=>{if(rights.requireAccess('audio.gain'))changeMaster(+e.target.value/100)}}/><output>{Math.round(masterGain*100)}%</output></label>
      {clipGain!==undefined&&<label><span>{t('Selected clip','Clip sélectionné')}</span><input type="range" aria-label={t('Selected clip gain','Volume du clip sélectionné')} data-access="audio.volume" min={0} max={100}
        value={Math.round(clipGain*100)} aria-valuetext={gainReadout(clipGain,fr)} disabled={audio.busy}
        onChange={e=>{if(rights.requireAccess('audio.volume')&&(+e.target.value===0||rights.requireAccess('audio.clip')))changeClip(+e.target.value/100)}}/><output>{Math.round(clipGain*100)}%</output></label>}
    </div>
    <small title={t('Clip peaks before master gain; master output measured after preview mute','Crêtes des clips avant le volume général ; sortie après sourdine d’aperçu')}>{t('Clip: pre-master · output: post-mute','Clip : avant volume · sortie : après sourdine')}</small>
    {(audio.hasClipAudio||Object.values(audio.tracks).some(Boolean))&&rights.enabled('audio.gain')&&<div className="vm-headroom">
      <label className="vm-limiter" title={audio.masterLimiterMode==='true-peak'?t('Estimated 4× true peak guard, −1 dBTP before encoding; 11-sample preview lookahead.','Crêtes vraies estimées à 4×, −1 dBTP avant encodage ; anticipation de 11 échantillons.'):t('Stereo-linked sample peak ceiling −1 dBFS, 80 ms release. Resets when seeking; not true-peak.','Crêtes d’échantillons stéréo liées à −1 dBFS, relâchement 80 ms. Reset à la recherche ; pas de crêtes vraies.')}>
        <input type="checkbox" data-access="audio.gain" checked={audio.masterLimiter} aria-label={t('Master peak limiter','Limiteur de crêtes général')}
          disabled={playing||!rights.can('projects.write')} onChange={e=>{if(rights.requireAccess('audio.gain'))changeLimiter(e.target.checked)}}/>
        <span>{t('Peak limiter','Limiteur de crêtes')}</span><output>{audio.masterLimiterMode==='true-peak'?'−1 dBTP':'−1 dBFS'}</output>
      </label>
      {audio.masterLimiter&&<label className="vm-limiter-mode" title={t('Estimated true peak uses a conservative linked 4× interpolation guard before encoding. Encoded or device peaks may differ.','Crêtes vraies estimées par interpolation liée 4× avant encodage. Les crêtes codées ou matérielles peuvent différer.')}>
        <span>{t('Detection','Détection')}</span>
        <select aria-label={t('Peak detection','Détection de crêtes')} data-access="audio.gain" value={audio.masterLimiterMode??'sample'} disabled={playing||!rights.can('projects.write')} onChange={e=>{if(rights.requireAccess('audio.gain'))changeLimiterMode(e.target.value==='true-peak'?'true-peak':undefined)}}>
          <option value="sample">{t('Sample peak','Échantillons')}</option>
          <option value="true-peak">{t('True peak','Crêtes vraies')}</option>
        </select>
      </label>}
      {audio.masterLimiter&&audio.limiterStatus==='unavailable'&&<small role="alert">{t('Limiter preview unavailable on this device; export retains the limiter.','Aperçu du limiteur indisponible ; le limiteur reste actif à l’export.')}</small>}
      {!audio.masterLimiter&&(checking?<button type="button" onClick={()=>{analysis.current?.abort();setChecking(false);setReport('')}}>{t('Cancel peak check','Annuler la vérification')}</button>:
        <button type="button" data-access="audio.gain" disabled={playing||audio.busy||!rights.can('projects.write')} onClick={()=>void fit()} title={t('Measure integrated loudness and 4× estimated true peak; reduce master to −1 dBTP if needed. Not a true-peak limiter.','Mesure de la sonie intégrée et des crêtes vraies estimées à 4× ; réduction à −1 dBTP si nécessaire. Pas de limiteur de crêtes vraies.')}>{t('Fit peak headroom','Ajuster les crêtes')}</button>)}
      {report&&(reportedGain===undefined||reportedGain===masterGain)&&<small role="status">{report}</small>}
    </div>}
  </div>
}

export function Mixer({ audio, time, duration, playing, fr, toggle, close, add, selected, select, masterGain, changeMaster, changeLimiter, changeLimiterMode, changeMasterEq, clipGain, changeClip }: Props) {
  const t = (en: string, french: string) => (fr ? french : en)
  const rights = usePolicy()
  const { busy, tracks, solo, setSolo, mix } = audio
  const keys = slots.filter((k) => tracks[k])
  const [showMasterEq,setShowMasterEq]=useState(false)
  const canMasterEq=(keys.length>0||audio.hasClipAudio)&&rights.enabled('audio.gain')
  return (
    <section className="vm-mixer" data-many={keys.length>1} aria-label={t('Audio mixer', 'Mixeur audio')}>
      <header>
        <strong>{t('Audio mixer', 'Mixeur audio')}</strong>
        {canMasterEq&&<button type="button" className="vm-master-eq-toggle" aria-label={t('Master equalizer','Égaliseur général')}
          aria-expanded={showMasterEq} data-active={!!audio.masterEq?.some(b=>b.db!==0)} title={t('Master equalizer','Égaliseur général')} onClick={()=>setShowMasterEq(v=>!v)}>
          <AudioLines size={14} aria-hidden/><span>EQ</span>
        </button>}
        <button type="button" aria-label={t('Close mixer', 'Fermer le mixeur')} onClick={close}>
          <X size={16} />
        </button>
      </header>
      {(keys.length>0||audio.hasClipAudio) && (
        <>
          <button className="pe-btn black" disabled={busy} onClick={toggle}>
            {playing ? 'Pause' : t('Play mix', 'Lire le mixage')}
          </button>
          <small>{t('Solo affects preview only.', 'Solo ne modifie que l’aperçu.')}</small>
        </>
      )}
      {!keys.length&&(
        <button className="pe-btn" disabled={busy} onClick={add}>
          {t('Add audio', 'Ajouter un son')}
        </button>
      )}
      <PreviewLevels audio={audio} playing={playing} fr={fr} masterGain={masterGain} changeMaster={changeMaster} changeLimiter={changeLimiter} changeLimiterMode={changeLimiterMode} clipGain={clipGain} changeClip={changeClip}/>
      {canMasterEq&&showMasterEq&&<Equalizer fr={fr} busy={busy||playing} master={{bands:audio.masterEq,set:changeMasterEq}}/>}
      {keys.map((key) => {
        const track = tracks[key]!
        const name = slotLabel(key, fr)
        const audible = playing && !track.muted && (!solo || solo === key)
        return (
          <section key={key} data-kind={audioKind(key)} aria-label={name}>
            <button type="button" className="vm-channel-select" data-access={'audio.'+audioKind(key)} aria-label={t('Inspect track','Inspecter la piste')+' · '+name}
              aria-pressed={selected===key} onClick={()=>select(key)}>{name}</button>
            <small title={track.file.name}>{track.file.name}</small>
            <div className="vm-wave">
              <Wave track={track} duration={duration} />
              <i style={{ left: (100 * time) / duration + '%' }} />
            </div>
            <meter
              aria-label={t('Level', 'Niveau') + ' · ' + name}
              value={audible ? peak(track, time, duration)*(audioKind(key)==='soundtrack'?audio.readDuckGain(time):1) : 0}
              min={0}
              max={1}
            />
            {(['gain', 'pan'] as const).map((field) => {
              const automated=field==='pan'&&!!track.panCurve
              const cut=automated?trackSegment(track,duration):undefined
              const balanceValue=cut?panAt(cut,time):track.pan??0
              const value = Math.round((field==='pan'?balanceValue:track.gain)*100)
              const label = field === 'gain' ? 'Gain' : t('Pan', 'Balance')
              const pan=panReadout(balanceValue,fr)
              const spoken=field==='gain'?gainReadout(track.gain,fr):(automated?t('Automated balance: ','Balance automatisée : '):'')+pan.spoken
              return (
                <label key={field} data-control={field}>
                  {label}
                  <input
                    type="range"
                    disabled={busy||automated}
                    data-access="audio.gain"
                    aria-label={label + ' · ' + name}
                    aria-valuetext={spoken} title={spoken}
                    min={field === 'pan' ? -100 : 0}
                    max={100}
                    value={value}
                    onChange={(e) => {
                      if (rights.requireAccess('audio.gain'))
                        mix({ [field]: +e.target.value / 100 }, key)
                    }}
                  />
                  <output title={spoken}>
                    {field==='gain'?value+'%':automated?'◈ '+pan.short:pan.short}
                  </output>
                </label>
              )
            })}
            <div className="vm-switches">
              <button
                disabled={busy}
                data-access="audio.mute"
                aria-pressed={track.muted}
                aria-label={t('Mute', 'Muet') + ' · ' + name}
                onClick={() => {
                  if (rights.requireAccess('audio.mute')) mix({ muted: !track.muted }, key)
                }}
              >
                {t('Mute', 'Muet')}
              </button>
              <button
                disabled={busy}
                data-access="audio.mute"
                aria-label={'Solo · ' + name}
                aria-pressed={solo === key}
                onClick={() => {
                  if (rights.requireAccess('audio.mute')) setSolo(solo === key ? undefined : key)
                }}
              >
                Solo
              </button>
            </div>
          </section>
        )
      })}
    </section>
  )
}
