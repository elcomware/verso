import {eqResponse} from '../../src/features/video/parametricEq.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { excerptAudio, cutAudio, joinAudio, moveAudio, spanOf, splitAudio, trimAudio, processRecording } from '../../src/features/video/audioCuts.ts'
import { mixRate, readMix,trackSegment,mixBlocks,pcmBlocks,channelGain } from '../../src/features/video/audioMix.ts'

function source(controls = {}, channels = [new Float32Array(mixRate)]) {
  const length = channels[0].length
  const duration = length / mixRate
  return {
    file: new File(['original'], 'take.wav', { type: 'audio/wav' }),
    buffer: {
      length, duration, sampleRate: mixRate, numberOfChannels: channels.length,
      getChannelData: (ch) => channels[ch],
    },
    ...readMix({ gain: 1, muted: false, approved: true, ...controls }, duration),
  }
}
const unpack = ({file, buffer, mix}) => ({file, buffer, ...mix})
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' ≠ ' + b)
const read = async file => new DataView(await file.arrayBuffer())
const pcm = (view, n) => view.getInt16(44 + 2 * n, true)
const raw = (...values) => Float32Array.from(values, v => v / 32768)

test('Polarity is a strict optional mix control, same real PCM cancellation and retained original bytes',async()=>{
  const a=source({},[raw(100,200,-300,400)])
  const b={...a,...readMix({...a,polarityInverted:true},a.buffer.duration)}
  assert.equal(readMix(a,a.buffer.duration).polarityInverted,undefined)
  assert.equal(readMix({...b,polarityInverted:false},a.buffer.duration).polarityInverted,undefined)
  for(const invalid of [null,'true',1,{}])assert.throws(()=>readMix({...a,polarityInverted:invalid},a.buffer.duration))
  assert.equal(channelGain(.7,-.5,1,true),-.35)
  const cuts=[trackSegment(a,a.buffer.duration),trackSegment(b,b.buffer.duration)]
  assert.equal(cuts[1].gain,1)
  assert.equal(cuts[1].polarityInverted,true)
  assert.deepEqual([...mixBlocks(cuts,2,4,3)].flatMap(x=>[...x.plane]),Array(8).fill(0))
  const [pcm]=[...pcmBlocks(cuts,2,a.buffer.duration)];assert.ok(new Uint8Array(await pcm.arrayBuffer()).every(v=>v===0))
  const [left,right]=splitAudio(b,2/mixRate).map(unpack)
  assert.equal(left.file,b.file);assert.equal(right.polarityInverted,true)
  assert.deepEqual(unpack(joinAudio(left,right)),b)
  const normal={...right,polarityInverted:false}
  const joined=joinAudio(left,normal);assert.equal(joined.mix.polarityInverted,undefined)
  const data=await read(joined.file);assert.deepEqual([0,1,2,3].map(i=>pcmRead(data,i)),[-100,-200,-300,400])
  const excerpt=await read(excerptAudio(b,0,2/mixRate));assert.deepEqual([0,1].map(i=>pcmRead(excerpt,i)),[-100,-200])
  assert.equal(await b.file.text(),'original')
  function pcmRead(view,n){return view.getInt16(44+2*n,true)}
})
test('splitting and rejoining a delayed, trimmed track keeps the original source and its settings', () => {
  const a = source({start: 1, trimStart: .1, trimEnd: .2, fadeIn: .05, fadeOut: .04, gain: .7, muted: true, approved: false})
  const [left, right] = splitAudio(a, 1.3).map(unpack)
  assert.equal(left.file, a.file)
  assert.equal(right.file, a.file)
  assert.equal(right.buffer, a.buffer)
  close(spanOf(left), .3)
  close(spanOf(right), .4)
  close(left.trimEnd, .6)
  close(right.trimStart, .4)
  close(right.start, 1.3)
  assert.equal(left.fadeOut, 0)
  assert.equal(right.fadeIn, 0)
  assert.deepEqual(unpack(joinAudio(left, right)), a)
})

