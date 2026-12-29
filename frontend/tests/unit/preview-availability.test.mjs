import test from 'node:test'
import assert from 'node:assert/strict'
import { availabilityLabel } from '../../src/features/plans/previewAvailability.ts'
import { plans } from '../../src/features/plans/plans.ts'

test('Preview availability follows exact plan assignments in both languages',()=>{
  assert.equal(availabilityLabel(plans,false),'Free')
  assert.equal(availabilityLabel(plans,true),'Gratuit')
  assert.equal(availabilityLabel(['Mini','Max','Ultimate'],false),'From Mini')
  assert.equal(availabilityLabel(['Max','Ultimate'],true),'Dès Max')
  assert.equal(availabilityLabel(['Ultimate'],false),'Ultimate')
  assert.equal(availabilityLabel(['Mini','Ultimate'],false),'Mini, Ultimate')
  assert.equal(availabilityLabel(['Max','Free'],true),'Gratuit, Max')
  assert.equal(availabilityLabel([],true),'Indisponible')
})
