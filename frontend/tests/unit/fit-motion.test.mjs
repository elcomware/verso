import assert from 'node:assert/strict'
import test from 'node:test'
import {timeline, sample} from '../../src/features/animation/engine.ts'
import {handTransitMs} from '../../src/features/animation/handMotion.ts'
import {defaults, frameRates, cutLayers} from '../../src/features/animation/timing.ts'
import {motionWindow, startDrawing, motionIssues, fitAnimations, extendAnimations} from '../../src/features/animation/fitMotion.ts'
import {drawingMembers, drawingRange, drawGroup, orderedGroup} from '../../src/features/animation/groupDrawing.ts'

const makePage=(motion={},extra={})=>({duration:1,id:'p',layers:[{id:'a',kind:'box',motion,...extra}]})
const project=(...pages)=>({locale:'en',pages})
const reasons=doc=>motionIssues(doc).map(issue=>issue.reason)

test('One-second presets leave a completed frame with the marker off screen at every output rate',()=>{
  for(const fps of frameRates){
    for(const kind of ['box','image','text']){
      const page={...makePage({}, {kind}),timing:{...defaults,fps}}
      const [l]=page.layers
      l.motion=startDrawing(l,page)
      const {last}=motionWindow(page,l)
      const clip=timeline(page).get(l.id)
      assert.equal(clip.kind,kind==='image'?'scribble_reveal':'draw_trace')
      assert.ok(clip.end+handTransitMs<=last)
      assert.equal(sample(clip,l.motion,last).fill,1)
      assert.deepEqual(reasons(project(page)),[])
      assert.ok(startDrawing(l,page,false).drawDuration>l.motion.drawDuration)
    }
  }
})

test('Fit respects overlay, visibility, fill and erase phases without changing the original',()=>{
  const page={...makePage({presenterEnabled:true,drawDuration:1200,fillMode:'hand_scribble',
    fillDelay:100,fillDuration:200,pauseAfter:200,exitEffect:'hand_erase',exitDuration:700},
    {window:{start:.25,end:.8}}),duration:2,timing:{...defaults,overlay:{start:.8,end:2}}}
  const doc=project(page)
  assert.deepEqual(reasons(doc),['early'])
  const fitted=fitAnimations(doc)
  assert.deepEqual(reasons(fitted),[])
  const clip=timeline(fitted.pages[0]).get('a')
  assert.equal(clip.start,800)
  assert.ok(clip.filled>clip.end&&clip.stop+handTransitMs<=1566)
  assert.equal(page.layers[0].motion.drawDuration,1200)
})

test('A locked layer, impossible window or missing cue is not rewritten',()=>{
  for(const page of [makePage({}, {locked:true}),makePage({}, {window:{start:.2,end:.21}}),
    makePage({voiceoverAnchorId:1})]){
    const doc=project(page)
    assert.equal(reasons(doc).length,1)
    assert.equal(fitAnimations(doc),doc)
  }
  assert.deepEqual(reasons(project(makePage({voiceoverAnchorId:1}))),['cue'])
  assert.deepEqual(reasons(project(makePage({}, {hidden:true}))),[])
})

test('Extend uses whole seconds on stills and respects available source and overlay ends',()=>{
  const page=makePage({drawDuration:1100})
  assert.equal(extendAnimations(project(page)).pages[0].duration,2)
  const video={...page,timing:{...defaults,source:{asset:'a',seconds:1.2},overlay:{start:0,end:1}}}
  const result=extendAnimations(project(video))
  assert.equal(result.pages[0].duration,1.2)
  assert.equal(result.pages[0].timing.overlay.end,1.2)
  assert.deepEqual(reasons(result),[])
  const short=project({...video,timing:{...video.timing,source:{asset:'a',seconds:1.1}}})
  assert.equal(extendAnimations(short),short)
})

test('A split carries a single ongoing drawing through the edit',()=>{
  const page=makePage({drawDuration:1300})
  assert.deepEqual(reasons(project(page)),['overrun'])
  const second={...page,id:'b',layers:cutLayers(page.layers,.5,1,1000)}
  assert.deepEqual(reasons(project(page,second)),[])
})

