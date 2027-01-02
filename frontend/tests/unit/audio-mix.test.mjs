import assert from 'node:assert/strict'
import test from 'node:test'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { build } from 'vite'
import { audioAssets } from '../../tooling/audioAssets.mjs'
import {
  audioKind, level, mixBlocks, mixRate, pcmBlocks, primarySlots, readMix, slotLabel, slots, trackSegment,
} from '../../src/features/video/audioMix.ts'
import { audioIssues } from '../../src/features/video/timelineSafety.ts'

test('The Moon keeps its two original slots and every additional lane has a distinct label', () => {
  assert.deepEqual(primarySlots, ['soundtrack', 'voice'])
  assert.equal(slots.length, 12)
  for (const kind of ['soundtrack', 'voice', 'effects']) {
    assert.deepEqual(slots.filter(slot => audioKind(slot) === kind),
      [kind, kind + '-2', kind + '-3', kind + '-4'])
  }
  for (const fr of [true, false]) {
    assert.equal(new Set(slots.map(slot => slotLabel(slot, fr))).size, slots.length)
  }
  assert.equal(slotLabel('effects-2', false), 'Sound effects 2')
  assert.equal(slotLabel('voice-3', true), 'Voix off 3')
  assert.equal(slotLabel('soundtrack', false), 'Music')
})

test('Cut warnings identify the affected layer and ignore muted layers across all three kinds', () => {
  const track = { ...readMix({ gain: 1, muted: false }, 6), duration: 6 }
  const tracks = {
    voice: track,
    'voice-2': { ...track, start: 4, trimStart: 2 },
    'effects-4': { ...track, start: 5, trimEnd: 2 },
    'effects-3': { ...track, start: 3, muted: true },
    'soundtrack-2': { ...track, start: 2, gain: 0 },
  }
  assert.deepEqual(audioIssues(tracks, 6), [
    { slot: 'voice-2', loss: 2, end: 8 },
    { slot: 'effects-4', loss: 3, end: 9 },
  ])
})

test('Overlapping lanes preserve separate offsets and levels in browser and desktop mixes', async () => {
  // Eight constant samples isolate gain and offset math across block boundaries.
  const samples = new Float32Array(8).fill(1)
  const buffer = { duration: 8 / mixRate, numberOfChannels: 1, getChannelData: () => samples }
  const cut = (gain, first, last) => trackSegment({
    buffer,
    ...readMix({ gain, muted: false, start: first / mixRate, trimEnd: (8 - last + first) / mixRate }, buffer.duration),
  }, buffer.duration)
  const segments = [cut(.125, 0, 8), cut(.25, 2, 6), cut(.5, 3, 5), cut(.25, 4, 6)]
  const expected = [.125, .125, .375, .875, 1, .625, .125, .125]
  const floats = [...mixBlocks(segments, 1, 8, 3)].flatMap(block => [...block.plane])
  assert.deepEqual(floats, expected)
  const [pcm] = [...pcmBlocks(segments, 1, buffer.duration)]
  const view = new DataView(await pcm.arrayBuffer())
  assert.deepEqual(expected.map((_, i) => view.getInt16(2 * i, true)), expected.map(v => Math.round(v * 32767)))
})

test('Legacy controls remain editable and unknown sources require permission', () => {
  const legacy = { gain: 0.5, muted: false }
  const mix = readMix(legacy, 1)
  assert.equal(mix.approved, false)
  assert.equal(mix.gain, 0.5)
  for (const bad of [
    { gain: 2 },
    { approved: 'yes' },
    { muted: 1 },
    { trimStart: 0.9, trimEnd: 0.1 },
    { fadeOut: Infinity },
    { fadeIn: -1 },
  ])
    assert.throws(() => readMix({ ...legacy, ...bad }, 1))
})

