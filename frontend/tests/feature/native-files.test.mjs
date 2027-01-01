import test from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync, zipSync } from 'fflate'
import { createProject } from '../../src/features/projects/model.ts'
import { readProject, writingFile } from '../../src/features/projects/verso.ts'
import { newArticle } from '../../src/features/articles/articlePlan.ts'
import { seal, unpack, parseJSON } from '../../src/ports/nativeFiles.ts'
import { restore } from '../../src/features/media/versopack.ts'
import {kitFile,kitCatalog} from '../../src/features/brand/portableKit.ts'
import {neutral,validBrand} from '../../src/features/brand/brand.ts'
import {brandFormat} from '../../src/features/projects/fileFormats.ts'
import { projectInput, envelope } from '../helpers/native.mjs'

const source = createProject()
source.pages[0].layers = [
  { id: 'a', kind: 'text', en: 'Yes', fr: 'Oui', folderId: 'folder', folderName: 'Pair' },
]
source.pages[0].containers = [{ id: 'folder', name: 'Pair' }]
const input = projectInput(source)
const files = unzipSync(input.buffer)
const manifest = parseJSON(files['manifest.json'])
const payload = { 'project.json': files['project.json'] }
const blob = (b) => new Blob([b])
test('open keeps identity, starter and import allocate independent children and preserve folder links', async () => {
  const { project } = await readProject(blob(input.buffer), 'open')
  assert.equal(project.id, source.id)
  assert.deepEqual(project.pages, source.pages)
  for (const intent of ['copy', 'starter']) {
    const { project: copy } = await readProject(blob(input.buffer), intent)
    assert.notEqual(copy.id, source.id)
    assert.notEqual(copy.pages[0].id, source.pages[0].id)
    const [layer] = copy.pages[0].layers
    assert.notEqual(layer.id, 'a')
    assert.notEqual(layer.folderId, 'folder')
    assert.equal(layer.folderId, copy.pages[0].containers[0].id)
  }
})
test('writing .verso preserves article and book identity but not approvals or copy destinations', async () => {
  for (const kind of ['article', 'book']) {
    const doc = newArticle('UTC', 'fr', kind)
    doc.title = 'Aperçu'
    if (kind === 'article') doc.site = 'https://example.org'
    doc.status = 'confirmed'
    for (const b of doc.blocks) b.text = 'Bilingue'
    const file = await writingFile(doc)
    const { info, files } = await unpack(file, 'project')
    assert.equal(info.rights.redistribution, 'verify')
    await assert.rejects(readProject(await seal('project', {...info, rights:{...info.rights, redistribution:'allowed'}},files), 'open'))
    const { article } = await readProject(file, 'open')
    assert.equal(article.id, doc.id)
    assert.equal(article.kind, kind)
    assert.equal(article.status, 'draft')
    const { article: copy } = await readProject(file, 'copy')
    assert.notEqual(copy.id, article.id)
    assert.notEqual(copy.blocks[0].id, article.blocks[0].id)
    assert.equal(copy.site, '')
    await assert.rejects(restore(file))
  }
})
test('reject extension, kind, version, identity, font, missing and tampered inventory', async () => {
  await assert.rejects(readProject(new File([input.buffer], 'wrong.versopack'), 'open'))
  for (const fields of [
    { version: 2 },
    { format: 'verso.pack' },
    { documentKind: 'writing' },
    { projectType: 'video' },
    { projectId: 'other' },
    { fonts: ['Missing Face'] },
    { files: [] },
    { files: [...manifest.files, ...manifest.files] },
    { files: [{ ...manifest.files[0], type: 'image/png' }] },
  ])
    await assert.rejects(readProject(blob(envelope({ ...manifest, ...fields }, payload)), 'open'))
  for (const data of [
    input.buffer.slice(0, -1),
    zipSync({ ...files, 'manifest.sha256': new Uint8Array(64) }),
    zipSync({ ...files, 'project.json': new Uint8Array(20) }),
    zipSync({ ...files, 'extra.json': files['project.json'] }),
  ])
    await assert.rejects(unpack(blob(data), 'project'))
})
test('preflight rejects traversal, symlinks, duplicate names and over-compression', async () => {
  for (const name of ['../a.json', '/a.json', 'a/../b.json', 'C:/a.json', 'a\\b.json'])
    await assert.rejects(unpack(blob(zipSync({ ...files, [name]: files['project.json'] })), 'project'))
  const duplicate = Buffer.from(zipSync({ ...files, 'another.json': files['project.json'] }))
  for (let i = duplicate.indexOf('another.json'); i >= 0; i = duplicate.indexOf('another.json'))
    duplicate.write('project.json', i)
  const link = Buffer.from(input.buffer)
  link.writeUInt32LE(0xa1ff0000, link.indexOf(Buffer.from([80, 75, 1, 2])) + 38)
  for (const data of [
    duplicate,
    link,
    envelope({ format: 'verso.project' }, { 'project.json': new Uint8Array(500000) }),
  ])
    await assert.rejects(unpack(blob(data), 'project'))
})
test('only declared .verso children with matching edition metadata may be nested', async () => {
  const p = {
    starterId: 'fixture',
    path: 'first.verso',
    projectType: manifest.projectType,
    locales: manifest.locales,
  }
  const m = {
    packId: 'fixture',
    packKind: 'starter-projects',
    name: 'Fixture',
    visibility: 'local',
    releaseStatus: 'local',
    catalogs: [],
    projects: [p],
  }
  for (const delta of [
    { projects: [] },
    { projects: [{ ...p, locales: ['fr'] }] },
    { projects: [{ ...p, projectType: 'article' }] },
    { visibility: 'private-elcomware-only' },
    { packKind: 'assets' },
  ]) {
    await assert.rejects(restore(await seal('pack', { ...m, ...delta }, { 'first.verso': input.buffer })))
  }
  await assert.rejects(
    restore(
      await seal('pack', m, {
        'first.verso': new Uint8Array(await (await seal('pack', m, {})).arrayBuffer()),
      }),
    ),
  )
})