test('trim edges can reveal earlier cuts, while moving the track preserves both trims', () => {
  const a = source({start: 2, gain: .5, muted: true, approved: false})
  const b = unpack(trimAudio(a, 2.1, 2.8))
  close(b.trimStart, .1)
  close(b.trimEnd, .2)
  close(b.start, 2.1)
  assert.deepEqual(unpack(trimAudio(b, 2, 3)), a)
  assert.deepEqual(unpack(moveAudio(b, 5)), {...b, start: 5})
  assert.throws(() => trimAudio(b, 1.9, 3))
  assert.throws(() => trimAudio(b, 2, 3.1))
  assert.throws(() => moveAudio(b, -1))
})

test('removing the middle closes the gap exactly once, including an existing start and trims', async () => {
  const a = source({start: .625, trimStart: 1/mixRate, trimEnd: 1/mixRate,
    gain: .7, approved: false, muted: true, fadeIn: 1/mixRate},
    [raw(99, 10, 20, 30, 40, 50, 60, 99)])
  const edit = cutAudio(a, a.start + 2/mixRate, a.start + 4/mixRate)
  assert.deepEqual(edit.mix, {...readMix(a, a.buffer.duration), trimStart: 0, trimEnd: 0})
  const data = await read(edit.file)
  assert.equal(data.getUint32(24, true), mixRate)
  assert.equal(data.getUint32(40, true), 8)
  assert.deepEqual([0, 1, 2, 3].map(n => pcm(data, n)), [10, 20, 50, 60])
})

test('joining stereo and mono keeps order, relative levels, inner fades and intersected approvals', async () => {
  const a = source({start: 2, trimStart: 1/mixRate, fadeOut: 2/mixRate, fadeIn: 1/mixRate, gain: .5},
    [raw(4, 8, 12, 16)])
  const b = source({start: 1, fadeIn: 1/mixRate, fadeOut: 1/mixRate, approved: false},
    [raw(20, 24, 28), raw(32, 36, 40)])
  const { file, mix } = joinAudio(a, b)
  assert.equal(mix.start, 2)
  assert.equal(mix.gain, 1)
  assert.equal(mix.approved, false)
  close(mix.fadeIn, a.fadeIn)
  close(mix.fadeOut, b.fadeOut)
  const data = await read(file)
  assert.equal(data.getUint16(22, true), 2)
  assert.deepEqual(Array.from({length: 12}, (_, i) => pcm(data, i)), [4,4, 6,6, 4,4, 0,0, 24,36, 28,40])
})

test('a split during a fade renders both halves at their original envelope levels', async () => {
  const a = source({fadeIn: 4/mixRate}, [raw(20, 20, 20, 20, 20)])
  const [left, right] = splitAudio(a, 2/mixRate)
  assert.equal(left.mix.fadeIn, 0)
  assert.equal(right.mix.fadeIn, 0)
  const first = await read(left.file), second = await read(right.file)
  assert.deepEqual([pcm(first, 0), pcm(first, 1), pcm(second, 0), pcm(second, 1), pcm(second, 2)], [0,5,10,15,20])
})

test('edge cuts keep original bytes and reject invalid, empty or oversized edits', () => {
  const a = source({start: 3})
  assert.equal(cutAudio(a, 3, 3.3).file, a.file)
  assert.equal(cutAudio(a, 3.1, 4).file, a.file)
  for (const point of [NaN, 2, 3, 4, 5]) assert.throws(() => splitAudio(a, point))
  for (const [left, right] of [[3,4], [3,3], [2,3.4], [3.6,3.2], [3.2,5]]) assert.throws(() => cutAudio(a, left, right))
  assert.throws(() => joinAudio(a, source({muted:true})))
  const large = source()
  large.buffer.duration = 1200
  large.buffer.numberOfChannels = 2
  assert.throws(() => joinAudio(a, large), /20 minutes/)
})

