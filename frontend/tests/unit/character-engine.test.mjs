import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World,camera,materials} from '../../src/features/video/stage3d/geometry.ts'
import {head} from '../../src/features/video/native/face.ts'
import {dress} from '../../src/features/video/native/clothes.ts'
import {restyle,profileOf,beardOf,validCharacter} from '../../src/features/video/characters/parts.ts'
import {wear,starters,characterAt} from '../../src/features/video/characters/wardrobe.ts'
import {performanceAt} from '../../src/features/video/native/pose.ts'
import {bodyActions,validStage} from '../../src/features/video/stage3d/validateStage.ts'
import {voiceCurve} from '../../src/features/video/stage3d/voiceCurve.ts'
import {trackSegment} from '../../src/features/video/audioMix.ts'

function matchRecording(){
  // Seven one-second sections. Hold the pitch steady away from each cut
  // and invert stereo so analysis on a naive mono sum would be silent.
  const tones=[0,130,7300,215,650,432,440]
  const seconds=tones.length,rate=48000
  const left=Float32Array.from({length:rate*seconds},(_,i)=>{
    const second=Math.floor(i/rate)
    return Math.sin(2*Math.PI*tones[second]*i/rate)*([1,6].includes(second)?.21:.84)
  })
  const right=left.map(v=>-v)
  const buffer={sampleRate:rate,duration:seconds,length:left.length,numberOfChannels:2,getChannelData:n=>n?right:left}
  const track={buffer,gain:1,muted:false,start:0,trimStart:0,trimEnd:0,fadeIn:0,fadeOut:0,approved:true}
  return voiceCurve(trackSegment(track,seconds),0,seconds)
}
const cues=matchRecording()
test('one user-built character performs the same actions, expressions and speech in both finishes',()=>{
  for(const [i,starter] of starters.entries()){
    const person=restyle({...starter,look:{...starter.look,name:'Actor '+i}},'ink')
    assert.equal(person.look.edition,undefined)
    assert.ok(validCharacter(person))
    const other=restyle(person,'portrait')
    for(const pip of bodyActions){
      const ink={...wear({setting:'illustrated',...cues},'pip',person),pip,backdrop:'loft',move:'pull'}
      const film=wear({...ink,setting:'studio'},'pip',other)
      const copy=JSON.parse(JSON.stringify(film))
      assert.ok(validStage(copy)&&validStage(ink))
      assert.deepEqual(characterAt(copy,'pip'),other)
      for(const t of [0,1.93,5.8,6.7,1.45]){
        assert.deepEqual(performanceAt(copy,t,7),performanceAt(ink,t,7))
      }
    }
  }
})
test('the head is independent of shoulder width and keeps its options after restyling',()=>{
  const source=restyle(starters[0],'ink')
  const swapped=restyle({...source,model:'leo'},'portrait')
  assert.equal(profileOf(swapped),profileOf(source))
  assert.equal(beardOf(swapped),beardOf(source))
  for(const extra of [{profile:'unknown'},{facialHair:'unknown'},{accessory:'unknown'},{edition:'eli'}]){
    assert.equal(validCharacter({...swapped,look:{...swapped.look,...extra}}),false)
  }
  const classic=starters[1]
  assert.equal(validCharacter({...classic,look:{...classic.look,profile:'soft'}}),false)
})
test('silent, closed, sibilant, round, spread, open and relaxed cues produce distinct mouth movement',()=>{
  const stage=wear({setting:'studio',...cues},'pip',restyle(starters[1],'portrait'))
  assert.ok(validStage(stage))
  assert.equal(cues.speechArticulation.length,cues.speechCurve.length)
  const sample=second=>performanceAt(stage,second+.5,7).expression
  for(let i=0;i<7;i++)assert.equal(cues.speechArticulation[30*i+15],String(i))
  assert.equal(sample(0).jaw,0)
  assert.equal(sample(1).seal,1)
  assert.ok(sample(2).teeth>sample(5).teeth)
  assert.ok(sample(3).round>sample(4).round)
  assert.ok(sample(4).wide>sample(3).wide)
  assert.ok(sample(5).jaw>sample(2).jaw)
  assert.equal(performanceAt({...stage,speaker:'none'},3.5,7).expression.jaw,0)
  assert.equal(validStage({...stage,speechArticulation:'0'}),false)
  assert.equal(validStage({...stage,speechArticulation:'8'.repeat(cues.speechCurve.length)}),false)
})

test('new faces and outfits reuse fixed geometry while skin, lips and sleeves stay animated',()=>{
  const lens=camera([0,1,5],[0,1,0],2)
  function draw(c,t){
    const world=new World(lens,16/9,1080)
    const stage={...wear({setting:'studio',...cues},'pip',c),pip:'wave'}
    const {pose,expression}=performanceAt(stage,t,7)
    dress(world,pose,c,0x884433)
    head(world,pose.head,c,expression,0x884433)
    return [...world.draws()].filter(([mesh])=>typeof mesh!=='string')
  }
  for(const [i,base] of starters.slice(0,2).entries()){
    const c=restyle(base,i?'ink':'portrait')
    Object.assign(c.look,{profile:i?'soft':'defined',accessory:i?'glasses':'none',facialHair:i?'smooth':'stubble'})
    const first=draw(c,1.5)
    const cached=new Map(first.filter(([mesh])=>mesh.fixed).map(([mesh])=>[mesh,mesh.vertices.slice()]))
    const second=draw(restyle(c,i?'portrait':'ink'),3.5)
    let reused=0,total=0,face=false
    for(const [mesh,batch] of second){
      assert.ok(mesh.vertices.every(Number.isFinite)&&batch.every(Number.isFinite))
      total+=mesh.vertices.byteLength
      if(mesh.fixed){
        assert.deepEqual(mesh.vertices,cached.get(mesh))
        reused+=mesh.vertices.byteLength
      }
      const material=materials[Math.floor((batch[15]-4)*.5)]
      if(material===(i?'framedFace':'beard'))face=true
      if(['framedFace','beard','sleeve'].includes(material))assert.ok(!mesh.fixed)
    }
    assert.ok(face)
    assert.ok(reused>total*.5,'Most of the mesh data should survive a pose or style change')
  }
})
