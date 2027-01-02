import { channelGain, maxAudioBytes as limit, maxAudioSeconds, audibleLevel,panAt, mixRate, readMix, trackSegment, type Mix } from './audioMix.ts'
import type { Soundtrack } from './motionAudio'
import {makeEqualizer,validEq,trackEqFilter,type EqBand} from './parametricEq.ts'
import {subtractNoiseProfile} from './noiseProfile.ts'

export const spanOf = (s: Soundtrack) => s.buffer.duration - s.trimStart - s.trimEnd
const frames = (seconds: number) => Math.round(seconds * mixRate)
const seconds = (frames: number) => frames / mixRate
const short = (fr: boolean) => Error(fr ? 'Choisissez une plage dans la piste.' : 'Choose a range inside the track.')

function position(track: Soundtrack, time: number, fr: boolean) {
  if (!Number.isFinite(time) || track.buffer.sampleRate !== mixRate) throw short(fr)
  const offset = frames(time - track.start)
  if (offset < 0 || offset > frames(spanOf(track))) throw short(fr)
  return offset
}

type Piece = { track: Soundtrack; from: number; until: number }
const whole = (track: Soundtrack) => ({ track, from: 0, until: frames(spanOf(track)) })

function header(samples: number, channels: number) {
  const v = new DataView(new ArrayBuffer(44))
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) v.setUint8(offset + i, value.charCodeAt(i))
  }
  text(0, 'RIFF')
  v.setUint32(4, 36 + samples * channels * 2, true)
  text(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, channels, true)
  v.setUint32(24, mixRate, true)
  v.setUint32(28, mixRate * channels * 2, true)
  v.setUint16(32, channels * 2, true)
  v.setUint16(34, 16, true)
  text(36, 'data')
  v.setUint32(40, samples * channels * 2, true)
  return v.buffer
}

export type AudioSource = { file: File; mix: Mix; buffer?: AudioBuffer }