test('the twentieth minute remains editable, and the 20-minute stereo PCM size fits', async () => {
  const { maxAudioBytes, maxAudioSeconds } = await import('../../src/features/video/audioMix.ts')
  assert.equal(maxAudioSeconds, 1200)
  assert.ok(maxAudioBytes >= 44 + 1200 * mixRate * 4)
  const a = source({start: 1199})
  const [first, second] = splitAudio(a, 1199.25)
  close(second.mix.start, 1199.25)
  assert.equal(moveAudio(unpack(first), 901).mix.start, 901)
  assert.throws(() => moveAudio(a, 1201))
  const controls = readMix({gain: .7, muted: false, trimStart: 899, trimEnd: 300, start: 903}, 1200)
  assert.equal(controls.trimStart, 899)
  assert.throws(() => readMix({...controls, trimStart: 900}, 1200))
})

test('Writing voice excerpt renders just the selected interval without changing its source', async () => {
  const samples=new Float32Array(mixRate)
  samples.fill(.5,mixRate/4,mixRate/2)
  const track=source({},[samples])
  const audio=excerptAudio(track,.25,.5)
  const bytes=await read(audio)
  assert.equal(bytes.byteLength,44+mixRate/4*2)
  assert.equal(bytes.getUint32(24,true),mixRate)
  assert.ok(bytes.getInt16(44,true)>16000)
  assert.ok(bytes.getInt16(bytes.byteLength-2,true)>16000)
  assert.equal(await track.file.text(),'original')
  for(const [a,b] of [[0,0],[.5,.1],[-1,.5],[0,2],[0,NaN]])assert.throws(()=>excerptAudio(track,a,b))
})


test('RMS processing derives a complete source, preserves controls and original bytes, and obeys peak ceiling',async()=>{
  const signal=Float32Array.from({length:mixRate},(_,i)=>i%2?.05:-.05)
  const quiet=source({start:.5,trimStart:.1,trimEnd:.2,gain:.7,muted:true,approved:false,pan:.3,fadeIn:.1,fadeOut:.1},[signal])
  const result=await processRecording(quiet,'normalize-rms')
  assert.ok(result);assert.match(result.file.name,/Normalized RMS/)
  assert.deepEqual(result.mix,readMix(quiet,quiet.buffer.duration))
  assert.equal(result.file.size,44+mixRate*2)
  const view=await read(result.file)
  assert.ok(Math.abs(pcm(view,0)/32768+.1)<1/32768)
  assert.ok(Math.abs(pcm(view,1)/32768-.1)<1/32768)
  assert.equal(await quiet.file.text(),'original')
  assert.ok(Math.abs(signal[0]+.05)<1e-8)
  const crest=source({},[Float32Array.from({length:100},(_,i)=>i===0?.8:0)])
  const limited=await processRecording(crest,'normalize-rms')
  assert.ok(Math.abs(pcm(await read(limited.file),0)/32768-10**(-1/20))<1/32768)
  assert.equal(await processRecording(source(),'normalize-rms'),undefined)
  assert.equal(await processRecording(quiet,'normalize-rms',false,()=>false),undefined)
})

test('80 Hz low cut removes real rumble without resetting stereo state at the block boundary', async()=>{
  const signal=hz=>Float32Array.from({length:mixRate*2},(_,i)=>.2*Math.sin(2*Math.PI*hz*i/mixRate))
  const low=signal(10),high=signal(1000)
  const original=source({trimStart:.1,trimEnd:.2,start:.1,approved:false},[low,high])
  const result=await processRecording(original,'high-pass-80')
  assert.ok(result)
  assert.deepEqual(result.mix,readMix(original,original.buffer.duration))
  assert.equal(result.file.size,44+mixRate*2*2*2)
  const view=await read(result.file)
  const ratio=(channel,samples)=>{
    let raw=0,out=0
    for(let n=mixRate/5;n<samples.length;n++){
      raw+=samples[n]**2;out+=(pcm(view,2*n+channel)/32768)**2
    }
    return Math.sqrt(out/raw)
  }
  assert.ok(ratio(0,low)<.03)
  assert.ok(ratio(1,high)>.98&&ratio(1,high)<1.02)
  // Periodic high tone on either side of the 1 second processing block has
  // identical output once initial transient has decayed.
  assert.ok(Math.abs(pcm(view,2*(mixRate+4)+1)-pcm(view,2*(mixRate/2+4)+1))<=1)
  const dc=source({},[new Float32Array(mixRate).fill(.2)])
  const dcResult=await processRecording(dc,'high-pass-80')
  const dcView=await read(dcResult.file)
  assert.ok(Array.from({length:mixRate},(_,n)=>pcm(dcView,n)).every(n=>Math.abs(n)<=1))
})

