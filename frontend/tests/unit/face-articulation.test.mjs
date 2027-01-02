import test from 'node:test'
import assert from 'node:assert/strict'
import {restyle} from '../../src/features/video/characters/parts.ts'
import {starters,wear} from '../../src/features/video/characters/wardrobe.ts'
import {performanceAt} from '../../src/features/video/native/pose.ts'
import {head} from '../../src/features/video/native/face.ts'
import {World,camera,origin,materials} from '../../src/features/video/stage3d/geometry.ts'

test('a single matched closure survives neighbouring vowels, a cut and reverse seeks',()=>{
  const cues='3333331333333'
  const voice={talkFrom:1.3,talkUntil:1.7,speechArticulation:cues,
    speechCurve:'f'.repeat(cues.length),speechShape:'f'.repeat(cues.length)}
  for(const finish of ['ink','portrait']){
    const scene=wear(voice,'pip',restyle(starters[1],finish))
    const tail={...scene,takeStart:1,takeDuration:3,voiceStart:1}
    const sample=t=>performanceAt(scene,t,3).expression
    for(const t of [1.62,1.5,1.475,1.37,1.5]){
      const mouth=sample(t)
      assert.deepEqual(mouth,performanceAt(tail,t-1,2).expression)
      if(t===1.5||t===1.475){
        assert.equal(mouth.seal,1)
        assert.equal(mouth.teeth+mouth.round+mouth.wide,0)
        assert.ok(mouth.jaw>.2,'the lips meet without snapping the jaw shut')
      }else assert.ok(mouth.seal<.01&&mouth.round>.85)
    }
    let last=0
    for(let i=0;i<=72;i++){
      const {seal}=sample(1.35+i/240)
      assert.ok(Math.abs(seal-last)<.08)
      last=seal
    }
    assert.equal(performanceAt({...scene,speaker:'none'},1.5,3).expression.seal,0)
  }
})

test('both eyelid edges follow the gaze, with fixed corners and no iris visible through a blink',()=>{
  for(const [i,finish] of ['ink','portrait'].entries()){
    const actor=restyle(starters[i],finish)
    function eyes(gazeY,blink){
      const world=new World(camera([0,0,2],[0,0,0],1),1,720)
      head(world,origin,actor,{jaw:0,round:0,blink,gazeX:0,gazeY,brow:0},0xb96a46)
      // The widest iris-material patch is the white of each eye.
      return [...world.draws()].flatMap(([mesh,batch])=>{
        if(typeof mesh==='string'||materials[Math.floor((batch[15]-4)/2)]!=='iris')return []
        const xs=mesh.vertices.filter((_,j)=>j%6===0)
        if(Math.max(...xs)-Math.min(...xs)<.03)return []
        const ys=mesh.vertices.filter((_,j)=>j%6===1)
        return [{bottom:Math.min(...ys),top:Math.max(...ys),corner:ys[0]}]
      })
    }
    const up=eyes(-4,0),down=eyes(4,0)
    assert.equal(up.length,2)
    assert.equal(down.length,2)
    for(const [j,eye] of up.entries()){
      assert.ok(eye.top-down[j].top>.003)
      assert.ok(eye.bottom-down[j].bottom>.0008)
      assert.ok(Math.abs(eye.corner-down[j].corner)<.00001)
    }
    assert.equal(eyes(4,1).length,0)
  }
})

test('Native articulated mouth amplitude scales once without changing speaker timing or base performance',()=>{
  const scene=wear({talkFrom:.5,talkUntil:2.5,speechCurve:'fffff',speechShape:'fffff',speechArticulation:'22222'},'pip',restyle(starters[1],'ink'))
  const normal=performanceAt(scene,1.5,3),low=performanceAt({...scene,speechIntensity:.7},1.5,3),zero=performanceAt({...scene,speechIntensity:0},1.5,3)
  for(const field of ['jaw','round','wide','teeth','seal']){
    assert.ok(Math.abs(low.expression[field]-normal.expression[field]*.7)<1e-9,field)
    assert.equal(zero.expression[field],0)
  }
  assert.equal(normal.expression.emphasis,low.expression.emphasis)
  assert.equal(normal.expression.smile,low.expression.smile)
})