export function validNoiseRange(track:Soundtrack,range:readonly number[]){
  return range.length===2&&range.every(Number.isFinite)&&range[0]>=track.start&&range[1]<=track.start+spanOf(track)+1e-8&&range[1]-range[0]>=.25&&range[1]-range[0]<=5
}
export type RecordingTreatment = 'normalize-rms' | 'high-pass-80' | 'eq-presence-cut' | 'compress-recording' | 'expand-quiet' | 'reduce-profile-noise' | 'parametric-eq'
// These operations derive a new full-duration source, preserving every trim and
// mix control. The same decoded WAV is used in preview and either export path.
export async function processRecording(track:Soundtrack,kind:RecordingTreatment,fr=false,alive=()=>true,noiseRange?:readonly number[],eqBands?:readonly EqBand[]):Promise<AudioSource|undefined> {
  const {buffer}=track, count=buffer.length, channels=buffer.numberOfChannels
  if(buffer.sampleRate!==mixRate||!Number.isInteger(count)||count<=0||count>mixRate*maxAudioSeconds||
    ![1,2].includes(channels)||44+count*channels*2>limit)
    throw Error(fr?'Enregistrement non compatible avec le traitement.':'Recording is not compatible with audio processing.')
  const data=Array.from({length:channels},(_,ch)=>buffer.getChannelData(ch))
  if(data.some(samples=>samples.length!==count))throw short(fr)
  if(kind==='reduce-profile-noise'){
    if(!noiseRange||noiseRange.length!==2||!validNoiseRange(track,noiseRange))
      throw Error(fr?'Marquez 0,25 à 5 secondes de bruit seul dans la piste.':'Mark 0.25–5 seconds of noise only inside this track.')
    const first=frames(track.trimStart),from=first+position(track,noiseRange[0],fr),to=first+position(track,noiseRange[1],fr)
    const chunks=await subtractNoiseProfile(data,from,to,alive)
    if(!chunks||!alive())return
    const label=track.file.name.replace(/\.[a-z0-9]{1,8}$/i,'').slice(0,160)
    return {file:new File([header(count,channels),...chunks],label+' · '+(fr?'Bruit échantillonné réduit':'Sampled noise reduced')+'.wav',{type:'audio/wav'}),mix:readMix(track,buffer.duration)}
  }
  const custom=kind==='parametric-eq'
  if(custom&&!validEq(eqBands))throw Error(fr?'Réglez une à trois bandes EQ valides.':'Set one to three valid EQ bands.')
  if(custom&&eqBands!.every(b=>b.db===0))return
  const lowCut=kind==='high-pass-80',presenceCut=kind==='eq-presence-cut',filtered=lowCut||presenceCut||custom
  const compressed=kind==='compress-recording',expanded=kind==='expand-quiet',shaped=filtered||compressed||expanded
  if(!shaped&&kind!=='normalize-rms')throw Error(fr?'Traitement audio inconnu.':'Unknown audio treatment.')
  // Standard second-order biquads at the fixed 48 kHz render clock:
  // Butterworth 80 Hz high-pass, or a subtractive 3 kHz peaking filter
  // (−3 dB, Q=.9). This is a real derived-source EQ, not a live bus DSP.
  const w=2*Math.PI*(presenceCut?3000:80)/mixRate,c=Math.cos(w)
  const a=presenceCut?10**(-3/40):1
  const alpha=presenceCut?Math.sin(w)/(2*.9):Math.sin(w)/Math.SQRT2
  const a0=presenceCut?1+alpha/a:1+alpha
  const b0=presenceCut?(1+alpha*a)/a0:(1+c)/(2*a0)
  const b1=presenceCut?-2*c/a0:-(1+c)/a0
  const b2=presenceCut?(1-alpha*a)/a0:b0
  const a1=-2*c/a0,a2=presenceCut?(1-alpha/a)/a0:(1-alpha)/a0
  function biquad(){
    if(custom)return makeEqualizer(eqBands!,data,mixRate)
    // The high-pass has zero DC gain; the bell has unity DC gain.
    // Begin in each channel's own steady state and retain it across
    // processing blocks. Never reset at a trim or share channel state.
    const dc=presenceCut?1:0
    const z1=data.map(samples=>(dc-b0)*samples[0]),z2=data.map(samples=>(b2-a2*dc)*samples[0])
    return (x:number,ch:number)=>{
      const y=b0*x+z1[ch]
      z1[ch]=b1*x-a1*y+z2[ch]
      z2[ch]=b2*x-a2*y
      return y
    }
  }
  // Peak-sensing hard-knee compressor. One gain state per frame links
  // stereo channels, not two independent detectors that move the image.
  // Exponential attack/release preserve state across all processing blocks.
  // No makeup gain, no lookahead/true-peak limiter, no live bus treatment.
  const threshold=10**(-18/20),attack=Math.exp(-1/(.01*mixRate)),release=Math.exp(-1/(.15*mixRate))
  function dynamics(){
    let gain=1
    return (n:number)=>{
      let magnitude=0
      for(let ch=0;ch<channels;ch++)magnitude=Math.max(magnitude,Math.abs(data[ch][n]))
      const target=magnitude>threshold?(magnitude/threshold)**(-2/3):1
      const smoothing=target<gain?attack:release
      gain=target+(gain-target)*smoothing
      return gain
    }
  }
  // Stereo-linked downward expansion attenuates low-level passages. A fast
  // peak-envelope rise, 30 ms detector decay and smooth gain opening/closing
  // avoid a hard gate or per-channel image shifts. This does not remove
  // background noise beneath simultaneous speech, and is not spectral denoise.
  // A 2:1 slope below −36 dBFS with at most 18 dB reduction, 5 ms opening,
  // 150 ms closing, and no makeup gain. Same state is rebuilt for both passes.
  function expander(){
    const threshold=10**(-36/20),floor=10**(-18/20)
    const decay=Math.exp(-1/(.03*mixRate)),open=Math.exp(-1/(.005*mixRate)),close=Math.exp(-1/(.15*mixRate))
    let envelope=0,gain=1
    return (n:number)=>{
      let magnitude=0
      for(let ch=0;ch<channels;ch++)magnitude=Math.max(magnitude,Math.abs(data[ch][n]))
      envelope=Math.max(magnitude,envelope*decay)
      const target=Math.max(floor,Math.min(1,envelope/threshold))
      gain=n===0?target:target+(gain-target)*(target>gain?open:close)
      return gain
    }
  }
  const filter=biquad(),compress=dynamics(),expand=expander()
  let sum=0,peak=0,outputPeak=0,minGain=1
  const yieldBlock=()=>new Promise<void>(resolve=>setTimeout(resolve,0))
  for(let block=0;block<count;block+=mixRate){
    if(!alive())return
    const stop=Math.min(count,block+mixRate)
    for(let n=block;n<stop;n++){
      const gain=compressed?compress(n):expanded?expand(n):1
      minGain=Math.min(minGain,gain)
      for(let ch=0;ch<channels;ch++){
        const value=data[ch][n]
        if(!Number.isFinite(value))throw short(fr)
        peak=Math.max(peak,Math.abs(value));sum+=value*value
        if(shaped)outputPeak=Math.max(outputPeak,Math.abs(filtered?filter(value,ch):value*gain))
      }
    }
    if(block%(4*mixRate)===0)await yieldBlock()
  }
  if(!alive()||peak<1e-8||(compressed&&peak<=threshold)||(expanded&&minGain>.9999))return
  const rms=Math.sqrt(sum/(count*channels))
  // RMS, not LUFS: target −20 dBFS and peak ceiling −1 dBFS.
  const factor=shaped?(outputPeak>0?Math.min(1,.999/outputPeak):1):
    Math.min(10**(12/20),10**(-20/20)/rms,10**(-1/20)/peak)
  if(!shaped&&Math.abs(20*Math.log10(factor))<.1)return
  const output:BlobPart[]=[header(count,channels)], process=biquad(),compressAgain=dynamics(),expandAgain=expander()
  for(let block=0;block<count;block+=mixRate){
    if(!alive())return
    const stop=Math.min(count,block+mixRate),chunk=new DataView(new ArrayBuffer((stop-block)*channels*2))
    for(let n=block;n<stop;n++){
      const gain=compressed?compressAgain(n):expanded?expandAgain(n):1
      for(let ch=0;ch<channels;ch++){
        const x=data[ch][n],y=(filtered?process(x,ch):x*gain)*factor
        chunk.setInt16(((n-block)*channels+ch)*2,Math.max(-32768,Math.min(32767,Math.round(y*32768))),true)
      }
    }
    output.push(chunk.buffer)
    if(block%(4*mixRate)===0)await yieldBlock()
  }
  if(!alive())return
  const label=track.file.name.replace(/\.[a-z0-9]{1,8}$/i,'').slice(0,160)
  const effect=custom?(fr?'Égalisation paramétrique':'Parametric EQ'):lowCut?(fr?'Coupe-bas 80 Hz':'Low cut 80 Hz'):presenceCut?'EQ 3 kHz −3 dB':compressed?'Compression 3-1':expanded?(fr?'Expansion des bruits faibles':'Quiet noise expansion'):(fr?'Normalisé RMS':'Normalized RMS')
  return {file:new File(output,label+' · '+effect+'.wav',{type:'audio/wav'}),mix:readMix(track,buffer.duration)}
}

