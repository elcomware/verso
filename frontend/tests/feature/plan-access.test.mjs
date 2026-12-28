import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compileAccess, editorMatrix, packLicences, permitted, packNames, componentPacks } from '../../src/features/plans/buildAccess.ts'
import { plans, includesPlan } from '../../src/features/plans/plans.ts'

const tracked=JSON.parse(readFileSync(new URL('../../../features.json',import.meta.url))).planAccess
const rules=compileAccess({...tracked,agent:['ultimate','max'], 'pack.Sunday fellowship':['free','ultimate'],
  'pack.Business briefing':[], 'tool.graphics':['mini','max'], books:['ultimate']})

test('build scopes can be non-monotonic and changed in the next release',()=>{
  assert.deepEqual(rules.agent,['max','ultimate'])
  assert.deepEqual(plans.map(p=>permitted(p,'agent',true,undefined,rules)),[false,false,true,true])
  assert.deepEqual(plans.map(p=>permitted(p,'tool.graphics',false,undefined,rules)),[false,true,true,false])
  assert.deepEqual(plans.map(p=>permitted(p,'pack.Sunday fellowship',false,undefined,rules)),[true,false,false,true])
  assert.ok(plans.every(p=>!permitted(p,'pack.Business briefing',true,undefined,rules)))
  const next=compileAccess({...tracked,agent:['free','mini','max','ultimate']})
  assert.ok(plans.every(p=>permitted(p,'agent',false,undefined,next)))
  assert.equal(packNames.length,15)
  assert.equal(new Set(packNames).size,15)
})

test('the release can remove hosted grants without widening or mutating owner rules',()=>{
  const owner={max:{'tool.graphics':0,'pack.Product pulse':1,'pack.Summit series':1},
    ultimate:{agent:0,'pack.Product pulse':1,'pack.Summit series':1,'pack.Sunday fellowship':0}}
  const matrix=editorMatrix(owner,rules)
  assert.equal(matrix.max['pack.Sunday fellowship'],0)
  assert.equal(matrix.ultimate['pack.Sunday fellowship'],0)
  assert.equal(matrix.ultimate['pack.Business briefing'],0)
  assert.equal(matrix.max['pack.Product pulse'],1)
  assert.equal(permitted('Max','tool.graphics',true,matrix,rules),false)
  assert.equal(permitted('Max','agent',true,matrix,rules),true)
  assert.equal(permitted('Ultimate','agent',true,matrix,rules),false)
  assert.equal(permitted('Free','agent',true,matrix,rules),false)
  assert.equal(owner.max['pack.Sunday fellowship'],undefined)
  assert.equal(editorMatrix(owner,{}).max['pack.Business briefing'],1)
  assert.equal(editorMatrix(owner,{}).max['pack.Sunday fellowship'],1)
})

test('legacy purchases cover both editions only on a legacy host and within release limits',()=>{
  const parent='pack.Product pulse', child='pack.Business briefing'
  const legacy={free:{[parent]:0}}
  const current={free:{[parent]:0,[child]:0}}
  const receipts={[parent]:'2030-01-01'}
  assert.equal(packLicences('Free',legacy,receipts,{})[child],receipts[parent])
  assert.equal(packLicences('Free',current,receipts,{})[child],undefined)
  assert.equal(packLicences('Free',legacy,receipts,rules)[child],undefined)
  assert.equal(receipts[child],undefined)
})

test('missing switches, invalid names, unrecognised products and duplicate tiers fail compilation',()=>{
  for(const bad of [null, {}, [], {...tracked,extra:[]}, {...tracked,'pack.Studio collection':['max']},
    ...[true,0,null,['free','free'],['Ultra'],['pro'],['Max']].map(agent=>({...tracked,agent}))]){
    assert.throws(()=>compileAccess(bad))
  }
  const swapped={...tracked,unknown:[]}
  delete swapped.agent
  assert.throws(()=>compileAccess(swapped))
})

test('component packs have separate switches and never inherit older industry purchases',()=>{
  const tiers = {
    'Violet Grid': [false,true,true,true],
    'Coral Noir': [false,false,true,true],
    'Process Studio': [false,false,false,true],
  }
  assert.deepEqual(Object.keys(componentPacks),Object.keys(tiers))
  const old = editorMatrix({free:{'pack.Studio collection':1}, ultimate:{'pack.The ritual':1}})
  const licences = packLicences('Free',old,{'pack.The ritual':'2030-01-01'})
  for(const [name,minimum] of Object.entries(componentPacks)){
    const key='pack.'+name
    assert.equal(tracked[key],'policy')
    assert.deepEqual(plans.map(plan=>permitted(plan,key,includesPlan(plan,minimum))),tiers[name])
    assert.equal(permitted('Ultimate',key,true,old),false)
    assert.equal(licences[key],undefined)
    const restricted=compileAccess({...tracked,[key]:['mini','ultimate']})
    assert.equal(permitted('Max',key,true,{max:{[key]:1}},restricted),false)
    assert.equal(permitted('Mini',key,false,{mini:{[key]:1}},restricted),true)
    assert.equal(permitted('Ultimate',key,true,{ultimate:{[key]:0}},restricted),false)
    const missing={...tracked}
    delete missing[key]
    assert.throws(()=>compileAccess(missing))
  }
})
