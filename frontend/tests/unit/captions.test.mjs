import { test } from 'node:test'
import assert from 'node:assert/strict'
import { captionFile, captionTarget, parseCaptions, validTrack } from '../../src/features/animation/captions.ts'
import { createProject, importProject } from '../../src/features/projects/model.ts'
const cues = [
  { start: 300, end: 1488, text: 'News & culture' },
  { start: 1488, end: 4250, text: 'Lomé\n10 am' },
]
test('SRT, VTT and portable data retain milliseconds, line breaks and accented text', () => {
  for (const kind of ['srt', 'vtt']) {
    const file = captionFile(cues, kind)
    assert.deepEqual(parseCaptions('\uFEFF' + file.replaceAll('\n', '\r\n')), cues)
  }
  const track = { burn: true, cues }
  const draft = { ...createProject(), videoProject: true, captions: track }
  assert.deepEqual(importProject(JSON.stringify(draft)).captions, track)
  assert.ok(importProject(JSON.stringify(draft)).videoProject)
  assert.ok(validTrack(track))
  for (const bad of [
    { start: 1487 },
    { end: 1200001 },
    { text: ' ' },
    { text: 'A\n\nB' },
    { text: 'x'.repeat(241) },
    { start: NaN },
  ]) {
    const captions = { ...track, cues: [cues[0], { ...cues[1], ...bad }] }
    assert.ok(!validTrack(captions))
    assert.throws(() => importProject(JSON.stringify({ ...draft, captions })))
  }
  assert.throws(() => parseCaptions('invalid subtitles'))
})

test('optional track-wide style survives portable data and rejects invalid controls', () => {
  const style = { font:'DM Sans', weight:500, size:46, colour:'#e1ff23', background:'#181817', opacity:80, position:'top', inset:8 }
  const track = { burn:true, cues, style }
  const draft = {...createProject(), videoProject:true, captions:track}
  assert.deepEqual(importProject(JSON.stringify(draft)).captions, track)
  assert.ok(validTrack(track))
  assert.ok(validTrack({...track, style:undefined}))
  for (const bad of [{font:'Missing'}, {weight:999}, {size:17}, {size:97}, {opacity:101}, {colour:'red'}, {position:'left'}, {background:'#abc'}, {inset:-1}]) {
    const captions = {...track, style:{...style,...bad}}
    assert.ok(!validTrack(captions))
    assert.throws(()=>importProject(JSON.stringify({...draft,captions})))
  }
})

test('caption editor opens on exact active cue, resolves gaps without false active timestamps',()=> {
  const track=[{start:4000,end:6100,text:'First'},{start:6300,end:8200,text:'Second'},{start:10000,end:12600,text:'Third'}]
  assert.deepEqual(captionTarget(track,6.30),{index:1,at:6.30})
  assert.deepEqual(captionTarget(track,6.10),{index:0})
  assert.deepEqual(captionTarget(track,6.25),{index:1})
  assert.deepEqual(captionTarget(track,0),{index:0})
  assert.deepEqual(captionTarget(track,30),{index:2})
  assert.deepEqual(captionTarget([],6.30),{index:0})
  assert.deepEqual(captionTarget(track,NaN),{index:0})
})