test('Trim, offset and shortened fades use the same envelope on seek and export', () => {
  const track = {
    ...readMix({ gain: 1, muted: false, start: 1, trimStart: 1, trimEnd: 2, fadeIn: 1, fadeOut: 1 }, 6),
    buffer: { duration: 6 },
  }
  const cut = trackSegment(track, 8)
  assert.deepEqual([cut.source, cut.at, cut.end], [1, 1, 4])
  assert.deepEqual(
    [0, 1, 1.5, 2.5, 3.75, 4, 5].map((t) => level(cut, t)),
    [0, 0, 0.5, 1, 0.25, 0, 0],
  )
  const short = trackSegment(track, 2)
  assert.deepEqual(
    [1.25, 1.5, 1.75].map((t) => level(short, t)),
    [0.5, 1, 0.5],
  )
  assert.equal(trackSegment(track, 1), undefined)
})

test('Production build excludes unapproved public, imported and embedded recordings', async () => {
  const root = await mkdtemp(join(tmpdir(), 'studio-recording-'))
  const target = join(root, 'index.html')
  const bundle = () =>
    build({ root, configFile: false, logLevel: 'silent', plugins: [audioAssets()], build: { write: false } })
  try {
    await mkdir(join(root, 'public'))
    await writeFile(target, '<p>Ready</p>')
    await bundle()
    const wav = join(root, 'public', 'Shoreline.WAV')
    await writeFile(wav, Buffer.alloc(44))
    await assert.rejects(bundle, /Unapproved audio/)
    await rm(wav)
    await writeFile(join(root, 'upload.mp3'), Buffer.alloc(1))
    await writeFile(
      target,
      '<script type="module">import clip from "./upload.mp3?url"; console.log(clip)</script>',
    )
    await assert.rejects(bundle, /Unapproved audio/)
    await writeFile(target, '<audio src="data:audio/wav;base64,AA=="></audio>')
    await assert.rejects(bundle, /Unapproved embedded audio/)
  } finally {
    await rm(root, { force: true, recursive: true })
  }
})

test('Pan survives control round trips and uses the same balance in float and PCM output', async () => {
  const buffer = {numberOfChannels:1,duration:2/mixRate,getChannelData:()=>Float32Array.of(1,1)}
  const legacy = {gain:.5,muted:false}
  for (const pan of [-2,1.1,Infinity,'0',null]) assert.throws(()=>readMix({...legacy,pan},1))
  for(const [pan,left,right] of [[-1,.5,0],[.5,.25,.5],[1,0,.5]]){
    const mix=readMix({...legacy,pan},1)
    assert.equal(readMix(JSON.parse(JSON.stringify(mix)),1).pan,pan)
    const cut=trackSegment({buffer,...mix},1)
    assert.deepEqual([...mixBlocks([cut],2,2,2)][0].plane,Float32Array.of(left,left,right,right))
    const [block]=[...pcmBlocks([cut],2,buffer.duration)]
    const samples=new DataView(await block.arrayBuffer())
    assert.equal(samples.getInt16(0,true),Math.round(left*32767))
    assert.equal(samples.getInt16(2,true),Math.round(right*32767))
  }
})

test('Master attenuates summed audio before clipping in both float and native PCM, including zero', async()=>{
  const samples=new Float32Array(8).fill(.8)
  const buffer={duration:8/mixRate,numberOfChannels:1,getChannelData:()=>samples}
  const cut=trackSegment({buffer,...readMix({gain:1,muted:false},buffer.duration)},buffer.duration)
  const inputs=[cut,cut]
  const unity=[...mixBlocks(inputs,1,8,4)].flatMap(b=>[...b.plane])
  assert.deepEqual(unity,Array(8).fill(1))
  const floats=[...mixBlocks(inputs,1,8,4,.5)].flatMap(b=>[...b.plane])
  assert.ok(floats.every(v=>Math.abs(v-.8)<.0001))
  const [native]=[...pcmBlocks(inputs,1,buffer.duration,.5)]
  const view=new DataView(await native.arrayBuffer())
  assert.ok(Math.abs(view.getInt16(0,true)-.8*32767)<1)
  assert.ok([...mixBlocks(inputs,1,8,4,0)].every(b=>b.plane.every(v=>v===0)))
  assert.equal(cut.gain,1)
  assert.ok(samples.every(v=>Math.abs(v-.8)<.0001))
})