// A lane stores a single source and a pair of trims. Keep its original bytes
// whenever possible. Only a discontinuous edit or a cut through a fade needs
// a new source. Render at the same 48 kHz clock as preview and export.
function render(pieces: Piece[], name: string, start: number, fr: boolean,bakeEq=false): AudioSource {
  const eq=pieces[0].track.eq
  if(!bakeEq&&pieces.some(p=>JSON.stringify(p.track.eq??[])!==JSON.stringify(eq??[])))
    throw Error(fr?'Rendez les égalisations des pistes dans un nouvel enregistrement avant de les assembler.':'Render different track EQ effects to new recordings before joining them.')
  const pan=pieces[0].track.pan
  const different=pieces.some(p=>!!p.track.panCurve||(p.track.pan??0)!==(pan??0))
  // A moving balance follows EQ, so a derived source must render the EQ
  // before the curve instead of reapplying the live filter afterwards.
  bakeEq=bakeEq||pieces.some(p=>!!p.track.panCurve&&!!p.track.eq?.length)
  const channels = different ? 2 : Math.max(...pieces.map(p => p.track.buffer.numberOfChannels))
  const count = pieces.reduce((n, p) => n + p.until - p.from, 0)
  if (!count || count < 0) throw short(fr)
  if (count > mixRate * maxAudioSeconds || count * channels * 2 + 44 > limit)
    throw Error(fr ? 'Réduisez la durée à 20 minutes maximum.'
      : 'Trim these tracks first. The joined audio must be 20 minutes or shorter.')
  const output: BlobPart[] = [header(count, channels)]
  const gain = Math.max(...pieces.map(p => p.track.gain))
  for (const { track, from, until } of pieces) {
    const { buffer } = track
    if (buffer.sampleRate !== mixRate || from < 0 || until > frames(spanOf(track)) || from >= until)
      throw short(fr)
    const cut = trackSegment({ ...track, start: 0, muted: false }, buffer.duration)!
    const data = Array.from({ length: channels }, (_, ch) => buffer.getChannelData(ch % buffer.numberOfChannels))
    const scale = gain ? track.gain / gain : 1
    const first = frames(track.trimStart)
    const eqFilter=bakeEq?trackEqFilter(track.eq,channels,mixRate):undefined
    // Standalone excerpts bake the active track effect, warming its state
    // from the visible beginning of the source before the excerpt.
    if(eqFilter)for(let n=0;n<from;n++)for(let ch=0;ch<channels;ch++)eqFilter(data[ch][first+n]??0,ch)
    for (let block = from; block < until; block += mixRate) {
      const stop = Math.min(until, block + mixRate)
      const chunk = new DataView(new ArrayBuffer((stop - block) * channels * 2))
      for (let n = block; n < stop; n++) {
        const amplitude = scale * audibleLevel(cut, seconds(n))
        for (let ch = 0; ch < channels; ch++) {
          // A newly derived WAV bakes the original lane polarity exactly
          // once; non-rendering trims retain the optional control.
          const sample=data[ch][first+n]??0
          const value = (eqFilter?eqFilter(sample,ch):sample) * channelGain(amplitude,different?panAt(cut,seconds(n)):undefined,ch,track.polarityInverted)
          chunk.setInt16(((n - block) * channels + ch) * 2, Math.max(-32768, Math.min(32767, Math.round(value * 32768))), true)
        }
      }
      output.push(chunk.buffer)
    }
  }
  const label = pieces[0].track.file.name.replace(/\.[a-z0-9]{1,8}$/i, '').slice(0, 160)
  return {
    file: new File(output, label + ' · ' + name + '.wav', { type: 'audio/wav' }),
    mix: readMix({
      start, gain, pan:different?0:pan, eq:bakeEq?undefined:eq, muted: pieces[0].track.muted,
      approved: pieces.every(p => p.track.approved),
    }, seconds(count)),
  }
}

