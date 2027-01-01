import {test} from 'node:test'
import assert from 'node:assert/strict'
import {voiceCatalogue,voiceDisplayName} from '../../src/features/ai/voiceCatalogue.ts'
const kokoro={id:'kokoro',family:'Kokoro',installed:false},piper={id:'siwis',family:'Piper',installed:true}
const heart={id:'heart',pack:'kokoro',name:'Heart',language:'en-US',gender:'female'}
const siwisK={id:'siwis-k',pack:'kokoro',name:'Siwis',language:'fr-FR',gender:'female'}
const siwisP={id:'siwis-p',pack:'siwis',name:'Siwis',language:'fr-FR',gender:'female'}
const state={packs:[kokoro,piper],voices:[heart,siwisK,siwisP],job:null}
test('filter real voices by multilingual name, region, provider and language; disambiguate shared name',()=>{
  assert.deepEqual(voiceCatalogue(state,'all','').map(g=>g.pack.id),['siwis','kokoro'])
  assert.deepEqual(voiceCatalogue(state,'fr','siwis').map(g=>g.list.map(v=>v.id)),[['siwis-p'],['siwis-k']])
  assert.deepEqual(voiceCatalogue(state,'all','PIPER féminin').flatMap(g=>g.list.map(v=>v.id)),['siwis-p'])
  assert.deepEqual(voiceCatalogue(state,'en','américain').flatMap(g=>g.list.map(v=>v.id)),['heart'])
  assert.equal(voiceCatalogue(state,'en','heart')[0].all.length,2,'pack totals never become filtered counts')
  assert.deepEqual(voiceCatalogue(state,'en','Siwis'),[])
  assert.deepEqual(voiceCatalogue(state,'all','male'),[],'A male-gender query must not match female as a substring')
  assert.equal(voiceDisplayName(state,siwisK,kokoro),'Siwis · Kokoro')
  assert.equal(voiceDisplayName(state,siwisP,piper),'Siwis · Piper')
  assert.equal(voiceDisplayName(state,heart,kokoro),'Heart')
})
test('an actual running download remains visible regardless of language or search',()=>{
  const running={...state,job:{pack:'kokoro',state:'running'}}
  const groups=voiceCatalogue(running,'fr','Piper')
  assert.deepEqual(groups.map(g=>[g.pack.id,g.list.length,g.running]),[['kokoro',0,true],['siwis',1,false]])
  assert.equal(voiceCatalogue(running,'en','not found')[0].running,true)
  assert.deepEqual(voiceCatalogue(undefined,'all',''),[])
})
