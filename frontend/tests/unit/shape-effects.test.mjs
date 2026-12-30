import test from 'node:test'
import assert from 'node:assert/strict'
import { linePatch, markerScale, shapePatch, toggleEdge } from '../../src/features/layers/shape.ts'
import { drawShape } from '../../src/features/rendering/shape.ts'
import { selectionPaints, replaceGroupPaint } from '../../src/features/layers/selectionPaint.ts'
import { createProject, importProject } from '../../src/features/projects/model.ts'
import { validLayers } from '../../src/features/layers/layers.ts'

const line = {kind:'line', id:'rule', w:.6, y:.4, h:.01, ink:'#102938'}
const box = {kind:'box', id:'card', w:.5, h:.5, ink:'#7831AA', strokeWidth:2, cornerRadius:6,
  gradientInk:'#EE7722', gradientAngle:30, texture:'dots', textureOpacity:.4, textureInk:'#FFFFFF',
  strokeEdges:5, strokeStyle:'dashed', shadow:'small'}
const valid = layer => validLayers({layers:[layer]})

function draw(l,w=200,h=100) {
  const calls = []
  const context = {fillStyle:l.ink, globalAlpha:1}
  for (const op of ['arc','beginPath','clip','closePath','ellipse','fill','fillRect','lineTo','moveTo',
    'rect','restore','roundRect','save','setLineDash','stroke']) {
    context[op]=(...args)=>calls.push([op,...args])
  }
  context.createLinearGradient = (...args)=>{
    calls.push(['gradient',...args])
    return {addColorStop:(...params)=>calls.push(['stop',...params])}
  }
  drawShape(context,l,w,h,l.ink)
  return name=>calls.filter(c=>c[0]===name)
}

test('line markers keep the original shaft centred with measurable bounds', () => {
  const item={l:line,y:400,h:10}
  const change=linePatch(item,1000,{lineEnd:'arrow'})
  assert.deepEqual(change,{lineEnd:'arrow',y:.385,h:.04})
  const arrow={...line,...change}
  assert.equal(valid(arrow),true)
  assert.equal(markerScale(arrow),4)
  const reset=shapePatch(arrow,{lineEnd:undefined})
  assert.equal(reset.lineEnd,undefined)
  assert.equal(reset.h,line.h)
  assert.equal(reset.y,line.y)
  assert.equal(shapePatch({...box,strokeWidth:0},{outlineOnly:true,strokeWidth:7}).strokeWidth,7)
  assert.deepEqual(linePatch({l:arrow,y:385,h:40},1000,{lineEnd:'flat'}),{lineEnd:'flat',y:.4,h:.01})
  assert.equal(linePatch({...item,y:990},1000,{lineStart:'dot'}).y,.975)
  assert.equal(linePatch({...item,y:0},1000,{lineEnd:'arrow'}).y,0)
  assert.deepEqual(draw(line,100,4)('fillRect'),[['fillRect',0,0,100,4]])
  const calls=draw({...arrow,lineStart:'dot',strokeStyle:'dotted'},100,40)
  assert.deepEqual(calls('setLineDash'),[['setLineDash',[0,24]]])
  assert.deepEqual(calls('ellipse')[0].slice(1,5),[12.5,20,12.5,12.5])
  assert.ok(calls('moveTo').some(([,x,y])=>x===100 && y===20))
})

test('edges combine in clockwise order without leaving an invisible empty outline', () => {
  assert.equal(toggleEdge(undefined,1),1)
  assert.equal(toggleEdge(1,4),5)
  assert.equal(toggleEdge(5,1),4)
  assert.equal(toggleEdge(4,4),undefined)
  assert.equal(toggleEdge(14,1),undefined)
  const calls=draw({...box,outlineOnly:true})
  assert.equal(calls('fill').length,0)
  assert.equal(calls('arc').length,0)
  assert.equal(calls('closePath').length,2)
  assert.deepEqual(calls('setLineDash'),[['setLineDash',[6,4]]])
  assert.equal(calls('stroke').length,1)
})

test('gradient and texture scale with the object, including very thin objects', () => {
  const flat=draw({...box,gradientAngle:0})
  assert.deepEqual(flat('gradient'),[['gradient',0,50,200,50]])
  assert.deepEqual(flat('stop'),[['stop',0,box.ink],['stop',1,box.gradientInk]])
  assert.equal(flat('arc').length,32*16)
  assert.equal(draw(box,800,400)('arc').length,32*16)
  assert.ok(draw(box,1000,1)('arc').length<=40)
  assert.equal(draw({...box,textureOpacity:0})('arc').length,0)
  for (const texture of ['grid','diagonal','lines','cross']) {
    const calls=draw({...box,texture})
    assert.ok(calls('lineTo').length>10)
    assert.equal(calls('stroke').length,2)
  }
})

test('the editor and saved project agree on effects and reject unsupported object settings', () => {
  const project=createProject()
  const layers=[box,{...line,lineStart:'arrow',lineEnd:'round',strokeStyle:'dashed'}]
  project.pages[0].layers=layers
  assert.deepEqual(importProject(JSON.stringify(project)).pages[0].layers,layers)
  for(const malformed of [{...box,strokeEdges:0},{...box,strokeEdges:16},{...box,strokeEdges:.5},
    {...box,gradientAngle:181},{...box,texture:'url(x)'},{...box,gradientInk:'#22'},
    {...box,textureOpacity:1.001},{...box,decoration:'panel'},{...box,lineEnd:'dot'},
    {...line,lineStart:'custom'},{...line,strokeStyle:'double'},{...line,texture:'grid'}])
    assert.equal(valid(malformed),false,JSON.stringify(malformed))
})

test('group swatches recolour matching effects and image frames without tinting pixels', () => {
  const image={id:'photo',kind:'image',photo:'data:image/jpeg;base64,WA==',frameWidth:2,
    frameInk:box.gradientInk,framePaper:box.textureInk,shadow:'medium'}
  const members=[box,image].map(l=>({l,ink:l.ink??'#EEEEEE'}))
  const colours=selectionPaints(members,true)
  const target=hex=>colours.find(s=>s.hex===hex)
  assert.deepEqual(target('#101828').targets.map(t=>t.field),['shadowInk','shadowInk'])
  assert.deepEqual(target('#FFFFFF').targets.map(t=>t.field),['textureInk','strokeInk','framePaper'])
  const edits=replaceGroupPaint([box,image],members,target(box.gradientInk),'#551188')
  assert.deepEqual(edits,[{...box,gradientInk:'#551188'},{...image,frameInk:'#551188'}])
})

test('Freehand lines preserve bounded editable points and reject malformed or unrelated geometry',()=>{
  const pen={width:.05,points:[0,0,.5,1,1,0]}
  assert.ok(valid({...line,pen}))
  assert.ok(!valid({...box,pen}))
  for(const points of [[0,0,1],[0,-1,1,1],[0,0,1,2],Array(4098).fill(.5)])assert.ok(!valid({...line,pen:{...pen,points}}))
  assert.ok(!valid({...line,pen:{...pen,width:0}}))
  const doc=createProject()
  doc.pages[0].layers=[{...line,pen}]
  assert.deepEqual(importProject(JSON.stringify(doc)).pages[0].layers[0].pen,pen)
})