function trimmed(track: Soundtrack, mix: Partial<Mix>): AudioSource {
  return { file: track.file, buffer: track.buffer, mix: readMix({ ...track, ...mix }, track.buffer.duration) }
}

// The left edge is anchored to source time. Pulling it back reveals the
// previous audio instead of stretching it or shifting the other endpoint.
export function trimAudio(track: Soundtrack, from: number, to: number, fr = false): AudioSource {
  const origin = track.start - track.trimStart
  const first = frames(from - origin), last = frames(to - origin)
  if (!Number.isFinite(first) || !Number.isFinite(last) || first < 0 ||
      last > track.buffer.length || last <= first || from < 0 || from > maxAudioSeconds) throw short(fr)
  return trimmed(track, {
    start: from,
    trimStart: first === frames(track.trimStart) ? track.trimStart : seconds(first),
    trimEnd: track.buffer.length - last === frames(track.trimEnd) ? track.trimEnd : seconds(track.buffer.length - last),
  })
}

export function moveAudio(track: Soundtrack, start: number, fr = false): AudioSource {
  if (!Number.isFinite(start) || start < 0 || start > maxAudioSeconds) throw short(fr)
  return trimmed(track, { start })
}

export function splitAudio(track: Soundtrack, at: number, fr = false): [AudioSource, AudioSource] {
  const point = position(track, at, fr)
  const total = frames(spanOf(track))
  if (!point || point >= total || at > maxAudioSeconds)
    throw Error(fr ? 'Placez le curseur à l’intérieur de la piste.' : 'Place the playhead inside the audio track.')
  const left = seconds(point)
  const right = seconds(total - point)
  const end = track.start + left
  const cut = trackSegment({ ...track, start: 0 }, track.buffer.duration)!
  return [
    left < cut.fadeIn || right < cut.fadeOut
      ? render([{ track, from: 0, until: point }], fr ? 'Début' : 'First', track.start, fr)
      : trimmed(track, { trimEnd: track.buffer.duration - track.trimStart - left, fadeOut: 0 }),
    left < cut.fadeIn || right < cut.fadeOut
      ? render([{ track, from: point, until: total }], fr ? 'Fin' : 'Second', end, fr)
      : trimmed(track, { start: end, trimStart: track.trimStart + left, fadeIn: 0 }),
  ]
}