test('3 kHz derived bell EQ cuts presence by 3 dB while retaining original bytes, stereo controls and duration', async()=>{
  const tone=(hz,amplitude=.2)=>Float32Array.from({length:mixRate*2},(_,i)=>amplitude*Math.sin(2*Math.PI*hz*i/mixRate))
  const centre=tone(3000),low=tone(300)
  const original=source({start:.25,trimStart:.13,trimEnd:.19,gain:.61,muted:true,approved:false,pan:-.4,fadeIn:.12,fadeOut:.13,polarityInverted:true},[centre,low])
  const result=await processRecording(original,'eq-presence-cut')
  assert.ok(result);assert.match(result.file.name,/EQ 3 kHz/)
  assert.deepEqual(result.mix,readMix(original,original.buffer.duration))
  assert.equal(result.file.size,44+mixRate*2*2*2)
  assert.equal(await original.file.text(),'original')
  const view=await read(result.file)
  assert.equal(view.getUint16(22,true),2);assert.equal(view.getUint32(24,true),mixRate)
  function response(ch,input){
    let raw=0,rendered=0
    for(let n=mixRate/5;n<input.length;n++){
      raw+=input[n]**2;rendered+=(pcm(view,2*n+ch)/32768)**2
    }
    return 20*Math.log10(Math.sqrt(rendered/raw))
  }
  assert.ok(Math.abs(response(0,centre)+3)<.025,'True centre-frequency response '+response(0,centre))
  assert.ok(Math.abs(response(1,low))<.08,'Low frequencies left substantially unchanged '+response(1,low))
  // Same periodic phase at either side of a processing-block boundary.
  for(let ch=0;ch<2;ch++)assert.ok(Math.abs(pcm(view,2*(mixRate+4)+ch)-pcm(view,2*(mixRate/2+4)+ch))<=1)
  const constant=source({},[new Float32Array(mixRate).fill(.2)])
  const dc=await read((await processRecording(constant,'eq-presence-cut')).file)
  assert.ok(Array.from({length:mixRate},(_,n)=>pcm(dc,n)).every(v=>Math.abs(v-.2*32768)<=1),'Unity DC steady state, no artificial opening transient')
  assert.equal(await processRecording(original,'eq-presence-cut',false,()=>false),undefined)
})

test('3 kHz EQ impulse response persists across chunk boundaries, isolates channels and caps derived peaks', async()=>{
  const impulse=new Float32Array(2*mixRate+200)
  // First impulse crosses one-second boundary; second starts at a normal
  // block interior. Their finite impulse responses must agree exactly.
  const a=mixRate-2,b=mixRate+2000
  impulse[a]=.8;impulse[b]=.8
  const silent=new Float32Array(impulse.length)
  const result=await processRecording(source({},[impulse,silent]),'eq-presence-cut')
  const view=await read(result.file)
  assert.ok(pcm(view,2*a)>0&&pcm(view,2*a+2)!==0)
  for(let n=0;n<200;n++)assert.ok(Math.abs(pcm(view,2*(a+n))-pcm(view,2*(b+n)))<=1,'No filter reset at chunk edge')
  for(let n=0;n<silent.length;n++)assert.equal(pcm(view,2*n+1),0,'No channel state bleed')
  const full=source({},[Float32Array.from({length:500},(_,i)=>i<80?-1:1)])
  const safe=await read((await processRecording(full,'eq-presence-cut')).file)
  assert.ok(Array.from({length:500},(_,n)=>Math.abs(pcm(safe,n))).every(v=>v<=Math.ceil(.999*32768)),'Actual peak-safe derived file')
})

