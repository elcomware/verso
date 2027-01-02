import test from 'node:test'
import assert from 'node:assert/strict'
import {browseFocus} from '../../src/features/rendering/browseFocus.ts'
test('browse focus follows visible dominant authored text rather than centering a cut-off headline',()=>{
 const page={layers:[
  {id:'small',kind:'text',x:.1,y:.03,size:30,en:'Masthead'},
  {id:'title',kind:'text',x:.06,y:.61,w:.88,size:194,en:'Coastal'},
  {id:'title2',kind:'text',x:.06,y:.72,w:.88,size:199,en:'Forms'},
  {id:'hidden',kind:'text',x:.1,y:0,size:500,en:'Hidden',hidden:true}
 ]}
 const before=JSON.stringify(page)
 const focus=browseFocus(page,'portrait','en')
 assert.ok(parseFloat(focus.y)>70&&parseFloat(focus.y)<90)
 assert.ok(parseFloat(focus.x)<45)
 assert.equal(JSON.stringify(page),before)
})
test('top headline is retained; image-only artwork defaults to a centered crop',()=>{
 assert.ok(parseFloat(browseFocus({layers:[{kind:'text',x:.1,y:.06,size:100,en:'Top'}]},'square','en').y)<20)
 assert.deepEqual(browseFocus({layers:[{kind:'image',x:0,y:0,w:1,h:1}]},'portrait','en'),{x:'50%',y:'50%'})
})

test('left and right authored text edges survive horizontal browse crop',()=>{
 assert.equal(browseFocus({layers:[{kind:'text',x:.05,y:.12,w:.75,size:100,en:'Title'}]},'landscape','en').x,'5%')
 assert.equal(browseFocus({layers:[{kind:'text',x:.24,y:.12,w:.72,size:100,en:'Title',align:'right'}]},'landscape','en').x,'96%')
})
