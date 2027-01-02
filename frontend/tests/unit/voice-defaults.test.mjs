import test from 'node:test'
import assert from 'node:assert/strict'
import {parseVoiceDefaults,paceForLanguage,mergeVoiceDefaults,naturalPace,replacePronunciation} from '../../src/features/ai/voiceDefaults.ts'
test('legacy shared pronunciation is preserved but independent language edits cannot replace each other',()=>{
 const legacy={comma:100,sentence:600,line:0,speed:.9,say:[{word:'Verso',as:'Legacy'}]}
 let state=parseVoiceDefaults(JSON.stringify(legacy))
 assert.deepEqual(paceForLanguage(state,'fr'),legacy)
 assert.deepEqual(paceForLanguage(state,'en'),legacy)
 const en={...paceForLanguage(state,'en'),say:[{word:'Verso',as:'Ver so'}]}
 state=mergeVoiceDefaults(state,'en',en)
 const fr={...paceForLanguage(state,'fr'),say:[{word:'Verso',as:'Vair so'}]}
 state=mergeVoiceDefaults(state,'fr',fr)
 const restored=parseVoiceDefaults(JSON.stringify(state))
 assert.deepEqual(paceForLanguage(restored,'en').say,en.say)
 assert.deepEqual(paceForLanguage(restored,'fr').say,fr.say)
 const removed=mergeVoiceDefaults(restored,'en',{...en,say:[]})
 assert.deepEqual(paceForLanguage(removed,'en').say,[])
 assert.deepEqual(paceForLanguage(removed,'fr').say,fr.say)
})
test('timing stays shared, language rules are independent and returned copies are isolated',()=>{
 let state=parseVoiceDefaults(null)
 state=mergeVoiceDefaults(state,'en',{...naturalPace,comma:400,say:[{word:'Verso',as:'Ver so'}]})
 const fr=paceForLanguage(state,'fr');assert.equal(fr.comma,400);assert.deepEqual(fr.say,[])
 fr.say.push({word:'Other',as:'not saved'})
 assert.deepEqual(paceForLanguage(state,'fr').say,[])
 assert.deepEqual(paceForLanguage(state,'en').say,[{word:'Verso',as:'Ver so'}])
})
test('malformed stored entries cannot poison valid language rules or timing',()=>{
 const state=parseVoiceDefaults(JSON.stringify({schema:2,timing:{speed:99,comma:-1,sentence:700,line:0},
  rules:{en:[{word:' Verso ',as:'Ver so'},{word:'VERSO',as:'Ver soh'},{word:'x',as:''},null],fr:[{word:'Verso',as:'Vair so'}]}}))
 assert.equal(paceForLanguage(state,'en').speed,1)
 assert.deepEqual(paceForLanguage(state,'en').say,[{word:'VERSO',as:'Ver soh'}])
 assert.deepEqual(paceForLanguage(state,'fr').say,[{word:'Verso',as:'Vair so'}])
 assert.deepEqual(replacePronunciation([{word:'ÉCOLE',as:'a'}],{word:'école',as:'b'},'fr'),[{word:'école',as:'b'}])
})
