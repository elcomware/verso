import assert from 'node:assert/strict'
import test from 'node:test'
import { photoShelfGroups, nextPhotoRecent, recentPhotoKey } from '../../src/features/editor/photoShelfGroups.ts'
const known=['facade','chair','arch','hero']
test('Shelf exposes only real collections and permitted included photo ids',()=>{
 const groups=photoShelfGroups(known,['hero','unavailable','hero','chair'],[
  {id:'editorial',name:'Editorial picks',items:['upload-private','facade','chair','facade']},
  {id:'private-only',name:'Private uploads',items:['upload-private']},
  {id:'invalid',name:'Bad',items:[null,42]},
  {id:'duplicate',name:'A',items:['arch']},{id:'duplicate',name:'B',items:['hero']},
 ])
 assert.deepEqual(groups.recent,['hero','chair'])
 assert.deepEqual(groups.collections,[{id:'editorial',name:'Editorial picks',items:['facade','chair']}])
 const denied=photoShelfGroups(['arch'],['hero','chair'],[{id:'a',name:'Secret',items:['chair']}])
 assert.deepEqual(denied,{recent:[],collections:[]})
})
test('Recent is bounded, deduplicated, ID-only and not a permission grant',()=>{
 assert.deepEqual(nextPhotoRecent(['hero','chair','invalid','facade','hero'],'chair',known),['chair','hero','facade'])
 assert.deepEqual(nextPhotoRecent(['hero'],'foreign',known),['hero'])
 const many=Array.from({length:50},(_,i)=>'a'+i)
 assert.equal(nextPhotoRecent(many,'a49',many).length,15)
 assert.equal(recentPhotoKey(''),undefined)
 assert.notEqual(recentPhotoKey('private-a'),recentPhotoKey('private-b'))
})