test('Draw whole group sequences nested members in paint order and respects locked groups',()=>{
  const box={kind:'box',folderId:'g'}
  const page={id:'page',duration:1,layers:[
    {...box,id:'a',motion:{exitEffect:'hand_erase',handSide:'left',presenterEnabled:true,shortCuff:true}},
    {id:'unrelated',kind:'box'}, {...box,id:'hidden',hidden:true}, {...box,id:'empty',kind:'text',en:' '},
    {...box,id:'photo',kind:'image',folderId:'sub',ancestors:[{id:'g'}]},
    {...box,id:'text',kind:'text',en:'Hello'},
  ]}
  const members=drawingMembers(page,'g','en')
  assert.deepEqual(members.map(l=>l.id),['a','photo','text'])
  const range=drawingRange(page,members)
  assert.equal(drawGroup(page,'g','en',range.min-1),undefined)
  assert.equal(drawGroup(page,'g','en',range.max+1),undefined)
  const changed={...page,layers:drawGroup(page,'g','en')}
  const items=drawingMembers(changed,'g','en')
  assert.ok(orderedGroup(items))
  assert.ok(items.every(l=>l.motion.presenterEnabled&&l.motion.shortCuff&&l.motion.handSide==='left'))
  assert.equal(items[1].motion.interactionType,'scribble_reveal')
  assert.deepEqual(reasons(project(changed)),[])
  for(const i of [1,2,3])assert.equal(page.layers[i],changed.layers[i])
  assert.equal(members[0].motion.exitEffect,'hand_erase')
  page.layers[4].locked=true
  assert.equal(drawGroup(page,'g','en'),undefined)
})

test('Fitting a shortened shot preserves the order and presenter choices of a whole portrait',()=>{
  const page={id:'portrait',duration:6,layers:Array.from({length:10},(_,i)=>({
    id:'part'+i,kind:'box',folderId:'person',folderName:'Presenter',
  }))}
  const layers=drawGroup(page,'person','en')
  layers[4].motion.shortCuff=true
  layers[6].motion.presenterEnabled=false
  const shortened=project({...page,duration:1,layers})
  assert.ok(motionIssues(shortened).length>=8)
  const fitted=fitAnimations(shortened)
  assert.deepEqual(motionIssues(fitted),[])
  const parts=fitted.pages[0].layers
  assert.ok(orderedGroup(parts))
  assert.ok(parts[4].motion.shortCuff)
  assert.equal(parts[6].motion.presenterEnabled,false)
  assert.equal(layers.at(-1).motion.startTime+layers.at(-1).motion.drawDuration,5786)
})

test('Voice cues stay pinned to narration when fitting and impossible edits stay flagged',()=>{
  const page=makePage({voiceoverAnchorId:1,drawDuration:1200,presenterEnabled:true})
  const doc={...project(page),captions:{cues:[{start:500}]}}
  const fitted=fitAnimations(doc)
  assert.equal(timeline(fitted.pages[0],fitted).get('a').start,500)
  assert.deepEqual(motionIssues(fitted),[])
  const late={...doc,captions:{cues:[{start:980}]}}
  assert.equal(fitAnimations(late),late)
  assert.deepEqual(reasons(late),['overrun'])
})

test('Linked drawings keep their sequence and fit their pauses in one shared budget',()=>{
  const page=makePage({drawDuration:1200,pauseAfter:300,presenterEnabled:true})
  page.layers.push({kind:'box',id:'b',motion:{afterPrevious:true,drawDuration:600,presenterEnabled:true}})
  const doc=fitAnimations(project(page))
  assert.deepEqual(motionIssues(doc),[])
  assert.ok(doc.pages[0].layers[1].motion.afterPrevious)
  const clips=timeline(doc.pages[0],doc)
  assert.equal(clips.get('b').start,clips.get('a').next)
  assert.ok(clips.get('b').start>clips.get('a').end)
  assert.ok(clips.get('b').end+handTransitMs<=966)
})
