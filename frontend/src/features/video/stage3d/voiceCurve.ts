import { audioKind, audibleLevel, slots, trackSegment, type Mix, type Slot, type Segment } from '../audioMix.ts'
import type { Stage } from './validateStage.ts'

export type SpeechAudition={active:()=>boolean;stop:()=>void}
export type VoiceInput = {
  tracks: Partial<Record<Slot, Mix & {buffer: AudioBuffer}>>
  start: number
  projectDuration: number
  allow: () => boolean
  notify: (message:string) => void
  playing?:boolean
  audition?:(slot:Slot,from:number,until:number)=>SpeechAudition|undefined
}

// Audition only the audible intersection: named actor's cue, actual
// scene boundaries, and original trimmed voice segment. No rebasing fades.
export function voiceAuditionRange(segment:Segment,start:number,duration:number,talkFrom=0,talkUntil=duration){
  if(![segment.at,segment.end,start,duration,talkFrom,talkUntil].every(Number.isFinite)||duration<=0||talkFrom<0||talkUntil<=talkFrom)return
  const from=Math.max(segment.at,start,start+talkFrom)
  const until=Math.min(segment.end,start+duration,start+talkUntil)
  if(until>from)return {from,until}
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
  Pick<Stage,'speechArticulation'|'speechShape'|'speechCurve'|'talkFrom'|'talkUntil'> | undefined {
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
  // Broad bands distinguish a closed hum from open vowels, and bright
  // consonants from rounded vowels. Accumulate each channel independently.
  const bands:{bass:number;treble:number;air:number}[]=[]
  const lowPass=(hz:number)=>1-Math.exp(-2*Math.PI*hz/rate)
  const lowCut=lowPass(320),airCut=lowPass(2800)
  const alpha=1-Math.exp(-2*Math.PI*920/rate)
  // Contiguous bins around the points interpolated by the rig. Avoid copying
  // a long recording and avoid cancellation with opposite-phase stereo.
  const bin = (n:number) => sampleAt(from + span * Math.max(0,Math.min(1,n/(count-1))))
  for (let i=0;i<count;i++) {
    const a = bin(i-.5), b = Math.min(buffer.length,bin(i+.5))
    let energy=0,high=0,bass=0,air=0
    for (const channel of channels){
      let low=channel[a]??0,hum=low,bright=low
      for(let j=a;j<b;j++){
        const sample=channel[j]
        low+=alpha*(sample-low)
        hum+=lowCut*(sample-hum)
        bright+=airCut*(sample-bright)
        bass+=hum*hum
        air+=(sample-bright)*(sample-bright)
        energy+=sample*sample
        high+=(sample-low)*(sample-low)
      }
    }
    shapes.push(Math.min(1,Math.max(0,(.48-Math.sqrt(high/Math.max(energy,1e-12)))*3.1)))
    const sum=Math.max(energy,1e-12)
    bands.push({bass:Math.sqrt(bass/sum),treble:Math.sqrt(high/sum),air:Math.sqrt(air/sum)})
    const volume = voice.gain*audibleLevel(voice,from+span*i/(count-1))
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
  // This is an acoustic estimate. The controls describe visible shapes
  // and don't depend on a dictionary, transcription or network service.
  const speechArticulation=bands.map(({bass,treble,air},i)=>{
    if(rms[i]<floor*.62)return '0'
    if(air>.51||treble>.7)return '2'  // teeth together, sibilants
    if(bass>.84&&treble<.21&&mouth[i]<.78)return '1' // lip closure
    if(treble<.31&&bass>.53)return '3' // round
    if(treble>.46&&bass>.42||air>.31)return '4' // spread
    if(mouth[i]>.54)return '5' // open
    return '6'
  }).join('')
  return {talkFrom:from-start,talkUntil:to-start,speechCurve,speechShape,speechArticulation}
}
