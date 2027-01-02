import {createSampleLimiter,createTruePeakGuard,truePeakDelay} from './masterLimiter.ts'
import {validTrackEq,trackEqFilter,type EqBand} from './parametricEq.ts'
import { maxVideoSeconds } from '../plans/plans.ts'
// Shared timing and gain math for the preview graph and the MP4 encoder.
// Keep the original two keys stable for old projects and the Moon starter.
// Keep account validation in internal/ports/projectsync/sources.go aligned.
// A 20-minute stereo WAV at 48 kHz and 16 bits needs 230,400,044 bytes.
export const maxAudioSeconds = maxVideoSeconds
export const maxAudioBytes = 220 << 20
export const primarySlots = ['soundtrack', 'voice'] as const
export type PrimarySlot = (typeof primarySlots)[number]
export type AudioKind = PrimarySlot | 'effects'
export type Slot = AudioKind | `${AudioKind}-${2 | 3 | 4}`
export const slots: readonly Slot[] = [
  ...primarySlots, 'effects',
  'soundtrack-2', 'voice-2', 'effects-2',
  'soundtrack-3', 'voice-3', 'effects-3',
  'soundtrack-4', 'voice-4', 'effects-4',
]
export const audioKind = (slot: Slot) => slot.split('-')[0] as AudioKind
const labels = {
  soundtrack: ['Music', 'Musique'],
  voice: ['Voiceover', 'Voix off'],
  effects: ['Sound effects', 'Effets sonores'],
}
export function slotLabel(slot: Slot, fr: boolean) {
  const number = slot.split('-')[1]
  return labels[audioKind(slot)][fr ? 1 : 0] + (number ? ' ' + number : '')
}
export type GainPoint={at:number;gain:number}
export const maxGainPoints=32
export function validGainCurve(value:unknown,duration=maxAudioSeconds):value is GainPoint[]{
  if(!Number.isFinite(duration)||duration<=0||duration>maxAudioSeconds||!Array.isArray(value)||value.length<1||value.length>maxGainPoints)return false
  let prior=-1
  for(const p of value){
    if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).length!==2||
      !Object.hasOwn(p,'at')||!Object.hasOwn(p,'gain')||
      !Number.isFinite(p.at)||p.at<0||p.at>duration||p.at<=prior||
      !Number.isFinite(p.gain)||p.gain<0||p.gain>1)return false
    prior=p.at
  }
  return true
}
export type PanPoint={at:number;pan:number}
export function validPanCurve(value:unknown,duration=maxAudioSeconds):value is PanPoint[]{
  if(!Number.isFinite(duration)||duration<=0||duration>maxAudioSeconds||!Array.isArray(value)||value.length<1||value.length>maxGainPoints)return false
  let prior=-1
  for(const p of value){
    if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).length!==2||
      !Object.hasOwn(p,'at')||!Object.hasOwn(p,'pan')||
      !Number.isFinite(p.at)||p.at<0||p.at>duration||p.at<=prior||
      !Number.isFinite(p.pan)||Math.abs(p.pan)>1)return false
    prior=p.at
  }
  return true
}
export type Mix = {
  panCurve?:PanPoint[]
  gainCurve?:GainPoint[]
  pan?: number
  polarityInverted?:boolean
  eq?:EqBand[]
  gain: number
  muted: boolean
  approved: boolean
  start: number
  trimStart: number
  trimEnd: number
  fadeIn: number
  fadeOut: number
}
// The first two fields are all that older local projects and archives contain.
export type StoredMix = Pick<Mix, 'gain' | 'muted'> & Partial<Mix>
export function readMix(mix: StoredMix, duration: number): Mix {
  const {
    gain,
    muted,
    approved = false,
    start = 0,
    trimStart = 0,
    trimEnd = 0,
    fadeIn = 0,
    fadeOut = 0,
  } = mix
  if (
    (mix.pan !== undefined && (!Number.isFinite(mix.pan) || Math.abs(mix.pan)>1)) ||
    (mix.polarityInverted!==undefined&&typeof mix.polarityInverted!=='boolean') ||
    (mix.eq!==undefined&&!validTrackEq(mix.eq)) ||
    (mix.gainCurve!==undefined&&!validGainCurve(mix.gainCurve,duration)) ||
    (mix.panCurve!==undefined&&!validPanCurve(mix.panCurve,duration)) ||
    !Number.isFinite(gain) ||
    gain < 0 ||
    gain > 1 ||
    typeof muted !== 'boolean' ||
    typeof approved !== 'boolean' ||
    ![start, trimStart, trimEnd, fadeIn, fadeOut].every((n) => Number.isFinite(n) && n >= 0 && n <= maxAudioSeconds) ||
    trimStart + trimEnd >= duration
  )
    throw Error('Invalid audio controls. Check the track length, fades and volume.')
  return { gain, muted, approved, start, trimStart, trimEnd, fadeIn, fadeOut, ...(mix.pan === undefined ? {} : {pan:mix.pan}), ...(mix.polarityInverted?{polarityInverted:true}:{}), ...(mix.eq?.some(b=>b.db!==0)?{eq:mix.eq.map(b=>({...b}))}:{}), ...(mix.gainCurve?{gainCurve:mix.gainCurve.map(p=>({...p}))}:{}), ...(mix.panCurve?{panCurve:mix.panCurve.map(p=>({...p}))}:{}) }
}
export type Segment = {
  panCurve?:PanPoint[]
  gainCurve?:GainPoint[]
  role?:AudioKind
  pan?: number
  polarityInverted?:boolean
  eq?:EqBand[]
  at: number
  end: number
  source: number
  speed: number
  gain: number
  fadeIn: number
  fadeOut: number
  buffer: AudioBuffer
}

