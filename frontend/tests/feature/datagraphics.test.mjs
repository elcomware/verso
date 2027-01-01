import test from 'node:test'
import assert from 'node:assert/strict'
import {createProject} from '../../src/features/projects/model.ts'
import {readProject} from '../../src/features/projects/verso.ts'
import {projectInput} from '../helpers/native.mjs'
import {parseCSV} from '../../src/features/datagraphics/csv.ts'
import {example,pruneLinks} from '../../src/features/datagraphics/model.ts'
import {routeConnectors} from '../../src/features/datagraphics/route.ts'

function sample(){
  const doc=createProject()
  const layer=(id,visual)=>({id,kind:'box',x:.1,y:.3,w:.2,h:.1,visual})
  doc.pages[0].layers=[
    layer('first',{kind:'block',shape:'terminal',label:'Start'}),
    layer('last',{kind:'block',shape:'process',label:'Review'}),
    layer('edge',{kind:'connector',from:'first',to:'last',arrow:'end',label:'',path:'elbow'}),
    layer('chart',example(true))
  ]
  return doc
}
test('CSV keeps zero, quoted punctuation and accents. Reject invalid cells without partial imports',()=>{
  assert.deepEqual(parseCSV('\uFEFFLibellé,Valeur\r\n"École, ""A""",0\r\nCour,1.5').map(r=>[r.label,r.value]),
    [['École, "A"',0],['Cour',1.5]])
  for(const text of ['A,','Total,1e99','OK,2\nX,-1','OK,2\n,1','"A,3','A,2,3','A,NaN','a,1\n'.repeat(13)]){
    assert.equal(parseCSV(text),undefined,text)
  }
})
test('native project copies rebind links and reject invalid datasets or foreign endpoints',async()=>{
  const file=doc=>new Blob([projectInput(doc).buffer])
  const {project}=await readProject(file(sample()),'copy')
  const [a,b,edge,chart]=project.pages[0].layers
  assert.notEqual(a.id,'first')
  assert.equal(edge.visual.from,a.id)
  assert.equal(edge.visual.to,b.id)
  assert.deepEqual(chart.visual,example(true))
  for(const bad of [{from:'last'},{from:'unknown'},{to:'chart'},{path:'invalid'}]){
    const doc=sample()
    Object.assign(doc.pages[0].layers[2].visual,bad)
    await assert.rejects(readProject(file(doc),'open'))
  }
  const doc=sample()
  doc.pages[0].layers[3].visual.rows[0].value=-2
  await assert.rejects(readProject(file(doc),'open'))
})
test('moving a node refreshes ports and deletion removes incident lines only',()=>{
  const layers=sample().pages[0].layers
  const items=layers.map((l,i)=>({l,x:i*180,y:20,w:100,h:60}))
  const [a,b,edge]=items
  routeConnectors(items)
  const end=()=>[edge.x+edge.route.at(-1).x,edge.y+edge.route.at(-1).y]
  assert.equal(edge.route.length,4)
  assert.deepEqual(end(),[180,50])
  b.x=30;b.y=220
  edge.l.visual.path='direct'
  routeConnectors(items)
  assert.deepEqual(end(),[80,220])
  assert.equal(edge.route.length,2)
  a.l.hidden=true
  routeConnectors(items)
  assert.ok(edge.l.hidden)
  assert.deepEqual(pruneLinks(layers.slice(1)).map(l=>l.id),['last','chart'])
})

test('manual connector sides route outwards and into the selected face, preserving valid project copies',async()=>{
  const doc=sample(),layers=doc.pages[0].layers
  const g=layers[2].visual
  Object.assign(g,{fromPort:'right',toPort:'bottom'})
  const items=layers.map((l,i)=>({l,x:i*180,y:20,w:100,h:60}))
  const [a,b,edge]=items
  a.y=220
  routeConnectors(items)
  const points=edge.route.map(p=>({x:edge.x+p.x,y:edge.y+p.y}))
  assert.deepEqual(points[0],{x:100,y:250})
  assert.deepEqual(points.at(-1),{x:230,y:80})
  assert.ok(points[1].x>points[0].x&&points[1].y===points[0].y)
  assert.ok(points.at(-2).y>points.at(-1).y&&points.at(-2).x===points.at(-1).x)
  assert.ok(points.every((p,i)=>i===0||p.x===points[i-1].x||p.y===points[i-1].y))
  const copy=await readProject(new Blob([projectInput(doc).buffer]),'copy')
  assert.equal(copy.project.pages[0].layers[2].visual.fromPort,'right')
  assert.equal(copy.project.pages[0].layers[2].visual.toPort,'bottom')
  g.fromPort='near'
  await assert.rejects(readProject(new Blob([projectInput(doc).buffer]),'open'))
})

