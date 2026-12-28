import assert from 'node:assert/strict'
import test from 'node:test'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { build } from 'vite'
import { audioAssets } from '../../tooling/audioAssets.mjs'
import { level, readMix, trackSegment } from '../../src/features/video/audioMix.ts'

test('Legacy controls remain editable and unknown sources require permission', () => {
  const legacy = { gain: 0.5, muted: false }
  const mix = readMix(legacy, 1)
  assert.equal(mix.approved, false)
  assert.equal(mix.gain, 0.5)
  for (const bad of [
    { gain: 2 },
    { approved: 'yes' },
    { muted: 1 },
    { trimStart: 0.9, trimEnd: 0.1 },
    { fadeOut: Infinity },
    { fadeIn: -1 },
  ])
    assert.throws(() => readMix({ ...legacy, ...bad }, 1))
})

test('Trim, offset and shortened fades use the same envelope on seek and export', () => {
  const track = {
    ...readMix({ gain: 1, muted: false, start: 1, trimStart: 1, trimEnd: 2, fadeIn: 1, fadeOut: 1 }, 6),
    buffer: { duration: 6 },
  }
  const cut = trackSegment(track, 8)
  assert.deepEqual([cut.source, cut.at, cut.end], [1, 1, 4])
  assert.deepEqual(
    [0, 1, 1.5, 2.5, 3.75, 4, 5].map((t) => level(cut, t)),
    [0, 0, 0.5, 1, 0.25, 0, 0],
  )
  const short = trackSegment(track, 2)
  assert.deepEqual(
    [1.25, 1.5, 1.75].map((t) => level(short, t)),
    [0.5, 1, 0.5],
  )
  assert.equal(trackSegment(track, 1), undefined)
})

test('Production build excludes unapproved public, imported and embedded recordings', async () => {
  const root = await mkdtemp(join(tmpdir(), 'studio-recording-'))
  const target = join(root, 'index.html')
  const bundle = () =>
    build({ root, configFile: false, logLevel: 'silent', plugins: [audioAssets()], build: { write: false } })
  try {
    await mkdir(join(root, 'public'))
    await writeFile(target, '<p>Ready</p>')
    await bundle()
    const wav = join(root, 'public', 'Shoreline.WAV')
    await writeFile(wav, Buffer.alloc(44))
    await assert.rejects(bundle, /Unapproved audio/)
    await rm(wav)
    await writeFile(join(root, 'upload.mp3'), Buffer.alloc(1))
    await writeFile(
      target,
      '<script type="module">import clip from "./upload.mp3?url"; console.log(clip)</script>',
    )
    await assert.rejects(bundle, /Unapproved audio/)
    await writeFile(target, '<audio src="data:audio/wav;base64,AA=="></audio>')
    await assert.rejects(bundle, /Unapproved embedded audio/)
  } finally {
    await rm(root, { force: true, recursive: true })
  }
})
