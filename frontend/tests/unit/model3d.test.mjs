import { poseDelta } from '../../src/features/animation/poses.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults, splitTiming, validTiming } from '../../src/features/animation/timing.ts'
import { getSceneAccess } from '../../src/features/animation/motionAccess.ts'
import { initialMode } from '../../src/features/video/modePolicy.ts'
import {modelAnimationTime} from '../../src/features/video/models/model.ts'
const model = {
  asset: 'a'.repeat(64),
  version: 1,
  x: 50,
  y: 50,
  size: 80,
  yaw: 20,
  pitch: 5,
  orbit: 30,
  light: 1,
  clip: 0,
  offset: 0,
}
test('model is a gated timed overlay; cuts continue orbit and performance', () => {
  const t = { ...defaults, model, source: { asset: 'film', seconds: 6 } }
  assert.ok(validTiming(t, 6))
  assert.equal(initialMode({ timing: t }), '3d')
  assert.ok(getSceneAccess(t).includes('video.stage'))
  const right = splitTiming(t, 2, 6)[1].timing
  assert.deepEqual(right.model, { ...model, offset: 2 })
  assert.ok(validTiming(right, 4))
  for (const bad of [
    { version: 2 },
    { asset: '../bad' },
    { clip: 1.5 },
    { pitch: 91 },
    { offset: -1 },
    { size: 0 },
    { url: 'https://example.com' },
    { clipSpeed: 0 },{clipSpeed:2.25},{clipSpeed:null},{clipSpeed:'2'},
  ])
    assert.equal(validTiming({ ...t, model: { ...model, ...bad } }, 6), false)
})
test('Imported clip speed evaluates the same real skin pose at corresponding time and across a cut',async()=>{
  assert.equal(modelAnimationTime(model,.5),.5)
  const faster={...model,clipSpeed:1.5,offset:.2}
  const timing={...defaults,model:faster}
  assert.ok(validTiming(timing,6))
  const right=splitTiming(timing,2,6)[1].timing.model
  assert.equal(modelAnimationTime(right,.3),modelAnimationTime(faster,2.3))
  assert.equal(right.clipSpeed,1.5)
  assert.equal(right.offset,2.2)
  const {loadModel}=await import('../../src/features/video/models/render.ts')
  const data=new Uint8Array(readFileSync(new URL('../fixtures/greeter.glb',import.meta.url))).buffer
  const loaded=await loadModel(data)
  const bones=()=>{const values=[];loaded.world.traverse(node=>{if(node.isBone)values.push(...node.quaternion.toArray(),...node.position.toArray())});return values}
  try{
    loaded.pose(model,.3);const original=bones();const camera=loaded.camera.position.toArray()
    loaded.pose({...model,clipSpeed:2},.3);const accelerated=bones()
    assert.notDeepEqual(accelerated,original,'Real skin pose advances at a different speed')
    assert.deepEqual(loaded.camera.position.toArray(),camera,'Camera orbit is not accelerated')
    loaded.pose(model,.6);assert.deepEqual(bones(),accelerated)
    loaded.pose(faster,2.3);const leftPose=bones();const leftCamera=loaded.camera.position.toArray()
    loaded.pose(right,.3);assert.deepEqual(bones(),leftPose);assert.deepEqual(loaded.camera.position.toArray(),leftCamera)
  }finally{loaded.dispose()}
})
import { cutLayers, layersAt } from '../../src/features/animation/timing.ts'
import { validObjectMotion } from '../../src/features/animation/objectMotion.ts'
test('pose path samples without mutating artwork and survives a cut', () => {
  const poses = [
    { ms: 0, x: 0, y: 0, angle: 0, scale: 1, opacity: 1 },
    { ms: 2000, x: 50, y: 20, angle: 90, scale: 2, opacity: 0 },
  ]
  const motion = { poses, interactionType: 'show', easingCurve: 'easeInOutQuad' }
  const layers = [{ kind: 'box', id: 'test', x: 0.1, y: 0.2, motion }]
  assert.ok(validObjectMotion(motion, 'box'))
  assert.ok(!validObjectMotion({ ...motion, poses: poses.toReversed() }, 'box'))
  const frame = layersAt({ layers, duration: 4 }, 1).layers[0]
  assert.equal(frame[poseDelta].x, 0.25)
  assert.equal(frame.angle, 45)
  assert.equal(frame.opacity, 0.5)
  assert.equal(frame.motion.scaleX, 1.5)
  assert.equal(
    layersAt({ layers: cutLayers(layers, 0.25, 1, 1000), duration: 3 }, 0).layers[0][poseDelta].x,
    frame[poseDelta].x,
  )
  assert.equal(layers[0].x, 0.1)
})
import { readFileSync } from 'node:fs'
import { inspect } from '../../src/features/video/models/source.ts'
test('static object and animated skin are different; external resources and invalid bounds fail closed', () => {
  const data = (name) =>
    new Uint8Array(readFileSync(new URL('../fixtures/' + name + '.glb', import.meta.url))).buffer
  assert.equal(inspect(data('growth')).rig, false)
  const bytes = data('greeter')
  assert.deepEqual(inspect(bytes).clips, ['Greeting'])
  assert.equal(inspect(bytes).rig, true)
  assert.throws(() => inspect(bytes.slice(0, -1)))
  const v = new DataView(bytes),
    end = 20 + v.getUint32(12, true)
  const doc = JSON.parse(new TextDecoder().decode(bytes.slice(20, end)))
  doc.buffers[0].uri =
    'data:application/octet-stream;base64,' + Buffer.from(bytes.slice(end + 8)).toString('base64')
  const json = () => new TextEncoder().encode(JSON.stringify(doc)).buffer
  assert.equal(inspect(json()).binary, false)
  doc.extensionsRequired = ['KHR_draco_mesh_compression']
  assert.throws(() => inspect(json()), /KHR_draco/)
  delete doc.extensionsRequired
  doc.nodes[0].children = [0]
  assert.throws(() => inspect(json()))
  delete doc.nodes[0].children
  doc.buffers[0].uri = 'https://example.org/remote.bin'
  assert.throws(() => inspect(json()))
})

