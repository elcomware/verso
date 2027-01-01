import assert from 'node:assert/strict'
import test from 'node:test'
import { photoTargets, replaceBrandPhotos, candidateKeys } from '../../src/features/brand/brandPhotoPlan.ts'
const old='photo.studio-facade',next='photo.studio-chair'
const proof=new Map([[old,{photo:'original-pixels',working:'old-hash'}],[next,{photo:'replacement-pixels',working:'new-hash'}]])
const layer=(id,extra={})=>({id,kind:'image',libraryItem:old,photo:'original-pixels',x:.2,w:.5,photoFit:'fill',cropX:.24,zoom:120,...extra})
const doc={pages:[
 {id:'a',layers:[layer('open'),layer('locked',{locked:true}),layer('hidden',{hidden:true}),layer('grouped',{folderId:'g'}),layer('uncertain',{photo:'wrong'}),layer('pack',{libraryPack:'Violet Grid'}),layer('private',{libraryItem:undefined})]},
 {id:'b',layers:[layer('second')]},
 {id:'c',ownTheme:true,layers:[layer('custom')]},
 {id:'d',layers:[layer('brand-protected'),{id:'wordmark',kind:'brand',locked:true}]},
]}
const scope={all:true,preserve:true,index:0}
test('Only current, verified ungrouped visible unlocked photo pixels qualify in selected scope',()=>{
 assert.deepEqual(candidateKeys(doc,scope),[old])
 assert.deepEqual(photoTargets(doc,scope,proof).map(t=>[t.pageId,t.layerId]),[['a','open'],['b','second']])
 assert.deepEqual(photoTargets(doc,{...scope,all:false},proof).map(t=>t.layerId),['open'])
 assert.deepEqual(photoTargets({...doc,imageSources:[{working:'old-hash'}]},scope,proof),[])
 assert.deepEqual(photoTargets(doc,scope,new Map()),[])
})
test('Explicit replacements preserve frame and unselected source, reset crop, reject stale/duplicate or new private source',()=>{
 const targets=photoTargets(doc,scope,proof)
 const plan={source:next,targets:[targets[0]]}
 const out=replaceBrandPhotos(doc,doc.pages,scope,proof,plan)
 assert.deepEqual(out[0].layers[0],{id:'open',kind:'image',libraryItem:next,photo:'replacement-pixels',x:.2,w:.5,photoFit:'fill'})
 assert.deepEqual(out[0].layers.slice(1),doc.pages[0].layers.slice(1))
 assert.equal(out[1],doc.pages[1]);assert.equal(doc.pages[0].layers[0].photo,'original-pixels')
 assert.throws(()=>replaceBrandPhotos(doc,doc.pages,scope,proof,{...plan,targets:[targets[0],targets[0]]}))
 assert.throws(()=>replaceBrandPhotos(doc,doc.pages,scope,proof,{...plan,targets:[{...targets[0],layerId:'uncertain'}]}))
 assert.throws(()=>replaceBrandPhotos({...doc,imageSources:[{working:'new-hash'}]},doc.pages,scope,proof,plan))
 assert.throws(()=>replaceBrandPhotos(doc,doc.pages,{...scope,index:1,all:false},proof,plan))
})