test('Linked recording compression preserves quiet material, applies 3:1 dynamics with continuous attack and release, and retains source settings',async()=>{
  // A square diagnostic signal with an exact per-frame detector input;
  // this is not a musical phrase or a recording taken from outside the app.
  const n=mixRate*3
  const left=Float32Array.from({length:n},(_,i)=>(i%96<48?1:-1)*(i>=mixRate/2&&i<mixRate*1.5?.5:.0625))
  const right=Float32Array.from(left,v=>v/4)
  const original=source({start:.1,trimStart:.1,trimEnd:.2,gain:.61,muted:true,approved:false,pan:-.4,fadeIn:.1,fadeOut:.2,polarityInverted:true},[left,right])
  const result=await processRecording(original,'compress-recording')
  assert.ok(result)
  assert.match(result.file.name,/Compression 3:1|Compression 3-1/)
  assert.deepEqual(result.mix,readMix(original,original.buffer.duration))
  assert.equal(result.file.size,44+n*4)
  assert.equal(await original.file.text(),'original')
  const view=await read(result.file)
  const g=i=>pcm(view,2*i)/32768/left[i]
  const threshold=10**(-18/20),target=(.5/threshold)**(-2/3)
  const tolerance=.0006
  const at=(i,expected)=>assert.ok(Math.abs(g(i)-expected)<tolerance,'Actual gain at '+i+' = '+g(i)+' vs '+expected)
  at(0,1);at(mixRate/2-1,1)
  at(mixRate/2,target+(1-target)*Math.exp(-1/(mixRate*.01)))
  at(mixRate/2+479,target+(1-target)*Math.exp(-1))
  at(mixRate*1.25,target)
  at(mixRate-1,target);at(mixRate,target) // No block reset
  at(mixRate*1.5+7199,1+(target-1)*Math.exp(-1))
  at(mixRate*2.5,1+(target-1)*Math.exp(-(mixRate+1)/(mixRate*.15)))
  for(let i=0;i<n;i+=121)assert.ok(Math.abs(pcm(view,2*i)-4*pcm(view,2*i+1))<=3,'Same linked gain in both channels')
  assert.equal(await processRecording(source({},[new Float32Array(mixRate).fill(.05)]),'compress-recording'),undefined)
  assert.equal(await processRecording(original,'compress-recording',false,()=>false),undefined)
  let checks=0
  assert.equal(await processRecording(original,'compress-recording',false,()=>++checks<3),undefined)
  const over=source({},[new Float32Array(mixRate).fill(1.3)])
  const safe=await read((await processRecording(over,'compress-recording')).file)
  const safePeak=Array.from({length:mixRate},(_,i)=>Math.abs(pcm(safe,i))).reduce((a,b)=>Math.max(a,b),0)
  assert.ok(safePeak<=Math.ceil(.999*32768))
})