test('stage panels are optional and only reserve the requested side', () => {
  for (const frame of ['left', 'right', 'center']) {
    assert.equal(validTiming({ ...defaults, stage: { setting: 'studio', frame } }, 4), frame !== 'center')
  }
})

test('triangle index values, stream semantics, transforms and animation references are validated', () => {
  function triangle(change=()=>{}) {
    const bytes=Buffer.alloc(42)
    bytes.writeFloatLE(1,12);bytes.writeFloatLE(1,28);bytes.writeUInt16LE(1,38);bytes.writeUInt16LE(2,40)
    const d={asset:{version:'2.0'},scenes:[{nodes:[0]}],nodes:[{mesh:0}],
      meshes:[{primitives:[{attributes:{POSITION:0},indices:1}]}],
      bufferViews:[{buffer:0,byteLength:36},{buffer:0,byteOffset:36,byteLength:6}],
      accessors:[{bufferView:0,type:'VEC3',componentType:5126,count:3},{bufferView:1,type:'SCALAR',componentType:5123,count:3}]}
    change(d,bytes)
    d.buffers=[{byteLength:42,uri:'data:application/octet-stream;base64,'+bytes.toString('base64')}]
    return inspect(new TextEncoder().encode(JSON.stringify(d)).buffer)
  }
  assert.equal(triangle().triangles,1)
  for (const change of [
    (_,b)=>b.writeUInt16LE(999,40),
    d=>d.animations=[{name:'Broken',samplers:[],channels:[{sampler:99,target:{node:999,path:'rotation'}}]}],
    (_,b)=>b.writeFloatLE(NaN,0),d=>d.nodes[0].skin=4,d=>d.nodes[0].scale=[1,2],
    d=>d.accessors[1].componentType=5122,d=>d.bufferViews[1].byteOffset=35,
    d=>d.meshes[0].primitives[0].attributes.NORMAL=1,
  ]) assert.throws(()=>triangle(change))
})

