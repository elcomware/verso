import assert from 'node:assert/strict'
import test from 'node:test'
import {deliveryDestination} from '../../src/features/planner/deliveryDestination.ts'

const base={channel:'linkedin',account:'',auto:false}
test('Manual targets label the exact local destination, not connected provider authority',()=>{
  const target={id:'a',channel:'linkedin',name:'Atelier',handle:'@atelier',kind:'page'}
  assert.deepEqual(deliveryDestination({...base,target},false),{
    network:'LinkedIn',identity:'@atelier',summary:'LinkedIn · @atelier',provenance:'Local profile label · Manual handoff'})
  assert.equal(deliveryDestination({...base,target:{...target,name:'Studio visits'}},false).summary,'LinkedIn · Studio visits · @atelier')
  assert.equal(deliveryDestination({...base,target},true).provenance,'Profil local · Publication manuelle')
  assert.equal(deliveryDestination({...base,target:{...target,channel:'facebook'}},false).identity,'No saved profile')
})
test('Only automatic delivery can describe a saved provider account, not current connection',()=>{
  const target={id:'a',channel:'linkedin',name:'Other studio',handle:'@other',kind:'page'}
  const item=deliveryDestination({...base,auto:true,account:'urn:li:organization:242',target},false)
  assert.equal(item.summary,'LinkedIn · urn:li:organization:242')
  assert.equal(item.provenance,'Saved provider account')
  assert.equal(deliveryDestination({...base,auto:true},false).identity,'No saved account')
  assert.equal(deliveryDestination({...base,auto:true},false).provenance,'Automatic delivery')
  assert.equal(deliveryDestination({...base,account:'legacy manual label'},false).provenance,'Manual handoff')
})
test('Unassigned manual, article and illustrative examples remain distinct',()=>{
  assert.deepEqual(deliveryDestination(base,false),{
    network:'LinkedIn',identity:'No saved profile',summary:'LinkedIn · No saved profile',provenance:'Manual handoff'})
  assert.equal(deliveryDestination({...base,channel:'article',article:'a',account:'WordPress'},false).summary,'Article · WordPress')
  assert.equal(deliveryDestination({...base,channel:'article',article:'a',account:'WordPress'},true).provenance,'Destination éditoriale')
  assert.equal(deliveryDestination({...base,example:'coast',account:'Example'},false).provenance,'Illustrative example')
})
