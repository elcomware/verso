import test from 'node:test'
import assert from 'node:assert/strict'
import {planChange,checkReview} from '../../src/features/campaign/plan.ts'

const before={id:'school',revision:7,facts:[{id:'open_day',kind:'date',date:'2027-02-12'},{id:'message',kind:'message',en:'Welcome',fr:'Bienvenue'}]}
const after={...before,revision:8,facts:[{...before.facts[0],date:'2027-02-19'},before.facts[1]]}
const link={id:'poster',factId:'open_day',projectId:'poster',projectRevision:2,sourceRevision:7,format:'poster',unitId:'page',field:'title',locale:'en',size:{width:1080,height:1350},override:false}
const local={...link,id:'local',override:true,locale:'fr',size:{width:1080,height:1080}}
const video={...link,id:'video',projectId:'video',format:'video',field:'narration'}
const frozen={...video,id:'sent',frozenReleaseId:'release_1'}
const stale={...link,id:'stale',sourceRevision:6}
const unchanged={...link,id:'message',factId:'message'}

test('date correction proposes review, preserves local size override and frozen historic release',()=>{
 const links=[link,local,video,frozen,stale,unchanged],snapshot=JSON.stringify({before,after,links})
 const p=planChange(before,after,links)
 assert.deepEqual(p.map(v=>v.state),['review','override','review','frozen','conflict'])
 assert.deepEqual(p.map(v=>v.reapprovalRequired),[true,false,true,false,true])
 assert.ok(p.every(v=>v.before==='2027-02-12'&&v.after==='2027-02-19'))
 assert.equal(JSON.stringify({before,after,links}),snapshot)
 checkReview(p[0],8,2)
 for(const [v,s,r] of [[p[0],9,2],[p[0],8,3],[p[1],8,2],[p[3],8,2],[p[4],8,2]])assert.throws(()=>checkReview(v,s,r),/review again/)
 assert.throws(()=>planChange(before,{...after,revision:9},links),/review again/)
 assert.throws(()=>planChange(before,{...after,facts:[{...after.facts[0],date:'2027-02-30'},after.facts[1]]},links),/invalid/)
 assert.throws(()=>planChange(before,after,[...links,link]),/invalid/)
})
test('edited French message does not propose English change; reject invalid scope or structural migration',()=>{
 const a={...after,facts:[before.facts[0],{...before.facts[1],fr:'Salut'}]}
 const l={...unchanged,id:'article',format:'article',field:'body',size:undefined},r={...l,id:'fr',locale:'fr'}
 assert.deepEqual(planChange(before,a,[l,r]).map(v=>v.linkId),['fr'])
 for(const v of [{...r,field:'narration'},{...r,size:{width:100,height:100}},{...r,locale:'xx'}, {...r,sourceRevision:9},{...r,override:'yes'}])assert.throws(()=>planChange(before,a,[v]),/invalid/)
 assert.throws(()=>planChange(before,{...a,facts:[a.facts[0],{...a.facts[1],id:'new'}]},[l,r]),/invalid/)
})
