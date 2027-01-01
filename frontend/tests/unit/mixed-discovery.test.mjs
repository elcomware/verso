import test from 'node:test'
import assert from 'node:assert/strict'
import { imageRows, recordingRow, catalogueRows, filterDiscovery } from '../../src/features/media/discoveryIndex.ts'
const image=(id,allowed=true)=>({id,title:id,kind:'Photo',source:'Local images',evidence:'No rights note',preview:'data:image/jpeg;base64,AA==',allowed})
const recording=(extra={})=>({id:'voice-1',created:1000,file:new Blob([new Uint8Array(32)],{type:'audio/wav'}),prompt:'private prompt',credit:'private source note',engine:{id:'local.voice',kind:'voice',model:'Local voice',provider:'Local',licence:'Engine terms',format:'WAV'},...extra})
const release={id:'paper',revision:'a'.repeat(64),version:1,name:'Paper',french:'Papier',origin:'signed',rights:'Catalogue terms',rightsFr:'Conditions',items:[{id:'clip',digest:'b'.repeat(64),name:'Clip',french:'Clip',mime:'video/mp4'}]}
test('Ambiguous image IDs and denied images cannot become openable discovery refs; no byte-only dedup',()=>{
  const rows=imageRows([image('same'),image('same',false),image('other'),image('third'),image('denied',false)])
  assert.deepEqual(rows.map(r=>r.ref.id),['other','third'])
  assert.ok(rows.every(r=>r.owner==='image'&&r.kind==='image'))
})
test('Recording metadata is bounded typed history, never prompt, credit, filename, file bytes or a permission claim',()=>{
  const row=recordingRow(recording(),false,true,true)
  assert.ok(row&&row.owner==='recording'&&row.kind==='audio'&&row.ref.kind==='voice')
  const json=JSON.stringify(row)
  assert.ok(!json.includes('private prompt')&&!json.includes('private source note')&&!json.includes('file'))
  assert.equal(recordingRow(recording(),false,true,false),undefined)
  assert.equal(recordingRow(recording({file:new Blob(['bad'],{type:'image/jpeg'})}),false,true,true),undefined)
  assert.equal(recordingRow(recording({engine:{...recording().engine,licence:''}}),false,true,true),undefined)
})
test('Exact current catalogue metadata validates identity, remains catalogue only, filters actual kinds and owners',()=>{
  const rows=catalogueRows({packs:[release],invalid:false},false)
  assert.equal(rows.length,1)
  assert.deepEqual(rows[0].ref,{revision:release.revision,id:'clip',digest:'b'.repeat(64)})
  assert.equal(rows[0].owner,'catalogue')
  assert.equal(catalogueRows({packs:[{...release,origin:'archive'}]},false).length,0)
  assert.equal(catalogueRows({packs:[release,release]},false).length,0)
  const mixed=[...imageRows([image('other'),image('next')]),recordingRow(recording(),false,true,true),...rows]
  assert.deepEqual(filterDiscovery(mixed,'','','').map(x=>x.owner),['image','recording','catalogue','image'])
  assert.deepEqual(filterDiscovery(mixed,'video','','').map(x=>x.owner),['catalogue'])
  assert.deepEqual(filterDiscovery(mixed,'','recording','voice').map(x=>x.owner),['recording'])
})