export function trackSegment(track: Mix & { buffer: AudioBuffer }, duration: number): Segment | undefined {
  const { start, trimStart, trimEnd, buffer, fadeIn, fadeOut, gain } = track
  const span = Math.min(duration - start, buffer.duration - trimStart - trimEnd)
  if (span <= 0) return
  // Shortening the project must never leave overlapping ramps.
  const scale = fadeIn + fadeOut > span ? span / (fadeIn + fadeOut) : 1
  return {
    ...(track.pan ? {pan:track.pan} : {}),
    ...(track.polarityInverted?{polarityInverted:true}:{}),
    ...(track.eq?.length?{eq:track.eq}:{}),
    ...(track.gainCurve?{gainCurve:track.gainCurve}:{}),
    ...(track.panCurve?{panCurve:track.panCurve}:{}),
    at: start,
    end: start + span,
    source: trimStart,
    speed: 1,
    gain,
    fadeIn: fadeIn * scale,
    fadeOut: fadeOut * scale,
    buffer,
  }
}
export function level(segment: Segment, time: number) {
  const { at, end, fadeIn, fadeOut } = segment
  if (time < at || time >= end) return 0
  if (fadeIn && time < at + fadeIn) return (time - at) / fadeIn
  if (fadeOut && time > end - fadeOut) return (end - time) / fadeOut
  return 1
}

