import test from 'node:test'
import assert from 'node:assert/strict'
import {parseWorkspaceFiles} from '../../src/features/workspace/workspaceFileUsage.ts'
const measurement={database:1160,library:240,cache:35,recovery:70,packs:140,exports:50,total:1695,files:11,skippedLinks:1,complete:true}
test('native measured file lengths must sum exactly and preserve explicit partial scope',()=>{
 assert.deepEqual(parseWorkspaceFiles(measurement),measurement)
 assert.deepEqual(parseWorkspaceFiles({...measurement,complete:false}),{...measurement,complete:false})
})
test('invalid native measurements cannot create plausible-looking totals',()=>{
 for(const altered of [null,{}, {...measurement,total:1696},{...measurement,database:-1},{...measurement,exports:1.5},{...measurement,skippedLinks:-1},{...measurement,complete:'yes'},{...measurement,total:Infinity}]){
  assert.equal(parseWorkspaceFiles(altered),undefined)
 }
})
