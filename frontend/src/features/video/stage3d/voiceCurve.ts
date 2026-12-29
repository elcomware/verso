import { audioKind, level, slots, trackSegment, type Mix, type Slot, type Segment } from '../audioMix.ts'
import type { Stage } from './validateStage.ts'

export type VoiceInput = {
  tracks: Partial<Record<Slot, Mix & {buffer: AudioBuffer}>>
  start: number
  projectDuration: number
  allow: () => boolean
  notify: (message:string) => void
}

// Reading slot metadata here is cheap. PCM is only accessed on a deliberate click.
export function sceneVoices(audio: VoiceInput, duration: number) {
  return slots.flatMap(slot => {
    const track = audio.tracks[slot]
    if (audioKind(slot) !== 'voice' || !track || track.muted || !track.gain) return []
    const segment = trackSegment(track, audio.projectDuration)
    if (!segment || segment.end <= audio.start || segment.at >= audio.start + duration) return []
    return [{slot,segment}]
  })
}

// Match jaw opening to the actual loudness of the selected, trimmed voiceover.
// Save a compact amplitude envelope, never a second audio file or a device link.
export function voiceCurve(voice: Segment, start: number, duration: number):
  Pick<Stage,'speechShape'|'speechCurve'|'talkFrom'|'talkUntil'> | undefined {
  const from = Math.max(voice.at, start)
  const to = Math.min(voice.end, start + duration)
  const span = to - from
  if (span <= 0) return
  const {buffer} = voice
  const channels = Array.from({length: Math.min(2,buffer.numberOfChannels)}, (_,c)=>buffer.getChannelData(c))
  const rate = buffer.sampleRate
  const sampleAt = (time:number) => Math.round((voice.source + (time-voice.at)*voice.speed)*rate)
  const count = Math.min(1024, Math.max(2,Math.ceil(span*30)+1))
  const rms: number[] = []
  // A broad estimate of vowel rounding. Compare a low-passed signal
  // with the residual including sibilance, independently for each ear.
  // Preserve a single nibble per sample, with no model or microphone.
  const shapes:number[]=[]
  const alpha=1-Math.exp(-2*Math.PI*920/rate)
  // Contiguous bins around the points interpolated by the rig. Avoid copying
  // a long recording and avoid cancellation with opposite-phase stereo.
  const bin = (n:number) => sampleAt(from + span * Math.max(0,Math.min(1,n/(count-1))))
  for (let i=0;i<count;i++) {
    const a = bin(i-.5), b = Math.min(buffer.length,bin(i+.5))
    let energy = 0,high = 0
    for (const channel of channels){
      let low=channel[a]??0
      for(let j=a;j<b;j++){
        const sample=channel[j]
        low+=alpha*(sample-low)
        energy+=sample*sample
        high+=(sample-low)*(sample-low)
      }
    }
    shapes.push(Math.min(1,Math.max(0,(.48-Math.sqrt(high/Math.max(energy,1e-12)))*3.1)))
    const volume = voice.gain*level(voice,from+span*i/(count-1))
    rms.push(Math.sqrt(energy / Math.max(1,(b-a)*channels.length))*volume)
  }
  const voiced = rms.filter(v=>v>.001).sort((a,b)=>a-b)
  if (!voiced.length) return
  const peak = voiced[Math.floor(voiced.length*.95)]
  const floor = Math.max(.0008,peak*.06)
  const mouth = rms.map(v=>Math.min(1, Math.sqrt(Math.max(0,v-floor)/(peak-floor))))
  const speechCurve = mouth.map((v,i)=>{
    const smooth = (mouth[i-1]??0)*.16 + v*.68 + (mouth[i+1]??0)*.16
    return Math.round(15*smooth).toString(16)
  }).join('')
  const speechShape=shapes.map((v,i)=>{
    const round=.25*(shapes[i-1]??v)+.5*v+.25*(shapes[i+1]??v)
    return Math.round(round*15).toString(16)
  }).join('')
  return {talkFrom:from-start,talkUntil:to-start,speechCurve,speechShape}
}