// Source-relative points follow the recording through trims and moves. A
// bounded binary search yields the same linear level on every sample clock.
function curveAt<T extends {at:number}>(points:readonly T[]|undefined,source:number,value:(p:T)=>number,fallback:number){
  if(!points?.length)return fallback
  if(source<=points[0].at)return value(points[0])
  if(source>=points.at(-1)!.at)return value(points.at(-1)!)
  let lo=0,hi=points.length-1
  while(hi-lo>1){const mid=(lo+hi)>>1;if(points[mid].at<=source)lo=mid;else hi=mid}
  const a=points[lo],b=points[hi],u=(source-a.at)/(b.at-a.at)
  return value(a)+(value(b)-value(a))*u
}
const gainValue=(p:GainPoint)=>p.gain,panValue=(p:PanPoint)=>p.pan
export function automationLevel(segment:Segment,time:number){
  return curveAt(segment.gainCurve,segment.source+(time-segment.at)*segment.speed,gainValue,1)
}
export function panAt(segment:Segment,time:number){
  return curveAt(segment.panCurve,segment.source+(time-segment.at)*segment.speed,panValue,segment.pan??0)
}
// Linear balance changes slope at centre. Include that crossing so the two
// WebAudio gain ramps are exactly the same piecewise-linear signal as PCM.
export function* panAutomation(segment:Segment,from:number,until:number){
  let previous={time:from,pan:panAt(segment,from)}
  yield previous
  const points=(segment.panCurve??[]).map(p=>({time:segment.at+(p.at-segment.source)/segment.speed,pan:p.pan})).filter(p=>p.time>from&&p.time<until)
  if(until>from)points.push({time:until,pan:panAt(segment,until)})
  for(const point of points){
    if(previous.pan*point.pan<0)yield {time:previous.time+(point.time-previous.time)*(-previous.pan)/(point.pan-previous.pan),pan:0}
    yield point
    previous=point
  }
}
export function audibleLevel(segment:Segment,time:number){
  return level(segment,time)*automationLevel(segment,time)
}
// WebAudio schedules an independent multiplier after EQ and before fades.
// The first point is evaluated at the actual seek position, not the clip start.
export function* gainAutomation(segment:Segment,from:number,until:number){
  yield {time:from,gain:automationLevel(segment,from)}
  for(const p of segment.gainCurve??[]){
    const time=segment.at+(p.at-segment.source)/segment.speed
    if(time>from&&time<until)yield {time,gain:p.gain}
  }
  if(until>from)yield {time:until,gain:automationLevel(segment,until)}
}

// Both export paths use the same sample clock, fades and clipping policy.
export const mixRate = 48000

// Linear stereo balance keeps the original centre level, including mono
// sources duplicated to both output channels. Preview and exports share it.
export function balance(pan=0, channel:number) {
  return 1 - Math.max(0,channel===0 ? pan : -pan)
}

// Stateless polarity reversal is a real signed channel coefficient. A
// common formula is used by WebAudio scheduling and PCM export; magnitude
// controls and envelope/lip-sync measurements remain positive.
export function channelGain(gain:number,pan:number|undefined,channel:number,inverted=false) {
  return (inverted?-gain:gain)*balance(pan,channel)
}

