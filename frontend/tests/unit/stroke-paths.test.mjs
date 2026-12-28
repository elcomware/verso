import test from 'node:test'
import assert from 'node:assert/strict'
import {countPaths,orderedIndices,pathTip,traceInk} from '../../src/features/animation/strokePaths.ts'
import {geometry,manualBox} from '../../src/features/animation/strokeGeometry.ts'
import {strokeTo} from '../../src/features/animation/strokeMeasure.ts'

test('all 244 bundled vector IDs use original view boxes and reorderable path groups',()=>{
  for(let id=1;id<=244;id++){
    const l={kind:'element',elementId:id}
    const source=geometry(l,{},300,200)
    assert.ok(source.box.width>0&&source.box.height>0)
    assert.equal(countPaths(l),source.paths.length)
    assert.ok(source.paths.length>0)
  }
  const l={kind:'element',elementId:3}
  assert.equal(countPaths(l),1)
  const {box,paths}=geometry(l,{},300,200)
  assert.deepEqual(box,{x:0,y:0,width:270,height:160})
  assert.equal(paths[0].d.match(/M/g).length,4)
  assert.deepEqual(orderedIndices(4,[3,2,2,99]),[3,2,0,1])
})

test('native contours retain actual radii, edge mask and line ends',()=>{
  const path=l=>geometry(l,{},280,120).paths[0]
  assert.match(path({kind:'box',cornerRadius:50}).d,/A60 60/)
  assert.match(path({kind:'ellipse'}).d,/A140 60/)
  assert.doesNotMatch(path({kind:'ellipse',cornerRadius:0}).d,/A/)
  assert.equal(path({kind:'box',strokeEdges:5,strokeWidth:10}).d,'M6 6H274M274 114H6')
  assert.equal(path({kind:'line'}).d,'M0 60H280')
  assert.equal(path({kind:'line',lineEnd:'arrow'}).stroke,30)
  assert.match(path({kind:'line',lineEnd:'arrow'}).d,/L280 60/)
})

test('glyphs override authored paths for text, other objects keep their own paths',()=>{
  const motion={paths:['M0 0L1 2'],glyphPaths:['M0 0L3 4','M5 6L7 8']}
  const l={kind:'text',motion}
  assert.equal(countPaths(l),2)
  assert.deepEqual(geometry(l,motion,200,40).box,manualBox)
  assert.deepEqual(geometry(l,motion,200,40).paths.map(p=>p.d),motion.glyphPaths)
  assert.equal(countPaths({...l,kind:'box'}),1)
  assert.equal(countPaths({kind:'image'}),0)
})

test('travel is measured by distance in either direction, including seeking backwards',()=>{
  const path={points:[{x:0,y:0},{x:1,y:0},{x:1,y:9}],length:10}
  assert.deepEqual(strokeTo(undefined,path,5,false),{x:1,y:4})
  assert.deepEqual(strokeTo(undefined,path,2,true),{x:1,y:7})
  assert.deepEqual(strokeTo(undefined,path,0,true),{x:1,y:9})
  assert.deepEqual(strokeTo(undefined,path,5,false),{x:1,y:4})
})

test('compound contours lift without drawing connectors and reuse DOM measurements',()=>{
  const before=globalThis.document
  let measured=0
  globalThis.document={createElementNS:()=>{
    let a,b
    return {
      setAttribute(_,d){
        const [x1,y1,x2,y2]=d.match(/\d+/g).map(Number)
        a={x:x1,y:y1};b={x:x2,y:y2}
      },
      getTotalLength(){measured++;return b.x-a.x},
      getPointAtLength(t){return {x:a.x+t,y:a.y}},
    }
  }}
  try{
    const strokes=[]
    const c={save(){},restore(){},setLineDash(){},beginPath(){},stroke(){},
      moveTo(x,y){strokes.push(['M',x,y])},lineTo(x,y){strokes.push(['L',x,y])}}
    const item={l:{kind:'text'},w:400,h:100,ink:'#102030'}
    const d='M0 500L250 500M750 500L1000 500'
    const s={glyphPaths:[d],strokeColor:'#000000',strokeWidth:3}
    const halfway=traceInk(c,item,s,.5)
    assert.deepEqual(halfway,{x:200,y:50,lift:1})
    assert.deepEqual(strokes,[['M',0,50],['L',100,50]])
    assert.equal(c.strokeStyle,s.strokeColor)
    assert.equal(c.lineWidth,s.strokeWidth)
    assert.deepEqual(traceInk(c,item,{...s,reversePaths:[0]},0),{x:400,y:50})
    assert.deepEqual(pathTip(d,400,100,.75),{x:350,y:50})
    assert.equal(measured,2)
    assert.deepEqual(pathTip(d,200,100,.75),{x:175,y:50})
    assert.equal(measured,4)
  }finally{
    if(before===undefined)delete globalThis.document
    else globalThis.document=before
  }
})

test('flattening retains straight corners, reflected curve controls and compound closure',async()=>{
  const {bezierPoints}=await import('../../src/features/animation/strokeBezier.ts')
  const identity=p=>p
  const start={x:0,y:0},end={x:200,y:0}
  assert.deepEqual(bezierPoints('M0 0h200v30H0Z',identity,start,start),
    [start,end,{x:200,y:30},{x:0,y:30},start])
  for(const d of ['M0 0Q50 100 100 0T200 0','M0 0c25 100 75 100 100 0s75 -100 100 0']) {
    const points=bezierPoints(d,identity,start,end)
    assert.deepEqual(points[0],start)
    assert.deepEqual(points.at(-1),end)
    assert.ok(points.some(p=>p.y>49)&&points.some(p=>p.y< -49))
  }
  assert.equal(bezierPoints('M0 0A100 100 0 1 1 200 0',identity,start,end),undefined)
})
