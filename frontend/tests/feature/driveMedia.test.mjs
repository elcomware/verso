import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { slots, readMix } from '../../src/features/video/audioMix.ts'

const code = await build({
  entryPoints: [fileURLToPath(new URL('../../src/features/drive/driveMedia.ts', import.meta.url))],
  bundle: true, format: 'esm', write: false,
  define: { 'import.meta.url': JSON.stringify(import.meta.url) },
})
const { mediaInventory, hasMedia } = await import(
  'data:text/javascript;base64,' + Buffer.from(code.outputFiles[0].text).toString('base64'))

function sample() {
  const project = { pages: [0, 3].map(start => ({ timing: { start, source: { asset: 'clip' } } })) }
  const media = {
    version: 1,
    clips: [{ asset: 'clip', type: 'video/mp4', name: 'Lomé.mp4', size: 200e6, digest: '0'.repeat(64) }],
    tracks: slots.map((slot, start) => ({
      slot, type: 'audio/wav', name: slot + '.wav', size: 50 << 20, digest: 'a'.repeat(64),
      mix: readMix({ gain: 0.5, approved: true, muted: start === 0, start, trimEnd: 1.2, fadeIn: 0.2 }, 60),
    })),
  }
  return { project, media }
}

test('Drive keeps 12 independent mixes and two cuts while sharing identical originals', () => {
  const { project, media } = sample()
  const before = structuredClone(media)
  const files = mediaInventory(project, media)
  assert.equal(hasMedia(media), true)
  assert.equal(media.tracks.length, 12)
  assert.equal(files.size, 2)
  assert.deepEqual(files.get('a'.repeat(64)), { size: 50 << 20, type: 'audio/wav' })
  assert.deepEqual(media, before)
  const empty = { version: 1, clips: [], tracks: [] }
  assert.equal(hasMedia(empty), false)
  assert.equal(mediaInventory({ pages: [{}] }, empty).size, 0)
  assert.throws(() => mediaInventory(project, empty))
})

test('Drive rejects missing, ambiguous and unapproved originals before any transfer', () => {
  for (const change of [
    m => { m.version = 2 },
    m => { m.clips[0].asset = 'unused' },
    m => { m.clips[0].size++ },
    m => { m.clips.push(m.clips[0]) },
    m => { m.clips[0].digest = 'bad' },
    m => { m.clips[0].type = 'image/jpeg' },
    m => { m.tracks.push(m.tracks[0]) },
    m => { m.tracks[1].slot = 'soundtrack' },
    m => { m.tracks[1].slot = 'wrong' },
    m => { m.tracks[0].name = '../test.wav' },
    m => { m.tracks[0].size-- },
    m => { m.tracks[0].size++ },
    m => { m.tracks[0].type = 'audio/mp4' },
    m => { m.tracks[0].url = 'file:///example' },
    m => { m.tracks[0].mix.approved = false },
    m => { delete m.tracks[0].mix.fadeIn },
    m => { m.tracks[0].mix.fadeOut = -1 },
    m => { m.tracks[0].mix.trimStart = 1199 },
  ]) {
    const { project, media } = sample()
    change(media)
    assert.throws(() => mediaInventory(project, media), String(change))
  }
})

test('Drive inventory keeps long mixed tracks and 150 distinct scene originals', () => {
  const { project, media } = sample()
  project.pages = Array.from({length:150}, (_, i) => ({timing:{source:{asset:'clip-'+i}}}))
  media.clips = project.pages.map((p,i) => ({
    ...media.clips[0],asset:p.timing.source.asset,size:2000,digest:String(i).padStart(64,'0'),
  }))
  for (const track of media.tracks) Object.assign(track,{
    size: 44+20*60*48000*4, mix:{...track.mix,start:901,trimStart:847,trimEnd:20},
  })
  assert.equal(mediaInventory(project,media).size,151)
  media.tracks[0].mix.start=1201
  assert.throws(() => mediaInventory(project,media))
})

test('Drive v2 requires one exact original per distinct model and keeps v1 clip-only',()=>{
 const id='b'.repeat(64)
 const p={pages:[1,2].map(()=>({timing:{model:{asset:id}}}))}
 const row={asset:id,digest:id,type:'model/gltf-binary',name:'asset.glb',size:42}
 const m={version:2,clips:[],tracks:[],models:[row]}
 assert.equal(mediaInventory(p,m).size,1)
 assert.ok(hasMedia(m))
 for(const models of [[],[row,row],[{...row,type:'video/mp4'}],[{...row,digest:'0'.repeat(64)}],[{...row,size:33<<20}]])
   assert.throws(()=>mediaInventory(p,{...m,models}))
 assert.throws(()=>mediaInventory(p,{version:1,clips:[],tracks:[]}))
})

test('Drive packages reject private titles and photo originals the manifest cannot deliver', () => {
  const { project, media } = sample()
  assert.throws(() => mediaInventory({ ...project, name: 'Elcomware — internal' }, media))
  const imageSources = [{ clearance: 'confirmed' }]
  assert.throws(() => mediaInventory({ ...project, imageSources }, media))
})