test('Quiet-noise expansion attenuates low-level frames with bounded linked gain, preserving intentional signal and saved source controls',async()=>{
  // Original numerical diagnostic: quiet square oscillation, audible middle,
  // then quiet release. Channel ratio reveals any false independent gating.
  const n=mixRate*3,threshold=10**(-36/20),low=.005,steady=low/threshold
  const left=Float32Array.from({length:n},(_,i)=>(i%48<24?1:-1)*(i>=mixRate/2&&i<mixRate*1.5?.3:low))
  const right=Float32Array.from(left,v=>v/2)
  const a=source({start:.15,trimStart:.1,trimEnd:.2,gain:.72,muted:true,approved:false,pan:.27,fadeIn:.1,fadeOut:.15,polarityInverted:true},[left,right])
  const result=await processRecording(a,'expand-quiet')
  assert.ok(result)
  assert.match(result.file.name,/Quiet noise expansion/)
  assert.equal(result.file.size,44+n*4)
  assert.deepEqual(result.mix,readMix(a,a.buffer.duration))
  assert.equal(await a.file.text(),'original')
  const bytes=await read(result.file)
  const g=i=>pcm(bytes,2*i)/32768/left[i]
  assert.ok(Math.abs(g(mixRate/4)-steady)<.01,'True steady quiet attenuation according to 2:1 ratio')
  assert.ok(g(mixRate/2)<.5,'Opening gain transitions instead of jumping, no hard gate')
  assert.ok(g(mixRate/2+mixRate*.06)>.99,'Fast opening preserves clearly audible signal')
  assert.ok(Math.abs(g(mixRate-1)-g(mixRate))<.001,'No dynamics reset at processing chunk boundary')
  assert.ok(g(mixRate*1.5+mixRate*.01)>.9,'Detector and closing envelope avoid abruptly chopping the tail')
  assert.ok(Math.abs(g(mixRate*2.8)-steady)<.01,'Quiet attenuation resumes after release')
  for(let i=0;i<n;i+=121)assert.ok(Math.abs(pcm(bytes,2*i)-2*pcm(bytes,2*i+1))<=2,'Stereo channels use identical gain')
  const nearSilent=source({},[new Float32Array(mixRate).fill(.001)])
  const floor=await read((await processRecording(nearSilent,'expand-quiet')).file)
  assert.ok(Math.abs(pcm(floor,mixRate-1)/32768-.001*10**(-18/20))<1/32768,'Gain reduction bounded to 18 dB, never mutes')
  assert.equal(await processRecording(source({},[new Float32Array(mixRate).fill(.4)]),'expand-quiet'),undefined,'No source rewrite when no quiet material')
  assert.equal(await processRecording(source(),'expand-quiet'),undefined,'No source rewrite for silent recordings')
  assert.equal(await processRecording(a,'expand-quiet',false,()=>false),undefined)
  let checks=0
  assert.equal(await processRecording(a,'expand-quiet',false,()=>++checks<3),undefined)
  // Both actual browser/native PCM paths consume the derived source. Rebuild
  // the decoded PCM channels and prove the same mix sample law.
  const derived=source({},[Float32Array.from({length:n},(_,i)=>pcm(bytes,2*i)/32768),Float32Array.from({length:n},(_,i)=>pcm(bytes,2*i+1)/32768)])
  const seg=trackSegment(derived,derived.buffer.duration)
  const first=[...mixBlocks([seg],2,1000,1000)][0]
  const p=[...pcmBlocks([seg],2,1000/mixRate)][0]
  const interleaved=new DataView(await p.arrayBuffer())
  for(let i=0;i<1000;i+=37){
    assert.ok(Math.abs(interleaved.getInt16(4*i,true)/32767-first.plane[i])<1/32767)
    assert.ok(Math.abs(interleaved.getInt16(4*i+2,true)/32767-first.plane[1000+i])<1/32767)
  }
})

test('A marked noise-only interval derives a linked spectral reduction while preserving speech-band signal and exact source timing',async()=>{
 const samples=Float32Array.from({length:3*mixRate},(_,i)=>{
  const t=i/mixRate
  return .035*Math.sin(2*Math.PI*3000*t)+(t>=.6?.25*Math.sin(2*Math.PI*1000*t):0)
 })
 const quiet=source({start:.4,trimStart:.1,trimEnd:.2,gain:.7},[samples,samples.map(v=>-v)])
 const result=await processRecording(quiet,'reduce-profile-noise',false,()=>true,[.4,.8])
 assert.ok(result)
 assert.deepEqual(result.mix,readMix(quiet,quiet.buffer.duration))
 assert.equal(result.file.size,44+3*mixRate*4)
 const view=await read(result.file)
 const tone=(hz,derived)=>{
  let re=0,im=0
  for(let i=mixRate;i<2*mixRate;i++){
   const v=derived?pcm(view,i*2)/32768:samples[i]
   re+=v*Math.cos(2*Math.PI*hz*i/mixRate)
   im+=v*Math.sin(2*Math.PI*hz*i/mixRate)
   assert.ok(Math.abs(pcm(view,i*2)+pcm(view,i*2+1))<=1,'Stereo balance/link')
  }
  return Math.hypot(re,im)*2/mixRate
 }
 assert.ok(tone(3000,true)/tone(3000,false)<.26)
 assert.ok(tone(1000,true)/tone(1000,false)>.94)
 assert.equal(await quiet.file.text(),'original')
 assert.ok(await processRecording(quiet,'reduce-profile-noise',false,()=>false,[.4,.8])===undefined)
 for(const range of [undefined,[.1,.5],[.4,.5],[.4,10]])await assert.rejects(processRecording(quiet,'reduce-profile-noise',false,()=>true,range))
})

