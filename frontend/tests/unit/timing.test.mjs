import test from 'node:test'
import assert from 'node:assert/strict'
import { videoTime } from '../../src/features/video/videoTime.ts'
import { createProject, importProject } from '../../src/features/projects/model.ts'
import {describeClip,verifyClipIdentity} from '../../src/features/video/clipIdentity.ts'
import {
  defaults,
  available,
  frameClock,
  cutLayers,
  layersAt,
  splitTiming,
  trim,
  validTiming,
} from '../../src/features/animation/timing.ts'

test('clip and timeline timecodes carry rounded hundredths into minutes', () => {
  assert.equal(videoTime(0), '00:00.00')
  assert.equal(videoTime(3.5), '00:03.50')
  assert.equal(videoTime(59.994), '00:59.99')
  assert.equal(videoTime(59.999), '01:00.00')
  assert.equal(videoTime(601.13), '10:01.13')
})

const original = {
  ...defaults,
  source: { asset: 'clip1', seconds: 6 },
  keys: [
    { time: 1, scale: 105 },
    { time: 3, scale: 125 },
  ],
}

test('portable trim metadata follows the source and never accepts device references', () => {
  const doc = createProject()
  const page = doc.pages[0]
  const read = () => importProject(JSON.stringify(doc))
  page.timing = original
  assert.deepEqual(read().pages[0].timing, original)
  for (const timing of [
    { ...original, video: 'device-only' },
    { ...original, source: { ...original.source, handle: 'file://disk' } },
    { ...original, start: 2 },
    { ...original, speed: 0 },
    { ...original, keys: [...original.keys].reverse() },
    { ...original, source: { asset: '', seconds: 6 } },
    { ...original, effect: 'undefined' },
  ]) {
    page.timing = timing
    assert.throws(read)
  }
})

test('New clip identity travels with every cut without filesystem paths',async()=>{
  const file=new File(['exact original bytes'],'Workshop.mp4',{type:'video/mp4'})
  const source=await describeClip(file,'clip1',6)
  assert.equal(source.name,'Workshop.mp4')
  assert.match(source.sha256,/^[a-f0-9]{64}$/)
  assert.equal(await verifyClipIdentity(file,source,'en'),true)
  await assert.rejects(verifyClipIdentity(new File(['different bytes'],'Workshop.mp4'),source,'en'),/checksum/)
  assert.equal(await verifyClipIdentity(file,original.source,'en'),false)
  const doc=createProject()
  doc.pages[0].timing={...original,source}
  const [,second]=splitTiming(doc.pages[0].timing,2,doc.pages[0].duration)
  assert.deepEqual(second.timing.source,source)
  assert.deepEqual(importProject(JSON.stringify(doc)).pages[0].timing.source,source)
  for(const patch of [{name:'/local/file.mp4'},{name:'C:\\file.mp4'},{name:null},{sha256:''},{sha256:'ABC'},{sha256:null}]){
    doc.pages[0].timing={...original,source:{...source,...patch}}
    assert.throws(()=>importProject(JSON.stringify(doc)))
  }
  doc.pages[0].timing={...original,source}
  doc.pages.push({...doc.pages[0],id:'second',timing:{...original,source:{...source,sha256:'a'.repeat(64)}}})
  assert.throws(()=>importProject(JSON.stringify(doc)),/checksums/)
})
test('source bounds, speed changes, fractional split and keyframe rebasing', () => {
  const m = { ...original, start: 1 }
  assert.equal(available(m), 5)
  assert.equal(trim(m, 5, { start: 4.62 }).duration, 1.3)
  assert.throws(() => trim(m, 5, { start: 5.8 }))
  const fast = trim(m, 5, { speed: 1.5 })
  assert.equal(fast.duration, 3.3)
  const [l, r] = splitTiming(fast.timing, 1.5, fast.duration)
  assert.equal(l.duration, 1.5)
  assert.equal(r.duration, 1.8)
  assert.equal(r.timing.start, 3.25)
  assert.equal(l.timing.keys.at(-1).scale, r.timing.keys[0].scale)
  assert.equal(r.timing.keys[1].time, 1.5)
  for (const clip of [l, r]) assert.ok(validTiming(clip.timing, clip.duration))
})

