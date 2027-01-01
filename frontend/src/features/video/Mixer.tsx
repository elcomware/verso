import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { peakBar, peakDb } from './previewMonitor'
import { gainReadout, panReadout } from './mixerReadout.ts'
import { slotLabel, slots, trackSegment, level, balance, audioKind, type Slot } from './audioMix'
import type { Soundtrack } from './motionAudio'
import type { useMotionAudio } from './useMotionAudio'
import { Wave } from './AudioTracks'
import { usePolicy } from '../../app/Policy'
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
    result = Math.max(result, value * (buffer.numberOfChannels === 1 ? 1 : balance(track.pan, ch)))
  }
  return result * track.gain * level(cut, time)
}

function PreviewLevels({audio,playing,fr,masterGain,changeMaster,clipGain,changeClip}:Pick<Props,'audio'|'playing'|'fr'|'masterGain'|'changeMaster'|'clipGain'|'changeClip'>) {
  const [peaks, sample]=useState<ReturnType<Props['audio']['readPreviewPeaks']>>({})
  const read=audio.readPreviewPeaks
  const rights=usePolicy()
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
    <small>{t('Peaks: clips before master · master after preview mute','Crêtes : clips avant volume général · sortie après sourdine')}</small>
  </div>
}

export function Mixer({ audio, time, duration, playing, fr, toggle, close, add, selected, select, masterGain, changeMaster, clipGain, changeClip }: Props) {
  const t = (en: string, french: string) => (fr ? french : en)
  const rights = usePolicy()
  const { busy, tracks, solo, setSolo, mix } = audio
  const keys = slots.filter((k) => tracks[k])
  return (
    <section className="vm-mixer" data-many={keys.length>1} aria-label={t('Audio mixer', 'Mixeur audio')}>
      <header>
        <strong>{t('Audio mixer', 'Mixeur audio')}</strong>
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
      <PreviewLevels audio={audio} playing={playing} fr={fr} masterGain={masterGain} changeMaster={changeMaster} clipGain={clipGain} changeClip={changeClip}/>
      {keys.map((key) => {
        const track = tracks[key]!
        const name = slotLabel(key, fr)
        const audible = playing && !track.muted && (!solo || solo === key)
        return (
          <section key={key} aria-label={name}>
            <button type="button" className="vm-channel-select" data-access={'audio.'+audioKind(key)} aria-label={t('Inspect track','Inspecter la piste')+' · '+name}
              aria-pressed={selected===key} onClick={()=>select(key)}>{name}</button>
            <small title={track.file.name}>{track.file.name}</small>
            <div className="vm-wave">
              <Wave track={track} duration={duration} />
              <i style={{ left: (100 * time) / duration + '%' }} />
            </div>
            <meter
              aria-label={t('Level', 'Niveau') + ' · ' + name}
              value={audible ? peak(track, time, duration) : 0}
              min={0}
              max={1}
            />
            {(['gain', 'pan'] as const).map((field) => {
              const value = Math.round((track[field] ?? 0) * 100)
              const label = field === 'gain' ? 'Gain' : t('Pan', 'Balance')
              const pan=panReadout(track.pan??0,fr)
              const spoken=field==='gain'?gainReadout(track.gain,fr):pan.spoken
              return (
                <label key={field} data-control={field}>
                  {label}
                  <input
                    type="range"
                    disabled={busy}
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
                    {field==='gain'?value+'%':pan.short}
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