test('Custom three-band parametric EQ shapes the real source by frequency, preserves stereo/timing and cancels safely',async()=>{
 const bands=[{hz:160,db:-9,q:2},{hz:1400,db:5,q:3},{hz:6500,db:-6,q:2}]
 const count=3*mixRate
 const samples=Float32Array.from({length:count},(_,i)=>.08*(Math.sin(2*Math.PI*160*i/mixRate)+Math.sin(2*Math.PI*1400*i/mixRate)+Math.sin(2*Math.PI*6500*i/mixRate)))
 const original=source({start:.4,trimStart:.1,trimEnd:.2,gain:.7},[samples,samples.map(v=>v/2)])
 const derived=await processRecording(original,'parametric-eq',false,()=>true,undefined,bands)
 assert.ok(derived)
 assert.equal(derived.file.size,44+count*4)
 assert.deepEqual(derived.mix,readMix(original,original.buffer.duration))
 assert.equal(await original.file.text(),'original')
 const view=await read(derived.file)
 for(const {hz,db} of bands){
   let inRe=0,inIm=0,outRe=0,outIm=0
   for(let i=mixRate;i<2*mixRate;i++){
     const angle=2*Math.PI*hz*i/mixRate,c=Math.cos(angle),s=Math.sin(angle),y=pcm(view,i*2)/32768
     inRe+=samples[i]*c;inIm+=samples[i]*s;outRe+=y*c;outIm+=y*s
     assert.ok(Math.abs(pcm(view,i*2)-2*pcm(view,i*2+1))<=2,'Stereo channels stay independent')
   }
   const ratio=20*Math.log10(Math.hypot(outRe,outIm)/Math.hypot(inRe,inIm))
   assert.ok(Math.abs(ratio-db)<.4,'Actual band at '+hz+' Hz = '+ratio+' dB')
   assert.ok(Math.abs(ratio-eqResponse(bands,hz,mixRate))<.02,'Displayed response matches measured source')
 }
 assert.equal(await processRecording(original,'parametric-eq',false,()=>false,undefined,bands),undefined)
 assert.equal(await processRecording(original,'parametric-eq',false,()=>true,undefined,bands.map(b=>({...b,db:0}))),undefined)
 for(const bad of [undefined,[...bands,bands[0]], [{hz:0,db:1,q:1}], [{hz:130,db:13,q:1}], [{hz:130,db:3,q:0}], [{hz:130,db:3,q:NaN}]])
   await assert.rejects(processRecording(original,'parametric-eq',false,()=>true,undefined,bad))
})

test('Balance automation follows nondestructive trims and is baked exactly once in a derived cut or standalone excerpt',async()=>{
 const curve=[{at:0,pan:-1},{at:4/mixRate,pan:1}]
 const a=source({panCurve:curve},[raw(100,100,100,100,100,100)])
 const [left,right]=splitAudio(a,3/mixRate).map(unpack)
 assert.deepEqual(left.panCurve,curve);assert.deepEqual(right.panCurve,curve)
 assert.deepEqual(unpack(joinAudio(left,right)),a)
 const cut=cutAudio(a,2/mixRate,4/mixRate),view=await read(cut.file)
 assert.equal(cut.mix.panCurve,undefined);assert.equal(cut.mix.pan,0)
 assert.equal(view.getUint16(22,true),2)
 assert.deepEqual(Array.from({length:8},(_,i)=>pcm(view,i)),[100,0,100,50,0,100,0,100])
 const clip=await read(excerptAudio(a,0,a.buffer.duration))
 assert.equal(clip.getUint16(22,true),2)
 assert.deepEqual(Array.from({length:12},(_,i)=>pcm(clip,i)),[100,0,100,50,100,100,50,100,0,100,0,100])
 assert.equal(await a.file.text(),'original')
})
