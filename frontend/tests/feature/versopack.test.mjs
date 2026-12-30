import {versopack} from '../helpers/native.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { zipSync, strToU8 } from 'fflate'
import { readPack, writePack, hash } from '../../src/features/media/versopack.ts'

const bytes = strToU8('{"ink":"#111111","paper":"#ffffff","accent":"#abcd00"}')
const sha256 = await hash(bytes)
const item = {
  id: 'ink',
  type: 'palette',
  mime: 'application/json',
  file: 'colors.json',
  sha256,
  names: { en: 'Ink', fr: 'Encre' },
  keywords: { en: ['blue'], fr: ['bleu'] },
  dependencies: [],
  category: 'Print',
}
const pack = {
  schema: 1,
  id: 'atelier',
  version: 1,
  source: 'Original',
  license: 'CC0-1.0',
  plan: 'free',
  assets: [item],
}
function fixture(assets = [item], data = bytes, fields = {}) {
  return new Blob([versopack({...pack,assets,...fields},{'colors.json':data})])
}
test('portable pack preserves exact bytes, bilingual names and editable recipes', async () => {
  const a = await readPack(fixture())
  assert.equal(a.assets[0].recipe.ink, '#111111')
  const b = await readPack(await writePack(a))
  assert.deepEqual(b.manifest, a.manifest)
  assert.equal(b.assets[0].meta.names.fr, 'Encre')
})
test('reject damaged, duplicate, cyclic, unresolved, unsafe and unsupported data', async () => {
  for (const file of [
    fixture([item, item]),
    fixture([{ ...item, dependencies: ['missing'] }]),
    fixture([{ ...item, dependencies: ['ink'] }]),
    fixture([{ ...item, file: '../colors.json' }]),
    fixture([item], strToU8('oops')),
    fixture([item], bytes, { schema: 2 }),
    fixture([item], bytes, { plan: 'premium' }),
    fixture([{ ...item, mime: 'image/jpeg' }]),
    fixture([{ ...item, names: { en: 'x' } }]),
  ])
    await assert.rejects(readPack(file))
})
test('restricted packs are local only', async () => {
  const a = await readPack(fixture([item], bytes, { license: 'Review' }))
  await assert.rejects(writePack(a))
})
test('library round trip refuses missing blobs and corrupted archives', async () => {
  const { backup, restore } = await import('../../src/features/media/versopack.ts')
  const pack = await readPack(fixture())
  const file = await backup([pack])
  assert.deepEqual((await restore(file))[0].manifest, pack.manifest)
  await assert.rejects(restore(file.slice(0, -12)))
  pack.blobs.clear()
  await assert.rejects(backup([pack]))
})
test('snake-case handoff remains local even when its metadata claims commercial use', async () => {
  const m = {
    pack_id: 'local',
    name_en: 'Original',
    license: 'commercial',
    assets: [
      {
        asset_id: 'pair',
        asset_type: 'typography',
        mime_type: 'application/json',
        category: 'Type',
        files: { source: 'pair.json' },
        name_en: 'Pair',
        name_fr: 'Paire',
        editable_properties: ['font'],
      },
    ],
  }
  const file=new Blob([versopack(m,{'pair.json':strToU8('{"font":"Inter","heading":"DM"}')})])
  const pack = await readPack(file)
  assert.equal(pack.assets[0].recipe.heading, 'DM')
  await assert.rejects(writePack(pack))
})
test('reject traversal, excessive expansion and undeclared payloads', async () => {
  for (const [name, data] of [
    ['../x', bytes],
    ['extra.js', bytes],
    ['huge', new Uint8Array(500000)],
  ]) {
    await assert.rejects(
      readPack(
        new Blob([
          zipSync({
            'manifest.json': strToU8(JSON.stringify(pack)),
            'colors.json': bytes,
            [name]: data,
          }),
        ]),
      ),
    )
  }
})
test('invalid nested metadata and disguised file types cannot be re-exported', async () => {
  for (const delta of [
    { names: { ...item.names, other: 'invalid' } },
    { durationMs: -1 },
    { width: 'no' },
    { thumbnail: false },
    { dependencies: ['ink', 'ink'] },
    { type: 'script' },
  ])
    await assert.rejects(readPack(fixture([{ ...item, ...delta }])))
})

test('documented authoring example installs with exact recipe hashes', async()=>{
  const {readFileSync}=await import('node:fs')
  const files=['palette.json','typography.json']
  const bytes=versopack(JSON.parse(readFileSync('../assets/schemas/example/manifest.json')),Object.fromEntries(files.map(name=>[name,readFileSync('../assets/schemas/example/'+name)])))
  const pack=await readPack(new Blob([bytes]))
  assert.equal(pack.assets[0].recipe.accent,'#fe6739')
  assert.equal(pack.assets[1].recipe.heading,'Fraunces')
})
test('motion components retain actions and reject unknown executable fields',async()=>{
 const parts=[{kind:'action',motion:{interactionType:'draw_trace',paths:['M0 0L99 99'],drawDuration:800}},{kind:'stage',stage:{setting:'studio',pip:'wave',pipMood:'happy',move:'orbit'}}]
 async function read(parts){
  const data=strToU8(JSON.stringify({schema:1,parts}))
  return readPack(fixture([{...item,type:'component',sha256:await hash(data)}],data))
 }
 const copy=await readPack(await writePack(await read(parts)))
 assert.deepEqual(copy.assets[0].component.parts,parts)
 await assert.rejects(read([{...parts[0],script:'run'}]))
 await assert.rejects(read([{kind:'action',motion:{poses:[]}}]))
})
test('textured GLB stays binary and a static object is not advertised as animated', async()=>{
 const {readFileSync}=await import('node:fs')
 const data=new Uint8Array(readFileSync('tests/fixtures/growth.glb'))
 const model={...item,file:'meter.glb',mime:'model/gltf-binary',type:'model',sha256:await hash(data)}
 const file=new Blob([versopack({...pack,assets:[model]},{'meter.glb':data})])
 const copy=await readPack(await writePack(await readPack(file)))
 assert.deepEqual(copy.assets[0].capabilities,['place','orbit'])
 assert.deepEqual(new Uint8Array(await copy.blobs.get(model.sha256).arrayBuffer()),data)
})

test('workshop sample installs native framing, transition and draw action without redistribution', async () => {
  const {readFileSync} = await import('node:fs')
  const read = file => readFileSync('../assets/schemas/motion/' + file)
  const catalog = JSON.parse(read('manifest.json'))
  const payload = Object.fromEntries(catalog.assets.map(({file}) => [file,read(file)]))
  const pack = await readPack(new Blob([versopack(catalog,payload)]))
  assert.equal(pack.assets[0].component.parts[0].stage.frame, 'left')
  assert.equal(pack.assets[0].component.parts[1].dissolve, 0.35)
  assert.equal(pack.assets[1].component.parts[0].motion.drawDuration, 850)
  await assert.rejects(writePack(pack))
})