// Closing the gap keeps the track start fixed. Times are project coordinates,
// so a cut in a delayed, already-trimmed recording lands at the visible point.
export function cutAudio(track: Soundtrack, start: number, end: number, fr = false) {
  const from = position(track, start, fr)
  const until = position(track, end, fr)
  const total = frames(spanOf(track))
  if (until <= from || (!from && until === total)) throw short(fr)
  if (!from) return trimmed(track, { trimStart: track.trimStart + seconds(until) })
  if (until === total) return trimmed(track, { trimEnd: track.buffer.duration - track.trimStart - seconds(from) })
  // Apply the existing outer fades to the shorter result. They remain editable.
  const source = { ...track, fadeIn: 0, fadeOut: 0 }
  const joined = render([{ track: source, from: 0, until: from }, { track: source, from: until, until: total }],
    fr ? 'Coupe' : 'Cut', track.start, fr)
  return { ...joined, mix: { ...joined.mix, fadeIn: track.fadeIn, fadeOut: track.fadeOut } }
}

export function joinAudio(a: Soundtrack, b: Soundtrack, fr = false): AudioSource {
  if (!a.gain !== !b.gain)
    throw Error(fr ? 'Réglez les deux volumes au-dessus de zéro.' : 'Raise both volumes above zero before joining.')
  if (a.muted !== b.muted)
    throw Error(fr ? 'Activez les deux pistes ou rendez-les toutes deux muettes.'
      : 'Use two audible tracks or mute both before joining.')
  if (a.file === b.file && JSON.stringify(a.eq??[])===JSON.stringify(b.eq??[]) && JSON.stringify(a.gainCurve??[])===JSON.stringify(b.gainCurve??[]) && JSON.stringify(a.panCurve??[])===JSON.stringify(b.panCurve??[]) && !!a.polarityInverted===!!b.polarityInverted && (a.pan??0)===(b.pan??0) && a.gain === b.gain && !a.fadeOut && !b.fadeIn &&
    frames(a.buffer.duration - a.trimEnd) === frames(b.trimStart)) {
    return trimmed(a, { trimEnd: b.trimEnd, fadeOut: b.fadeOut, approved: a.approved && b.approved })
  }
  // Retain the outer fades as controls when they fit. Render internal fades
  // and relative levels into the joined WAV rather than applying them twice.
  const first = trackSegment({ ...a, start: 0 }, a.buffer.duration)!
  const second = trackSegment({ ...b, start: 0 }, b.buffer.duration)!
  const joined = render([
    whole({ ...a, fadeIn: 0, fadeOut: first.fadeOut }),
    whole({ ...b, fadeIn: second.fadeIn, fadeOut: 0 }),
  ], fr ? 'Assemblage' : 'Joined', a.start, fr)
  return { ...joined, mix: { ...joined.mix, fadeIn: first.fadeIn, fadeOut: second.fadeOut } }
}

// Unlike the timeline, an article stores a standalone playable clip, not trim metadata.
export function excerptAudio(track: Soundtrack, from: number, to: number, fr = false): File {
  const first = position(track, from, fr)
  const until = position(track, to, fr)
  if (first >= until) throw short(fr)
  return render([{ track, from: first, until }], fr ? 'Extrait' : 'Excerpt', 0, fr,true).file
}
