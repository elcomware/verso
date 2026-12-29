import { test } from 'node:test'
import assert from 'node:assert/strict'
import { captionFile, parseCaptions, validTrack } from '../../src/features/animation/captions.ts'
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