test('video settings survive split and trim, respecting cut boundaries', () => {
  const timing = {
    ...original,
    overlay: { start: 1, end: 4 },
    crop: { x: 0.3, y: 0.2, zoom: 2, rotation: -45, fit: 'contain' },
    clipGain: 0.8,
    dissolve: 0.4,
  }
  assert.ok(validTiming(timing, 5))
  assert.ok(validTiming({...timing,crop:{x:.3,y:.2,zoom:2}},5),'Legacy crop remains valid')
  for (const patch of [
    { clipGain: -0.01 },
    { clipGain: 5 },
    { crop: null },
    { dissolve: 2 },
    { crop: { x: 0, y: 0, zoom: 0 } },
    { crop: { ...timing.crop, x: 1.1 } },
    { crop: { ...timing.crop, rotation: 181 } },
    { crop: { ...timing.crop, rotation: NaN } },
    { crop: { ...timing.crop, rotation: null } },
    { crop: { ...timing.crop, fit: 'unknown' } },
    { crop: { ...timing.crop, fit: null } },
    { crop: { ...timing.crop, unknown: 1 } },
    { crop: { y:.2,zoom:1 } },
    { overlay: { start: 2, end: 6 } },
    { overlay: { start: 3, end: 1 } },
    { source: undefined },
  ])
    assert.equal(validTiming({ ...timing, ...patch }, 5), false)
  const [l, r] = splitTiming(timing, 2.5, 5)
  assert.deepEqual(l.timing.overlay, { start: 1, end: 2.5 })
  assert.deepEqual(r.timing.overlay, { start: 0, end: 1.5 })
  assert.equal(l.timing.dissolve, 0.4)
  assert.equal(r.timing.dissolve, undefined)
  for (const v of [l, r]) {
    assert.ok(validTiming(v.timing, v.duration))
    assert.equal(v.timing.clipGain, 0.8)
    assert.deepEqual(v.timing.crop, timing.crop)
  }
  assert.equal(trim(timing, 5, { duration: 1.6 }).timing.overlay.end, 1.6)
})

test('legacy still and timing defaults preserve page order without changing saved rates', () => {
  const project = createProject()
  const intro = { ...project.pages[0], id: 'intro', style: 1 }
  delete intro.duration
  delete intro.brand
  const end = { ...intro, id: 'ending', duration: 2 }
  const loaded = importProject(JSON.stringify({ ...project, schema: 1, pages: [intro, end] }))
  assert.deepEqual(
    loaded.pages.map((p) => [p.id, p.duration]),
    [
      ['intro', 5],
      ['ending', 2],
    ],
  )
  assert.deepEqual(
    frameClock(loaded.pages).cuts.map((c) => c.fps),
    [30, 30],
  )
  const legacy = { ...defaults }
  delete legacy.fps
  loaded.pages[0].timing = legacy
  loaded.pages[1].timing = { ...defaults, fps: 24, ease: 'Ease out', dissolve: 0.4 }
  assert.deepEqual(importProject(JSON.stringify(loaded)).pages, loaded.pages)
  for (const fps of [0, -1, 23.976, '24', null, 72, 600]) {
    loaded.pages[1].timing.fps = fps
    assert.throws(() => importProject(JSON.stringify(loaded)))
  }
})

test('frame stepping at mixed rates preserves fractional cuts and audio boundaries', () => {
  const clock = frameClock(
    [24, 25, 30, 50, 60].map((fps) => ({ duration: 1.3, timing: { ...defaults, fps } })),
  )
  assert.deepEqual(
    clock.cuts.map((c) => c.count),
    [32, 33, 39, 65, 78],
  )
  assert.equal(clock.duration, 6.5)
  assert.equal(clock.timeAt(32), 1.3)
  assert.equal(clock.timeAt(65), 2.6)
  for (let index = 0; index <= clock.frames; index++) {
    const time = clock.timeAt(index)
    assert.equal(clock.indexAt(time), index)
    assert.equal(clock.nearest(time), time)
    if (index > 0) assert.ok(clock.timeAt(index - 1) < time)
  }
})

test('layer visibility follows cuts while still artwork and hidden layers remain intact', () => {
  const project = createProject()
  const g = project.pages[0]
  g.duration = 4
  g.layers = [
    { id: 'title', kind: 'text', field: 'title', window: { start: 0.25, end: 0.75 } },
    { id: 'locked', kind: 'box', hidden: true },
  ]
  const original = structuredClone(g)
  const hidden = (page, time) => layersAt(page, time).layers.map((l) => Boolean(l.hidden))
  assert.deepEqual(hidden(g, 0.99), [true, true])
  assert.deepEqual(hidden(g, 1), [false, true])
  assert.deepEqual(hidden(g, 3), [true, true])
  assert.deepEqual(cutLayers(g.layers, 0, 0.5)[0].window, { start: 0.5, end: 1 })
  assert.deepEqual(cutLayers(g.layers, 0.5, 1)[0].window, { start: 0, end: 0.5 })
  assert.deepEqual(cutLayers(g.layers, 0.75, 1)[0].window, { start: 0, end: 0 })
  assert.deepEqual(g, original)
  assert.deepEqual(importProject(JSON.stringify(project)).pages[0], original)
  for (const bad of [
    null,
    {},
    { start: 1 },
    { end: 1 },
    { start: -0.01, end: 0.7 },
    { start: 0, end: 1.1 },
    { start: 0.8, end: 0.6 },
    { start: 0, end: 1, unused: 3 },
  ]) {
    g.layers[0].window = bad
    assert.throws(() => importProject(JSON.stringify(project)))
  }
})
