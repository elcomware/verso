import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createProject, importProject } from '../../src/features/projects/model.ts'
import { validStage } from '../../src/features/video/stage3d/validateStage.ts'
import { setCast,setPresenterAction,setPresenterStyle,stageLabel } from '../../src/features/video/stage3d/characterDirection.ts'
import { defaults } from '../../src/features/animation/timing.ts'
import { getSceneAccess } from '../../src/features/animation/motionAccess.ts'
import { characterAt,presenters,starters,wear,shelf,remember } from '../../src/features/video/characters/wardrobe.ts'
import { parts,presenterParts,validCharacter,validCharacters,maxCharacters } from '../../src/features/video/characters/parts.ts'

const original={setting:'illustrated',camera:'pip',pipModel:'maya',noriModel:'hidden',speaker:'pip',speechCurve:'0f01',pip:'point'}
const tom={...starters[3],look:{...starters[3].look,name:'Tom',shoes:'boots',mouth:'teeth'}}
const rename=(name)=>({...tom,look:{...tom.look,name}})

test('every modular part is portable for either slot, with unchanged action, voice and 3D access',()=>{
  assert.ok(validCharacters(starters))
  for(const person of starters)for(const [part,values] of Object.entries(parts)){
    for(const value of values){
      const c={...person,look:{...person.look,[part]:value}}
      assert.ok(validCharacter(c))
      const shot=wear(original,'pip',c)
      assert.ok(validStage(shot))
      assert.deepEqual(characterAt(shot,'pip'),c)
      assert.equal(shot.speechCurve,'0f01')
      assert.equal(shot.pip,'point')
      const withPartner=wear({...shot,setting:'studio'},'nori',tom)
      assert.equal(withPartner.camera,'pair')
      assert.ok(validStage(withPartner))
      assert.deepEqual(characterAt(withPartner,'nori'),tom)
      assert.ok(getSceneAccess({...defaults,stage:withPartner}).includes('video.stage'))
      assert.equal(stageLabel(withPartner,false),person.look.name+' & Tom')
    }
  }
})
test('a saved edit leaves earlier shots untouched, even after import and removal',()=>{
  const p=createProject()
  p.characters=remember(undefined,tom)
  const shot=wear(original,'pip',tom)
  p.pages[0].timing={...defaults,stage:shot}
  p.characters=remember(p.characters,{...tom,look:{...tom.look,shoes:'flats'}})
  assert.equal(p.characters.length,1)
  const read=importProject(JSON.stringify(p))
  assert.equal(read.characters[0].look.shoes,'flats')
  read.characters=[]
  assert.equal(characterAt(read.pages[0].timing.stage,'pip').look.shoes,'boots')
  assert.equal(setCast(shot,'pip','leo').pipLook,undefined)
  assert.equal(shot.pipLook.name,'Tom')
  assert.equal(original.pipLook,undefined)
})
test('workspace collisions, invalid combinations and 48-character boundary',()=>{
  assert.deepEqual(shelf([tom],[rename('TOM'),rename('Zoe')]).map(c=>c.look.name),['Tom','Zoe'])
  assert.ok(!validCharacters([tom,rename('tom')]))
  for(const name of ['',' Ava','Ava\nMarie','Z'.repeat(43)])assert.ok(!validCharacter(rename(name)))
  const full=Array.from({length:maxCharacters},(_,i)=>rename('Actor '+i))
  assert.ok(validCharacters(full))
  assert.equal(remember(full,tom),undefined)
  assert.equal(remember(full,full[3]).length,maxCharacters)
  assert.ok(!validStage({...original,pipLook:{...tom.look,eyes:'unknown'}}))
})
test('presenter editions survive modular changes, timeline edits and project transfer',()=>{
  assert.ok(validCharacters(presenters))
  for(const person of presenters)for(const [part,values] of Object.entries(presenterParts)){
    for(const value of values){
      const c={...person,look:{...person.look,name:'Teacher', [part]:value}}
      assert.ok(validCharacter(c))
      const scene=wear({...original,pip:'walk',camera:'nori',move:'orbit',speaker:'both',noriModel:'leo'},'nori',c)
      assert.ok(validStage(scene))
      assert.equal(scene.noriModel,'hidden')
      assert.equal(scene.castStyle,'body')
      assert.equal(scene.pip,'walk')
      assert.equal(scene.camera,'wide')
      assert.equal(scene.move,'still')
      assert.equal(scene.speaker,'pip')
      assert.equal(scene.speechCurve,'0f01')
      assert.deepEqual(characterAt(scene,'pip'),c)
      const shot=wear({...scene,pip:'turn',move:'pull',camera:'wide',speaker:'none'},'pip',person)
      assert.equal(shot.pip,'turn')
      assert.equal(shot.camera,'wide')
      assert.equal(shot.move,'pull')
      assert.equal(shot.speaker,'none')
      const classic=wear(shot,'pip',starters[1])
      assert.ok(!classic.pipLook.edition)
      assert.ok(validStage(classic))
      assert.equal(classic.pip,'idle')
      assert.ok(!Object.hasOwn(classic,'castStyle'))
    }
  }
  const p=createProject()
  p.characters=presenters
  p.pages[0].timing={...defaults,stage:wear({...original,setting:'studio'},'pip',presenters[1])}
  const copy=importProject(JSON.stringify(p))
  assert.deepEqual(copy.characters,presenters)
  assert.deepEqual(copy.pages[0].timing.stage,p.pages[0].timing.stage)
})
const depthWalks=['approach','depart','roundTrip']
test('walks in depth start on a still wide camera and stay exclusive to full bodies',()=>{
  const source={...wear(original,'pip',presenters[0]),camera:'pip',move:'dolly',
    takeStart:2,takeDuration:9,voiceStart:2,talkFrom:.4,talkUntil:8}
  for(const pip of depthWalks){
    const directed=setPresenterAction(source,pip)
    assert.deepEqual(directed,{...wear(original,'pip',presenters[0]),pip,camera:'wide',move:'still',
      voiceStart:2,talkFrom:.4,talkUntil:8})
    assert.ok(validStage(directed))
    assert.ok(!validStage({...directed,nori:pip}))
    assert.ok(!validStage({...original,pip}))
    const classic=setCast(directed,'pip','leo')
    assert.equal(classic.pip,'idle')
    assert.ok(validStage(classic))
    const artwork=setPresenterStyle(directed,'illustration')
    assert.equal(artwork.pip,'point')
    assert.ok(validStage(artwork))
  }
  assert.equal(source.camera,'pip')
  assert.equal(source.move,'dolly')
  assert.equal(source.takeStart,2)
})
test('full body direction and illustrated props are independent and portable for both people',()=>{
  for(const person of presenters){
    for(const setting of ['studio','illustrated']){
      const body=wear({...original,setting,speechShape:'0761',talkFrom:.2,talkUntil:2.5},'pip',person)
      const art=setPresenterStyle(body,'illustration')
      assert.ok(validStage(art))
      assert.equal(art.pip,'point')
      assert.equal(body.pip,'walk')
      const legacy={...art,pip:'reach',move:'dolly',camera:'pair'}
      delete legacy.castStyle
      const same=wear(legacy,'pip',person)
      assert.deepEqual(same,legacy)
      assert.ok(!Object.hasOwn(same,'castStyle'))
      for(const stage of [art,legacy,body]){
        for(const pip of ['walk','turn','wave','idle','point','reach','look','hide',...depthWalks]){
          const actions=stage===body?['walk','turn','wave','idle','point','look',...depthWalks]:['wave','idle','point','reach','look']
          const scene={...stage,pip}
          assert.equal(validStage(scene),actions.includes(pip))
          if(!actions.includes(pip))continue
          const project=createProject()
          project.pages[0].duration=4
          project.pages[0].timing={...defaults,stage:scene}
          const reload=importProject(JSON.stringify(project))
          assert.deepEqual(reload.pages[0].timing.stage,scene)
          const switched=setPresenterStyle(scene,stage===body?'illustration':'body')
          assert.ok(validStage(switched))
          for(const key of ['pipLook','speaker','speechCurve','speechShape','talkFrom','talkUntil','move']){
            assert.deepEqual(switched[key],scene[key])
          }
          if(['wave','idle','point','look'].includes(pip))assert.equal(switched.pip,pip)
        }
      }
      assert.ok(!validStage({...body,nori:'turn'}))
      for(const castStyle of ['bad',3,null,''])assert.ok(!validStage({...body,castStyle}))
      assert.equal(setPresenterStyle(original,'body'),original)
      assert.ok(!validStage({...original,castStyle:'body'}))
      assert.ok(!validStage({...original,castStyle:'illustration'}))
      assert.ok(!validStage({...original,pip:'turn'}))
    }
  }
})
test('presenter wardrobes and direction allow only supported combinations',()=>{
  const ada=presenters[0]
  const scene=wear(original,'pip',ada)
  assert.ok(!validCharacter({...ada,model:'leo'}))
  for(const delta of [{edition:'bad'},{edition:null},{earrings:'gold'},{hair:'bun'},{shoes:'flats'},{top:'dress'},{bottom:'shorts'}]){
    const look={...ada.look,...delta}
    assert.ok(!validCharacter({...ada,look}))
    assert.ok(!validStage({...scene,pipLook:look}))
  }
  for(const delta of [{noriModel:'leo'},{noriLook:ada.look},{pipModel:'leo'},{setting:'coast'},
    {speaker:'both'},{pip:'cheer'},{camera:'nori'},{move:'orbit'}])assert.ok(!validStage({...scene,...delta}))
})