test('author a local collection without rewriting the writing source or granting redistribution', async () => {
  const { starterPack } = await import('../../src/features/media/versopack.ts')
  const a = newArticle('UTC', 'en', 'book')
  a.title = 'Field notes'
  for (const block of a.blocks) block.text = 'First chapter'
  const original = await writingFile(a)
  const [pack] = await restore(await starterPack(original))
  assert.equal(pack.manifest.license, 'local-use-only')
  const [s] = pack.manifest.starters
  assert.equal(s.projectType, 'book')
  assert.deepEqual(await pack.blobs.get(s.sha256).arrayBuffer(), await original.arrayBuffer())
  await assert.rejects(starterPack(new Blob(['damaged'])))
})

test('renaming a workspace or passing its key cannot grant private access', async () => {
  const file = projectInput({...source,name:'Elcomware — Private'})
  for (const intent of ['open','starter','copy'])
    await assert.rejects(readProject(blob(file.buffer),intent))
  const pack=await seal('pack',{packId:'elcomware.test',packKind:'starter-projects',name:'Private',
    visibility:'private-elcomware-only',releaseStatus:'candidate-review-required',catalogs:[],
    projects:[{starterId:'elcomware.test',path:'first.verso',projectType:manifest.projectType,locales:manifest.locales}]},
    {'first.verso':file.buffer})
  for (const key of ['Elcomware','owner-test',undefined]) await assert.rejects(restore(pack,key),/Private workspace required/)
})

import {operations,undoStaged} from '../../src/ports/operation.ts'
test('passive inbox checks preserve the picker but expire on navigation or newer input', () => {
  const gate = operations()
  const picker = gate.begin()
  const inbox = gate.begin('observe')
  picker()
  inbox()
  gate.invalidate()
  assert.throws(picker, {name: 'AbortError'})
  assert.throws(inbox, {name: 'AbortError'})
  const late = gate.begin('observe')
  gate.begin()
  assert.throws(late, {name: 'AbortError'})
})
test('deferred work cannot commit on unmount, switch, revocation or supersession',async()=>{
  for(const reason of ['scene','project','workspace','permission','unmount','newer']){
    const gate=operations(),check=gate.begin()
    const read=Promise.withResolvers()
    let committed=false
    const pending=read.promise.then(()=>{check();committed=true})
    if(reason==='newer')gate.begin();else gate.invalidate()
    read.resolve()
    await assert.rejects(pending,{name:'AbortError'})
    assert.equal(committed,false)
  }
})
test('rollback attempts every staged item and distinguishes incomplete recovery',async()=>{
  const cause=new Error('quota')
  let restored=false
  await assert.rejects(undoStaged([async()=>{restored=true},async()=>{throw Error('unplugged')}],cause),/Recovery incomplete/)
  assert.ok(restored)
  await assert.rejects(undoStaged([],cause),e=>e===cause)
})

test('image rights survive captions; unsafe references and unknown permissions fail', async()=>{
  const {validImageSources}=await import('../../src/ports/imageSource.ts')
  const row={working:'b'.repeat(64),digest:'a'.repeat(64),mime:'image/png',size:256,revision:1,source:'Owner',author:'Photographer',license:'Personal',attribution:'Credit',clearance:'relink'}
  assert.ok(validImageSources([row]))
  for(const change of [{digest:'../file'},{revision:0},{size:21<<20},{mime:'image/svg+xml'},{clearance:'public'},{author:'é'.repeat(1025)}])
    assert.equal(validImageSources([{...row,...change}]),false)
})

test('cross-pack discovery uses bilingual tags and license without changing installed rows',async()=>{
 const {catalog}=await import('../../src/features/media/catalog.ts')
 const meta={type:'model',category:'props',names:{en:'Chair',fr:'Chaise'},keywords:{en:['wood'],fr:['bois']}}
 const pack={manifest:{source:'Studio',license:'CC0'},assets:[{meta}]}
 assert.equal(catalog(pack,'10','chaise wood CC0').length,1)
 assert.equal(catalog(pack,'1','chair').length,0)
 assert.equal(pack.assets.length,1)
})

test('real brand pack and project envelopes preserve additional palette colours',async()=>{
  const brand={...neutral,name:'Authored palette',extraSwatches:['#ABCDEF','#123456']}
  const pack=await kitFile({format:brandFormat,brand})
  const recovered=await kitCatalog(new File([pack],'palette.versopack'),'brand')
  assert.ok(validBrand(recovered.brand))
  assert.deepEqual(recovered.brand,brand)
  const source=createProject(brand)
  const encoded=projectInput(source)
  const {project:opened}=await readProject(new Blob([encoded.buffer]),'open')
  const {project:copy}=await readProject(new Blob([encoded.buffer]),'copy')
  assert.deepEqual(opened.pages[0].brand,brand)
  assert.deepEqual(copy.pages[0].brand,brand)
  assert.notEqual(copy.id,source.id)
  const bad=createProject({...brand,extraSwatches:['#ABCDEF','#abcdef']})
  await assert.rejects(readProject(new Blob([projectInput(bad).buffer]),'open'))
})
