import test from 'node:test'
import assert from 'node:assert/strict'
import {selectOpenProject,rememberOpenProject,readOpenProject} from '../../src/features/projects/projectResume.ts'
const list=[{id:'poster',updated:'2027-01-01'},{id:'video',updated:'2026-12-31'}]
test('resume selected authorized project instead of most recently modified; stale and trashed ids fall back',()=>{
 assert.equal(selectOpenProject(list,[],'video').id,'video')
 assert.equal(selectOpenProject(list,['video'],'video').id,'poster')
 assert.equal(selectOpenProject(list,[],'other-space-id').id,'poster')
 assert.equal(selectOpenProject(list,['video','poster'],'video'),undefined)
})
test('project resume preference is per workspace and tab storage, and optional storage failures are safe',()=>{
 const data=new Map(),storage={setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k)??null}
 rememberOpenProject(storage,'owner/a','video')
 rememberOpenProject(storage,'owner/b','poster')
 assert.equal(readOpenProject(storage,'owner/a'),'video')
 assert.equal(readOpenProject(storage,'owner/b'),'poster')
 assert.equal(readOpenProject(storage,'guest'),undefined)
 const broken={getItem:()=>{throw Error('blocked')},setItem:()=>{throw Error('blocked')}}
 assert.doesNotThrow(()=>rememberOpenProject(broken,'owner/a','video'))
 assert.equal(readOpenProject(broken,'owner/a'),undefined)
})