test('out-of-order models and disposed frames cannot render; final GPU loss is explicit',async t=>{
  const {modelPlayer}=await import('../../src/features/video/models/render.ts')
  const previous=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>null})}
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document})
  const file=new File([readFileSync(new URL('../fixtures/greeter.glb',import.meta.url))],'greeter.glb')
  const p=modelPlayer(),wait=Promise.withResolvers()
  const late=p.frame('old',()=>wait.promise,model,0,1,true)
  const current=await p.frame('current',async()=>file,model,0,1,false)
  wait.resolve(file)
  await assert.rejects(late,/Closed/)
  assert.throws(()=>current({},32,32),/WebGL 2/)
  p.dispose()
  assert.throws(()=>current({},32,32),/Model changed/)
  await assert.rejects(p.frame('current',async()=>file,model,0,1,true),/Closed/)
})

test('Actual GLB camera distance changes perspective and preserves model identity, animation phase and split continuity',async()=>{
  const {loadModel}=await import('../../src/features/video/models/render.ts')
  const {validModel,modelCameraDistance}=await import('../../src/features/video/models/model.ts')
  const data=new Uint8Array(readFileSync(new URL('../fixtures/greeter.glb',import.meta.url))).buffer
  const loaded=await loadModel(data)
  const named={...model,name:'greeter.glb',cameraDistance:5}
  assert.equal(modelCameraDistance(model),3.3)
  assert.ok(validModel(named))
  for(const invalid of [{cameraDistance:2.49},{cameraDistance:8.01},{cameraDistance:null},{cameraDistance:'5'},
    {name:'../greeter.glb'},{name:'C:\\greeter.glb'},{name:' '},{name:'bad\u0000.glb'},{name:'a'.repeat(161)}])
    assert.equal(validModel({...named,...invalid}),false)
  try{
    loaded.pose(model,1)
    const oldPosition=loaded.camera.position.clone(),oldRotation=loaded.camera.quaternion.clone()
    const point=loaded.meshes[0].getVertexPosition(0,oldPosition.clone()).applyMatrix4(loaded.meshes[0].matrixWorld)
    const oldProjection=point.clone().project(loaded.camera)
    loaded.pose(named,1)
    const newProjection=point.clone().project(loaded.camera)
    assert.ok(Math.hypot(newProjection.x,newProjection.y)<Math.hypot(oldProjection.x,oldProjection.y),
      'Actual optical perspective shrinks the projected point')
    assert.ok(1-Math.abs(oldRotation.dot(loaded.camera.quaternion))<1e-8,'Azimuth/elevation unchanged across distance change')
    const leftPosition=loaded.camera.position.toArray(),leftProjection=loaded.camera.projectionMatrix.toArray()
    const tail=splitTiming({...defaults,model:named},.6,6)[1].timing.model
    assert.equal(tail.name,named.name);assert.equal(tail.cameraDistance,5);assert.equal(tail.asset,named.asset)
    loaded.pose(tail,.4)
    for(let n=0;n<3;n++)assert.ok(Math.abs(loaded.camera.position.toArray()[n]-leftPosition[n])<1e-9)
    assert.deepEqual(loaded.camera.projectionMatrix.toArray(),leftProjection)
  }finally{loaded.dispose()}
})

test('Embedded multi-map 2K models fit a bounded texture budget; extreme axes and total pixels are rejected',()=>{
 const bytes=new Uint8Array(readFileSync(new URL('../fixtures/growth.glb',import.meta.url))).buffer
 const end=20+new DataView(bytes).getUint32(12,true)
 const doc=JSON.parse(new TextDecoder().decode(bytes.slice(20,end)))
 doc.buffers[0].uri='data:application/octet-stream;base64,'+Buffer.from(bytes.slice(end+8)).toString('base64')
 const header=(w,h)=>{
  // Header-only validation probes: the real loader separately decodes images.
  const b=Buffer.alloc(24);b.writeUInt32BE(0x89504e47,0);b.writeUInt32BE(w,16);b.writeUInt32BE(h,20)
  return {uri:'data:image/png;base64,'+b.toString('base64')}
 }
 const run=images=>inspect(new TextEncoder().encode(JSON.stringify({...doc,images})).buffer)
 assert.equal(run(Array.from({length:5},()=>header(2048,2048))).textures,true)
 assert.throws(()=>run(Array.from({length:7},()=>header(2048,2048))))
 assert.throws(()=>run([header(8192,1)]))
})