// Bounded voice activity detector at 50 Hz. Sample actual audible voiceover
// RMS after trims, fades, volume and balance, not speech recognition or LUFS.
// All music lanes share one envelope; effects and footage neither drive nor
// receive reduction. No original source is edited.
const duckHz=50,voiceThreshold=10**(-36/20)
export function musicDuckEnvelope(segments:readonly Segment[],seconds:number,db=0):Float32Array|undefined {
  if(db===0)return
  if(!Number.isFinite(db)||db<0||db>24||!Number.isFinite(seconds)||seconds<0||seconds>maxAudioSeconds)throw Error('Invalid music ducking')
  if(!segments.some(s=>s.role==='soundtrack'&&s.gain>0))return
  const voice=segments.filter(s=>s.role==='voice'&&s.gain>0)
  if(!voice.length)return
  const count=Math.ceil(seconds*duckHz),activity=new Float32Array(count)
  // At most 64 samples per voice per 20ms bin, no full source copy.
  for(const cut of voice){
    const {buffer}=cut,ch=buffer.numberOfChannels
    const samples=Array.from({length:ch},(_,i)=>buffer.getChannelData(i))
    const weights=samples.map((_,i)=>ch===1?cut.gain:Math.abs(channelGain(cut.gain,cut.pan,i)))
    for(let bin=Math.max(0,Math.floor(cut.at*duckHz));bin<Math.min(count,Math.ceil(cut.end*duckHz));bin++){
      const begin=Math.max(cut.at,bin/duckHz),end=Math.min(cut.end,(bin+1)/duckHz)
      if(end<=begin)continue
      const n=Math.min(64,Math.max(1,Math.ceil((end-begin)*buffer.sampleRate*cut.speed)))
      let energy=0
      for(let i=0;i<n;i++){
        const t=begin+(i+.5)*(end-begin)/n
        const pos=(cut.source+(t-cut.at)*cut.speed)*buffer.sampleRate
        const left=Math.floor(pos),frac=pos-left,fade=audibleLevel(cut,t)
        let magnitude=0
        for(let c=0;c<ch;c++){
          const weight=cut.panCurve&&ch>1?Math.abs(channelGain(cut.gain,panAt(cut,t),c)):weights[c]
          const data=samples[c],value=((data[left]??0)*(1-frac)+(data[left+1]??0)*frac)*weight*fade
          magnitude=Math.max(magnitude,Math.abs(value))
        }
        energy+=magnitude*magnitude
      }
      activity[bin]=Math.max(activity[bin],Math.sqrt(energy/n))
    }
  }
  if(!activity.some(rms=>rms>=voiceThreshold))return
  const curve=new Float32Array(count+1),floor=10**(-db/20)
  const attack=Math.exp(-1/(duckHz*.06)),release=Math.exp(-1/(duckHz*.24))
  let gain=1
  curve[0]=gain
  for(let i=0;i<count;i++){
    const target=activity[i]>=voiceThreshold?floor:1
    gain=target+(gain-target)*(target<gain?attack:release)
    if(Math.abs(gain-target)<.0001)gain=target
    curve[i+1]=gain
  }
  return curve
}
export function duckGain(curve:Float32Array|undefined,t:number) {
  if(!curve||!curve.length)return 1
  const position=Math.max(0,Math.min(curve.length-1,t*duckHz)),left=Math.floor(position)
  const fraction=position-left
  return curve[left]*(1-fraction)+curve[Math.min(curve.length-1,left+1)]*fraction
}
// Identical piecewise-linear signal for WebAudio and PCM, including seeks.
export function* duckAutomation(curve:Float32Array|undefined,from:number,until:number) {
  yield {time:from,gain:duckGain(curve,from)}
  if(curve){
    for(let i=Math.floor(from*duckHz)+1;i<curve.length&&i/duckHz<until;i++){
      if(i>0&&i+1<curve.length&&curve[i-1]===curve[i]&&curve[i]===curve[i+1])continue
      yield {time:i/duckHz,gain:curve[i]}
    }
  }
  if(until>from)yield {time:until,gain:duckGain(curve,until)}
}

function* mixBlocksRaw(segments: Segment[], channels: number, total: number, block: number, masterGain = 1, clampOutput = true, musicDuckDb=0,masterLimiter=false,masterEq?:readonly EqBand[]) {
  const rate = mixRate
  const duck=musicDuckEnvelope(segments,total/rate,musicDuckDb)
  const limit=masterLimiter?createSampleLimiter(rate):undefined
  const busEQ=trackEqFilter(masterEq,channels,rate)
  const planes = (buffer: AudioBuffer) =>
    Array.from({ length: channels }, (_, ch) => buffer.getChannelData(ch % buffer.numberOfChannels))
  const audios = segments.map((s) => ({
    ...s,
    samples: planes(s.buffer),
    eqFilter:trackEqFilter(s.eq,channels,rate),
    levels: Array.from({length:channels},(_,ch)=>channelGain(1,s.pan,ch,s.polarityInverted)),
    from: Math.round(s.at * rate),
    until: Math.round(s.end * rate),
  }))
  for (let frame = 0; frame < total; frame += block) {
    const n = Math.min(block, total - frame)
    // Truncate at the end of the timeline and pad shorter tracks with silence.
    const plane = new Float32Array(channels * n)
    // Mix only the source samples inside this encoder block. The preview
    // uses the same cut boundaries, source offset and playback speed.
    for (const segment of audios) {
      const begin = Math.max(0, segment.from - frame)
      const stop = Math.min(n, segment.until - frame)
      for (let j = begin; j < stop; j++) {
        const time=(frame+j)/rate
        const gain = segment.gain * audibleLevel(segment,time)*(segment.role==='soundtrack'?duckGain(duck,time):1)
        const position = segment.source * rate + (frame + j - segment.from) * segment.speed
        const pan=segment.panCurve?panAt(segment,time):undefined
        const left = Math.floor(position)
        const fraction = position - left
        for (let c = 0; c < channels; c++) {
          const source = segment.samples[c]
          const sample = (source[left] ?? 0) * (1 - fraction) + (source[left + 1] ?? 0) * fraction
          const index = c * n + j
          plane[index] += gain * (segment.eqFilter?segment.eqFilter(sample,c):sample) * (pan===undefined?segment.levels[c]:channelGain(1,pan,c,segment.polarityInverted))
        }
      }
    }
    if(busEQ)for(let ch=0;ch<channels;ch++)for(let j=0;j<n;j++)plane[ch*n+j]=busEQ(plane[ch*n+j],ch)
    // Attenuate the complete sum before clipping; never change source gain.
    // Analysis can read the same real sum before the output clamp. All
    // ordinary encoder calls retain the original clipping behavior.
    if(limit){
      for(let j=0;j<n;j++){
        let peak=0
        for(let c=0;c<channels;c++)peak=Math.max(peak,Math.abs(plane[c*n+j]*masterGain))
        const gain=masterGain*limit(peak)
        for(let c=0;c<channels;c++)plane[c*n+j]*=gain
      }
    }else{
      for (let k = 0; k < plane.length; k++) {
        const value=plane[k]*masterGain
        plane[k] = clampOutput?Math.min(1, Math.max(-1, value)):value
      }
    }
    yield { frame, n, plane }
  }
}

