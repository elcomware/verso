import {AudioLines} from 'lucide-react'
import {InspectorFold} from '../editor/InspectorFold'
import {VideoSlider} from './VideoSlider'
import {Equalizer} from './Equalizer'
import {validNoiseRange,type RecordingTreatment} from './audioCuts'
import type {Soundtrack} from './motionAudio'
import type {EqBand} from './parametricEq'

type Props={
  fr:boolean
  sound:Soundtrack
  trackKey:string
  busy:boolean
  failed:boolean
  canWrite:boolean
  ducking?:number
  range?:readonly number[]
  processing:boolean
  setPolarity:(inverted:boolean)=>void
  setTrackEq:(bands?:readonly EqBand[])=>void
  bakeTrackEq:()=>void
  toggleDucking:(enabled:boolean)=>void
  changeDucking:(db:number)=>void
  process:(kind:RecordingTreatment,noiseRange?:readonly number[],bands?:readonly EqBand[])=>void
  selectRange:()=>void
  cancelProcessing:()=>void
}

// This inspector owns only the presentation and selection of processing tools.
// Track persistence, permissions, playback and derived-source DSP remain with
// the calling studio and the shared soundtrack engine.
export function AudioProcessing({fr,sound,trackKey,busy,failed,canWrite,ducking,range,processing,setPolarity,
  toggleDucking,changeDucking,process,selectRange,cancelProcessing,setTrackEq,bakeTrackEq}:Props){
  return <>
    <InspectorFold className="pm-audio-processing" icon={AudioLines} title={fr?'Traitement audio':'Audio processing'}>
      <label className="pm-permission" title={fr?'Inverse la polarité du signal dans le mixage sans modifier le fichier.':'Reverses the waveform polarity in the mix without modifying the file.'}>
        <input type="checkbox" data-access="audio.gain" aria-label={fr?'Inverser la polarité de la piste':'Invert track polarity'} checked={!!sound.polarityInverted}
          disabled={busy||failed||!canWrite} onChange={e=>setPolarity(e.target.checked)}/>
        {fr?'Inverser la polarité de la piste':'Invert track polarity'}
      </label>
      <small>{fr?'Effet du mixage, réversible ; deux signaux identiques de polarités opposées peuvent s’annuler.':'Reversible mix effect; identical signals with opposite polarity can cancel.'}</small>
      <label className="pm-permission" title={fr?'Atténue les pistes Musique pendant les passages audibles des voix off. Détection RMS échantillonnée, pas de reconnaissance vocale.':'Attenuates Music tracks during audible voiceover passages. Sampled RMS detector, not speech recognition.'}>
        <input type="checkbox" data-access="audio.gain" aria-label={fr?'Baisser la musique pendant la voix off':'Lower music during voiceover'} checked={(ducking??0)>0}
          disabled={busy||!canWrite} onChange={e=>toggleDucking(e.target.checked)}/>
        {fr?'Baisser la musique pendant la voix off':'Lower music during voiceover'}
      </label>
      {(ducking??0)>0&&<VideoSlider fr={fr} access="audio.gain" label={fr?'Atténuation musique':'Music reduction'} n={ducking??12} min={1} max={24}
        step={1} unit=" dB" numeric change={changeDucking}/>}
      <small>{fr?'Mixage réversible · attaque 60 ms, relâchement 240 ms.':'Reversible mix · 60 ms attack, 240 ms release.'}</small>
      <small>{fr?'Les traitements ci-dessous créent une nouvelle version audio et conservent l’original dans Mes sons.':'Treatments below create a new audio version and retain the original in My audio.'}</small>
      <button type="button" data-access="audio.replace" title={fr?'Cible RMS −20 dBFS, crête −1 dBFS, amplification limitée à +12 dB':'RMS target −20 dBFS; peak ceiling −1 dBFS; maximum +12 dB boost'}
        disabled={busy} onClick={()=>process('normalize-rms')}>{fr?'Normaliser RMS':'Normalize recording'}</button>
      <button type="button" data-access="audio.replace" title={fr?'Atténue le grondement grave, pas le bruit général':'Reduces low-frequency rumble, not general background noise'}
        disabled={busy} onClick={()=>process('high-pass-80')}>{fr?'Coupe-bas · 80 Hz':'Low cut · 80 Hz'}</button>
      <button type="button" data-access="audio.replace"
        title={fr?'Égalisation fixe en cloche : 3 kHz, −3 dB, Q 0,9. Crée un fichier dérivé ; aucune réduction de bruit automatique.':'Fixed bell EQ: 3 kHz, −3 dB, Q 0.9. Creates a derived file; no automatic noise reduction.'}
        disabled={busy} onClick={()=>process('eq-presence-cut')}>{fr?'Égalisation · 3 kHz −3 dB':'EQ · 3 kHz −3 dB'}</button>

      <button type="button" data-access="audio.replace"
        title={fr?'Compresseur stéréo lié : seuil −18 dBFS, ratio 3:1, attaque 10 ms, relâchement 150 ms. Sans gain de compensation ; crée un fichier dérivé.':'Stereo-linked compressor: −18 dBFS threshold, 3:1 ratio, 10 ms attack, 150 ms release. No makeup gain; creates a derived file.'}
        disabled={busy} onClick={()=>process('compress-recording')}>{fr?'Compression · 3:1':'Compress recording · 3:1'}</button>
      <button type="button" data-access="audio.replace"
        title={fr?'Expansion stéréo liée : sous −36 dBFS, ratio 2:1, réduction maximale 18 dB, ouverture 5 ms, fermeture 150 ms. Atténue les passages faibles ; ne supprime pas le bruit pendant la parole.':'Stereo-linked downward expander: below −36 dBFS, ratio 2:1, maximum reduction 18 dB, opening 5 ms, closing 150 ms. Attenuates quiet passages; does not remove noise during speech.'}
        disabled={busy} onClick={()=>process('expand-quiet')}>{fr?'Atténuer les bruits faibles · 2:1':'Reduce quiet noise · 2:1'}</button>
      <button type="button" data-access="audio.replace"
        title={fr?'Marquez 0,25 à 5 s de bruit seul. Réduction spectrale de 18 dB maximum ; crée un fichier dérivé.':'Mark 0.25–5 s of noise only. Spectral reduction up to 18 dB; creates an undoable derived file.'}
        disabled={busy} onClick={()=>{if(range&&validNoiseRange(sound,range)){process('reduce-profile-noise',range)}else selectRange()}}>{range&&validNoiseRange(sound,range)?(fr?'Réduire le bruit échantillonné':'Reduce sampled noise'):(fr?'Marquer le bruit seul':'Mark noise-only range')}</button>
      {processing&&<><small role="status">{fr?'Traitement de l’enregistrement…':'Processing recording…'}</small>
        <button type="button" onClick={cancelProcessing}>{fr?'Annuler le traitement':'Cancel processing'}</button></>}
    </InspectorFold>
    <Equalizer key={trackKey} fr={fr} busy={busy||failed} track={{bands:sound.eq,set:setTrackEq,bake:bakeTrackEq}}
      apply={bands=>process('parametric-eq',undefined,bands)}/>
  </>
}