test('orthogonal avoidance detours around actual visible blocks while retaining chosen ports',()=>{
  const layers=sample().pages[0].layers
  const items=layers.map((l,i)=>({l,x:i*180,y:20,w:100,h:60}))
  const [a,b,edge]=items
  b.x=400
  const obstacle={l:{...a.l,id:'obstacle'},x:180,y:0,w:100,h:100}
  items.push(obstacle)
  Object.assign(edge.l.visual,{fromPort:'right',toPort:'left',avoidShapes:true})
  routeConnectors(items)
  const points=edge.route.map(p=>({x:edge.x+p.x,y:edge.y+p.y}))
  assert.deepEqual(points[0],{x:100,y:50})
  assert.deepEqual(points.at(-1),{x:400,y:50})
  assert.ok(points.some(p=>p.y<0||p.y>100),'the line travels around the block')
  for(let i=1;i<points.length;i++){
    const p=points[i-1],q=points[i]
    assert.ok(p.x===q.x||p.y===q.y)
    assert.ok(!(p.y===q.y&&p.y>0&&p.y<100&&Math.min(p.x,q.x)<280&&Math.max(p.x,q.x)>180))
    assert.ok(!(p.x===q.x&&p.x>180&&p.x<280&&Math.min(p.y,q.y)<100&&Math.max(p.y,q.y)>0))
  }
  obstacle.l.hidden=true
  routeConnectors(items)
  assert.ok(edge.route.every(p=>edge.y+p.y===50),'hidden blocks do not alter the route')
})

test('connector stroke and label styling survive portable copy and reject invalid bounds',async()=>{
  const doc=sample(),g=doc.pages[0].layers[2].visual
  Object.assign(g,{lineWidth:2,lineStyle:'dashed',labelSize:32})
  const open=()=>readProject(new Blob([projectInput(doc).buffer]),'copy')
  const saved=(await open()).project.pages[0].layers[2].visual
  assert.equal(saved.lineWidth,2);assert.equal(saved.lineStyle,'dashed');assert.equal(saved.labelSize,32)
  for(const [key,value] of [['lineWidth',0],['lineWidth',30],['lineStyle','fake'],['labelSize',100]]){
    const old=g[key];g[key]=value;await assert.rejects(open());g[key]=old
  }
})

test('chart axis and label presentation persist with exact range validation, without changing chart data',async()=>{
  const doc=sample(),chart=doc.pages[0].layers[3].visual
  Object.assign(chart,{showLabels:false,axisTicks:true,axisMax:800,labelSize:20})
  const open=()=>readProject(new Blob([projectInput(doc).buffer]),'copy')
  const saved=(await open()).project.pages[0].layers[3].visual
  assert.equal(saved.axisMax,800);assert.equal(saved.axisTicks,true);assert.equal(saved.showLabels,false);assert.equal(saved.labelSize,20)
  assert.deepEqual(saved.rows,example(true).rows)
  for(const [key,value] of [['axisMax',400],['axisMax',1e10],['axisTicks','yes'],['showLabels',1],['labelSize',100]]){
    const old=chart[key];chart[key]=value;await assert.rejects(open());chart[key]=old
  }
})


test('labelled connector selection hugs the rendered route and label rather than overlapping endpoint nodes',()=>{
  const layers=sample().pages[0].layers
  const items=layers.map((l,i)=>({l,x:i*180,y:20,w:100,h:60}))
  const [a,b,edge]=items
  b.x=300
  Object.assign(edge.l.visual,{label:'Review',arrow:'both'})
  routeConnectors(items)
  const global=()=>edge.route.map(p=>({x:edge.x+p.x,y:edge.y+p.y}))
  assert.deepEqual(global()[0],{x:100,y:50})
  assert.deepEqual(global().at(-1),{x:300,y:50})
  assert.ok(edge.x>=88 && edge.x+edge.w<=312,'bounds include route, not huge endpoint padding')
  assert.ok(edge.w<=224.1,'only actual stroke/arrow padding extends into node bounds')
  b.x=100;b.y=220
  Object.assign(edge.l.visual,{fromPort:'bottom',toPort:'top',labelSize:32})
  routeConnectors(items)
  assert.deepEqual(global()[0],{x:50,y:80})
  assert.deepEqual(global().at(-1),{x:150,y:220})
  assert.ok(edge.w>=168,'reserve label width on narrow vertical route')
})


test('short adjacent connector labels use their measured advance, while long labels reserve their full rendered box',()=>{
  const layers=sample().pages[0].layers
  const items=layers.map((l,i)=>({l,x:i*180,y:20,w:100,h:60}))
  const [a,b,edge]=items
  b.x=204
  Object.assign(edge.l.visual,{label:'Review',arrow:'both'})
  routeConnectors(items,()=>96)
  assert.deepEqual(edge.route.map(p=>({x:edge.x+p.x,y:edge.y+p.y})).filter((p,i,ps)=>i===0||i===ps.length-1),[{x:100,y:50},{x:204,y:50}])
  assert.equal(edge.x,88)
  assert.equal(edge.w,128)
  routeConnectors(items,()=>160)
  assert.equal(edge.x,68)
  assert.equal(edge.w,168)
})