// True peak is opt-in; old sample limiter and ordinary output retain their
// original exact path. Delay compensation preserves frame count and alignment.
export function* mixBlocks(segments:Segment[],channels:number,total:number,block:number,masterGain=1,clampOutput=true,musicDuckDb=0,masterLimiter=false,masterEq?:readonly EqBand[],masterLimiterMode?:'true-peak'){
  if(!masterLimiter||masterLimiterMode!=='true-peak'){
    yield* mixBlocksRaw(segments,channels,total,block,masterGain,clampOutput,musicDuckDb,masterLimiter,masterEq)
    return
  }
  const guard=createTruePeakGuard(mixRate,channels)
  const input=new Float64Array(channels),output=new Float64Array(channels)
  let consumed=0,frame=0,cursor=0,n=Math.min(block,total),plane=new Float32Array(channels*n)
  function* feed(source:Float32Array|undefined,count:number){
    for(let i=0;i<count;i++){
      for(let ch=0;ch<channels;ch++)input[ch]=source?.[ch*count+i]??0
      guard(input,output)
      if(consumed++<truePeakDelay||frame>=total)continue
      for(let ch=0;ch<channels;ch++)plane[ch*n+cursor]=output[ch]
      if(++cursor===n){
        yield {frame,n,plane}
        frame+=n;cursor=0;n=Math.min(block,total-frame)
        plane=new Float32Array(channels*n)
      }
    }
  }
  // Full sum and master EQ/gain, before any limiting or sample clipping.
  for(const source of mixBlocksRaw(segments,channels,total,block,masterGain,false,musicDuckDb,false,masterEq))yield* feed(source.plane,source.n)
  yield* feed(undefined,truePeakDelay)
}

// Bounded, interleaved signed PCM for the native encoder. Keep one half
// second in flight and never send source filenames or original recordings.
export function* pcmBlocks(segments: Segment[], channels: number, seconds: number, masterGain = 1,musicDuckDb=0,masterLimiter=false,masterEq?:readonly EqBand[],masterLimiterMode?:'true-peak') {
  const total = Math.round(seconds * mixRate)
  for (const { plane, n } of mixBlocks(segments, channels, total, mixRate / 2, masterGain,true,musicDuckDb,masterLimiter,masterEq,masterLimiterMode)) {
    const bytes = new ArrayBuffer(2 * channels * n)
    const view = new DataView(bytes)
    for (let i = 0; i < n; i++) {
      for (let ch = 0; ch < channels; ch++) {
        view.setInt16(2 * (i * channels + ch), Math.round(32767 * plane[ch * n + i]), true)
      }
    }
    yield new Blob([bytes])
  }
}