test('Optional master sample-peak limiter links stereo, releases after peaks and is invariant across encoder blocks',()=>{
  const samples=Float32Array.from({length:4803},(_,i)=>i===0?1:.2)
  const right=Float32Array.from(samples,v=>v*.5)
  const buffer={duration:samples.length/mixRate,numberOfChannels:2,getChannelData:ch=>ch?right:samples}
  const lane=trackSegment({...readMix({gain:1,muted:false,approved:true},buffer.duration),buffer},buffer.duration)
  const segments=[lane,lane]
  const flattened=(size,limit)=> {
    const result=[[],[]]
    for(const block of mixBlocks(segments,2,samples.length,size,1,true,0,limit))
      for(let ch=0;ch<2;ch++)result[ch].push(...block.plane.slice(ch*block.n,(ch+1)*block.n))
    return result
  }
  const unlimited=flattened(1024,false)
  const limited=flattened(1024,true)
  assert.deepEqual(limited,flattened(129,true))
  assert.equal(unlimited[0][0],1,'Legacy output clamp is unchanged')
  assert.ok(Math.abs(limited[0][0]-10**(-1/20))<1e-6)
  assert.ok(Math.abs(limited[1][0]/limited[0][0]-.5)<1e-6,'Stereo relationship is preserved')
  assert.ok(limited[0][1]<.2,'Limiter releases gradually after real peaks')
  assert.ok(limited[0].at(-1)>limited[0][1]&&limited[0].at(-1)<.401)
  assert.equal(samples[0],1,'Source data was not modified')
})

test('Source-time stereo balance automation crosses centre and survives trim, seek and PCM block boundaries',async()=>{
 const {panAt,panAutomation}=await import('../../src/features/video/audioMix.ts')
 const sample=Float32Array.from({length:12},()=>.5)
 const buffer={duration:12/mixRate,numberOfChannels:1,getChannelData:()=>sample}
 const panCurve=[{at:2/mixRate,pan:-1},{at:10/mixRate,pan:1}]
 const mix=readMix({gain:1,muted:false,pan:.3,panCurve,trimStart:2/mixRate,trimEnd:1/mixRate,start:3/mixRate},buffer.duration)
 assert.deepEqual(mix.panCurve,panCurve)
 for(const wrong of [null,[],[{at:0,pan:2}],[{at:0,pan:0,extra:1}],[{at:1,pan:0}],[{at:0,pan:1},{at:0,pan:-1}]])
   assert.throws(()=>readMix({...mix,panCurve:wrong},buffer.duration))
 const segment=trackSegment({...mix,buffer},30/mixRate)
 assert.equal(panAt(segment,3/mixRate),-1)
 assert.ok(Math.abs(panAt(segment,7/mixRate))<1e-9)
 assert.ok(Math.abs(panAt(segment,11/mixRate)-1)<1e-9)
 const schedule=[...panAutomation(segment,4/mixRate,12/mixRate)]
 assert.ok(schedule.some(p=>Math.abs(p.time-7/mixRate)<1e-12&&p.pan===0),'Preview splits balance ramp where direction crosses zero')
 const flatten=size=>{const channels=[[],[]];for(const b of mixBlocks([segment],2,12,size))for(let c=0;c<2;c++)channels[c].push(...b.plane.slice(c*b.n,(c+1)*b.n));return channels}
 const result=flatten(5)
 assert.deepEqual(result,flatten(3))
 assert.deepEqual([result[0][3],result[1][3],result[0][7],result[1][7],result[0][11],result[1][11]].map(v=>Math.round(v*1000)/1000),[.5,0,.5,.5,0,.5])
 const [pcm]=[...pcmBlocks([segment],2,12/mixRate)]
 const v=new DataView(await pcm.arrayBuffer())
 assert.deepEqual([v.getInt16(3*4,true),v.getInt16(3*4+2,true),v.getInt16(11*4,true),v.getInt16(11*4+2,true)],[16384,0,0,16384])
 assert.deepEqual(sample,Float32Array.from({length:12},()=>.5))
})
